// El ciclo del cultivo en un dibujo (docs/estilo.md de sensor-central, "Dibujos"): arriba de la tierra, el cultivo en cada
// etapa; abajo, el agua que consume, más honda cuanto más pide (el Kc de cada día, datos/cultivo.ts). Lo que ya pasó va
// lleno y lo que falta, claro. Una línea marca hoy. Los de hoja perenne no se dibujan: no cambian de etapa.
import { useAncho } from "@/componentes/useAncho";
import { diasEntre, NOMBRE_ETAPA, sumarDias, tramos, type Ciclo, type Etapa, type Porte } from "@/datos/cultivo";
import { tono } from "@/tema/tono";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const VERDE = "#7d9a3e";
const VERDE_CLARO = "#96b25a";
const RAMA = "#8f6f45";
const SECO = "#c9a24b";
const AGUA = tono("#0ea5e9");

const TIERRA = 88; // línea del suelo
const HONDO = 40; // lo que baja el Kc más alto del ciclo
const NOMBRES = 20; // renglón de las etapas

export function DibujoCiclo({ ciclo, porte, cultivo, hoy }: { ciclo: Ciclo; porte: Exclude<Porte, "perenne">; cultivo: string; hoy: string }) {
  const [caja, ancho] = useAncho();
  const etapas = tramos(ciclo.dias);
  const dura = etapas.at(-1)!.hasta;
  // Los perennes se ven el año entero, con el reposo; los anuales, de la siembra a la madurez.
  const total = porte === "anual" ? dura : 365;
  const x = (d: number) => (Math.min(Math.max(d, 0), total) / total) * ancho;
  const dHoy = diasEntre(ciclo.inicio, hoy);
  const tope = Math.max(...etapas.map((e) => ciclo.kcDia(e.desde)), 0.1);
  const y = (d: number) => TIERRA + (ciclo.kcDia(d) / tope) * HONDO;
  const area = (a: number, b: number) => {
    const puntos: string[] = [];
    for (let d = a; d <= b; d += 1) puntos.push(`${x(d).toFixed(1)} ${y(Math.min(d, total - 0.01)).toFixed(1)}`);
    return `M${x(a)} ${TIERRA}L${puntos.join("L")}L${x(b)} ${TIERRA}Z`;
  };
  const corte = Math.min(Math.max(dHoy, 0), total);
  const actual = etapas.find((e) => dHoy >= e.desde && dHoy < e.hasta)?.etapa ?? null;
  const zonas: { etapa: Etapa; desde: number; hasta: number }[] =
    porte === "caduco" && dura < total ? [...etapas, { etapa: "reposo", desde: dura, hasta: total }] : etapas;
  const enReposo = porte === "caduco" && dHoy >= dura;
  const meses = mesesDe(ciclo.inicio, total).filter((_, i, l) => i % Math.ceil((l.length * 30) / Math.max(ancho, 1)) === 0);
  const alto = TIERRA + HONDO + 26 + NOMBRES;
  const nombres = NOMBRE_ETAPA[porte];

  // En pantallas angostas el nombre de hoy puede no entrar en su tramo: se queda él y se sacan los de al lado.
  const largo = (t: string) => t.length * 6.8 + 8;
  const iHoy = zonas.findIndex((z) => z.etapa === (actual ?? (enReposo ? "reposo" : null)));
  const aprieta = iHoy >= 0 && x(zonas[iHoy]!.hasta) - x(zonas[iHoy]!.desde) < largo(nombres[zonas[iHoy]!.etapa]);
  const vecina = (e: Etapa) => Math.abs(zonas.findIndex((z) => z.etapa === e) - iHoy) === 1;

  // La franja dice qué es en el lado más ancho de la etapa de mayor consumo, sin pisar la línea de hoy.
  const [m0, m1] = [x(etapas[2]!.desde), x(etapas[2]!.hasta)];
  const escala = ancho < 420 ? 0.72 : 1; // en el celular los cultivos van más chicos, para que no se toquen
  const h = x(dHoy);
  const [r0, r1] = h <= m0 || h >= m1 ? [m0, m1] : h - m0 > m1 - h ? [m0, h] : [h, m1];
  const rotulo = r1 - r0 > 116 ? "Consumo de agua" : r1 - r0 > 44 ? "Agua" : null;

  return (
    <div ref={caja} className="w-full">
      {ancho > 0 ? (
        <svg
          width={ancho}
          height={alto}
          className="block overflow-visible"
          role="img"
          aria-label={`Ciclo del cultivo desde ${MESES[Number(ciclo.inicio.slice(5, 7)) - 1]}${(actual || enReposo) ? `; hoy, ${nombres[actual ?? "reposo"].toLowerCase()}` : ""}`}
        >
          {/* agua: lo que ya pasó, lleno; lo que falta, claro */}
          <path d={area(0, total)} fill={AGUA} opacity={0.22} />
          {corte > 0 ? <path d={area(0, corte)} fill={AGUA} opacity={0.75} /> : null}

          {rotulo ? (
            <text x={(r0 + r1) / 2} y={TIERRA + 19} fontSize={11} textAnchor="middle" fill={r1 <= h ? "#ffffff" : "var(--color-texto)"}>
              {rotulo}
            </text>
          ) : null}

          {/* cultivo */}
          {zonas.map((z) => {
                const esta = z.etapa === actual || (z.etapa === "reposo" && enReposo);
                const w = x(z.hasta) - x(z.desde);
                const cx = (x(z.desde) + x(z.hasta)) / 2;
                const nombre = nombres[z.etapa];
                return (
                  <g key={z.etapa}>
                    {w > 16 ? (
                      <g transform={`translate(${cx} ${TIERRA}) scale(${escala})`} opacity={esta ? 1 : 0.4}>
                        {porte === "anual" ? <Planta etapa={z.etapa} cultivo={cultivo} /> : <Arbol etapa={z.etapa} />}
                      </g>
                    ) : null}
                    {esta || (w > largo(nombre) && !(aprieta && vecina(z.etapa))) ? (
                      <text
                        x={Math.min(Math.max(cx, nombre.length * 3.6), ancho - nombre.length * 3.6)}
                        y={TIERRA + HONDO + 20}
                        textAnchor="middle"
                        fontSize={12}
                        fontWeight={esta ? 600 : 400}
                        fill={esta ? "var(--color-tinta)" : "var(--color-texto-3)"}
                      >
                        {nombre}
                      </text>
                    ) : null}
                    {z.desde > 0 ? <line x1={x(z.desde)} x2={x(z.desde)} y1={TIERRA} y2={TIERRA + HONDO + 4} stroke="var(--color-tarjeta)" strokeWidth={2} /> : null}
                  </g>
                );
              })}

          {/* tierra */}
          <line x1={0} x2={ancho} y1={TIERRA} y2={TIERRA} stroke={RAMA} strokeWidth={2} strokeLinecap="round" />

          {meses.map((m) => (
            <text key={m.dia} x={x(m.dia)} y={alto - 6} fontSize={11} fill="var(--color-texto-3)" textAnchor={x(m.dia) < 12 ? "start" : x(m.dia) > ancho - 14 ? "end" : "middle"}>
              {m.nombre}
            </text>
          ))}

          {dHoy >= 0 && dHoy <= total ? (
            <g>
              <line x1={x(dHoy)} x2={x(dHoy)} y1={18} y2={TIERRA + HONDO + 4} stroke="var(--color-tinta)" strokeWidth={1.5} />
              <text x={Math.min(Math.max(x(dHoy), 12), ancho - 12)} y={12} fontSize={12} fontWeight={600} fill="var(--color-tinta)" textAnchor="middle">
                Hoy
              </text>
            </g>
          ) : null}
        </svg>
      ) : (
        <div style={{ height: alto }} />
      )}
    </div>
  );
}

