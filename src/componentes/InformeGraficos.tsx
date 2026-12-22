// Gráficos del informe del lote: SVG fijos, pensados para imprimir (sin nada que dependa del mouse).
import { aislados, trazo } from "@/datos/grafico";
import type { FormaLote } from "@/datos/campos";
import { diaCorto, inicioMs, num, sumarDias, type Fechas, type GrupoAire, type InformeSitio } from "@/datos/informe";
import { eje, marcasDeTiempo, nombreSonda } from "@/datos/informeEjes";
import { COLOR_SONDA } from "@/datos/sondas";

const HORA = 3600e3;
const GRILLA = "#e2e8f0";
const TINTA = "#0f172a";

type Linea = { nombre: string; color: string; valores: (number | null)[] };

function Lineas({ ancho, tiempos, paso, lineas, eje: e, periodo, etiqueta, sucesos = [] }: {
  ancho: number; tiempos: number[]; paso: number; lineas: Linea[]; eje: ReturnType<typeof eje>; periodo: Fechas; etiqueta: string;
  sucesos?: { t: number; letra: string }[];
}) {
  const [x0, x1, y0, y1] = [30, ancho - (lineas.length > 1 ? 68 : 14), 14, 164];
  const ini = inicioMs(periodo.desde);
  const fin = inicioMs(sumarDias(periodo.hasta, 1));
  const X = (t: number) => x0 + ((t - ini) / (fin - ini)) * (x1 - x0);
  const Y = (v: number) => y1 - ((v - e.lo) / (e.hi - e.lo)) * (y1 - y0);
  const decimales = e.marcas.some((v) => Math.abs(v - Math.round(v)) > 1e-6) ? 1 : 0;
  // Los nombres van al final de cada línea; si quedan encimados, se separan.
  const finales = lineas.map((l) => ({ l, y: Y(l.valores.findLast((v) => v != null) ?? e.lo) })).sort((a, b) => a.y - b.y);
  finales.forEach((f, i) => {
    if (i && f.y - finales[i - 1]!.y < 11) f.y = finales[i - 1]!.y + 11;
  });
  return (
    <svg viewBox={`0 0 ${ancho} 184`} role="img" aria-label={etiqueta}>
      {e.marcas.map((v) => (
        <g key={v}>
          <line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke={GRILLA} />
          <text x={x0 - 5} y={Y(v) + 3} textAnchor="end">{num(v, decimales)}</text>
        </g>
      ))}
      {marcasDeTiempo(periodo).map((m) => (
        <text key={m.t} x={X(m.t)} y={y1 + 14} textAnchor="middle">{m.texto}</text>
      ))}
      {sucesos.map((s) => (
        <g key={`${s.letra}${s.t}`}>
          <line x1={X(s.t)} x2={X(s.t)} y1={y0} y2={y1} stroke="#94a3b8" strokeDasharray="2 3" />
          <text x={X(s.t)} y={y0 - 4} textAnchor="middle" className="f">{s.letra}</text>
        </g>
      ))}
      {lineas.map((l) => (
        <path key={l.nombre} d={trazo(tiempos, l.valores, (t) => X(t + paso / 2), Y, paso * 2.5)} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {/* Un tramo suelto entre dos cortes no hace línea: se marca con un punto. */}
      {lineas.flatMap((l) => aislados(tiempos, l.valores, paso * 2.5).map((i) => (
        <circle key={`${l.nombre}${i}`} cx={X(tiempos[i]! + paso / 2)} cy={Y(l.valores[i]!)} r={1.8} fill={l.color} />
      )))}
      {lineas.length > 1 ? finales.map(({ l, y }) => (
        <g key={l.nombre}>
          <circle cx={x1 + 8} cy={y} r={3} fill={l.color} />
          <text x={x1 + 14} y={y + 3} className="f">{l.nombre}</text>
        </g>
      )) : null}
    </svg>
  );
}

export function GraficoSuelo({ sitio, periodo, rango, horas, sucesos }: {
  sitio: InformeSitio; periodo: Fechas; rango: ReturnType<typeof eje>; horas: number; sucesos: { t: number; letra: string }[];
}) {
  const lineas = sitio.sondas.filter((s) => s.media != null).map((s) => ({
    nombre: nombreSonda(s), color: COLOR_SONDA[s.indice - 1]!, valores: sitio.tramos.map((t) => t.v[s.indice - 1] ?? null),
  }));
  return <Lineas ancho={330} tiempos={sitio.tramos.map((t) => t.t)} paso={horas * HORA} lineas={lineas} eje={rango} periodo={periodo} etiqueta={`Humedad del suelo en ${sitio.nombre}`} sucesos={sucesos} />;
}

export function GraficoHoras({ horas, periodo }: { horas: { t: string; air_temp: number | null }[]; periodo: Fechas }) {
  const v = horas.map((h) => h.air_temp).filter((x): x is number => x != null);
  if (!v.length) return null;
  return (
    <Lineas ancho={680} tiempos={horas.map((h) => Date.parse(h.t))} paso={HORA} eje={eje(v, 10)} periodo={periodo} etiqueta="Temperatura del aire por hora"
      lineas={[{ nombre: "Temperatura", color: "#dc2626", valores: horas.map((h) => h.air_temp) }]} />
  );
}

/** Mínima, media y máxima de cada día (o mes): barra de la mínima a la máxima y una línea en la media. */
export function GraficoAire({ grupos }: { grupos: GrupoAire[] }) {
  const con = grupos.filter((g) => g.tmin != null && g.tmax != null);
  if (!con.length) return null;
  const e = eje(con.flatMap((g) => [g.tmin!, g.tmax!]), 10);
  const [x0, x1, y0, y1] = [28, 674, 16, 146];
  const Y = (v: number) => y1 - ((v - e.lo) / (e.hi - e.lo)) * (y1 - y0);
  const paso = (x1 - x0) / con.length;
  const barra = Math.min(14, paso * 0.55);
  const todos = con.length <= 14;
  const maxima = con.reduce((a, g) => (g.tmax! > a.tmax! ? g : a));
  const minima = con.reduce((a, g) => (g.tmin! < a.tmin! ? g : a));
  const cada = Math.ceil(con.length / 12);
  return (
    <svg viewBox="0 0 680 170" role="img" aria-label="Temperatura mínima, media y máxima del aire">
      {e.marcas.map((v) => (
        <g key={v}>
          <line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke={GRILLA} />
          <text x={x0 - 5} y={Y(v) + 3} textAnchor="end">{num(v, 0)}</text>
        </g>
      ))}
      {con.map((g, i) => {
        const x = x0 + (i + 0.5) * paso;
        return (
          <g key={g.clave}>
            <rect x={x - barra / 2} y={Y(g.tmax!)} width={barra} height={Math.max(1, Y(g.tmin!) - Y(g.tmax!))} rx={Math.min(4, barra / 2)} fill="#94a3b8" />
            {g.tmed != null ? <line x1={x - barra * 0.8} x2={x + barra * 0.8} y1={Y(g.tmed)} y2={Y(g.tmed)} stroke={TINTA} strokeWidth={todos ? 2 : 1.5} /> : null}
            {todos || g === maxima ? <text x={x} y={Y(g.tmax!) - 4} textAnchor="middle" className="f">{num(g.tmax)}</text> : null}
            {todos || g === minima ? <text x={x} y={Y(g.tmin!) + 10} textAnchor="middle" className="f">{num(g.tmin)}</text> : null}
            {i % cada === 0 ? <text x={x} y={164} textAnchor="middle">{g.clave.length > 7 && todos ? diaCorto(g.clave) : g.clave.length > 7 ? `${Number(g.clave.slice(8))}/${Number(g.clave.slice(5, 7))}` : g.texto}</text> : null}
          </g>
        );
      })}
    </svg>
  );
}

/** Forma del lote con sus sitios numerados, el norte y la escala. Sin coordenadas: el PDF circula. */
export function Croquis({ forma, marcas }: { forma: FormaLote; marcas: { lat: number; lng: number }[] }) {
  const anillos = forma.boundary.coordinates;
  const [lng0, lat0] = anillos[0]![0]!;
  const kx = 111320 * Math.cos((lat0! * Math.PI) / 180);
  const m = (lng: number, lat: number): [number, number] => [(lng - lng0!) * kx, -(lat - lat0!) * 110850];
  const borde = anillos[0]!.map(([x, y]) => m(x!, y!));
  const minX = Math.min(...borde.map((q) => q[0]));
  const minY = Math.min(...borde.map((q) => q[1]));
  const ancho = Math.max(...borde.map((q) => q[0])) - minX;
  const alto = Math.max(...borde.map((q) => q[1])) - minY;
  const esc = 100 / Math.max(ancho, alto, 1);
  const dx = (100 - ancho * esc) / 2;
  const u = ([x, y]: [number, number]): [number, number] => [(x - minX) * esc + dx, (y - minY) * esc];
  const base = alto * esc;
  const crudo = 30 / esc;
  const pot = 10 ** Math.floor(Math.log10(crudo));
  const metros = [5, 2, 1].map((x) => x * pot).find((x) => x <= crudo)!;
  return (
    <svg viewBox={`-6 -4 126 ${base + 18}`} className="croquis" role="img" aria-label="Forma del lote y sus sitios">
      <path d={anillos.map((a) => `M${a.map(([x, y]) => u(m(x!, y!)).map((v) => v.toFixed(1)).join(" ")).join("L")}Z`).join("")} fill="#f8fafc" fillRule="evenodd" stroke={TINTA} strokeWidth={1} />
      {marcas.map((s, i) => {
        const [x, y] = u(m(s.lng, s.lat));
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={4.2} fill="#0284c7" stroke="#fff" />
            <text x={x} y={y + 1.9} textAnchor="middle" className="n">{i + 1}</text>
          </g>
        );
      })}
      <path d="M112 6l3 8l-3 -2.2l-3 2.2z" fill={TINTA} />
      <text x={112} y={3.5} textAnchor="middle" className="c">N</text>
      <path d={`M0 ${base + 7}v2h${(metros * esc).toFixed(1)}v-2`} fill="none" stroke="#64748b" strokeWidth={0.8} />
      <text x={metros * esc + 3} y={base + 10} className="c">{num(metros, 0)} m</text>
    </svg>
  );
}
