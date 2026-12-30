// Seguimiento del cultivo de un lote (I52): etapa, consumo de agua estimado (ETc = ET0 × Kc), grados-día con la
// temperatura base del cultivo y horas de frío. No guarda nada: con la misma versión y los mismos datos da lo mismo.
// Lo que falta cargar no se inventa: cada cuenta dice de dónde sale o qué dato necesita.
//
// Regla 9 (D-168): si cambia un coeficiente, una duración o una cuenta, sube VERSION_CULTIVO y se anota en
// sensor-central/docs/calidad/informes/2026-12-30-seguimiento-del-cultivo.md, que dice cómo reproducir cada versión.
import { inicioTemporadaFrio, type Dia } from "./agro";
import type { Actividad, SitioCampo } from "./campos";
import { REGLAS_CUBIERTA, type TipoCubierta } from "./cubierta";
import { familiaDeModelo } from "./familias";
import type { Punto } from "./geo";
import { metrosEntre } from "./informeCarga";

export const VERSION_CULTIVO = 2;

export type Etapa = "reposo" | "inicial" | "desarrollo" | "media" | "final";

/** Cómo se ve el cultivo a lo largo del ciclo: anual, de hoja caduca o de hoja perenne. */
export type Porte = "anual" | "caduco" | "perenne";

/** Nombre de cada etapa en palabras del lote. Los de hoja perenne no tienen etapas marcadas. */
export const NOMBRE_ETAPA: Record<Exclude<Porte, "perenne">, Record<Etapa, string>> = {
  anual: { reposo: "Sin cultivo", inicial: "Implantación", desarrollo: "Crecimiento", media: "Plena cobertura", final: "Madurez" },
  caduco: { reposo: "Reposo", inicial: "Brotación", desarrollo: "Crecimiento", media: "Plena hoja", final: "Fin de ciclo" },
};

type Kc = readonly [ini: number, med: number, fin: number];
type Duracion = readonly [ini: number, des: number, med: number, fin: number];

export type Parametros = {
  kc: Kc;
  /** Con pasto o cubierta viva entre hileras, si FAO-56 lo separa. */
  kcCubierta?: Kc;
  /** Días de cada etapa. Sin duración, la etapa sale solo del estado fenológico cargado. */
  dias?: Duracion;
  /** Perennes: día (MM-DD) en que empieza el ciclo si no hay estado cargado. */
  inicio?: string;
  /** Perenne de hoja caduca: fuera del ciclo está en reposo y no se estima consumo. */
  caduco?: boolean;
  /** Kc fuera del ciclo en los de hoja perenne. */
  kcFuera?: number;
  /** Sin etapas publicadas y con un consumo que casi no cambia: se usa el Kc medio todo el año, sin pedir el estado. */
  parejo?: boolean;
  /** Florece en invierno, sin hojas: la floración no abre el ciclo. */
  florSinHojas?: boolean;
  /** Se muestran las horas de frío del invierno. */
  frio?: boolean;
  /** Temperatura base de los grados-día, si hay una propia del cultivo; si no, TBASE_GENERAL. */
  tbase?: number;
  /** Lo que conviene saber de este cultivo, en una línea. */
  nota?: string;
};

/** Base de los grados-día en todo el proyecto (D-40), para los cultivos sin una propia con fuente. */
export const TBASE_GENERAL = 10;

