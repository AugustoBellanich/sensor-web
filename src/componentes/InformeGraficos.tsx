// Gráficos del informe del lote: SVG fijos, pensados para imprimir (sin nada que dependa del mouse).
// Todos tienen el mismo ancho y los mismos márgenes: el mismo día cae siempre en la misma vertical y la humedad del
// suelo, el agua y el clima se comparan bajando la vista.
import type { ReactNode } from "react";

import { aislados, banda, trazo } from "@/datos/grafico";
import { inicioMs, largo, MAX_DIAS_DETALLE, num, sumarDias, type Fechas, type GrupoAire, type Informe, type InformeSitio, type Tramo } from "@/datos/informe";
import { cortes, eje, marcasDeTiempo, nombreSonda } from "@/datos/informeEjes";
import type { PuntoSerie } from "@/datos/series";
import { COLOR_SONDA } from "@/datos/sondas";

const HORA = 3600e3;
const DIA = 24 * HORA;
const [ANCHO, X0, X1, Y0] = [640, 34, 560, 12];
const GRILLA = "#e2e8f0";
const COLOR_AGUA = { riego: "#0284c7", lluvia: "#4f46e5", bajo: "#b45309" } as const;
const TEMP = "#dc2626";
const HUM = "#2563eb";

type Eje = ReturnType<typeof eje>;
type Escalas = { X: (t: number) => number; Y: (v: number) => number; y1: number };

/** Ejes, grilla y días. */
function Panel({ alto, eje: e, periodo, etiqueta, unidad = "", y0 = Y0, children }: {
  alto: number; eje: Eje; periodo: Fechas; etiqueta: string; unidad?: string; y0?: number; children: (s: Escalas) => ReactNode;
}) {
  const ini = inicioMs(periodo.desde);
  const fin = inicioMs(sumarDias(periodo.hasta, 1));
  const y1 = alto - 20;
  const X = (t: number) => X0 + ((t - ini) / (fin - ini)) * (X1 - X0);
  const Y = (v: number) => y1 - ((v - e.lo) / (e.hi - e.lo)) * (y1 - y0);
  const decimales = e.marcas.some((v) => Math.abs(v - Math.round(v)) > 1e-6) ? 1 : 0;
  return (
    <svg viewBox={`0 0 ${ANCHO} ${alto}`} role="img" aria-label={etiqueta}>
      {cortes(periodo).map((t) => <line key={t} x1={X(t)} x2={X(t)} y1={y0} y2={y1} stroke="#eef2f6" />)}
      {e.marcas.map((v, i) => (
        <g key={v}>
          <line x1={X0} x2={X1} y1={Y(v)} y2={Y(v)} stroke={i ? GRILLA : "#94a3b8"} />
          <text x={X0 - 6} y={Y(v) + 3.5} textAnchor="end">{num(v, decimales)}{i === e.marcas.length - 1 ? unidad : ""}</text>
        </g>
      ))}
      {marcasDeTiempo(periodo).map((m) => <text key={m.t} x={X(m.t)} y={y1 + 15} textAnchor="middle">{m.texto}</text>)}
      {children({ X, Y, y1 })}
    </svg>
  );
}

/** Rótulos al final de las líneas; si quedan encimados, se separan. */
function Finales({ lineas, s }: { lineas: { nombre: string; color: string; v: number }[]; s: Escalas }) {
  const l = lineas.map((x) => ({ ...x, y: s.Y(x.v) })).sort((a, b) => a.y - b.y);
  l.forEach((f, i) => {
    if (i && f.y - l[i - 1]!.y < 13) f.y = l[i - 1]!.y + 13;
  });
  const sobra = l.length ? Math.max(0, l.at(-1)!.y - s.y1) : 0;
  return l.map((f) => (
    <g key={f.nombre}>
      <circle cx={X1 + 10} cy={f.y - sobra} r={3.4} fill={f.color} />
      <text x={X1 + 17} y={f.y - sobra + 3.8} className="f">{f.nombre}</text>
    </g>
  ));
}

