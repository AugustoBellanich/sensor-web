// Esquinas apenas redondeadas al dibujar un polígono en el mapa. Trabaja en píxeles de pantalla y solo sobre el
// trazo: los vértices guardados, la superficie y lo que se exporta no cambian. Al acercarse, la diferencia con la
// forma real es cada vez menor, porque el radio en píxeles queda fijo.
export type PuntoPx = { x: number; y: number };

const n = (v: number) => Math.round(v * 10) / 10;

/** Trazo SVG de un anillo cerrado. El corte en cada esquina no pasa del radio ni de un tercio del lado más corto. */
export function trazoRedondeado(anillo: PuntoPx[], radio: number): string {
  // Un vértice repetido (el cierre del anillo) dejaría un lado de largo cero.
  const p = anillo.filter((a, i) => {
    const b = anillo[(i + 1) % anillo.length];
    return a.x !== b.x || a.y !== b.y;
  });
  if (p.length < 3) return "";
  const hacia = (a: PuntoPx, b: PuntoPx, d: number, largo: number) => `${n(a.x + ((b.x - a.x) * d) / largo)} ${n(a.y + ((b.y - a.y) * d) / largo)}`;
  let d = "";
  p.forEach((v, i) => {
    const antes = p[(i - 1 + p.length) % p.length];
    const despues = p[(i + 1) % p.length];
    const la = Math.hypot(antes.x - v.x, antes.y - v.y);
    const ld = Math.hypot(despues.x - v.x, despues.y - v.y);
    const corte = Math.min(radio, la / 3, ld / 3);
    d += `${i ? "L" : "M"}${hacia(v, antes, corte, la)}Q${n(v.x)} ${n(v.y)} ${hacia(v, despues, corte, ld)}`;
  });
  return `${d}z`;
}
