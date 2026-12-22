// Mapa de un campo o un lote: perímetro, lotes pintados y sitios con el ícono de su familia y el dato de
// ahora; el radio de recepción de cada receptor. Encuadra todo. El fondo es un mapa claro, para que se destaquen
// los lotes, y se puede pasar a satélite. El símbolo y el nombre de cada lote aparecen al acercarse (D-178).
import { ZOOM_IMAGEN, ZOOM_MAXIMO } from "@/datos/geo";
import L from "leaflet";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Circle, MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap } from "react-leaflet";
import { useNavigate } from "react-router";

import { marcaSitio, RADIO_RECEPTOR_M } from "@/componentes/marcas";
import { usePreferencia } from "@/componentes/SelectorDato";
import { marcaLote, simboloLote } from "@/componentes/simboloLote";
import { NOMBRE_TIPO_CUBIERTA, type TipoCubierta } from "@/datos/cubierta";
import type { Familia } from "@/datos/familias";
import { decidirRotulos, type Caja } from "@/datos/rotulos";

const CATAMARCA: [number, number] = [-28.47, -65.78];

export type PoligonoMapa = {
  id: string;
  puntos: [number, number][];
  nombre?: string;
  a?: string;
  perimetro?: boolean;
  cubierta?: TipoCubierta | null;
  /** Grupo del cultivo: da el símbolo. */
  grupo?: string | null;
  /** Si dos rótulos no entran, queda el de más prioridad. */
  prioridad?: number;
  /** Relleno según la capa elegida (estado del campo); sin él, el celeste de siempre. */
  color?: string | null;
  /** Borde punteado: los sitios del lote difieren mucho (D-165, 3). */
  punteado?: boolean;
  /** Dato de más de 2 horas: más claro. */
  claro?: boolean;
};
export type PuntoMapa = { id: string; lat: number; lng: number; familia: Familia | null; nombre: string; a?: string; dato?: string | null; cubierta?: TipoCubierta | null };

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const FONDO = {
  mapa: { url: `${ESRI}/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`, credito: "Mapa: Esri y colaboradores", zoom: ZOOM_MAXIMO, linea: "#334155" },
  satelite: { url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, credito: "Imagen: Esri, Maxar, Earthstar Geographics", zoom: ZOOM_IMAGEN, linea: "#ffffff" },
} as const;
type Fondo = keyof typeof FONDO;

// PROTOTIPO (rama feat/mapa-del-campo): variantes visuales para elegir con ?mapa=a|b|c. No va a main así.
type Estilo = "a" | "b" | "c" | null;
const GRIS = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}";
const SIN_DATO = "#94a3b8";
const MUNDO: [number, number][] = [[-85, -180], [-85, 180], [85, 180], [85, -180]];
function estiloPedido(): Estilo {
  const v = new URLSearchParams(window.location.search).get("mapa");
  return v === "a" || v === "b" || v === "c" ? v : null;
}
function trazo(e: "a" | "b" | "c", p: PoligonoMapa): L.PathOptions {
  const foto = e !== "a";
  if (p.perimetro) return { color: foto ? "#ffffff" : "#0f172a", weight: foto ? 2.5 : 2, fillColor: "#eaf1e1", fillOpacity: foto ? 0 : 1, lineJoin: "round" };
  const quieto = !p.color || p.color === SIN_DATO;
  if (quieto) return { color: foto ? "#ffffff" : "#a3b18f", weight: 1, opacity: foto ? 0.75 : 1, fillColor: "#ffffff", fillOpacity: foto ? 0.1 : 0.85, lineJoin: "round" };
  return { color: foto ? "#ffffff" : p.color!, weight: 2, dashArray: p.punteado ? "5 5" : undefined, fillColor: p.color!, fillOpacity: p.claro ? 0.35 : 0.65, lineJoin: "round" };
}

/** Símbolo y nombre de los lotes, según lo que ocupan en la pantalla. Se recalcula al cambiar el zoom. */
function Rotulos({ lotes, puntos }: { lotes: PoligonoMapa[]; puntos: PuntoMapa[] }) {
  const navegar = useNavigate();
  const mapa = useMap();
  // Se lee del mapa y no de un estado propio: el encuadre inicial cambia el zoom antes de que haya quien escuche.
  const zoom = useSyncExternalStore(
    useCallback((avisar) => {
      mapa.on("zoomend", avisar);
      return () => void mapa.off("zoomend", avisar);
    }, [mapa]),
    () => mapa.getZoom(),
  );
  const marcas = useMemo(() => {
    const px = (p: [number, number]) => mapa.project(p, zoom);
    const medidas = lotes.map((l) => {
      const caja = L.bounds(l.puntos.map(px));
      const centro = caja.getCenter();
      const tam = caja.getSize();
      return { lote: l, simbolo: simboloLote(l.grupo, l.cubierta), centro, tam };
    });
    const sensores: Caja[] = puntos.map((s) => {
      const c = px([s.lat, s.lng]);
      return { x1: c.x - 16, y1: c.y - 16, x2: c.x + 16, y2: c.y + (s.dato || s.cubierta ? 34 : 16) };
    });
    const rotulos = decidirRotulos(
      medidas.map((m) => ({
        id: m.lote.id,
        nombre: m.lote.nombre!,
        x: m.centro.x,
        y: m.centro.y,
        ancho: m.tam.x,
        alto: m.tam.y,
        simbolo: !!m.simbolo,
        prioridad: m.lote.prioridad,
      })),
      sensores,
    );
    return medidas.flatMap((m) => {
      const icono = marcaLote(m.lote.nombre!, m.simbolo, rotulos.get(m.lote.id)!);
      return icono ? [{ lote: m.lote, icono, en: mapa.unproject(m.centro, zoom) }] : [];
    });
  }, [lotes, puntos, mapa, zoom]);
  return marcas.map(({ lote, icono, en }) => (
    <Marker key={lote.id} position={en} icon={icono} zIndexOffset={-500} title={lote.nombre} eventHandlers={lote.a ? { click: () => navegar(lote.a!) } : undefined} />
  ));
}

