// Lotes del campo, etapa 1 (D-142, D-145): campaña, resumen por campaña, avisos al dibujar,
// finalizar, dividir, unir y deshacer. El mismo archivo está en sensor-app y en sensor-web
// (src/datos/lotes.ts): cambiar en los dos. Las funciones puras se prueban con jest y vitest.
import type { Actividad } from "./campos";
import { mensajeBase } from "./errores";
import { textoHa, type PoligonoGeoJson } from "./geo";
import { supabase } from "./supabase";

type Hecho<T = object> = ({ ok: true } & T) | { ok: false; mensaje: string };
const falla = (e: { message: string }) => ({ ok: false as const, mensaje: mensajeBase(e.message) });

// ---------------------------------------------------------------- campaña

export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
] as const;

/** Inicio (AAAA-MM-DD) de la campaña que contiene la fecha, si la campaña empieza en ese mes. */
export function inicioCampana(fecha: string, mes: number): string {
  const anio = Number(fecha.slice(0, 4));
  const m = Number(fecha.slice(5, 7));
  return `${m < mes ? anio - 1 : anio}-${String(mes).padStart(2, "0")}-01`;
}

/** "2026/27" para una campaña que empieza en julio de 2026; "2026" si empieza en enero. */
export function nombreCampana(inicio: string): string {
  const anio = Number(inicio.slice(0, 4));
  return inicio.slice(5, 7) === "01" ? String(anio) : `${anio}/${String((anio + 1) % 100).padStart(2, "0")}`;
}

export async function cambiarMesCampana(campo: string, mes: number): Promise<Hecho> {
  const { error } = await supabase.rpc("set_establishment_season", { p_establishment_id: campo, p_month: mes });
  return error ? falla(error) : { ok: true };
}

// ---------------------------------------------------------------- historia del lote

export type Linaje = { id: string; name: string; kind: "division" | "union"; on_date: string };

/** Lote que dejó de existir (finalizado, dividido o unido a otro). Sigue en las campañas en que existió. */
export type LoteTerminado = {
  id: string;
  name: string;
  ended_on: string;
  area_ha: number | null;
  boundary: PoligonoGeoJson | null;
  origin: Linaje[];
  continued_in: Linaje[];
  can_reopen: boolean;
  can_undo: boolean;
};

const fechaCorta = (f: string) => f.slice(0, 10).split("-").reverse().join("/");

/** "Viene de la división de L1 (10/12/2026)" o "Viene de la unión de L1 y L2 (10/12/2026)". */
export function textoOrigen(origen: Linaje[]): string | null {
  if (!origen.length) return null;
  const nombres = origen.map((o) => o.name);
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : nombres[0];
  return `Viene de la ${origen[0]!.kind === "division" ? "división" : "unión"} de ${lista} (${fechaCorta(origen[0]!.on_date)})`;
}

/** "Se dividió en A y B" o "Se unió con otros en C"; null si solo se finalizó. */
export function textoContinuacion(siguientes: Linaje[]): string | null {
  if (!siguientes.length) return null;
  const nombres = siguientes.map((o) => o.name);
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : nombres[0];
  return siguientes[0]!.kind === "division" ? `Se dividió en ${lista}` : `Se unió en ${lista}`;
}

export async function finalizarLote(lote: string, fecha: string, motivo: string): Promise<Hecho> {
  const { error } = await supabase.rpc("end_plot", { p_plot_id: lote, p_on: fecha, p_reason: motivo.trim() || null });
  return error ? falla(error) : { ok: true };
}

export async function reabrirLote(lote: string): Promise<Hecho> {
  const { error } = await supabase.rpc("reopen_plot", { p_plot_id: lote });
  return error ? falla(error) : { ok: true };
}

export type ParteNueva = { name: string; boundary: PoligonoGeoJson };
export type Division = {
  parts: { id: string; name: string }[];
  sites_moved: { id: string; name: string; plot: string }[];
  sites_unassigned: { id: string; name: string }[];
};