/** Los primeros de mes que caen en el dibujo. */
function mesesDe(inicio: string, total: number): { dia: number; nombre: string }[] {
  const out: { dia: number; nombre: string }[] = [];
  let [a, m] = inicio.split("-").map(Number) as [number, number];
  for (let i = 0; i < 14; i++) {
    const f = `${a}-${String(m).padStart(2, "0")}-01`;
    const dia = diasEntre(inicio, f);
    if (dia >= 0 && dia < total) out.push({ dia, nombre: MESES[m - 1]! });
    if (++m > 12) {
      m = 1;
      a++;
    }
  }
  return out.length ? out : [{ dia: 0, nombre: MESES[Number(sumarDias(inicio, 0).slice(5, 7)) - 1]! }];
}

// Los dibujos parten de la tierra (0, 0) hacia arriba.

function Arbol({ etapa }: { etapa: Etapa }) {
  const ramas = "M0 0V-26M0-18L-11-34M0-22L10-38M0-26L-3-44M-7-28L-15-32M6-31L15-34";
  const copa = { reposo: 0, inicial: 0, desarrollo: 0.72, media: 1, final: 0.9 }[etapa];
  const claro = etapa === "final" ? "#dcbd6d" : VERDE_CLARO;
  const color = etapa === "final" ? SECO : VERDE;
  return (
    <g>
      <path d={ramas} fill="none" stroke={RAMA} strokeWidth={2.2} strokeLinecap="round" />
      {etapa === "inicial"
        ? [[-11, -35], [10, -39], [-3, -45], [-16, -32], [16, -35], [-6, -30], [5, -31]].map(([a, b]) => <circle key={`${a}`} cx={a} cy={b} r={3} fill={VERDE_CLARO} />)
        : null}
      {copa ? (
        <g transform={`translate(0 -38) scale(${copa})`}>
          <path d="M-22 6C-28-4-20-16-11-17C-7-27 9-27 13-17C23-15 27-3 21 6C14 15-14 15-22 6Z" fill={color} />
          <path d="M-17-1C-19-9-12-15-6-14C-3-20 6-20 8-14C1-13-3-9-4-4C-9-6-14-5-17-1Z" fill={claro} />
        </g>
      ) : null}
      {etapa === "final" ? <path d="M-14-6l4-2M9-9l4 2M17-3l4-1" stroke={SECO} strokeWidth={2} strokeLinecap="round" /> : null}
    </g>
  );
}

