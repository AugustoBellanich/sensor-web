// Nombres de lotes: la base no acepta dos lotes vigentes con el mismo nombre en un campo (plot_name_taken,
// migración 20261226120000_nombre_lote_unico). Acá se avisa antes de mandar. Igual en sensor-app (D-83).

/** Clave para comparar nombres de lotes, igual que `_plot_name_key` en la base. */
export const claveNombreLote = (nombre: string): string =>
  nombre.trim().replace(/\s+/g, " ").toLowerCase();

/** Lote vigente que ya usa ese nombre, sin contar el propio. La base lo controla igual (plot_name_taken). */
export function loteConNombre<T extends { id: string; name: string }>(
  lotes: T[],
  nombre: string,
  propio?: string,
): T | null {
  const clave = claveNombreLote(nombre);
  return lotes.find((l) => l.id !== propio && claveNombreLote(l.name) === clave) ?? null;
}
