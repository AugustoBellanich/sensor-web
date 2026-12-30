// Datos de un sitio (D-39, D-40), como en la app: primero cómo está ahora (perfil de suelo o
// clima), después el período con su lectura y los gráficos, y la descarga. En la web "Ahora" queda
// en una columna angosta a la izquierda y el período ocupa el resto. La serie es del sitio: si se
// cambia el equipo, sigue. Cada uno ve lo que sus permisos le dejan (D-11).
import {
  Bell,
  ChevronRight,
  Cpu,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  MapPin,
  Settings2,
} from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";

import { ConAyuda } from "@/componentes/Ayuda";
import { ClimaCubierta } from "@/componentes/ClimaCubierta";
import {
  BateriaCorta,
  FamiliaYCodigo,
  HaceCorto,
  IconoFam,
} from "@/componentes/familia";
import { Grafico, type Serie } from "@/componentes/Grafico";
import {
  ConIcono,
  IconoIndice,
  INDICE,
  type ClaveIndice,
} from "@/componentes/Indice";
import { useGuia } from "@/componentes/Guia";
import { AvisoLectura, HoraLectura } from "@/componentes/Lectura";
import { Barra, Contenido } from "@/componentes/Marco";
import { Medidor } from "@/componentes/Medidor";
import {
  CuadroAire,
  TarjetasAire,
  useAireReciente,
} from "@/componentes/PanelAire";
import { Receptor } from "@/componentes/Receptor";
import { SelectorPeriodo } from "@/componentes/SelectorPeriodo";
import {
  Aviso,
  Cargando,
  Estado,
  FilaDato,
  Segmento,
  Tarjeta,
  Titulo,
} from "@/componentes/ui";
import {
  aguaUtilPerfil,
  estadoHidrico,
  fraseSobreCC,
  horas,
  hoyConUltima,
  num,
  referencias,
  resumenClima,
  resumenSuelo,
  UNIDADES,
  unidadesDisponibles,
  ZONAS,
  type Dia,
  type Referencias,
  type Unidad,
} from "@/datos/agro";
import { VIGENCIA, vigenciaPeriodo } from "@/datos/cache";
import { aliasPropio, familiaDeModelo } from "@/datos/familias";
import {
  fechaHoraArg,
  hoyArgentina,
  PERIODOS,
  rango,
  textoIntervalo,
  type Dias,
  type Periodo,
} from "@/datos/grafico";
import {
  escalaSuelo,
  fraseSuelo,
} from "@/datos/medidor";
import { estadoDeMarcas } from "@/datos/calibracion";
import { capasSuelo, ESTADO_CORTO, unidadDelSitio } from "@/datos/perfil";
import {
  descargarLecturas,
  type Formato,
  diarioSitio,
  infoSitio,
  serieCarcasa,
  serieSenal,
  aireHorario,
  MAX_DIAS_HORARIA,
  serieSitio,
  type InfoSitio,
  type PuntoCarcasa,
  type PuntoSenal,
  type LecturaAire,
  type PuntoSerie,
} from "@/datos/series";
import { aguaSitio, type AguaSitio } from "@/datos/sitios";
import { hojaMojada } from "@/datos/aire";
import { AYUDA } from "@/datos/textos";
import {
  mediana,
  NIVELES_SENAL,
  nivelSenal,
  NOTA_GRAFICO_SNR,
  SNR_ACEPTABLE,
  SNR_BUENA,
  SNR_DEBIL,
  SNR_MINIMO,
} from "@/datos/senal";
import { useConsulta } from "@/datos/useConsulta";

const COLOR_E = ["#2563eb", "#16a34a", "#ea580c"];
const COLOR_CARCASA = "#a16207"; // temperatura dentro de la caja, como en la app
const COLOR_SENAL = "#0e7490"; // señal LoRa (SNR), como en la app
const COLOR_REF_SENAL = "#b45309";
const TIERRA = ["#a9875a", "#8f6f45", "#755a36"];
const diaArg = (t: number) => fechaHoraArg(t).slice(0, 10);
const fecha = (t: string) =>
  fechaHoraArg(t).slice(0, 10).split("-").reverse().join("/");

/** Qué parte del período no se pudo leer, con su mensaje. */
type Falla = { serie: string | null; dias: string | null; agua: string | null };

