// Estado del campo por capas (D-165, D-171): lo que devuelve establishment_status y cómo se pinta.
// Los niveles y las razones los calcula la base (una sola vez, igual para app, web y alertas); acá solo
// se eligen colores, se ordena y se arma la tabla. Igual en la app (sensor-app/src/datos/estadoCampo.ts).
import { mensajeBase } from "./errores";
import { valorDiasUmbral, type DiasUmbral } from "./pronostico";
import { supabase } from "./supabase";
import { tono } from "@/tema/tono";

export type Nivel = "grave" | "aviso" | "info" | "bien" | "neutro" | "sin_dato";
export type CapaLote = "avisos" | "agua" | "riego" | "cultivo" | "cuaderno";

export const CAPAS: readonly { valor: CapaLote; texto: string }[] = [
  { valor: "avisos", texto: "Avisos" },
  { valor: "agua", texto: "Agua" },
  { valor: "riego", texto: "Riego" },
  { valor: "cultivo", texto: "Cultivo" },
  { valor: "cuaderno", texto: "Cuaderno" },
];

/** La primera vez se ve Avisos (D-165, 2); después, la última elegida. */
export const CAPA_INICIAL: CapaLote = "avisos";

export type EstadoCapa = { level: Nivel; reason: string; value?: number; group?: string | null; items?: AvisoLote[] };
export type AvisoLote = { level: Nivel; layer: string; reason: string };

export type AguaSitio = {
  unit: "hv" | "hg" | "mv";
  t: string | null;
  pct: number | null;
  over_cc: (number | null)[];
  capas: number;
  trend: "mojando" | "secando" | "estable" | null;
} | null;

export type SitioEstado = {
  id: string;
  name: string;
  device_type?: string | null;
  device_id?: string | null;
  t: string | null;
  age_h?: number | null;
  water: AguaSitio;
};

export type EstadoLote = {
  id: string;
  name: string;
  crop: {
    code: string | null;
    name: string | null;
    group: string | null;
    variety: string | null;
    planted_year: number | null;
    phenology: { on: string; code: string | null; label: string | null; text: string | null; bbch: string | null } | null;
    phenology_old: boolean | null;
  } | null;
  cover: { kind: string; since: string } | null;
  sites: SitioEstado[];
  water: {
    pct: number | null;
    min: number | null;
    max: number | null;
    n: number;
    sites_b01: number;
    calibrated: number;
    dispersed: boolean;
    over_cc_sites: number;
    waterlogged_sites: number;
    trend: "mojando" | "secando" | "estable" | null;
    t: string | null;
    fresh: boolean;
    p: number;
    p_source: "lote" | "cultivo" | "general";
    threshold: number;
    /** Días hasta el umbral (bloque 3, D-172); falta si la base todavía no tiene el bloque 3. */
    days_to_threshold?: DiasUmbral | null;
  };
  irrigation: {
    last_irrigation_at: string | null;
    last_rain_at: string | null;
    last_at: string | null;
    last_rain_mm: number | null;
    mm_7d: number;
    days: number | null;
  };
  notebook: {
    withholding: { until: string; product: string | null; applied_on: string } | null;
    last_application: { on: string; product: string | null } | null;
    damages: { on: string; cause: string; percent: number | null }[];
    last_observation: { on: string; pest: string | null } | null;
  };
  climate: { site_id: string; t: string; air_temp: number | null; humidity: number | null; min_24h: number | null } | null;
  network: { devices: number; level: Nivel | null; worst: { device_id: string; title: string | null } | null } | null;
  layers: Record<CapaLote, EstadoCapa>;
  attention: number;
};

export type EstadoCampo = {
  establishment_id: string;
  generated_at: string;
  rules: Record<string, number>;
  forecast_rules_version?: number;
  counts: Partial<Record<Nivel, number>> | null;
  plots: EstadoLote[];
  loose_sites: SitioEstado[];
};

export async function estadoCampo(id: string): Promise<{ estado: EstadoCampo | null; error: string | null }> {
  const { data, error } = await supabase.rpc("establishment_status", { p_establishment_id: id });
  return { estado: (data as EstadoCampo) ?? null, error: error ? mensajeBase(error.message) : null };
}

export type EstadoMisCampos = {
  id: string;
  name: string;
  plots: number;
  grave: number;
  aviso: number;
  info: number;
  bien: number;
  sin_dato: number;
  worst_plot: string | null;
  worst_reason: string | null;
};

