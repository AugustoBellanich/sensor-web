// Cómo se arma el pronóstico (Administración → Modelo de pronóstico, solo admin y staff): fuentes y modelos, reglas con
// su versión, últimas bajadas y la comparación de cada noche contra los C01 (forecast_verification). Solo lee: el
// consenso, las frases y los avisos los calcula la base. Todavía no se ajusta al lote (D-166, etapa 3).
import { estadoEquipos, type EstadoEquipo } from "./equipos";
import { mensajeBase } from "./errores";
import { fechaHoraArg } from "./grafico";
import { supabase } from "./supabase";

export type Fuente = {
  code: string;
  name: string;
  models: string[];
  attribution_url: string | null;
  license: string | null;
  role: "principal" | "respaldo" | "inactiva";
};
export type VersionReglas = { version: number; rules: Record<string, number | number[]>; valid_from: string; reason: string };
export type Bajada = { started_at: string; source: string; ok: boolean; is_fallback: boolean; points: number; runs_saved: number; error: string | null };
export type Par = { site_id: string; variable: "temp_c" | "rh_pct"; valid_at: string; lead_day: 1 | 2; forecast: number; observed: number };

const MODELOS: Record<string, string> = {
  ecmwf_ifs025: "ECMWF (europeo)",
  gfs_seamless: "GFS (Estados Unidos)",
  icon_seamless: "ICON (Alemania)",
  gem_seamless: "GEM (Canadá)",
  met_ecmwf: "MET Norway (sobre ECMWF)",
};
/** Nombre para mostrar; un modelo nuevo sale con su código. */
export const nombreModelo = (codigo: string) => MODELOS[codigo] ?? codigo;

type Regla = { claves: string[]; etiqueta: string; unidad: string };
/** Los cortes de forecast_rules, por tema. `claves` con dos valores es un rango. */
export const GRUPOS_REGLAS: { titulo: string; reglas: Regla[] }[] = [
  {
    titulo: "Frase del día",
    reglas: [
      { claves: ["caluroso_c"], etiqueta: "Caluroso: máxima desde", unidad: "°C" },
      { claves: ["fresco_c"], etiqueta: "Fresco: máxima menor a", unidad: "°C" },
      { claves: ["soleado_pct"], etiqueta: "Soleado: nubosidad menor a", unidad: "%" },
      { claves: ["nublado_pct"], etiqueta: "Nublado: nubosidad mayor a", unidad: "%" },
      { claves: ["ventoso_kmh"], etiqueta: "Ventoso: ráfaga desde", unidad: "km/h" },
    ],
  },
  {
    titulo: "Avisos",
    reglas: [
      { claves: ["helada_c"], etiqueta: "Helada: mínima hasta", unidad: "°C" },
      { claves: ["calor_extremo_c"], etiqueta: "Calor extremo: máxima desde", unidad: "°C" },
      { claves: ["lluvia_mm"], etiqueta: "Lluvia: desde", unidad: "mm" },
      { claves: ["lluvia_prob"], etiqueta: "Lluvia: probabilidad desde", unidad: "%" },
    ],
  },
  {
    titulo: "Pulverización",
    reglas: [
      { claves: ["delta_t_min", "delta_t_max"], etiqueta: "Delta T", unidad: "°C" },
      { claves: ["viento_min_kmh", "viento_max_kmh"], etiqueta: "Viento", unidad: "km/h" },
      { claves: ["aplicar_desde_h", "aplicar_hasta_h"], etiqueta: "Horario", unidad: "h" },
      { claves: ["aplicar_min_h"], etiqueta: "Horas seguidas", unidad: "h" },
      { claves: ["lluvia_seca_mm"], etiqueta: "Sin lluvia: menos de", unidad: "mm/h" },
      { claves: ["aplicar_horizonte_h"], etiqueta: "Se busca en las próximas", unidad: "h" },
    ],
  },
  {
    titulo: "Días hasta el umbral de riego",
    reglas: [
      { claves: ["secado_ventana_dias"], etiqueta: "Secado: últimos", unidad: "días" },
      { claves: ["secado_min_dias"], etiqueta: "Mínimo sin riego ni lluvia", unidad: "días" },
      { claves: ["secado_espera_h"], etiqueta: "Espera tras riego o lluvia", unidad: "h" },
      { claves: ["lluvia_importante_mm"], etiqueta: "Lluvia importante: desde", unidad: "mm" },
      { claves: ["lluvia_importante_prob"], etiqueta: "Con probabilidad desde", unidad: "%" },
      { claves: ["umbral_max_dias"], etiqueta: "Se proyecta hasta", unidad: "días" },
    ],
  },
  {
    titulo: "Gráfico y vigencia",
    reglas: [
      { claves: ["umbrales_frio"], etiqueta: "Líneas de frío", unidad: "°C" },
      { claves: ["umbrales_calor"], etiqueta: "Líneas de calor", unidad: "°C" },
      { claves: ["corrida_max_h"], etiqueta: "Antigüedad máxima de los datos", unidad: "h" },
    ],
  },
];

