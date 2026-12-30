// Cultivos del campo en un anillo doble: adentro el grupo (con el ícono y el color de siempre, D-54), afuera sus
// cultivos, en proporción a la superficie. Al lado, la lista con hectáreas y porcentaje: lo que no entra en el
// dibujo se lee ahí, y el color nunca va solo. Pasar por un sector o una fila lo destaca y lo muestra en el centro;
// elegirlo lo deja fijo y, en la página del campo, muestra en el mapa solo sus lotes.
import { useMemo, useState } from "react";

import { GRUPOS_CULTIVO, IconoCultivo } from "@/componentes/IconoCultivo";
import { aclarar, armarAnillo, lugarRotulo, SIN_CULTIVO, textoParte, tintaSobre, trazoSector, type GrupoDelAnillo } from "@/datos/anillo";
import { textoHa } from "@/datos/campos";
import { useOscuro } from "@/tema/tema";
import { hexTono } from "@/tema/tono";
import type { ResumenCampo } from "@/datos/lotes";

const R = [66, 98, 152] as const;
const LETRA = 11;
/** Ancho aproximado de un texto en IBM Plex Sans seminegrita. */
const ancho = (t: string) => t.length * LETRA * 0.57;
const lotes = (n: number) => (n === 1 ? "1 lote" : `${n} lotes`);

const colorGrupo = (g: string, oscuro: boolean) => hexTono(g === SIN_CULTIVO ? "#e2e8f0" : (GRUPOS_CULTIVO[g] ?? GRUPOS_CULTIVO.Otros).color, oscuro);
/** El relleno del grupo: en oscuro, apagado hacia el fondo; el tono pleno en una superficie grande encandila. */
const rellenoGrupo = (g: string, oscuro: boolean) => (oscuro ? aclarar(colorGrupo(g, true), 0.35, hexTono("#ffffff", true)) : colorGrupo(g, false));
/** Cada cultivo, un tono más cerca del fondo de la tarjeta que el anterior dentro de su grupo. */
const colorCultivo = (g: GrupoDelAnillo, i: number, oscuro: boolean) =>
  g.entero ? rellenoGrupo(g.nombre, oscuro) : aclarar(colorGrupo(g.nombre, oscuro), oscuro ? Math.min(0.6 + i * 0.12, 0.84) : Math.min(0.5 + i * 0.14, 0.82), hexTono("#ffffff", oscuro));

function Rotulo({ texto, sobre, r0, r1, desde, hasta }: { texto: string; sobre: string; r0: number; r1: number; desde: number; hasta: number }) {
  const l = lugarRotulo(r0, r1, desde, hasta, ancho(texto), LETRA);
  if (!l) return null;
  return (
    <text transform={`translate(${l.x} ${l.y}) rotate(${l.giro})`} textAnchor="middle" dominantBaseline="central" fontSize={LETRA} fontWeight={600} fill={tintaSobre(sobre)} pointerEvents="none">
      {texto}
    </text>
  );
}

