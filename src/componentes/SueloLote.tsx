// Suelo de un lote (D-106): el perfil de cada sitio, uno al lado del otro y a la misma escala, sin promediar. Sirve para ver
// si los sitios se parecen y caracterizan el lote, y hasta dónde está húmedo en cada uno. El detalle, en el suelo del sitio.
import { Layers } from "lucide-react";
import { useCallback, useId } from "react";
import { Link } from "react-router";

import { ConAyuda } from "@/componentes/Ayuda";
import { Granos } from "@/componentes/Granos";
import { Tarjeta } from "@/componentes/ui";
import { useAncho } from "@/componentes/useAncho";
import type { SitioCampo } from "@/datos/campos";
import { estadoDeMarcas } from "@/datos/calibracion";
import { infoSitio } from "@/datos/series";
import { COLOR_SONDA, humedadDeSondas, type HumedadSonda } from "@/datos/sondas";
import { numeroSuelo, sueloLote, textoCapa, type Capa, type SueloDeLote } from "@/datos/suelo";
import { AYUDA } from "@/datos/textos";
import { colorCapa, composicion, textoSobre, variante } from "@/datos/textura";
import { useConsulta } from "@/datos/useConsulta";

type Perfil = SueloDeLote[number] & {
  humedad: Partial<Record<number, HumedadSonda>>;
  /** Alguna sonda usa la curva estándar: no está calibrada para el suelo del sitio. */
  estandar: boolean;
};

/** Perfiles del lote con la última humedad de cada sonda. Un sitio sin perfil ni sondas (uno de aire) no tiene suelo que mostrar. */
async function perfiles(lote: string, conSondas: string[]): Promise<{ perfiles: Perfil[]; error: string | null }> {
  const [suelo, ...infos] = await Promise.all([sueloLote(lote), ...conSondas.map((id) => infoSitio(id))]);
  return {
    error: suelo.error,
    perfiles: suelo.sitios
      .filter((s) => s.description || conSondas.includes(s.site_id))
      .map((s) => {
        const ultima = infos[conSondas.indexOf(s.site_id)]?.info?.last_b01;
        const humedad = humedadDeSondas(ultima);
        return { ...s, humedad, estandar: Object.keys(humedad).some((i) => estadoDeMarcas(ultima?.qc_flags, Number(i)) === "estandar") };
      }),
  };
}

const Y0 = 18; // superficie
const ALTO = 200;
const REGLA = 30;
const SEPARA = 20;
const MINIMO = 122; // ancho de un perfil para que entren la capa y las sondas
const COMODO = 170; // desde acá, la textura va escrita en la capa; más angosto, debajo del dibujo