const coma = (v: number) => String(v).replace(".", ",");

/** "2 a 8 °C", "0 y 2 °C"; null si la versión no tiene esa regla. */
export function valorRegla(r: Regla, reglas: VersionReglas["rules"]): string | null {
  const v = r.claves.map((c) => reglas[c]);
  if (v.some((x) => x == null)) return null;
  return `${v.map((x) => (Array.isArray(x) ? x.map(coma).join(" y ") : coma(x))).join(" a ")} ${r.unidad}`;
}

/** Claves de la versión que ningún grupo muestra: una regla nueva de la base no queda escondida. */
export function reglasSinNombre(reglas: VersionReglas["rules"]): string[] {
  const conocidas = new Set(GRUPOS_REGLAS.flatMap((g) => g.reglas.flatMap((r) => r.claves)));
  return Object.keys(reglas).filter((c) => !conocidas.has(c));
}

export type Diferencia = { /** Media de pronosticado − medido. */ media: number; /** Media de la diferencia sin signo. */ error: number; n: number };
export type ComparacionSitio = {
  sitio: string;
  /** Días distintos (hora argentina) con temperatura comparada a un día. */
  dias: number;
  resumen: { variable: Par["variable"]; plazo: 1 | 2; dif: Diferencia }[];
  /** Temperatura a un día, por hora argentina; null sin pares. */
  porHora: (Diferencia | null)[];
};

export function diferencia(pares: Pick<Par, "forecast" | "observed">[]): Diferencia | null {
  if (!pares.length) return null;
  let s = 0;
  let a = 0;
  for (const p of pares) {
    s += p.forecast - p.observed;
    a += Math.abs(p.forecast - p.observed);
  }
  return { media: s / pares.length, error: a / pares.length, n: pares.length };
}

/** Los pares de cada C01, resumidos por variable y plazo, y por hora del día. */
export function compararSitios(pares: Par[]): ComparacionSitio[] {
  const sitios = new Map<string, Par[]>();
  for (const p of pares) {
    const l = sitios.get(p.site_id);
    if (l) l.push(p);
    else sitios.set(p.site_id, [p]);
  }
  return [...sitios].map(([sitio, l]) => {
    const temp = l.filter((p) => p.variable === "temp_c" && p.lead_day === 1).map((p) => ({ ...p, local: fechaHoraArg(p.valid_at) }));
    return {
      sitio,
      dias: new Set(temp.map((p) => p.local.slice(0, 10))).size,
      resumen: (["temp_c", "rh_pct"] as const).flatMap((variable) =>
        ([1, 2] as const).flatMap((plazo) => {
          const dif = diferencia(l.filter((p) => p.variable === variable && p.lead_day === plazo));
          return dif ? [{ variable, plazo, dif }] : [];
        }),
      ),
      porHora: Array.from({ length: 24 }, (_, h) => diferencia(temp.filter((p) => Number(p.local.slice(11, 13)) === h))),
    };
  });
}

export type CampoBase = { id: string; name: string; lat: number | null; archived_at: string | null };
export type SitioBase = { id: string; name: string; establishment_id: string | null; lat: number | null };
type Equipo = Pick<EstadoEquipo, "id" | "type" | "site_id" | "site_name" | "establishment_id" | "last_reading_at">;
export type CampoComparado = {
  id: string;
  nombre: string;
  sitios: (ComparacionSitio & { nombre: string })[];
  /** Por qué falta una comparación o dejó de sumarse: sin ubicación, sin C01, un C01 que no manda. */
  notas: string[];
};

/** Un C01 que no manda hace más de esto ya no suma horas para comparar. */
const SIN_MANDAR_MS = 24 * 3600e3;

/** "15/12", en hora argentina. */
const diaMes = (t: string) => {
  const f = fechaHoraArg(t);
  return `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}`;
};

/**
 * Las comparaciones agrupadas por campo, con el motivo de lo que falta. Van todos los campos vigentes, y uno archivado
 * solo si todavía tiene horas comparadas. Primero los que tienen comparación.
 */
