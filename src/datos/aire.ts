// Panel del aire (D-196, D-197): DPV contra lo habitual del sitio, Delta T medido para pulverizar, períodos de hoja
// mojada probable, horas de sarna del pecán y DPV por día y hora. Todo sale de los promedios por hora de site_series, sin guardar nada: con la misma
// versión y las mismas lecturas da lo mismo.
//
// Regla 9 (D-168): si cambia una cuenta, un corte o la ventana, sube VERSION_AIRE y se anota en
// sensor-central/docs/calidad/informes/2026-12-30-panel-del-aire.md, que dice cómo reproducir cada versión.
import { fechaHoraArg } from "./grafico";

export const VERSION_AIRE = 2;

const HORA = 3600e3;
const DIA = 24 * HORA;

/** Días anteriores con los que se arma lo habitual, y cuántos hacen falta a esa hora para mostrarlo. */
export const DIAS_HABITUAL = 30;
export const MIN_DIAS_HABITUAL = 14;
/** Delta T adecuado para pulverizar (°C): los cortes de forecast_rules, versiones 1 y 2. */
export const DELTA_T = { min: 2, max: 8 } as const;
/** Hoja mojada probable: el aire a menos de esto del punto de rocío (°C). El corte que ya usaba la web. */
export const CERCA_DEL_ROCIO = 2;

// ---------------------------------------------------------------- fórmulas (iguales a las de la base)

const valida = (t: number | null, h: number | null): boolean => t != null && h != null && h > 0 && h <= 100;

/** Déficit de presión de vapor (kPa). Igual que _dpv(). */
export function dpv(t: number | null, h: number | null): number | null {
  if (!valida(t, h)) return null;
  return 0.6108 * Math.exp((17.27 * t!) / (t! + 237.3)) * (1 - h! / 100);
}

/** Punto de rocío (°C). Igual que _punto_rocio(). */
export function puntoRocio(t: number | null, h: number | null): number | null {
  if (!valida(t, h)) return null;
  const g = Math.log(h! / 100) + (17.27 * t!) / (237.3 + t!);
  return (237.3 * g) / (17.27 - g);
}

/** Delta T (°C): temperatura menos bulbo húmedo, Stull (2011). Igual que _delta_t(). */
export function deltaT(t: number | null, h: number | null): number | null {
  if (!valida(t, h)) return null;
  const r = Math.max(5, Math.min(99, h!));
  return (
    t! -
    (t! * Math.atan(0.151977 * Math.sqrt(r + 8.313659)) +
      Math.atan(t! + r) -
      Math.atan(r - 1.676331) +
      0.00391838 * r ** 1.5 * Math.atan(0.023101 * r) -
      4.686035)
  );
}

// ---------------------------------------------------------------- lo habitual

export type PuntoAire = { t: string; air_temp: number | null; humidity: number | null };

/** Día "AAAA-MM-DD" y hora (0 a 23) en Argentina. */
export function diaYHora(t: string | number): { dia: string; hora: number } {
  const f = fechaHoraArg(t);
  return { dia: f.slice(0, 10), hora: Number(f.slice(11, 13)) };
}

/** Percentil con interpolación lineal, como percentile_cont. */
export function percentil(orden: number[], p: number): number {
  const i = (orden.length - 1) * p;
  const a = Math.floor(i);
  const b = Math.min(a + 1, orden.length - 1);
  return orden[a] + (orden[b] - orden[a]) * (i - a);
}

export type Habitual = { hora: number; n: number; bajo: number; medio: number; alto: number };

/**
 * DPV habitual del sitio a cada hora: mediana y percentiles 10 y 90 de los días anteriores a `dia`. Una hora con menos
 * de MIN_DIAS_HABITUAL días queda en null.
 */
export function habitual(puntos: PuntoAire[], dia: string): (Habitual | null)[] {
  const porHora: number[][] = Array.from({ length: 24 }, () => []);
  const desde = new Date(Date.parse(`${dia}T00:00:00Z`) - DIAS_HABITUAL * DIA).toISOString().slice(0, 10);
  for (const p of puntos) {
    const v = dpv(p.air_temp, p.humidity);
    const x = diaYHora(p.t);
    if (v != null && x.dia < dia && x.dia >= desde) porHora[x.hora].push(v);
  }
  return porHora.map((l, hora) => {
    if (l.length < MIN_DIAS_HABITUAL) return null;
    const o = l.sort((a, b) => a - b);
    return { hora, n: o.length, bajo: percentil(o, 0.1), medio: percentil(o, 0.5), alto: percentil(o, 0.9) };
  });
}

