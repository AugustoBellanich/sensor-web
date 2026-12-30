// Dibujo de la tarjeta "Hoja mojada", según docs/estilo.md de sensor-central, "Dibujos": plano, el volumen con dos caras
// de la misma tinta, vegetación #7d9a3e y agua #0891b2. Si es probable que esté mojada, el agua corre hasta la punta y
// gotea. El estado también va escrito al lado, por eso el dibujo no se lee en voz alta.
const CARA_CLARA =
  "M10.0 24.0 C10.0 22.9 9.7 19.0 10.3 17.1 C10.8 15.2 12.0 13.9 13.1 12.5 C14.3 11.2 15.7 10.1 17.2 9.2 C18.7 8.3 20.4 7.6 22.1 7.1 C23.8 6.5 25.6 6.2 27.4 6.2 C29.2 6.1 31.1 6.2 33.0 6.5 C34.8 6.8 36.6 7.4 38.4 8.1 C40.2 8.8 41.9 9.7 43.5 10.7 C45.2 11.8 46.7 13.0 48.1 14.3 C49.6 15.7 50.9 17.2 52.2 18.8 C53.4 20.4 54.5 22.1 55.6 23.9 C56.6 25.7 57.5 27.7 58.4 29.7 C59.2 31.7 60.0 33.8 60.6 36.0 C61.2 38.2 61.8 41.8 62.0 43.0 C47.0 14.0 24.0 13.0 10.0 24.0Z";
const CARA =
  "M10.0 24.0 C11.1 24.6 14.7 26.5 16.5 27.3 C18.2 28.1 19.2 28.4 20.4 28.8 C21.6 29.2 22.5 29.5 23.4 29.8 C24.3 30.1 25.1 30.3 25.8 30.4 C26.6 30.6 27.2 30.7 27.9 30.7 C28.7 30.8 29.3 30.8 30.1 30.8 C30.8 30.7 31.5 30.7 32.4 30.6 C33.2 30.6 34.1 30.5 35.1 30.5 C36.1 30.5 37.2 30.6 38.4 30.7 C39.6 30.8 40.9 31.0 42.2 31.4 C43.6 31.8 45.1 32.2 46.6 32.9 C48.1 33.5 49.7 34.3 51.4 35.2 C53.0 36.2 54.7 37.3 56.5 38.6 C58.2 39.9 61.1 42.3 62.0 43.0 C47.0 14.0 24.0 13.0 10.0 24.0Z";
const PECIOLO = "M3 32Q6 27 10 24";
const NERVADURAS =
  "M10.0 24.0 C24.0 13.0 47.0 14.0 62.0 43.0M19.3 19.0Q24.7 13.9 28.4 9.1M19.3 19.0Q25.6 22.1 28.3 27.3M28.9 17.5Q35.9 15.0 41.1 12.3M28.9 17.5Q34.1 22.2 35.3 27.6M39.0 19.6Q46.5 20.9 51.8 21.3M39.0 19.6Q43.6 25.1 44.5 30.0";
const GOTA = "M0-6C2.7-2.1 4.5.3 4.5 2.7A4.5 4.5 0 0 1-4.5 2.7C-4.5.3-2.7-2.1 0-6Z";
/** x, y y escala: dos sobre la hoja y una que cae de la punta. */
const GOTAS = [
  [27, 17.5, 0.9],
  [42.5, 25.5, 1.15],
  [62.3, 53, 1.3],
];

export function DibujoHoja({ mojada }: { mojada: boolean }) {
  return (
    // Seca no tiene la gota de abajo: se baja un poco para que quede centrada.
    <svg viewBox={mojada ? "0 0 72 64" : "0 -8 72 64"} width={72} height={64} className="shrink-0" aria-hidden>
      <path d={CARA_CLARA} fill="#96b25a" />
      <path d={CARA} fill="#7d9a3e" />
      <g fill="none" stroke="#64802d" strokeLinecap="round">
        <path d={PECIOLO} strokeWidth={2.4} />
        <path d={NERVADURAS} strokeWidth={1.4} />
      </g>
      {mojada
        ? GOTAS.map(([x, y, e]) => (
            <path key={x} d={GOTA} transform={`translate(${x} ${y}) scale(${e})`} fill="var(--t-0891b2)" stroke="var(--color-tarjeta)" strokeWidth={1.2 / e} />
          ))
        : null}
    </svg>
  );
}