export function agruparPorCampo(campos: CampoBase[], sitios: SitioBase[], equipos: Equipo[], comparados: ComparacionSitio[], ahora: number): CampoComparado[] {
  const sitio = new Map(sitios.map((s) => [s.id, s]));
  const r = campos.flatMap((c): CampoComparado[] => {
    const suyos = comparados
      .filter((x) => sitio.get(x.sitio)?.establishment_id === c.id)
      .map((x) => ({ ...x, nombre: sitio.get(x.sitio)!.name }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    if (c.archived_at && !suyos.length) return [];
    const c01 = equipos.filter((e) => e.type === "C01" && e.establishment_id === c.id);
    const notas: string[] = [];
    if (c.lat == null && !sitios.some((s) => s.establishment_id === c.id && s.lat != null)) notas.push("Sin ubicación: no tiene pronóstico.");
    if (!c01.length) notas.push(suyos.length ? "Ya no tiene un C01: no se suman días." : "Sin C01: no hay con qué comparar.");
    for (const e of c01) {
      const t = e.last_reading_at;
      if (!t) notas.push(`${e.id} todavía no mandó datos.`);
      else if (ahora - Date.parse(t) > SIN_MANDAR_MS) notas.push(`${e.id} no manda desde el ${diaMes(t)}.`);
      else if (!suyos.some((x) => x.sitio === e.site_id)) notas.push(`${e.id} manda datos: se compara cada noche.`);
    }
    return [{ id: c.id, nombre: c.name, sitios: suyos, notas }];
  });
  return r.sort((a, b) => Number(!a.sitios.length) - Number(!b.sitios.length) || a.nombre.localeCompare(b.nombre, "es"));
}

/** Días de comparación que se leen y mínimo para ajustar (docs/propuestas/pronostico-del-campo.md, sección 4). */
export const DIAS_COMPARACION = 14;
export const MIN_DIAS_AJUSTE = 10;
const PAGINA = 1000; // tope de filas por consulta de la API

async function leerPares(fuente: string): Promise<{ pares: Par[]; error: string | null }> {
  const desde = new Date(Date.now() - DIAS_COMPARACION * 86400e3).toISOString();
  const pares: Par[] = [];
  for (let fila = 0; ; fila += PAGINA) {
    const { data, error } = await supabase
      .from("forecast_verification")
      .select("site_id, variable, valid_at, lead_day, forecast, observed")
      .eq("source", fuente)
      .gte("valid_at", desde)
      .order("valid_at")
      .order("site_id")
      .order("variable")
      .order("lead_day")
      .range(fila, fila + PAGINA - 1);
    if (error) return { pares, error: mensajeBase(error.message) };
    pares.push(...((data ?? []) as Par[]));
    if (!data || data.length < PAGINA) return { pares, error: null };
  }
}

export type ModeloPronostico = {
  fuentes: Fuente[];
  versiones: VersionReglas[];
  bajadas: Bajada[];
  campos: CampoComparado[];
  error: string | null;
};

export async function leerModelo(): Promise<ModeloPronostico> {
  const [f, r, b, c, s, e] = await Promise.all([
    supabase.from("forecast_sources").select("code, name, models, attribution_url, license, role"),
    supabase.from("forecast_rules").select("version, rules, valid_from, reason").order("version", { ascending: false }),
    supabase
      .from("forecast_fetch_log")
      .select("started_at, source, ok, is_fallback, points, runs_saved, error")
      .order("started_at", { ascending: false })
      .limit(6),
    supabase.from("establishments").select("id, name, lat, archived_at"),
    supabase.from("sites").select("id, name, establishment_id, lat"),
    estadoEquipos(),
  ]);
  const orden = { principal: 0, respaldo: 1, inactiva: 2 };
  const fuentes = ((f.data ?? []) as Fuente[]).sort((a, c) => orden[a.role] - orden[c.role]);
  const principal = fuentes.find((x) => x.role === "principal");
  const v = principal ? await leerPares(principal.code) : { pares: [], error: null };
  const falla = f.error ?? r.error ?? b.error ?? c.error ?? s.error;
  const errorCampos = c.error ?? s.error ?? e.error;
  return {
    fuentes,
    versiones: (r.data ?? []) as VersionReglas[],
    bajadas: (b.data ?? []) as Bajada[],
    // Si falta una de las partes, los motivos saldrían mal ("Sin C01"): no se muestra ninguno.
    campos: errorCampos ? [] : agruparPorCampo((c.data ?? []) as CampoBase[], (s.data ?? []) as SitioBase[], e.equipos, compararSitios(v.pares), Date.now()),
    error: falla ? mensajeBase(falla.message) : (e.error ?? v.error),
  };
}
