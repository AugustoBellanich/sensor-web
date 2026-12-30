// El agua del lote en los días del pronóstico: la línea es el suelo; la lluvia esperada va para arriba y lo que consume el
// cultivo, para abajo, día por día y en la misma escala de mm (docs/estilo.md de sensor-central, "Dibujos").
import { useAncho } from "@/componentes/useAncho";
import { num } from "@/datos/agro";
import { mm } from "@/datos/campos";
import { suma, type DiaAgua } from "@/datos/cultivo";
import { tono } from "@/tema/tono";

const CONSUME = tono("#0ea5e9");
const LLUEVE = tono("#4f46e5");
const SUELO = "#8f6f45";
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const IZQUIERDA = 70; // rótulos y totales
const BARRA = 58; // alto de TOPE, o del valor más grande si lo pasa
const TOPE = 8; // mm por día: la misma escala en todos los lotes, para que un consumo bajo se vea bajo
const RENGLON = 38; // lo mínimo de cada lado, para que entren el rótulo y su total

export function AguaSemana({ dias, hoy }: { dias: DiaAgua[]; hoy: string }) {
  const [caja, ancho] = useAncho();
  const consumo = suma(dias, "etc") ?? 0;
  const lluvia = suma(dias, "lluvia");
  const mayor = (que: "etc" | "lluvia") => Math.max(0, ...dias.map((d) => d[que] ?? 0));
  const k = BARRA / Math.max(mayor("etc"), mayor("lluvia"), TOPE);
  const base = lluvia == null ? 4 : Math.max(RENGLON, mayor("lluvia") * k + 18);
  const fondo = base + Math.max(RENGLON, mayor("etc") * k + 18);
  const alto = fondo + 18;
  const paso = (ancho - IZQUIERDA) / dias.length;
  const w = Math.min(36, paso * 0.66);
  const nombre = (f: string) => (f === hoy ? "Hoy" : DIAS[new Date(`${f}T12:00:00Z`).getUTCDay()]!);

  return (
    <div ref={caja} className="w-full">
      {ancho > 0 ? (
        <svg
          width={ancho}
          height={alto}
          className="block"
          role="img"
          aria-label={`Consumo estimado ${mm(consumo, 0)}${lluvia != null ? `, lluvia pronosticada ${mm(lluvia, 0)}` : ""}. Por día: ${dias.map((d) => `${nombre(d.fecha)}, consumo ${mm(d.etc)}${d.lluvia ? ` y lluvia ${mm(d.lluvia)}` : ""}`).join("; ")}`}
        >
          {lluvia != null ? <Rotulo y={base - 24} nombre="Lluvia" valor={mm(lluvia, 0)} /> : null}
          <Rotulo y={base + 16} nombre="Consumo" valor={mm(consumo, 0)} />
          {dias.map((d, i) => {
            const cx = IZQUIERDA + paso * (i + 0.5);
            const llueve = d.lluvia ?? 0;
            return (
              <g key={d.fecha}>
                {llueve > 0 ? (
                  <>
                    <path d={barra(cx, base, w, -llueve * k)} fill={LLUEVE} />
                    <text x={cx} y={base - llueve * k - 5} fontSize={11} textAnchor="middle" fill="var(--color-texto-2)">
                      {num(llueve)}
                    </text>
                  </>
                ) : null}
                {d.etc != null ? (
                  <>
                    <path d={barra(cx, base, w, d.etc * k)} fill={CONSUME} />
                    <text x={cx} y={base + d.etc * k + 14} fontSize={11.5} fontWeight={600} textAnchor="middle" fill="var(--color-tinta)">
                      {num(d.etc)}
                    </text>
                  </>
                ) : null}
                <text x={cx} y={alto - 4} fontSize={11} fontWeight={d.fecha === hoy ? 600 : 400} textAnchor="middle" fill={d.fecha === hoy ? "var(--color-tinta)" : "var(--color-texto-3)"}>
                  {nombre(d.fecha)}
                </text>
              </g>
            );
          })}
          <line x1={IZQUIERDA} x2={ancho} y1={base} y2={base} stroke={SUELO} strokeWidth={2} strokeLinecap="round" />
        </svg>
      ) : (
        <div style={{ height: alto }} />
      )}
    </div>
  );
}

function Rotulo({ y, nombre, valor }: { y: number; nombre: string; valor: string }) {
  return (
    <>
      <text x={0} y={y} fontSize={12} fill="var(--color-texto-2)">
        {nombre}
      </text>
      <text x={0} y={y + 16} fontSize={13.5} fontWeight={600} fill="var(--color-tinta)">
        {valor}
      </text>
    </>
  );
}

/** Barra apoyada en la línea del suelo, con las puntas redondeadas del otro lado; `h` negativo va para arriba. */
function barra(cx: number, y: number, w: number, h: number): string {
  const r = Math.min(3, Math.abs(h)) * Math.sign(h);
  const a = Math.abs(r);
  return `M${cx - w / 2} ${y}V${y + h - r}q0 ${r} ${a} ${r}h${w - 2 * a}q${a} 0 ${a} ${-r}V${y}Z`;
}