// FAO-56, tablas 11 (duraciones) y 12 (Kc), https://www.fao.org/4/x0490e/x0490e0b.htm. Donde la tabla da un rango, el
// punto medio. Los meses de inicio de los perennes son los de la tabla corridos seis meses (hemisferio sur).
const CALIFORNIA: Duracion = [30, 50, 130, 30]; // "Deciduous orchard", California, marzo
const CAROZO = { kc: [0.45, 0.9, 0.65], kcCubierta: [0.5, 1.15, 0.9], dias: CALIFORNIA, inicio: "09-01", caduco: true, frio: true } as const;
const PEPITA = { ...CAROZO, kc: [0.45, 0.95, 0.7], kcCubierta: [0.5, 1.2, 0.95] } as const;
const CITRICO = { kc: [0.65, 0.6, 0.65], kcCubierta: [0.8, 0.8, 0.8], dias: [60, 90, 120, 95], inicio: "07-01" } as const;
// Los que FAO-56 no trae salen de la serie que la actualiza en Irrigation Science (2024). Da el Kc según cuánto suelo cubre
// la copa: se usa la fila de plantación adulta que llega a la mitad (0,5). No da duraciones: en los de hoja caduca valen las
// generales de FAO-56. SUBTROPICALES: https://doi.org/10.1007/s00271-024-00925-7, tabla 3. TEMPLADOS:
// https://doi.org/10.1007/s00271-024-00964-0, tablas 9 y 12. AROMÁTICAS: https://doi.org/10.1007/s00271-024-00960-4, tabla 7.
const CADUCO_GENERAL = { dias: CALIFORNIA, inicio: "09-01", caduco: true } as const;
const VID_MESA = { kc: [0.3, 0.85, 0.45], dias: [20, 50, 75, 60], inicio: "09-01", caduco: true, frio: true } as const;

export const PARAMETROS: Record<string, Parametros> = {
  // Perennes
  almendro: { kc: [0.4, 0.9, 0.65], dias: CALIFORNIA, inicio: "09-01", caduco: true, frio: true },
  nogal: { kc: [0.5, 1.1, 0.65], dias: [20, 10, 130, 30], inicio: "10-01", caduco: true, frio: true },
  pecan: CAROZO, // la nota 20 de la tabla 12 pone al pecán con los de carozo
  // Sin duraciones: con las de la tabla 11 (150 días desde febrero) quedaría en reposo a fin de diciembre, con el fruto en la planta.
  pistacho: { kc: [0.4, 1.1, 0.45], caduco: true, frio: true },
  avellano: { ...CADUCO_GENERAL, kc: [0.4, 0.8, 0.5], florSinHojas: true, frio: true }, // TEMPLADOS, cobertura 0,35 a 0,55
  olivo: { kc: [0.65, 0.7, 0.7], dias: [30, 90, 60, 90], inicio: "09-01", kcFuera: 0.5, frio: true },
  vid_vino: { ...VID_MESA, kc: [0.3, 0.7, 0.45] },
  vid_mesa: VID_MESA,
  vid_pasa: VID_MESA,
  durazno: CAROZO,
  ciruelo: CAROZO,
  damasco: CAROZO,
  cerezo: PEPITA, // la tabla 12 pone al cerezo con manzano y peral
  manzano: PEPITA,
  peral: PEPITA,
  limonero: CITRICO,
  naranjo: CITRICO,
  mandarino: CITRICO,
  pomelo: CITRICO,
  higuera: { ...CADUCO_GENERAL, kc: [0.4, 0.8, 0.4] }, // SUBTROPICALES, cobertura 0,30 a 0,50
  granado: { ...CADUCO_GENERAL, kc: [0.45, 0.7, 0.45] }, // SUBTROPICALES, cobertura 0,40 a 0,60
  arandano: { kc: [0.55, 0.9, 0.75], caduco: true }, // TEMPLADOS, arándano alto; el calendario cambia mucho con la variedad
  tuna: { kc: [0.3, 0.4, 0.3], parejo: true }, // SUBTROPICALES, cobertura 0,30 a 0,50
  palto: { kc: [0.6, 0.85, 0.75], parejo: true }, // FAO-56
  cana_azucar: { kc: [0.4, 1.25, 0.75], caduco: true }, // FAO-56; el ciclo empieza con cada corte
  // Forrajes: el promedio entre cortes o pastoreos de FAO-56 (en la pastura, el punto medio de 0,85 a 1,05).
  alfalfa: { kc: [0.4, 0.95, 0.9], parejo: true, nota: "Promedio entre cortes: recién cortada consume menos y crecida, más." },
  pastura: { kc: [0.4, 0.95, 0.85], parejo: true, nota: "Promedio entre pastoreos: recién comida consume menos y crecida, más." },
  // Anuales
  girasol: {
    kc: [0.35, 1.08, 0.35],
    dias: [25, 35, 45, 25],
    tbase: 6,
    nota: "Período crítico: desde 30 días antes de la floración hasta 20 después.",
  },
  algodon: { kc: [0.35, 1.18, 0.6], dias: [30, 50, 60, 55] },
  maiz: { kc: [0.3, 1.2, 0.48], dias: [25, 40, 45, 30] },
  sorgo: { kc: [0.3, 1.05, 0.55], dias: [20, 35, 45, 30] },
  soja: { kc: [0.4, 1.15, 0.5], dias: [20, 33, 60, 25] },
  poroto: { kc: [0.4, 1.15, 0.35], dias: [20, 30, 40, 20] },
  trigo: { kc: [0.3, 1.15, 0.33], dias: [20, 50, 60, 30] },
  tomate: { kc: [0.6, 1.15, 0.8], dias: [30, 40, 40, 25] },
  pimiento: { kc: [0.6, 1.05, 0.9], dias: [30, 40, 110, 30] },
  pimiento_pimenton: { kc: [0.6, 1.05, 0.9], dias: [30, 40, 110, 30] },
  cebolla: { kc: [0.7, 1.05, 0.75], dias: [20, 35, 110, 45] },
  ajo: { kc: [0.7, 1, 0.7] },
  papa: { kc: [0.5, 1.15, 0.75], dias: [25, 30, 38, 30] },
  zapallo: { kc: [0.5, 1, 0.8], dias: [20, 30, 30, 20] },
  // AROMÁTICAS; duraciones medidas en Birjand, Irán (https://doi.org/10.22067/jsw.v29i5.24171).
  comino: { kc: [0.4, 1, 0.6], dias: [24, 40, 31, 19] },
  lechuga: { kc: [0.7, 1, 0.95], dias: [25, 35, 30, 10] },
};

