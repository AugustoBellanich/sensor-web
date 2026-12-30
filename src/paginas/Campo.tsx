// Un campo, como en la app: mapa con el perímetro, los lotes y los sitios; al lado, cómo
// está la red del campo, los lotes y los sitios, y quiénes tienen acceso. Los lotes se pintan según una
// capa (Avisos, Agua, Riego, Cultivo, Cuaderno) y se listan por atención, con una tabla (D-165).
// Debajo del mapa, el resumen de la campaña (D-145); a un costado, los lotes que ya terminaron.
import {
  ChevronRight,
  Pencil,
  CloudRain,
  Droplets,
  History,
  MapPin,
  RadioTower,
  Spline,
  Users,
  Waypoints,
  Eye,
  EyeOff,
  X,
} from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { Accesos } from "@/componentes/Accesos";
import { ConAyuda } from "@/componentes/Ayuda";

import { IconoEstado } from "@/componentes/EstadoEquipo";
import { FamiliaYCodigo, HaceCorto, IconoFam } from "@/componentes/familia";
import { ExportarLotes } from "@/componentes/ExportarLotes";
import {
  MapaCampo,
  type PoligonoMapa,
  type PuntoMapa,
} from "@/componentes/MapaCampo";
import { AvisoLectura } from "@/componentes/Lectura";
import { useGuia } from "@/componentes/Guia";
import { Barra, Contenido } from "@/componentes/Marco";
import { Archivados } from "@/componentes/Archivados";
import { PronosticoCampo } from "@/componentes/Pronostico";
import { AlertasCampo } from "@/componentes/AlertasCampo";
import { LluviaCampo } from "@/componentes/LluviaCampo";
import { ListaCorta } from "@/componentes/Plegado";
import { ResumenCampo } from "@/componentes/ResumenCampo";
import { textoContinuacion } from "@/datos/lotes";
import { IconoCultivo } from "@/componentes/IconoCultivo";
import type { CultivoElegido } from "@/datos/anillo";
import { grupoDeLote, useGruposCultivo } from "@/datos/gruposCultivo";
import { PasarA } from "@/componentes/PasarA";
import { BotonQuitar } from "@/componentes/Quitar";
import {
  Aviso,
  Cargando,
  Dato,
  Segmento,
  Tarjeta,
  Titulo,
} from "@/componentes/ui";
import {
  anillo,
  detalleCampo,
  compartirCampo,
  miembrosCampo,
  quitarDelCampo,
  type MiembroCampo,
  NOMBRE_METODO,
  textoHa,
  type Lote,
  type SitioCampo,
} from "@/datos/campos";
import { familiaDeModelo } from "@/datos/familias";
import { fraseResumen, nivel, ordenar, resumen, saludRed } from "@/datos/salud";
import { AYUDA } from "@/datos/textos";
import { NOMBRE_TIPO_CUBIERTA } from "@/datos/cubierta";
import { VIGENCIA } from "@/datos/cache";
import { useConsulta } from "@/datos/useConsulta";
import { useSesion } from "@/sesion/SesionContexto";
import {
  SelectorDato,
  useDatoAhora,
  usePreferencia,
} from "@/componentes/SelectorDato";
import {
  LeyendaCapa,
  SelectorCapa,
  TablaLotes,
  TarjetasLotes,
  useCapaLote,
} from "@/componentes/EstadoLotes";
import {
  aguaDeSitio,
  colorLote,
  loteQuieto,
  estadoCampo,
  type EstadoCampo,
  type Nivel,
} from "@/datos/estadoCampo";

export function BarraAgua({ pct }: { pct: number }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px]">
      <span aria-hidden className="relative h-1 w-10 rounded-full bg-linea">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-[#10b981]"
          style={{ width: `${Math.min(100, Math.max(0, pct)) * 0.8}%` }}
        />
      </span>
      <span className="font-semibold text-(--t-047857)">{Math.round(pct)} %</span>
    </span>
  );
}

export function cultivoDe(l: Lote): string {
  const a = l.activity;
  if (!a) return "Sin cultivo";
  return [a.crop_name ?? a.crop ?? "Cultivo", a.variety]
    .filter(Boolean)
    .join(" ");
}

