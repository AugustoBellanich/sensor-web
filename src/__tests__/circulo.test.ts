import { describe, expect, it } from "vitest";

import {
  aDibujo,
  amplitud,
  CIRCULO_VACIO,
  circuloDe,
  errorCirculo,
  leerCentro,
  leerNumero,
  medir,
  moverBorde,
  moverExtremo,
  puntoEn,
  puntosDeCirculo,
  tocar,
  type DibujoCirculo,
  type Sector,
} from "@/datos/circulo";
import { aGeoJson, areaHa, desdeGeoJson, seCruza, type Punto } from "@/datos/geo";

const centro: Punto = { latitude: -28.47, longitude: -65.78 };
const dibujo = (radio: number, sector: Sector | null = null, c = centro): DibujoCirculo => ({ centro: c, radio, sector, borde: 90 });
/** Como vuelve de la base: con 7 decimales. */
const guardado = (d: DibujoCirculo) => desdeGeoJson(aGeoJson(puntosDeCirculo(d)));

describe("círculo", () => {
  it("96 lados, con la superficie del círculo", () => {
    const p = puntosDeCirculo(dibujo(400));
    expect(p).toHaveLength(96);
    expect(seCruza(p)).toBe(false);
    // La base da 50,23 ha para este mismo polígono (círculo exacto: 50,27).
    expect(Math.abs(areaHa(p) / 50.23 - 1)).toBeLessThan(0.005);
  });
  it("medir es la inversa de puntoEn", () => {
    const m = medir(centro, puntoEn(centro, 217, 350));
    expect(m.metros).toBeCloseTo(350, 6);
    expect(m.angulo).toBeCloseTo(217, 6);
  });
  it("se reconoce al volver de la base, con radios y latitudes distintas", () => {
    for (const radio of [6, 12.5, 100, 402.3, 5000])
      for (const c of [centro, { latitude: -54.8, longitude: -68.3 }, { latitude: -22.1, longitude: -65.6 }]) {
        const r = circuloDe(guardado(dibujo(radio, null, c)));
        expect(r?.radio).toBe(radio);
        expect(r?.sector).toBeNull();
        expect(medir(c, r!.centro).metros).toBeLessThan(0.02);
      }
  });
  it("también si el borde viene en el otro sentido o empieza en otro vértice", () => {
    const p = guardado(dibujo(400));
    expect(circuloDe([...p].reverse())?.radio).toBe(400);
    expect(circuloDe([...p.slice(30), ...p.slice(0, 30)])?.radio).toBe(400);
  });
});

describe("sector", () => {
  it("se reconoce con el mismo radio y los mismos ángulos", () => {
    for (const s of [
      { desde: 0, hasta: 180 },
      { desde: 300, hasta: 45 },
      { desde: 10, hasta: 350 },
      { desde: 90, hasta: 110 },
      { desde: 0, hasta: 359 },
    ]) {
      const p = guardado(dibujo(400, s));
      expect(seCruza(p)).toBe(false);
      expect(circuloDe(p)).toMatchObject({ radio: 400, sector: s });
    }
  });
  it("la superficie es proporcional al ángulo", () => {
    const entero = areaHa(puntosDeCirculo(dibujo(400)));
    expect(areaHa(puntosDeCirculo(dibujo(400, { desde: 300, hasta: 30 }))) / entero).toBeCloseTo(0.25, 3);
    expect(areaHa(puntosDeCirculo(dibujo(400, { desde: 30, hasta: 300 }))) / entero).toBeCloseTo(0.75, 3);
    expect(amplitud({ desde: 300, hasta: 30 })).toBe(90);
  });
  it("mover un extremo cambia el ángulo y no el radio", () => {
    const d = moverExtremo(dibujo(400, { desde: 0, hasta: 180 }), "hasta", puntoEn(centro, 270.3, 90));
    expect(d).toMatchObject({ radio: 400, sector: { desde: 0, hasta: 270 }, borde: 135 });
  });
});

describe("lo que no es un círculo", () => {
  it("un cuadrado, un óvalo, un círculo recortado o con una esquina movida", () => {
    const p = guardado(dibujo(400));
    expect(circuloDe([])).toBeNull();
    expect(circuloDe([0, 90, 180, 270].map((a) => puntoEn(centro, a, 100)))).toBeNull();
    expect(circuloDe(p.map((x) => ({ ...x, longitude: centro.longitude + (x.longitude - centro.longitude) * 1.1 })))).toBeNull();
    expect(circuloDe(p.slice(0, 70))).toBeNull();
    expect(circuloDe(p.map((x, i) => (i === 5 ? puntoEn(centro, 19, 410) : x)))).toBeNull();
  });
});

describe("dibujar", () => {
  it("primero el centro, después el borde; otro toque no cambia nada", () => {
    const uno = tocar(CIRCULO_VACIO, centro);
    expect(uno.centro).toEqual(centro);
    expect(errorCirculo(uno)).toMatch(/radio/);
    const dos = tocar(uno, puntoEn(centro, 45, 250.4));
    expect(dos.radio).toBe(250);
    expect(errorCirculo(dos)).toBeNull();
    expect(tocar(dos, puntoEn(centro, 45, 900))).toBe(dos);
  });
  it("el radio no sale del rango que acepta la base", () => {
    expect(moverBorde(dibujo(100), puntoEn(centro, 0, 1)).radio).toBe(6);
    expect(errorCirculo(dibujo(3))).toMatch(/6 a 5/);
    expect(areaHa(puntosDeCirculo(dibujo(6)))).toBeGreaterThan(0.0105);
    expect(puntosDeCirculo(dibujo(3))).toEqual([]);
    expect(errorCirculo(dibujo(100, { desde: 20, hasta: 20 }))).toMatch(/mismo ángulo/);
  });
  it("al reabrir un sector, el punto del radio queda en el medio", () => {
    expect(aDibujo({ centro, radio: 100, sector: { desde: 300, hasta: 60 } }).borde).toBe(0);
  });
  it("números y coordenadas escritas", () => {
    expect(leerNumero("402,5")).toBe(402.5);
    expect(leerNumero("4x")).toBeNull();
    expect(leerNumero("")).toBeNull();
    expect(leerCentro("-28.4696, -65.7795")).toEqual({ latitude: -28.4696, longitude: -65.7795 });
    expect(leerCentro("-128, -65")).toBeNull();
    expect(leerCentro("hola")).toBeNull();
  });
});