/** Temperatura base de los grados-día de un cultivo (°C). */
export const tbaseDe = (codigo: string): number => PARAMETROS[codigo]?.tbase ?? TBASE_GENERAL;

// ---------------------------------------------------------------- fechas

const DIA = 86400e3;
const ms = (f: string) => Date.parse(`${f.slice(0, 10)}T00:00:00Z`);
/** Días de `a` a `b` (fechas AAAA-MM-DD). */
export const diasEntre = (a: string, b: string): number => Math.round((ms(b) - ms(a)) / DIA);
export const sumarDias = (f: string, n: number): string => new Date(ms(f) + n * DIA).toISOString().slice(0, 10);

/** La última vez que pasó ese día del año (MM-DD), hoy incluido. */
export function ultimoInicio(mmdd: string, hoy: string): string {
  const este = `${hoy.slice(0, 4)}-${mmdd}`;
  return este <= hoy ? este : `${Number(hoy.slice(0, 4)) - 1}-${mmdd}`;
}

// ---------------------------------------------------------------- etapa y Kc

/**
 * Etapa de FAO-56 según el estado fenológico (código BBCH de la lista de la base, D-165). En los frutales de hoja caduca
 * la floración va antes que las hojas; en los anuales, la floración ya es con el cultivo cerrado.
 */
export function etapaDeBbch(bbch: string | null, grupo: string | null): Etapa | null {
  if (!bbch || !/^\d{1,2}$/.test(bbch)) return null;
  const n = Number(bbch[0]);
  const florAntes = grupo === "Frutos secos" || grupo === "Carozo y pepita";
  if (n === 0) return bbch === "00" || bbch === "01" ? "reposo" : "inicial";
  if (n <= 4) return "desarrollo";
  if (n <= 6) return florAntes ? "inicial" : grupo === "Vid" ? "desarrollo" : "media";
  if (n === 7) return bbch === "71" && (florAntes || grupo === "Vid") ? "desarrollo" : "media";
  if (n === 8) return bbch === "81" ? "media" : "final";
  return "final";
}

/** Etapa y Kc a los `d` días del inicio del ciclo; null si todavía no empezó o ya terminó. */
export function etapaPorDias(d: number, kc: Kc, dias: Duracion): { etapa: Etapa; kc: number } | null {
  if (d < 0) return null;
  const [ini, med, fin] = kc;
  const [a, b, c, e] = dias;
  if (d < a) return { etapa: "inicial", kc: ini };
  if (d < a + b) return { etapa: "desarrollo", kc: ini + ((med - ini) * (d - a)) / b };
  if (d < a + b + c) return { etapa: "media", kc: med };
  if (d < a + b + c + e) return { etapa: "final", kc: med + ((fin - med) * (d - a - b - c)) / e };
  return null;
}

