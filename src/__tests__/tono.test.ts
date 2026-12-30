import { describe, expect, it } from "vitest";

import { contraste } from "@/datos/anillo";
import { esOscuro } from "@/tema/tema";
import { hexTono, hojaDeTonos, tono } from "@/tema/tono";
import { TONOS } from "@/tema/tonos";

const TARJETA = TONOS["#ffffff"];
// Fondos, bordes, pistas y la escala de riego del mapa: no son texto.
const NO_TEXTO = ["#ffffff", "#f8fafc", "#fafbfc", "#f1f5f9", "#eef1f5", "#e6eaf0", "#e2e8f0", "#cbd5e1", "#94a3b8", "#f0f9ff", "#fffbeb", "#fde68a", "#fecaca", "#a7f3d0", "#0ea5e9", "#7dd3fc", "#e0f2fe"];

describe("tonos del modo oscuro", () => {
  it("todo color de texto o ícono se lee sobre la tarjeta y sobre un campo (4,5 : 1)", () => {
    const bajos = Object.entries(TONOS)
      .filter(([c]) => !NO_TEXTO.includes(c))
      .filter(([, o]) => contraste(o, TARJETA) < 4.5 || contraste(o, TONOS["#f1f5f9"]) < 4.5)
      .map(([c, o]) => `${c} → ${o}`);
    expect(bajos).toEqual([]);
  });
  it("texto blanco sobre el botón principal y texto ámbar sobre su aviso", () => {
    expect(contraste("#ffffff", "#0b72ab")).toBeGreaterThanOrEqual(4.5);
    expect(contraste(TONOS["#92400e"], TONOS["#fffbeb"])).toBeGreaterThanOrEqual(4.5);
  });
  it("los colores de una misma serie siguen siendo distintos", () => {
    const sondas = ["#2563eb", "#16a34a", "#ea580c"].map((c) => hexTono(c, true));
    expect(new Set(sondas).size).toBe(3);
  });
  it("variable si cambia con el modo; el mismo color si no", () => {
    expect(tono("#b91c1c")).toBe("var(--t-b91c1c)");
    expect(tono("#7d9a3e")).toBe("#7d9a3e");
    expect(hexTono("var(--t-b91c1c)", false)).toBe("#b91c1c");
    expect(hexTono(tono("#b91c1c"), true)).toBe("#f87171");
    expect(hojaDeTonos()).toContain(".tema-claro{--t-ffffff:#ffffff");
  });
  it("automático sigue al sistema", () => {
    expect([esOscuro("claro", true), esOscuro("oscuro", false), esOscuro("auto", true), esOscuro("auto", false)]).toEqual([false, true, true, false]);
  });
});