export function FilaSitio({
  s,
  estado,
}: {
  s: SitioCampo;
  estado: EstadoCampo | null | undefined;
}) {
  const familia = s.device ? familiaDeModelo(s.device.type) : null;
  const mide = s.device && (s.device.type === "B01" || s.device.type === "C01");
  const a = aguaDeSitio(estado, s.id);
  // Sin equipo, el sitio no tiene datos que mostrar: se abre su gestión (ubicar un equipo, cambiarlo,
  // borrarlo o archivarlo).
  const destino = mide
    ? `/sitio/${s.id}`
    : s.device
      ? `/equipo/${s.device.id}`
      : `/sitio/${s.id}/gestion`;
  const cuerpo = (
    <>
      <IconoFam familia={familia} />
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="truncate text-[13.5px] font-medium text-tinta">
          {s.name}
        </span>
        {s.device ? (
          <FamiliaYCodigo familia={familia} codigo={s.device.id} />
        ) : (
          <span className="text-xs text-texto-3">Sin equipo</span>
        )}
      </span>
      {a?.agua != null ? <BarraAgua pct={a.agua} /> : null}
      {a?.t ? <HaceCorto fecha={a.t} /> : null}
      {destino ? (
        <ChevronRight
          size={15}
          className="shrink-0 text-(--t-94a3b8)"
          aria-hidden
        />
      ) : null}
    </>
  );
  const clase =
    "flex items-center gap-2.5 border-t border-separador py-2.5 first:border-t-0";
  return destino ? (
    <Link
      to={destino}
      className={`${clase} text-inherit no-underline hover:bg-(--t-fafbfc)`}
    >
      {cuerpo}
    </Link>
  ) : (
    <div className={clase}>{cuerpo}</div>
  );
}

/** Si dos rótulos del mapa no entran, queda el del lote que más llama (capa elegida). */
const PRIORIDAD: Record<Nivel, number> = { grave: 3, aviso: 2, info: 1, bien: 0, neutro: 0, sin_dato: 0 };

