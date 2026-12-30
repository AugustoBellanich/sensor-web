// Panel del aire (D-196, D-197): DPV contra lo habitual del sitio, Delta T medido para pulverizar, horas de hoja
// mojada probable y DPV por día y hora. Todo sale de los promedios por hora de site_series, sin guardar nada: con la misma
// versión y las mismas lecturas da lo mismo.
//
// Regla 9 (D-168): si cambia una cuenta, un corte o la ventana, sube VERSION_AIRE y se anota en
// sensor-central/docs/calidad/informes/2026-12-30-panel-del-aire.md, que dice cómo reproducir cada versión.
import { fechaHoraArg } from "./grafico";

export const VERSION_AIRE = 3;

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

// ---------------------------------------------------------------- hoja mojada

export type HojaMojada = {
  /** Horas mojadas en las 24 h y en los DIAS_HABITUAL días anteriores a `hasta`. */
  en24: number;
  en30: number;
  /** Horas con datos en cada ventana. */
  conDatos24: number;
  conDatos30: number;
  /** El último período de horas seguidas: `inicio` en ms; `enCurso` si llega a la última hora con datos. */
  ultimo: { inicio: number; horas: number; enCurso: boolean } | null;
};

/** ¿El aire está a menos de CERCA_DEL_ROCIO del punto de rocío? null sin datos. */
export function cercaDelRocio(t: number | null, h: number | null): boolean | null {
  const rocio = puntoRocio(t, h);
  return rocio == null ? null : t! - rocio < CERCA_DEL_ROCIO;
}

/** Hoja mojada probable, con promedios por hora. Una hora seca o sin datos corta el período. */
export function hojaMojada(puntos: PuntoAire[], hasta: number): HojaMojada {
  const r: HojaMojada = { en24: 0, en30: 0, conDatos24: 0, conDatos30: 0, ultimo: null };
  let ultimaHora = 0;
  const orden = puntos
    .map((p) => ({ ms: Date.parse(p.t), mojada: cercaDelRocio(p.air_temp, p.humidity) }))
    .filter((p) => p.mojada != null && p.ms <= hasta && p.ms > hasta - DIAS_HABITUAL * DIA)
    .sort((a, b) => a.ms - b.ms);
  for (const p of orden) {
    const reciente = p.ms > hasta - DIA;
    ultimaHora = p.ms;
    r.conDatos30++;
    if (reciente) r.conDatos24++;
    if (!p.mojada) continue;
    r.en30++;
    if (reciente) r.en24++;
    if (r.ultimo && r.ultimo.inicio + r.ultimo.horas * HORA === p.ms) r.ultimo.horas++;
    else r.ultimo = { inicio: p.ms, horas: 1, enCurso: false };
  }
  if (r.ultimo) r.ultimo.enCurso = r.ultimo.inicio + (r.ultimo.horas - 1) * HORA === ultimaHora;
  return r;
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
