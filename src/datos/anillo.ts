// Anillo de cultivos del campo (pedido de Augusto, 29/12/2026): adentro el grupo, afuera sus cultivos, cada sector
// según las hectáreas. Solo cuentas y trazos, sin React, para probarlas. Los ángulos van en radianes desde arriba,
// en el sentido de las agujas del reloj.
import type { Grupo, LoteDelResumen, ResumenCampo } from "@/datos/lotes";

export const SIN_CULTIVO = "Sin cultivo";

export type CultivoDelAnillo = Grupo & { nombre: string; parte: number; desde: number; hasta: number };
export type GrupoDelAnillo = CultivoDelAnillo & {
  cultivos: CultivoDelAnillo[];
  /** El grupo es un solo cultivo con su mismo nombre (Olivo, sin cultivo): ocupa los dos anillos y se nombra una vez. */
  entero: boolean;
};

type Cultivo = { crop_group: string | null; crop_name: string | null };
const grupoDe = (c: Cultivo) => (c.crop_name == null ? SIN_CULTIVO : (c.crop_group ?? "Otros"));

/** El cultivo elegido en el anillo, para ver en el mapa solo sus lotes (pedido de Augusto, 30/12/2026). */
export type CultivoElegido = {
  /** "grupo" o "grupo|cultivo". */
  clave: string;
  nombre: string;
  lotes: ReadonlySet<string>;
  /** "2025/26" si no es la campaña de hoy: el mapa muestra lo que tenían en esa. */
  campana: string | null;
};

/** Los lotes de un grupo ("Frutos secos") o de un cultivo ("Frutos secos|Pecán"); null si la clave no tiene ninguno. */
export function elegirCultivo(clave: string, plots: Pick<LoteDelResumen, "id" | "crop_group" | "crop_name">[], campana: string | null): CultivoElegido | null {
  const [grupo, cultivo] = clave.split("|");
  const suyos = plots.filter((l) => grupoDe(l) === grupo && (cultivo == null || (l.crop_name ?? SIN_CULTIVO) === cultivo));
  return suyos.length ? { clave, nombre: cultivo ?? grupo, lotes: new Set(suyos.map((l) => l.id)), campana } : null;
}

const ha = (g: Grupo) => g.area_ha ?? 0;

/** Agrupa los cultivos y reparte el anillo: de mayor a menor superficie, con "Otros" y "Sin cultivo" al final. */
export function armarAnillo(cultivos: ResumenCampo["by_crop"]): { grupos: GrupoDelAnillo[]; total: number } {
  const porGrupo = new Map<string, { nombre: string; plots: number; area_ha: number }[]>();
  for (const c of cultivos) {
    const grupo = grupoDe(c);
    const lista = porGrupo.get(grupo) ?? [];
    lista.push({ nombre: c.crop_name ?? SIN_CULTIVO, plots: c.plots, area_ha: ha(c) });
    porGrupo.set(grupo, lista);
  }
  const total = cultivos.reduce((s, c) => s + ha(c), 0);
  const alFinal = (n: string) => (n === SIN_CULTIVO ? 2 : n === "Otros" ? 1 : 0);
  const suma = (l: { area_ha: number }[]) => l.reduce((s, c) => s + c.area_ha, 0);
  const orden = [...porGrupo].sort(([a, x], [b, y]) => alFinal(a) - alFinal(b) || suma(y) - suma(x) || a.localeCompare(b, "es"));

  let andado = 0;
  const sector = (area: number) => {
    const desde = total > 0 ? (andado / total) * 2 * Math.PI : 0;
    andado += area;
    return { parte: total > 0 ? area / total : 0, desde, hasta: total > 0 ? (andado / total) * 2 * Math.PI : 0 };
  };
  const grupos = orden.map(([nombre, lista]) => {
    const suyos = [...lista]
      .sort((a, b) => b.area_ha - a.area_ha || a.nombre.localeCompare(b.nombre, "es"))
      .map((c) => ({ ...c, ...sector(c.area_ha) }));
    const area = suma(lista);
    return {
      nombre,
      plots: lista.reduce((s, c) => s + c.plots, 0),
      area_ha: area,
      parte: total > 0 ? area / total : 0,
      desde: suyos[0].desde,
      hasta: suyos[suyos.length - 1].hasta,
      cultivos: suyos,
      entero: suyos.length === 1 && (suyos[0].nombre === nombre || nombre === "Otros" && suyos[0].nombre === "Otro"),
    };
  });
  return { grupos, total };
}

