// Panel del aire de un sitio (D-196): DPV de hoy contra lo habitual a cada hora, Delta T para pulverizar y el DPV
// del período por día y hora. Las cuentas están en datos/aire.ts, con su versión (regla 9).
import { Gauge, Leaf } from "lucide-react";
import { useCallback, useMemo, useState, type PointerEvent } from "react";
import { Link } from "react-router";

import { ConAyuda } from "@/componentes/Ayuda";
import { DibujoHoja } from "@/componentes/DibujoHoja";
import { Mochila } from "@/componentes/IconoMochila";
import { Tarjeta } from "@/componentes/ui";
import { num } from "@/datos/agro";
import {
  compararDpv,
  cuadroDpv,
  DELTA_T,
  deltaT,
  DIAS_HABITUAL,
  diaYHora,
  estadoDeltaT,
  cercaDelRocio,
  habitual,
  hojaMojada,
  horasDelDia,
  MIN_DIAS_HABITUAL,
  type FilaCuadro,
  type Habitual,
  type HoraAire,
  type PuntoAire,
} from "@/datos/aire";
import { hoyArgentina, marcasEje } from "@/datos/grafico";
import { aireHorario, type LecturaAire } from "@/datos/series";
import { AYUDA } from "@/datos/textos";
import { useConsulta } from "@/datos/useConsulta";
import { tono } from "@/tema/tono";

const COLOR = { dpv: tono("#ea580c"), habitual: tono("#64748b"), bien: tono("#0284c7"), fuera: tono("#94a3b8"), grilla: tono("#e2e8f0"), ejes: tono("#64748b") };
const MIN_MS = 60_000;

const fechaCorta = (dia: string) => `${Number(dia.slice(8, 10))}/${Number(dia.slice(5, 7))}`;

/** Promedios por hora de los 30 días anteriores y del día de la última lectura. */
export function useAireReciente(sitio: string, ultima: string) {
  const { dia } = diaYHora(ultima);
  return useConsulta(
    useCallback(async () => {
      const inicio = Date.parse(`${dia}T00:00:00-03:00`);
      const r = await aireHorario(sitio, inicio - DIAS_HABITUAL * 86400e3, inicio + 86400e3);
      const puntos: PuntoAire[] = r.puntos.map((p) => ({ t: p.t, air_temp: p.air_temp, humidity: p.humidity }));
      return { puntos, error: r.error };
    }, [sitio, dia]),
    `aire:${sitio}:${dia}`,
    5 * MIN_MS,
  );
}

// ---------------------------------------------------------------- gráficos de un día (0 a 24 h)

const W = 300;
const H = 150;
const IZQ = 26;
const PISO = 128;
const PASO = (W - IZQ - 4) / 24;
/** Centro de la hora. */
const x = (hora: number) => IZQ + (hora + 0.5) * PASO;

function EjeHoras() {
  return [0, 6, 12, 18].map((h) => (
    <text key={h} x={x(h)} y={H - 4} fontSize={11} fill={COLOR.ejes} textAnchor="middle">
      {h} h
    </text>
  ));
}

/** Tramos de horas seguidas: una hora sin datos corta la línea. */
function tramos<T extends { hora: number }>(l: T[]): T[][] {
  const r: T[][] = [];
  for (const p of l) {
    const u = r[r.length - 1];
    if (u && u[u.length - 1].hora === p.hora - 1) u.push(p);
    else r.push([p]);
  }
  return r;
}

