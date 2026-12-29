// Mapa de un campo o un lote: perímetro, lotes pintados y sitios con el ícono de su familia y el dato de
// ahora. Encuadra todo. El fondo es un mapa de calles en gris claro, y se puede pasar a satélite. Con perímetro, el
// campo va en verde pálido y lo de afuera se atenúa; el color fuerte queda para los lotes con algo que decir (D-184). El símbolo y el nombre de cada lote aparecen al acercarse (D-178).
// En la página de un lote abre en satélite, con el lote destacado (pedido de Augusto, 29/12/2026).
import { ZOOM_IMAGEN, ZOOM_MAXIMO } from "@/datos/geo";
import L from "leaflet";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap } from "react-leaflet";
import { useNavigate } from "react-router";

import { marcaSitio } from "@/componentes/marcas";
import { usePreferencia } from "@/componentes/SelectorDato";
import { marcaLote, simboloLote } from "@/componentes/simboloLote";
import { lienzoSuave } from "@/componentes/lienzoSuave";
import { trazoDestacado, trazoLote, trazoPerimetro, trazoVelo } from "@/componentes/trazos";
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
  /** El lote de la página: contorno marcado y lo de afuera atenuado. Abre en satélite. */
  destacado?: boolean;
  cubierta?: TipoCubierta | null;
  /** Grupo del cultivo: da el símbolo. */
  grupo?: string | null;
  /** Si dos rótulos no entran, queda el de más prioridad. */
  prioridad?: number;
  /** Relleno según la capa elegida (estado del campo); sin él, el celeste de siempre. */
  color?: string | null;
  /** Borde punteado: los sitios del lote difieren mucho (D-165, 3). */
  punteado?: boolean;
  /** Sin equipos o sin dato en la capa elegida: blanco y fino, para no competir con los demás. */
  quieto?: boolean;
  /** Dato de más de 2 horas: más claro. */
  claro?: boolean;
};
export type PuntoMapa = { id: string; lat: number; lng: number; familia: Familia | null; nombre: string; a?: string; dato?: string | null; cubierta?: TipoCubierta | null };

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const FONDO = {
  mapa: { url: `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`, credito: "Mapa: Esri y colaboradores", zoom: 16 },
  satelite: { url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, credito: "Imagen: Esri, Maxar, Earthstar Geographics", zoom: ZOOM_IMAGEN },
} as const;
type Fondo = keyof typeof FONDO;

/** Borde exterior del velo: todo el mundo, con el campo como hueco. */
const MUNDO: [number, number][] = [[-85, -180], [-85, 180], [85, 180], [85, -180]];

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

function Encuadrar({ puntos }: { puntos: [number, number][] }) {
  const mapa = useMap();
  const clave = puntos.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (!puntos.length) return;
    if (puntos.length === 1) mapa.setView(puntos[0], 17);
    else mapa.fitBounds(L.latLngBounds(puntos), { padding: [20, 20], maxZoom: 18 });
    // Solo cuando cambia lo que hay que mostrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, mapa]);
  return null;
}

export function MapaCampo({ poligonos, puntos, alto = 460, etiqueta, leyenda }: { poligonos: PoligonoMapa[]; puntos: PuntoMapa[]; alto?: number; etiqueta: string; /** Leyenda en la esquina inferior izquierda. */ leyenda?: ReactNode }) {
  const navegar = useNavigate();
  const todo = useMemo(() => [...poligonos.flatMap((p) => p.puntos), ...puntos.map((p) => [p.lat, p.lng] as [number, number])], [poligonos, puntos]);
  const destacado = poligonos.find((p) => p.destacado);
  // En un lote no hay nada que comparar: abre en satélite, y lo que se elige ahí no cambia el mapa del campo.
  const [fondo, setFondo] = usePreferencia<Fondo>(destacado ? "fondo-mapa-lote" : "fondo-mapa", destacado ? "satelite" : "mapa");
  const f = FONDO[fondo] ?? FONDO.mapa;
  const [lienzo] = useState(lienzoSuave);
  const perimetro = poligonos.find((p) => p.perimetro);
  const enFoco = perimetro ?? destacado;
  const conNombre = useMemo(() => poligonos.filter((p) => p.nombre && !p.perimetro), [poligonos]);
  return (
    <div className="mapa-campo relative overflow-hidden rounded-xl border border-linea" data-fondo={fondo} style={{ height: alto }}>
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
      <MapContainer renderer={lienzo} zoomSnap={0.1} maxZoom={ZOOM_MAXIMO} center={CATAMARCA} zoom={13} scrollWheelZoom className="h-full w-full bg-superficie" aria-label={etiqueta}>
        <TileLayer
          key={fondo}
          url={f.url}
          attribution={f.credito}
          maxZoom={ZOOM_MAXIMO}
          maxNativeZoom={f.zoom}
        />
        <Encuadrar puntos={todo} />
        {enFoco ? <Polygon key={`velo-${fondo}`} positions={[MUNDO, enFoco.puntos]} interactive={false} pathOptions={trazoVelo(fondo === "satelite", !perimetro)} /> : null}
        {poligonos.map((p) => (
          <Polygon
            key={p.id}
            positions={p.puntos}
            pathOptions={p.perimetro ? trazoPerimetro(fondo === "satelite") : p.destacado ? trazoDestacado(fondo === "satelite") : trazoLote(p, fondo === "satelite")}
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
