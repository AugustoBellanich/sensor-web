// Mapa fijo para imprimir, satelital o de relieve (informe del lote): qué teselas entran en un cuadro y dónde cae cada punto.
// Son las mismas teselas de los mapas de la web, en proyección Web Mercator, dibujadas en un SVG: Leaflet mueve y
// oculta teselas según la pantalla y no sale igual en el papel.
import { ZOOM_IMAGEN, ZOOM_MAXIMO, type Punto } from "./geo";

const TESELA = 256;
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
/** `detalle`: cuántos puntos de tesela por punto del cuadro. El relieve trae nombres de calles: con más, no se leen. */
export const FONDO_FIJO = {
  imagen: { url: `${ESRI}/World_Imagery/MapServer/tile`, credito: "Esri, Maxar, Earthstar Geographics", zoom: ZOOM_IMAGEN, detalle: 2 },
  relieve: { url: `${ESRI}/World_Topo_Map/MapServer/tile`, credito: "Esri y colaboradores", zoom: ZOOM_MAXIMO, detalle: 1.3 },
} as const;
export type FondoFijo = keyof typeof FONDO_FIJO;

/** Posición en el mundo de 0 a 1 (Web Mercator, y hacia el sur). */
const mundo = (p: Punto): [number, number] => [
  (p.longitude + 180) / 360,
  (1 - Math.asinh(Math.tan((p.latitude * Math.PI) / 180)) / Math.PI) / 2,
];

export type Tesela = { url: string; x: number; y: number; lado: number };
export type MapaFijo = {
  teselas: Tesela[];
  /** De un punto a la posición en el cuadro. */
  a: (p: Punto) => [number, number];
  /** Largo en el cuadro de un metro del terreno. */
  porMetro: number;
};

/**
 * Encuadra los puntos en un cuadro de ancho × alto, centrados y con margen. `minimoM` evita acercar un lote chico
 * hasta que la imagen no diga nada.
 */
export function mapaFijo(puntos: Punto[], ancho: number, alto: number, margen = 16, minimoM = 0, fondo: FondoFijo = "imagen"): MapaFijo | null {
  if (!puntos.length) return null;
  const m = puntos.map(mundo);
  const [x0, x1] = [Math.min(...m.map((q) => q[0])), Math.max(...m.map((q) => q[0]))];
  const [y0, y1] = [Math.min(...m.map((q) => q[1])), Math.max(...m.map((q) => q[1]))];
  const lat = puntos.reduce((s, p) => s + p.latitude, 0) / puntos.length;
  const metro = 1 / (40075016.686 * Math.cos((lat * Math.PI) / 180)); // un metro, en fracción del mundo
  const minimo = Math.max(minimoM, 20) * metro;
  const escala = Math.min((ancho - 2 * margen) / Math.max(x1 - x0, minimo), (alto - 2 * margen) / Math.max(y1 - y0, minimo));
  const ox = (x0 + x1) / 2 - ancho / 2 / escala;
  const oy = (y0 + y1) / 2 - alto / 2 / escala;
  const f = FONDO_FIJO[fondo];
  const zoom = Math.max(0, Math.min(f.zoom, Math.ceil(Math.log2((f.detalle * escala) / TESELA))));
  const n = 2 ** zoom;
  const lado = escala / n;
  const teselas: Tesela[] = [];
  for (let j = Math.floor(oy * n); j < (oy + alto / escala) * n; j++)
    for (let i = Math.floor(ox * n); i < (ox + ancho / escala) * n; i++)
      teselas.push({ url: `${f.url}/${zoom}/${j}/${i}`, x: (i / n - ox) * escala, y: (j / n - oy) * escala, lado });
  return {
    teselas,
    a: (p) => {
      const [x, y] = mundo(p);
      return [(x - ox) * escala, (y - oy) * escala];
    },
    porMetro: metro * escala,
  };
}

/** El largo redondo (1, 2 o 5 por diez) más grande que entra en `maximo`, para la barra de escala. */
export function largoEscala(porMetro: number, maximo: number): number {
  const crudo = maximo / porMetro;
  const pot = 10 ** Math.floor(Math.log10(crudo));
  return [5, 2, 1].map((x) => x * pot).find((x) => x <= crudo)!;
}