/** Una línea con sus cortes; un tramo suelto entre dos cortes no hace línea y va como punto. */
function Trazo({ t, v, color, paso, s, grosor = 2, opacidad = 1 }: {
  t: number[]; v: (number | null)[]; color: string; paso: number; s: Escalas; grosor?: number; opacidad?: number;
}) {
  const medio = (x: number) => s.X(x + paso / 2);
  return (
    <g opacity={opacidad}>
      <path d={trazo(t, v, medio, s.Y, paso * 2.5)} fill="none" stroke={color} strokeWidth={grosor} strokeLinejoin="round" strokeLinecap="round" />
      {aislados(t, v, paso * 2.5).map((i) => <circle key={i} cx={medio(t[i]!)} cy={s.Y(v[i]!)} r={grosor} fill={color} />)}
    </g>
  );
}

/** Humedad de las tres profundidades: el promedio en línea gruesa y, si hay, cada hora en línea fina detrás. */
export function GraficoSuelo({ sitio, fina, periodo, rango, horas }: {
  sitio: InformeSitio; fina: Tramo[]; periodo: Fechas; rango: Eje; horas: number;
}) {
  const sondas = sitio.sondas.filter((x) => x.media != null);
  const t = sitio.tramos.map((x) => x.t);
  const tf = fina.map((x) => x.t);
  return (
    <Panel alto={182} eje={rango} periodo={periodo} etiqueta={`Humedad del suelo en ${sitio.nombre}`}>
      {(s) => (
        <>
          {sondas.map((x) => <Trazo key={`f${x.indice}`} t={tf} v={fina.map((y) => y.v[x.indice - 1] ?? null)} color={COLOR_SONDA[x.indice - 1]!} paso={HORA} s={s} grosor={0.9} opacidad={0.45} />)}
          {sondas.map((x) => <Trazo key={x.indice} t={t} v={sitio.tramos.map((y) => y.v[x.indice - 1] ?? null)} color={COLOR_SONDA[x.indice - 1]!} paso={horas * HORA} s={s} grosor={2.4} />)}
          <Finales s={s} lineas={sondas.map((x) => ({ nombre: nombreSonda(x), color: COLOR_SONDA[x.indice - 1]!, v: sitio.tramos.findLast((y) => y.v[x.indice - 1] != null)!.v[x.indice - 1]! }))} />
        </>
      )}
    </Panel>
  );
}

/** Agua útil de cada día, con el umbral del lote: los días por debajo cambian de color. */
export function GraficoAguaUtil({ serie, umbral, periodo, nombre }: { serie: { t: number; pct: number }[]; umbral: number | null; periodo: Fechas; nombre: string }) {
  const e = { lo: 0, hi: Math.max(100, Math.ceil(Math.max(...serie.map((x) => x.pct)) / 50) * 50), marcas: [] as number[] };
  e.marcas = Array.from({ length: e.hi / 50 + 1 }, (_, i) => i * 50);
  const dias = largo(periodo);
  return (
    <Panel alto={90} eje={e} periodo={periodo} etiqueta={`Agua útil en ${nombre}`} unidad=" %">
      {(s) => {
        const w = Math.min(26, ((X1 - X0) / dias) * (dias > 62 ? 1.03 : 0.62)); // en un año, las barras se tocan: si no, se ve un rayado
        return (
          <>
            {serie.map((x) => {
              const cx = s.X(x.t + DIA / 2);
              const y = Math.min(s.Y(x.pct), s.y1 - 1);
              const bajo = umbral != null && x.pct < umbral;
              return (
                <g key={x.t}>
                  <rect x={cx - w / 2} y={y} width={w} height={s.y1 - y} rx={Math.min(3, w / 3)} fill={bajo ? COLOR_AGUA.bajo : COLOR_AGUA.riego} />
                  {dias <= MAX_DIAS_DETALLE ? <text x={cx} y={s.y1 - y < 18 ? y - 3 : s.y1 - 5} textAnchor="middle" className={s.y1 - y < 18 ? "f" : "b"}>{num(x.pct, 0)}</text> : null}
                </g>
              );
            })}
            {umbral != null ? (
              <>
                <line x1={X0} x2={X1} y1={s.Y(umbral)} y2={s.Y(umbral)} stroke="#0f172a" strokeDasharray="5 3" />
                <text x={X1 + 6} y={s.Y(umbral) + 3.8} className="f">Umbral {num(umbral, 0)} %</text>
              </>
            ) : null}
          </>
        );
      }}
    </Panel>
  );
}