function CurvaDpv({ horas, normal, cual }: { horas: HoraAire[]; normal: (Habitual | null)[]; cual: string }) {
  const franja = normal.filter((h): h is Habitual => !!h);
  const marcas = marcasEje(0, Math.max(1, ...franja.map((h) => h.alto), ...horas.map((h) => h.dpv)), 3);
  const tope = marcas[marcas.length - 1];
  const y = (v: number) => PISO - (v / tope) * (PISO - 8);
  const linea = (l: { hora: number; v: number }[]) => l.map((p) => `${x(p.hora)},${y(p.v)}`).join(" ");
  const ultima = horas[horas.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full max-w-[400px]" role="img" aria-label={`DPV de ${cual} por hora${franja.length ? ", sobre lo habitual del sitio" : ""}`}>
      {marcas.map((m) => (
        <g key={m}>
          <line x1={IZQ} x2={W - 4} y1={y(m)} y2={y(m)} stroke={COLOR.grilla} />
          <text x={IZQ - 6} y={y(m) + 4} fontSize={11} fill={COLOR.ejes} textAnchor="end">
            {String(m).replace(".", ",")}
          </text>
        </g>
      ))}
      {tramos(franja).map((t) => (
        <g key={t[0].hora}>
          <polygon
            points={`${linea(t.map((h) => ({ hora: h.hora, v: h.alto })))} ${linea(t.map((h) => ({ hora: h.hora, v: h.bajo })).reverse())}`}
            fill={COLOR.habitual}
            opacity={0.16}
          />
          <polyline points={linea(t.map((h) => ({ hora: h.hora, v: h.medio })))} fill="none" stroke={COLOR.habitual} strokeWidth={1.3} strokeDasharray="4 3" />
        </g>
      ))}
      {tramos(horas).map((t) => (
        <polyline key={t[0].hora} points={linea(t.map((h) => ({ hora: h.hora, v: h.dpv })))} fill="none" stroke={COLOR.dpv} strokeWidth={2} strokeLinejoin="round" />
      ))}
      {ultima ? <circle cx={x(ultima.hora)} cy={y(ultima.dpv)} r={3.5} fill={COLOR.dpv} /> : null}
      {normal.map((h, hora) => {
        const p = horas.find((k) => k.hora === hora);
        if (!h && !p) return null;
        return (
          <rect key={hora} x={x(hora) - PASO / 2} y={0} width={PASO} height={PISO} fill="transparent">
            <title>
              {`${hora} h${p ? `: ${num(p.dpv, 2)} kPa` : ""}${h ? `. Habitual ${num(h.medio, 2)} (${num(h.bajo, 2)} a ${num(h.alto, 2)}), ${h.n} días` : ""}`}
            </title>
          </rect>
        );
      })}
      <EjeHoras />
    </svg>
  );
}

function BarrasDeltaT({ horas, cual }: { horas: HoraAire[]; cual: string }) {
  const tope = Math.max(10, ...horas.map((h) => h.deltaT)) * 1.04;
  const y = (v: number) => PISO - (Math.max(0, v) / tope) * (PISO - 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full max-w-[400px]" role="img" aria-label={`Delta T de ${cual} por hora y el rango adecuado, de ${DELTA_T.min} a ${DELTA_T.max} °C`}>
      <rect x={IZQ} width={W - IZQ - 4} y={y(DELTA_T.max)} height={y(DELTA_T.min) - y(DELTA_T.max)} fill={COLOR.bien} opacity={0.12} />
      {[DELTA_T.min, DELTA_T.max].map((v) => (
        <text key={v} x={IZQ - 6} y={y(v) + 4} fontSize={11} fill={COLOR.ejes} textAnchor="end">
          {v}
        </text>
      ))}
      <line x1={IZQ} x2={W - 4} y1={PISO} y2={PISO} stroke={COLOR.fuera} />
      {horas.map((h) => (
        <rect
          key={h.hora}
          x={x(h.hora) - PASO / 2 + 1}
          width={PASO - 2}
          y={y(h.deltaT)}
          height={PISO - y(h.deltaT)}
          rx={1.5}
          fill={estadoDeltaT(h.deltaT).nivel === "bien" ? COLOR.bien : COLOR.fuera}
        >
          <title>{`${h.hora} h: ${num(h.deltaT)} °C`}</title>
        </rect>
      ))}
      <EjeHoras />
    </svg>
  );
}

function Leyenda({ color, tenue, children }: { color: string; tenue?: boolean; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: color, opacity: tenue ? 0.35 : 1 }} />
      {children}
    </span>
  );
}

