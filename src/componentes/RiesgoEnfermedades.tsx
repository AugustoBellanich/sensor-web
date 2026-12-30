// Riesgo de enfermedades de un sitio con aire (D-197): períodos de hoja mojada probable de los últimos 30 días y, si el
// lote es de pecán y es la temporada, las horas de sarna. Orientativo: no dice si aplicar. Cuentas en datos/aire.ts.
import { Leaf } from "lucide-react";
import { useCallback, useMemo } from "react";

import { ConAyuda } from "@/componentes/Ayuda";
import type { useAireReciente } from "@/componentes/PanelAire";
import { Tarjeta } from "@/componentes/ui";
import { num } from "@/datos/agro";
import {
  DIAS_HABITUAL,
  diaYHora,
  hojaMojada,
  horasSarna,
  masLargos,
  SARNA_PECAN,
  temporadaSarna,
  textoSarna,
  type HojaMojada,
  type PeriodoMojado,
} from "@/datos/aire";
import { cultivosDelSitio } from "@/datos/lotes";
import { AYUDA } from "@/datos/textos";
import { useConsulta } from "@/datos/useConsulta";

const AZUL = "#0284c7";
const FUENTE_SARNA = "https://content.prod.mesonet.org/learn/ag/tools_documentation/pecan-scab-advisor-202306-tagged.pdf";
/** Cuántos períodos se nombran, los más largos: los demás se ven en las barras. */
const MAX_PERIODOS = 4;

const fechaCorta = (dia: string) => `${Number(dia.slice(8, 10))}/${Number(dia.slice(5, 7))}`;

/** "2/12, 18 a 3 h"; con más de un día, "13/12, 19 h al 15/12, 10 h". La hora final es el cierre de la última hora mojada. */
function tramo(p: PeriodoMojado): string {
  const a = diaYHora(p.inicio);
  const b = diaYHora(p.inicio + p.horas * 3600e3);
  if (p.horas > 24) return `${fechaCorta(a.dia)}, ${a.hora} h al ${fechaCorta(b.dia)}, ${b.hora} h`;
  return `${fechaCorta(a.dia)}, ${a.hora} a ${b.hora} h`;
}

function BarrasPorDia({ porDia }: { porDia: HojaMojada["porDia"] }) {
  const W = 300;
  const PISO = 58;
  const paso = W / porDia.length;
  const max = Math.max(...porDia.map((d) => d.horas ?? 0));
  const tope = Math.max(6, max);
  // Con muchos días mojados los números se encimarían: queda solo el mayor.
  const todos = porDia.filter((d) => d.horas).length <= 8;
  const primero = porDia.findIndex((d) => d.horas === max);
  return (
    <svg viewBox={`0 0 ${W} 76`} className="block w-full max-w-[400px]" role="img" aria-label={`Horas de hoja mojada probable por día, últimos ${porDia.length} días`}>
      <line x1={0} x2={W} y1={PISO} y2={PISO} stroke="#94a3b8" />
      {porDia.map((d, i) => {
        const h = d.horas ? (d.horas / tope) * (PISO - 14) : 0;
        return (
          <g key={d.dia}>
            <rect x={i * paso} y={0} width={paso} height={PISO} fill={d.horas == null ? "#f1f5f9" : "transparent"}>
              <title>{`${fechaCorta(d.dia)}: ${d.horas == null ? "sin datos" : `${d.horas} h`}`}</title>
            </rect>
            {h ? (
              <>
                <rect x={i * paso + 1} y={PISO - h} width={paso - 2} height={h} rx={1.5} fill={AZUL} pointerEvents="none" />
                {todos || i === primero ? (
                  <text x={Math.max(6, Math.min(W - 6, (i + 0.5) * paso))} y={PISO - h - 3} fontSize={10} fill="#64748b" textAnchor="middle">
                    {d.horas}
                  </text>
                ) : null}
              </>
            ) : null}
          </g>
        );
      })}
      {[0, 10, 20, porDia.length - 1].map((i, k, l) => (
        <text key={i} x={k === 0 ? 0 : k === l.length - 1 ? W : (i + 0.5) * paso} y={73} fontSize={11} fill="#64748b" textAnchor={k === 0 ? "start" : k === l.length - 1 ? "end" : "middle"}>
          {fechaCorta(porDia[i].dia)}
        </text>
      ))}
    </svg>
  );
}