function Planta({ etapa, cultivo }: { etapa: Etapa; cultivo: string }) {
  const seco = etapa === "final";
  const color = seco ? SECO : VERDE;
  const claro = seco ? "#dcbd6d" : VERDE_CLARO;
  const alto = { reposo: 0, inicial: 13, desarrollo: 32, media: 54, final: 50 }[etapa];
  if (!alto) return null;
  const pares = { reposo: 0, inicial: 1, desarrollo: 2, media: 4, final: 3 }[etapa];
  const hojas = Array.from({ length: pares }, (_, i) => ({ y: etapa === "inicial" ? -alto : -alto * (0.28 + (0.62 * i) / Math.max(pares - 1, 1)), l: etapa === "inicial" ? 9 : 17 - i * 2.2 }));
  const cae = seco ? 6 : -5;
  return (
    <g>
      <path d={`M0 0V${-alto}`} stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      {hojas.map((h, i) => (
        <g key={i}>
          <path d={`M0 ${h.y}Q${-h.l * 0.5} ${h.y - 7} ${-h.l} ${h.y + cae}Q${-h.l * 0.4} ${h.y + 4} 0 ${h.y}Z`} fill={color} />
          <path d={`M0 ${h.y}Q${h.l * 0.5} ${h.y - 7} ${h.l} ${h.y + cae}Q${h.l * 0.4} ${h.y + 4} 0 ${h.y}Z`} fill={claro} />
        </g>
      ))}
      {cultivo === "girasol" && etapa === "media" ? (
        <g transform={`translate(0 ${-alto - 6})`}>
          {Array.from({ length: 12 }, (_, i) => (
            <ellipse key={i} cx={0} cy={-8.5} rx={2.4} ry={4.6} fill="#e5b32f" transform={`rotate(${i * 30})`} />
          ))}
          <circle r={5.6} fill="#6b4a2b" />
        </g>
      ) : null}
      {cultivo === "girasol" && seco ? (
        // Madurez: el capítulo cuelga y queda marrón.
        <g>
          <path d={`M0 ${-alto}q1-7 8-4`} fill="none" stroke={SECO} strokeWidth={2.4} strokeLinecap="round" />
          <ellipse cx={11} cy={-alto + 1} rx={5} ry={8} fill="#6b4a2b" transform={`rotate(24 11 ${-alto + 1})`} />
        </g>
      ) : null}
      {cultivo === "algodon" && seco
        ? [[-13, -20], [14, -28], [-10, -39], [8, -48]].map(([a, b]) => (
            <g key={b} fill="#f8fafc" stroke="#a8a29e" strokeWidth={0.8}>
              <circle cx={a! - 2.6} cy={b} r={3.4} />
              <circle cx={a! + 2.6} cy={b} r={3.4} />
              <circle cx={a} cy={b! - 3} r={3.4} />
            </g>
          ))
        : null}
    </g>
  );
}
