// Ficha de un equipo, como en la app: su estado (lo calcula la base, network_health), dónde estuvo,
// el nombre y quién tiene acceso (dueño o admin comparten). Bluetooth, la tarjeta SD y la
// calibración se hacen desde la app, en el campo.
import {
  Battery,
  Box,
  CalendarClock,
  Clock,
  Gauge,
  MapPin,
  RadioTower,
} from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";

import { Accesos } from "@/componentes/Accesos";
import { ConAyuda } from "@/componentes/Ayuda";
import { FraseEstado } from "@/componentes/EstadoEquipo";
import { FamiliaYCodigo, IconoFam } from "@/componentes/familia";
import { useGuia } from "@/componentes/Guia";
import { Barra, Contenido } from "@/componentes/Marco";
import { PasarA } from "@/componentes/PasarA";
import {
  Aviso,
  Boton,
  Cargando,
  Estado,
  FilaDato,
  Tarjeta,
  Titulo,
} from "@/componentes/ui";
import { nuevoCodigo } from "@/datos/administracion";
import { historialEquipo } from "@/datos/campos";
import {
  compartir,
  estadoEquipos,
  miembros,
  quitarAcceso,
  renombrarEquipo,
  textoCarcasa,
  textoSenal,
  ultimaCarcasa,
  ultimaSenal,
  type Senal,
} from "@/datos/equipos";
import { duracion, hace } from "@/datos/estado";
import { aliasPropio, familiaDeModelo, tituloEquipo } from "@/datos/familias";
import { fechaHoraArg } from "@/datos/grafico";
import { detalleCausa, nivel, saludRed, TEXTO_ESTADO } from "@/datos/salud";
import { AYUDA } from "@/datos/textos";
import { NIVELES_SENAL, nivelSenal, numerosSenal } from "@/datos/senal";
import { useConsulta } from "@/datos/useConsulta";
import { useSesion } from "@/sesion/SesionContexto";

const ROL = { owner: "Dueño", editor: "Editor", viewer: "Solo ver" } as const;
const fecha = (t: string) =>
  fechaHoraArg(t).slice(0, 10).split("-").reverse().join("/");

