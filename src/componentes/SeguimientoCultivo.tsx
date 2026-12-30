// Ciclo del cultivo en la ficha del lote (I52): en qué etapa está, dibujada en su ciclo, cuánta agua consume en la semana que
// viene contra la lluvia pronosticada, y el calor acumulado. Las cuentas y los parámetros de cada cultivo, en datos/cultivo.ts.
// Funciona con lo que haya cargado: solo aparece lo que dice algo propio de este lote. El ciclo se dibuja si el cultivo cambia de
// etapa (los de hoja perenne, no); el consumo, si hay Kc y el lote está al aire libre. Si no queda nada para decir, no hay tarjeta.
import { Leaf } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { ConAyuda } from "@/componentes/Ayuda";
import { DibujoCiclo } from "@/componentes/DibujoCiclo";
import { ConIcono } from "@/componentes/Indice";
import { Tarjeta } from "@/componentes/ui";
import { useAncho } from "@/componentes/useAncho";
import { num } from "@/datos/agro";
import { VIGENCIA } from "@/datos/cache";
import { listasCultivos, mm, type Cultivo, type DetalleCampo, type Lote } from "@/datos/campos";
import { cuadernoLote } from "@/datos/cuaderno";
import {
  acumular,
  aguaDelCultivo,
  diasEntre,
  inicioGrados,
  invierno,
  NOMBRE_ETAPA,
  PARAMETROS,
  porteDe,
  seguimiento,
  sensorDeAire,
  suma,
  sumarDias,
  tbaseDe,
  type DiaAgua,
  type EstadoCargado,
  type Etapa,
  type Porte,
  type Seguimiento,
  type SensorAire,
} from "@/datos/cultivo";
import { REGLAS_CUBIERTA } from "@/datos/cubierta";
import type { EstadoLote } from "@/datos/estadoCampo";
import { centro, desdeGeoJson } from "@/datos/geo";
import { pronosticoCampo } from "@/datos/pronostico";
import { fechaArgHoy } from "@/datos/riego";
import { diarioSitio } from "@/datos/series";
import { AYUDA } from "@/datos/textos";
import { useConsulta } from "@/datos/useConsulta";
import { tono } from "@/tema/tono";

const dmy = (f: string) => f.slice(0, 10).split("-").reverse().join("/");
const dm = (f: string) => dmy(f).slice(0, 5);

type Props = {
  campo: DetalleCampo;
  lote: Lote;
  estado: EstadoLote | null;
};

export function SeguimientoCultivo(p: Props) {
  const [cultivos, setCultivos] = useState<Cultivo[] | null>(null);
  useEffect(() => {
    let vigente = true;
    void listasCultivos().then((r) => vigente && setCultivos(r.cultivos));
    return () => {
      vigente = false;
    };
  }, []);
  const a = p.lote.activity;
  const cultivo = cultivos?.find((c) => c.code === a?.crop_code);
  // Sin un cultivo de la lista (o con "Otro", forestal o monte) no hay de qué hacer el seguimiento.
  if (!a || !cultivo || ["otro", "forestal", "monte_nativo"].includes(cultivo.code)) return null;
  return <Panel key={`${p.lote.id}:${cultivo.code}`} {...p} actividad={a} cultivo={cultivo} />;
}

/** Resumen diario del sensor hasta ayer (hoy está a medias) y, en perennes, la última brotación anotada en el cuaderno. */
async function aireDelCultivo(sitio: string | null, desde: string | null, hoy: string, tbase: number, perenne: string | null) {
  const ayer = sumarDias(hoy, -1);
  if (!sitio || !desde || desde > ayer) return { dias: [], brotacion: null, error: null };
  const [d, c] = await Promise.all([
    diarioSitio(sitio, desde, ayer, tbase),
    // La brotación observada es mejor comienzo que el calendario.
    perenne ? cuadernoLote(perenne, sumarDias(hoy, -300), hoy) : { eventos: [], error: null },
  ]);
  const brotacion = c.eventos
    .filter((e) => !e.voided_at && (e.data as Record<string, unknown>).phenology_code === "brotacion")
    .map((e) => e.occurred_on)
    .sort()
    .at(-1);
  return { dias: d.dias, brotacion: brotacion ?? null, error: d.error, incompleto: !!c.error };
}

