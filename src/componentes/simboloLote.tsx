// Símbolo de cada lote en el mapa (D-178): uno por grupo de cultivo, con el color del grupo (el mismo de la capa
// Cultivo). Sin cultivo pero bajo cubierta, el ícono de la cubierta; sin ninguno de los dos, no lleva símbolo.
import L from "leaflet";
import { Amphora, Apple, Carrot, Cherry, Citrus, Clover, Grape, Leaf, Nut, Wheat, type LucideIcon } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";

import { ICONO_CUBIERTA } from "@/componentes/IconoCubierta";
import type { TipoCubierta } from "@/datos/cubierta";
import { COLOR_GRUPO } from "@/datos/estadoCampo";
import { SIMBOLO_PX, type Rotulo } from "@/datos/rotulos";

export const ICONO_GRUPO: Record<string, LucideIcon> = {
  "Frutos secos": Nut,
  Olivo: Amphora,
  Vid: Grape,
  "Carozo y pepita": Cherry,
  Cítricos: Citrus,
  "Otros frutales": Apple,
  "Hortalizas y aromáticas": Carrot,
  Extensivos: Wheat,
  Forrajes: Clover,
  Otros: Leaf,
};

export type SimboloLote = { Icono: LucideIcon; color: string };

export function simboloLote(grupo: string | null | undefined, cubierta: TipoCubierta | null | undefined): SimboloLote | null {
  if (grupo) return { Icono: ICONO_GRUPO[grupo] ?? ICONO_GRUPO.Otros, color: COLOR_GRUPO[grupo] ?? COLOR_GRUPO.Otros };
  if (cubierta) return { Icono: ICONO_CUBIERTA[cubierta], color: "#475569" };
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
