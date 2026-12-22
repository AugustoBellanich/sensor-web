// Informe del lote (sensor-central/docs/propuestas/informe-de-lote.md, D-182): períodos, cuentas y frases.
// Todo lo de acá es puro: recibe lo que leyó informeCarga.ts y devuelve lo que se imprime. Si cambia una cuenta o
// una regla, se sube VERSION_INFORME y se anota en la propuesta (D-168: valores publicados reproducibles).
import { aguaUtilPerfil, referencias, resumenClima, unidadesDisponibles, type Dia, type Electrodo, type Unidad } from "./agro";
import {
  NOMBRE_ACTIVIDAD, NOMBRE_CUBIERTA, textoDuracion, textoHa,
  type EventoAgua, type FormaLote, type SistemaRiego,
} from "./campos";
import { carenciaVigente, kgCosecha, NOMBRE_TIPO_CUADERNO, resumenEvento, textoCarencia, type EventoCuaderno } from "./cuaderno";
import { NOMBRE_TIPO_CUBIERTA, REGLAS_CUBIERTA, type Cubierta } from "./cubierta";
import type { MedicionCopa } from "./copa";
import { familiaDe, filasSuelo, textoCopa, textoNiveles, textoSistema, type FamiliaSitio, type FilaCapa, type Lugar, type Renglon } from "./informeLugar";
import { inicioCampana, MESES, nombreCampana, type ActividadDelLote } from "./lotes";
import { explicada, totalMm } from "./riego";
import type { Mojado, PuntoSerie } from "./series";
import type { SueloDeLote } from "./suelo";

export const VERSION_INFORME = 1;

/** Tope de site_daily y site_wetting. */
export const MAX_DIAS = 400;
/** Hasta este largo los gráficos muestran cada hora; más largo, cada día. */
export const MAX_DIAS_DETALLE = 14;
/** Hasta este largo se leen promedios por hora y se revisan las subidas sin registro. */
export const MAX_DIAS_POR_HORA = 62;
/** Cambio de humedad (puntos de % vol) desde el que se cuenta en el resumen. */
export const CAMBIO_MINIMO = 1;
/** Una subida cuenta si entre 6 y 12 h después sigue al menos esto por encima de las 6 h anteriores. */
export const SUBIDA_SOSTENIDA = { hv: 3, mv: 25 } as const;
/** Máxima que se avisa como calor extremo: la misma que arranca en el pronóstico del campo (D-174). */
export const CALOR_EXTREMO_C = 38;
/** El estado fenológico de la ficha del lote, que no tiene fecha, se muestra en informes que terminan hasta estos días atrás. */
const DIAS_ESTADO_FICHA = 31;
/** Con menos de esta parte de las horas, un total no se compara y se avisa. */
export const COBERTURA_MINIMA = 0.9;

const HORA = 3600e3;
const DIA = 24 * HORA;

// ---------------------------------------------------------------- fechas

const dos = (x: number) => String(x).padStart(2, "0");
const utc = (f: string) => Date.parse(`${f}T00:00:00Z`);
export const sumarDias = (f: string, d: number) => new Date(utc(f) + d * DIA).toISOString().slice(0, 10);
/** Días de un período, contando los dos extremos. */
export const largo = (p: Fechas) => Math.round((utc(p.hasta) - utc(p.desde)) / DIA) + 1;
/** Instante en que empieza un día en Argentina (UTC−3). */
export const inicioMs = (f: string) => utc(f) + 3 * HORA;
/** Día argentino (AAAA-MM-DD) de un instante. */
export const diaDe = (t: string | number) => new Date(new Date(t).getTime() - 3 * HORA).toISOString().slice(0, 10);
const SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const nombreDia = (f: string) => SEMANA[new Date(utc(f)).getUTCDay()]!;
/** "lun 14". */
export const diaCorto = (f: string) => `${nombreDia(f).slice(0, 3)} ${Number(f.slice(8))}`;
/** "lun 14/12". */
export const diaTabla = (f: string) => `${nombreDia(f).slice(0, 3)} ${f.slice(8)}/${f.slice(5, 7)}`;
const horaDe = (t: string | number) => {
  const d = new Date(new Date(t).getTime() - 3 * HORA);
  return `${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}`;
};
export const dmy = (f: string) => f.slice(0, 10).split("-").reverse().join("/");

// ---------------------------------------------------------------- períodos

export type TipoInforme = "dia" | "semana" | "mes" | "campana" | "fechas";
export type Fechas = { desde: string; hasta: string };
export type Periodo = Fechas & { tipo: TipoInforme };

export const TIPOS_INFORME: readonly { valor: TipoInforme; texto: string }[] = [
  { valor: "dia", texto: "Día" },
  { valor: "semana", texto: "Semana" },
  { valor: "mes", texto: "Mes" },
  { valor: "campana", texto: "Campaña" },
  { valor: "fechas", texto: "Fechas" },
];

const lunesDe = (f: string) => sumarDias(f, -((new Date(utc(f)).getUTCDay() + 6) % 7));
const finDeMes = (f: string) => new Date(Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)), 0)).toISOString().slice(0, 10);

/** El período de ese tipo que contiene la fecha. `mes` es el mes en que empieza la campaña del campo. */
export function periodoDe(tipo: Exclude<TipoInforme, "fechas">, fecha: string, mes = 7): Periodo {
  if (tipo === "dia") return { tipo, desde: fecha, hasta: fecha };
  if (tipo === "semana") {
    const desde = lunesDe(fecha);
    return { tipo, desde, hasta: sumarDias(desde, 6) };
  }
  if (tipo === "mes") return { tipo, desde: `${fecha.slice(0, 7)}-01`, hasta: finDeMes(fecha) };
  const desde = inicioCampana(fecha, mes);
  return { tipo, desde, hasta: sumarDias(`${Number(desde.slice(0, 4)) + 1}${desde.slice(4)}`, -1) };
}