/** Divide el lote en partes desde la fecha; con copiar, las partes heredan el cultivo y el sistema de riego. */
export async function dividirLote(lote: string, fecha: string, partes: ParteNueva[], copiar: boolean): Promise<Hecho<{ division: Division }>> {
  const { data, error } = await supabase.rpc("split_plot", { p_plot_id: lote, p_on: fecha, p_parts: partes, p_copy: copiar });
  return error ? falla(error) : { ok: true, division: data as Division };
}

/** Une los lotes en uno nuevo. Sin forma, el borde es la unión de los lotes (tienen que tocarse). */
export async function unirLotes(
  lotes: string[],
  fecha: string,
  nombre: string,
  forma: PoligonoGeoJson | null,
  copiarDe: string | null,
): Promise<Hecho<{ id: string }>> {
  const { data, error } = await supabase.rpc("merge_plots", {
    p_plot_ids: lotes,
    p_on: fecha,
    p_name: nombre.trim(),
    p_boundary: forma,
    p_copy_from: copiarDe,
  });
  return error ? falla(error) : { ok: true, id: data as string };
}

/** Deshace la división o la unión en la que participa el lote, si todavía no se cargó nada nuevo. */
export async function deshacerCambio(lote: string): Promise<Hecho<{ restaurados: string[] }>> {
  const { data, error } = await supabase.rpc("undo_plot_change", { p_plot_id: lote });
  return error ? falla(error) : { ok: true, restaurados: (data as { restored: string[] }).restored };
}

// ---------------------------------------------------------------- avisos al dibujar

export type RevisionForma = {
  area_ha: number;
  overlaps: { id: string; name: string; overlap_ha: number; overlap_pct: number }[];
  sites_outside: { id: string; name: string }[];
  sites_inside_without_plot: { id: string; name: string }[];
};

export async function revisarForma(campo: string, forma: PoligonoGeoJson, lote: string | null = null): Promise<{ revision: RevisionForma | null; error: string | null }> {
  const { data, error } = await supabase.rpc("check_plot_shape", { p_establishment_id: campo, p_boundary: forma, p_plot_id: lote });
  return { revision: (data as RevisionForma) ?? null, error: error ? mensajeBase(error.message) : null };
}

const ha = (v: number) => `${v.toLocaleString("es-AR", { maximumFractionDigits: 2 })} ha`;
const lista = (xs: { name: string }[]) => xs.map((x) => x.name).join(", ");

/** Los avisos en palabras. No impiden guardar: el dibujo puede estar bien y el otro lote, mal. */
export function avisosForma(r: RevisionForma): string[] {
  const avisos: string[] = [];
  for (const o of r.overlaps)
    avisos.push(`Se superpone con ${o.name}: ${ha(o.overlap_ha)} (${Math.round(o.overlap_pct)} % de este lote). Si no es a propósito, revisá el borde.`);
  if (r.sites_outside.length)
    avisos.push(`${r.sites_outside.length === 1 ? "El sitio" : "Los sitios"} ${lista(r.sites_outside)} ${r.sites_outside.length === 1 ? "queda" : "quedan"} fuera de la forma nueva. Siguen en el lote: si se movieron, cambialos de lote.`);
  if (r.sites_inside_without_plot.length)
    avisos.push(`${r.sites_inside_without_plot.length === 1 ? "El sitio" : "Los sitios"} ${lista(r.sites_inside_without_plot)} ${r.sites_inside_without_plot.length === 1 ? "cae" : "caen"} adentro y no ${r.sites_inside_without_plot.length === 1 ? "tiene" : "tienen"} lote: después se ${r.sites_inside_without_plot.length === 1 ? "puede asignar" : "pueden asignar"} desde su gestión.`);
  return avisos;
}

/** Crea varios lotes de una vez (por ejemplo, de un KML): todos o ninguno. */
export async function crearLotes(campo: string, lotes: ParteNueva[], desde: string): Promise<Hecho<{ ids: string[] }>> {
  const { data, error } = await supabase.rpc("create_plots_bulk", { p_establishment_id: campo, p_plots: lotes, p_valid_from: desde });
  return error ? falla(error) : { ok: true, ids: data as string[] };
}

