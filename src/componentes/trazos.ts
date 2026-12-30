// Trazo y relleno de los polígonos del mapa del campo (D-184). Sobre el mapa claro, el lote quieto es blanco con
// borde fino; sobre el oscuro (D-199), un azul noche; sobre la foto, apenas un contorno. Leaflet recibe siempre las mismas
// claves, para que al cambiar de capa no quede nada del estilo anterior. El mapa es un lienzo: necesita #rrggbb.
import type { PathOptions } from "leaflet";

import { hexTono } from "@/tema/tono";

export type Capa = "mapa" | "oscuro" | "satelite";

/** Radio de las esquinas en pantalla (px); la forma guardada no cambia. */
const RADIO_PERIMETRO = 12;
const RADIO_LOTE = 6;
type Trazo = PathOptions & { radio: number };

type Lote = { color?: string | null; quieto?: boolean; punteado?: boolean; claro?: boolean };

/** Lo que cambia entre el mapa claro y el oscuro; la foto se ve igual en los dos modos. */
const MAPA = {
  mapa: { perimetro: "#0f172a", campo: "#eaf1e1", velo: "#f6f8fb", quieto: "#ffffff", bordeQuieto: "#a3b18f", lote: "#0284c7" },
  oscuro: { perimetro: "#cbd5e1", campo: "#1d2a26", velo: "#0e131e", quieto: "#26332f", bordeQuieto: "#5d7266", lote: "#38bdf8" },
} as const;
const de = (capa: Capa) => MAPA[capa === "oscuro" ? "oscuro" : "mapa"];

export function trazoPerimetro(capa: Capa): Trazo {
  const foto = capa === "satelite";
  return { radio: RADIO_PERIMETRO, color: foto ? "#ffffff" : de(capa).perimetro, weight: 2, opacity: 1, dashArray: undefined, fillColor: de(capa).campo, fillOpacity: foto ? 0 : 1 };
}

/** Velo sobre lo de afuera; su hueco lleva el mismo radio que lo que destaca (el perímetro o un lote) para que coincidan. */
export function trazoVelo(capa: Capa, lote = false): Trazo {
  const foto = capa === "satelite";
  return { radio: lote ? RADIO_LOTE : RADIO_PERIMETRO, stroke: false, fillColor: foto ? "#0b0f19" : de(capa).velo, fillOpacity: foto ? 0.35 : 0.45 };
}

/** El lote de su propia página: contorno marcado y sin relleno, para ver el cultivo en la foto. */
export function trazoDestacado(capa: Capa): Trazo {
  const foto = capa === "satelite";
  return { radio: RADIO_LOTE, color: foto ? "#ffffff" : de(capa).lote, weight: 3, opacity: 1, dashArray: undefined, fillColor: "#38bdf8", fillOpacity: foto ? 0 : 0.15 };
}

export function trazoLote(l: Lote, capa: Capa): Trazo {
  const foto = capa === "satelite";
  const m = de(capa);
  if (l.quieto) return { radio: RADIO_LOTE, color: foto ? "#ffffff" : m.bordeQuieto, weight: 1, opacity: foto ? 0.75 : 1, dashArray: undefined, fillColor: foto ? "#ffffff" : m.quieto, fillOpacity: foto ? 0.1 : 0.85 };
  if (!l.color) return { radio: RADIO_LOTE, color: foto ? "#7dd3fc" : m.lote, weight: 2, opacity: 1, dashArray: undefined, fillColor: "#38bdf8", fillOpacity: 0.15 };
  // Sobre la foto, los colores de siempre: es la misma foto en los dos modos.
  const color = hexTono(l.color, capa === "oscuro");
  // Los extremos de la capa Riego se pierden contra el fondo: el más claro sobre blanco y el más oscuro sobre noche llevan borde propio.
  const borde = color === "#e0f2fe" || color === "#17415a" ? "#38bdf8" : color;
  return { radio: RADIO_LOTE, color: foto ? "#ffffff" : borde, weight: 2, opacity: 1, dashArray: l.punteado ? "5 5" : undefined, fillColor: color, fillOpacity: l.claro ? 0.35 : 0.65 };
}
