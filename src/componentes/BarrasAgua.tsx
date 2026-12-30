// Riego y lluvia por día, semana o mes, en barras chicas: el resumen a la vista de una lista plegada (D-193).
import { mm } from "@/datos/campos";
import type { BarraAgua } from "@/datos/lluvia";
import { tono } from "@/tema/tono";

const COLOR = { riego: tono("#0ea5e9"), lluvia: tono("#4f46e5") } as const;
const NOMBRE = { riego: "Riego", lluvia: "Lluvia" } as const;
const W = 360;
const ALTO = 58;
const Y0 = 16;

export function BarrasAgua({ barras, etiqueta }: { barras: BarraAgua[]; etiqueta: string }) {
  const tipos = (["riego", "lluvia"] as const).filter((k) => barras.some((b) => b[k] > 0));
  if (!tipos.length) return null;
  const tope = Math.max(...barras.flatMap((b) => tipos.map((k) => b[k])));
  const paso = W / barras.length;
  const ancho = Math.min(18, Math.max(2, (paso * 0.7 - (tipos.length - 1) * 2) / tipos.length));
  const base = Y0 + ALTO;
  // Hasta 7 barras, cada una con su valor; con más, solo la mayor. Los rótulos de abajo, salteados.
  const conValor = (b: BarraAgua, k: "riego" | "lluvia") => b[k] > 0 && (barras.length <= 7 ? true : b[k] === tope);
  const cada = Math.ceil(barras.length / 9);
  return (
    <figure className="m-0 max-w-[460px]">
      {tipos.length > 1 ? (
        <figcaption className="mb-1 flex gap-3 text-xs text-texto-2">
          {tipos.map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2 w-2 rounded-[2px]" style={{ background: COLOR[k] }} />
              {NOMBRE[k]}
            </span>
          ))}
        </figcaption>
      ) : null}
      <svg viewBox={`0 0 ${W} ${base + 16}`} width="100%" role="img" aria-label={etiqueta} className="block">
        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--t-e2e8f0)" />
        {barras.map((b, i) => {
          const cx = i * paso + paso / 2;
          const total = tipos.length * ancho + (tipos.length - 1) * 2;
          return (
            <g key={b.desde}>
              <title>{`${b.titulo}: ${tipos.map((k) => `${NOMBRE[k].toLowerCase()} ${mm(b[k])}`).join(", ")}`}</title>
              <rect x={i * paso} y={0} width={paso} height={base + 16} fill="transparent" />
              {tipos.map((k, j) => {
                if (!(b[k] > 0)) return null;
                const h = Math.max(1.5, (b[k] / tope) * ALTO);
                const x = cx - total / 2 + j * (ancho + 2);
                const r = Math.min(3, ancho / 2, h);
                return (
                  <g key={k}>
                    <path d={`M${x} ${base}V${base - h + r}q0 ${-r} ${r} ${-r}h${ancho - 2 * r}q${r} 0 ${r} ${r}V${base}z`} fill={COLOR[k]} />
                    {conValor(b, k) ? (
                      <text x={Math.min(W - 10, Math.max(10, x + ancho / 2))} y={base - h - 4} textAnchor="middle" fontSize={11} fill="var(--t-475569)">
                        {Math.round(b[k])}
                      </text>
                    ) : null}
                  </g>
                );
              })}
              {i % cada === 0 ? (
                <text x={Math.min(W - 14, Math.max(14, cx))} y={base + 13} textAnchor="middle" fontSize={11} fill="var(--t-64748b)">
                  {b.etiqueta}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