/** Lo que se abre por defecto: el último día, semana o mes completo; la campaña, la de hoy. */
export function periodoInicial(tipo: Exclude<TipoInforme, "fechas">, hoy: string, mes = 7): Periodo {
  const p = periodoDe(tipo, hoy, mes);
  return tipo === "campana" ? p : mover(p, -1, mes);
}

/** El período anterior (−1) o el siguiente (1), del mismo tipo; con fechas elegidas, del mismo largo. */
export function mover(p: Periodo, sentido: 1 | -1, mes = 7): Periodo {
  const borde = sentido === 1 ? sumarDias(p.hasta, 1) : sumarDias(p.desde, -1);
  if (p.tipo !== "fechas") return periodoDe(p.tipo, borde, mes);
  const n = largo(p) - 1;
  return sentido === 1 ? { ...p, desde: borde, hasta: sumarDias(borde, n) } : { ...p, desde: sumarDias(borde, -n), hasta: borde };
}

const fechaLarga = (f: string, conAnio = true) =>
  `${Number(f.slice(8))} de ${MESES[Number(f.slice(5, 7)) - 1]}${conAnio ? ` de ${f.slice(0, 4)}` : ""}`;
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "Lunes 14 al domingo 20 de diciembre de 2026", "Diciembre de 2026", "Campaña 2026/27". */
export function textoPeriodo(p: Periodo): string {
  if (p.tipo === "mes") return mayuscula(`${MESES[Number(p.desde.slice(5, 7)) - 1]} de ${p.desde.slice(0, 4)}`);
  if (p.tipo === "campana") return `Campaña ${nombreCampana(p.desde)} (${dmy(p.desde)} al ${dmy(p.hasta)})`;
  if (p.desde === p.hasta) return mayuscula(`${nombreDia(p.desde)} ${fechaLarga(p.desde)}`);
  const mismoMes = p.desde.slice(0, 7) === p.hasta.slice(0, 7);
  const inicio = mismoMes ? String(Number(p.desde.slice(8))) : fechaLarga(p.desde, p.desde.slice(0, 4) !== p.hasta.slice(0, 4));
  return mayuscula(`${nombreDia(p.desde)} ${inicio} al ${nombreDia(p.hasta)} ${fechaLarga(p.hasta)}`);
}

export const TITULO_INFORME: Record<TipoInforme, string> = {
  dia: "Informe diario del lote",
  semana: "Informe semanal del lote",
  mes: "Informe mensual del lote",
  campana: "Informe de campaña del lote",
  fechas: "Informe del lote",
};
const ANTERIOR: Record<TipoInforme, string> = {
  dia: "día anterior", semana: "semana anterior", mes: "mes anterior", campana: "campaña anterior", fechas: "período anterior",
};

// ---------------------------------------------------------------- números