const dos = (v: number) => v.toFixed(2).replace(".", ",");

export type Lectura = { nivel: "habitual" | "alto" | "bajo"; texto: string };

/** "Habitual para las 12 h (2,73)", "Más alto que lo habitual a las 12 h (2,73)". */
export function compararDpv(valor: number, h: Habitual | null): Lectura | null {
  if (!h) return null;
  if (valor > h.alto) return { nivel: "alto", texto: `Más alto que lo habitual a las ${h.hora} h (${dos(h.medio)})` };
  if (valor < h.bajo) return { nivel: "bajo", texto: `Más bajo que lo habitual a las ${h.hora} h (${dos(h.medio)})` };
  return { nivel: "habitual", texto: `Habitual para las ${h.hora} h (${dos(h.medio)})` };
}

// ---------------------------------------------------------------- un día, hora por hora

export type HoraAire = { hora: number; dpv: number; deltaT: number };

export function horasDelDia(puntos: PuntoAire[], dia: string): HoraAire[] {
  return puntos.flatMap((p) => {
    const x = diaYHora(p.t);
    const v = dpv(p.air_temp, p.humidity);
    const d = deltaT(p.air_temp, p.humidity);
    return x.dia === dia && v != null && d != null ? [{ hora: x.hora, dpv: v, deltaT: d }] : [];
  });
}

export type EstadoDeltaT = { nivel: "bien" | "seco" | "humedo"; texto: string };

/** Qué dice el Delta T para pulverizar. Es solo temperatura y humedad: el viento no lo mide el C01. */
export function estadoDeltaT(v: number): EstadoDeltaT {
  if (v > DELTA_T.max) return { nivel: "seco", texto: "Aire seco: la gota se evapora antes de llegar" };
  if (v < DELTA_T.min) return { nivel: "humedo", texto: "Aire muy húmedo: la gota fina queda en el aire" };
  return { nivel: "bien", texto: "Temperatura y humedad adecuadas" };
}

// ---------------------------------------------------------------- enfermedades

/** Horas seguidas de hoja mojada probable. `inicio` en ms; `enCurso` si llega hasta la última hora con datos. */
export type PeriodoMojado = { inicio: number; horas: number; temp: number; enCurso: boolean };

/** Los `n` períodos más largos, del más nuevo al más viejo. */
export function masLargos(periodos: PeriodoMojado[], n: number): PeriodoMojado[] {
  return [...periodos].sort((a, b) => b.horas - a.horas || b.inicio - a.inicio).slice(0, n).sort((a, b) => b.inicio - a.inicio);
}

export type HojaMojada = {
  horas: number;
  /** Horas con datos en la ventana, para decir con cuánto se contó. */
  conDatos: number;
  /** Del más viejo al más nuevo. */
  periodos: PeriodoMojado[];
  /** Horas mojadas de cada día de la ventana, del más viejo al más nuevo; null si el día no tiene datos. */
  porDia: { dia: string; horas: number | null }[];
};

/**
 * Hoja mojada probable en los DIAS_HABITUAL días anteriores a `hasta`: horas con el aire a menos de CERCA_DEL_ROCIO del
 * punto de rocío. Una hora seca o sin datos corta el período.
 */
export function hojaMojada(puntos: PuntoAire[], hasta: number): HojaMojada {
  const desde = hasta - DIAS_HABITUAL * DIA;
  const dias = new Map<string, number>();
  const periodos: PeriodoMojado[] = [];
  let conDatos = 0;
  let ultima = 0;
  const orden = puntos
    .map((p) => ({ ...p, ms: Date.parse(p.t), rocio: puntoRocio(p.air_temp, p.humidity) }))
    .filter((p) => p.rocio != null && p.ms > desde && p.ms <= hasta)
    .sort((a, b) => a.ms - b.ms);
  for (const p of orden) {
    conDatos++;
    ultima = p.ms;
    const { dia } = diaYHora(p.ms);
    const mojada = p.air_temp! - p.rocio! < CERCA_DEL_ROCIO;
    dias.set(dia, (dias.get(dia) ?? 0) + (mojada ? 1 : 0));
    if (!mojada) continue;
    const u = periodos[periodos.length - 1];
    if (u && u.inicio + u.horas * HORA === p.ms) {
      u.temp = (u.temp * u.horas + p.air_temp!) / (u.horas + 1);
      u.horas++;
    } else periodos.push({ inicio: p.ms, horas: 1, temp: p.air_temp!, enCurso: false });
  }
  const u = periodos[periodos.length - 1];
  if (u) u.enCurso = u.inicio + (u.horas - 1) * HORA === ultima;
  const fin = Date.parse(diaYHora(hasta).dia);
  const porDia = Array.from({ length: DIAS_HABITUAL }, (_, i) => {
    const dia = new Date(fin - (DIAS_HABITUAL - 1 - i) * DIA).toISOString().slice(0, 10);
    return { dia, horas: dias.get(dia) ?? null };
  });
  return { horas: periodos.reduce((a, p) => a + p.horas, 0), conDatos, periodos, porDia };
}