export function Equipo() {
  const { id = "" } = useParams();
  const { esAdmin, sesion } = useSesion();
  const c = useConsulta(
    useCallback(async () => {
      const [e, h, p] = await Promise.all([
        estadoEquipos(),
        saludRed(),
        historialEquipo(id),
      ]);
      const equipo = e.equipos.find((x) => x.id === id) ?? null;
      const [carcasa, senal] = equipo
        ? await Promise.all([ultimaCarcasa(id, equipo.type), ultimaSenal(id, equipo.type)])
        : [null, null];
      return {
        carcasa,
        senal,
        e: equipo,
        s: h.equipos.find((x) => x.device_id === id) ?? null,
        pasos: p.pasos,
        error: e.error ?? h.error ?? p.error,
      };
    }, [id]),
  );
  const e = c.datos?.e ?? null;
  const s = c.datos?.s ?? null;
  const familia = e ? familiaDeModelo(e.type) : null;
  const puedeEditar =
    esAdmin || e?.my_role === "owner" || e?.my_role === "editor";
  const puedeCompartir = esAdmin || e?.my_role === "owner";
  useGuia("equipo", !!e);

  return (
    <>
      <Barra
        migas={[
          { texto: "Equipos", a: "/equipos" },
          { texto: e ? tituloEquipo(e) : id },
        ]}
      >
        {e?.site_id ? (
          <Link
            to={`/sitio/${e.site_id}`}
            className="inline-flex h-[34px] items-center rounded-lg border border-boton bg-boton px-3 text-[13px] font-medium text-white no-underline hover:bg-boton-2"
          >
            Ver datos
          </Link>
        ) : null}
      </Barra>
      <Contenido ancho={1200}>
        <Aviso mensaje={c.error} />
        {c.cargando && !e ? <Cargando texto="Leyendo el equipo…" /> : null}
        {!c.cargando && !e && !c.error ? (
          <Aviso
            tipo="aviso"
            mensaje="No tenés acceso a este equipo o no existe."
          />
        ) : null}
        {e ? (
          <>
            <Titulo
              icono={
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-linea bg-tarjeta">
                  <IconoFam familia={familia} tamano={20} />
                </span>
              }
              titulo={tituloEquipo(e)}
              datos={
                <>
                  <FamiliaYCodigo familia={familia} codigo={e.id} />
                  {e.site_name ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin
                        size={14}
                        strokeWidth={1.9}
                        className="text-texto-3"
                        aria-hidden
                      />
                      {[e.site_name, e.plot_name, e.establishment_name]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  ) : null}
                </>
              }
            />
            {e.activity === "retired" ? (
              <Aviso
                tipo="aviso"
                mensaje="Equipo retirado: no carga datos ni se puede ubicar en un sitio. Sus datos quedan."
              />
            ) : null}
            <div className="flex flex-wrap items-start gap-4">
              <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
                {s && e.activity !== "retired" ? (
                  <Tarjeta titulo="Estado" guia="estado-equipo">
                    <div className="mb-2 flex flex-col gap-1.5">
                      {s.causes.length ? (
                        s.causes.map((k) => (
                          <div key={k.code} className="flex flex-col gap-0.5">
                            <FraseEstado s={{ ...s, causes: [k] }} />
                            {k.code === "sensores-sin-alta" && esAdmin ? (
                              <span className="flex flex-wrap gap-x-3 pl-3 text-xs">
                                {((k.data?.ids as string[] | undefined) ?? []).map((sid) => (
                                  <Link key={sid} to={`/admin/alta?id=${encodeURIComponent(sid)}`} className="font-mono text-acento-oscuro hover:underline">
                                    Dar de alta {sid}
                                  </Link>
                                ))}
                              </span>
                            ) : detalleCausa(k) ? (
                              <span className="pl-3 text-xs text-texto-3">
                                {detalleCausa(k)}
                              </span>
                            ) : null}
                          </div>
                        ))
                      ) : (
                        <Estado tipo={nivel(s) === "gris" ? "gris" : "ok"}>
                          {TEXTO_ESTADO[s.state] ?? s.state}
                        </Estado>
                      )}
                    </div>
                    <FilaDato icono={Clock} etiqueta="Último dato">
                      {s.last_reading_at
                        ? hace(s.last_reading_at)
                        : "Sin datos"}
                    </FilaDato>
                    {s.completeness_24h != null ? (
                      <FilaDato
                        icono={Gauge}
                        etiqueta={
                          <ConAyuda
                            que="lecturas en 24 h"
                            texto={AYUDA.lecturas24h}
                          >
                            Lecturas en 24 h
                          </ConAyuda>
                        }
                      >
                        {Math.round(s.completeness_24h * 100)} % de las
                        esperadas
                      </FilaDato>
                    ) : null}
                    {s.gateway_id ? (
                      <FilaDato icono={RadioTower} etiqueta="Recibe">
                        {s.gateway_id}
                      </FilaDato>
                    ) : null}
                    {s.clock_offset_s != null ? (
                      <FilaDato
                        icono={CalendarClock}
                        etiqueta="Reloj del equipo"
                      >
                        {Math.abs(s.clock_offset_s) < 60
                          ? "En hora"
                          : `Corrido ${duracion(Math.abs(s.clock_offset_s))}`}
                      </FilaDato>
                    ) : null}
                    {e.type !== "N01" ? (
                      <FilaDato icono={Battery} etiqueta="Batería">
                        {[
                          s.battery_pct != null ? `${s.battery_pct} %` : null,
                          s.battery_mv != null
                            ? `${(s.battery_mv / 1000).toFixed(2).replace(".", ",")} V`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Sin dato"}
                      </FilaDato>
                    ) : null}
                    {c.datos?.carcasa ? (
                      <FilaDato icono={Box} etiqueta="Carcasa">
                        {textoCarcasa(c.datos.carcasa, (f) => hace(f))}
                      </FilaDato>
                    ) : null}
                    {c.datos?.senal ? <FilaSenal senal={c.datos.senal} /> : null}
                  </Tarjeta>
                ) : null}
                <Tarjeta titulo="Historial de ubicaciones">
                  {c.datos?.pasos.length ? (
                    c.datos.pasos.map((p) => (
                      <FilaDato
                        key={`${p.site_id}-${p.start_at}`}
                        icono={MapPin}
                        etiqueta={[p.site_name, p.establishment_name]
                          .filter(Boolean)
                          .join(", ")}
                      >
                        {p.end_at
                          ? `${fecha(p.start_at)} a ${fecha(p.end_at)}`
                          : `desde ${fecha(p.start_at)}`}
                      </FilaDato>
                    ))
                  ) : (
                    <p className="text-[13px] text-texto-2">
                      Todavía no estuvo en ningún sitio.
                    </p>
                  )}
                </Tarjeta>
              </div>
              <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
                {esAdmin && !e.claimed && e.activity !== "retired" ? (
                  <CodigoNuevo id={e.id} />
                ) : null}
                {puedeEditar ? (
                  <Nombre
                    id={e.id}
                    actual={aliasPropio(e.alias, e.id)}
                    alCambiar={c.actualizar}
                  />
                ) : null}
                {puedeCompartir ? (
                  <AccesosEquipo id={e.id} miId={sesion?.user.id ?? ""} />
                ) : null}
                {e.my_role && !puedeCompartir ? (
                  <Tarjeta titulo="Tu acceso">
                    <p className="text-[13px] text-texto-2">{ROL[e.my_role]}</p>
                  </Tarjeta>
                ) : null}
                {esAdmin && e.claimed ? (
                  <PasarA
                    tipo="equipo"
                    id={e.id}
                    nombre={tituloEquipo(e)}
                    alTerminar={c.actualizar}
                  />
                ) : null}
              </div>
            </div>
            <p className="text-xs text-texto-3">
              Conectar por Bluetooth y bajar la tarjeta SD se hacen desde la
              app, en el campo.
            </p>
          </>
        ) : null}
      </Contenido>
    </>
  );
}

/**
 * Señal LoRa con una interpretación mínima (datos/senal.ts): el nivel por la mediana de las últimas
 * 24 h, qué significa y los números; la última lectura, al pasar el mouse.
 */
function FilaSenal({ senal }: { senal: Senal }) {
  const base = senal.mediana ?? { rssi: senal.rssi, snr: senal.snr, n: 1 };
  const nv = nivelSenal(base);
  const info = nv ? NIVELES_SENAL[nv] : null;
  const tipo = nv === "limite" ? "error" : nv === "debil" ? "aviso" : "ok";
  const numeros = base.rssi != null ? numerosSenal({ rssi: base.rssi, snr: base.snr }) : null;
  return (
    <FilaDato icono={RadioTower} etiqueta="Señal LoRa">
      <span className="flex flex-col items-end" title={`Última: ${textoSenal(senal, (f) => hace(f))}`}>
        {info ? <Estado tipo={tipo}>{info.nombre}</Estado> : null}
        <span className="text-[12px] text-texto-3">
          {info ? info.explicacion : ""}
          {numeros ? ` · ${senal.mediana ? "mediana 24 h: " : ""}${numeros}` : ""}
        </span>
      </span>
    </FilaDato>
  );
}

function Nombre({
  id,
  actual,
  alCambiar,
}: {
  id: string;
  actual: string | null;
  alCambiar: () => void;
}) {
  const [texto, setTexto] = useState(actual ?? "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    setGuardando(true);
    setError(null);
    const r = await renombrarEquipo(id, texto.trim());
    setGuardando(false);
    if (!r.ok) setError(r.mensaje);
    else alCambiar();
  }
  return (
    <Tarjeta titulo="Nombre del equipo">
      <form onSubmit={guardar} className="flex flex-wrap gap-2">
        <input
          value={texto}
          onChange={(ev) => setTexto(ev.target.value)}
          aria-label="Nombre del equipo"
          placeholder="Opcional: si no tiene, se ve el sitio"
          className="h-[34px] min-w-0 flex-1 rounded-lg border border-linea px-2.5 text-[13px] text-tinta outline-none focus:border-acento-oscuro"
        />
        <Boton
          type="submit"
          variante="secundario"
          cargando={guardando}
          disabled={texto.trim() === (actual ?? "")}
        >
          Guardar
        </Boton>
      </form>
      {error ? <p className="mt-2 text-xs text-error">{error}</p> : null}
    </Tarjeta>
  );
}

function AccesosEquipo({ id, miId }: { id: string; miId: string }) {
  const c = useConsulta(useCallback(() => miembros(id), [id]));
  return (
    <>
      {c.cargando ? <Cargando /> : null}
      <Accesos
        titulo="Quién tiene acceso"
        guia="accesos-equipo"
        tipo="equipo"
        id={id}
        miId={miId}
        miembros={c.datos?.miembros ?? []}
        gestiona
        compartir={(correo, rol) => compartir(id, correo, rol)}
        quitar={(usuario) => quitarAcceso(id, usuario)}
        alCambiar={() => void c.actualizar()}
        explicacion="Editor: ve los datos y puede ubicar, calibrar y configurar el equipo. Solo ver: ve el equipo y sus datos."
      />
    </>
  );
}

/** Equipo sin dueño (solo admin y staff): generar otro código de vinculación si se perdió. */
function CodigoNuevo({ id }: { id: string }) {
  const [codigo, setCodigo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  return (
    <Tarjeta titulo="Código de vinculación">
      <p className="text-[13px] text-texto-2">
        Este equipo todavía no tiene dueño. Si se perdió el código, generá uno
        nuevo: el anterior deja de servir.
      </p>
      <Aviso mensaje={error} />
      {codigo ? (
        <p className="py-3 text-center font-mono text-[28px] font-bold tracking-[0.2em] text-tinta select-all">
          {codigo}
        </p>
      ) : null}
      <div className="mt-3">
        <Boton
          variante="secundario"
          cargando={cargando}
          onClick={async () => {
            setCargando(true);
            setError(null);
            const r = await nuevoCodigo(id);
            setCargando(false);
            if (r.ok) setCodigo(r.codigo);
            else setError(r.mensaje);
          }}
        >
          Generar código nuevo
        </Boton>
      </div>
    </Tarjeta>
  );
}