function SinHoras({ cargando }: { cargando: boolean }) {
  return <p className="text-[13px] text-texto-2">{cargando ? "Leyendo las últimas horas…" : "No se pudieron leer las últimas horas."}</p>;
}

/** Hoja mojada probable: cómo está ahora, las horas de las últimas 24 y cuándo fue la última vez. */
function TarjetaHoja({ a, aire }: { a: LecturaAire; aire: ReturnType<typeof useAireReciente> }) {
  const puntos = aire.datos?.puntos;
  const m = useMemo(() => (puntos ? hojaMojada(puntos, Date.parse(a.t)) : null), [puntos, a.t]);
  const mojada = a.qc_flags?.length ? null : cercaDelRocio(a.air_temp, a.humidity);
  const u = m?.ultimo ?? null;
  // Un equipo nuevo o con cortes no tiene 30 días: se dice con cuántos se contó.
  const diasConDatos = Math.max(1, Math.round((m?.conDatos30 ?? 0) / 24));
  const ventana = diasConDatos >= DIAS_HABITUAL * 0.9 ? `en los últimos ${DIAS_HABITUAL} días` : `en ${diasConDatos} ${diasConDatos === 1 ? "día" : "días"} con datos`;
  return (
    <Tarjeta
      icono={Leaf}
      titulo={
        <ConAyuda que="hoja mojada" texto={AYUDA.hojaMojada}>
          Hoja mojada
        </ConAyuda>
      }
    >
      <div className="flex items-center gap-4">
        <DibujoHoja mojada={!!mojada} />
        <div className="min-w-0">
          {m && !aire.fallo ? (
            <p className="text-[22px] leading-tight font-semibold text-tinta">
              {m.en24} h <span className="text-sm font-normal text-texto-2">en las últimas 24 h</span>
            </p>
          ) : (
            <SinHoras cargando={aire.cargando} />
          )}
          <p className="mt-0.5 text-[13px] text-texto-2">
            {mojada == null ? "Lectura dudosa: no se interpreta" : mojada ? "Ahora, probablemente mojada" : "Ahora, probablemente seca"}
            {m && m.conDatos24 < 22 ? ` · con ${m.conDatos24} h de datos` : ""}
          </p>
        </div>
      </div>
      {m && !aire.fallo ? (
        <p className="mt-3 border-t border-separador pt-2.5 text-[13px] text-texto-2">
          {u ? (
            <>
              {u.enCurso && mojada ? "Lleva" : `Última vez: ${fechaCorta(diaYHora(u.inicio).dia)},`} {u.horas} h{u.horas === 1 ? "" : " seguidas"}
              <span className="block text-xs text-texto-3">
                {m.en30} h {ventana}
              </span>
            </>
          ) : (
            `Sin horas de hoja mojada ${ventana}`
          )}
        </p>
      ) : null}
    </Tarjeta>
  );
}

