import { describe, expect, it } from "vitest";

import { trazoRedondeado } from "@/datos/esquinas";

const cuadrado = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 60 }, { x: 0, y: 60 }];

describe("esquinas redondeadas del mapa", () => {
  it("corta cada esquina a la distancia del radio y curva hacia el vértice real", () => {
    expect(trazoRedondeado(cuadrado, 6)).toBe("M0 6Q0 0 6 0L54 0Q60 0 60 6L60 54Q60 60 54 60L6 60Q0 60 0 54z");
  });
  it("en lados cortos achica el corte para no deformar", () => {
    const chico = cuadrado.map((p) => ({ x: p.x / 10, y: p.y / 10 }));
    expect(trazoRedondeado(chico, 6)).toBe("M0 2Q0 0 2 0L4 0Q6 0 6 2L6 4Q6 6 4 6L2 6Q0 6 0 4z");
  });
  it("ignora el vértice de cierre y no cambia los puntos de entrada", () => {
    const cerrado = [...cuadrado, cuadrado[0]];
    const copia = structuredClone(cerrado);
    expect(trazoRedondeado(cerrado, 6).match(/Q/g)).toHaveLength(4);
    expect(trazoRedondeado(cerrado, 6)).not.toContain("NaN");
    expect(cerrado).toEqual(copia);
  });
  it("con menos de tres puntos no dibuja nada", () => {
    expect(trazoRedondeado(cuadrado.slice(0, 2), 6)).toBe("");
  });
});