/** Kc de una etapa sin saber en qué día va: en las de cambio, el punto medio. */
function kcDeEtapa(e: Etapa, [ini, med, fin]: Kc): number | null {
  return { reposo: null, inicial: ini, desarrollo: (ini + med) / 2, media: med, final: (med + fin) / 2 }[e];
}

/** Primer día (desde el inicio del ciclo) y primer día de la siguiente, de cada etapa. */
export function tramos(dias: Duracion): { etapa: Exclude<Etapa, "reposo">; desde: number; hasta: number }[] {
  let d = 0;
  return (["inicial", "desarrollo", "media", "final"] as const).map((etapa, i) => ({ etapa, desde: d, hasta: (d += dias[i]!) }));
}

/**
 * Inicio del ciclo corrido lo mínimo para que el día de la observación caiga en la etapa observada: si el lote viene
 * adelantado o atrasado, se corre todo el ciclo. Sin fecha de referencia, la observación va en el medio de su etapa.
 */
export function anclar(inicio: string | null, observado: string, etapa: Etapa, dias: Duracion): string | null {
  const t = tramos(dias).find((x) => x.etapa === etapa);
  if (!t) return inicio;
  if (!inicio) return sumarDias(observado, -Math.floor((t.desde + t.hasta) / 2));
  const d = diasEntre(inicio, observado);
  return sumarDias(observado, -Math.min(Math.max(d, t.desde), t.hasta - 1));
}

/** En los perennes, una brotación de agosto es del ciclo que empieza y no del anterior: vale el año que menos se corre. */
function cicloObservado(ref: string | null, perenne: boolean, observado: string, etapa: Etapa, dias: Duracion): string | null {
  const anio = (f: string, n: number) => `${Number(f.slice(0, 4)) + n}${f.slice(4)}`;
  const refs = ref && perenne ? [-1, 0, 1].map((n) => anio(ref, n)) : [ref];
  return refs
    .map((r) => ({ r, inicio: anclar(r, observado, etapa, dias) }))
    .sort((x, y) => corrida(x) - corrida(y))[0]!.inicio;
}
const corrida = (x: { r: string | null; inicio: string | null }): number => (x.r && x.inicio ? Math.abs(diasEntre(x.r, x.inicio)) : 0);

export type EstadoCargado = { on: string; label: string | null; bbch: string | null; viejo: boolean } | null;

/** De dónde sale la etapa: el estado cargado, la fecha de siembra o el calendario de referencia. */
export type Origen = "estado" | "siembra" | "calendario";

/** El ciclo para dibujarlo: cuándo empezó, cuánto dura cada etapa y el Kc de cada día. */
export type Ciclo = { inicio: string; origen: Origen; dias: Duracion; kcDia: (dia: number) => number };

export type Seguimiento =
  | { tipo: "sin_parametros" }
  | { tipo: "falta"; que: "siembra" | "estado" }
  | { tipo: "sin_sembrar"; siembra: string }
  | { tipo: "terminado"; ciclo: Ciclo }
  | { tipo: "reposo"; ciclo: Ciclo | null }
  | {
      tipo: "activo";
      etapa: Etapa;
      origen: Origen;
      ciclo: Ciclo | null;
      /** Kc de una fecha: hoy o un día del pronóstico. null si ese día el cultivo ya terminó. */
      kc: (fecha: string) => number | null;
    };

type DeActividad = Pick<Actividad, "crop_code" | "start_date" | "inter_row_cover">;

export const porteDe = (codigo: string | null, perenne: boolean): Porte =>
  !perenne ? "anual" : codigo && PARAMETROS[codigo] && !PARAMETROS[codigo].caduco ? "perenne" : "caduco";