export async function estadoMisCampos(): Promise<{ campos: EstadoMisCampos[]; error: string | null }> {
  const { data, error } = await supabase.rpc("my_establishments_status");
  return { campos: (data ?? []) as EstadoMisCampos[], error: error ? mensajeBase(error.message) : null };
}

export async function cambiarUmbralLote(lote: string, p: number | null): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("set_plot_depletion_p", { p_plot_id: lote, p_value: p });
  return { error: error ? mensajeBase(error.message) : null };
}

export type EstadoFenologico = { group_name: string; code: string; label: string; bbch: string | null; sort: number };

export async function estadosFenologicos(lote: string): Promise<{ estados: EstadoFenologico[]; error: string | null }> {
  const { data, error } = await supabase.rpc("plot_phenology_stages", { p_plot_id: lote });
  return { estados: (data ?? []) as EstadoFenologico[], error: error ? mensajeBase(error.message) : null };
}

// ---------------------------------------------------------------- colores

/** Colores de nivel de docs/estilo.md ("Medidor por zonas y niveles"): relleno y texto. */
export const COLOR_NIVEL: Record<Nivel, { relleno: string; texto: string; nombre: string }> = {
  grave: { relleno: tono("#dc2626"), texto: tono("#b91c1c"), nombre: "Grave" },
  aviso: { relleno: "#f59e0b", texto: tono("#b45309"), nombre: "Aviso" },
  info: { relleno: tono("#0284c7"), texto: tono("#0369a1"), nombre: "Sobre capacidad de campo" },
  bien: { relleno: tono("#059669"), texto: tono("#047857"), nombre: "Bien" },
  neutro: { relleno: tono("#64748b"), texto: tono("#475569"), nombre: "Sin aviso" },
  sin_dato: { relleno: tono("#94a3b8"), texto: tono("#64748b"), nombre: "Sin dato" },
};

/** Color del grupo del cultivo (docs/estilo.md, "Lote (ícono por cultivo)"). */
export const COLOR_GRUPO: Record<string, string> = {
  "Frutos secos": tono("#92400e"),
  Olivo: tono("#4d7c0f"),
  Vid: tono("#7e22ce"),
  "Carozo y pepita": tono("#dc2626"),
  Cítricos: tono("#ea580c"),
  "Otros frutales": tono("#be185d"),
  "Hortalizas y aromáticas": tono("#16a34a"),
  Extensivos: tono("#ca8a04"),
  Forrajes: tono("#65a30d"),
  Otros: tono("#64748b"),
};

/** Riego: un solo tono, más oscuro cuanto más reciente (sin ET0 no hay bueno ni malo). */
export function colorRiego(dias: number | null | undefined): string {
  if (dias == null) return COLOR_NIVEL.sin_dato.relleno;
  if (dias <= 2) return tono("#0369a1");
  if (dias <= 7) return tono("#0ea5e9");
  if (dias <= 14) return tono("#7dd3fc");
  return tono("#e0f2fe");
}

export const LEYENDA_RIEGO: readonly { color: string; texto: string }[] = [
  { color: tono("#0369a1"), texto: "Hasta 2 días" },
  { color: tono("#0ea5e9"), texto: "3 a 7 días" },
  { color: tono("#7dd3fc"), texto: "8 a 14 días" },
  { color: tono("#e0f2fe"), texto: "Más de 14 días" },
  { color: COLOR_NIVEL.sin_dato.relleno, texto: "Sin riegos ni lluvias" },
];

/** Relleno de un lote en el mapa según la capa elegida. */
export function colorLote(l: EstadoLote, capa: CapaLote): string {
  const c = l.layers[capa];
  if (c.level === "sin_dato") return COLOR_NIVEL.sin_dato.relleno;
  if (capa === "riego") return colorRiego(l.irrigation.days);
  if (capa === "cultivo") return COLOR_GRUPO[c.group ?? l.crop?.group ?? "Otros"] ?? COLOR_GRUPO.Otros;
  return COLOR_NIVEL[c.level].relleno;
}

/** Lote sin nada que mostrar en esa capa (sin equipos, sin dato, nada reciente): en el mapa va blanco y fino. */
export function loteQuieto(l: EstadoLote, capa: CapaLote): boolean {
  return colorQuieto(colorLote(l, capa), capa);
}
export function colorQuieto(color: string, capa: CapaLote): boolean {
  return color === COLOR_NIVEL.sin_dato.relleno || (capa === "cuaderno" && color === COLOR_NIVEL.neutro.relleno);
}