export function Sitio() {
  const { id = "" } = useParams();
  const c = useConsulta(
    useCallback(() => infoSitio(id), [id]),
    `sitio:${id}`,
    VIGENCIA.ahora,
  );
  const info = c.datos?.info ?? null;
  const [periodo, setPeriodo] = useState<Periodo>("7d");
  const [dias, setDias] = useState<Dias | null>(null);
  const primero = info
    ? ([info.b01?.first, info.c01?.first].filter(Boolean).sort()[0] ?? null)
    : null;
  // Solo "Todo" necesita saber desde cuándo hay datos: así los demás no se piden dos veces al abrir.
  const inicio = periodo === "todo" ? primero : null;
  const conSuelo = !!info?.b01;

  const cargarPeriodo = useCallback(async () => {
    const r = rango(periodo, Date.now(), inicio, dias);
    if (!r)
      return {
        b01: [] as PuntoSerie[],
        c01: [] as PuntoSerie[],
        carcasa: [] as PuntoCarcasa[],
        senal: [] as PuntoSenal[],
        dias: [] as Dia[],
        agua: [] as AguaSitio[],
        falla: { serie: null, dias: null, agua: null } as Falla,
        error: null,
        incompleto: true,
        r: null,
      };
    const [s, d, w, k, sl] = await Promise.all([
      serieSitio(id, r.desde, r.hasta, r.intervalo),
      diarioSitio(id, diaArg(r.desde), diaArg(r.hasta)),
      aguaSitio(id, r.desde, r.hasta),
      serieCarcasa(id, r.desde, r.hasta, r.intervalo),
      serieSenal(id, r.desde, r.hasta, r.intervalo),
    ]);
    return {
      b01: s.b01,
      c01: s.c01,
      carcasa: k ?? [],
      senal: sl ?? [],
      dias: d.dias,
      agua: w.eventos,
      falla: { serie: s.error, dias: d.error, agua: w.error } as Falla,
      error: s.error ?? d.error ?? w.error,
      incompleto: !k || !sl,
      r,
    };
  }, [id, periodo, dias, inicio]);
  const hoyArg = hoyArgentina();
  const s = useConsulta(
    cargarPeriodo,
    `sitio:${id}:${periodo}${periodo === "fechas" && dias ? `:${dias.desde}:${dias.hasta}` : ""}`,
    vigenciaPeriodo(
      periodo,
      dias ? [dias.desde, dias.hasta].sort()[1] : null,
      hoyArg,
    ),
  );
  const r = s.datos?.r ?? null;
  const hayDatos = !!(info?.b01 || info?.c01);
  useGuia("sitio", hayDatos && !!s.datos);
  const d = info?.device ?? null;
  const familia = d ? familiaDeModelo(d.type) : null;
  const ultimo = info?.last_b01 ?? info?.last_c01 ?? null;
  const ultimoAire = info?.last_c01 ?? null;
  const hoy = hoyConUltima(
    (s.datos?.dias ?? []).find((x) => x.family === "C01" && x.dia === hoyArg) ??
      null,
    ultimoAire,
    !!ultimoAire && diaArg(Date.parse(ultimoAire.t)) === hoyArg,
  );

  return (
    <>
      <Barra
        migas={[
          { texto: "Inicio", a: "/" },
          ...(info?.establishment_id
            ? [
                {
                  texto: info.establishment_name ?? "Campo",
                  a: `/campo/${info.establishment_id}`,
                },
              ]
            : []),
          ...(info?.plot_name ? [{ texto: info.plot_name }] : []),
          { texto: info?.name ?? "Sitio" },
        ]}
      >
        {info?.establishment_id ? (
          <Link
            to={`/sitio/${info.id}/gestion`}
            title="Cambiar el sitio o su equipo"
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-white px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
          >
            <Settings2 size={15} strokeWidth={1.9} aria-hidden />
            Sitio
          </Link>
        ) : null}
        {d ? (
          <Link
            to={`/equipo/${d.id}`}
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-white px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
          >
            <Cpu size={15} strokeWidth={1.9} aria-hidden />
            Equipo
          </Link>
        ) : null}
        {info?.establishment_id ? (
          <Link
            to={`/alertas/nueva?sitio=${info.id}&campo=${info.establishment_id}`}
            title="Armar una alerta para este sitio"
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-white px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
          >
            <Bell size={15} strokeWidth={1.9} aria-hidden />
            Avisarme
          </Link>
        ) : null}
        {info && hayDatos ? (
          <Descarga
            info={info}
            rangoActual={() => rango(periodo, Date.now(), primero, dias)}
          />
        ) : null}
      </Barra>
      <Contenido>
        <AvisoLectura consultas={[c, s]} />
        {c.cargando && !info ? <Cargando texto="Leyendo el sitio…" /> : null}
        {!c.cargando && !info && !c.error ? (
          <Aviso
            tipo="aviso"
            mensaje="No tenés acceso a este sitio o no existe."
          />
        ) : null}
        {info ? (
          <Titulo
            icono={
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-linea bg-white">
                <IconoFam familia={familia} tamano={20} />
              </span>
            }
            titulo={info.name}
            datos={
              <>
                {d ? (
                  <FamiliaYCodigo
                    familia={familia}
                    codigo={
                      aliasPropio(d.alias, d.id)
                        ? `${d.id} · ${aliasPropio(d.alias, d.id)}`
                        : d.id
                    }
                  />
                ) : (
                  <span>Sin equipo</span>
                )}
                {info.plot_name || info.establishment_name ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin
                      size={14}
                      strokeWidth={1.9}
                      className="text-texto-3"
                      aria-hidden
                    />
                    {info.plot_name ?? info.establishment_name}
                  </span>
                ) : null}
                {ultimo ? <HaceCorto fecha={ultimo.t} /> : null}
                {ultimo &&
                "battery_pct" in ultimo &&
                ultimo.battery_pct != null ? (
                  <BateriaCorta pct={ultimo.battery_pct} />
                ) : null}
              </>
            }
          />
        ) : null}
        {info && !hayDatos && d?.type === "N01" ? <Receptor id={d.id} /> : null}
        {info && !hayDatos && d?.type !== "N01" ? (
          <Tarjeta>
            <p className="text-[13px] text-texto-2">
              Este sitio todavía no tiene datos.
              {conCalibracion(info)
                ? " La calibración se puede cargar antes de recibir lecturas: los mV se convertirán a humedad con ella."
                : ""}
            </p>
            {conCalibracion(info) ? (
              <span className="flex flex-wrap gap-x-5">
                <EnlaceCalibracion id={info.id} texto="Cargar la calibración" />
                <EnlaceCalibracion
                  id={info.id}
                  texto="Describir el suelo"
                  a="suelo"
                />
              </span>
            ) : null}
          </Tarjeta>
        ) : null}
        {info && hayDatos ? (
          <div className="flex flex-wrap items-start gap-4">
            {/* Con aire la columna es más alta que la pantalla: si quedara fija, taparía sus últimas tarjetas. */}
            <div
              className={`flex min-w-[290px] flex-[0_1_340px] flex-col gap-4 ${info.c01 ? "" : "lg:sticky lg:top-[84px]"}`}
            >
              {info.b01 ? <PerfilSuelo info={info} /> : null}
              {info.c01 && info.last_c01 ? (
                <ClimaAhora info={info} a={info.last_c01} hoy={hoy} />
              ) : null}
              <ElSitio info={info} />
            </div>
            <div className="flex min-w-0 flex-[1_1_560px] flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div data-guia="periodo">
                  <SelectorPeriodo
                    opciones={PERIODOS}
                    periodo={periodo}
                    dias={dias}
                    minimo={primero ? diaArg(Date.parse(primero)) : undefined}
                    alCambiar={(p, d) => {
                      setPeriodo(p);
                      setDias(d);
                    }}
                  />
                </div>
                {s.cambiando ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-texto-2"
                  >
                    <LoaderCircle
                      size={14}
                      className="animate-spin"
                      aria-hidden
                    />
                    Actualizando el período…
                  </span>
                ) : r ? (
                  <span className="inline-flex flex-wrap items-center gap-x-3 text-xs text-texto-3">
                    Promedios cada {textoIntervalo(r.intervalo)}
                    <HoraLectura consultas={[s, c]} />
                  </span>
                ) : null}
              </div>
              {r && s.datos ? (
                <div
                  aria-busy={s.cambiando || undefined}
                  className={`flex flex-col gap-3.5 transition-opacity ${s.cambiando ? "pointer-events-none opacity-45" : ""}`}
                >
                  <Periodo
                    sitio={id}
                    desde={r.desde}
                    hasta={r.hasta}
                    dias={s.datos.dias}
                    suelo={conSuelo}
                    agua={s.datos.falla.agua ? null : s.datos.agua}
                  />
                  {s.datos.falla.serie ? (
                    <Tarjeta>
                      <p className="text-[13px] text-texto-2">
                        No se pudieron leer los gráficos del período.
                      </p>
                    </Tarjeta>
                  ) : null}
                  {info.b01 && !s.datos.falla.serie ? (
                    <Suelo
                      info={info}
                      serie={s.datos.b01}
                      agua={s.datos.agua}
                      desde={r.desde}
                      hasta={r.hasta}
                      intervalo={r.intervalo}
                    />
                  ) : null}
                  {info.c01 && !s.datos.falla.serie ? (
                    <Aire
                      serie={s.datos.c01}
                      desde={r.desde}
                      hasta={r.hasta}
                      intervalo={r.intervalo}
                    />
                  ) : null}
                  {info.c01 ? (
                    <ClimaCubierta
                      sitio={info.id}
                      desde={r.desde}
                      hasta={r.hasta}
                    />
                  ) : null}
                  {s.datos.carcasa.length ? (
                    <Tarjeta>
                      <Grafico
                        titulo="Temperatura de la carcasa"
                        unidad="°C"
                        decimales={1}
                        alto={130}
                        nota="Interior de la carcasa (DS3231, ±3 °C); llega por LoRa o desde la SD."
                        tiempos={s.datos.carcasa.map((p) => Date.parse(p.t))}
                        series={[
                          {
                            nombre: "Carcasa",
                            color: COLOR_CARCASA,
                            valores: s.datos.carcasa.map((p) => p.case_temp),
                          },
                        ]}
                        banda={{
                          nombre: "Mín–máx",
                          color: COLOR_CARCASA,
                          min: s.datos.carcasa.map((p) => p.case_temp_min),
                          max: s.datos.carcasa.map((p) => p.case_temp_max),
                        }}
                        desde={r.desde}
                        hasta={r.hasta}
                        intervaloS={r.intervalo}
                      />
                    </Tarjeta>
                  ) : null}
                  {s.datos.senal.length ? (
                    <Tarjeta>
                      <GraficoSenal
                        puntos={s.datos.senal}
                        desde={r.desde}
                        hasta={r.hasta}
                        intervalo={r.intervalo}
                      />
                    </Tarjeta>
                  ) : null}
                  {s.datos.falla.serie ? null : (
                    <Tarjeta>
                      <Grafico
                        titulo="Batería"
                        unidad="%"
                        alto={110}
                        tiempos={(conSuelo ? s.datos.b01 : s.datos.c01).map(
                          (p) => Date.parse(p.t),
                        )}
                        series={[
                          {
                            nombre: "Batería",
                            color: "#64748b",
                            valores: (conSuelo ? s.datos.b01 : s.datos.c01).map(
                              (p) => p.battery_pct,
                            ),
                          },
                        ]}
                        desde={r.desde}
                        hasta={r.hasta}
                        intervaloS={r.intervalo}
                      />
                    </Tarjeta>
                  )}
                </div>
              ) : (
                <Tarjeta>
                  <Cargando texto="Leyendo el período…" />
                </Tarjeta>
              )}
            </div>
          </div>
        ) : null}
      </Contenido>
    </>
  );
}