export function seguimiento(a: DeActividad, perenne: boolean, grupo: string | null, estado: EstadoCargado, hoy: string): Seguimiento {
  const p = a.crop_code ? PARAMETROS[a.crop_code] : undefined;
  if (!p) return { tipo: "sin_parametros" };
  const kc = a.inter_row_cover === "cubierta_vegetal" && p.kcCubierta ? p.kcCubierta : p.kc;
  // En los de hoja perenne el Kc casi no cambia: el estado se muestra, pero manda el calendario.
  const flor = p.florSinHojas && /^[56]/.test(estado?.bbch ?? "");
  const anotado = estado && !(perenne && !p.caduco) ? (flor ? "reposo" : etapaDeBbch(estado.bbch, grupo)) : null;
  const visto = estado?.viejo ? null : anotado;

  if (!perenne && a.start_date && a.start_date > hoy) return { tipo: "sin_sembrar", siembra: a.start_date };
  if (p.parejo) return { tipo: "activo", etapa: "media", origen: "calendario", ciclo: null, kc: () => kc[1] };
  if (!p.dias) {
    // Sin duraciones, la etapa sale solo de lo observado.
    if (!visto) return !perenne && !a.start_date ? { tipo: "falta", que: "siembra" } : { tipo: "falta", que: "estado" };
    if (visto === "reposo") return { tipo: "reposo", ciclo: null };
    const fijo = kcDeEtapa(visto, kc);
    return { tipo: "activo", etapa: visto, origen: "estado", ciclo: null, kc: () => fijo };
  }

  const { dias } = p;
  const ref = perenne ? (p.inicio ? ultimoInicio(p.inicio, hoy) : null) : a.start_date;
  const observado = anotado && anotado !== "reposo" ? cicloObservado(ref, perenne, estado!.on, anotado, dias) : null;
  // Una observación de hace más de tres semanas ya no dice la etapa de hoy, pero sigue ubicando el ciclo mientras dure.
  const vale =
    observado != null &&
    (visto != null || (observado <= hoy && diasEntre(observado, hoy) < tramos(dias)[3]!.hasta && (perenne || !a.start_date || estado!.on >= a.start_date)));
  const inicio = vale ? observado : ref;
  if (!inicio) return { tipo: "falta", que: perenne ? "estado" : "siembra" };
  const origen: Origen = vale || visto ? "estado" : perenne ? "calendario" : "siembra";
  const ciclo: Ciclo = { inicio, origen, dias, kcDia: (d) => etapaPorDias(d, kc, dias)?.kc ?? p.kcFuera ?? 0 };
  if (visto === "reposo") return { tipo: "reposo", ciclo };
  const x = etapaPorDias(diasEntre(inicio, hoy), kc, dias);
  if (!x && !perenne) return { tipo: "terminado", ciclo };
  if (!x && p.caduco) return { tipo: "reposo", ciclo };
  return {
    tipo: "activo",
    etapa: x?.etapa ?? "final",
    origen,
    ciclo,
    kc: (f) => etapaPorDias(diasEntre(inicio, f), kc, dias)?.kc ?? p.kcFuera ?? null,
  };
}

// ---------------------------------------------------------------- agua

export type DiaAgua = { fecha: string; et0: number; kc: number | null; etc: number | null; lluvia: number | null };

/** Consumo estimado de cada día del pronóstico. Los días sin ET0 no entran. */
export function aguaDelCultivo(s: Seguimiento, dias: { date: string; et0_mm: number | null; rain_mm: number | null }[]): DiaAgua[] {
  return dias.flatMap((d) => {
    if (d.et0_mm == null) return [];
    const kc = s.tipo === "activo" ? s.kc(d.date) : null;
    return [{ fecha: d.date, et0: d.et0_mm, kc, etc: kc == null ? null : kc * d.et0_mm, lluvia: d.rain_mm }];
  });
}

/** Suma de una columna; null si no hay ningún día con dato. */
export function suma(dias: DiaAgua[], que: "et0" | "etc" | "lluvia"): number | null {
  const v = dias.flatMap((d) => (d[que] == null ? [] : [d[que]]));
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
}

// ---------------------------------------------------------------- aire: qué sensor vale para el lote

export type SensorAire = { id: string; nombre: string; propio: boolean; metros: number | null };