// ---------------------------------------------------------------- cultivos con fechas que se pisan

export type ActividadConFechas = { id: string; start_date: string | null; end_date: string | null; crop_name: string | null };

/**
 * La primera actividad del lote cuyas fechas se pisan con [inicio, fin] (fechas inclusivas; sin fin, sigue
 * hoy). La propia (al editar) no cuenta. Es un aviso: dos actividades a la vez puede ser un intercultivo.
 */
export function actividadSuperpuesta(
  otras: ActividadConFechas[],
  inicio: string | null,
  fin: string | null,
  propia: string | null = null,
): ActividadConFechas | null {
  const desde = inicio || "0000-01-01";
  const hasta = fin || "9999-12-31";
  return (
    otras.find(
      (a) => a.id !== propia && (a.start_date || "0000-01-01") <= hasta && desde <= (a.end_date || "9999-12-31"),
    ) ?? null
  );
}

/** Una actividad del lote con todos sus datos (para corregirla) y el nombre del cultivo. */
export type ActividadDelLote = Actividad & { crop_name: string | null };

export async function actividadesLote(lote: string): Promise<{ actividades: ActividadDelLote[]; error: string | null }> {
  const { data, error } = await supabase
    .from("plot_activities")
    .select(
      "id, activity_type, crop_code, crop, variety, row_spacing_m, plant_spacing_m, planted_year, inter_row_cover, phenological_stage, start_date, end_date, crops(name)",
    )
    .eq("plot_id", lote)
    .order("start_date", { ascending: false });
  type Fila = Actividad & { crops: { name: string } | null };
  return {
    actividades: ((data ?? []) as unknown as Fila[]).map(({ crops, ...f }) => ({ ...f, crop_name: crops?.name ?? f.crop })),
    error: error ? mensajeBase(error.message) : null,
  };
}

/** Códigos de los cultivos que el lote del sitio tiene en `dia`. Vacío si el sitio no está en un lote. */
export async function cultivosDelSitio(sitio: string, dia: string): Promise<{ codigos: string[]; error: string | null }> {
  const s = await supabase.from("sites").select("plot_id").eq("id", sitio).maybeSingle();
  if (s.error) return { codigos: [], error: mensajeBase(s.error.message) };
  const lote = (s.data as { plot_id: string | null } | null)?.plot_id;
  if (!lote) return { codigos: [], error: null };
  const r = await actividadesLote(lote);
  return {
    codigos: r.actividades.flatMap((x) =>
      x.crop_code && (x.start_date || "0000-01-01") <= dia && dia <= (x.end_date || "9999-12-31") ? [x.crop_code] : [],
    ),
    error: r.error,
  };
}

// ---------------------------------------------------------------- resumen por campaña

export type LoteDelResumen = {
  id: string;
  name: string;
  ended_on: string | null;
  area_ha: number | null;
  activity_type: string | null;
  crop_code: string | null;
  crop_name: string | null;
  crop_group: string | null;
  variety: string | null;
  planted_year: number | null;
  age_years: number | null;
  irrigation_method: string | null;
  /** Última cubierta del lote en la campaña (D-148); null = a cielo abierto. Falta en bases anteriores. */
  cover_kind?: string | null;
  has_site: boolean;
  water: { irrigations: number; irrigation_mm: number | null; irrigation_m3: number | null; rain_mm: number | null };
  /** Cuaderno de la campaña (sin lo anulado); falta si la base todavía no tiene el cuaderno. */
  notebook?: { applications: number; harvests: number; harvest_kg: number | null; harvests_without_kg: number; harvest_kg_ha: number | null };
};

export type Grupo = { plots: number; area_ha: number | null };

