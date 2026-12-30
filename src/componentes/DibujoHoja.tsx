// Dibujo de la tarjeta "Hoja mojada": una hoja, con gotas si es probable que esté mojada. El estado también va escrito.
const GOTA = "M0 -5.2 C 2.6 -1.8 3.6 0 3.6 1.7 A 3.6 3.6 0 0 1 -3.6 1.7 C -3.6 0 -2.6 -1.8 0 -5.2 Z";

export function DibujoHoja({ mojada }: { mojada: boolean }) {
  return (
    <svg viewBox="0 0 64 64" width={60} height={60} className="shrink-0" aria-hidden>
      <path d="M10 55 C 7 27 25 9 56 8 C 57 38 41 56 16 50 Z" fill={mojada ? "#a7d7b8" : "#d3e6cf"} />
      <path d="M8 58 C 15 44 28 30 45 19 M20 43 L 19 32 M29.5 33 L 29 22 M24 39 L 36 41" fill="none" stroke="#2f855a" strokeWidth={1.6} strokeLinecap="round" />
      {mojada
        ? [
            [22, 25, 1.35],
            [43, 32, 1.7],
            [52, 54, 1.5],
          ].map(([x, y, e]) => <path key={x} d={GOTA} transform={`translate(${x} ${y}) scale(${e})`} fill="#0284c7" stroke="#fff" strokeWidth={1} />)
        : null}
    </svg>
  );
}