/** Milímetros cargados por día: riego y lluvia, uno al lado del otro. */
export function GraficoAgua({ dias, periodo }: { dias: Informe["aguaDias"]; periodo: Fechas }) {
  const n = largo(periodo);
  const e = eje([0, ...dias.flatMap((d) => [d.riego, d.lluvia])], 10);
  const tipos = (["riego", "lluvia"] as const).filter((k) => dias.some((d) => d[k] > 0));
  return (
    <Panel alto={104} eje={{ ...e, lo: 0, marcas: e.marcas.filter((m) => m >= 0) }} periodo={periodo} etiqueta="Riego y lluvia cargados por día">
      {(s) => {
        const w = Math.max(1.6, Math.min(20, ((X1 - X0) / n) * 0.36));
        return (
          <>
            {dias.flatMap((d) => tipos.filter((k) => d[k] > 0).map((k) => {
              const juntos = tipos.every((x) => d[x] > 0) && tipos.length === 2;
              const cx = s.X(inicioMs(d.dia) + DIA / 2) + (juntos ? (k === "riego" ? -1 : 1) * (w / 2 + 1) : 0);
              return (
                <g key={`${d.dia}${k}`}>
                  <rect x={cx - w / 2} y={s.Y(d[k])} width={w} height={s.y1 - s.Y(d[k])} rx={Math.min(3, w / 3)} fill={COLOR_AGUA[k]} />
                  {dias.length <= 14 ? <text x={cx} y={s.Y(d[k]) - 3} textAnchor="middle" className="f">{num(d[k], d[k] % 1 ? 1 : 0)}</text> : null}
                </g>
              );
            }))}
            {tipos.map((k, i) => (
              <g key={k}>
                <rect x={X1 + 7} y={Y0 + 4 + i * 15} width={7} height={7} rx={1.5} fill={COLOR_AGUA[k]} />
                <text x={X1 + 18} y={Y0 + 11 + i * 15} className="f">{k === "riego" ? "Riego" : "Lluvia"}</text>
              </g>
            ))}
          </>
        );
      }}
    </Panel>
  );
}

type Franja = { t: number; min: number | null; med: number | null; max: number | null };

/** Una variable del aire: franja de la mínima a la máxima y la media en línea. */
function PanelAire({ filas, paso, periodo, color, rango, alto, etiqueta, topes, extremos = [] }: {
  filas: Franja[]; paso: number; periodo: Fechas; color: string; rango: number; alto: number; etiqueta: string; topes?: [number, number];
  extremos?: { t: number; v: number; arriba: boolean }[];
}) {
  const v = filas.flatMap((f) => [f.min, f.med, f.max]).filter((x): x is number => x != null);
  if (!v.length) return null;
  // Lugar para el rótulo de la mínima, que va debajo de la línea.
  const holgura = extremos.length ? 2 : 0;
  const e = topes ? { lo: topes[0], hi: topes[1], marcas: [0, 1, 2].map((i) => topes[0] + (i * (topes[1] - topes[0])) / 2) } : eje([Math.min(...v) - holgura, Math.max(...v)], rango);
  const t = filas.map((f) => f.t);
  return (
    <Panel alto={alto} eje={e} periodo={periodo} etiqueta={etiqueta} y0={extremos.length ? 20 : Y0}>
      {(s) => (
        <>
          <path d={banda(t, filas.map((f) => f.min), filas.map((f) => f.max), (x) => s.X(x + paso / 2), s.Y, paso * 2.5)} fill={color} fillOpacity={0.2} />
          <Trazo t={t} v={filas.map((f) => f.med)} color={color} paso={paso} s={s} grosor={1.8} />
          {extremos.map((x) => {
            const [cx, cy] = [s.X(x.t + paso / 2), s.Y(x.v)];
            // Dos rótulos seguidos muy juntos se abren hacia los costados.
            const lado = extremos.reduce((a, o) => {
              const d = s.X(o.t + paso / 2) - cx;
              return o !== x && o.arriba === x.arriba && Math.abs(d) < 30 ? -Math.sign(d) : a;
            }, 0);
            return (
              <g key={`${x.t}${x.arriba}`}>
                <circle cx={cx} cy={cy} r={2.4} fill="#fff" stroke={color} strokeWidth={1.4} />
                <text x={Math.min(Math.max(cx + lado * 8, X0 + 10), X1 - 4)} y={cy + (x.arriba ? -6 : 13)} textAnchor="middle" className="f">{num(x.v)}</text>
              </g>
            );
          })}
        </>
      )}
    </Panel>
  );
}