export function AnilloCultivos({ cultivos, elegido: fijo, alElegir }: {
  cultivos: ResumenCampo["by_crop"];
  /** "grupo" o "grupo|cultivo". */
  elegido: string | null;
  alElegir: (clave: string | null) => void;
}) {
  const { grupos, total } = useMemo(() => armarAnillo(cultivos), [cultivos]);
  // Pasar por encima muestra; tocar deja fijo (en el teléfono no hay puntero).
  const [encima, setEncima] = useState<string | null>(null);
  const activo = encima ?? fijo;
  const oscuro = useOscuro();
  const [ga, ca] = activo?.split("|") ?? [];
  const elegido = grupos.find((g) => g.nombre === ga);
  const foco = elegido?.cultivos.find((c) => c.nombre === ca) ?? elegido;

  const eventos = (clave: string) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setEncima(clave),
    onPointerLeave: () => setEncima(null),
    onClick: () => alElegir(fijo === clave ? null : clave),
  });
  const apagado = (g: string, c?: string) => !!activo && (g !== ga || (!!ca && !!c && c !== ca));
  const conCultivo = grupos.filter((g) => g.nombre !== SIN_CULTIVO);

  return (
    <div>
      <p className="mb-2 flex flex-wrap items-baseline gap-x-2.5 text-xs font-bold tracking-wider text-texto uppercase">
        Cultivos
        <span className="font-normal tracking-normal text-texto-3 normal-case">Elegí uno para ver solo sus lotes en el mapa</span>
      </p>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        {total > 0 ? (
          <svg
            viewBox="-156 -156 312 312"
            role="img"
            aria-label={`Superficie por cultivo: ${grupos.map((g) => `${g.nombre} ${textoParte(g.parte)}`).join(", ")}`}
            className="mx-auto w-full max-w-[312px] shrink-0 sm:mx-0"
          >
            {grupos.map((g) => {
              const color = rellenoGrupo(g.nombre, oscuro);
              const Icono = (GRUPOS_CULTIVO[g.nombre] ?? GRUPOS_CULTIVO.Otros).icono;
              const icono = !g.entero ? lugarRotulo(R[0], R[1], g.desde, g.hasta, 16, 16) : null;
              return (
                <g key={g.nombre}>
                  <path
                    d={trazoSector(R[0], g.entero ? R[2] : R[1], g.desde, g.hasta)}
                    fill={color}
                    fillRule="evenodd"
                    stroke="var(--color-tarjeta)"
                    strokeWidth={2}
                    opacity={apagado(g.nombre) ? 0.3 : 1}
                    className="cursor-pointer transition-opacity"
                    {...eventos(g.nombre)}
                  />
                  {g.entero ? <Rotulo texto={g.nombre} sobre={color} r0={R[0]} r1={R[2]} desde={g.desde} hasta={g.hasta} /> : null}
                  {icono ? <Icono x={icono.x - 8} y={icono.y - 8} size={16} strokeWidth={2} color={oscuro ? tintaSobre(color) : "#ffffff"} pointerEvents="none" aria-hidden /> : null}
                  {g.entero
                    ? null
                    : g.cultivos.map((c, i) => (
                        <g key={c.nombre} opacity={apagado(g.nombre, c.nombre) ? 0.3 : 1} className="transition-opacity">
                          <path
                            d={trazoSector(R[1], R[2], c.desde, c.hasta)}
                            fill={colorCultivo(g, i, oscuro)}
                            fillRule="evenodd"
                            stroke="var(--color-tarjeta)"
                            strokeWidth={2}
                            className="cursor-pointer"
                            {...eventos(`${g.nombre}|${c.nombre}`)}
                          />
                          <Rotulo texto={c.nombre} sobre={colorCultivo(g, i, oscuro)} r0={R[1]} r1={R[2]} desde={c.desde} hasta={c.hasta} />
                        </g>
                      ))}
                </g>
              );
            })}
            <g textAnchor="middle" pointerEvents="none">
              <text y={-6} fontSize={20} fontWeight={600} fill="var(--color-tinta)">
                {foco ? textoParte(foco.parte) : textoHa(total)}
              </text>
              <text y={13} fontSize={LETRA} fill="var(--color-texto-2)">
                {foco ? textoHa(foco.area_ha) : lotes(grupos.reduce((s, g) => s + g.plots, 0))}
              </text>
              {foco ? (
                <text y={28} fontSize={LETRA} fill="var(--color-texto-3)">
                  {lotes(foco.plots)}
                </text>
              ) : conCultivo.length && conCultivo.length < grupos.length ? (
                <text y={28} fontSize={LETRA} fill="var(--color-texto-3)">
                  {textoParte(conCultivo.reduce((s, g) => s + g.parte, 0))} con cultivo
                </text>
              ) : null}
            </g>
          </svg>
        ) : null}
        <div className="min-w-[250px] flex-1 columns-[270px] gap-x-8 text-[13px]">
          {grupos.map((g) => (
            <div key={g.nombre} className="mb-2 break-inside-avoid border-t border-separador pt-1">
              <Fila clave={g.nombre} elegida={fijo === g.nombre} apagada={apagado(g.nombre)} eventos={eventos}>
                <IconoCultivo grupo={g.nombre === SIN_CULTIVO ? null : g.nombre} tamano={15} />
                <span className="min-w-0 flex-1 truncate font-medium text-tinta">{g.nombre}</span>
                {g.entero ? <span className="shrink-0 text-xs whitespace-nowrap text-texto-3">{lotes(g.plots)}</span> : null}
                <span className="w-[62px] shrink-0 text-right whitespace-nowrap text-tinta">{textoHa(g.area_ha)}</span>
                <span className="w-[40px] shrink-0 text-right whitespace-nowrap font-medium text-tinta">{textoParte(g.parte)}</span>
              </Fila>
              {g.entero
                ? null
                : g.cultivos.map((c, i) => (
                    <Fila key={c.nombre} clave={`${g.nombre}|${c.nombre}`} elegida={fijo === `${g.nombre}|${c.nombre}`} apagada={apagado(g.nombre, c.nombre)} eventos={eventos}>
                      <span className="ml-[3px] h-[9px] w-[9px] shrink-0 rounded-[2px]" style={{ background: colorCultivo(g, i, oscuro) }} aria-hidden />
                      <span className="ml-[3px] min-w-0 flex-1 truncate text-texto-2">{c.nombre}</span>
                      <span className="shrink-0 text-xs whitespace-nowrap text-texto-3">{lotes(c.plots)}</span>
                      <span className="w-[62px] shrink-0 text-right whitespace-nowrap text-texto-2">{textoHa(c.area_ha)}</span>
                      <span className="w-[40px] shrink-0 text-right whitespace-nowrap text-texto-2">{textoParte(c.parte)}</span>
                    </Fila>
                  ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Fila({ clave, apagada, elegida, eventos, children }: { clave: string; apagada: boolean; elegida: boolean; eventos: (c: string) => object; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={elegida}
      className={`flex w-full cursor-pointer items-center gap-2 rounded-md py-0.5 text-left transition-opacity ${apagada ? "opacity-40" : ""}`}
      {...eventos(clave)}
    >
      {children}
    </button>
  );
}
