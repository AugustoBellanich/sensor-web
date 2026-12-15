// Copiado de sensor-app/src/datos/cubierta.ts (misma lógica en app y web, D-83; cambiar en los dos).
// Lote bajo cubierta (D-148, D-149, D-150, D-153): la cubierta de un lote con su historial, qué
// implica cada tipo, los sitios que hoy están bajo cubierta y el clima de interior por día con los
// umbrales de bibliografía. La base decide todo (set_plot_cover, add_water_event, site_cover_daily):
// acá se arma lo que se manda y se leen los resultados.
import { mensajeBase } from "./errores";
import { supabase } from "./supabase";

export type TipoCubierta = "invernadero" | "macrotunel" | "microtunel" | "malla";

export const TIPOS_CUBIERTA: TipoCubierta[] = ["invernadero", "macrotunel", "microtunel", "malla"];

export const NOMBRE_TIPO_CUBIERTA: Record<TipoCubierta, string> = {
  invernadero: "Invernadero",
  macrotunel: "Macrotúnel",
  microtunel: "Microtúnel",
  malla: "Malla",
};

/** D-149: en invernadero y macrotúnel no llueve; solo la malla hereda el clima del campo. */
export const REGLAS_CUBIERTA: Record<TipoCubierta, { lluvia: boolean; clima: boolean }> = {
  invernadero: { lluvia: false, clima: false },
  macrotunel: { lluvia: false, clima: false },
  microtunel: { lluvia: true, clima: false },
  malla: { lluvia: true, clima: true },
};

/** Una línea con lo que implica el tipo, para mostrar al elegirlo. */
export const AYUDA_TIPO_CUBIERTA: Record<TipoCubierta, string> = {
  invernadero: "La lluvia no se carga en este lote. El clima del campo no vale adentro.",
  macrotunel: "La lluvia no se carga en este lote. El clima del campo no vale adentro.",
  microtunel: "La lluvia se carga. El clima del campo no vale debajo del túnel.",
  malla: "Antigranizo o media sombra. La lluvia se carga y el clima del campo vale, aclarando «bajo malla».",
};

export type Cubierta = {
  id: string;
  plot_id: string;
  valid_from: string;
  valid_to: string | null;
  kind: TipoCubierta;
  notes: string | null;
};

/** La cubierta de hoy de un lote, como la trae la ficha del campo. */
export type CubiertaHoy = { kind: TipoCubierta; since: string };

/**
 * ¿La lluvia de esa fecha (AAAA-MM-DD; hoy si no se da) no cuenta en un lote con esta cubierta? Antes
 * de que empezara la cubierta de hoy no se sabe qué había: decide la base (add_water_event).
 */
export function sinLluvia(c: CubiertaHoy | null | undefined, fecha?: string): boolean {
  return !!c && !REGLAS_CUBIERTA[c.kind].lluvia && (!fecha || fecha >= c.since);
}

/** "No se cargó en Nave 1 y Nave 2: estaban bajo cubierta ese día." */
export function textoSalteados(nombres: string[]): string {
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : nombres[0];
  return `La lluvia no se cargó en ${lista}: ${nombres.length > 1 ? "estaban" : "estaba"} bajo cubierta ese día.`;
}

/** "lluvias_bajo_cubierta: 3 lluvias desde el 01/11/2026 (05/11/2026, 20/11/2026)" → cuántas y qué días. */
export function lluviasPendientes(mensaje: string): { cantidad: number; dias: string } | null {
  const m = /lluvias_bajo_cubierta: (\d+) lluvias desde el [\d/]+ \(([^)]*)\)/.exec(mensaje);
  return m ? { cantidad: Number(m[1]), dias: m[2] } : null;
}

// ---------------------------------------------------------------- base

export async function cubiertasLote(lote: string): Promise<{ cubiertas: Cubierta[]; error: string | null }> {
  const { data, error } = await supabase
    .from("plot_covers")
    .select("id, plot_id, valid_from, valid_to, kind, notes")
    .eq("plot_id", lote)
    .order("valid_from", { ascending: false });
  return { cubiertas: (data ?? []) as Cubierta[], error: error ? mensajeBase(error.message) : null };
}

export type ResultadoCubierta =
  | { ok: true; anuladas: number }
  | { ok: false; mensaje: string; lluvias: { cantidad: number; dias: string } | null };

/**
 * Poner, corregir, cambiar o sacar (tipo null) la cubierta desde una fecha. Si hay lluvias cargadas
 * en el período en que dejan de contar, la base las informa; con anularLluvias las anula con motivo.
 */