/** "50 %"; lo que no llega a 1, "< 1 %". */
export function textoParte(parte: number): string {
  if (parte > 0 && parte < 0.01) return "< 1 %";
  return `${Math.round(parte * 100)} %`;
}

const punto = (r: number, a: number): [number, number] => [r * Math.sin(a), -r * Math.cos(a)];
const n = (v: number) => String(Math.round(v * 100) / 100);
const xy = (r: number, a: number) => punto(r, a).map(n).join(" ");

/** Trazo de un sector de anillo con centro en 0, 0. Una vuelta entera va en dos mitades: un arco de 360° no se dibuja. */
export function trazoSector(r0: number, r1: number, desde: number, hasta: number): string {
  if (hasta - desde >= 2 * Math.PI - 1e-6) {
    const medio = desde + Math.PI;
    const vuelta = (r: number, s: 0 | 1) => `M${xy(r, desde)}A${r} ${r} 0 0 ${s} ${xy(r, medio)}A${r} ${r} 0 0 ${s} ${xy(r, desde)}Z`;
    return vuelta(r1, 1) + vuelta(r0, 0);
  }
  const grande = hasta - desde > Math.PI ? 1 : 0;
  return `M${xy(r1, desde)}A${r1} ${r1} 0 ${grande} 1 ${xy(r1, hasta)}L${xy(r0, hasta)}A${r0} ${r0} 0 ${grande} 0 ${xy(r0, desde)}Z`;
}

/** Aire entre un rótulo y el borde de su sector. */
const AIRE = 3;

/**
 * Dónde va un rótulo de ancho × alto dentro de un sector: derecho si entra, si no a lo largo del radio, si no en
 * ningún lado (el nombre está siempre en la lista). giro en grados, nunca cabeza abajo.
 */
export function lugarRotulo(r0: number, r1: number, desde: number, hasta: number, ancho: number, alto: number): { x: number; y: number; giro: number } | null {
  const medio = (desde + hasta) / 2;
  const r = (r0 + r1) / 2;
  const [x, y] = punto(r, medio);
  const abre = hasta - desde;
  const adentro = (px: number, py: number) => {
    const d = Math.hypot(px, py);
    let a = Math.atan2(px, -py) - medio;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    // El margen angular es más grande cerca del centro: se mide en píxeles sobre el arco.
    return d >= r0 + AIRE && d <= r1 - AIRE && (abre >= 2 * Math.PI - 1e-6 || Math.abs(a) <= abre / 2 - AIRE / d);
  };
  const pasos = [-1, -0.5, 0, 0.5, 1];
  if (pasos.every((i) => pasos.every((j) => adentro(x + (i * ancho) / 2, y + (j * alto) / 2)))) return { x, y, giro: 0 };
  // A lo largo del radio: el largo entra en el grosor y el alto en el arco, medido en el borde de adentro del texto.
  const cerca = r - ancho / 2;
  if (ancho + 2 * AIRE <= r1 - r0 && 2 * cerca * Math.tan(Math.min(abre, Math.PI / 2) / 2) >= alto) {
    const grados = (medio * 180) / Math.PI;
    return { x, y, giro: grados < 180 ? grados - 90 : grados + 90 };
  }
  return null;
}

/** El color mezclado con el fondo de la tarjeta (blanco; en modo oscuro, azul noche): 0 queda igual, 1 es el fondo. */
export function aclarar(color: string, cuanto: number, fondo = "#ffffff"): string {
  const [v, f] = [color, fondo].map((x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)));
  return `#${v.map((c, i) => Math.round(c + (f[i] - c) * cuanto).toString(16).padStart(2, "0")).join("")}`;
}

const luz = (color: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Contraste entre dos colores (WCAG). */
export const contraste = (a: string, b: string) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);

/** Texto blanco u oscuro, el que mejor se lee sobre el color. */
export const tintaSobre = (color: string) => (contraste(color, "#ffffff") >= 4.5 ? "#ffffff" : "#0f172a");
