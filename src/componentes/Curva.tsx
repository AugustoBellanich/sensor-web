// Curva chica de las últimas 24 h para Inicio: sin ejes ni puntos, solo la forma. Un hueco de datos corta la
// línea. El alto mínimo (`rango`) evita que una variación de décimas parezca un cambio grande.
import { tramos, type PuntoCurva } from "@/datos/inicio";
import { num } from "@/datos/agro";

const ANCHO = 100;
const ALTO = 24;

export function Curva({ puntos, color, rango, unidad, alto = 24 }: { puntos: PuntoCurva[]; color: string; rango: number; unidad: string; alto?: number }) {
  const partes = tramos(puntos);
  const todos = partes.flat();
  if (todos.length < 2) return <span aria-hidden style={{ height: alto }} className="block" />;
  const vs = todos.map((p) => p.v);
  const min = Math.min(...vs);
  const max = Math.max(...vs);
  const alcance = Math.max(max - min, rango);
  const base = (min + max) / 2 - alcance / 2;
  // El ancho son siempre 24 h: si falta el comienzo o el final, queda vacío.
  const fin = Math.max(...puntos.map((p) => p.t));
  const x = (t: number) => Math.max(0, ANCHO - ((fin - t) / 86400e3) * ANCHO);
  const y = (v: number) => ALTO - 2 - ((v - base) / alcance) * (ALTO - 4);
  return (
    <svg
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Últimas 24 h: entre ${num(min)} y ${num(max)} ${unidad}`}
      className="block w-full overflow-visible"
      style={{ height: alto }}
    >
      {partes.map((t) => (
        <path
          key={t[0].t}
          d={t.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join("")}
          fill="none"
          stroke={color}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
