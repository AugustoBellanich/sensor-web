// Mapa satelital de un campo o un lote: perímetro, lotes (polígonos con su nombre) y sitios con el
// ícono de su familia y el dato de ahora; el radio de recepción de cada receptor. Encuadra todo.
import { ZOOM_IMAGEN, ZOOM_MAXIMO } from "@/datos/geo";
import L from "leaflet";
import { useEffect, useMemo, type ReactNode } from "react";
import { Circle, MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap } from "react-leaflet";
import { useNavigate } from "react-router";

import { marcaSitio, RADIO_RECEPTOR_M } from "@/componentes/marcas";
import { ICONO_CUBIERTA } from "@/componentes/IconoCubierta";
import { NOMBRE_TIPO_CUBIERTA, type TipoCubierta } from "@/datos/cubierta";
import type { Familia } from "@/datos/familias";

const CATAMARCA: [number, number] = [-28.47, -65.78];

export type PoligonoMapa = {
  id: string;
  puntos: [number, number][];
  nombre?: string;
  a?: string;
  perimetro?: boolean;
  cubierta?: TipoCubierta | null;
  /** Relleno según la capa elegida (estado del campo); sin él, el celeste de siempre. */
  color?: string | null;
  /** Borde punteado: los sitios del lote difieren mucho (D-165, 3). */
  punteado?: boolean;
  /** Dato de más de 2 horas: más claro. */
  claro?: boolean;
};
export type PuntoMapa = { id: string; lat: number; lng: number; familia: Familia | null; nombre: string; a?: string; dato?: string | null; cubierta?: TipoCubierta | null };

function IconoDeCubierta({ tipo }: { tipo: TipoCubierta }) {
  const Icono = ICONO_CUBIERTA[tipo];
  return <Icono size={12} strokeWidth={2.2} aria-label={NOMBRE_TIPO_CUBIERTA[tipo]} />;
}

function Encuadrar({ puntos }: { puntos: [number, number][] }) {
  const mapa = useMap();
  const clave = puntos.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (!puntos.length) return;
    if (puntos.length === 1) mapa.setView(puntos[0], 17);
    else mapa.fitBounds(L.latLngBounds(puntos), { padding: [36, 36], maxZoom: 18 });
    // Solo cuando cambia lo que hay que mostrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, mapa]);
  return null;
}

export function MapaCampo({ poligonos, puntos, alto = 460, etiqueta, leyenda }: { poligonos: PoligonoMapa[]; puntos: PuntoMapa[]; alto?: number; etiqueta: string; /** Leyenda en la esquina inferior izquierda. */ leyenda?: ReactNode }) {
  const navegar = useNavigate();
  const todo = useMemo(() => [...poligonos.flatMap((p) => p.puntos), ...puntos.map((p) => [p.lat, p.lng] as [number, number])], [poligonos, puntos]);
  return (
    <div className="relative overflow-hidden rounded-xl border border-linea" style={{ height: alto }}>
      {leyenda ? <div className="pointer-events-none absolute bottom-2 left-2 z-[500]">{leyenda}</div> : null}
      <MapContainer maxZoom={ZOOM_MAXIMO} center={CATAMARCA} zoom={13} scrollWheelZoom className="h-full w-full bg-noche" aria-label={etiqueta}>
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          attribution="Imagen: Esri, Maxar, Earthstar Geographics"
          maxZoom={ZOOM_MAXIMO}
          maxNativeZoom={ZOOM_IMAGEN}
        />
        <Encuadrar puntos={todo} />
        {poligonos.map((p) => (
          <Polygon
            key={p.id}
            positions={p.puntos}
            pathOptions={
              p.perimetro
                ? { color: "#ffffff", weight: 1.5, dashArray: "6 6", fillOpacity: 0 }
                : p.color
                  ? { color: "#ffffff", weight: 2, dashArray: p.punteado ? "5 5" : undefined, fillColor: p.color, fillOpacity: p.claro ? 0.3 : 0.55 }
                  : { color: "#7dd3fc", weight: 1.5, fillColor: "#38bdf8", fillOpacity: 0.1 }
            }
            eventHandlers={p.a ? { click: () => navegar(p.a!) } : undefined}
          >
            {p.nombre ? (
              <Tooltip permanent direction="center" className="etiqueta-lote">
                <span className="inline-flex items-center gap-1">
                  {p.cubierta ? <IconoDeCubierta tipo={p.cubierta} /> : null}
                  {p.nombre}
                </span>
              </Tooltip>
            ) : null}
          </Polygon>
        ))}
        {puntos
          .filter((p) => p.familia === "gateway")
          .map((p) => (
            <Circle
              key={`r-${p.id}`}
              center={[p.lat, p.lng]}
              radius={RADIO_RECEPTOR_M}
              pathOptions={{ color: "#c4b5fd", weight: 1.2, dashArray: "5 6", fillColor: "#a78bfa", fillOpacity: 0.07 }}
              interactive={false}
            />
          ))}
        {puntos.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={marcaSitio(p.familia, p.dato ?? null, false, p.cubierta ?? null)} eventHandlers={p.a ? { click: () => navegar(p.a!) } : undefined}>
            <Tooltip direction="top" offset={[0, -16]}>
              {p.nombre}
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
