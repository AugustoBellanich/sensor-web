// Marcas de los sitios en los mapas: un círculo blanco con el ícono de la familia en su color y,
// si hay, el dato de ahora debajo (agua útil o temperatura). Alrededor de cada receptor, el radio en
// el que hoy recibe a los sensores (unos 600 m, según lo medido en campo; depende del sitio).
// Un sitio bajo cubierta lleva el ícono de la cubierta junto al dato, para no leerlo como clima de afuera (D-153).
import L from "leaflet";
import { renderToStaticMarkup } from "react-dom/server";

import { ICONO_FAMILIA } from "@/componentes/familia";
import { ICONO_CUBIERTA } from "@/componentes/IconoCubierta";
import type { TipoCubierta } from "@/datos/cubierta";
import { FAMILIAS, type Familia } from "@/datos/familias";
import { tono } from "@/tema/tono";

/** Alcance típico del receptor medido en campo (m). Depende del terreno y la antena. */
export const RADIO_RECEPTOR_M = 600;

const cache = new Map<string, L.DivIcon>();

export function marcaSitio(familia: Familia | null, etiqueta: string | null, activo = false, cubierta: TipoCubierta | null = null): L.DivIcon {
  const clave = `${familia}|${etiqueta}|${activo}|${cubierta}`;
  const hecha = cache.get(clave);
  if (hecha) return hecha;
  const color = familia ? FAMILIAS[familia].color : tono("#64748b");
  const Icono = familia ? ICONO_FAMILIA[familia] : null;
  const tam = activo ? 34 : 28;
  const svg = Icono ? renderToStaticMarkup(<Icono size={Math.round(tam * 0.55)} color={color} strokeWidth={2.2} />) : "";
  const IconoCub = cubierta ? ICONO_CUBIERTA[cubierta] : null;
  const cub = IconoCub ? renderToStaticMarkup(<IconoCub size={12} strokeWidth={2.2} />) : "";
  const html = `
    <div class="marca-sitio${activo ? " activa" : ""}" style="--color:${color};--tam:${tam}px">
      <span class="marca-circulo">${svg}</span>
      ${etiqueta || cub ? `<span class="marca-dato">${cub}${etiqueta ?? ""}</span>` : ""}
    </div>`;
  const icono = L.divIcon({ html, className: "", iconSize: [tam, tam], iconAnchor: [tam / 2, tam / 2] });
  cache.set(clave, icono);
  return icono;
}
