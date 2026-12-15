// Guías de uso: qué se recuerda de cada persona y dónde va la tarjeta de cada paso. Misma lógica en app y
// web (D-83): cambiar en los dos. Los textos de cada pantalla, en datos/guias.ts (distintos en cada una).
//
// Cada guía se abre sola una vez, la primera vez que se ve su pantalla. Quien la omite no vuelve a ver
// ninguna sola: le queda el botón "?" para abrirlas cuando quiera.

export type Paso = {
  /** Elemento de la pantalla que se señala. Sin ancla, la tarjeta va centrada. */
  ancla?: string;
  titulo: string;
  texto: string;
};

export type EstadoGuias = {
  /** Guías ya vistas hasta el final o cerradas. */
  vistas: string[];
  /** false: se omitió una; ya no se abren solas. */
  solas: boolean;
};

export const ESTADO_INICIAL: EstadoGuias = { vistas: [], solas: true };

/** Lo guardado es del equipo (navegador o teléfono) y de la persona: en uno compartido, cada cual ve las suyas. */
export const claveGuias = (usuario: string) => `guias:1:${usuario}`;

export function leerEstado(guardado: string | null): EstadoGuias {
  if (!guardado) return ESTADO_INICIAL;
  try {
    const x = JSON.parse(guardado) as Partial<EstadoGuias> | null;
    return {
      vistas: Array.isArray(x?.vistas) ? x.vistas.filter((v) => typeof v === "string") : [],
      solas: x?.solas !== false,
    };
  } catch {
    return ESTADO_INICIAL;
  }
}

export const seAbreSola = (e: EstadoGuias, guia: string) => e.solas && !e.vistas.includes(guia);

/** Al cerrar una guía: queda vista y, si se omitió, no se abre sola ninguna más. */
export function alCerrarla(e: EstadoGuias, guia: string, omitida: boolean): EstadoGuias {
  return {
    vistas: e.vistas.includes(guia) ? e.vistas : [...e.vistas, guia],
    solas: e.solas && !omitida,
  };
}

/** Pasos que se pueden mostrar: los que no señalan nada y los que señalan algo que está en la pantalla. */
export const pasosVisibles = (pasos: readonly Paso[], esta: (ancla: string) => boolean) =>
  pasos.filter((p) => !p.ancla || esta(p.ancla));

// ------------------------------------------------------------------ posición

export type Caja = { x: number; y: number; ancho: number; alto: number };
export type Tamano = { ancho: number; alto: number };

/** Recuadro claro alrededor de lo señalado, con aire y sin salirse de la pantalla. null si no se ve. */
export function recuadro(c: Caja, pantalla: Tamano, aire = 6): Caja | null {
  const x = Math.max(4, c.x - aire);
  const y = Math.max(4, c.y - aire);
  const ancho = Math.min(pantalla.ancho - 4, c.x + c.ancho + aire) - x;
  const alto = Math.min(pantalla.alto - 4, c.y + c.alto + aire) - y;
  return ancho > 0 && alto > 0 && c.ancho > 0 && c.alto > 0 ? { x, y, ancho, alto } : null;
}

/**
 * Esquina de la tarjeta: debajo de lo señalado; si no entra, arriba, a la derecha o a la izquierda; si lo
 * señalado ocupa casi todo (un mapa), abajo y encima. Sin recuadro, al centro.
 */
export function ubicarTarjeta(
  r: Caja | null,
  tarjeta: Tamano,
  pantalla: Tamano,
  margen: { borde: number; arriba: number; abajo: number; separacion: number } = { borde: 12, arriba: 12, abajo: 12, separacion: 12 },
): { x: number; y: number } {
  const limitar = (v: number, min: number, max: number) => Math.max(min, Math.min(v, Math.max(min, max)));
  const enX = (x: number) => limitar(x, margen.borde, pantalla.ancho - tarjeta.ancho - margen.borde);
  const enY = (y: number) => limitar(y, margen.arriba, pantalla.alto - tarjeta.alto - margen.abajo);
  const centroX = enX((pantalla.ancho - tarjeta.ancho) / 2);
  if (!r) return { x: centroX, y: enY((pantalla.alto - tarjeta.alto) / 2) };
  const x = enX(r.x + r.ancho / 2 - tarjeta.ancho / 2);
  const debajo = r.y + r.alto + margen.separacion;
  if (debajo + tarjeta.alto <= pantalla.alto - margen.abajo) return { x, y: debajo };
  const arriba = r.y - margen.separacion - tarjeta.alto;
  if (arriba >= margen.arriba) return { x, y: arriba };
  const y = enY(r.y + r.alto / 2 - tarjeta.alto / 2);
  const derecha = r.x + r.ancho + margen.separacion;
  if (derecha + tarjeta.ancho <= pantalla.ancho - margen.borde) return { x: derecha, y };
  const izquierda = r.x - margen.separacion - tarjeta.ancho;
  if (izquierda >= margen.borde) return { x: izquierda, y };
  return { x, y: enY(pantalla.alto) };
}
