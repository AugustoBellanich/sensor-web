import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";

import { kmlDePoligonos, nombreArchivo } from "@/datos/exportarPoligono";
import { desdeGeoJson, type PoligonoGeoJson } from "@/datos/geo";
import { importarArchivo } from "@/datos/importarPoligono";

const cuadrado = (lng: number, lat: number): PoligonoGeoJson => ({
  type: "Polygon",
  coordinates: [[[lng, lat], [lng + 0.0012345678, lat], [lng + 0.0012345678, lat - 0.001], [lng, lat - 0.001], [lng, lat]]],
});

describe("kmlDePoligonos", () => {
  it("al importarlo de nuevo salen los mismos lotes, con su nombre y sus coordenadas", () => {
    const lotes = [
      { nombre: "S2-07", forma: cuadrado(-65.7309445, -28.4700526) },
      { nombre: 'Nogal <viejo> & "nuevo"', detalle: "Nogal Chandler · 0,36 ha", forma: cuadrado(-65.7, -28.4) },
    ];
    const r = importarArchivo("campo.kml", strToU8(kmlDePoligonos("Campo & lotes", lotes)));
    expect(r.error).toBeNull();
    expect(r.poligonos.map((p) => p.nombre)).toEqual(lotes.map((l) => l.nombre));
    expect(r.poligonos.map((p) => p.puntos)).toEqual(lotes.map((l) => desdeGeoJson(l.forma)));
  });

  it("cierra el anillo y conserva los huecos", () => {
    const kml = kmlDePoligonos("x", [
      { nombre: "a", forma: { type: "Polygon", coordinates: [[[1, 2], [3, 2], [3, 4]], [[1.5, 2.5], [2, 2.5], [2, 3], [1.5, 2.5]]] } },
    ]);
    expect(kml).toContain("<outerBoundaryIs><LinearRing><coordinates>1,2 3,2 3,4 1,2</coordinates>");
    expect(kml).toContain("<innerBoundaryIs><LinearRing><coordinates>1.5,2.5 2,2.5 2,3 1.5,2.5</coordinates>");
  });
});

describe("nombreArchivo", () => {
  it("saca lo que Windows no admite y deja los acentos", () => {
    expect(nombreArchivo("Campaña 26/27: Ñandú ", "kml")).toBe("Campaña 26-27- Ñandú.kml");
    expect(nombreArchivo("...", "kml")).toBe("lote.kml");
  });
});
