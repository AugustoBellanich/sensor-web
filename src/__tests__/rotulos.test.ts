import { describe, expect, it } from "vitest";

import { decidirRotulos, type LoteEnPantalla } from "@/datos/rotulos";

const lote = (id: string, x: number, y: number, lado: number, extra: Partial<LoteEnPantalla> = {}): LoteEnPantalla => ({
  id, nombre: `Lote ${id}`, x, y, ancho: lado, alto: lado, simbolo: true, ...extra,
});

describe("rótulos de los lotes según su tamaño en pantalla", () => {
  it("de lejos solo el área, después el símbolo y de cerca también el nombre", () => {
    const r = (lado: number) => decidirRotulos([lote("a", 100, 100, lado)]).get("a");
    expect(r(20)).toEqual({ simbolo: false, nombre: false });
    expect(r(40)).toEqual({ simbolo: true, nombre: false });
    expect(r(80)).toEqual({ simbolo: true, nombre: true });
  });

  it("sin símbolo (sin cultivo cargado), el nombre aparece igual de cerca", () => {
    const r = (lado: number) => decidirRotulos([lote("a", 100, 100, lado, { simbolo: false })]).get("a");
    expect(r(40)).toEqual({ simbolo: false, nombre: false });
    expect(r(80)).toEqual({ simbolo: false, nombre: true });
  });

  it("dos nombres que chocan: queda el de más prioridad, y los dos símbolos", () => {
    const r = decidirRotulos([lote("a", 100, 100, 60), lote("b", 140, 100, 60, { prioridad: 3 })]);
    expect(r.get("a")).toEqual({ simbolo: true, nombre: false });
    expect(r.get("b")).toEqual({ simbolo: true, nombre: true });
  });

  it("a igual prioridad, gana el lote más grande", () => {
    const r = decidirRotulos([lote("a", 100, 100, 30), lote("b", 110, 100, 90)]);
    expect(r.get("a")!.simbolo).toBe(false);
    expect(r.get("b")!.simbolo).toBe(true);
  });

  it("no tapa los sensores", () => {
    const r = decidirRotulos([lote("a", 100, 100, 80)], [{ x1: 90, y1: 90, x2: 110, y2: 110 }]);
    expect(r.get("a")).toEqual({ simbolo: false, nombre: false });
  });
});
