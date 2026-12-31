import { describe, expect, it } from "vitest";

import { alCerrarla, ESTADO_INICIAL, leerEstado, pasosVisibles, recuadro, seAbreSola, ubicarTarjeta, type Paso } from "@/datos/guia";
import { GUIAS } from "@/datos/guias";

describe("qué guías se abren solas", () => {
  it("cada una, una vez", () => {
    const e = alCerrarla(ESTADO_INICIAL, "inicio", false);
    expect(seAbreSola(ESTADO_INICIAL, "inicio")).toBe(true);
    expect(seAbreSola(e, "inicio")).toBe(false);
    expect(seAbreSola(e, "lote")).toBe(true);
    expect(alCerrarla(e, "inicio", false).vistas).toEqual(["inicio"]);
  });
  it("al omitir una, no se abre sola ninguna más", () => {
    const e = alCerrarla(ESTADO_INICIAL, "inicio", true);
    expect(seAbreSola(e, "lote")).toBe(false);
    // Verla después con el botón no las vuelve a activar.
    expect(seAbreSola(alCerrarla(e, "lote", false), "campo")).toBe(false);
  });
  it("guardar y leer; lo dañado es como la primera vez", () => {
    const e = alCerrarla(ESTADO_INICIAL, "mapa", true);
    expect(leerEstado(JSON.stringify(e))).toEqual(e);
    for (const x of [null, "", "{", "null", "3", '{"vistas":7}']) expect(leerEstado(x)).toEqual(ESTADO_INICIAL);
  });
});

describe("pasos", () => {
  it("saltea lo que no está en la pantalla", () => {
    const p = pasosVisibles(GUIAS.resumen, (a) => a === "ayuda");
    expect(p.map((x) => x.ancla)).toEqual([undefined, "ayuda"]);
  });
  it("textos según los criterios de interfaz: títulos cortos, hasta dos oraciones", () => {
    for (const g of Object.values(GUIAS))
      for (const p of g) {
        expect(p.titulo.split(" ").length, p.titulo).toBeLessThanOrEqual(4);
        expect(p.titulo.endsWith("."), p.titulo).toBe(false);
        expect(p.texto.length, p.texto).toBeLessThanOrEqual(135);
      }
  });
  it("hasta 6 pasos por guía", () => {
    for (const [clave, g] of Object.entries(GUIAS)) expect(g.length, clave).toBeLessThanOrEqual(6);
  });
  it("lo que señala cada paso está marcado en una pantalla, y no quedan marcas sin paso", () => {
    const fuentes = import.meta.glob<string>("../{paginas,componentes}/**/*.tsx", { query: "?raw", import: "default", eager: true });
    const marcas = new Set(Object.values(fuentes).flatMap((t) => [...t.matchAll(/(?:^|\s)(?:data-)?guia="([\w-]+)"/g)].map((m) => m[1])));
    const anclas = new Set(Object.values(GUIAS).flatMap((g) => (g as readonly Paso[]).flatMap((p) => p.ancla ?? [])));
    marcas.delete("ancla"); // el ejemplo del comentario de Guia.tsx
    expect([...marcas].sort()).toEqual([...anclas].sort());
  });
});

describe("posición de la tarjeta", () => {
  const pantalla = { ancho: 1000, alto: 800 };
  const t = { ancho: 300, alto: 150 };
  const dentro = (p: { x: number; y: number }) =>
    p.x >= 12 && p.y >= 12 && p.x + t.ancho <= pantalla.ancho - 12 && p.y + t.alto <= pantalla.alto - 12;
  it("debajo, arriba, al costado o encima, siempre en pantalla", () => {
    expect(ubicarTarjeta({ x: 400, y: 100, ancho: 100, alto: 50 }, t, pantalla)).toEqual({ x: 300, y: 162 });
    expect(ubicarTarjeta({ x: 400, y: 700, ancho: 100, alto: 50 }, t, pantalla)).toEqual({ x: 300, y: 538 });
    expect(ubicarTarjeta({ x: 20, y: 20, ancho: 500, alto: 760 }, t, pantalla).x).toBe(532);
    expect(ubicarTarjeta({ x: 480, y: 20, ancho: 500, alto: 760 }, t, pantalla).x).toBe(168);
    expect(ubicarTarjeta({ x: 4, y: 4, ancho: 992, alto: 792 }, t, pantalla)).toEqual({ x: 350, y: 638 });
    for (const x of [0, 480, 960]) for (const y of [0, 390, 780]) expect(dentro(ubicarTarjeta({ x, y, ancho: 40, alto: 20 }, t, pantalla))).toBe(true);
  });
  it("sin nada que señalar, al centro", () => {
    expect(ubicarTarjeta(null, t, pantalla)).toEqual({ x: 350, y: 325 });
  });
  it("el recuadro no se sale de la pantalla y, fuera de ella, no hay", () => {
    expect(recuadro({ x: 0, y: 0, ancho: 1000, alto: 2000 }, pantalla)).toEqual({ x: 4, y: 4, ancho: 992, alto: 792 });
    expect(recuadro({ x: 10, y: 900, ancho: 50, alto: 50 }, pantalla)).toBeNull();
    expect(recuadro({ x: 10, y: 10, ancho: 0, alto: 0 }, pantalla)).toBeNull();
  });
});
