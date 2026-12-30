// Estado fenológico en la ficha del cultivo: se elige de la lista de su grupo y con la fecha en que se vio. Se guarda como
// observación del cuaderno (D-165), que es de donde salen la etapa y el historial; la base copia el nombre a la ficha.
import { mensajeBase } from "./errores";
import type { EventoCuaderno } from "./cuaderno";
import type { EstadoFenologico } from "./estadoCampo";
import { supabase } from "./supabase";

export async function listaFenologia(): Promise<{ estados: EstadoFenologico[]; error: string | null }> {
  const { data, error } = await supabase.from("phenology_stages").select("group_name, code, label, bbch, sort").eq("active", true).order("sort");
  return { estados: (data ?? []) as EstadoFenologico[], error: error ? mensajeBase(error.message) : null };
}

/** Estados del grupo del cultivo; un grupo sin lista propia usa la general, igual que la base (_phenology_group_at). */
export function estadosDelGrupo(lista: readonly EstadoFenologico[], grupo: string | null | undefined): EstadoFenologico[] {
  const propios = lista.filter((e) => e.group_name === grupo);
  return (propios.length ? propios : lista.filter((e) => e.group_name === "General")).toSorted((a, b) => a.sort - b.sort);
}

export type UltimoEstado = { codigo: string; fecha: string };

/** El último estado de la lista anotado en el cuaderno desde que está el cultivo. */
export function ultimoEstado(
  eventos: readonly Pick<EventoCuaderno, "kind" | "occurred_on" | "created_at" | "voided_at" | "data">[],
  desde: string | null,
): UltimoEstado | null {
  const e = eventos
    .filter((x) => x.kind === "observacion" && !x.voided_at && typeof x.data.phenology_code === "string" && (!desde || x.occurred_on >= desde))
    .toSorted((a, b) => a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at))
    .at(-1);
  return e ? { codigo: String(e.data.phenology_code), fecha: e.occurred_on } : null;
}

const dmy = (f: string) => f.split("-").reverse().join("/");

/** Qué está mal en el estado elegido; null si se puede guardar. Uno anterior al inicio del cultivo la base no lo toma en cuenta. */
export function errorEstado(visto: string, inicio: string, fin: string | null, hoy: string): string | null {
  if (!visto) return "Poné qué día viste el estado fenológico.";
  if (visto > hoy) return "El estado fenológico no puede tener una fecha futura.";
  if (visto < inicio) return `Viste el estado antes del inicio del cultivo (${dmy(inicio)}): corregí una de las dos fechas.`;
  if (fin && visto > fin) return `Viste el estado después del fin del cultivo (${dmy(fin)}): corregí una de las dos fechas.`;
  return null;
}

/** En un perenne, el inicio posterior al año de implantación suele ser el día en que se cargaron los datos. */
export function avisoInicio(perenne: boolean, anio: number | null, inicio: string): string | null {
  if (!perenne || !anio || !inicio || Number(inicio.slice(0, 4)) <= anio) return null;
  return `El inicio (${dmy(inicio)}) es posterior a la implantación (${anio}). Si el cultivo ya estaba, poné una fecha de ${anio}, aunque sea aproximada.`;
}
