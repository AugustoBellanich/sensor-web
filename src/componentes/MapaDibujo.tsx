// Mapa satelital para dibujar un polígono (D-34): un clic agrega una esquina, arrastrar una esquina
// la mueve, clic en una esquina la elige (para borrarla). Debajo, de referencia y sin clic, el
// perímetro del campo, los otros lotes y lo ya dibujado (partes de una división, por ejemplo). En modo
// círculo (D-152), un clic pone el centro y el siguiente el borde; después se ajusta arrastrando.
import L from "leaflet";
import { Trash2, Undo2 } from "lucide-react";
import { useEffect } from "react";
import {
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";

import { Boton } from "@/componentes/ui";
import { moverBorde, moverExtremo, puntoEn, tocar, type DibujoCirculo } from "@/datos/circulo";
import { seCruza, type Punto, ZOOM_IMAGEN, ZOOM_MAXIMO } from "@/datos/geo";

const CATAMARCA: [number, number] = [-28.47, -65.78];
const esquina = (elegida: boolean) =>
  L.divIcon({
    className: "",
    html: `<div style="width:14px;height:14px;border-radius:50%;background:${elegida ? "#f97316" : "#ffffff"};border:2px solid ${elegida ? "#ffffff" : "#0369a1"};box-shadow:0 1px 4px rgba(0,0,0,.5)"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
// Fijos: con un ícono nuevo en cada dibujo, Leaflet corta el arrastre.
const BORDE = esquina(false);
const EXTREMO = esquina(true);
const CENTRO = L.divIcon({
  className: "",
  html: `<svg width="22" height="22" viewBox="0 0 22 22" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))"><circle cx="11" cy="11" r="6" fill="#0369a1" stroke="#ffffff" stroke-width="2"/><path d="M11 0v6M11 16v6M0 11h6M16 11h6" stroke="#ffffff" stroke-width="2"/></svg>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});
export const aLatLng = (p: Punto): [number, number] => [p.latitude, p.longitude];

/** perimetro: el del campo (punteado); otro: otro lote; base: el lote que se divide; hecho: ya dibujado. */
export type Referencia = {
  id: string;
  puntos: [number, number][];
  estilo: "perimetro" | "otro" | "base" | "hecho";
  nombre?: string;
};

const ESTILO: Record<Referencia["estilo"], L.PathOptions> = {
  perimetro: { color: "#ffffff", weight: 1.5, dashArray: "6 6", fillOpacity: 0 },
  otro: { color: "#94a3b8", weight: 1, fillColor: "#94a3b8", fillOpacity: 0.12 },
  base: { color: "#fbbf24", weight: 2, dashArray: "4 4", fillOpacity: 0 },
  hecho: { color: "#34d399", weight: 2, fillColor: "#34d399", fillOpacity: 0.25 },
};

function AlHacerClic({ alClic }: { alClic: (p: Punto) => void }) {
  useMapEvents({
    click: (e) => alClic({ latitude: e.latlng.lat, longitude: e.latlng.lng }),
  });
  return null;
}

function Encuadrar({ puntos }: { puntos: [number, number][] }) {
  const mapa = useMap();
  useEffect(() => {
    if (puntos.length > 1)
      mapa.fitBounds(L.latLngBounds(puntos), { padding: [40, 40], maxZoom: 18 });
    else if (puntos.length === 1) mapa.setView(puntos[0]!, 17);
    // Solo al montar (o al cambiar la clave desde afuera).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

export function MapaDibujo({
  puntos,
  alCambiar,
  elegido,
  alElegir,
  referencias,
  encuadre,
  vez = 0,
  alto = "min(70vh, 640px)",
  dibujando = true,
  circulo,
}: {
  puntos: Punto[];
  alCambiar: (p: Punto[]) => void;
  elegido: number | null;
  alElegir: (i: number | null) => void;
  referencias: Referencia[];
  /** Puntos a encuadrar al abrir y cada vez que cambia `vez`. */
  encuadre: [number, number][];
  vez?: number;
  alto?: string;
  /** false: el mapa solo muestra (sin agregar esquinas). */
  dibujando?: boolean;
  /** Modo círculo: lo dibujado, en lugar de las esquinas (`puntos` sigue siendo el polígono). */
  circulo?: { valor: DibujoCirculo; alCambiar: (d: DibujoCirculo) => void };
}) {
  const cruzado = seCruza(puntos);
  return (
    <div className="overflow-hidden rounded-xl border border-linea" style={{ height: alto }}>
      <MapContainer
        maxZoom={ZOOM_MAXIMO}
        center={encuadre[0] ?? CATAMARCA}
        zoom={encuadre.length ? 16 : 9}
        scrollWheelZoom
        doubleClickZoom={false}
        className={`h-full w-full bg-noche ${dibujando ? "cursor-crosshair" : ""}`}
        aria-label="Mapa para dibujar"
      >
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          attribution="Imagen: Esri, Maxar, Earthstar Geographics"
          maxZoom={ZOOM_MAXIMO}
          maxNativeZoom={ZOOM_IMAGEN}
        />
        <Encuadrar key={vez} puntos={encuadre} />
        {dibujando ? (
          <AlHacerClic
            alClic={(p) => {
              if (circulo) return circulo.alCambiar(tocar(circulo.valor, p));
              alElegir(null);
              alCambiar([...puntos, p]);
            }}
          />
        ) : null}
        {referencias.map((r) =>
          r.puntos.length >= 3 ? (
            <Polygon key={r.id} positions={r.puntos} pathOptions={ESTILO[r.estilo]} interactive={!!r.nombre}>
              {r.nombre ? (
                <Tooltip direction="center" permanent className="!border-0 !bg-transparent !text-xs !font-semibold !text-white !shadow-none">
                  {r.nombre}
                </Tooltip>
              ) : null}
            </Polygon>
          ) : null,
        )}
        {puntos.length >= 3 ? (
          <Polygon
            positions={puntos.map(aLatLng)}
            pathOptions={{
              color: cruzado ? "#ef4444" : "#38bdf8",
              weight: 2,
              fillColor: cruzado ? "#ef4444" : "#38bdf8",
              fillOpacity: 0.18,
            }}
            interactive={false}
          />
        ) : puntos.length === 2 ? (
          <Polyline positions={puntos.map(aLatLng)} pathOptions={{ color: "#38bdf8", weight: 2 }} interactive={false} />
        ) : null}
        {dibujando && circulo ? <AsasCirculo {...circulo} /> : null}
        {dibujando && !circulo
          ? puntos.map((p, i) => (
              <Marker
                key={i}
                position={aLatLng(p)}
                icon={esquina(elegido === i)}
                draggable
                eventHandlers={{
                  click: () => alElegir(elegido === i ? null : i),
                  dragend: (e) => {
                    const ll = (e.target as L.Marker).getLatLng();
                    alCambiar(puntos.map((y, j) => (j === i ? { latitude: ll.lat, longitude: ll.lng } : y)));
                  },
                }}
              />
            ))
          : null}
      </MapContainer>
    </div>
  );
}

/** Los puntos que se arrastran: el centro, el borde (cambia el radio) y los extremos del sector. */
function AsasCirculo({ valor: d, alCambiar }: { valor: DibujoCirculo; alCambiar: (d: DibujoCirculo) => void }) {
  if (!d.centro) return null;
  const { centro, radio, sector } = d;
  const asa = (clave: string, titulo: string, punto: Punto, icono: L.DivIcon, mover: (p: Punto) => DibujoCirculo) => (
    <Marker
      key={clave}
      position={aLatLng(punto)}
      icon={icono}
      title={titulo}
      alt={titulo}
      draggable
      eventHandlers={{
        drag: (e) => {
          const ll = (e.target as L.Marker).getLatLng();
          alCambiar(mover({ latitude: ll.lat, longitude: ll.lng }));
        },
      }}
    />
  );
  return (
    <>
      {radio != null ? (
        <>
          <Polyline
            positions={[aLatLng(centro), aLatLng(puntoEn(centro, d.borde, radio))]}
            pathOptions={{ color: "#ffffff", weight: 1.5, dashArray: "4 4" }}
            interactive={false}
          />
          {asa("borde", "Borde: cambia el radio", puntoEn(centro, d.borde, radio), BORDE, (p) => moverBorde(d, p))}
          {sector
            ? (["desde", "hasta"] as const).map((k) =>
                asa(k, k === "desde" ? "Inicio del sector" : "Fin del sector", puntoEn(centro, sector[k], radio), EXTREMO, (p) =>
                  moverExtremo(d, k, p),
                ),
              )
            : null}
        </>
      ) : null}
      {asa("centro", "Centro", centro, CENTRO, (p) => ({ ...d, centro: p }))}
    </>
  );
}

/** Botones para borrar la esquina elegida, deshacer la última o empezar de nuevo. */
export function BotonesEsquinas({
  puntos,
  alCambiar,
  elegido,
  alElegir,
}: {
  puntos: Punto[];
  alCambiar: (p: Punto[]) => void;
  elegido: number | null;
  alElegir: (i: number | null) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Boton
        type="button"
        variante="secundario"
        icono={Trash2}
        disabled={elegido == null}
        onClick={() => {
          if (elegido == null) return;
          alCambiar(puntos.filter((_, j) => j !== elegido));
          alElegir(null);
        }}
      >
        Borrar esquina
      </Boton>
      <Boton
        type="button"
        variante="secundario"
        icono={Undo2}
        disabled={!puntos.length}
        onClick={() => {
          alCambiar(puntos.slice(0, -1));
          alElegir(null);
        }}
      >
        Deshacer
      </Boton>
      <Boton
        type="button"
        variante="texto"
        disabled={!puntos.length}
        onClick={() => {
          alCambiar([]);
          alElegir(null);
        }}
      >
        Empezar de nuevo
      </Boton>
    </div>
  );
}
