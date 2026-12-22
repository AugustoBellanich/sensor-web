// Lotes y perímetro a un archivo KML, para Google Earth, QGIS u otros programas. Es el camino inverso de
// importarPoligono.ts: al volver a importar el archivo salen los mismos polígonos, con su nombre.
import type { PoligonoGeoJson } from "@/datos/geo";

export type PoligonoParaExportar = { nombre: string; detalle?: string | null; forma: PoligonoGeoJson };

const escapar = (t: string) =>
  t
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Un anillo como "lon,lat lon,lat…", cerrado como pide KML. Las coordenadas van sin redondear. */
function anilloKml(anillo: number[][]): string {
  const a = anillo[0];
  const z = anillo.at(-1);
  const cerrado = a && z && (a[0] !== z[0] || a[1] !== z[1]) ? [...anillo, a] : anillo;
  return `<LinearRing><coordinates>${cerrado.map(([lng, lat]) => `${lng},${lat}`).join(" ")}</coordinates></LinearRing>`;
}

function marca(p: PoligonoParaExportar): string {
  const [borde, ...huecos] = p.forma.coordinates;
  return [
    "<Placemark>",
    `<name>${escapar(p.nombre)}</name>`,
    p.detalle ? `<description>${escapar(p.detalle)}</description>` : "",
    "<styleUrl>#lote</styleUrl>",
    `<Polygon><outerBoundaryIs>${anilloKml(borde ?? [])}</outerBoundaryIs>`,
    ...huecos.map((h) => `<innerBoundaryIs>${anilloKml(h)}</innerBoundaryIs>`),
    "</Polygon></Placemark>",
  ].join("");
}

export function kmlDePoligonos(titulo: string, poligonos: PoligonoParaExportar[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>',
    `<name>${escapar(titulo)}</name>`,
    // Los colores de KML van en orden alfa, azul, verde, rojo.
    '<Style id="lote"><LineStyle><color>ffc78402</color><width>2</width></LineStyle><PolyStyle><color>33c78402</color></PolyStyle></Style>',
    ...poligonos.map(marca),
    "</Document></kml>",
    "",
  ].join("\n");
}

/** Nombre de archivo válido en Windows, sin perder el nombre del lote. */
export function nombreArchivo(base: string, extension: string): string {
  const limpio = base
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.+$/, "");
  return `${limpio || "lote"}.${extension}`;
}

export function descargarKml(titulo: string, poligonos: PoligonoParaExportar[]): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([kmlDePoligonos(titulo, poligonos)], { type: "application/vnd.google-earth.kml+xml" }));
  a.download = nombreArchivo(titulo, "kml");
  a.click();
  URL.revokeObjectURL(a.href);
}