/**
 * El C01 del lote o, si no tiene, el más cercano del campo. Bajo invernadero o túnel el aire de afuera no vale (D-148):
 * solo sirve uno propio; y un C01 que está bajo cubierta no sirve para los lotes a cielo abierto.
 */
export function sensorDeAire(
  lote: { id: string; centro: Punto | null; cubierta: TipoCubierta | null },
  sitios: SitioCampo[],
  cubiertaDe: (lote: string) => TipoCubierta | null,
): SensorAire | null {
  const clima = sitios.filter((s) => s.device && familiaDeModelo(s.device.type) === "clima");
  const propio = clima.find((s) => s.plot_id === lote.id);
  if (propio) return { id: propio.id, nombre: propio.name, propio: true, metros: null };
  if (lote.cubierta && !REGLAS_CUBIERTA[lote.cubierta].clima) return null;
  const metros = (s: SitioCampo) =>
    lote.centro && s.lat != null && s.lng != null ? metrosEntre(lote.centro, { latitude: s.lat, longitude: s.lng }) : null;
  const otros = clima
    .filter((s) => {
      const cubierta = s.plot_id ? cubiertaDe(s.plot_id) : null;
      return !cubierta || REGLAS_CUBIERTA[cubierta].clima;
    })
    .map((s) => ({ id: s.id, nombre: s.name, propio: false, metros: metros(s) }))
    .sort((a, b) => (a.metros ?? Infinity) - (b.metros ?? Infinity));
  return otros[0] ?? null;
}

// ---------------------------------------------------------------- grados-día y frío

/**
 * Un día cuenta si el sensor midió casi todo el día y la temperatura varió al menos 1 °C. `horas_datos` cuenta también las
 * lecturas con la temperatura descartada: el 23/11/2026 el C01 de la EEA tuvo 24 h de datos y casi ninguna válida.
 */
const HORAS_MINIMAS = 20;
const AMPLITUD_MINIMA = 1;
const completo = (d: Dia): boolean =>
  d.family === "C01" && d.horas_datos >= HORAS_MINIMAS && d.tmin != null && d.tmax != null && d.tmax - d.tmin >= AMPLITUD_MINIMA;

export type Acumulado = {
  total: number;
  /** Días con dato y días del período. */
  dias: number;
  de: number;
  /** Primer día con dato. */
  primero: string | null;
};

/** Suma de una medida diaria entre dos fechas, con cuántos días la sostienen. No completa los que faltan. */
export function acumular(dias: Dia[], desde: string, hasta: string, que: "gdd" | "horas_frio"): Acumulado {
  const con = dias.filter((d) => d.dia >= desde && d.dia <= hasta && completo(d)).sort((a, b) => a.dia.localeCompare(b.dia));
  return {
    total: con.reduce((s, d) => s + (d[que] ?? 0), 0),
    dias: con.length,
    de: Math.max(0, diasEntre(desde, hasta) + 1),
    primero: con[0]?.dia ?? null,
  };
}

/** Desde cuándo se acumulan los grados-día: siembra en los anuales; brotación observada o inicio del ciclo en los perennes. */
export function inicioGrados(
  a: DeActividad,
  perenne: boolean,
  brotacion: string | null,
  hoy: string,
): { fecha: string; que: "siembra" | "brotación" | "ciclo" } | null {
  if (!perenne) return a.start_date && a.start_date <= hoy ? { fecha: a.start_date, que: "siembra" } : null;
  if (brotacion) return { fecha: brotacion, que: "brotación" };
  const inicio = (a.crop_code && PARAMETROS[a.crop_code]?.inicio) || "09-01";
  return { fecha: ultimoInicio(inicio, hoy), que: "ciclo" };
}

/** Invierno que corresponde mostrar: del 1 de mayo al 31 de agosto (el de este año desde mayo; antes, el anterior). */
export function invierno(hoy: string): { desde: string; hasta: string; anio: string; enCurso: boolean } {
  const desde = inicioTemporadaFrio(hoy);
  const fin = `${desde.slice(0, 4)}-08-31`;
  return { desde, hasta: hoy <= fin ? sumarDias(hoy, -1) : fin, anio: desde.slice(0, 4), enCurso: hoy <= fin };
}
