// Qué se ve de cada lote en el mapa según cuánto ocupa en la pantalla (D-178): de lejos, solo el área pintada; más
// cerca, el símbolo del cultivo; y cuando hay lugar, el nombre. Se decide por tamaño en píxeles y no por zoom, así
// funciona igual con lotes chicos y grandes. Nada se encima: si no entra, cede el menos importante.

export type LoteEnPantalla = {
  id: string;
  nombre: string;
  /** Centro y tamaño del lote en píxeles. */
  x: number;
  y: number;
  ancho: number;
  alto: number;
  simbolo: boolean;
  /** Más alto, antes (por ejemplo, un lote con un aviso grave). */
  prioridad?: number;
};
export type Rotulo = { simbolo: boolean; nombre: boolean };
export type Caja = { x1: number; y1: number; x2: number; y2: number };

/** Diámetro del símbolo. */
export const SIMBOLO_PX = 26;
/** Lado mayor del lote desde el que se muestra el símbolo y desde el que se muestra el nombre. */
export const DESDE_SIMBOLO_PX = 28;
export const DESDE_NOMBRE_PX = 44;
const ALTO_NOMBRE = 18;
const AIRE = 3;

export const anchoNombre = (nombre: string) => nombre.length * 6.8 + 12;

const centrada = (x: number, y: number, ancho: number, alto: number): Caja => ({
  x1: x - ancho / 2 - AIRE,
  y1: y - alto / 2 - AIRE,
  x2: x + ancho / 2 + AIRE,
  y2: y + alto / 2 + AIRE,
});
const chocan = (a: Caja, b: Caja) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/** Decide el rótulo de cada lote. `ocupadas`: lo que ya está en el mapa y no se puede tapar (los sensores). */
export function decidirRotulos(lotes: LoteEnPantalla[], ocupadas: Caja[] = []): Map<string, Rotulo> {
  const cajas = [...ocupadas];
  const libre = (c: Caja) => !cajas.some((o) => chocan(c, o));
  const orden = [...lotes].sort(
    (a, b) => (b.prioridad ?? 0) - (a.prioridad ?? 0) || b.ancho * b.alto - a.ancho * a.alto || a.id.localeCompare(b.id),
  );
  const res = new Map<string, Rotulo>(lotes.map((l) => [l.id, { simbolo: false, nombre: false }]));
  // Primero todos los símbolos: un nombre no le saca el lugar al símbolo de otro lote.
  for (const l of orden) {
    if (!l.simbolo || Math.max(l.ancho, l.alto) < DESDE_SIMBOLO_PX) continue;
    const c = centrada(l.x, l.y, SIMBOLO_PX, SIMBOLO_PX);
    if (!libre(c)) continue;
    cajas.push(c);
    res.get(l.id)!.simbolo = true;
  }
  for (const l of orden) {
    if (Math.max(l.ancho, l.alto) < DESDE_NOMBRE_PX) continue;
    const r = res.get(l.id)!;
    if (l.simbolo && !r.simbolo) continue;
    const y = r.simbolo ? l.y + SIMBOLO_PX / 2 + AIRE * 2 + ALTO_NOMBRE / 2 + 1 : l.y;
    const c = centrada(l.x, y, anchoNombre(l.nombre), ALTO_NOMBRE);
    if (!libre(c)) continue;
    cajas.push(c);
    r.nombre = true;
  }
  return res;
}
