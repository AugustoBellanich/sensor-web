// Símbolo de cada lote en el mapa (D-178): el ícono y el color de su grupo de cultivo, los mismos de las listas
// (IconoCultivo). Sin cultivo pero bajo cubierta, el ícono de la cubierta; sin ninguno de los dos, no lleva símbolo.
import L from "leaflet";
import type { LucideIcon } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";

import { ICONO_CUBIERTA } from "@/componentes/IconoCubierta";
import { GRUPOS_CULTIVO } from "@/componentes/IconoCultivo";
import type { TipoCubierta } from "@/datos/cubierta";
import { SIMBOLO_PX, type Rotulo } from "@/datos/rotulos";
import { tono } from "@/tema/tono";

export type SimboloLote = { Icono: LucideIcon; color: string };

export function simboloLote(grupo: string | null | undefined, cubierta: TipoCubierta | null | undefined): SimboloLote | null {
  const g = grupo ? (GRUPOS_CULTIVO[grupo] ?? GRUPOS_CULTIVO.Otros) : null;
  if (g) return { Icono: g.icono, color: g.color };
  if (cubierta) return { Icono: ICONO_CUBIERTA[cubierta], color: tono("#475569") };
  return null;
}

/** Marca de Leaflet con lo que corresponda mostrar; null si de ese lote se ve solo el área. */
export function marcaLote(nombre: string, s: SimboloLote | null, r: Rotulo): L.DivIcon | null {
  if (!r.simbolo && !r.nombre) return null;
  const html = renderToStaticMarkup(
    <div className={`rotulo-lote${r.simbolo ? "" : " solo-nombre"}`}>
      {r.simbolo && s ? (
        <span className="rotulo-simbolo" style={{ width: SIMBOLO_PX, height: SIMBOLO_PX, color: s.color }}>
          <s.Icono size={15} strokeWidth={2.2} />
        </span>
      ) : null}
      {r.nombre ? <span className="rotulo-nombre">{nombre}</span> : null}
    </div>,
  );
  return L.divIcon({ html, className: "", iconSize: [0, 0] });
}