/** Las tarjetas DPV, Hoja mojada y Pulverización. */
export function TarjetasAire({ a, campo, aire }: { a: LecturaAire; campo: string | null; aire: ReturnType<typeof useAireReciente> }) {
  const puntos = aire.datos?.puntos;
  const { dia, hora } = diaYHora(a.t);
  const { horas, normal } = useMemo(
    () => ({ horas: horasDelDia(puntos ?? [], dia), normal: habitual(puntos ?? [], dia) }),
    [puntos, dia],
  );
  const cual = dia === hoyArgentina() ? "hoy" : `el ${fechaCorta(dia)}`;
  const rotulo = dia === hoyArgentina() ? "Hoy" : fechaCorta(dia);
  const listo = !!puntos && !aire.fallo;
  // Una lectura marcada como dudosa se muestra, pero no se interpreta.
  const dudosa = !!a.qc_flags?.length;
  const dt = deltaT(a.air_temp, a.humidity);
  const comparacion = a.dpv != null && !dudosa ? compararDpv(a.dpv, normal[hora]) : null;
  const conHabitual = normal.some(Boolean);
  return (
    <>
      {a.dpv != null ? (
        <Tarjeta
          icono={Gauge}
          titulo={
            <ConAyuda que="DPV" texto={AYUDA.dpv}>
              Demanda de agua del aire
            </ConAyuda>
          }
        >
          <p className="text-[22px] leading-tight font-semibold text-tinta">
            {num(a.dpv, 2)} <span className="text-sm font-normal text-texto-2">kPa de DPV</span>
          </p>
          <p className="mt-0.5 mb-2 min-h-5 text-[13px] text-texto-2">{dudosa ? "Lectura dudosa: no se compara" : (comparacion?.texto ?? "")}</p>
          {listo ? (
            <>
              <CurvaDpv horas={horas} normal={normal} cual={cual} />
              <p className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-0.5 text-xs text-texto-3">
                <Leyenda color={COLOR.dpv}>{rotulo}</Leyenda>
                {conHabitual ? (
                  <Leyenda color={COLOR.habitual} tenue>
                    Habitual a cada hora (30 días)
                  </Leyenda>
                ) : (
                  <span>Lo habitual se muestra con {MIN_DIAS_HABITUAL} días de datos.</span>
                )}
              </p>
            </>
          ) : (
            <SinHoras cargando={aire.cargando} />
          )}
        </Tarjeta>
      ) : null}
      {dt != null ? <TarjetaHoja a={a} aire={aire} /> : null}
      {dt != null ? (
        <Tarjeta
          icono={Mochila}
          titulo={
            <ConAyuda que="Delta T" texto={AYUDA.deltaT}>
              Condición para pulverizar
            </ConAyuda>
          }
        >
          <p className="text-[22px] leading-tight font-semibold text-tinta">
            {num(dt)} <span className="text-sm font-normal text-texto-2">°C de Delta T</span>
          </p>
          <p className="mt-0.5 mb-2 text-[13px] text-texto-2">{dudosa ? "Lectura dudosa: no se interpreta" : estadoDeltaT(dt).texto}</p>
          {listo ? (
            <>
              <BarrasDeltaT horas={horas} cual={cual} />
              <p className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-0.5 text-xs text-texto-3">
                <Leyenda color={COLOR.bien}>{`Adecuado (${DELTA_T.min} a ${DELTA_T.max} °C)`}</Leyenda>
                <Leyenda color={COLOR.fuera}>Fuera de rango</Leyenda>
              </p>
            </>
          ) : (
            <SinHoras cargando={aire.cargando} />
          )}
          <p className="mt-2 text-xs text-texto-3">
            Este equipo no mide viento ni lluvia.{" "}
            {campo ? (
              <>
                Miralos en el <Link to={`/campo/${campo}`}>pronóstico del campo</Link>.
              </>
            ) : null}
          </p>
        </Tarjeta>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------- el período, por día y hora

/** Escala fija de 0 a 5 kPa: el mismo color es el mismo DPV en cualquier sitio y período. */
const TOPE = 5;
const opacidad = (v: number) => Math.min(1, Math.max(0.07, v / TOPE));

type Celda = { fila: FilaCuadro; i: number };

export function CuadroAire({ serie, intervalo, desde, hasta }: { serie: PuntoAire[]; intervalo: number; desde: number; hasta: number }) {
  const cuadro = useMemo(() => cuadroDpv(serie, intervalo), [serie, intervalo]);
  const [senalada, setElegida] = useState<Celda | null>(null);
  if (!cuadro) return null;
  const { pasoH, filas } = cuadro;
  // Al cambiar de período, la celda señalada antes ya no está en el cuadro.
  const elegida = senalada && filas.includes(senalada.fila) ? senalada : null;
  const alto = filas.length <= 10 ? 24 : 15;
  const n = 24 / pasoH;
  /** Las horas de antes o después del período, y la que está en curso, no se dibujan: no son un hueco en los datos. */
  const fueraDelPeriodo = (dia: string, i: number) => {
    const t = Date.parse(`${dia}T00:00:00-03:00`) + i * pasoH * 3600e3;
    return t + pasoH * 3600e3 > hasta || t < desde;
  };
  const hora = (i: number) => (pasoH === 1 ? `${i} h` : `${i * pasoH} a ${(i + 1) * pasoH} h`);
  const vacias = filas.some((f) => f.celdas.some((v, i) => v == null && !fueraDelPeriodo(f.dia, i)));
  const sobre = (e: PointerEvent<HTMLElement>) => {
    const c = (e.target as HTMLElement).dataset;
    const fila = c.f != null ? filas[Number(c.f)] : null;
    setElegida(fila ? { fila, i: Number(c.i) } : null);
  };
  let maxima: { fila: FilaCuadro; i: number; v: number } | null = null;
  for (const fila of filas) fila.celdas.forEach((v, i) => v != null && (!maxima || v > maxima.v) && (maxima = { fila, i, v }));
  const m = maxima as { fila: FilaCuadro; i: number; v: number } | null;
  const ve = elegida ? elegida.fila.celdas[elegida.i] : null;
  return (
    <Tarjeta>
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-tinta">
            <ConAyuda que="DPV" texto={AYUDA.dpv}>
              DPV por día y hora
            </ConAyuda>
          </h3>
          <span className="text-xs text-texto-3">
            {elegida
              ? `${fechaCorta(elegida.fila.dia)}, ${hora(elegida.i)}: ${ve == null ? "sin datos" : `${num(ve, 2)} kPa`}`
              : m
                ? `Máximo: ${num(m.v, 2)} kPa, ${fechaCorta(m.fila.dia)}, ${hora(m.i)}`
                : ""}
          </span>
        </div>
        <div
          role="img"
          aria-label={`DPV por día y hora, ${filas.length} días.${m ? ` Máximo ${num(m.v, 2)} kPa el ${fechaCorta(m.fila.dia)}, ${hora(m.i)}.` : ""}`}
          onPointerMove={sobre}
          onPointerDown={sobre}
          onPointerLeave={() => setElegida(null)}
          className="grid gap-px text-[11px] text-texto-3 sm:gap-0.5"
          style={{ gridTemplateColumns: `38px repeat(${n}, minmax(0, 1fr))` }}
        >
          {filas.map((f, k) => [
            <span key={`${f.dia}r`} className="flex items-center justify-end pr-1.5 leading-none tabular-nums" style={{ height: alto }}>
              {fechaCorta(f.dia)}
            </span>,
            ...f.celdas.map((v, i) =>
              v == null && fueraDelPeriodo(f.dia, i) ? (
                <span key={`${f.dia}${i}`} />
              ) : (
                <span
                  key={`${f.dia}${i}`}
                  data-f={k}
                  data-i={i}
                  className={`rounded-[2px] ${v == null ? "border border-dashed border-linea" : ""} ${elegida?.fila === f && elegida.i === i ? "outline-2 outline-tinta" : ""}`}
                  style={v == null ? undefined : { background: COLOR.dpv, opacity: opacidad(v) }}
                />
              ),
            ),
          ])}
          <span />
          {Array.from({ length: n }, (_, i) => (
            <span key={i} className="overflow-visible text-center whitespace-nowrap">
              {(i * pasoH) % 6 === 0 ? `${i * pasoH} h` : ""}
            </span>
          ))}
        </div>
        <p className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-xs text-texto-3">
          <span className="inline-flex items-center gap-1.5">
            0
            <span aria-hidden className="flex gap-px">
              {[0.5, 1, 2, 3, 4, 5].map((v) => (
                <span key={v} className="h-2.5 w-4 rounded-[2px]" style={{ background: COLOR.dpv, opacity: opacidad(v) }} />
              ))}
            </span>
            5 kPa o más
          </span>
          {vacias ? (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-4 rounded-[2px] border border-dashed border-linea" />
              Sin datos
            </span>
          ) : null}
        </p>
      </div>
    </Tarjeta>
  );
}
