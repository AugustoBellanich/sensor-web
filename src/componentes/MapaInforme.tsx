// Imagen satelital del informe con el perímetro, los lotes y los sitios encima (SVG, para imprimir).
import { useMemo } from "react";

import { COLOR_SITIO, type FamiliaSitio } from "@/datos/informeLugar";
import { desdeGeoJson, type PoligonoGeoJson, type Punto } from "@/datos/geo";
import { largoEscala, mapaFijo } from "@/datos/mapaFijo";
import { num } from "@/datos/informe";

export type MarcaMapa = { lat: number; lng: number; familia: FamiliaSitio; texto?: string };

const SOMBRA = "#0f172a";
/** Celeste del acento sobre oscuro: se distingue del verde y de la tierra. */
const RESALTE = "#38bdf8";

export function MapaInforme({ ancho, alto, encuadre, minimoM, perimetro, lotes = [], lote, nombre, marcas, etiqueta }: {
  ancho: number; alto: number; encuadre: Punto[]; minimoM?: number;
  perimetro?: PoligonoGeoJson | null; lotes?: PoligonoGeoJson[]; lote?: PoligonoGeoJson | null; nombre?: string;
  marcas: MarcaMapa[]; etiqueta: string;
}) {
  const mapa = useMemo(() => mapaFijo(encuadre, ancho, alto, 12, minimoM), [encuadre, ancho, alto, minimoM]);
  if (!mapa) return null;
  const camino = (g: PoligonoGeoJson) => `M${desdeGeoJson(g).map((p) => mapa.a(p).map((v) => v.toFixed(1)).join(" ")).join("L")}Z`;
  const metros = largoEscala(mapa.porMetro, ancho * 0.28);
  const barra = metros * mapa.porMetro;
  const puntosLote = desdeGeoJson(lote).map(mapa.a);
  const xs = puntosLote.map((p) => p[0]);
  const ys = puntosLote.map((p) => p[1]);
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className="mapa" role="img" aria-label={etiqueta}>
      <rect width={ancho} height={alto} fill="#475569" />
      {/* Medio punto de más en cada tesela: sin eso se ve una línea entre ellas al imprimir. */}
      {mapa.teselas.map((t) => <image key={t.url} href={t.url} x={t.x} y={t.y} width={t.lado + 0.5} height={t.lado + 0.5} preserveAspectRatio="none" />)}
      {perimetro ? (
        <>
          <path d={camino(perimetro)} fill="none" stroke={SOMBRA} strokeOpacity={0.55} strokeWidth={3.6} strokeLinejoin="round" />
          <path d={camino(perimetro)} fill="none" stroke="#fff" strokeWidth={1.8} strokeLinejoin="round" />
        </>
      ) : null}
      {lotes.map((l, i) => <path key={i} d={camino(l)} fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={0.8} strokeLinejoin="round" />)}
      {lote ? (
        <>
          <path d={camino(lote)} fill="none" stroke={SOMBRA} strokeOpacity={0.6} strokeWidth={4.4} strokeLinejoin="round" />
          <path d={camino(lote)} fill={RESALTE} fillOpacity={nombre ? 0.35 : 0} stroke={RESALTE} strokeWidth={2.2} strokeLinejoin="round" />
        </>
      ) : null}
      {marcas.map((m, i) => {
        const [x, y] = mapa.a({ latitude: m.lat, longitude: m.lng });
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={m.texto ? 8 : 3.2} fill={COLOR_SITIO[m.familia]} stroke="#fff" strokeWidth={m.texto ? 1.6 : 1} />
            {m.texto ? <text x={x} y={y + 3.6} textAnchor="middle" className="n">{m.texto}</text> : null}
          </g>
        );
      })}
      {nombre && lote ? <text x={Math.min(...xs) - 6} y={(Math.min(...ys) + Math.max(...ys)) / 2 + 3} textAnchor="end" className="r">{nombre}</text> : null}
      <path d={`M${ancho - 16} 12l4.5 12l-4.5 -3.2l-4.5 3.2z`} fill="#fff" stroke={SOMBRA} strokeWidth={0.6} />
      <text x={ancho - 16} y={35} textAnchor="middle" className="r">N</text>
      <path d={`M10 ${alto - 14}v4h${barra.toFixed(1)}v-4`} fill="none" stroke={SOMBRA} strokeOpacity={0.6} strokeWidth={3.4} />
      <path d={`M10 ${alto - 14}v4h${barra.toFixed(1)}v-4`} fill="none" stroke="#fff" strokeWidth={1.6} />
      <text x={10 + barra + 6} y={alto - 9} className="r">{num(metros, 0)} m</text>
    </svg>
  );
}