export type ResumenCampo = {
  season: { start: string; end: string; label: string; start_month: number; reference_date: string };
  seasons: { start: string; label: string }[];
  plots: LoteDelResumen[];
  totals: {
    plots: number;
    area_ha: number;
    area_union_ha: number;
    without_activity: number;
    with_site: number;
    without_site: number;
    ended: number;
    applications?: number;
    harvest_kg?: number | null;
    /** Hectáreas de los lotes que estuvieron bajo cubierta en la campaña. */
    covered_area_ha?: number;
  };
  by_crop: (Grupo & { crop_group: string | null; crop_name: string | null })[];
  by_irrigation: (Grupo & { method: string | null })[];
  /** Solo los lotes bajo cubierta, por tipo. */
  by_cover?: (Grupo & { kind: string })[];
  by_age: (Grupo & { range: "0-2" | "3-7" | "8-15" | "16+" | "sin_dato" })[];
};

export const RANGO_EDAD: Record<ResumenCampo["by_age"][number]["range"], string> = {
  "0-2": "0 a 2 años",
  "3-7": "3 a 7 años",
  "8-15": "8 a 15 años",
  "16+": "16 años o más",
  sin_dato: "Sin año de implantación",
};

/** Resumen de la campaña que contiene la fecha (la de hoy si no se da). */
export async function resumenCampo(campo: string, fecha: string | null = null): Promise<{ resumen: ResumenCampo | null; error: string | null }> {
  const { data, error } = await supabase.rpc("establishment_summary", { p_establishment_id: campo, p_season_start: fecha });
  return { resumen: (data as ResumenCampo) ?? null, error: error ? mensajeBase(error.message) : null };
}

/** Planilla del resumen (separada por punto y coma, como la abre Excel en español). */
export function csvResumen(r: ResumenCampo, metodos: Record<string, string>, cubiertas: Record<string, string> = {}): string {
  const num = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));
  const txt = (v: string | null | undefined) => (v == null ? "" : /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const filas = [
    ["Lote", "Superficie (ha)", "Cultivo", "Variedad", "Año de implantación", "Edad (años)", "Riego", "Cubierta", "Con sitio", "Riegos", "Riego (mm)", "Lluvia (mm)", "Aplicaciones", "Cosecha (kg)", "Rendimiento (kg/ha)", "Terminó"],
    ...r.plots.map((l) => [
      txt(l.name),
      num(l.area_ha),
      txt(l.crop_name),
      txt(l.variety),
      num(l.planted_year),
      num(l.age_years),
      txt(l.irrigation_method ? (metodos[l.irrigation_method] ?? l.irrigation_method) : null),
      txt(l.cover_kind ? (cubiertas[l.cover_kind] ?? l.cover_kind) : null),
      l.has_site ? "sí" : "no",
      num(l.water.irrigations),
      num(l.water.irrigation_mm),
      num(l.water.rain_mm),
      num(l.notebook?.applications),
      num(l.notebook?.harvest_kg),
      num(l.notebook?.harvest_kg_ha),
      l.ended_on ?? "",
    ]),
  ];
  return `﻿Campaña ${r.season.label}\n${filas.map((f) => f.join(";")).join("\n")}\n`;
}

/** Frase de totales del resumen. La suma lote por lote puede pasar la superficie cubierta: porque hay
 *  lotes superpuestos o porque entran los que terminaron en la campaña y los que siguieron en su lugar. */
export function textoTotales(t: ResumenCampo["totals"], corto = false): string {
  let s = `${t.plots === 1 ? "1 lote" : `${t.plots} lotes`}, ${textoHa(t.area_union_ha)}`;
  if (t.area_ha - t.area_union_ha > 0.05)
    s += t.ended
      ? ` (lote por lote suman ${textoHa(t.area_ha)}: entran los que terminaron y los que siguieron en su lugar)`
      : ` (los lotes se superponen: sumados dan ${textoHa(t.area_ha)})`;
  if (t.covered_area_ha) s += `, ${textoHa(t.covered_area_ha)} bajo cubierta`;
  s += `. ${t.with_site} con sitio${corto ? "" : " de medición"}, ${t.without_site} sin sitio`;
  if (t.without_activity) s += `; ${t.without_activity} sin cultivo${corto ? "" : " cargado"}`;
  if (t.ended) s += `; ${t.ended === 1 ? "1 terminó" : `${t.ended} terminaron`}${corto ? "" : " en la campaña"}`;
  return s + ".";
}
