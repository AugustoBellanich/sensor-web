import { describe, expect, it } from "vitest";

import { mensajeBase } from "@/datos/errores";
import { claveNombreLote, loteConNombre } from "@/datos/nombreLote";

const lotes = [
  { id: "a", name: "S1-18" },
  { id: "b", name: "Lote  Norte" },
];

describe("nombre de lote", () => {
  it("compara sin mayúsculas ni espacios de más, como la base", () => {
    expect(claveNombreLote("  S1-18 ")).toBe("s1-18");
    expect(claveNombreLote("Lote   Norte")).toBe("lote norte");
  });
  it("encuentra el lote que ya usa el nombre", () => {
    expect(loteConNombre(lotes, " s1-18")?.id).toBe("a");
    expect(loteConNombre(lotes, "lote norte")?.id).toBe("b");
    expect(loteConNombre(lotes, "S1-17")).toBeNull();
  });
  it("no choca con el propio lote", () => {
    expect(loteConNombre(lotes, "s1-18", "a")).toBeNull();
  });
  it("el error de la base se dice en español", () => {
    expect(mensajeBase('plot_name_taken: ya hay un lote vigente "S1-18" en este campo')).toMatch(/Ya hay un lote con ese nombre/);
  });
});
