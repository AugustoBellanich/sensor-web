// Granos de una capa de suelo, para los dibujos del perfil (docs/estilo.md de sensor-central, "Colores de materia").
import type { ReactNode } from "react";

import type { Capa } from "@/datos/suelo";
import { azar } from "@/datos/textura";

/** Granos de la capa: cantidad según la composición; sin composición, una trama neutra. */
export function Granos({
  capa,
  i,
  a,
  b,
  f,
  x0,
  ancho,
}: {
  capa: Capa;
  i: number;
  a: number;
  b: number;
  f: { arena: number; limo: number; arcilla: number } | null;
  /** Borde izquierdo y ancho de la capa en el dibujo. */
  x0: number;
  ancho: number;
}) {
  const r = azar(1000 + i * 7919 + Math.round(capa.top_cm * 31));
  const area = (ancho * (b - a)) / 1000; // en miles de px²
  const comp = f ?? { arena: 34, limo: 33, arcilla: 33 };
  const tenue = f ? 1 : 0.6;
  const n = (pct: number, densidad: number) =>
    Math.round((pct / 100) * area * densidad);
  const x = () => x0 + 2 + r() * (ancho - 4);
  const yy = () => a + 2 + r() * (b - a - 4);
  const out: ReactNode[] = [];
  for (let k = 0; k < n(comp.arena, 9); k++)
    out.push(
      <circle
        key={`a${k}`}
        cx={x()}
        cy={yy()}
        r={0.8 + r() * 0.8}
        fill="var(--t-ffffff)"
        opacity={(0.18 + r() * 0.16) * tenue}
      />,
    );
  for (let k = 0; k < n(comp.limo, 6); k++) {
    const cx = x();
    const cy = yy();
    out.push(
      <line
        key={`l${k}`}
        x1={cx}
        x2={cx + 3 + r() * 2}
        y1={cy}
        y2={cy}
        stroke="#3b2a1a"
        strokeWidth={0.8}
        strokeLinecap="round"
        opacity={0.16 * tenue}
      />,
    );
  }
  for (let k = 0; k < n(comp.arcilla, 3); k++) {
    const cx = x();
    const cy = yy();
    out.push(
      <line
        key={`c${k}`}
        x1={cx}
        x2={cx + 9 + r() * 6}
        y1={cy}
        y2={cy}
        stroke="#3b2a1a"
        strokeWidth={0.8}
        strokeLinecap="round"
        opacity={0.2 * tenue}
      />,
    );
  }
  const piedras = Math.round(((capa.gravel_pct ?? 0) / 100) * area * 5);
  // Las piedras no tapan el rótulo de la capa (los primeros 38 px, si la capa es alta).
  const arribaPiedras = b - a > 70 ? a + 38 : a + 4;
  for (let k = 0; k < piedras; k++)
    out.push(
      <ellipse
        key={`g${k}`}
        cx={x()}
        cy={arribaPiedras + r() * (b - arribaPiedras - 4)}
        rx={2.8 + r() * 3.2}
        ry={2 + r() * 2.2}
        fill="#e2ded3"
        stroke="#00000022"
        strokeWidth={0.6}
      />,
    );
  return <>{out}</>;
}
