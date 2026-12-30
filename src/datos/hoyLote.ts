// Resumen "Hoy" de la ficha del lote: qué avisos tiene, si le falta agua, cuándo recibió agua y a qué temperatura está.
// Los niveles, el umbral y los avisos los calcula la base (establishment_status, D-171); acá solo se elige qué decir y, si
// falta un dato, cuál. Funciones puras: se prueban con vitest.
import { num } from "./agro";
import { mm } from "./campos";
import { RECIENTE_MIN, type DatoAhora } from "./datoAhora";
import { COLOR_NIVEL, type AvisoLote, type EstadoLote } from "./estadoCampo";

/** Avisos del lote, el más grave primero. El de agua bajo el umbral no se repite: lo dice el agua útil. */
export function avisosHoy(l: EstadoLote): AvisoLote[] {
  const a = (l.layers.avisos.items ?? []).filter((x) => !(x.layer === "agua" && x.level === "grave"));
  return [...a].sort((x, y) => Number(y.level === "grave") - Number(x.level === "grave"));
}

export type AguaHoy = {
  /** "62 %"; null si no se puede calcular. */
  valor: string | null;
  color: string | null;
  detalle: string[];
  /** Sitio al que le falta calibrar o cargar los umbrales. */
  falta: { sitio: string; texto: string } | null;
};

/** "Hasta el umbral: unos 6 días". Si pasaron días sin riego ni lluvia y el suelo no se secó, la pregunta de la base. */
function hastaUmbral(l: EstadoLote): string | null {
  const d = l.water.days_to_threshold;
  if (!d?.text) return null;
  if (d.state === "estimado") return `Hasta el umbral: ${d.text.charAt(0).toLowerCase()}${d.text.slice(1)}`;
  return d.state === "sin_secado_limpio" && d.since ? d.text : null;
}

/** Agua útil del lote contra su umbral; null si el lote no tiene sensor de suelo. */
export function aguaHoy(l: EstadoLote): AguaHoy | null {
  const w = l.water;
  if (!w.sites_b01) return null;
  const sin = l.sites.find((s) => s.water && !s.water.capas);
  const falta = sin?.water ? { sitio: sin.id, texto: sin.water.unit === "mv" ? "Falta calibrar las sondas" : "Faltan la capacidad de campo y el punto de marchitez" } : null;
  if (w.pct == null) return { valor: null, color: null, detalle: w.calibrated ? ["Sin lecturas en las últimas 24 h"] : [], falta: w.calibrated ? null : falta };
  const nivel = l.layers.agua.level;
  const contra =
    nivel === "grave" ? `Bajo el umbral de ${w.threshold} %` : nivel === "aviso" ? `Cerca del umbral de ${w.threshold} %` : nivel === "info" ? "Sobre capacidad de campo" : `Umbral: ${w.threshold} %`;
  const tendencia = w.trend === "secando" ? ", secando" : w.trend === "mojando" ? ", mojando" : "";
  return {
    valor: `${Math.round(w.pct)} %`,
    color: COLOR_NIVEL[nivel].texto,
    detalle: [
      contra + tendencia,
      w.n > 1 && w.min != null && w.max != null ? `Entre ${Math.round(w.min)} y ${Math.round(w.max)} % en ${w.n} sitios` : null,
      w.n < w.sites_b01 ? `Con ${w.n} de ${w.sites_b01} sitios` : null,
      hastaUmbral(l),
    ].filter((x): x is string => !!x),
    falta: null,
  };
}

export type RiegoHoy = { que: "riego" | "lluvia"; etiqueta: string; valor: string; detalle: string[] };

const dm = (iso: string) => new Date(Date.parse(iso) - 3 * 3600e3).toISOString().slice(5, 10).split("-").reverse().join("/");

/** El último riego o la última lluvia, lo más nuevo. Sin ninguno cargado en el año, null. */
export function riegoHoy(l: EstadoLote): RiegoHoy | null {
  const r = l.irrigation;
  if (r.days == null || !r.last_at) return null;
  const riego = !!r.last_irrigation_at && (!r.last_rain_at || Date.parse(r.last_irrigation_at) >= Date.parse(r.last_rain_at));
  const lamina = !riego && r.last_rain_mm != null ? r.last_rain_mm : null;
  return {
    que: riego ? "riego" : "lluvia",
    etiqueta: riego ? "Último riego" : "Última lluvia",
    valor: r.days <= 0 ? "Hoy" : r.days === 1 ? "Ayer" : `Hace ${r.days} días`,
    detalle: [
      lamina != null ? mm(lamina) : null,
      r.mm_7d > 0 && r.mm_7d !== lamina ? `${mm(r.mm_7d)} en 7 días` : null,
      riego ? null : r.last_irrigation_at ? `Último riego: ${dm(r.last_irrigation_at)}` : "Sin riegos cargados en el año",
    ].filter((x): x is string => !!x),
  };
}

export type TemperaturaHoy = { que: "tempSuelo" | "temperatura"; etiqueta: string; valor: string; detalle: string[] };

const rango = (v: number[]) => {
  const [a, b] = [num(Math.min(...v)), num(Math.max(...v))];
  return a === b ? `${a} °C` : `${a} a ${b} °C`;
};

/** Temperatura del suelo y del aire con lecturas de las últimas 2 h, como en los mapas. Entre sitios no se promedia. */
export function temperaturasHoy(l: EstadoLote, datos: ReadonlyMap<string, DatoAhora>, ahora = Date.now()): TemperaturaHoy[] {
  const d = l.sites.map((s) => datos.get(s.id)).filter((x): x is DatoAhora => !!x && ahora - Date.parse(x.reading_at) <= RECIENTE_MIN * 60_000);
  const de = (f: (x: DatoAhora) => number | null) => d.map(f).filter((v): v is number => v != null && Number.isFinite(v));
  const suelo = de((x) => x.soil_temp);
  const aire = de((x) => x.air_temp);
  const humedad = de((x) => x.humidity);
  const r: TemperaturaHoy[] = [];
  if (suelo.length) r.push({ que: "tempSuelo", etiqueta: "Temp. del suelo", valor: rango(suelo), detalle: suelo.length > 1 ? [`En ${suelo.length} sitios`] : [] });
  if (aire.length) {
    const min = l.climate?.min_24h;
    r.push({
      que: "temperatura",
      etiqueta: "Temp. del aire",
      valor: rango(aire),
      detalle: [humedad.length ? `Humedad ${Math.round(humedad[0]!)} %` : null, min != null ? `Mínima de 24 h: ${num(min)} °C` : null].filter((x): x is string => !!x),
    });
  }
  return r;
}

/** La lectura más nueva de los equipos del lote. */
export const ultimaDelLote = (l: EstadoLote): string | null =>
  l.sites
    .map((s) => s.t)
    .filter((t): t is string => !!t)
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(-1) ?? null;