/** Bajar las lecturas del período: planilla (.xlsx, abre en Excel y Google Sheets) o CSV para análisis. */
/**
 * SNR de la señal LoRa por intervalo (F36, H17), con las líneas de los niveles y la franja en la que el
 * receptor ya casi no entiende los paquetes. Al lado del título, el nivel del período (mediana).
 */
function GraficoSenal({
  puntos,
  desde,
  hasta,
  intervalo,
}: {
  puntos: PuntoSenal[];
  desde: number;
  hasta: number;
  intervalo: number;
}) {
  const m = mediana(puntos.map((p) => p.snr));
  const nv = nivelSenal({ rssi: mediana(puntos.map((p) => p.rssi)), snr: m });
  const info = nv ? NIVELES_SENAL[nv] : null;
  const tipo = nv === "limite" ? "error" : nv === "debil" ? "aviso" : "ok";
  return (
    <Grafico
      titulo="Señal LoRa (SNR)"
      unidad="dB"
      decimales={1}
      alto={150}
      nota={NOTA_GRAFICO_SNR}
      accion={
        info ? (
          <Estado tipo={tipo}>{`${info.nombre}: ${info.explicacion}`}</Estado>
        ) : undefined
      }
      tiempos={puntos.map((p) => Date.parse(p.t))}
      series={[
        {
          nombre: "SNR",
          color: COLOR_SENAL,
          valores: puntos.map((p) => p.snr),
          referencia: {
            desde: SNR_MINIMO,
            hasta: SNR_DEBIL,
            color: COLOR_REF_SENAL,
            lineas: [
              { valor: SNR_BUENA, etiqueta: "buena" },
              { valor: SNR_ACEPTABLE, etiqueta: "aceptable" },
              { valor: SNR_DEBIL, etiqueta: "débil" },
              { valor: SNR_MINIMO, etiqueta: "no llega" },
            ],
          },
        },
      ]}
      banda={{
        nombre: "Peor lectura",
        color: COLOR_SENAL,
        min: puntos.map((p) => p.snr_min),
        max: puntos.map((p) => p.snr),
      }}
      desde={desde}
      hasta={hasta}
      intervaloS={intervalo}
    />
  );
}

