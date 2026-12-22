// Dibujo SVG de Leaflet con las esquinas de los polígonos apenas redondeadas (datos/esquinas.ts). Cambia el trazo en
// pantalla, no las coordenadas. El radio de cada polígono va en su opción `radio`, en píxeles.
import L from "leaflet";

import { trazoRedondeado, type PuntoPx } from "@/datos/esquinas";

type Capa = { _parts: PuntoPx[][]; options: { radio?: number } };
type Interno = { _setPath(capa: Capa, d: string): void };

const LienzoSuave = L.SVG.extend({
  _updatePoly(this: Interno, capa: Capa, cerrado: boolean) {
    const radio = capa.options.radio ?? 0;
    if (!cerrado || !radio) return (L.SVG.prototype as unknown as { _updatePoly(c: Capa, x: boolean): void })._updatePoly.call(this, capa, cerrado);
    // Igual que Leaflet: un trazo vacío se escribe "M0 0".
    this._setPath(capa, capa._parts.map((a) => trazoRedondeado(a, radio)).join("") || "M0 0");
  },
}) as unknown as new (o?: L.RendererOptions) => L.SVG;

export const lienzoSuave = () => new LienzoSuave();