/** Número con coma y decimales fijos; "—" sin dato. Sin "−0,0". */
export function num(v: number | null | undefined, d = 1): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const r = Number((v + Math.sign(v) * 1e-9).toFixed(d)); // 118,4999… por sumar en binario es 118,5
  return (r === 0 ? 0 : r).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
}
/** Con el signo adelante: "+2,4", "−0,1", "0,0". */
export const conSigno = (v: number | null, d = 1) => (v != null && Number(v.toFixed(d)) > 0 ? "+" : "") + num(v, d);
export const enLista = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l.at(-1)}` : (l[0] ?? ""));
const mediana = (l: number[]) => {
  const o = [...l].sort((a, b) => a - b);
  const m = o.length >> 1;
  return o.length % 2 ? o[m]! : (o[m - 1]! + o[m]!) / 2;
};

// ---------------------------------------------------------------- lo que se lee

/** Lecturas del período según la curva que dio su humedad, por sonda. El resto es de curva calibrada en el sitio. */
export type ConteoCurvas = {
  total: number;
  sondas: { estandar: number; provisional: number; extrapolada: number; sinCurva: number }[];
};
export type SitioSuelo = {
  id: string;
  nombre: string;
  lat: number | null;
  lng: number | null;
  equipos: string[];
  electrodos: Electrodo[];
  dias: Dia[];
  /** Promedios por hora (o por día en períodos largos), en orden. */
  serie: PuntoSerie[];
  mojados: Mojado[];
  curvas: ConteoCurvas | null;
};
export type FuenteClima = {
  id: string;
  nombre: string;
  equipos: string[];
  /** Metros hasta el centro del lote; null si está en el lote. */
  metros: number | null;
  dias: Dia[];
  previos: Dia[];
  horas: PuntoSerie[];
};
export type Crudo = {
  periodo: Periodo;
  ahora: number;
  campo: { nombre: string };
  /** El establecimiento como está hoy. */
  lugar: Lugar | null;
  copa: MedicionCopa[];
  pozos: SueloDeLote;
  lote: { nombre: string; cultivo: string | null; fenologia: { fecha: string; texto: string } | null; umbral: number | null };
  formas: FormaLote[];
  actividades: ActividadDelLote[];
  sistemas: SistemaRiego[];
  cubiertas: Cubierta[];
  /** Desde el comienzo de la campaña. */
  agua: EventoAgua[];
  /** Desde el comienzo de la campaña y al menos 180 días antes, por las carencias. */
  cuaderno: EventoCuaderno[];
  suelo: SitioSuelo[];
  /** Otros sitios del lote. */
  otrosSitios: { nombre: string; lat: number | null; lng: number | null; equipo: string | null; tipo: string | null }[];
  clima: FuenteClima | null;
};

// ---------------------------------------------------------------- vigencias

/** ¿Lo que rigió desde..hasta (hasta sin incluir; null = sigue) toca el período? */
export const toca = (p: Fechas, desde: string | null | undefined, hasta: string | null | undefined) =>
  (!desde || desde <= p.hasta) && (!hasta || hasta > p.desde);

/** Forma del lote al cierre del período; si la primera se cargó después, esa. */
export function formaVigente(formas: FormaLote[], p: Fechas): FormaLote | null {
  const orden = [...formas].sort((a, b) => b.valid_from.localeCompare(a.valid_from));
  return orden.find((f) => toca(p, f.valid_from, f.valid_to)) ?? orden.at(-1) ?? null;
}

/** El clima del campo vale para el lote si en el período no estuvo bajo una cubierta que lo cambia (D-149). */
export const heredaClima = (cubiertas: Cubierta[], p: Fechas) =>
  cubiertas.every((c) => REGLAS_CUBIERTA[c.kind].clima || !toca(p, c.valid_from, c.valid_to));

// ---------------------------------------------------------------- suelo

export type Tramo = { t: number; v: (number | null)[] };

const promedio = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const valores = <T>(l: T[], f: (x: T) => number | null | undefined) => l.map(f).filter((v): v is number => v != null);
/** Media de los días pesada por sus horas con datos: un día con cortes pesa menos. */
const mediaDias = (l: Dia[], f: (d: Dia) => number | null) => {
  const c = l.filter((d) => f(d) != null);
  const h = c.reduce((a, d) => a + d.horas_datos, 0);
  return h ? c.reduce((a, d) => a + f(d)! * d.horas_datos, 0) / h : promedio(valores(c, f));
};

/**
 * Une los promedios por hora en tramos más largos. Cada hora pesa igual: si se pesara por cantidad de lecturas, un
 * período con cortes quedaría corrido hacia las horas en que llegaron más. Los tramos arrancan a las 0 h.
 */
export function agrupar(serie: PuntoSerie[], unidad: Unidad, horas: number, desde: string): Tramo[] {
  const ini = inicioMs(desde);
  const grupos = new Map<number, PuntoSerie[]>();
  for (const x of serie) {
    const t = ini + Math.floor((Date.parse(x.t) - ini) / (horas * HORA)) * horas * HORA;
    const g = grupos.get(t);
    if (g) g.push(x);
    else grupos.set(t, [x]);
  }
  return [...grupos].sort((a, b) => a[0] - b[0]).map(([t, g]) => ({
    t,
    v: ([1, 2, 3] as const).map((i) => promedio(valores(g, (x) => x[`e${i}_${unidad}`]))),
  }));
}

/** Horas de cada punto del gráfico según el largo del período. */
export const horasPorPunto = (dias: number) => (dias <= 2 ? 1 : dias <= 14 ? 6 : 24);

export type ResumenSonda = {
  indice: 1 | 2 | 3; profundidad: number | null;
  media: number | null; cambio: number | null;
};
/** Las profundidades se nombran por los centímetros; sin ese dato, por el número de sonda. */
export const nombreSonda = (s: { indice: number; profundidad: number | null }) => (s.profundidad == null ? `S${s.indice}` : `${s.profundidad} cm`);
const aProfundidad = (s: { indice: number; profundidad: number | null }) => (s.profundidad == null ? `en S${s.indice}` : `a ${s.profundidad} cm`);
export type InformeSitio = {
  id: string;
  nombre: string;
  equipos: string[];
  unidad: Unidad;
  tramos: Tramo[];
  sondas: ResumenSonda[];
  temp: { media: number; min: number; max: number } | null;
  /** null si ninguna profundidad tiene niveles cargados. */
  aguaUtil: { media: number; min: number; dias: number; bajoUmbral: number | null; capas: number; serie: { t: number; pct: number }[] } | null;
  subidas: { t: number; sonda: number; puntos: number }[];
  cobertura: number;
  curvas: string | null;
};

/** ¿La subida sigue en pie entre 6 y 12 h después? Descarta picos de ruido, que vuelven solos. */
export function sostenida(m: Mojado, serie: PuntoSerie[]): number | null {
  const t = Date.parse(m.t);
  const clave = `e${m.electrodo as 1 | 2 | 3}_${m.unidad}` as const;
  const entre = (a: number, b: number) =>
    serie.filter((x) => Date.parse(x.t) >= t + a * HORA && Date.parse(x.t) < t + b * HORA).map((x) => x[clave]).filter((v): v is number => v != null);
  const antes = entre(-6, 0);
  const despues = entre(6, 12);
  if (antes.length < 3 || despues.length < 3) return null;
  const d = (mediana(despues) - mediana(antes)) * (m.unidad === "mv" ? -1 : 1); // en mV, mojarse es bajar
  return d >= SUBIDA_SOSTENIDA[m.unidad] ? d : null;
}

function textoCurvas(c: ConteoCurvas | null, sondas: ResumenSonda[]): string | null {
  if (!c?.total) return null;
  const NOMBRES = { estandar: "estándar", provisional: "provisional", extrapolada: "extrapolada", sinCurva: "sin curva", calibrada: "calibrada en el sitio" };
  const textos = c.sondas.map((s) => {
    const resto = Math.max(0, c.total - s.estandar - s.provisional - s.extrapolada - s.sinCurva);
    const partes = (Object.entries({ ...s, calibrada: resto }) as [keyof typeof NOMBRES, number][])
      .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    if (partes.length === 1) return NOMBRES[partes[0]![0]];
    return partes.map(([k, n]) => {
      const pct = (n / c.total) * 100;
      return `${NOMBRES[k]} (${pct < 1 ? "menos de 1" : num(Math.min(pct, 99), 0)}\u00a0%)`;
    }).join(", ");
  });
  if (textos.every((t) => t === textos[0])) return textos[0]!;
  return textos.map((t, i) => `${aProfundidad(sondas[i]!)}, ${t}`).join("; ");
}

function informeSitio(s: SitioSuelo, c: Crudo, dias: number, horas: number): InformeSitio {
  const unidad = unidadesDisponibles(s.serie)[0]!;
  const tramos = agrupar(s.serie, unidad, horasPorPunto(dias), c.periodo.desde);
  // Cambio: media del último día con datos menos la del primero; en un informe de un día, últimas y primeras 3 h.
  const extremos = agrupar(s.serie, unidad, dias === 1 ? 3 : 24, c.periodo.desde);
  const sondas = ([1, 2, 3] as const).map((i): ResumenSonda => {
    const de = (l: Tramo[]) => valores(l, (x) => x.v[i - 1]);
    const e = de(extremos);
    return {
      indice: i,
      profundidad: s.electrodos.find((x) => x.index === i)?.depth ?? null,
      media: promedio(valores(s.serie, (x) => x[`e${i}_${unidad}`])),
      cambio: e.length > 1 ? e.at(-1)! - e[0]! : null,
    };
  });
  const refs = [1, 2, 3].map((i) => referencias(s.electrodos.find((x) => x.index === i), unidad));
  const capas = refs.filter(Boolean).length;
  const porDia = capas
    ? agrupar(s.serie, unidad, 24, c.periodo.desde)
        .map((d) => ({ t: d.t, pct: aguaUtilPerfil(refs.map((r, i) => ({ valor: d.v[i], refs: r }))).pct }))
        .filter((x): x is { t: number; pct: number } => x.pct != null)
    : [];
  const pcts = porDia.map((x) => x.pct);
  const d = s.dias.filter((x) => x.family === "B01");
  const med = d.filter((x) => x.tmed != null);
  const umbral = c.lote.umbral;
  return {
    id: s.id,
    nombre: s.nombre,
    equipos: s.equipos,
    unidad,
    tramos,
    sondas,
    temp: med.length
      ? {
          media: mediaDias(med, (x) => x.tmed)!,
          min: Math.min(...med.map((x) => x.tmin!)),
          max: Math.max(...med.map((x) => x.tmax!)),
        }
      : null,
    aguaUtil: pcts.length
      ? {
          media: pcts.reduce((a, b) => a + b, 0) / pcts.length,
          min: Math.min(...pcts),
          dias: pcts.length,
          bajoUmbral: umbral == null ? null : pcts.filter((v) => v < umbral).length,
          capas,
          serie: porDia,
        }
      : null,
    subidas: s.mojados.flatMap((m) => {
      if (explicada(Date.parse(m.t), c.agua)) return [];
      const puntos = sostenida(m, s.serie);
      return puntos == null ? [] : [{ t: Date.parse(m.t), sonda: m.electrodo, puntos }];
    }),
    cobertura: Math.min(horas, d.reduce((a, x) => a + (x.horas_datos ?? 0), 0)),
    curvas: textoCurvas(s.curvas, sondas),
  };
}

// ---------------------------------------------------------------- clima

export type GrupoAire = {
  clave: string; texto: string;
  tmin: number | null; tmed: number | null; tmax: number | null; hmin: number | null; hmax: number | null;
  dpv: number | null; calor: number; frio: number; helada: number; gdd: number;
};

/** Días tal cual o, en períodos largos, por mes: extremos, medias y sumas. */
export function agruparAire(dias: Dia[], porMes: boolean): GrupoAire[] {
  const grupos = new Map<string, Dia[]>();
  for (const d of dias.filter((x) => x.family === "C01").sort((a, b) => a.dia.localeCompare(b.dia))) {
    const k = porMes ? d.dia.slice(0, 7) : d.dia;
    const g = grupos.get(k);
    if (g) g.push(d);
    else grupos.set(k, [d]);
  }
  const extremo = (l: number[], f: (...x: number[]) => number) => (l.length ? f(...l) : null);
  const suma = (g: Dia[], f: (d: Dia) => number | null) => g.reduce((a, d) => a + (f(d) ?? 0), 0);
  return [...grupos].map(([clave, g]) => ({
    clave,
    texto: porMes ? `${MESES[Number(clave.slice(5)) - 1]!.slice(0, 3)} ${clave.slice(2, 4)}` : diaTabla(clave),
    tmin: extremo(valores(g, (d) => d.tmin), Math.min),
    tmed: mediaDias(g, (d) => d.tmed),
    tmax: extremo(valores(g, (d) => d.tmax), Math.max),
    hmin: extremo(valores(g, (d) => d.hum_min), Math.min),
    hmax: extremo(valores(g, (d) => d.hum_max), Math.max),
    dpv: mediaDias(g, (d) => d.dpv_med),
    calor: suma(g, (d) => d.horas_calor),
    frio: suma(g, (d) => d.horas_frio),
    helada: suma(g, (d) => d.horas_helada),
    gdd: suma(g, (d) => d.gdd),
  }));
}

const mediaAire = (dias: Dia[]) => mediaDias(dias.filter((x) => x.family === "C01"), (x) => x.tmed);
const horasCon = (dias: Dia[], familia: "B01" | "C01") => dias.filter((x) => x.family === familia).reduce((a, x) => a + (x.horas_datos ?? 0), 0);

// ---------------------------------------------------------------- el informe

export type Cifra = { valor: string; unidad: string; titulo: string; detalle: string };
export type Frase = { titulo: string; texto: string };
/** Un riego, una lluvia o una anotación del cuaderno. */
export type FilaManejo = { id: string; cuando: string; tipo: string; detalle: string; cargo: string | null };
export type FilaEquipo = { equipo: string; horas: string; calculo: string | null };

export type Informe = {
  periodo: Periodo;
  titulo: string;
  textoPeriodo: string;
  /** "Período en curso: hasta el 22/12/2026", o null si ya terminó. */
  enCurso: string | null;
  dias: number;
  cifras: Cifra[];
  frases: Frase[];
  /** Ficha del lote: los datos cortos, al lado de la imagen, y los largos, a todo el ancho. */
  lote: Renglon[];
  loteDetalle: Renglon[];
  forma: FormaLote | null;
  marcas: { nombre: string; lat: number; lng: number; familia: FamiliaSitio }[];
  capas: FilaCapa[];
  /** Marchitez y capacidad de campo de cada punto; null si ninguno las tiene. */
  niveles: string | null;
  suelo: InformeSitio[];
  textoAgua: string;
  /** Milímetros brutos por día, para el gráfico. */
  aguaDias: { dia: string; riego: number; lluvia: number }[];
  revisar: string | null;
  climaDe: string | null;
  sinClima: string | null;
  aire: GrupoAire[];
  aireGrafico: GrupoAire[];
  totalAire: GrupoAire | null;
  manejo: FilaManejo[];
  equipos: FilaEquipo[];
  revisaSubidas: boolean;
};

const nombreEquipos = (equipos: string[], sitio: string) => (equipos.length ? `${sitio} (${equipos.join(", ")})` : sitio);

const nombreActividad = (a: ActividadDelLote) => [a.crop_name ?? NOMBRE_ACTIVIDAD[a.activity_type], a.variety].filter(Boolean).join(" ");

/** Lo cargado en el lote desde que empezó la campaña hasta el cierre del informe. */
function textoCampana(c: Crudo, desde: string): string {
  const dentro = (f: string) => f >= desde && f <= c.periodo.hasta;
  const agua = c.agua.filter((e) => !e.voided_at && dentro(diaDe(e.started_at)));
  const cuaderno = c.cuaderno.filter((e) => !e.voided_at && dentro(e.occurred_on));
  const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  const deAgua = (["riego", "lluvia"] as const).flatMap((k) => {
    const n = agua.filter((e) => e.kind === k).length;
    return n ? [`${cuantos(n, k, `${k}s`)} (${num(totalMm(agua, k).mm, 0)} mm)`] : [];
  });
  const cosechas = cuaderno.filter((e) => e.kind === "cosecha");
  const kg = cosechas.reduce((a, e) => a + (kgCosecha(e.data) ?? 0), 0);
  const deCuaderno = ([["aplicacion", "aplicación", "aplicaciones"], ["fertilizacion", "fertilización", "fertilizaciones"], ["labor", "labor", "labores"]] as const)
    .flatMap(([k, uno, varios]) => {
      const n = cuaderno.filter((e) => e.kind === k).length;
      return n ? [cuantos(n, uno, varios)] : [];
    });
  const l = [...deAgua, ...deCuaderno, ...(cosechas.length ? [`${cuantos(cosechas.length, "cosecha", "cosechas")}${kg ? ` (${num(kg, 0)} kg)` : ""}`] : [])];
  return `${nombreCampana(desde)}, desde el ${dmy(desde)}: ${l.length ? enLista(l) : "sin riegos, lluvias ni manejo cargados"}`;
}

export function armarInforme(c: Crudo): Informe {
  const { periodo: p } = c;
  const hoy = diaDe(c.ahora);
  const enCurso = p.hasta >= hoy;
  const dias = largo(p);
  const horas = Math.max(0, Math.min(inicioMs(p.hasta) + DIA, c.ahora) - inicioMs(p.desde)) / HORA;
  const horasAntes = largo(mover(p, -1, Number(p.desde.slice(5, 7)))) * 24;
  const enPeriodo = (f: string) => f >= p.desde && f <= p.hasta;

  // ---- suelo
  const suelo = c.suelo.filter((s) => s.serie.length).map((s) => informeSitio(s, c, dias, horas));

  // ---- agua
  const eventos = c.agua.filter((e) => !e.voided_at && enPeriodo(diaDe(e.started_at))).sort((a, b) => a.started_at.localeCompare(b.started_at));
  const riego = totalMm(eventos, "riego");
  const lluvia = totalMm(eventos, "lluvia");
  const sinMm = riego.sinCantidad + lluvia.sinCantidad;
  const mmTotal = eventos.length > sinMm ? riego.mm + lluvia.mm : null;
  const cubierta = c.cubiertas.filter((x) => toca(p, x.valid_from, x.valid_to));

  // ---- clima
  const cl = c.clima;
  const diasAire = cl?.dias ?? [];
  const r = resumenClima(diasAire);
  const cobAire = Math.min(horas, horasCon(diasAire, "C01"));
  const aireCompleto = horas > 0 && cobAire >= COBERTURA_MINIMA * horas;
  const previos = cl?.previos ?? [];
  const rp = resumenClima(previos);
  // Un período en curso o con huecos no se compara: sus totales no son comparables.
  const comparable = !enCurso && aireCompleto && horasCon(previos, "C01") >= COBERTURA_MINIMA * horasAntes;
  const antes = (v: number | null, d: number) =>
    comparable ? `${ANTERIOR[p.tipo]}: ${num(v, d)}` : aireCompleto ? (enCurso ? "hasta ahora" : "sin período anterior para comparar") : r.dias ? `con ${num(cobAire, 0)} de ${num(horas, 0)} h de datos` : "sin datos de aire";
  const conFrio = (r.frio ?? 0) > (r.calor ?? 0);
  // El agua del lote primero; el clima completa hasta cuatro.
  const conAgua = suelo.filter((s) => s.aguaUtil);
  const cifras: Cifra[] = [
    ...(conAgua.length
      ? [{
          valor: num(promedio(conAgua.map((s) => s.aguaUtil!.media)), 0), unidad: "%", titulo: "Agua útil media",
          detalle: c.lote.umbral == null ? "sin umbral" : `umbral del lote: ${num(c.lote.umbral, 0)} %`,
        }]
      : []),
    {
      valor: num(mmTotal, 0), unidad: "mm", titulo: "Riego y lluvia cargados",
      detalle: eventos.length ? `riego ${num(riego.mm, 0)}, lluvia ${num(lluvia.mm, 0)}` : "nada cargado",
    },
    { valor: num(mediaAire(diasAire)), unidad: "°C", titulo: "Temperatura media", detalle: antes(mediaAire(previos), 1) },
    conFrio
      ? { valor: num(r.frio, 0), unidad: "h", titulo: "Horas de frío (hasta 7,2 °C)", detalle: antes(rp.frio, 0) }
      : { valor: num(r.calor, 0), unidad: "h", titulo: "Horas a 30 °C o más", detalle: antes(rp.calor, 0) },
    { valor: num(r.gdd, 0), unidad: "°C día", titulo: "Grados-día (base 10)", detalle: antes(rp.gdd, 0) },
  ].slice(0, 4);

  // ---- frases, por prioridad (sección 4 de la propuesta); la última, lo que falta
  const frases: Frase[] = [];
  const aire = diasAire.filter((x) => x.family === "C01");
  if (r.tmin != null && r.tmin <= 0) {
    const f = aire.find((x) => x.tmin === r.tmin)!;
    frases.push({ titulo: "Helada", texto: `mínima de ${num(r.tmin)} °C el ${diaTabla(f.dia)}; ${num(r.helada)} h a 0 °C o menos en el período.` });
  }
  if (r.tmax != null && r.tmax >= CALOR_EXTREMO_C) {
    const f = aire.find((x) => x.tmax === r.tmax)!;
    const n = aire.filter((x) => (x.horas_calor ?? 0) > 0).length;
    frases.push({ titulo: "Calor extremo", texto: `máxima de ${num(r.tmax)} °C el ${diaTabla(f.dia)}.${dias > 1 ? ` Hubo 30 °C o más en ${n} de ${aire.length} días.` : ""}` });
  }
  const secos = suelo.filter((s) => (s.aguaUtil?.bajoUmbral ?? 0) > 0);
  if (secos.length)
    frases.push({
      titulo: "Agua útil baja",
      texto: `menos de ${num(c.lote.umbral, 0)} %, el umbral del lote, en ${enLista(secos.map((s) => `${s.nombre} (${s.aguaUtil!.bajoUmbral} de ${s.aguaUtil!.dias} ${s.aguaUtil!.dias === 1 ? "día" : "días"})`))}.`,
    });
  const cierre = enCurso ? hoy : p.hasta;
  const carencia = carenciaVigente(c.cuaderno, cierre);
  if (carencia) frases.push({ titulo: "Carencia vigente", texto: `${carencia.producto}, aplicado el ${dmy(carencia.aplicada)}. Se puede cosechar desde el ${dmy(carencia.desde)}.` });
  const quietos: string[] = [];
  for (const s of suelo) {
    const con = s.sondas.filter((x) => x.cambio != null);
    if (s.unidad === "mv" || !con.length) continue; // en mV no hay puntos de humedad para contar
    if (con.every((x) => Math.abs(x.cambio!) < CAMBIO_MINIMO)) {
      quietos.push(s.nombre);
      continue;
    }
    const mueve = con.filter((x) => Math.abs(x.cambio!) >= CAMBIO_MINIMO);
    const verbo = mueve.every((x) => x.cambio! > 0) ? "subió" : mueve.every((x) => x.cambio! < 0) ? "bajó" : "cambió";
    const donde = mueve.map((x) => `${conSigno(x.cambio)} ${aProfundidad(x)}`);
    frases.push({ titulo: `Suelo, ${s.nombre}`, texto: `la humedad ${verbo} entre el comienzo y el final: ${enLista(donde)} (puntos de %).` });
  }
  if (quietos.length) frases.push({ titulo: `Suelo, ${enLista(quietos)}`, texto: `la humedad cambió menos de ${CAMBIO_MINIMO} punto en todas las profundidades.` });

  const falta: string[] = [];
  const huecos = [
    ...suelo.filter((s) => s.cobertura < COBERTURA_MINIMA * horas).map((s) => `${s.nombre} (${num(s.cobertura, 0)} de ${num(horas, 0)} h)`),
    ...(cl && aire.length && !aireCompleto ? [`${cl.nombre} (${num(cobAire, 0)} de ${num(horas, 0)} h)`] : []),
  ];
  if (huecos.length) falta.push(`hay cortes de datos en ${enLista(huecos)}`);
  const sinNiveles = suelo.filter((s) => !s.aguaUtil).map((s) => s.nombre);
  if (sinNiveles.length) falta.push(`sin capacidad de campo y marchitez en ${enLista(sinNiveles)} no se calcula el agua útil`);
  if (!eventos.length) falta.push("no hay riegos ni lluvias cargados");
  const resumen = frases.slice(0, falta.length ? 4 : 5);
  if (falta.length) resumen.push({ titulo: "A completar", texto: `${falta.join("; ")}.` });

  // ---- lote
  const forma = formaVigente(c.formas, p);
  const redibujado = c.formas.filter((f) => f.valid_from > p.desde && f.valid_from <= p.hasta && c.formas.some((g) => g.valid_from < f.valid_from));
  // El último día de una actividad está incluido; en las demás vigencias, no.
  const acts = c.actividades.filter((a) => toca(p, a.start_date, a.end_date ? sumarDias(a.end_date, 1) : null));
  const cultivos = acts.map((a) => nombreActividad(a));
  const plantacion = acts.filter((a) => a.planted_year).map((a) => {
    const n = Number(p.hasta.slice(0, 4)) - a.planted_year!;
    return `${a.planted_year}${n > 0 ? ` (${n} ${n === 1 ? "año" : "años"})` : ""}`;
  });
  const conMarco = acts.filter((a) => a.row_spacing_m && a.plant_spacing_m);
  const marco = conMarco.map((a) => `${num(a.row_spacing_m, a.row_spacing_m! % 1 ? 1 : 0)} × ${num(a.plant_spacing_m, a.plant_spacing_m! % 1 ? 1 : 0)} m`);
  const densidad = conMarco.map((a) => 10000 / (a.row_spacing_m! * a.plant_spacing_m!));
  // Con dos cultivos no se sabe cuánto ocupa cada uno: no se estima el total.
  const plantas = densidad.map((x) => `${num(x, 0)} por ha`).join("; ") + (acts.length === 1 && densidad.length && forma?.area_ha ? `; unas ${num(densidad[0]! * forma.area_ha, 0)} en el lote, según el marco` : "");
  const entre = acts.filter((a) => a.inter_row_cover).map((a) => NOMBRE_CUBIERTA[a.inter_row_cover!]);
  const sistema = c.sistemas.filter((s) => toca(p, s.valid_from, s.valid_to)).sort((a, b) => (b.valid_from ?? "").localeCompare(a.valid_from ?? ""))[0];
  const fen = c.lote.fenologia && c.lote.fenologia.fecha <= p.hasta ? c.lote.fenologia : null;
  // El estado de la ficha del lote no tiene fecha: solo vale para un informe reciente.
  const deFicha = p.hasta >= sumarDias(hoy, -DIAS_ESTADO_FICHA) ? acts.find((a) => !a.end_date && a.phenological_stage)?.phenological_stage : null;
  const estado = fen ? `${fen.texto} (observado el ${dmy(fen.fecha)})` : deFicha ? `${deFicha} (según la ficha del lote, sin fecha)` : null;
  const antesHubo = c.actividades.filter((a) => a.end_date && a.end_date < p.desde).sort((a, b) => b.end_date!.localeCompare(a.end_date!)).slice(0, 3)
    .map((a) => `${nombreActividad(a)} (${[...new Set([a.start_date?.slice(0, 4), a.end_date!.slice(0, 4)])].filter(Boolean).join(" a ")})`);
  const lote: Renglon[] = [
    { etiqueta: "Cultivo", valor: cultivos.join("; ") || "Sin cargar" },
    ...(plantacion.length ? [{ etiqueta: "Plantación", valor: plantacion.join("; ") }] : []),
    ...(estado ? [{ etiqueta: "Estado", valor: estado }] : []),
    ...(marco.length ? [{ etiqueta: "Marco", valor: marco.join("; ") }, { etiqueta: "Plantas", valor: plantas }] : []),
    { etiqueta: "Superficie", valor: `${textoHa(forma?.area_ha)}${redibujado.length ? `, redibujado el ${dmy(redibujado[0]!.valid_from)}` : ""}` },
    ...(entre.length ? [{ etiqueta: "Entre hileras", valor: entre.join("; ") }] : []),
    {
      etiqueta: "Cubierta",
      valor: cubierta.length
        ? cubierta.map((x) => `${NOMBRE_TIPO_CUBIERTA[x.kind]}${x.valid_from > p.desde ? ` desde el ${dmy(x.valid_from)}` : ""}${x.valid_to && x.valid_to <= p.hasta ? ` hasta el ${dmy(x.valid_to)}` : ""}`).join("; ")
        : "A cielo abierto",
    },
  ];
  const copa = textoCopa(c.copa, p.hasta);
  const loteDetalle: Renglon[] = [{ etiqueta: "Riego", valor: sistema ? textoSistema(sistema) : "Sin sistema cargado" }];
  if (copa) loteDetalle.push({ etiqueta: "Copa", valor: copa });
  if (antesHubo.length) loteDetalle.push({ etiqueta: "Antes", valor: antesHubo.join("; ") });
  if (c.lugar && p.tipo !== "campana") loteDetalle.push({ etiqueta: "Campaña", valor: textoCampana(c, inicioCampana(p.hasta, c.lugar.season_start_month)) });
  if (c.lote.umbral != null) loteDetalle.push({ etiqueta: "Umbral", valor: `${num(c.lote.umbral, 0)}\u00a0% de agua útil` });
  const marcas = [...c.suelo.map((s) => ({ ...s, tipo: "B01" })), ...c.otrosSitios]
    .flatMap((s) => (s.lat != null && s.lng != null ? [{ nombre: s.nombre, lat: s.lat, lng: s.lng, familia: familiaDe(s.tipo) }] : []));
  const niveles = c.suelo.flatMap((s) => {
    const t = textoNiveles(s.electrodos);
    return t ? [`${s.nombre}, ${t}`] : [];
  });
  const aguaDias = new Map<string, { dia: string; riego: number; lluvia: number }>();
  for (const e of eventos) {
    if (e.gross_mm == null) continue;
    const dia = diaDe(e.started_at);
    const x = aguaDias.get(dia) ?? { dia, riego: 0, lluvia: 0 };
    x[e.kind === "riego" ? "riego" : "lluvia"] += e.gross_mm;
    aguaDias.set(dia, x);
  }

  // ---- subidas sin registro
  const subidas = suelo.flatMap((s) => s.subidas.map((x) => `${s.nombre}, ${aProfundidad(s.sondas[x.sonda - 1]!)}, ${diaTabla(diaDe(x.t))} a las ${horaDe(x.t)}`));
  const revisar = subidas.length
    ? `la humedad subió y se mantuvo sin un riego ni una lluvia cargados (${subidas.slice(0, 6).join("; ")}${subidas.length > 6 ? `; y ${subidas.length - 6} más` : ""}). Si se regó o llovió, falta cargarlo; si no, conviene revisar la medición.`
    : null;

  const total = cl && aire.length ? agruparAire(aire.map((x) => ({ ...x, dia: "2000-01-01" })), true)[0]! : null;
  return {
    periodo: p,
    titulo: TITULO_INFORME[p.tipo],
    textoPeriodo: textoPeriodo(p),
    enCurso: enCurso ? `Período en curso: datos hasta el ${dmy(hoy)} a las ${horaDe(c.ahora)}.` : null,
    dias,
    cifras,
    frases: resumen,
    lote,
    loteDetalle,
    forma,
    marcas,
    capas: filasSuelo(c.pozos),
    niveles: niveles.join("; ") || null,
    suelo,
    textoAgua: [mmTotal == null ? null : `${num(mmTotal)} mm brutos`, sinMm ? `${sinMm} sin cantidad` : null].filter(Boolean).join(", "),
    aguaDias: [...aguaDias.values()],
    revisar,
    climaDe: cl && aire.length
      ? `Medido en ${cl.nombre}, ${cl.metros == null ? "en el lote" : `a unos ${cl.metros < 1000 ? `${num(Math.round(cl.metros / 10) * 10, 0)} m` : `${num(cl.metros / 1000)} km`} del centro del lote, en el mismo campo`}.`
      : null,
    sinClima: aire.length ? null : heredaClima(c.cubiertas, p) ? "Sin datos de aire del campo en el período." : "El lote estuvo bajo cubierta y no tiene un C01 adentro: el clima de afuera no lo representa.",
    aire: agruparAire(aire, dias > 31),
    aireGrafico: agruparAire(aire, false),
    totalAire: total,
    manejo: [
      ...eventos.map((e) => ({
        orden: `${diaDe(e.started_at)}${e.kind === "riego" ? horaDe(e.started_at) : ""}`,
        id: e.id,
        cuando: `${diaTabla(diaDe(e.started_at))}${e.kind === "riego" ? `, ${horaDe(e.started_at)}` : ""}`,
        tipo: e.kind === "riego" ? "Riego" : "Lluvia",
        detalle: [
          e.gross_mm == null ? "sin cantidad" : `${num(e.gross_mm)} mm`,
          textoDuracion(e.duration_min),
          e.unit_name,
          (e.group_plots ?? 1) > 1 ? `carga repartida en ${e.group_plots} lotes` : null,
          e.notes,
        ].filter(Boolean).join(" · "),
        cargo: e.created_by_name,
      })),
      ...c.cuaderno.filter((e) => !e.voided_at && enPeriodo(e.occurred_on)).map((e) => ({
        orden: `${e.occurred_on}${e.occurred_time?.slice(0, 5) ?? ""}`,
        id: e.id,
        cuando: `${diaTabla(e.occurred_on)}${e.occurred_time ? `, ${e.occurred_time.slice(0, 5)}` : ""}`,
        tipo: NOMBRE_TIPO_CUADERNO[e.kind],
        detalle: [
          resumenEvento(e),
          e.kind === "aplicacion" ? textoCarencia(e.occurred_on, e.data.withholding_days as number | undefined) : null,
        ].filter(Boolean).join(". "),
        cargo: e.created_by_name,
      })),
    ].sort((a, b) => a.orden.localeCompare(b.orden)).map(({ orden: _, ...x }) => x),
    equipos: [
      ...suelo.map((s) => ({
        equipo: nombreEquipos(s.equipos, s.nombre), horas: `${num(s.cobertura, 0)} de ${num(horas, 0)}`,
        calculo: s.unidad === "mv" ? "sin curva: se muestran los mV" : s.curvas && `curva ${s.curvas}`,
      })),
      ...(cl && aire.length ? [{ equipo: nombreEquipos(cl.equipos, cl.nombre), horas: `${num(cobAire, 0)} de ${num(horas, 0)}`, calculo: null }] : []),
    ],
    revisaSubidas: dias <= MAX_DIAS_POR_HORA,
  };
}