/** Leyenda de la capa: solo los niveles que puede tener. */
export function leyendaCapa(capa: CapaLote, lotes: EstadoLote[]): { color: string; texto: string }[] {
  if (capa === "riego") return [...LEYENDA_RIEGO];
  if (capa === "cultivo") {
    const grupos = [...new Set(lotes.map((l) => l.crop?.group).filter((g): g is string => !!g))];
    return [...grupos.map((g) => ({ color: COLOR_GRUPO[g] ?? COLOR_GRUPO.Otros, texto: g })), { color: COLOR_NIVEL.sin_dato.relleno, texto: "Sin cultivo cargado" }];
  }
  const niveles: Record<Exclude<CapaLote, "riego" | "cultivo">, Nivel[]> = {
    avisos: ["grave", "aviso", "bien", "sin_dato"],
    agua: ["grave", "aviso", "info", "bien", "sin_dato"],
    cuaderno: ["grave", "aviso", "info", "neutro"],
  };
  const texto: Partial<Record<Nivel, string>> =
    capa === "agua"
      ? { grave: "Bajo el umbral", aviso: "Cerca del umbral", info: "Sobre capacidad de campo", bien: "Bien", sin_dato: "Sin dato" }
      : capa === "cuaderno"
        ? { grave: "Carencia vigente", aviso: "Aplicación reciente", info: "Daño en 30 días", neutro: "Nada reciente" }
        : { grave: "Grave", aviso: "Aviso", bien: "Sin avisos", sin_dato: "Sin equipos" };
  return niveles[capa].map((n) => ({ color: COLOR_NIVEL[n].relleno, texto: texto[n] ?? COLOR_NIVEL[n].nombre }));
}

/** Cuántos lotes hay de cada color de la capa, en el orden de la leyenda (resumen de la lista plegada, D-193). */
export function conteoCapa(capa: CapaLote, lotes: EstadoLote[]): { color: string; texto: string; n: number }[] {
  return leyendaCapa(capa, lotes)
    .map((i) => ({ ...i, n: lotes.filter((l) => colorLote(l, capa) === i.color).length }))
    .filter((i) => i.n);
}

// ---------------------------------------------------------------- orden y tabla

const RANGO: Record<Nivel, number> = { grave: 5, aviso: 4, info: 3, bien: 2, neutro: 1, sin_dato: 0 };

/** Tarjetas por atención: el nivel de Avisos manda siempre (los avisos arriba), después el nombre. */
export function ordenarPorAtencion(lotes: EstadoLote[]): EstadoLote[] {
  return [...lotes].sort(
    (a, b) => RANGO[b.layers.avisos.level] - RANGO[a.layers.avisos.level] || a.name.localeCompare(b.name, "es"),
  );
}

/** Agua útil de un sitio para la lista de sitios (la misma cuenta que ahoraSitio, hecha en la base). */
export function aguaDeSitio(estado: EstadoCampo | null | undefined, sitio: string): { agua: number | null; t: string | null } | null {
  if (!estado) return null;
  const s = [...estado.plots.flatMap((l) => l.sites), ...(estado.loose_sites ?? [])].find((x) => x.id === sitio);
  return s ? { agua: s.water?.pct ?? null, t: s.t } : null;
}

export type FilaTabla = {
  lote: string;
  cultivo: string;
  agua: number | null;
  umbral: number;
  estadoAgua: string;
  diasUmbral: number | null;
  textoUmbral: string | null;
  diasRiego: number | null;
  lamina7: number;
  minima: number | null;
  fenologia: string | null;
  carencia: string | null;
  avisos: string;
};

const fecha = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : null);

export function filasTabla(lotes: EstadoLote[]): FilaTabla[] {
  return ordenarPorAtencion(lotes).map((l) => ({
    lote: l.name,
    cultivo: [l.crop?.name, l.crop?.variety].filter(Boolean).join(" ") || "Sin cultivo",
    agua: l.water.pct,
    umbral: l.water.threshold,
    estadoAgua: l.layers.agua.reason,
    diasUmbral: valorDiasUmbral(l.water.days_to_threshold),
    textoUmbral: l.water.days_to_threshold?.text ?? null,
    diasRiego: l.irrigation.days,
    lamina7: l.irrigation.mm_7d,
    minima: l.climate?.min_24h ?? null,
    fenologia: l.crop?.phenology?.label ? `${l.crop.phenology.label} (${fecha(l.crop.phenology.on)})` : null,
    carencia: l.notebook.withholding ? fecha(l.notebook.withholding.until) : null,
    avisos: l.layers.avisos.reason,
  }));
}