export function SueloLote({ lote, sitios, puedeEditar }: { lote: string; sitios: SitioCampo[]; puedeEditar: boolean }) {
  const conSondas = sitios
    .filter((s) => s.device?.type === "B01")
    .map((s) => s.id)
    .join(",");
  const c = useConsulta(useCallback(() => perfiles(lote, conSondas ? conSondas.split(",") : []), [lote, conSondas]));
  const [caja, ancho] = useAncho();
  const todos = c.datos?.perfiles ?? [];
  if (c.error || c.datos?.error || !todos.length) return null;
  // Sin capas ni profundidades no hay nada que ubicar en un dibujo: van los valores y el dato que falta.
  const lista = todos.filter((p) => p.description?.layers.length || p.depths.some((d) => d != null));
  const sinUbicar = todos.filter((p) => !lista.includes(p));

  const fondo = Math.max(60, ...lista.flatMap((p) => [...(p.description?.layers ?? []).map((x) => x.bottom_cm), ...p.depths.map((d) => (d ?? 0) + 10)]));
  const maximo = Math.ceil(fondo / 20) * 20;
  const y = (cm: number) => Y0 + (cm / maximo) * ALTO;
  const w = Math.min(280, Math.max(MINIMO, Math.floor((ancho - REGLA - SEPARA * (lista.length - 1)) / lista.length)));
  const generico = lista.some((p) => p.description?.layers.some((x, i) => !colorCapa(x, i).medido));

  return (
    <Tarjeta
      titulo={
        <ConAyuda que="el suelo del lote" texto={AYUDA.sueloLote}>
          Suelo
        </ConAyuda>
      }
      icono={Layers}
    >
      {lista.length ? (
        <div ref={caja} className="overflow-x-auto">
          {ancho > 0 ? (
            <div className="flex w-max items-end" style={{ gap: SEPARA }}>
              {lista.map((p, i) => (
                <div key={p.site_id} className="flex items-start self-start">
                  {i === 0 ? <Regla maximo={maximo} y={y} /> : null}
                  <div className="flex flex-col gap-1" style={{ width: w }}>
                    <Link to={`/sitio/${p.site_id}/suelo`} className="truncate text-[13.5px] leading-5 font-medium text-tinta no-underline hover:underline" title={p.name}>
                      {p.name}
                    </Link>
                    <DibujoPerfil perfil={p} ancho={w} y={y} />
                    <Detalle perfil={p} puedeEditar={puedeEditar} conTextura={w < COMODO} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ height: Y0 + ALTO + 30 }} />
          )}
        </div>
      ) : null}
      {sinUbicar.map((p) => (
        <SinUbicar key={p.site_id} perfil={p} puedeEditar={puedeEditar} />
      ))}
      {todos.some((p) => p.estandar) ? <p className="mt-2 text-[13px] text-texto-2">Humedad con la curva estándar, sin calibrar para este suelo.</p> : null}
      {generico ? <p className="mt-2 text-xs text-texto-3">Color ilustrativo donde no hay Munsell cargado.</p> : null}
    </Tarjeta>
  );
}

/** Un sitio al que le faltan las capas y la profundidad de las sondas: la última humedad de cada una y qué cargar. */
function SinUbicar({ perfil: p, puedeEditar }: { perfil: Perfil; puedeEditar: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-separador py-2.5 first:border-t-0 first:pt-0">
      <Link to={`/sitio/${p.site_id}/suelo`} className="text-[13.5px] leading-5 font-medium text-tinta no-underline hover:underline">
        {p.name}
      </Link>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
        {[1, 2, 3].map((i) =>
          p.humedad[i] ? (
            <span key={i}>
              <span className="font-semibold" style={{ color: COLOR_SONDA[i - 1] }}>
                S{i}
              </span>{" "}
              <span className="font-semibold text-tinta">{numeroSuelo(p.humedad[i].valor, 1)} %</span>
            </span>
          ) : null,
        )}
      </div>
      <p className="text-[13px] text-texto-2">
        Falta la profundidad de las sondas.{" "}
        {puedeEditar ? (
          <Link to={`/sitio/${p.site_id}/calibracion`} className="font-medium text-acento-oscuro no-underline hover:underline">
            Cargarla
          </Link>
        ) : null}
      </p>
    </div>
  );
}

function Regla({ maximo, y }: { maximo: number; y: (cm: number) => number }) {
  return (
    // Baja lo que ocupa el nombre del sitio (20 px y 4 de separación), para quedar a la altura del dibujo.
    <svg width={REGLA} height={Y0 + ALTO + 8} className="mt-6 shrink-0" aria-hidden>
      <text x={18} y={8} fontSize={10.5} fill="var(--color-texto-3)" textAnchor="end">
        cm
      </text>
      {Array.from({ length: maximo / 10 + 1 }, (_, i) => i * 10).map((m) => (
        <g key={m}>
          <line x1={m % 20 ? 25 : 21} x2={28} y1={y(m)} y2={y(m)} stroke="var(--t-94a3b8)" />
          {m % 20 === 0 ? (
            <text x={18} y={y(m) + 4} fontSize={11} fill="var(--color-texto-3)" textAnchor="end">
              {m}
            </text>
          ) : null}
        </g>
      ))}
    </svg>
  );
}

const DX = 10; // cara del costado
const DY = -6;
const ETIQUETA = 74; // de la sonda, a la derecha

function DibujoPerfil({ perfil: p, ancho, y }: { perfil: Perfil; ancho: number; y: (cm: number) => number }) {
  const id = useId();
  const capas = p.description?.layers ?? [];
  const f = ancho - ETIQUETA - DX - 6; // ancho del frente
  const vara = Math.min(22, f - 12); // la sonda, clavada en el frente
  const base = y(capas.length ? Math.max(...capas.map((c) => c.bottom_cm)) : 0);
  const sondas = p.depths.flatMap((d, i) => (d == null ? [] : [{ i: i + 1, d, h: p.humedad[i + 1] }]));
  return (
    <svg
      width={ancho}
      height={Y0 + ALTO + 8}
      className="block"
      role="img"
      aria-label={`Perfil de ${p.name}: ${capas.length ? capas.map((c) => `${textoCapa(c)} ${c.texture_class ?? "sin textura"}`).join(", ") : "sin describir"}${sondas.length ? `. Sondas: ${sondas.map((s) => `${numeroSuelo(s.d, 0)} cm${s.h ? `, ${numeroSuelo(s.h.valor, 1)} ${s.h.unidad}` : ""}`).join("; ")}` : ""}`}
    >
      {capas.length ? (
        <>
          <polygon points={`0,${Y0} ${f},${Y0} ${f + DX},${Y0 + DY} ${DX},${Y0 + DY}`} fill={variante(colorCapa(capas[0]!, 0).color, 10)} />
          {Array.from({ length: Math.floor((f - 8) / 20) }, (_, g) => (
            <path
              key={g}
              d={`M${10 + g * 20} ${Y0 - 3 + (g % 2)}l-2-5m5 5l1-6m2 6l3-4`}
              stroke="#7d9a3e"
              strokeWidth={1.4}
              strokeLinecap="round"
              fill="none"
            />
          ))}
          {capas.map((c, i) => (
            <CapaDelSitio key={c.id ?? i} capa={c} i={i} a={y(c.top_cm)} b={y(c.bottom_cm)} f={f} conTextura={ancho >= COMODO} recorte={`${id}-${i}`} />
          ))}
        </>
      ) : (
        <>
          <rect x={0.5} y={Y0} width={f} height={ALTO} fill="none" stroke="var(--t-94a3b8)" strokeDasharray="4 4" />
          {f > 84 ? (
            <text x={f / 2} y={Y0 + 18} fontSize={11} fill="var(--color-texto-3)" textAnchor="middle">
              Sin describir
            </text>
          ) : null}
        </>
      )}

      {sondas.map((s) => {
        const yy = y(s.d);
        const color = COLOR_SONDA[s.i - 1]!;
        const x0 = f + DX + 6;
        return (
          <g key={s.i}>
            <title>{`Sonda ${s.i} a ${numeroSuelo(s.d, 0)} cm`}</title>
            <rect x={f - vara} y={yy - 3} width={vara} height={6} rx={3} fill="#ffffff" stroke={capas.length ? "none" : "var(--t-94a3b8)"} />
            <rect x={f - vara} y={yy - 3} width={8} height={6} rx={3} fill={color} />
            <line x1={f} x2={x0} y1={yy} y2={yy} stroke={color} strokeWidth={1.2} strokeDasharray="2 2" />
            <rect x={x0} y={yy - 11} width={s.h ? ETIQUETA - 2 : 36} height={22} rx={11} fill="var(--color-tarjeta)" stroke={color} strokeWidth={1.2} />
            <text x={x0 + 9} y={yy + 4} fontSize={11.5} fontWeight={600} fill={color}>
              S{s.i}
            </text>
            {s.h ? (
              <text x={x0 + ETIQUETA - 10} y={yy + 4} fontSize={11.5} fontWeight={600} fill="var(--color-tinta)" textAnchor="end">
                {numeroSuelo(s.h.valor, 1)} %
              </text>
            ) : null}
          </g>
        );
      })}
      {capas.length ? <line x1={0} x2={f} y1={base} y2={base} stroke="var(--t-94a3b8)" strokeOpacity={0.5} /> : null}
    </svg>
  );
}

function CapaDelSitio({ capa, i, a, b, f, conTextura, recorte }: { capa: Capa; i: number; a: number; b: number; f: number; conTextura: boolean; recorte: string }) {
  const { color } = colorCapa(capa, i);
  const tinta = textoSobre(color);
  // La textura, en los renglones que hagan falta; si la capa es muy fina no entra y queda en la página del sitio.
  const lineas = renglones(capa.texture_class ?? "Sin textura", f - 16);
  const entran = conTextura && b - a >= lineas.length * 14 + 6;
  return (
    <g>
      <title>{`${textoCapa(capa)}: ${capa.texture_class ?? "sin textura"}`}</title>
      <clipPath id={recorte}>
        <rect x={0} y={a} width={f} height={b - a} />
      </clipPath>
      <polygon points={`${f},${a} ${f + DX},${a + DY} ${f + DX},${b + DY} ${f},${b}`} fill={variante(color, -11)} />
      <rect x={0} y={a} width={f} height={b - a} fill={color} />
      <g clipPath={`url(#${recorte})`}>
        <Granos capa={capa} i={i} a={a} b={b} f={composicion(capa)} x0={0} ancho={f} />
      </g>
      {i > 0 ? <line x1={0} x2={f} y1={a} y2={a} stroke="#ffffff" strokeOpacity={0.45} /> : null}
      {entran
        ? lineas.map((t, k) => (
            <text key={k} x={8} y={a + 16 + k * 14} fontSize={11.5} fontWeight={600} fill={tinta} fillOpacity={capa.texture_class ? 1 : 0.8}>
              {t}
            </text>
          ))
        : null}
    </g>
  );
}

function renglones(texto: string, ancho: number): string[] {
  const out: string[] = [];
  for (const palabra of texto.split(" ")) {
    const junto = out.length ? `${out.at(-1)} ${palabra}` : palabra;
    if (out.length && junto.length * 6.6 <= ancho) out[out.length - 1] = junto;
    else out.push(palabra);
  }
  return out;
}

/** Lo que el dibujo no muestra: densidad y laboratorio de cada capa. */
function Detalle({ perfil: p, puedeEditar, conTextura }: { perfil: Perfil; puedeEditar: boolean; conTextura: boolean }) {
  if (!p.description?.layers.length)
    return puedeEditar ? (
      <Link to={`/sitio/${p.site_id}/suelo`} className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline">
        Describir el perfil
      </Link>
    ) : conTextura ? (
      <span className="text-xs text-texto-3">Sin describir</span>
    ) : null;
  const varias = p.description.layers.length > 1;
  return (
    <div className="flex flex-col gap-1 text-xs text-texto-2">
      {p.description.layers.map((c, i) => {
        const datos = [
          conTextura ? (c.texture_class ?? "Sin textura") : null,
          c.bulk_density != null ? `${numeroSuelo(c.bulk_density, 2)} g/cm³` : null,
          c.organic_matter_pct != null ? `MO ${numeroSuelo(c.organic_matter_pct, 1)} %` : null,
          c.ph != null ? `pH ${numeroSuelo(c.ph, 1)}` : null,
          c.ec_ds_m != null ? `CE ${numeroSuelo(c.ec_ds_m, 2)} dS/m` : null,
        ].filter(Boolean);
        return datos.length ? (
          <span key={c.id ?? i}>
            {varias ? <span className="text-texto-3">{textoCapa(c)}: </span> : null}
            {datos.map((d) => d!.replaceAll(" ", "\u00a0")).join(", ")}
          </span>
        ) : null;
      })}
    </div>
  );
}
