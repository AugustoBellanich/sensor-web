// Un lote, como en la app: sus sitios con el agua útil de ahora, los riegos y lluvias cargados, y
// a un costado la forma vigente, el cultivo, el riego del lote y la copa. Desde acá se cargan riegos y
// lluvias, se cambia el sistema de riego y se anula un evento mal cargado; redibujar y editar el
// cultivo, en sus pantallas. La historia del lote (de dónde viene, dividir, terminar) va a un costado;
// un lote terminado se muestra con LoteTerminado.
import {
  Ban,
  CloudRain,
  Download,
  Droplets,
  FileText,
  MapPin,
  NotebookPen,
  Pencil,
  Spline,
  Sprout,
  TreeDeciduous,
  Warehouse,
} from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { paraExportar } from "@/componentes/ExportarLotes";
import { MapaCampo } from "@/componentes/MapaCampo";
import { AvisoLectura } from "@/componentes/Lectura";
import { useGuia } from "@/componentes/Guia";
import { Barra, Contenido } from "@/componentes/Marco";
import {
  Aviso,
  Boton,
  Campo,
  Cargando,
  Dato,
  FilaDato,
  Segmento,
  Tarjeta,
  Titulo,
} from "@/componentes/ui";
import {
  aguaLote,
  anillo,
  detalleCampo,
  historialLote,
  medicionesCopa,
  mm,
  NOMBRE_ACTIVIDAD,
  NOMBRE_CUBIERTA,
  NOMBRE_METODO,
  renombrarLote,
  sistemasRiego,
  textoDuracion,
  textoHa,
  type EventoAgua,
} from "@/datos/campos";
import { descargarKml } from "@/datos/exportarPoligono";
import { loteConNombre } from "@/datos/nombreLote";
import { familiaDeModelo } from "@/datos/familias";
import { fechaHoraArg } from "@/datos/grafico";
import { NOMBRE_TIPO_CUBIERTA, REGLAS_CUBIERTA, sinLluvia } from "@/datos/cubierta";
import { barrasAgua, cambiosLluvia, cuantas, diaArg } from "@/datos/lluvia";
import { anularEvento, fechaArgHoy, totalMm } from "@/datos/riego";
import { ICONO_CUBIERTA } from "@/componentes/IconoCubierta";
import { anularCarga, riegoDelCampo, textoParte, unidadesDelLote } from "@/datos/unidades";
import { estadoCampo } from "@/datos/estadoCampo";
import { UmbralLote } from "@/componentes/UmbralLote";
import { VIGENCIA } from "@/datos/cache";
import { useConsulta } from "@/datos/useConsulta";
import { cultivoDe, FilaSitio } from "@/paginas/Campo";
import { IconoCultivo } from "@/componentes/IconoCultivo";
import { grupoDeLote, useGruposCultivo } from "@/datos/gruposCultivo";
import { BotonQuitar } from "@/componentes/Quitar";
import { HistoriaLote } from "@/componentes/HistoriaLote";
import { LoteTerminado } from "@/paginas/LoteTerminado";
import { SueloLote } from "@/componentes/SueloLote";
import { BarrasAgua } from "@/componentes/BarrasAgua";
import { CorregirLluviaLote } from "@/componentes/LluviaLote";
import { BotonVer } from "@/componentes/Plegado";
import { CuadernoLote } from "@/componentes/CuadernoLote";
import { SeguimientoCultivo } from "@/componentes/SeguimientoCultivo";
import { useSesion } from "@/sesion/SesionContexto";
import { SelectorDato, useDatoAhora } from "@/componentes/SelectorDato";

const fecha = (t: string) =>
  fechaHoraArg(t).slice(0, 10).split("-").reverse().join("/");
const fechaHora = (t: string) => `${fecha(t)} ${fechaHoraArg(t).slice(11, 16)}`;
const dia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const coma = (v: number | null | undefined, d = 1) =>
  v == null ? "—" : v.toLocaleString("es-AR", { maximumFractionDigits: d });