/**
 * Horas de sarna del pecán (Venturia effusa), criterio del Pecan Scab Advisor de Oklahoma Mesonet (Lee, 2023): horas con
 * humedad de 90 % o más y 70 °F (21,1 °C) o más en los últimos 14 días. Umbrales por susceptibilidad de la variedad. Sin
 * validar en la Argentina; no descuenta tratamientos ni cuenta la lluvia.
 */
export const SARNA_PECAN = { humedad: 90, temp: (70 - 32) / 1.8, dias: 14, umbrales: [10, 20, 30] } as const;

export function horasSarna(puntos: PuntoAire[], hasta: number): { horas: number; conDatos: number } {
  let horas = 0;
  let conDatos = 0;
  for (const p of puntos) {
    const t = Date.parse(p.t);
    if (!valida(p.air_temp, p.humidity) || t > hasta || t <= hasta - SARNA_PECAN.dias * DIA) continue;
    conDatos++;
    if (p.humidity! >= SARNA_PECAN.humedad && p.air_temp! >= SARNA_PECAN.temp) horas++;
  }
  return { horas, conDatos };
}

/** De septiembre a febrero: la temporada del modelo (1/3 al 31/8) pasada al hemisferio sur. */
export function temporadaSarna(dia: string): boolean {
  const mes = Number(dia.slice(5, 7));
  return mes >= 9 || mes <= 2;
}

/** Con menos del 90 % de las horas, estar debajo del umbral no dice nada; llegar a él, sí. */
export function textoSarna(horas: number, conDatos: number): string {
  const [a, b, c] = SARNA_PECAN.umbrales;
  if (horas >= c) return `Llega al umbral de todas las variedades (${c} h)`;
  if (horas >= b) return `Llega al umbral de las variedades de susceptibilidad media (${b} h)`;
  if (horas >= a) return `Llega al umbral de las variedades muy susceptibles (${a} h)`;
  if (conDatos < SARNA_PECAN.dias * 24 * 0.9) return "Faltan datos para comparar con los umbrales";
  return `Debajo del umbral de las variedades muy susceptibles (${a} h)`;
}

// ---------------------------------------------------------------- por día y hora

/** Hasta cuántos días entran en el cuadro por día y hora. */
export const MAX_DIAS_CUADRO = 38;

export type FilaCuadro = { dia: string; celdas: (number | null)[] };
export type Cuadro = { pasoH: number; filas: FilaCuadro[] };

/**
 * DPV por día (filas) y hora (columnas) de la serie del período. Con promedios de menos de 1 h se promedia por hora;
 * con 3 h, cada celda es de 3 h. Con intervalos más largos o más de MAX_DIAS_CUADRO días no hay cuadro.
 */
export function cuadroDpv(puntos: PuntoAire[], intervaloS: number): Cuadro | null {
  const pasoH = Math.max(1, intervaloS / 3600);
  if (pasoH > 3 || !puntos.length) return null;
  const dias = new Map<string, { suma: number; n: number }[]>();
  for (const p of puntos) {
    const v = dpv(p.air_temp, p.humidity);
    if (v == null) continue;
    const x = diaYHora(p.t);
    let f = dias.get(x.dia);
    if (!f) dias.set(x.dia, (f = Array.from({ length: 24 / pasoH }, () => ({ suma: 0, n: 0 }))));
    const c = f[Math.floor(x.hora / pasoH)];
    c.suma += v;
    c.n++;
  }
  const claves = [...dias.keys()].sort();
  if (!claves.length) return null;
  // Un día sin lecturas en el medio también va, vacío: el hueco se tiene que ver.
  const filas: FilaCuadro[] = [];
  for (let t = Date.parse(claves[0]); t <= Date.parse(claves[claves.length - 1]); t += DIA) {
    const dia = new Date(t).toISOString().slice(0, 10);
    const f = dias.get(dia);
    filas.push({ dia, celdas: f ? f.map((c) => (c.n ? c.suma / c.n : null)) : Array(24 / pasoH).fill(null) });
  }
  return filas.length > MAX_DIAS_CUADRO ? null : { pasoH, filas };
}