export const COLUMNAS_TABLA: readonly { clave: keyof FilaTabla; texto: string; numero?: boolean }[] = [
  { clave: "lote", texto: "Lote" },
  { clave: "cultivo", texto: "Cultivo" },
  { clave: "agua", texto: "Agua útil (%)", numero: true },
  { clave: "umbral", texto: "Umbral (%)", numero: true },
  { clave: "diasUmbral", texto: "Días hasta el umbral", numero: true },
  { clave: "diasRiego", texto: "Días sin riego ni lluvia", numero: true },
  { clave: "lamina7", texto: "Lámina 7 días (mm)", numero: true },
  { clave: "minima", texto: "Mínima 24 h (°C)", numero: true },
  { clave: "fenologia", texto: "Estado fenológico" },
  { clave: "carencia", texto: "Carencia hasta" },
  { clave: "avisos", texto: "Avisos" },
];

/** Orden de la tabla por una columna; los vacíos, siempre al final. */
export function ordenarTabla(filas: FilaTabla[], clave: keyof FilaTabla, asc: boolean): FilaTabla[] {
  return [...filas].sort((a, b) => {
    const x = a[clave];
    const y = b[clave];
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "es");
    return asc ? r : -r;
  });
}

/** CSV con punto y coma y coma decimal (se abre bien en una planilla en español). */
export function csvTabla(filas: FilaTabla[]): string {
  const celda = (v: unknown) => {
    if (v == null) return "";
    const t = typeof v === "number" ? String(Math.round(v * 10) / 10).replace(".", ",") : String(v);
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return [COLUMNAS_TABLA.map((c) => c.texto).join(";"), ...filas.map((f) => COLUMNAS_TABLA.map((c) => celda(f[c.clave])).join(";"))].join("\n");
}

/** "34 %" para una tarjeta; null sin dato. */
export function textoAgua(pct: number | null | undefined): string | null {
  return pct == null ? null : `${Math.round(pct)} %`;
}

/** Datos cortos de la tarjeta según la capa (además de la razón). */
export function datosTarjeta(l: EstadoLote, capa: CapaLote): string[] {
  const d: (string | null)[] = (() => {
    switch (capa) {
      case "agua":
        return [l.water.n ? `Umbral ${l.water.threshold} %` : null, textoDiasTarjeta(l), l.water.p_source === "lote" ? "p propio del lote" : null];
      case "riego":
        return [l.irrigation.last_rain_mm != null && l.irrigation.last_rain_at ? `Última lluvia ${fecha(l.irrigation.last_rain_at)}: ${String(l.irrigation.last_rain_mm).replace(".", ",")} mm` : null];
      case "cultivo":
        return [l.crop?.phenology_old ? "Observación de hace más de 3 semanas" : null];
      case "cuaderno":
        return [l.notebook.last_application ? `Última aplicación ${fecha(l.notebook.last_application.on)}` : null];
      case "avisos":
        return [textoAgua(l.water.pct) ? `Agua útil ${textoAgua(l.water.pct)}` : null, textoDiasTarjeta(l), l.layers.cultivo.level !== "sin_dato" ? (l.crop?.name ?? null) : null];
    }
  })();
  return d.filter((x): x is string => !!x);
}

/** "Umbral en unos 4 días" para la tarjeta del lote; null si no se estima. */
export function textoDiasTarjeta(l: EstadoLote): string | null {
  const d = l.water.days_to_threshold;
  if (!d?.text || d.state === "sin_dato" || d.state === "ya_bajo_umbral") return null;
  // Con `since` ya pasaron esos días y el suelo no se secó: vale el texto de la base.
  if (d.state === "sin_secado_limpio") return d.since ? d.text : "Días hasta el umbral: se estima con 2 días sin riego ni lluvia";
  return `Umbral: ${d.text.charAt(0).toLowerCase()}${d.text.slice(1)}`;
}