const PERIODOS = [
  { valor: "30", texto: "30 días" },
  { valor: "90", texto: "90 días" },
  { valor: "365", texto: "Un año" },
] as const;

const VISIBLES_AGUA = 3;

export function Lote() {
  const { campo = "", id = "" } = useParams();
  const [dias, setDias] = useState<"30" | "90" | "365">("90");
  const [renombrando, setRenombrando] = useState(false);
  const grupos = useGruposCultivo();
  const { esAdmin } = useSesion();
  const navegar = useNavigate();
  const c = useConsulta(
    useCallback(async () => {
      const [d, f, r, p, e] = await Promise.all([
        detalleCampo(campo),
        historialLote(id),
        sistemasRiego(id),
        medicionesCopa(id),
        estadoCampo(campo),
      ]);
      const lote = d.campo?.plots.find((l) => l.id === id) ?? null;
      const terminado = lote ? null : (d.campo?.ended_plots.find((l) => l.id === id) ?? null);
      const sitios = (d.campo?.sites ?? []).filter((s) => s.plot_id === id);
      return {
        campo: d.campo,
        lote,
        terminado,
        sitios,
        estado: e.estado,
        formas: f.formas,
        sistema: r.sistemas[0] ?? null,
        copa: p.mediciones[0] ?? null,
        error: d.error ?? f.error ?? r.error ?? p.error,
        incompleto: !!e.error,
      };
    }, [campo, id]),
    `lote:${campo}:${id}`,
    VIGENCIA.listas,
  );
  const agua = useConsulta(
    useCallback(async () => {
      const hoy = Date.now();
      const desde = dia(hoy - Number(dias) * 86400e3);
      const hasta = dia(hoy + 86400e3);
      // Las correcciones en 0 mm no son lluvias: vienen aparte, para verlas y poder volver al valor del campo.
      const [a, x] = await Promise.all([aguaLote(id, desde, hasta), cambiosLluvia(id, desde, hasta)]);
      return { eventos: a.eventos, ceros: x.cambios.filter((y) => y.depth_mm === 0), error: a.error ?? x.error };
    }, [id, dias]),
    `lote:${id}:agua:${dias}`,
    VIGENCIA.listas,
  );

  const k = c.datos?.campo ?? null;
  const l = c.datos?.lote ?? null;
  useGuia("lote", !!l);
  const t = c.datos?.terminado ?? null;
  const sitios = c.datos?.sitios ?? [];
  const dato = useDatoAhora();
  const a = l?.activity ?? null;
  const poligono = l ? paraExportar(l, cultivoDe(l)) : null;
  const estadoLote = c.datos?.estado?.plots.find((x) => x.id === id) ?? null;
  const s = c.datos?.sistema ?? null;
  const eventos: EventoAgua[] = [
    ...(agua.datos?.eventos ?? []).filter((e) => !e.voided_at),
    ...(agua.datos?.ceros ?? []).map((x) => ({
      id: x.id, kind: "lluvia" as const, started_at: x.started_at, duration_min: null, origin: "manual", notes: x.reason,
      voided_at: null, created_by_name: x.created_by_name, gross_mm: 0, net_mm: null, source: "correccion" as const, field_mm: x.field_mm,
    })),
  ].sort((x, y) => Date.parse(y.started_at) - Date.parse(x.started_at));
  const [verAgua, setVerAgua] = useState(false);
  const largaAgua = eventos.length > VISIBLES_AGUA + 1;
  const hoyArg = fechaArgHoy();

  return (
    <>
      <Barra
        migas={[
          { texto: "Inicio", a: "/" },
          { texto: k?.name ?? "Campo", a: `/campo/${campo}` },
          { texto: l?.name ?? t?.name ?? "Lote" },
        ]}
      >
        {k?.can_edit && l ? (
          <>
            <Link
              to={`/campo/${campo}/cuaderno/cargar?lote=${id}`}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
            >
              <NotebookPen size={15} strokeWidth={1.9} aria-hidden />
              Cuaderno
            </Link>
            {sinLluvia(l.cover) ? null : (
            <Link
              to={`/campo/${campo}/agua?lote=${id}&tipo=lluvia`}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
            >
              <CloudRain size={15} strokeWidth={1.9} aria-hidden />
              Cargar lluvia
            </Link>
            )}
            <Link
              to={`/campo/${campo}/agua?lote=${id}&tipo=riego`}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-boton bg-boton px-3 text-[13px] font-medium text-white no-underline hover:bg-boton-2"
            >
              <Droplets size={15} strokeWidth={1.9} aria-hidden />
              Cargar riego
            </Link>
          </>
        ) : null}
      </Barra>
      <Contenido>
        <AvisoLectura consultas={[c, agua]} />
        {c.cargando && !l ? <Cargando texto="Leyendo el lote…" /> : null}
        {k && t ? <LoteTerminado campo={k} lote={t} alCambiar={c.actualizar} /> : null}
        {!c.cargando && !l && !t && !c.error ? (
          <Aviso
            tipo="aviso"
            mensaje="No tenés acceso a este lote o no existe."
          />
        ) : null}
        {l ? (
          <>
            <Titulo
              titulo={l.name}
              datos={
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <IconoCultivo grupo={grupoDeLote(l, grupos)} tamano={15} />
                    {cultivoDe(l)}
                  </span>
                  {l.irrigation_method ? (
                    <Dato icono={Droplets}>
                      {NOMBRE_METODO[l.irrigation_method]}
                    </Dato>
                  ) : null}
                  {l.cover ? (
                    <Dato icono={ICONO_CUBIERTA[l.cover.kind]}>
                      {NOMBRE_TIPO_CUBIERTA[l.cover.kind]}
                    </Dato>
                  ) : null}
                  <Dato icono={Spline}>{textoHa(l.area_ha)}</Dato>
                </>
              }
              acciones={
                <>
                  <Boton variante="texto" icono={FileText} onClick={() => navegar(`/campo/${campo}/lote/${id}/informe`)}>
                    Informe
                  </Boton>
                  {k && poligono ? (
                    <Boton
                      variante="texto"
                      icono={Download}
                      onClick={() => descargarKml(`${k.name} - ${l.name}`, [poligono])}
                    >
                      Descargar KML
                    </Boton>
                  ) : null}
                  {k?.can_edit && !renombrando ? (
                    <Boton variante="texto" onClick={() => setRenombrando(true)}>
                      Cambiar nombre
                    </Boton>
                  ) : null}
                </>
              }
            />
            {k && renombrando ? (
              <Renombrar
                lote={l}
                lotes={k.plots}
                alCancelar={() => setRenombrando(false)}
                alGuardar={() => {
                  setRenombrando(false);
                  c.actualizar();
                }}
              />
            ) : null}
            <div className="flex flex-wrap items-start gap-4">
              <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
                <Tarjeta titulo={`Sitios del lote (${sitios.length})`} icono={MapPin} guia="sitios">
                  {sitios.length ? (
                    sitios.map((x) => (
                      <FilaSitio
                        key={x.id}
                        s={x}
                        estado={c.datos?.estado}
                      />
                    ))
                  ) : (
                    <p className="text-[13px] text-texto-2">
                      Este lote no tiene sitios.
                    </p>
                  )}
                </Tarjeta>
                {k && a ? (
                  <SeguimientoCultivo campo={k} lote={l} estado={estadoLote} />
                ) : null}
                {sitios.length ? <SueloLote lote={id} sitios={sitios} puedeEditar={!!k?.can_edit} /> : null}
                <Tarjeta
                  titulo="Riegos y lluvias"
                  icono={CloudRain}
                  guia="eventos"
                  derecha={
                    <Segmento
                      etiqueta="Período"
                      opciones={PERIODOS}
                      valor={dias}
                      alCambiar={setDias}
                    />
                  }
                >
                  <UnidadesDelLote campo={campo} lote={id} />
                  {agua.cargando ? <Cargando /> : null}
                  {agua.fallo ? (
                    <p className="text-[13px] text-texto-2">{agua.error}</p>
                  ) : null}
                  {!agua.cargando && !agua.fallo && !eventos.length ? (
                    <p className="text-[13px] text-texto-2">
                      Sin riegos ni lluvias cargados en el período.
                    </p>
                  ) : null}
                  {eventos.length ? (
                    <div className="mb-3 flex flex-col gap-2">
                      <p className="text-[13px] text-texto-2">
                        {(["riego", "lluvia"] as const).map((k) => {
                          const t = totalMm(eventos.filter((e) => e.gross_mm !== 0), k);
                          return t.n ? (
                            <span key={k} className="mr-3">
                              <span className="font-medium text-tinta">{mm(t.mm, 0)}</span> en {cuantas(t.n, t.sinCantidad, k)}
                            </span>
                          ) : null;
                        })}
                      </p>
                      {largaAgua ? (
                        <BarrasAgua
                          barras={barrasAgua(eventos, dia(Date.parse(hoyArg) - Number(dias) * 86400e3), hoyArg)}
                          etiqueta={`Riego y lluvia de ${l.name}, ${PERIODOS.find((p) => p.valor === dias)!.texto}`}
                        />
                      ) : null}
                    </div>
                  ) : null}
                  {(largaAgua && !verAgua ? eventos.slice(0, VISIBLES_AGUA) : eventos).map((e) => (
                    <FilaAgua
                      key={e.id}
                      e={e}
                      campo={campo}
                      lote={id}
                      puedeEditar={!!k?.can_edit}
                      totalDia={eventos.filter((x) => x.kind === "lluvia" && diaArg(x.started_at) === diaArg(e.started_at))}
                      alCambiar={agua.actualizar}
                    />
                  ))}
                  {largaAgua ? <BotonVer abierto={verAgua} alCambiar={setVerAgua} texto={`Ver los ${eventos.length} riegos y lluvias`} /> : null}
                </Tarjeta>
                <CuadernoLote campo={campo} lote={id} puedeEditar={!!k?.can_edit} />
              </div>
              <div className="flex min-w-0 flex-[2_1_330px] flex-col gap-4">
                <Tarjeta
                  titulo="Forma"
                  icono={Spline}
                  derecha={
                    k?.can_edit ? (
                      <Link
                        to={`/campo/${campo}/dibujar?lote=${id}`}
                        className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
                      >
                        Redibujar
                      </Link>
                    ) : null
                  }
                >
                  {l.boundary && sitios.length ? (
                    <div className="mb-2">
                      <SelectorDato
                        tipos={sitios.flatMap((x) => (x.device ? [x.device.type] : []))}
                        dato={dato}
                      />
                    </div>
                  ) : null}
                  {l.boundary ? (
                    <MapaCampo
                      alto={260}
                      etiqueta={`Forma de ${l.name}`}
                      poligonos={[{ id: l.id, puntos: anillo(l.boundary), destacado: true }]}
                      puntos={sitios
                        .filter((x) => x.lat != null && x.lng != null)
                        .map((x) => ({
                          id: x.id,
                          lat: x.lat!,
                          lng: x.lng!,
                          familia: x.device
                            ? familiaDeModelo(x.device.type)
                            : null,
                          dato: dato.etiquetas.get(x.id) ?? null,
                          nombre: x.name,
                          cubierta: l.cover?.kind ?? null,
                          a: x.device ? `/sitio/${x.id}` : undefined,
                        }))}
                    />
                  ) : (
                    <p className="text-[13px] text-texto-2">
                      Sin forma dibujada.
                    </p>
                  )}
                  <p className="mt-2 text-xs text-texto-3">
                    {textoHa(l.area_ha)}
                    {l.shape_since
                      ? ` · vigente desde ${fecha(l.shape_since)}`
                      : ""}
                    {(c.datos?.formas.length ?? 0) > 1
                      ? ` · ${c.datos!.formas.length - 1} ${c.datos!.formas.length === 2 ? "forma anterior" : "formas anteriores"}`
                      : ""}
                  </p>
                </Tarjeta>
                <Tarjeta
                  titulo={a ? NOMBRE_ACTIVIDAD[a.activity_type] : "Cultivo"}
                  icono={Sprout}
                  guia="cultivo"
                  derecha={
                    k?.can_edit ? (
                      <Link
                        to={`/campo/${campo}/lote/${id}/cultivo`}
                        className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
                      >
                        {a ? "Cambiar" : "Cargar"}
                      </Link>
                    ) : null
                  }
                >
                  {a ? (
                    <>
                      <FilaDato etiqueta="Cultivo">
                        {a.crop_name ?? a.crop ?? "—"}
                      </FilaDato>
                      {a.variety ? (
                        <FilaDato etiqueta="Variedad">{a.variety}</FilaDato>
                      ) : null}
                      {a.planted_year ? (
                        <FilaDato etiqueta="Implantación">
                          {a.planted_year}
                        </FilaDato>
                      ) : null}
                      {a.row_spacing_m || a.plant_spacing_m ? (
                        <FilaDato etiqueta="Marco">
                          {coma(a.row_spacing_m)} m entre hileras ×{" "}
                          {coma(a.plant_spacing_m)} m entre plantas
                        </FilaDato>
                      ) : null}
                      {a.inter_row_cover ? (
                        <FilaDato etiqueta="Entre hileras">
                          {NOMBRE_CUBIERTA[a.inter_row_cover]}
                        </FilaDato>
                      ) : null}
                      {a.phenological_stage ? (
                        <FilaDato etiqueta="Estado fenológico">
                          {a.phenological_stage}
                        </FilaDato>
                      ) : null}
                      {estadoLote ? (
                        <UmbralLote
                          lote={id}
                          estado={estadoLote}
                          puedeEditar={!!k?.can_edit}
                          alCambiar={c.actualizar}
                        />
                      ) : null}
                      {estadoLote?.water.days_to_threshold?.text ? (
                        <FilaDato etiqueta="Días hasta el umbral">
                          <span title="Estimado con lo que se secó el suelo en los días sin riego ni lluvia y la evapotranspiración pronosticada. Se recalcula con cada lectura.">
                            {estadoLote.water.days_to_threshold.text}
                          </span>
                        </FilaDato>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-[13px] text-texto-2">
                      Sin cultivo cargado.
                    </p>
                  )}
                </Tarjeta>
                <Tarjeta
                  titulo="Riego del lote"
                  icono={Droplets}
                  guia="riego"
                  derecha={
                    k?.can_edit ? (
                      <Link
                        to={`/campo/${campo}/lote/${id}/riego`}
                        className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
                      >
                        {s ? "Cambiar" : "Cargar"}
                      </Link>
                    ) : null
                  }
                >
                  {s ? (
                    <>
                      <FilaDato etiqueta="Sistema">
                        {NOMBRE_METODO[s.method]}
                      </FilaDato>
                      {s.application_rate_mmh != null ? (
                        <FilaDato etiqueta="Lámina por hora">
                          {coma(s.application_rate_mmh, 2)} mm/h
                        </FilaDato>
                      ) : null}
                      {s.emitter_flow_lph != null ? (
                        <FilaDato etiqueta="Caudal del emisor">
                          {coma(s.emitter_flow_lph)} l/h
                        </FilaDato>
                      ) : null}
                      {s.application_efficiency != null ? (
                        <FilaDato etiqueta="Eficiencia">
                          {Math.round(s.application_efficiency * 100)} %
                        </FilaDato>
                      ) : null}
                      {s.valid_from ? (
                        <FilaDato etiqueta="Desde">
                          {fecha(s.valid_from)}
                        </FilaDato>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-[13px] text-texto-2">
                      Sin sistema de riego cargado: los riegos en horas no se
                      pueden pasar a mm.
                    </p>
                  )}
                </Tarjeta>
                <Tarjeta
                  titulo="Cubierta del cultivo"
                  icono={Warehouse}
                  derecha={
                    k?.can_edit ? (
                      <Link
                        to={`/campo/${campo}/lote/${id}/cubierta`}
                        className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
                      >
                        {l.cover ? "Cambiar" : "Cargar"}
                      </Link>
                    ) : null
                  }
                >
                  {l.cover ? (
                    <>
                      <FilaDato etiqueta="Tipo">
                        {NOMBRE_TIPO_CUBIERTA[l.cover.kind]}
                      </FilaDato>
                      <FilaDato etiqueta="Desde">{fecha(l.cover.since)}</FilaDato>
                      <FilaDato etiqueta="Lluvia">
                        {REGLAS_CUBIERTA[l.cover.kind].lluvia ? "Cuenta" : "No se carga"}
                      </FilaDato>
                    </>
                  ) : (
                    <p className="text-[13px] text-texto-2">
                      A cielo abierto, sin invernadero, túnel ni malla.
                    </p>
                  )}
                </Tarjeta>
                <Tarjeta
                  titulo="Dimensiones de la copa"
                  icono={TreeDeciduous}
                  derecha={
                    <Link
                      to={`/campo/${campo}/lote/${id}/copa`}
                      className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
                    >
                      {k?.can_edit ? "Cargar" : "Ver"}
                    </Link>
                  }
                >
                  {c.datos?.copa ? (
                    <>
                      {c.datos.copa.height_m != null ? (
                        <FilaDato etiqueta="Altura">{coma(c.datos.copa.height_m)} m</FilaDato>
                      ) : null}
                      {c.datos.copa.width_across_m != null ? (
                        <FilaDato etiqueta="Ancho de copa">{coma(c.datos.copa.width_across_m)} m</FilaDato>
                      ) : null}
                      <FilaDato etiqueta="Cobertura de copa">
                        {c.datos.copa.fc != null ? `${Math.round(c.datos.copa.fc * 100)} %` : "Sin calcular"}
                      </FilaDato>
                      <FilaDato etiqueta="Medición">{fecha(c.datos.copa.measured_on)}</FilaDato>
                    </>
                  ) : (
                    <p className="text-[13px] text-texto-2">
                      Sin altura, ancho ni cobertura de copa cargados.
                    </p>
                  )}
                </Tarjeta>
                {k ? <HistoriaLote campo={campo} lote={l} puedeEditar={k.can_edit} /> : null}
                {k?.is_owner || esAdmin ? (
                  <BotonQuitar
                    tipo="lote"
                    id={l.id}
                    nombre={l.name}
                    alTerminar={() => navegar(`/campo/${campo}`)}
                  />
                ) : null}
              </div>
            </div>
          </>
        ) : null}
      </Contenido>
    </>
  );
}

/** Un riego o una lluvia del lote. La del campo se corrige acá solo para este lote; en todos, desde el campo. */
function FilaAgua({
  e, campo, lote, puedeEditar, totalDia, alCambiar,
}: {
  e: EventoAgua;
  campo: string;
  lote: string;
  puedeEditar: boolean;
  /** Las lluvias del lote ese día: una corrección reemplaza la suma. */
  totalDia: EventoAgua[];
  alCambiar: () => void;
}) {
  const [corrigiendo, setCorrigiendo] = useState(false);
  const riego = e.kind === "riego";
  const Icono = riego ? Droplets : CloudRain;
  const corregida = e.source === "correccion";
  const medidas = totalDia.filter((x) => x.gross_mm != null);
  const delCampo = totalDia.filter((x) => x.source === "campo" && x.gross_mm != null);
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)_62px_auto_auto] items-center gap-x-2 gap-y-0.5 border-t sm:grid-cols-[92px_minmax(110px,1fr)_minmax(0,1.4fr)_70px_auto_auto] sm:gap-2.5 border-separador py-2 text-[13px] first:border-t-0">
      <span className={`inline-flex items-center gap-1.5 font-medium ${riego ? "text-(--t-0369a1)" : "text-(--t-4338ca)"}`}>
        <Icono size={15} strokeWidth={1.9} aria-hidden />
        {riego ? "Riego" : "Lluvia"}
      </span>
      <span className="text-texto-2">{riego ? fechaHora(e.started_at) : fecha(e.started_at)}</span>
      <span className="order-last col-span-full truncate text-texto-3 empty:hidden sm:order-none sm:col-span-1 sm:empty:block">
        {[
          e.unit_name,
          e.group_id && (e.group_plots ?? 0) > 1 ? `repartido en ${e.group_plots} lotes` : null,
          textoDuracion(e.duration_min),
          e.created_by_name,
          e.notes,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span className="text-right font-medium text-tinta">{mm(e.gross_mm, riego ? 1 : 2)}</span>
      {puedeEditar ? (
        // contents: el enlace y Anular son celdas de la grilla (el formulario de anular ocupa la fila entera debajo).
        <span className="contents">
          {e.group_id ? (
            <Link
              to={`/campo/${campo}/agua?carga=${e.group_id}&lote=${lote}`}
              title="Corregir la carga"
              aria-label="Corregir la carga"
              className="flex h-7 w-7 items-center justify-center rounded-md text-texto-3 hover:bg-fondo hover:text-tinta"
            >
              <Pencil size={14} aria-hidden />
            </Link>
          ) : riego ? (
            <span />
          ) : (
            <button
              type="button"
              aria-expanded={corrigiendo}
              onClick={() => setCorrigiendo(!corrigiendo)}
              title="Corregir en este lote"
              aria-label="Corregir en este lote"
              className="flex h-7 w-7 items-center justify-center rounded-md text-texto-3 hover:bg-fondo hover:text-tinta"
            >
              <Pencil size={14} aria-hidden />
            </button>
          )}
          {riego || e.source === "lote" ? (
            <Anular id={e.id} grupo={e.group_id ?? null} lotes={e.group_plots ?? 1} alAnular={alCambiar} />
          ) : (
            <span />
          )}
          {corrigiendo ? (
            <CorregirLluviaLote
              lote={lote}
              dia={diaArg(e.started_at)}
              valor={medidas.length ? medidas.reduce((s, x) => s + x.gross_mm!, 0) : null}
              campo={corregida ? (e.field_mm ?? null) : delCampo.length ? delCampo.reduce((s, x) => s + x.gross_mm!, 0) : null}
              corregida={corregida}
              alCerrar={() => setCorrigiendo(false)}
              alCambiar={alCambiar}
            />
          ) : null}
        </span>
      ) : null}
      {corregida || e.source === "lote" ? (
        <span className="col-span-full -mt-1.5 text-xs text-texto-3">
          Solo en este lote{e.field_mm != null ? `; en el campo, ${mm(e.field_mm, 2)}` : ""}.
        </span>
      ) : null}
    </div>
  );
}

/** Las unidades de riego en las que está el lote hoy (D-147). */
function UnidadesDelLote({ campo, lote }: { campo: string; lote: string }) {
  const c = useConsulta(useCallback(() => riegoDelCampo(campo), [campo]));
  const us = unidadesDelLote(c.datos?.datos, lote);
  if (!us.length) return null;
  return (
    <p className="mb-2 text-[13px] text-texto-2">
      Se riega con{" "}
      {us.map((x, i) => (
        <span key={x.unidad.id}>
          {i ? (i === us.length - 1 ? " y " : ", ") : ""}
          <Link to={`/campo/${campo}/unidades`} className="font-medium text-tinta no-underline hover:underline">
            {x.unidad.name}
          </Link>
          {x.parte != null ? ` (${textoParte(x.parte)})` : ""}
        </span>
      ))}
      .
    </p>
  );
}

/** Anular un riego o una lluvia mal cargados: queda en el historial con el motivo, sin sumar. */
function Anular({
  id,
  grupo,
  lotes,
  alAnular,
}: {
  id: string;
  grupo: string | null;
  lotes: number;
  alAnular: () => void;
}) {
  const [toda, setToda] = useState(true);
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  if (!abierto)
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title="Anular"
        aria-label="Anular"
        className="flex h-7 w-7 items-center justify-center rounded-md text-texto-3 hover:bg-fondo hover:text-error"
      >
        <Ban size={14} aria-hidden />
      </button>
    );
  return (
    <form
      className="col-span-full flex flex-wrap items-center gap-2 pb-1"
      onSubmit={async (ev) => {
        ev.preventDefault();
        setTrabajando(true);
        const r =
          grupo && toda && lotes > 1
            ? await anularCarga(grupo, motivo)
            : await anularEvento(id, motivo);
        setTrabajando(false);
        if (!r.ok) return setError(r.mensaje);
        setAbierto(false);
        alAnular();
      }}
    >
      <input
        autoFocus
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        placeholder="Motivo (ej.: cargado dos veces)"
        aria-label="Motivo"
        className="h-[32px] min-w-[220px] flex-1 rounded-lg border border-linea px-2.5 text-[13px] outline-none focus:ring-2 focus:ring-acento-oscuro"
      />
      {grupo && lotes > 1 ? (
        <label className="flex items-center gap-1.5 text-xs text-texto-2">
          <input
            type="checkbox"
            className="h-3.5 w-3.5"
            checked={toda}
            onChange={(e) => setToda(e.target.checked)}
          />
          Toda la carga ({lotes} lotes)
        </label>
      ) : null}
      <Boton
        type="submit"
        variante="secundario"
        cargando={trabajando}
        disabled={!motivo.trim()}
      >
        Anular
      </Boton>
      <Boton type="button" variante="texto" onClick={() => setAbierto(false)}>
        Cancelar
      </Boton>
      {error ? (
        <span className="w-full text-xs text-error">{error}</span>
      ) : null}
    </form>
  );
}

/** Cambiar el nombre del lote sin redibujarlo. El nombre no se repite entre los lotes vigentes del campo. */
function Renombrar({
  lote,
  lotes,
  alCancelar,
  alGuardar,
}: {
  lote: { id: string; name: string };
  lotes: { id: string; name: string }[];
  alCancelar: () => void;
  alGuardar: () => void;
}) {
  const [nombre, setNombre] = useState(lote.name);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    setError(null);
    if (!nombre.trim()) return setError("Escribí un nombre.");
    if (nombre.trim() === lote.name) return alCancelar();
    if (loteConNombre(lotes, nombre, lote.id))
      return setError(`Ya hay un lote «${nombre.trim()}» en el campo: elegí otro nombre.`);
    setGuardando(true);
    const r = await renombrarLote(lote.id, nombre);
    setGuardando(false);
    if (!r.ok) return setError(r.mensaje);
    alGuardar();
  }

  return (
    <Tarjeta titulo="Cambiar nombre">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <Aviso mensaje={error} />
        <Campo etiqueta="Nombre del lote" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
        <div className="flex flex-wrap gap-2">
          <Boton type="submit" cargando={guardando}>
            Guardar nombre
          </Boton>
          <Boton variante="secundario" onClick={alCancelar} disabled={guardando}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}
