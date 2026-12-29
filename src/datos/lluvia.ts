// Lluvia del campo (D-193): se carga una vez y vale para todos los lotes a cielo abierto. En un lote se
// puede poner otro valor para un día, que reemplaza todo lo de ese día (0 mm = ahí no llovió). La base
// resuelve cuál vale (plot_water); acá se piden las listas, se escribe y se arma el resumen por período.
import { mensajeBase } from "./errores";
import type { EventoParaBase, TipoEvento } from "./riego";
import { supabase } from "./supabase";

type Hecho = { ok: true } | { ok: false; mensaje: string; sinRed?: boolean };

export type LluviaCampo = {
  id: string;
  day: string;
  started_at: string;
  duration_min: number | null;
  /** Vacío: llovió, sin medir. */
  depth_mm: number | null;
  notes: string | null;
  created_by_name: string | null;
  /** Lotes con otro valor ese día. */
  corrections: { plot_id: string; name: string; depth_mm: number }[];
};

/** Corrección vigente de un lote, también las de 0 mm. */
export type CambioLluvia = {
  id: string;
  day: string;
  started_at: string;
  depth_mm: number;
  field_mm: number | null;
  reason: string | null;
  created_by_name: string | null;
};

const DIA = 86400e3;
const dmy = (f: string) => f.split("-").reverse().join("/");
/** Día argentino (AAAA-MM-DD) de un momento. */
export const diaArg = (iso: string) => new Date(Date.parse(iso) - 3 * 3600e3).toISOString().slice(0, 10);
const sumar = (dia: string, n: number) => new Date(Date.parse(dia) + n * DIA).toISOString().slice(0, 10);

// ---------------------------------------------------------------- barras y totales

export type PasoBarras = "dia" | "semana" | "mes";
export type BarraAgua = { desde: string; hasta: string; etiqueta: string; titulo: string; riego: number; lluvia: number };

const MES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Hasta un mes, por día; hasta unos tres, por semana; más, por mes. */
export const pasoDe = (desde: string, hasta: string): PasoBarras => {
  const n = (Date.parse(hasta) - Date.parse(desde)) / DIA + 1;
  return n <= 31 ? "dia" : n <= 100 ? "semana" : "mes";
};

/** Milímetros por día, semana o mes entre dos días (inclusive); los tramos sin agua quedan en 0. */
export function barrasAgua(
  eventos: readonly { kind: TipoEvento; started_at: string; gross_mm: number | null }[],
  desde: string,
  hasta: string,
  paso: PasoBarras = pasoDe(desde, hasta),
): BarraAgua[] {
  const barras: BarraAgua[] = [];
  for (let d = desde; d <= hasta; ) {
    const [a, m] = d.split("-").map(Number) as [number, number];
    const sigue = paso === "dia" ? sumar(d, 1) : paso === "semana" ? sumar(d, 7) : new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10);
    const fin = sumar(sigue, -1) < hasta ? sumar(sigue, -1) : hasta;
    barras.push({
      desde: d,
      hasta: fin,
      etiqueta: paso === "mes" ? MES_CORTO[m - 1]! : dmy(d).slice(0, 5),
      titulo: paso === "mes" ? `${MES_CORTO[m - 1]} ${a}` : paso === "dia" ? dmy(d) : `${dmy(d).slice(0, 5)} al ${dmy(fin).slice(0, 5)}`,
      riego: 0,
      lluvia: 0,
    });
    d = sigue;
  }
  for (const e of eventos) {
    const dia = diaArg(e.started_at);
    const b = barras.find((x) => dia >= x.desde && dia <= x.hasta);
    if (b) b[e.kind] += e.gross_mm ?? 0;
  }
  return barras;
}

/** "15 lluvias, 1 sin medir". */
export function cuantas(n: number, sinCantidad: number, tipo: TipoEvento): string {
  const s = n === 1 ? `1 ${tipo}` : `${n} ${tipo}s`;
  return sinCantidad ? `${s}, ${sinCantidad} sin medir` : s;
}

/**
 * La lluvia que se repite en la mayoría de los lotes: la del campo. Con ella, una tabla no necesita decir lo
 * mismo en cada fila. null si no hay una que valga para más de la mitad de los lotes con lluvia.
 */
export function lluviaComun(lotes: readonly { water: { rain_mm: number | null } }[]): number | null {
  const n = new Map<number, number>();
  for (const l of lotes) if (l.water.rain_mm) n.set(l.water.rain_mm, (n.get(l.water.rain_mm) ?? 0) + 1);
  const total = [...n.values()].reduce((a, b) => a + b, 0);
  const [mm, veces] = [...n].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return veces > 1 && veces * 2 > total ? mm : null;
}

// ---------------------------------------------------------------- base

const sinRed = (t: string) => /network|fetch|timeout|abort/i.test(t);
async function escribir(funcion: string, datos: Record<string, unknown>): Promise<Hecho> {
  try {
    const { error } = await supabase.rpc(funcion, datos);
    return error ? { ok: false, mensaje: mensajeBase(error.message), sinRed: sinRed(error.message) } : { ok: true };
  } catch (x) {
    const t = x instanceof Error ? x.message : String(x);
    return { ok: false, mensaje: mensajeBase(t), sinRed: true };
  }
}

/** Lluvias del campo entre dos días (inclusive), de la más nueva a la más vieja. */
export async function lluviasCampo(campo: string, desde: string, hasta: string): Promise<{ lluvias: LluviaCampo[]; error: string | null }> {
  const { data, error } = await supabase.rpc("establishment_rains", { p_establishment_id: campo, p_from: desde, p_to: hasta });
  return { lluvias: (data ?? []) as LluviaCampo[], error: error ? mensajeBase(error.message) : null };
}

export async function cambiosLluvia(lote: string, desde: string, hasta: string): Promise<{ cambios: CambioLluvia[]; error: string | null }> {
  const { data, error } = await supabase.rpc("plot_rain_changes", { p_plot_id: lote, p_from: desde, p_to: hasta });
  return { cambios: (data ?? []) as CambioLluvia[], error: error ? mensajeBase(error.message) : null };
}

export const cargarLluviaCampo = (campo: string, e: EventoParaBase) =>
  escribir("add_field_rain", {
    p_establishment_id: campo,
    p_rain: { client_id: e.client_id, started_at: e.started_at, depth_mm: e.depth_mm, duration_min: e.duration_min, notes: e.notes },
  });

export const corregirLluviaCampo = (id: string, cambios: { started_at: string; depth_mm: number | null; notes: string | null }) =>
  escribir("edit_field_rain", { p_id: id, p_rain: cambios });

export const anularLluviaCampo = (id: string, motivo: string) => escribir("void_field_rain", { p_id: id, p_reason: motivo });

/** Otro valor en un lote para un día. Repetirlo con lo mismo deja lo mismo. */
export const ponerLluviaLote = (lote: string, dia: string, mm: number, motivo: string | null) =>
  escribir("set_plot_rain", { p_plot_id: lote, p_day: dia, p_depth_mm: mm, p_reason: motivo?.trim() || null });

export const volverAlCampo = (lote: string, dia: string) => escribir("clear_plot_rain", { p_plot_id: lote, p_day: dia });