export function Campo() {
  const { id = "" } = useParams();
  const { esAdmin, sesion } = useSesion();
  const navegar = useNavigate();
  const grupos = useGruposCultivo();
  const c = useConsulta(
    useCallback(async () => {
      // Una sola llamada trae el estado de todos los lotes y el último dato de cada sitio (antes, una
      // llamada a site_data_info por sitio).
      const [d, h, m, e] = await Promise.all([
        detalleCampo(id),
        saludRed(id),
        miembrosCampo(id),
        estadoCampo(id),
      ]);
      return {
        campo: d.campo,
        salud: h.equipos,
        miembros: m.miembros,
        estado: e.estado,
        error: d.error ?? h.error,
        incompleto: !!m.error || !!e.error,
      };
    }, [id]),
    `campo:${id}`,
    VIGENCIA.listas,
  );
  const k = c.datos?.campo ?? null;
  useGuia("campo", !!k);
  const dato = useDatoAhora();
  const salud = c.datos?.salud ?? [];
  const estado = c.datos?.estado ?? null;
  const [capa, setCapa] = useCapaLote();
  const [vista, setVista] = useState<"mapa" | "tabla">("mapa");
  // Con el campo en que se eligió: al pasar a otro campo no queda filtrado por lotes que no son suyos.
  const [eleccion, setEleccion] = useState<{ campo: string; cultivo: CultivoElegido | null } | null>(null);
  const cultivo = eleccion?.campo === id ? eleccion.cultivo : null;
  const setCultivo = (x: CultivoElegido | null) => setEleccion({ campo: id, cultivo: x });
  const [sensores, setSensores] = usePreferencia<"si" | "no">(
    "mapa.sensores",
    "si",
  );
  const estadoDe = new Map((estado?.plots ?? []).map((l) => [l.id, l]));
  const atencion = ordenar(salud).filter(
    (e) => nivel(e) === "aviso" || nivel(e) === "grave",
  );

  const [exportando, setExportando] = useState(false);

  const poligonos: PoligonoMapa[] = k
    ? [
        ...(k.boundary
          ? [{ id: "perimetro", puntos: anillo(k.boundary), perimetro: true }]
          : []),
        ...k.plots
          .filter((l) => l.boundary)
          .map((l) => {
            const e = estadoDe.get(l.id);
            return {
              id: l.id,
              puntos: anillo(l.boundary),
              nombre: l.name,
              cubierta: l.cover?.kind ?? null,
              a: `/campo/${k.id}/lote/${l.id}`,
              grupo: grupoDeLote(l, grupos),
              prioridad: e ? PRIORIDAD[e.layers[capa].level] : 0,
              color: e ? colorLote(e, capa) : null,
              quieto: !!e && loteQuieto(e, capa),
              punteado: capa === "agua" && !!e?.water.dispersed,
              claro:
                capa === "agua" && !!e && e.water.t != null && !e.water.fresh,
            };
          }),
      ]
    : [];
  const puntos: PuntoMapa[] = (k?.sites ?? [])
    .filter((s) => s.lat != null && s.lng != null)
    .map((s) => ({
      id: s.id,
      lat: s.lat!,
      lng: s.lng!,
      familia: s.device ? familiaDeModelo(s.device.type) : null,
      dato: dato.etiquetas.get(s.id) ?? null,
      nombre: s.name,
      lote: s.plot_id,
      cubierta: k?.plots.find((l) => l.id === s.plot_id)?.cover?.kind ?? null,
      a:
        s.device && (s.device.type === "B01" || s.device.type === "C01")
          ? `/sitio/${s.id}`
          : undefined,
    }));
  const area = k?.area_ha ?? null;

  return (
    <>
      <Barra
        migas={[
          { texto: "Inicio", a: "/" },
          { texto: k?.name ?? "Campo" },
        ]}
      >
        {k?.can_edit ? (
          <Link
            to={`/campo/${k.id}/editar`}
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
          >
            <Pencil size={15} strokeWidth={1.9} aria-hidden />
            Editar
          </Link>
        ) : null}
        {k?.plots.length ? (
          <Link
            to={`/campo/${k.id}/unidades`}
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
          >
            <Waypoints size={15} strokeWidth={1.9} aria-hidden />
            Unidades de riego
          </Link>
        ) : null}
        {k?.can_edit && k.plots.length ? (
          <>
            <Link
              to={`/campo/${k.id}/agua?tipo=lluvia`}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
            >
              <CloudRain size={15} strokeWidth={1.9} aria-hidden />
              Cargar lluvia
            </Link>
            <Link
              to={`/campo/${k.id}/agua?tipo=riego`}
              data-guia="cargar-riego"
              className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-boton bg-boton px-3 text-[13px] font-medium text-white no-underline hover:bg-boton-2"
            >
              <Droplets size={15} strokeWidth={1.9} aria-hidden />
              Cargar riego
            </Link>
          </>
        ) : null}
      </Barra>
      <Contenido>
        <AvisoLectura consultas={[c]} />
        {c.cargando && !k ? <Cargando texto="Leyendo el campo…" /> : null}
        {!c.cargando && !k && !c.error ? (
          <Aviso
            tipo="aviso"
            mensaje="No tenés acceso a este campo o no existe."
          />
        ) : null}
        {k ? (
          <>
            <Titulo
              titulo={k.name}
              datos={
                <>
                  {k.province ? (
                    <Dato icono={MapPin}>
                      {[k.department, k.province].filter(Boolean).join(", ")}
                    </Dato>
                  ) : null}
                  {area != null ? (
                    <Dato icono={Spline}>
                      Superficie del campo: {textoHa(area)}
                    </Dato>
                  ) : null}
                  {c.datos?.miembros.length ? (
                    <Dato icono={Users}>
                      {c.datos.miembros.length === 1
                        ? "1 persona"
                        : `${c.datos.miembros.length} personas`}
                    </Dato>
                  ) : null}
                </>
              }
            />
            {k.description ? (
              <p className="-mt-1 text-[13px] text-texto-2">{k.description}</p>
            ) : null}
            <div className="flex flex-wrap items-start gap-4">
              <div className="min-w-0 flex-[3_1_540px]">
                {estado?.plots.length ? (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <SelectorCapa capa={capa} alCambiar={setCapa} />
                    <span data-guia="tabla">
                      <Segmento
                        etiqueta="Ver los lotes en"
                        opciones={[
                          { valor: "mapa", texto: "Mapa" },
                          { valor: "tabla", texto: "Tabla" },
                        ]}
                        valor={vista}
                        alCambiar={setVista}
                      />
                    </span>
                  </div>
                ) : null}
                {puntos.length && vista === "mapa" ? (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    {sensores === "si" ? (
                      <SelectorDato
                        tipos={(k.sites ?? []).flatMap((s) =>
                          s.device ? [s.device.type] : [],
                        )}
                        dato={dato}
                      />
                    ) : (
                      <span className="text-[12.5px] text-texto-3">
                        Sensores ocultos: se ven los lotes enteros.
                      </span>
                    )}
                    {/* Ocultar los sensores deja ver el área de cada lote, sin íconos encima. */}
                    <button
                      type="button"
                      aria-pressed={sensores === "no"}
                      onClick={() =>
                        setSensores(sensores === "si" ? "no" : "si")
                      }
                      className="inline-flex h-[30px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-2.5 text-[12.5px] font-medium text-texto-2 hover:bg-fondo hover:text-tinta"
                    >
                      {sensores === "si" ? (
                        <EyeOff size={14} aria-hidden />
                      ) : (
                        <Eye size={14} aria-hidden />
                      )}
                      {sensores === "si"
                        ? "Ocultar sensores"
                        : "Mostrar sensores"}
                    </button>
                  </div>
                ) : null}
                {vista === "tabla" && estado?.plots.length ? (
                  <TablaLotes lotes={estado.plots} nombreCampo={k.name} />
                ) : poligonos.length || puntos.length ? (
                  <div data-guia="mapa">
                    <MapaCampo
                      poligonos={poligonos}
                      puntos={sensores === "si" ? puntos : []}
                      alto={540}
                      etiqueta={`Mapa de ${k.name}`}
                      leyenda={
                        estado?.plots.length ? (
                          <LeyendaCapa
                            capa={capa}
                            lotes={cultivo ? estado.plots.filter((l) => cultivo.lotes.has(l.id)) : estado.plots}
                          />
                        ) : undefined
                      }
                      solo={cultivo?.lotes ?? null}
                      aviso={
                        cultivo ? (
                          <SoloCultivo
                            cultivo={cultivo}
                            enMapa={k.plots.filter((l) => l.boundary && cultivo.lotes.has(l.id)).length}
                            alQuitar={() => setCultivo(null)}
                          />
                        ) : undefined
                      }
                    />
                  </div>
                ) : (
                  <Tarjeta>
                    <p className="text-[13px] text-texto-2">
                      Este campo todavía no tiene perímetro, lotes ni sitios
                      ubicados. El perímetro del campo se dibuja desde Editar;
                      los lotes, desde Nuevo lote.
                    </p>
                  </Tarjeta>
                )}
                {k.plots.length || k.ended_plots.length ? (
                  <div className="mt-4">
                    <ResumenCampo campo={k.id} nombre={k.name} cultivo={cultivo} alElegirCultivo={setCultivo} />
                  </div>
                ) : null}
              </div>
              <div className="flex min-w-0 flex-[2_1_330px] flex-col gap-4">
                <PronosticoCampo campo={k.id} />
                {k.plots.length ? (
                  <LluviaCampo campo={k.id} mesCampana={k.season_start_month} puedeEditar={k.can_edit} alCambiar={c.actualizar} />
                ) : null}
                <AlertasCampo campo={k} />
                <Tarjeta titulo="Red del campo" icono={RadioTower} guia="red">
                  <p className="text-[13px] text-texto-2">
                    <span className="font-medium text-tinta">
                      {fraseResumen(resumen(salud))}.
                    </span>
                  </p>
                  {atencion.length ? (
                    <div className="mt-2 flex flex-col">
                      {atencion.map((e) => (
                        <Link
                          key={e.device_id}
                          to={`/equipo/${e.device_id}`}
                          className="flex items-center gap-2.5 border-t border-separador py-2 text-inherit no-underline first:border-t-0 hover:bg-(--t-fafbfc)"
                        >
                          <IconoFam familia={familiaDeModelo(e.type)} />
                          <span className="min-w-0 flex-1 truncate text-[13px] text-tinta">
                            {e.alias && e.alias !== e.device_id
                              ? e.alias
                              : (e.site_name ?? e.device_id)}
                          </span>
                          <IconoEstado s={e} />
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </Tarjeta>
                <Tarjeta
                  titulo={`Lotes (${k.plots.length})`}
                  icono={Spline}
                  derecha={
                    <span className="flex flex-wrap gap-3">
                      {k.plots.some((l) => l.boundary) ? (
                        <button
                          type="button"
                          aria-expanded={exportando}
                          onClick={() => setExportando(!exportando)}
                          className="text-[13px] font-medium text-acento-oscuro hover:underline"
                        >
                          Descargar KML
                        </button>
                      ) : null}
                      {k.can_edit && k.plots.length >= 2 ? (
                        <Link
                          to={`/campo/${k.id}/unir`}
                          className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
                        >
                          Unir lotes
                        </Link>
                      ) : null}
                      {k.can_edit ? (
                        <Link
                          to={`/campo/${k.id}/dibujar`}
                          data-guia="nuevo-lote"
                          className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
                        >
                          Nuevo lote
                        </Link>
                      ) : null}
                    </span>
                  }
                >
                  {exportando ? (
                    <ExportarLotes
                      campo={k}
                      cultivoDe={cultivoDe}
                      alCerrar={() => setExportando(false)}
                    />
                  ) : null}
                  {k.plots.length && estado?.plots.length ? (
                    <TarjetasLotes
                      campo={k.id}
                      lotes={estado.plots}
                      capa={capa}
                    />
                  ) : k.plots.length ? (
                    k.plots.map((l) => {
                      const n = k.sites.filter(
                        (s) => s.plot_id === l.id,
                      ).length;
                      return (
                        <Link
                          key={l.id}
                          to={`/campo/${k.id}/lote/${l.id}`}
                          className="flex items-center gap-2.5 border-t border-separador py-2.5 text-inherit no-underline first:border-t-0 hover:bg-(--t-fafbfc)"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-linea bg-tarjeta">
                            <IconoCultivo grupo={grupoDeLote(l, grupos)} />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-px">
                            <span className="truncate text-[13.5px] font-medium text-tinta">
                              {l.name}
                            </span>
                            <span className="truncate text-xs text-texto-3">
                              {[
                                cultivoDe(l),
                                textoHa(l.area_ha),
                                l.irrigation_method
                                  ? NOMBRE_METODO[l.irrigation_method]
                                  : null,
                                l.cover
                                  ? NOMBRE_TIPO_CUBIERTA[l.cover.kind]
                                  : null,
                                n === 1 ? "1 sitio" : `${n} sitios`,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </span>
                          <ChevronRight
                            size={15}
                            className="shrink-0 text-(--t-94a3b8)"
                            aria-hidden
                          />
                        </Link>
                      );
                    })
                  ) : (
                    <p className="text-[13px] text-texto-2">
                      Sin lotes. Se dibujan en Nuevo lote, o se cargan varios de
                      un archivo KML, KMZ o GeoJSON.
                    </p>
                  )}
                </Tarjeta>
                {k.ended_plots.length ? (
                  <Tarjeta
                    titulo={`Lotes anteriores (${k.ended_plots.length})`}
                    icono={History}
                  >
                    <ListaCorta visibles={3} texto={`Ver los ${k.ended_plots.length} lotes anteriores`}>
                    {k.ended_plots.map((l) => (
                      <Link
                        key={l.id}
                        to={`/campo/${k.id}/lote/${l.id}`}
                        className="flex items-center gap-2.5 border-t border-separador py-2 text-inherit no-underline first:border-t-0 hover:bg-(--t-fafbfc)"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-px">
                          <span className="truncate text-[13px] font-medium text-texto-2">
                            {l.name}
                          </span>
                          <span className="truncate text-xs text-texto-3">
                            {[
                              `Terminó el ${l.ended_on.split("-").reverse().join("/")}`,
                              textoContinuacion(l.continued_in),
                              textoHa(l.area_ha),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <ChevronRight
                          size={15}
                          className="shrink-0 text-(--t-94a3b8)"
                          aria-hidden
                        />
                      </Link>
                    ))}
                    </ListaCorta>
                  </Tarjeta>
                ) : null}
                <Tarjeta
                  titulo={`Sitios (${k.sites.length})`}
                  icono={MapPin}
                  guia="sitios"
                  derecha={
                    k.can_edit ? (
                      <Link
                        to={`/campo/${k.id}/sitio/nuevo`}
                        className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
                      >
                        Nuevo sitio
                      </Link>
                    ) : null
                  }
                >
                  {k.sites.length ? (
                    <ListaCorta visibles={5} texto={`Ver los ${k.sites.length} sitios`}>
                      {/* Los que tienen equipo, primero: son los que muestran datos. */}
                      {[...k.sites]
                        .sort((a, b) => Number(!!b.device) - Number(!!a.device))
                        .map((s) => (
                          <FilaSitio key={s.id} s={s} estado={estado} />
                        ))}
                    </ListaCorta>
                  ) : (
                    <p className="text-[13px] text-texto-2">Sin sitios.</p>
                  )}
                </Tarjeta>
                {c.datos?.miembros.length || k.is_owner || esAdmin ? (
                  <Personas
                    campo={k.id}
                    miembros={c.datos?.miembros ?? []}
                    gestiona={k.is_owner || esAdmin}
                    miId={sesion?.user.id ?? ""}
                    alCambiar={c.actualizar}
                  />
                ) : null}
                {esAdmin ? (
                  <PasarA
                    tipo="campo"
                    id={k.id}
                    nombre={k.name}
                    alTerminar={c.actualizar}
                  />
                ) : null}
                {k.is_owner || esAdmin ? (
                  <>
                    {k.archived ? (
                      <Archivados
                        archivados={k.archived}
                        alRestaurar={c.actualizar}
                      />
                    ) : null}
                    <BotonQuitar
                      tipo="campo"
                      id={k.id}
                      nombre={k.name}
                      alTerminar={() => navegar("/")}
                    />
                  </>
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </Contenido>
    </>
  );
}

/** Qué cultivo se eligió en el resumen y cuántos de sus lotes están en el mapa; la cruz vuelve a todos. */
function SoloCultivo({ cultivo, enMapa, alQuitar }: { cultivo: CultivoElegido; enMapa: number; alQuitar: () => void }) {
  const n = cultivo.lotes.size;
  return (
    <button
      type="button"
      onClick={alQuitar}
      title="Ver todos los lotes"
      aria-label={`Solo ${cultivo.nombre}. Ver todos los lotes`}
      className="inline-flex max-w-[220px] items-center gap-2 rounded-lg bg-boton px-2.5 py-1.5 text-left text-[12.5px] text-white shadow hover:bg-boton-2"
    >
      <span className="min-w-0">
        <span className="font-semibold">{cultivo.nombre}</span>
        {" · "}
        {/* Los que terminaron o no tienen forma dibujada no están en el mapa. */}
        {enMapa < n ? `${enMapa} de ${n} lotes` : n === 1 ? "1 lote" : `${n} lotes`}
        {cultivo.campana ? ` · ${cultivo.campana}` : ""}
      </span>
      <X size={14} className="shrink-0" aria-hidden />
    </button>
  );
}

/** Personas con acceso al campo; el dueño (o admin) suma editores o lectores, cambia permisos y los quita. */
function Personas({
  campo,
  miembros,
  gestiona,
  miId,
  alCambiar,
}: {
  campo: string;
  miembros: MiembroCampo[];
  gestiona: boolean;
  miId: string;
  alCambiar: () => void;
}) {
  return (
    <Accesos
      titulo={
        <ConAyuda que="miembros" texto={AYUDA.miembros}>
          Personas
        </ConAyuda>
      }
      tipo="campo"
      id={campo}
      miId={miId}
      miembros={miembros}
      gestiona={gestiona}
      compartir={(correo, rol) => compartirCampo(campo, correo, rol)}
      quitar={(usuario) => quitarDelCampo(campo, usuario)}
      alCambiar={alCambiar}
      correosVisibles={false}
      explicacion="Editor: dibuja lotes, crea sitios, ubica equipos y carga cultivos y riegos. Solo ver: ve el campo y sus datos, sin cambiar nada."
    />
  );
}