function SarnaPecan({ horas, conDatos }: { horas: number; conDatos: number }) {
  const total = SARNA_PECAN.dias * 24;
  const tope = SARNA_PECAN.umbrales[2] * 1.15;
  const por = (h: number) => `${Math.min(100, (h / tope) * 100)}%`;
  return (
    <div className="mt-3.5 border-t border-separador pt-3">
      <div className="flex items-start justify-between gap-3 text-[13px]">
        <span className="font-medium text-tinta">
          <ConAyuda que="horas de sarna" texto={AYUDA.sarnaPecan}>
            Sarna del pecán
          </ConAyuda>
        </span>
        <span className="text-right text-tinta">
          {horas} h en {SARNA_PECAN.dias} días
          {conDatos < total * 0.9 ? (
            <span className="block text-xs text-texto-3">
              con {conDatos} de {total} h de datos
            </span>
          ) : null}
        </span>
      </div>
      <div aria-hidden className="relative mt-2 h-1.5 rounded-full bg-[#e2e8f0]">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: por(horas), background: AZUL }} />
        {SARNA_PECAN.umbrales.map((u) => (
          <span key={u} className="absolute -top-0.5 h-2.5 w-0.5 bg-[#64748b]" style={{ left: por(u) }} />
        ))}
      </div>
      <div aria-hidden className="relative mt-1 h-4 text-[11px] text-texto-3">
        {SARNA_PECAN.umbrales.map((u) => (
          <span key={u} className="absolute -translate-x-1/2" style={{ left: por(u) }}>
            {u}
          </span>
        ))}
      </div>
      <p className="mt-1 text-[13px] text-texto-2">{textoSarna(horas, conDatos)}</p>
      <p className="mt-1 text-xs text-texto-3">
        Orientativo:{" "}
        <a href={FUENTE_SARNA} target="_blank" rel="noreferrer">
          criterio de Oklahoma
        </a>
        , sin validar en la Argentina. No descuenta tratamientos.
      </p>
    </div>
  );
}

export function RiesgoEnfermedades({ sitio, ultima, aire }: { sitio: string; ultima: string; aire: ReturnType<typeof useAireReciente> }) {
  const puntos = aire.datos?.puntos;
  const { dia } = diaYHora(ultima);
  const cultivos = useConsulta(
    useCallback(() => cultivosDelSitio(sitio, dia), [sitio, dia]),
    `cultivos-sitio:${sitio}:${dia}`,
    60 * 60_000,
  );
  const esPecan = !!cultivos.datos?.codigos.includes("pecan") && temporadaSarna(dia);
  const { m, s } = useMemo(() => {
    const hasta = Date.parse(ultima);
    return puntos ? { m: hojaMojada(puntos, hasta), s: horasSarna(puntos, hasta) } : { m: null, s: null };
  }, [puntos, ultima]);
  if (!m?.conDatos || aire.fallo) return null;
  const ultimo = m.periodos[m.periodos.length - 1];
  const total = DIAS_HABITUAL * 24;
  return (
    <Tarjeta
      icono={Leaf}
      titulo={
        <ConAyuda que="hoja mojada" texto={AYUDA.hojaMojada}>
          Riesgo de enfermedades
        </ConAyuda>
      }
    >
      <p className="text-[22px] leading-tight font-semibold text-tinta">
        {m.horas} h <span className="text-sm font-normal text-texto-2">de hoja mojada probable</span>
      </p>
      <p className="mt-0.5 mb-2 text-[13px] text-texto-2">
        {`En los últimos ${DIAS_HABITUAL} días`}
        {m.conDatos < total * 0.9 ? `, con ${num(m.conDatos / 24, 0)} días de datos` : ""}
        {ultimo?.enCurso ? <span className="block font-medium text-tinta">Probablemente mojada ahora: {ultimo.horas} h seguidas</span> : null}
      </p>
      {m.horas ? (
        <>
          <BarrasPorDia porDia={m.porDia} />
          <table className="mt-2 w-full text-[13px]">
            <thead>
              <tr className="text-left text-xs text-texto-3">
                <th className="font-normal">{m.periodos.length > MAX_PERIODOS ? "Períodos más largos" : "Período"}</th>
                <th className="text-right font-normal">Seguidas</th>
                <th className="text-right font-normal">Temp. media</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {masLargos(m.periodos, MAX_PERIODOS).map((p) => (
                <tr key={p.inicio} className="border-t border-separador">
                  <td className="py-1 text-tinta">{tramo(p)}</td>
                  <td className="py-1 text-right text-tinta">{p.horas} h</td>
                  <td className="py-1 text-right text-tinta">{num(p.temp)} °C</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {esPecan && s ? <SarnaPecan {...s} /> : null}
      <p className="mt-2 text-xs text-texto-3">No cuenta la lluvia ni el riego, que también mojan la hoja.</p>
    </Tarjeta>
  );
}
