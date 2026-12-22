// Mapa del informe, de relieve o satelital, con el perímetro, los lotes y los sitios encima (SVG, para imprimir).
import { useMemo } from "react";

import { COLOR_SITIO, type FamiliaSitio } from "@/datos/informeLugar";
import { desdeGeoJson, type PoligonoGeoJson, type Punto } from "@/datos/geo";
import { largoEscala, mapaFijo, type FondoFijo } from "@/datos/mapaFijo";
import { num } from "@/datos/informe";

export type MarcaMapa = { lat: number; lng: number; familia: FamiliaSitio; texto: string };

const TINTA = "#0f172a";
/** Líneas claras con borde oscuro sobre la foto; al revés sobre el relieve, que es claro. */
const ESTILO = {
  imagen: { linea: "#fff", borde: TINTA, lote: "#38bdf8" },
  relieve: { linea: "#475569", borde: "#fff", lote: "#dc2626" },
} as const;

export function MapaInforme({ fondo, ancho, alto, encuadre, minimoM, perimetro, lotes = [], lote, nombre, marcas = [], etiqueta }: {
  fondo: FondoFijo; ancho: number; alto: number; encuadre: Punto[]; minimoM?: number;
  perimetro?: PoligonoGeoJson | null; lotes?: PoligonoGeoJson[]; lote?: PoligonoGeoJson | null;
  /** Rótulo del lote, para encontrarlo entre los demás. */
  nombre?: string;
  marcas?: MarcaMapa[]; etiqueta: string;
}) {
  const mapa = useMemo(() => mapaFijo(encuadre, ancho, alto, 12, minimoM, fondo), [encuadre, ancho, alto, minimoM, fondo]);
  if (!mapa) return null;
  const e = ESTILO[fondo];
  const camino = (g: PoligonoGeoJson) => `M${desdeGeoJson(g).map((p) => mapa.a(p).map((v) => v.toFixed(1)).join(" ")).join("L")}Z`;
  const metros = largoEscala(mapa.porMetro, ancho * 0.28);
  const barra = metros * mapa.porMetro;
  const puntosLote = desdeGeoJson(lote).map(mapa.a);
  const xs = puntosLote.map((p) => p[0]);
  const ys = puntosLote.map((p) => p[1]);
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className={`mapa ${fondo}`} role="img" aria-label={etiqueta}>
      <rect width={ancho} height={alto} fill={fondo === "imagen" ? "#475569" : "#eef2f6"} />
      {/* Medio punto de más en cada tesela: sin eso se ve una línea entre ellas al imprimir. */}
      {mapa.teselas.map((t) => <image key={t.url} href={t.url} x={t.x} y={t.y} width={t.lado + 0.5} height={t.lado + 0.5} preserveAspectRatio="none" />)}
      {lotes.map((l, i) => <path key={i} d={camino(l)} fill="none" stroke={e.linea} strokeOpacity={0.6} strokeWidth={0.7} strokeLinejoin="round" />)}
      {perimetro ? (
        <>
          <path d={camino(perimetro)} fill="none" stroke={e.borde} strokeOpacity={0.6} strokeWidth={3.6} strokeLinejoin="round" />
          <path d={camino(perimetro)} fill="none" stroke={e.linea} strokeWidth={1.8} strokeLinejoin="round" />
        </>
      ) : null}
      {lote ? (
        <>
          <path d={camino(lote)} fill="none" stroke={e.borde} strokeOpacity={0.7} strokeWidth={4.4} strokeLinejoin="round" />
          <path d={camino(lote)} fill={e.lote} fillOpacity={nombre ? 0.55 : 0} stroke={e.lote} strokeWidth={2.2} strokeLinejoin="round" />
        </>
      ) : null}
      {marcas.map((m) => {
        const [x, y] = mapa.a({ latitude: m.lat, longitude: m.lng });
        return (
          <g key={m.texto}>
            <circle cx={x} cy={y} r={8} fill={COLOR_SITIO[m.familia]} stroke="#fff" strokeWidth={1.6} />
            <text x={x} y={y + 3.6} textAnchor="middle" className="n">{m.texto}</text>
          </g>
        );
      })}
      {nombre && lote ? <text x={Math.min(...xs) - 6} y={(Math.min(...ys) + Math.max(...ys)) / 2 + 4} textAnchor="end" className="r l">{nombre}</text> : null}
      <path d={`M${ancho - 16} 12l4.5 12l-4.5 -3.2l-4.5 3.2z`} fill={e.linea} stroke={e.borde} strokeWidth={0.6} />
      <text x={ancho - 16} y={35} textAnchor="middle" className="r">N</text>
      <path d={`M10 ${alto - 14}v4h${barra.toFixed(1)}v-4`} fill="none" stroke={e.borde} strokeOpacity={0.6} strokeWidth={3.4} />
      <path d={`M10 ${alto - 14}v4h${barra.toFixed(1)}v-4`} fill="none" stroke={e.linea} strokeWidth={1.6} />
      <text x={10 + barra + 6} y={alto - 9} className="r">{num(metros, 0)} m</text>
    </svg>
  );
}