function Descarga({
  info,
  rangoActual,
}: {
  info: InfoSitio;
  /** Se calcula al tocar: los gráficos pueden ser de hace unos minutos y la descarga llega hasta ahora. */
  rangoActual: () => { desde: number; hasta: number } | null;
}) {
  const [bajando, setBajando] = useState<Formato | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  async function bajar(formato: Formato) {
    const r = rangoActual();
    if (!r) return;
    setBajando(formato);
    setMensaje(null);
    const res = await descargarLecturas(info, r.desde, r.hasta, formato);
    setBajando(null);
    setMensaje(
      res.ok
        ? `${res.filas?.toLocaleString("es-AR")} lecturas`
        : (res.mensaje ?? "No se pudo armar el archivo."),
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      {mensaje ? <span className="text-xs text-texto-3">{mensaje}</span> : null}
      <span
        data-guia="descarga"
        className="inline-flex overflow-hidden rounded-lg border border-linea bg-white"
      >
        <button
          type="button"
          disabled={!!bajando}
          onClick={() => void bajar("xlsx")}
          title="Planilla de cálculo (.xlsx): se abre en Excel, Google Sheets o LibreOffice"
          className="inline-flex h-[32px] items-center gap-1.5 px-3 text-[13px] font-medium text-texto-2 hover:bg-fondo hover:text-tinta disabled:opacity-50"
        >
          {bajando === "xlsx" ? (
            <LoaderCircle size={15} className="animate-spin" aria-hidden />
          ) : (
            <FileSpreadsheet
              size={16}
              strokeWidth={1.9}
              className="text-[#107c41]"
              aria-hidden
            />
          )}
          Planilla
        </button>
        <button
          type="button"
          disabled={!!bajando}
          onClick={() => void bajar("csv")}
          title="CSV (texto separado por comas), para R, Python u otros programas"
          className="inline-flex h-[32px] items-center gap-1 border-l border-linea px-2.5 text-[12px] font-medium text-texto-3 hover:bg-fondo hover:text-tinta disabled:opacity-50"
        >
          {bajando === "csv" ? (
            <LoaderCircle size={13} className="animate-spin" aria-hidden />
          ) : (
            <FileText size={13} strokeWidth={1.9} aria-hidden />
          )}
          CSV
        </button>
      </span>
    </span>
  );
}

function ElSitio({ info }: { info: InfoSitio }) {
  const datos = [info.b01, info.c01].filter(
    (x): x is NonNullable<typeof x> => !!x,
  );
  const n = datos.reduce((a, x) => a + x.n, 0);
  const desde = datos.map((x) => x.first).sort()[0];
  const textura = info.electrodes.find((e) => e.texture)?.texture;
  return (
    <Tarjeta titulo="El sitio">
      {info.device ? (
        <FilaDato icono={INDICE.equipo.icono} etiqueta="Equipo desde">
          {fecha(info.device.since)}
        </FilaDato>
      ) : null}
      {n ? (
        <FilaDato icono={INDICE.lecturas.icono} etiqueta="Lecturas">
          {n.toLocaleString("es-AR")}
        </FilaDato>
      ) : null}
      {desde ? (
        <FilaDato icono={INDICE.desde.icono} etiqueta="Datos desde">
          {fecha(desde)}
        </FilaDato>
      ) : null}
      {info.b01 ? (
        <FilaDato icono={INDICE.suelo.icono} etiqueta="Suelo">
          {textura
            ? `${textura}${info.electrodes.some((e) => e.calibrated) ? " (calibrado)" : ""}`
            : info.electrodes.some((e) => e.calibrated)
              ? "Calibrado"
              : "Sin calibración"}
        </FilaDato>
      ) : null}
      {conCalibracion(info) ? (
        <span data-guia="calibracion" className="flex flex-wrap gap-x-5">
          <EnlaceCalibracion id={info.id} texto="Ver la calibración" />
          <EnlaceCalibracion id={info.id} texto="Suelo del sitio" a="suelo" />
        </span>
      ) : null}
    </Tarjeta>
  );
}

/**
 * La calibración es del sitio (D-41) y se carga sin el equipo ni lecturas: profundidad, suelo y
 * puntos con el mV escrito a mano. Como en la app: si el equipo es un B01 o todavía no hay equipo.
 */
function conCalibracion(info: InfoSitio): boolean {
  return info.b01 !== null || !info.device || info.device.type === "B01";
}

function EnlaceCalibracion({
  id,
  texto,
  a = "calibracion",
}: {
  id: string;
  texto: string;
  a?: "calibracion" | "suelo";
}) {
  return (
    <Link
      to={`/sitio/${id}/${a}`}
      className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
    >
      {texto}
      <ChevronRight size={14} aria-hidden />
    </Link>
  );
}

// ------------------------------------------------------------------ suelo

function PerfilSuelo({ info }: { info: InfoSitio }) {
  const ult = info.last_b01;
  const capas = useMemo(() => capasSuelo(info), [info]);
  const unidad = unidadDelSitio(info);
  const u = UNIDADES[unidad];
  const perfil = aguaUtilPerfil(capas);
  const sobreCC = fraseSobreCC(perfil.sobreCC);
  if (!ult) return null;
  return (
    <Tarjeta
      guia="ahora"
      titulo={
        <ConAyuda que="PMP, CC y SAT" texto={AYUDA.zonasSuelo}>
          Ahora
        </ConAyuda>
      }
      derecha={<HaceCorto fecha={ult.t} />}
    >
      <div className="mb-1 flex items-end justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-xs text-texto-3">
            <ConAyuda que="agua útil del perfil" texto={AYUDA.aguaUtil}>
              <ConIcono que="aguaUtil">Agua útil del perfil</ConIcono>
            </ConAyuda>
          </span>
          {perfil.pct != null ? (
            <span className="text-[28px] leading-tight font-semibold text-[#047857]">
              {Math.round(perfil.pct)} %
            </span>
          ) : unidad === "mv" ? (
            <span className="text-base font-semibold text-tinta">
              Sin calibración
            </span>
          ) : (
            <span className="flex flex-col">
              <span className="text-[13px] text-texto-3">
                Faltan PMP y CC del suelo
              </span>
              {conCalibracion(info) ? (
                <EnlaceCalibracion id={info.id} texto="Cargar umbrales" />
              ) : null}
            </span>
          )}
          {sobreCC ? (
            <span className="text-[11.5px] text-[#0369a1]">{sobreCC}</span>
          ) : null}
        </div>
        <div className="flex flex-col items-end">
          <span className="text-xs text-texto-3">Temp. del suelo</span>
          <span className="inline-flex items-center gap-1 text-[22px] font-semibold text-tinta">
            <IconoIndice que="tempSuelo" tamano={16} />
            {num(ult.soil_temp)} °C
          </span>
        </div>
      </div>
      {unidad !== "mv" ? (
        <span className="mt-2 block text-xs text-texto-3">
          Humedad del suelo
        </span>
      ) : null}
      {capas.map((k, n) => (
        <div
          key={k.i}
          className="flex items-center gap-3 border-t border-separador py-2.5 first:border-t-0"
        >
          <span
            className="flex h-[34px] w-[34px] shrink-0 flex-col items-center justify-center rounded-lg text-xs leading-tight font-semibold text-white"
            style={{ background: TIERRA[n] }}
            title={`Sonda S${k.i}`}
          >
            {k.profundidad ?? `S${k.i}`}
            {k.profundidad != null ? (
              <span className="text-[9.5px] font-normal">cm</span>
            ) : null}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span
              className="text-[15px] font-semibold"
              style={{ color: colorValor(k.valor, k.refs) }}
            >
              {num(k.valor, u.decimales)} {u.corto}
            </span>
            {k.refs && k.valor != null ? (
              <Medidor
                escala={escalaSuelo(k.refs, k.valor)}
                valor={k.valor}
                nombre={`Sonda S${k.i}`}
                oracion={fraseSuelo(k.valor, k.refs)}
              />
            ) : (
              <span className="text-xs text-texto-3">
                {unidad === "mv"
                  ? `${num(k.mv, 0)} mV`
                  : ESTADO_CORTO[
                      estadoDeMarcas(ult.qc_flags, k.i) ?? "calibrado"
                    ]}
              </span>
            )}
          </div>
        </div>
      ))}
    </Tarjeta>
  );
}

/** Color del valor según su zona hídrica (el mismo de la app). */
function colorValor(v: number | null, r: Referencias | null): string {
  const est = r ? estadoHidrico(v, r) : null;
  return est ? ZONAS[est.zona].color : "#0f172a";
}

function Suelo({
  info,
  serie,
  agua,
  desde,
  hasta,
  intervalo,
}: {
  info: InfoSitio;
  serie: PuntoSerie[];
  agua: AguaSitio[];
  desde: number;
  hasta: number;
  intervalo: number;
}) {
  const disponibles = useMemo(
    () =>
      unidadesDisponibles([
        ...(info.last_b01 ? [info.last_b01] : []),
        ...serie,
      ]),
    [info, serie],
  );
  const [elegida, setElegida] = useState<Unidad | null>(null);
  const unidad =
    elegida && disponibles.includes(elegida) ? elegida : disponibles[0];
  const u = UNIDADES[unidad];
  const tiempos = useMemo(() => serie.map((p) => Date.parse(p.t)), [serie]);
  const humedad: Serie[] = ([1, 2, 3] as const).map((i) => {
    const e = info.electrodes.find((x) => x.index === i);
    const refs = referencias(e, unidad);
    return {
      nombre: e?.depth != null ? `${e.depth} cm` : `S${i}`,
      color: COLOR_E[i - 1],
      valores: serie.map((p) => p[`e${i}_${unidad}`]),
      referencia: refs
        ? {
            desde: refs.pmp,
            hasta: refs.cc,
            color: "#059669",
            lineas: [
              { valor: refs.cc, etiqueta: "CC" },
              { valor: refs.pmp, etiqueta: "PMP" },
              { valor: refs.sat, etiqueta: "SAT" },
            ],
          }
        : null,
    };
  });
  const hayRefs = humedad.some((h) => h.referencia);
  return (
    <>
      <Tarjeta>
        <Grafico
          accion={
            disponibles.length > 1 ? (
              <Segmento
                etiqueta="Unidad"
                opciones={disponibles.map((x) => ({
                  valor: x,
                  texto: UNIDADES[x].corto,
                }))}
                valor={unidad}
                alCambiar={setElegida}
              />
            ) : null
          }
          titulo={
            unidad === "mv" ? "Humedad del suelo (señal)" : "Humedad del suelo"
          }
          unidad={u.simbolo}
          decimales={u.decimales}
          tiempos={tiempos}
          series={humedad}
          aislable
          agua={agua.map((a) => ({
            t: Date.parse(a.started_at),
            mm: a.gross_mm,
            tipo: a.kind,
          }))}
          desde={desde}
          hasta={hasta}
          intervaloS={intervalo}
          alto={260}
          nota={[
            hayRefs
              ? "Tocá una profundidad para verla sola, con su franja de agua útil (entre PMP y CC)."
              : null,
            unidad === "mv" ? "Más mV = suelo más seco." : null,
          ]
            .filter(Boolean)
            .join(" ")}
        />
      </Tarjeta>
      <Tarjeta>
        <Grafico
          titulo="Temperatura del suelo"
          unidad="°C"
          decimales={1}
          tiempos={tiempos}
          series={[
            {
              nombre: "Promedio",
              color: "#dc2626",
              valores: serie.map((p) => p.soil_temp),
            },
          ]}
          banda={{
            nombre: "Mín. y máx.",
            color: "#dc2626",
            min: serie.map((p) => p.soil_temp_min),
            max: serie.map((p) => p.soil_temp_max),
          }}
          desde={desde}
          hasta={hasta}
          intervaloS={intervalo}
          alto={150}
        />
      </Tarjeta>
    </>
  );
}

// ------------------------------------------------------------------ clima

function ClimaAhora({
  info,
  a,
  hoy,
}: {
  info: InfoSitio;
  a: LecturaAire;
  hoy: Dia | null;
}) {
  const aire = useAireReciente(info.id, a.t);
  return (
    <>
      <Tarjeta titulo="Ahora" guia="ahora" derecha={<HaceCorto fecha={a.t} />}>
        <div className="grid grid-cols-2 gap-3">
          <Grande
            etiqueta="Temperatura"
            color="#dc2626"
            icono={<IconoIndice que="temperatura" tamano={20} />}
            valor={num(a.air_temp)}
            unidad="°C"
          />
          <Grande
            etiqueta="Humedad"
            color="#2563eb"
            icono={<IconoIndice que="humedad" tamano={20} />}
            valor={num(a.humidity, 0)}
            unidad="%"
          />
        </div>
      </Tarjeta>
      <TarjetasAire a={a} campo={info.establishment_id} aire={aire} />
      {hoy ? (
        <Tarjeta titulo="Hoy">
          <div className="grid grid-cols-2 gap-3">
            <Celda
              titulo={<ConIcono que="minima">Mínima</ConIcono>}
              valor={`${num(hoy.tmin)} °C`}
            />
            <Celda
              titulo={<ConIcono que="maxima">Máxima</ConIcono>}
              valor={`${num(hoy.tmax)} °C`}
            />
            {hoy.horas_frio ? (
              <Celda
                titulo={
                  <ConAyuda que="horas de frío" texto={AYUDA.horasFrio}>
                    <ConIcono que="horasFrio">Horas de frío</ConIcono>
                  </ConAyuda>
                }
                valor={horas(hoy.horas_frio)}
                nota="≤ 7,2 °C"
              />
            ) : null}
            {hoy.horas_helada ? (
              <Celda
                titulo={
                  <ConAyuda que="horas de helada" texto={AYUDA.horasHelada}>
                    <ConIcono que="horasHelada">Horas de helada</ConIcono>
                  </ConAyuda>
                }
                valor={horas(hoy.horas_helada)}
                nota="≤ 0 °C"
              />
            ) : null}
          </div>
        </Tarjeta>
      ) : null}
    </>
  );
}

function Grande({
  etiqueta,
  color,
  icono,
  valor,
  unidad,
}: {
  etiqueta: string;
  color: string;
  icono: ReactNode;
  valor: string;
  unidad: string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs" style={{ color }}>
        {etiqueta}
      </span>
      <span className="flex items-center gap-1.5">
        <span style={{ color }}>{icono}</span>
        <span className="text-[28px] leading-tight font-semibold text-tinta">
          {valor}
          <span className="text-sm font-normal text-texto-2"> {unidad}</span>
        </span>
      </span>
    </div>
  );
}

function Celda({
  titulo,
  valor,
  nota,
}: {
  titulo: ReactNode;
  valor: string;
  nota?: string;
}) {
  return (
    <div className="flex flex-col">
      <span className="text-xs text-texto-3">{titulo}</span>
      <span className="text-base font-semibold text-tinta">{valor}</span>
      {nota ? <span className="text-[11.5px] text-texto-3">{nota}</span> : null}
    </div>
  );
}

function Aire({
  serie,
  desde,
  hasta,
  intervalo,
}: {
  serie: PuntoSerie[];
  desde: number;
  hasta: number;
  intervalo: number;
}) {
  const tiempos = useMemo(() => serie.map((p) => Date.parse(p.t)), [serie]);
  const comun = { tiempos, desde, hasta, intervaloS: intervalo };
  return (
    <>
      <Tarjeta>
        <Grafico
          titulo="Temperatura del aire"
          unidad="°C"
          decimales={1}
          series={[
            {
              nombre: "Promedio",
              color: "#dc2626",
              valores: serie.map((p) => p.air_temp),
            },
          ]}
          banda={{
            nombre: "Mín. y máx.",
            color: "#dc2626",
            min: serie.map((p) => p.air_temp_min),
            max: serie.map((p) => p.air_temp_max),
          }}
          alto={220}
          {...comun}
        />
      </Tarjeta>
      <Tarjeta>
        <Grafico
          titulo="Humedad relativa del aire"
          unidad="%"
          series={[
            {
              nombre: "Humedad",
              color: "#2563eb",
              valores: serie.map((p) => p.humidity),
            },
          ]}
          alto={170}
          {...comun}
        />
      </Tarjeta>
      <CuadroAire
        serie={serie}
        intervalo={intervalo}
        desde={desde}
        hasta={hasta}
      />
    </>
  );
}

// ------------------------------------------------------------------ durante el período

/**
 * Hoja mojada probable del período, por días enteros como los demás índices de la franja. Se pide aparte, por
 * hora: la serie del gráfico puede tener promedios más largos.
 */
function useHojaMojada(
  sitio: string,
  desde: number,
  hasta: number,
  activo: boolean,
): { valor: string; nota?: string } {
  const inicio = Date.parse(`${diaArg(desde)}T00:00:00-03:00`);
  const largo = hasta - inicio > MAX_DIAS_HORARIA * 86400e3;
  const c = useConsulta(
    useCallback(async () => {
      if (!activo || largo) return { m: null, error: null };
      const x = await aireHorario(sitio, inicio, hasta);
      return { m: x.error ? null : hojaMojada(x.puntos), error: x.error };
    }, [sitio, inicio, hasta, activo, largo]),
  );
  if (largo) return { valor: "—", nota: `hasta ${MAX_DIAS_HORARIA} días` };
  const m = c.datos?.m;
  if (!m) return { valor: c.cargando ? "…" : "—" };
  if (!m.conDatos) return { valor: "—" };
  const total = Math.round((hasta - inicio) / 3600e3);
  return {
    valor: `${m.horas} h`,
    nota:
      m.conDatos < total * 0.9
        ? `con ${m.conDatos} de ${total} h de datos`
        : m.horas
          ? `hasta ${m.seguidas} h seguidas`
          : "estimada",
  };
}

function Periodo({
  sitio,
  desde,
  hasta,
  dias,
  suelo,
  agua,
}: {
  sitio: string;
  desde: number;
  hasta: number;
  dias: Dia[];
  suelo: boolean;
  /** null: no se pudo leer (no es "cero riegos"). */
  agua: AguaSitio[] | null;
}) {
  const mojada = useHojaMojada(sitio, desde, hasta, !suelo);
  const celdas: {
    que: ClaveIndice;
    titulo: string;
    valor: string;
    nota?: string;
    ayuda?: string;
  }[] = [];
  if (suelo) {
    const rs = resumenSuelo(dias);
    const riegos = agua?.filter((a) => a.kind === "riego");
    const lluvias = agua?.filter((a) => a.kind === "lluvia");
    const suma = (l: AguaSitio[]) =>
      `${Math.round(l.reduce((s, a) => s + (a.gross_mm ?? 0), 0))} mm`;
    celdas.push({
      que: "riego",
      titulo: "Riegos cargados",
      valor: riegos ? String(riegos.length) : "—",
      nota: riegos?.length ? suma(riegos) : undefined,
    });
    celdas.push({
      que: "lluvia",
      titulo: "Lluvias cargadas",
      valor: lluvias ? String(lluvias.length) : "—",
      nota: lluvias?.length ? suma(lluvias) : undefined,
    });
    celdas.push({
      que: "tempSuelo",
      titulo: "Temp. del suelo",
      valor: `${num(rs.media)} °C`,
      nota: rs.dias
        ? `promedio de ${rs.dias} ${rs.dias === 1 ? "día" : "días"}`
        : undefined,
    });
    celdas.push({
      que: "amplitud",
      titulo: "Amplitud diaria",
      valor: `${num(rs.amplitud)} °C`,
      nota: "máxima menos mínima",
      ayuda: AYUDA.amplitud,
    });
  } else {
    const rc = resumenClima(dias);
    celdas.push({
      que: "temperatura",
      titulo: "Mínima y máxima",
      valor: `${num(rc.tmin)} a ${num(rc.tmax)} °C`,
    });
    celdas.push({
      que: "horasFrio",
      titulo: "Horas de frío",
      valor: rc.frio == null ? "—" : horas(rc.frio),
      nota: "≤ 7,2 °C",
      ayuda: AYUDA.horasFrio,
    });
    celdas.push({
      que: "horasHelada",
      titulo: "Horas de helada",
      valor: rc.helada == null ? "—" : horas(rc.helada),
      nota: "≤ 0 °C",
      ayuda: AYUDA.horasHelada,
    });
    celdas.push({
      que: "horasCalor",
      titulo: "Horas de calor",
      valor: rc.calor == null ? "—" : horas(rc.calor),
      nota: "≥ 30 °C",
      ayuda: AYUDA.horasCalor,
    });
    celdas.push({
      que: "gradosDia",
      titulo: "Grados-día",
      valor: num(rc.gdd, 0),
      nota: "base 10 °C",
      ayuda: AYUDA.gradosDia,
    });
    celdas.push({
      que: "rocio",
      titulo: "Hoja mojada",
      ayuda: AYUDA.hojaMojada,
      ...mojada,
    });
  }
  return (
    <section className="flex flex-wrap items-stretch gap-y-2.5 rounded-xl border border-linea bg-white px-1 py-3.5">
      {/* En el aire son seis índices: el título va arriba para que entren en una línea. */}
      <h2
        className={`px-3 text-[13px] font-semibold text-tinta ${suelo ? "self-center" : "w-full"}`}
      >
        {suelo ? (
          "Durante el período"
        ) : (
          <ConAyuda que="lectura del período" texto={AYUDA.resumenClima}>
            Durante el período
          </ConAyuda>
        )}
      </h2>
      {celdas.map((k) => (
        <div
          key={k.titulo}
          className="flex min-w-[120px] flex-[1_1_120px] flex-col border-l border-separador px-3"
        >
          <span className="text-xs text-texto-3">
            {k.ayuda ? (
              <ConAyuda que={k.titulo.toLowerCase()} texto={k.ayuda}>
                <ConIcono que={k.que}>{k.titulo}</ConIcono>
              </ConAyuda>
            ) : (
              <ConIcono que={k.que}>{k.titulo}</ConIcono>
            )}
          </span>
          <span className="text-[17px] font-semibold text-tinta">
            {k.valor}
          </span>
          {k.nota ? (
            <span className="text-[11.5px] text-texto-3">{k.nota}</span>
          ) : null}
        </div>
      ))}
    </section>
  );
}