/**
 * Temperatura y humedad del aire, una sobre la otra. Hasta 14 días, hora por hora con la máxima y la mínima de cada
 * día; más largo, un punto por día.
 */
export function GraficoClima({ horas, dias, periodo }: { horas: PuntoSerie[]; dias: GrupoAire[]; periodo: Fechas }) {
  const porHora = largo(periodo) <= MAX_DIAS_DETALLE && horas.length > 0;
  const paso = porHora ? HORA : DIA;
  const temp: Franja[] = porHora
    ? horas.map((h) => ({ t: Date.parse(h.t), min: h.air_temp_min ?? h.air_temp, med: h.air_temp, max: h.air_temp_max ?? h.air_temp }))
    : dias.map((d) => ({ t: inicioMs(d.clave), min: d.tmin, med: d.tmed, max: d.tmax }));
  const hum: Franja[] = porHora
    ? horas.map((h) => ({ t: Date.parse(h.t), min: null, med: h.humidity, max: null }))
    : dias.map((d) => ({ t: inicioMs(d.clave), min: d.hmin, med: null, max: d.hmax }));
  const extremos = porHora
    ? dias.flatMap((d) => {
        const del = temp.filter((f) => f.t >= inicioMs(d.clave) && f.t < inicioMs(d.clave) + DIA && f.max != null && f.min != null);
        if (!del.length) return [];
        const x = del.reduce((a, f) => (f.max! > a.max! ? f : a));
        const n = del.reduce((a, f) => (f.min! < a.min! ? f : a));
        return [{ t: x.t, v: d.tmax ?? x.max!, arriba: true }, { t: n.t, v: d.tmin ?? n.min!, arriba: false }];
      })
    : (["tmax", "tmin"] as const).flatMap((k) => {
        const c = dias.filter((d) => d[k] != null);
        if (!c.length) return [];
        const g = c.reduce((a, d) => ((k === "tmax" ? d[k]! > a[k]! : d[k]! < a[k]!) ? d : a));
        return [{ t: inicioMs(g.clave), v: g[k]!, arriba: k === "tmax" }];
      });
  return (
    <>
      <p className="rotulo"><b>Temperatura del aire (°C)</b>{porHora ? ", hora por hora, con la máxima y la mínima de cada día" : ": media de cada día y franja de la mínima a la máxima"}</p>
      <PanelAire filas={temp} paso={paso} periodo={periodo} color={TEMP} rango={10} alto={184} etiqueta="Temperatura del aire" extremos={extremos} />
      <p className="rotulo"><b>Humedad relativa (%)</b>{porHora ? ", hora por hora" : ": franja de la mínima a la máxima de cada día"}</p>
      <PanelAire filas={hum} paso={paso} periodo={periodo} color={HUM} rango={100} alto={92} etiqueta="Humedad relativa del aire" topes={[0, 100]} />
    </>
  );
}