function useAire(sitio: string | null, desde: string | null, hoy: string, tbase: number, lote: string, perenne: boolean) {
  return useConsulta(
    useCallback(() => aireDelCultivo(sitio, desde, hoy, tbase, perenne ? lote : null), [sitio, desde, hoy, tbase, perenne, lote]),
    `cultivo:${lote}:${sitio}:${desde}:${hoy}:${tbase}`,
    VIGENCIA.cubiertas,
  );
}

function Panel({ campo, lote, estado, actividad: a, cultivo }: Props & { actividad: NonNullable<Lote["activity"]>; cultivo: Cultivo }) {
  const hoy = fechaArgHoy();
  const ayer = sumarDias(hoy, -1);
  const { code: codigo, group_name: grupo, perennial: perenne } = cultivo;
  const par = PARAMETROS[codigo];
  const tbase = tbaseDe(codigo);
  const feno = estado?.crop?.phenology ?? null;
  const cargado: EstadoCargado = feno ? { on: feno.on, label: feno.label ?? feno.text, bbch: feno.bbch, viejo: !!estado?.crop?.phenology_old } : null;
  const seg = seguimiento(a, perenne, grupo, cargado, hoy);

  // Agua: el pronóstico es del aire libre; adentro de un invernadero o un túnel no vale (D-148).
  const aireLibre = !lote.cover || REGLAS_CUBIERTA[lote.cover.kind].clima;
  const pron = useConsulta(useCallback(() => pronosticoCampo(campo.id), [campo.id]), `pronostico:${campo.id}`, VIGENCIA.listas);
  const dias = pron.datos?.pronostico?.available ? pron.datos.pronostico.days : [];
  const agua = aguaDelCultivo(seg, dias);

  // Aire: el sensor del lote o el más cercano del campo.
  const cubiertaDe = (id: string) => campo.plots.find((x) => x.id === id)?.cover?.kind ?? null;
  const sensor = sensorDeAire(
    { id: lote.id, centro: centro(desdeGeoJson(lote.boundary)), cubierta: lote.cover?.kind ?? null },
    campo.sites,
    cubiertaDe,
  );
  const sitio = sensor?.id ?? null;
  const frio = par?.frio ? invierno(hoy) : null;
  const inicioCiclo = inicioGrados(a, perenne, null, hoy)?.fecha ?? null;
  const desde = [inicioCiclo, frio?.desde].filter((x): x is string => !!x).sort()[0] ?? null;
  const aire = useAire(sitio, desde, hoy, tbase, lote.id, perenne);

  const porte = porteDe(codigo, perenne);
  const cambia = porte !== "perenne" && seg.tipo !== "sin_parametros" && (seg.tipo !== "falta" || campo.can_edit);
  const ciclo = porte !== "perenne" && "ciclo" in seg ? seg.ciclo : null;
  const conAgua = aireLibre && agua.some((d) => d.etc != null);

  // El calor cuenta desde un hecho del lote o del ciclo; en los de hoja perenne, solo desde una brotación anotada.
  const medidos = aire.datos && !aire.error ? aire.datos.dias : [];
  const inicio = inicioGrados(a, perenne, aire.datos?.brotacion ?? null, hoy);
  const conCalor = seg.tipo === "activo" && inicio && (porte !== "perenne" || inicio.que === "brotación");
  const calor = conCalor ? acumular(medidos, inicio.fecha, ayer, "gdd") : null;
  const horas = frio ? acumular(medidos, frio.desde, frio.hasta, "horas_frio") : null;
  const conAire = !!sensor && (!!calor?.dias || !!horas?.dias);

  if (!cambia && !conAgua && !conAire) return null;
  return (
    <Tarjeta titulo={cambia ? "Ciclo del cultivo" : conAgua ? "Agua del cultivo" : "Clima del cultivo"} icono={Leaf} guia="seguimiento">
      <div className="flex flex-col gap-5">
        {cambia ? (
          <div>
            <p className="text-[15px] font-semibold text-tinta">{titular(seg, porte)}</p>
            <p className="mt-0.5 text-[13px] text-texto-2">
              <Origen seg={seg} estado={cargado} ficha={a.phenological_stage ?? null} siembra={a.start_date} hoy={hoy} editar={campo.can_edit ? `/campo/${campo.id}` : null} lote={lote.id} />
            </p>
            {ciclo ? (
              <div className="mt-3">
                <DibujoCiclo ciclo={ciclo} porte={porte} hoy={hoy} />
                {par?.nota ? <p className="mt-2 text-[13px] text-texto-2">{par.nota}</p> : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {conAgua ? <Semana dias={agua} hoy={hoy} titulo={cambia ? "Agua, próximos" : "Próximos"} /> : null}
        {conAire ? (
          <div className={`flex flex-wrap gap-x-10 gap-y-3 ${cambia || conAgua ? "border-t border-separador pt-4" : ""}`}>
            {calor?.dias ? (
              <Acumulado
                que="gradosDia"
                etiqueta="Calor acumulado"
                ayuda={AYUDA.gradosDiaCultivo}
                valor={`${Math.round(calor.total)} °C·día`}
                detalle={`Desde el ${dm(calor.primero ?? inicio!.fecha)}${faltan(calor)}, base ${tbase} °C`}
              />
            ) : null}
            {horas?.dias ? (
              <Acumulado que="horasFrio" etiqueta={`Frío del invierno ${frio!.anio}`} ayuda={AYUDA.frioInvierno} valor={`${Math.round(horas.total)} h`} detalle={`Desde el ${dm(horas.primero ?? frio!.desde)}${faltan(horas)}`} />
            ) : null}
            <p className="self-end text-xs text-texto-3">Sensor: {deDonde(sensor)}</p>
          </div>
        ) : null}
      </div>
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- en qué etapa está

const CONSUMO: Record<Etapa, string> = {
  reposo: "consumo mínimo",
  inicial: "consumo de agua bajo",
  desarrollo: "el consumo de agua sube",
  media: "la etapa de mayor consumo de agua",
  final: "el consumo de agua baja",
};

function titular(s: Seguimiento, porte: Exclude<Porte, "perenne">): string {
  switch (s.tipo) {
    case "activo":
      return `${NOMBRE_ETAPA[porte][s.etapa]}: ${CONSUMO[s.etapa]}`;
    case "reposo":
      return "En reposo";
    case "sin_sembrar":
      return `Siembra prevista para el ${dmy(s.siembra)}`;
    case "terminado":
      return "Ciclo cumplido";
    case "falta":
      return s.que === "siembra" ? "Falta la fecha de siembra" : "Falta el estado fenológico";
    case "sin_parametros":
      return "";
  }
}

/** De dónde sale la etapa y, para quien edita, el dato que la mejora: uno solo, con su enlace. */
function Origen({ seg, estado, ficha, siembra, hoy, editar, lote }: {
  seg: Seguimiento;
  estado: EstadoCargado;
  /** Estado fenológico de la ficha del cultivo: texto libre y sin fecha, no alcanza para ubicar la etapa. */
  ficha: string | null;
  siembra: string | null;
  hoy: string;
  editar: string | null;
  lote: string;
}) {
  const enlace = (donde: "cultivo" | "cuaderno", texto: string) =>
    editar ? (
      <Link
        to={donde === "cultivo" ? `${editar}/lote/${lote}/cultivo` : `${editar}/cuaderno/cargar?lote=${lote}&tipo=observacion`}
        className="font-medium text-acento-oscuro no-underline hover:underline"
      >
        {texto}
      </Link>
    ) : null;
  if (seg.tipo === "falta") return seg.que === "siembra" ? enlace("cultivo", "Cargarla") : enlace("cuaderno", "Anotarlo");
  if (seg.tipo === "sin_parametros") return null;
  if (seg.tipo === "sin_sembrar") return enlace("cultivo", "Cambiar la fecha");
  const origen = seg.tipo === "activo" ? seg.origen : (seg.ciclo?.origen ?? "estado");
  if (origen === "estado" && estado) return <>{`${estado.label ?? "Estado"}, anotado el ${dm(estado.on)}.`} {enlace("cuaderno", "Actualizar")}</>;
  if (origen === "siembra" && siembra) return <>{`Sembrado el ${dmy(siembra)}, hace ${diasEntre(siembra, hoy)} días.`} {enlace("cultivo", "Corregir la fecha")}</>;
  if (ficha) return <>{`Estimado por calendario: “${ficha}” no tiene fecha.`} {enlace("cuaderno", "Anotarlo con fecha")}</>;
  return <>Estimado por calendario. {enlace("cuaderno", "Anotar el estado fenológico")}</>;
}

// ---------------------------------------------------------------- agua de la semana

const CONSUME = tono("#0ea5e9");
const LLUEVE = tono("#4f46e5");
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/** Lo que consumiría el cultivo en los días del pronóstico, día por día, contra la lluvia esperada, en la misma escala. */
function Semana({ dias, hoy, titulo }: { dias: DiaAgua[]; hoy: string; titulo: string }) {
  const [caja, ancho] = useAncho();
  const total = suma(dias, "etc") ?? 0;
  const lluvia = suma(dias, "lluvia");
  const escala = Math.max(total, lluvia ?? 0, 1);
  const pct = (v: number) => `${(v / escala) * 100}%`;
  const dia = (f: string) => (f === hoy ? "Hoy" : DIAS[new Date(`${f}T12:00:00Z`).getUTCDay()]!.slice(0, ancho < 260 ? 2 : 3));
  // Con mucha lluvia o en pantallas chicas los tramos quedan angostos: ahí el detalle de cada día no entra.
  const entra = (Math.min(...dias.map((d) => d.etc ?? 0)) / escala) * ancho >= 19.5;
  return (
    <div>
      <h3 className="mb-2 text-[13px] font-semibold text-tinta">
        <ConAyuda que="el consumo del cultivo" texto={AYUDA.consumoCultivo}>
          {`${titulo} ${dias.length} días`}
        </ConAyuda>
      </h3>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1.5 sm:gap-x-3 text-[13px]">
        <span className="leading-5 text-texto-2">Consumo</span>
        <div ref={caja} className="min-w-0">
        <span className="flex" style={{ width: pct(total) }}>
          {dias.map((d, i) => (
            <span key={d.fecha} className="flex min-w-0 flex-col items-center" style={{ width: `${((d.etc ?? 0) / Math.max(total, 0.01)) * 100}%` }} title={`${dm(d.fecha)}: ${mm(d.etc)}`}>
              <span aria-hidden className={`h-5 w-full border-tarjeta ${i ? "border-l-2" : "rounded-l-[4px]"} ${i === dias.length - 1 ? "rounded-r-[4px]" : ""}`} style={{ background: CONSUME }} />
              {entra ? (
                <>
                  <span className="mt-1 text-[11px] font-medium text-tinta sm:text-xs">{num(d.etc)}</span>
                  <span className="text-[10.5px] text-texto-3 sm:text-[11px]">{dia(d.fecha)}</span>
                </>
              ) : null}
            </span>
          ))}
        </span>
        </div>
        <span className="text-right leading-5 font-semibold text-tinta">{mm(total, 0)}</span>
        {lluvia != null ? (
          <>
            <span className="leading-5 text-texto-2">Lluvia</span>
            <span aria-hidden className="h-5 rounded-[4px]" style={{ width: pct(lluvia), minWidth: lluvia > 0 ? 3 : 0, background: LLUEVE }} />
            <span className="text-right leading-5 font-semibold text-tinta">{mm(lluvia, 0)}</span>
          </>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- calor y frío acumulados

const deDonde = (s: SensorAire): string =>
  s.propio || s.metros == null ? s.nombre : `${s.nombre}, a ${s.metros < 1000 ? `${Math.round(s.metros / 10) * 10} m` : `${num(s.metros / 1000)} km`}`;

const faltan = (x: { dias: number; de: number }): string => (x.dias < x.de * 0.95 ? `, ${x.dias} días medidos` : "");

function Acumulado({ que, etiqueta, ayuda, valor, detalle }: { que: "gradosDia" | "horasFrio"; etiqueta: string; ayuda: string; valor: ReactNode; detalle: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[13px] text-texto-2">
        <ConAyuda que={etiqueta.toLowerCase()} texto={ayuda}>
          <ConIcono que={que}>{etiqueta}</ConIcono>
        </ConAyuda>
      </span>
      <span className="text-lg font-semibold text-tinta">{valor}</span>
      <span className="text-xs text-texto-3">{detalle}</span>
    </div>
  );
}