function Encuadrar({ puntos, margen = 36 }: { puntos: [number, number][]; margen?: number }) {
  const mapa = useMap();
  const clave = puntos.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (!puntos.length) return;
    if (puntos.length === 1) mapa.setView(puntos[0], 17);
    else mapa.fitBounds(L.latLngBounds(puntos), { padding: [margen, margen], maxZoom: 18 });
    // Solo cuando cambia lo que hay que mostrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, mapa]);
  return null;
}

export function MapaCampo({ poligonos, puntos, alto = 460, etiqueta, leyenda }: { poligonos: PoligonoMapa[]; puntos: PuntoMapa[]; alto?: number; etiqueta: string; /** Leyenda en la esquina inferior izquierda. */ leyenda?: ReactNode }) {
  const navegar = useNavigate();
  const todo = useMemo(() => [...poligonos.flatMap((p) => p.puntos), ...puntos.map((p) => [p.lat, p.lng] as [number, number])], [poligonos, puntos]);
  const [fondo, setFondo] = usePreferencia<Fondo>("fondo-mapa", "mapa");
  const [e, setE] = useState<Estilo>(estiloPedido);
  const base = FONDO[fondo] ?? FONDO.mapa;
  const f = e === "a" ? { ...base, url: GRIS, zoom: 16 } : e ? FONDO.satelite : base;
  const borde = poligonos.find((p) => p.perimetro);
  const conNombre = useMemo(() => poligonos.filter((p) => p.nombre && !p.perimetro), [poligonos]);
  return (
    <div className="relative overflow-hidden rounded-xl border border-linea" data-estilo={e ?? undefined} style={{ height: alto }}>
      {leyenda ? <div className="pointer-events-none absolute bottom-2 left-2 z-[500]">{leyenda}</div> : null}
      <div className="absolute right-2 top-2 z-[500] flex rounded-lg border border-linea bg-white p-0.5 text-xs shadow-sm" role="group" aria-label="Fondo del mapa">
        {(["mapa", "satelite"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={fondo === v}
            onClick={() => setFondo(v)}
            className={`rounded-md px-2.5 py-1 ${fondo === v ? "bg-noche font-semibold text-white" : "text-texto-2 hover:bg-superficie"}`}
          >
            {v === "mapa" ? "Mapa" : "Satélite"}
          </button>
        ))}
      </div>
      <div className="absolute bottom-2 left-1/2 z-[500] flex -translate-x-1/2 rounded-lg bg-noche p-0.5 text-xs text-white" role="group" aria-label="Prototipo: variante del mapa">
        {([[null, "Hoy"], ["a", "A Claro"], ["b", "B Satélite"], ["c", "C Recorte"]] as const).map(([v, texto]) => (
          <button key={texto} type="button" aria-pressed={e === v} onClick={() => setE(v)} className={`whitespace-nowrap rounded-md px-2 py-1 ${e === v ? "bg-white font-semibold text-tinta" : ""}`}>
            {texto}
          </button>
        ))}
      </div>
      <MapContainer key={e ? "nuevo" : "hoy"} zoomSnap={e ? 0.1 : 1} maxZoom={ZOOM_MAXIMO} center={CATAMARCA} zoom={13} scrollWheelZoom className="h-full w-full bg-superficie" aria-label={etiqueta}>
        <TileLayer
          key={e ?? fondo}
          url={f.url}
          attribution={f.credito}
          maxZoom={ZOOM_MAXIMO}
          maxNativeZoom={f.zoom}
        />
        <Encuadrar puntos={e && borde ? borde.puntos : todo} margen={e ? 18 : 36} />
        {e && borde ? (
          <Polygon
            positions={[MUNDO, borde.puntos]}
            interactive={false}
            pathOptions={{ stroke: false, fillColor: e === "b" ? "#0b0f19" : "#f6f8fb", fillOpacity: e === "a" ? 0.45 : e === "b" ? 0.5 : 0.94 }}
          />
        ) : null}
        {poligonos.map((p) => (
          <Polygon
            key={p.id}
            positions={p.puntos}
            pathOptions={
              e ? trazo(e, p) : p.perimetro
                ? { color: f.linea, weight: 2, fillOpacity: 0 }
                : p.color
                  ? { color: fondo === "mapa" ? p.color : "#ffffff", weight: 2, dashArray: p.punteado ? "5 5" : undefined, fillColor: p.color, fillOpacity: p.claro ? 0.3 : 0.55 }
                  : { color: fondo === "mapa" ? "#0284c7" : "#7dd3fc", weight: 2, fillColor: "#38bdf8", fillOpacity: 0.15 }
            }
            eventHandlers={p.a ? { click: () => navegar(p.a!) } : undefined}
          >
            {p.nombre ? (
              <Tooltip sticky>
                {p.nombre}
                {p.cubierta ? ` · ${NOMBRE_TIPO_CUBIERTA[p.cubierta].toLowerCase()}` : ""}
              </Tooltip>
            ) : null}
          </Polygon>
        ))}
        <Rotulos lotes={conNombre} puntos={puntos} />
        {puntos
          .filter((p) => p.familia === "gateway" && !e)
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