export async function guardarCubierta(
  lote: string,
  tipo: TipoCubierta | null,
  desde: string,
  notas: string | null,
  anularLluvias = false,
): Promise<ResultadoCubierta> {
  const { data, error } = await supabase.rpc("set_plot_cover", {
    p_plot_id: lote,
    p_kind: tipo,
    p_valid_from: desde,
    p_notes: notas,
    p_void_rain: anularLluvias,
  });
  if (error) return { ok: false, mensaje: mensajeBase(error.message), lluvias: lluviasPendientes(error.message) };
  return { ok: true, anuladas: Number((data as { voided_rain?: number } | null)?.voided_rain ?? 0) };
}

/** Sitios visibles que hoy están en un lote bajo cubierta, con el tipo. */
export async function sitiosBajoCubierta(): Promise<{ sitios: Map<string, TipoCubierta>; error: string | null }> {
  const { data, error } = await supabase.rpc("covered_sites");
  const sitios = new Map<string, TipoCubierta>();
  for (const f of (data ?? []) as { site_id: string; kind: TipoCubierta }[]) sitios.set(f.site_id, f.kind);
  return { sitios, error: error ? mensajeBase(error.message) : null };
}

// ---------------------------------------------------------------- clima de interior

export type ClaveUmbral = "hr_alta" | "racha_hr_alta" | "temp_alta" | "dpv_bajo" | "dpv_alto";

export type Umbral = {
  key: ClaveUmbral;
  value: number;
  unit: string;
  description: string;
  source: string | null;
  updated_at: string;
  /** null = nadie lo cambió todavía: vale el de bibliografía. */
  updated_by: string | null;
};

export type Umbrales = Record<ClaveUmbral, number>;

/** Valores de D-150, por si la tabla no se puede leer. */
export const UMBRALES_DEFECTO: Umbrales = {
  hr_alta: 90,
  racha_hr_alta: 8,
  temp_alta: 35,
  dpv_bajo: 0.5,
  dpv_alto: 1.5,
};

export type DiaCubierta = {
  dia: string;
  n: number;
  horas_datos: number;
  horas_hr_alta: number;
  racha_hr_alta: number;
  horas_temp_alta: number;
  horas_dpv_bajo: number;
  horas_dpv_alto: number;
  umbrales: Partial<Umbrales> | null;
};

export type ResumenCubierta = {
  dias: number;
  horasDatos: number;
  horasHrAlta: number;
  rachaMaxima: number;
  /** Días con una racha de HR alta igual o más larga que el umbral (riesgo alto de condensación). */
  diasRiesgo: number;
  horasTempAlta: number;
  horasDpvBajo: number;
  horasDpvAlto: number;
  umbrales: Umbrales;
};

/** Suma el período; los umbrales son los que usó la base (si no vinieron, los de D-150). */
export function resumenCubierta(dias: DiaCubierta[]): ResumenCubierta {
  const u: Umbrales = { ...UMBRALES_DEFECTO };
  for (const [k, v] of Object.entries(dias[0]?.umbrales ?? {})) if (v != null) u[k as ClaveUmbral] = Number(v);
  const suma = (f: (d: DiaCubierta) => number) => dias.reduce((s, d) => s + (f(d) || 0), 0);
  return {
    dias: dias.filter((d) => d.horas_datos > 0).length,
    horasDatos: suma((d) => d.horas_datos),
    horasHrAlta: suma((d) => d.horas_hr_alta),
    rachaMaxima: dias.reduce((m, d) => Math.max(m, d.racha_hr_alta || 0), 0),
    diasRiesgo: dias.filter((d) => (d.racha_hr_alta || 0) >= u.racha_hr_alta).length,
    horasTempAlta: suma((d) => d.horas_temp_alta),
    horasDpvBajo: suma((d) => d.horas_dpv_bajo),
    horasDpvAlto: suma((d) => d.horas_dpv_alto),
    umbrales: u,
  };
}

/** Indicadores de interior por día de un sitio (fechas AAAA-MM-DD, hora argentina). */
export async function climaCubierta(sitio: string, desde: string, hasta: string): Promise<{ dias: DiaCubierta[]; error: string | null }> {
  const { data, error } = await supabase.rpc("site_cover_daily", { p_site_id: sitio, p_from: desde, p_to: hasta });
  return { dias: (data ?? []) as DiaCubierta[], error: error ? mensajeBase(error.message) : null };
}

export async function umbralesCubierta(): Promise<{ umbrales: Umbral[]; error: string | null }> {
  const { data, error } = await supabase
    .from("cover_climate_thresholds")
    .select("key, value, unit, description, source, updated_at, updated_by")
    .order("key");
  return { umbrales: (data ?? []) as Umbral[], error: error ? mensajeBase(error.message) : null };
}

/** Solo admin y staff. */
export async function guardarUmbral(clave: ClaveUmbral, valor: number): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  const { error } = await supabase.rpc("set_cover_threshold", { p_key: clave, p_value: valor });
  return error ? { ok: false, mensaje: mensajeBase(error.message) } : { ok: true };
}
