// Trazo y relleno de los polígonos del mapa del campo (D-184). Sobre el mapa claro, el lote quieto es blanco con
// borde fino; sobre la foto, apenas un contorno. Leaflet recibe siempre las mismas claves, para que al cambiar
// de capa no quede nada del estilo anterior.
import type { PathOptions } from "leaflet";

/** Radio de las esquinas en pantalla (px); la forma guardada no cambia. */
const RADIO_PERIMETRO = 12;
const RADIO_LOTE = 6;
type Trazo = PathOptions & { radio: number };

type Lote = { color?: string | null; quieto?: boolean; punteado?: boolean; claro?: boolean };

export function trazoPerimetro(foto: boolean): Trazo {
  return { radio: RADIO_PERIMETRO, color: foto ? "#ffffff" : "#0f172a", weight: 2, opacity: 1, dashArray: undefined, fillColor: "#eaf1e1", fillOpacity: foto ? 0 : 1 };
}

/** Velo sobre lo de afuera; su hueco lleva el mismo radio que lo que destaca (el perímetro o un lote) para que coincidan. */
export function trazoVelo(foto: boolean, lote = false): Trazo {
  return { radio: lote ? RADIO_LOTE : RADIO_PERIMETRO, stroke: false, fillColor: foto ? "#0b0f19" : "#f6f8fb", fillOpacity: foto ? 0.35 : 0.45 };
}

/** El lote de su propia página: contorno marcado y sin relleno, para ver el cultivo en la foto. */
export function trazoDestacado(foto: boolean): Trazo {
  return { radio: RADIO_LOTE, color: foto ? "#ffffff" : "#0284c7", weight: 3, opacity: 1, dashArray: undefined, fillColor: "#38bdf8", fillOpacity: foto ? 0 : 0.15 };
}

export function trazoLote(l: Lote, foto: boolean): Trazo {
  if (l.quieto) return { radio: RADIO_LOTE, color: foto ? "#ffffff" : "#a3b18f", weight: 1, opacity: foto ? 0.75 : 1, dashArray: undefined, fillColor: "#ffffff", fillOpacity: foto ? 0.1 : 0.85 };
  if (!l.color) return { radio: RADIO_LOTE, color: foto ? "#7dd3fc" : "#0284c7", weight: 2, opacity: 1, dashArray: undefined, fillColor: "#38bdf8", fillOpacity: 0.15 };
  // El celeste más claro de la capa Riego se pierde sobre el blanco: lleva borde propio.
  const borde = l.color === "#e0f2fe" ? "#38bdf8" : l.color;
  return { radio: RADIO_LOTE, color: foto ? "#ffffff" : borde, weight: 2, opacity: 1, dashArray: l.punteado ? "5 5" : undefined, fillColor: l.color, fillOpacity: l.claro ? 0.35 : 0.65 };
}
