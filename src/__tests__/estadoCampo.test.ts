import { describe, expect, it } from "vitest";

import { tono } from "@/tema/tono";

import { aguaUtilPerfil, type Referencias } from "@/datos/agro";
import {
  COLOR_NIVEL,
  colorLote,
  colorRiego,
  csvTabla,
  filasTabla,
  colorQuieto,
  leyendaCapa,
  loteQuieto,
  ordenarPorAtencion,
  ordenarTabla,
  type EstadoLote,
  type Nivel,
} from "@/datos/estadoCampo";
import { textoEstadoFenologico } from "@/datos/cuaderno";
import casos from "./casos_agua_util.json";

// Copia de sensor-db/supabase/tests/casos_agua_util.json: la base (_agua_util_perfil) tiene que dar lo mismo.
describe("agua útil: casos compartidos con la base (D-171)", () => {
  type Caso = { nombre: string; capas: { valor: number | null; pmp: number | null; cc: number | null; sat: number | null; profundidad: number }[]; pct: number | null; over_cc: number[] };
  for (const c of casos.casos as Caso[]) {
    it(c.nombre, () => {
      const capas = c.capas.map((x) => {
        // Como referencias(): sin alguno de los tres puntos, o con SAT igual a PMP, no hay referencias.
        const refs: Referencias | null = x.pmp == null || x.cc == null || x.sat == null || x.sat === x.pmp ? null : { pmp: x.pmp, cc: x.cc, sat: x.sat };
        return { valor: x.valor, refs, profundidad: x.profundidad };
      });
      const r = aguaUtilPerfil(capas);
      if (c.pct == null) expect(r.pct).toBeNull();
      else expect(r.pct).toBeCloseTo(c.pct, 3);
      expect(r.sobreCC.map((x) => x.profundidad)).toEqual(c.over_cc);
    });
  }
});

function lote(nombre: string, avisos: Nivel, extra: Partial<EstadoLote> = {}): EstadoLote {
  const capa = (level: Nivel, reason = "") => ({ level, reason });
  return {
    id: nombre,
    name: nombre,
    crop: { code: "nogal", name: "Nogal", group: "Frutos secos", variety: "Chandler", planted_year: 2018, phenology: null, phenology_old: null },
    cover: null,
    sites: [],
    water: { pct: 40, min: 40, max: 40, n: 1, sites_b01: 1, calibrated: 1, dispersed: false, over_cc_sites: 0, waterlogged_sites: 0, trend: null, t: null, fresh: true, p: 0.5, p_source: "cultivo", threshold: 50 },
    irrigation: { last_irrigation_at: null, last_rain_at: null, last_at: null, last_rain_mm: null, mm_7d: 0, days: 3 },
    notebook: { withholding: null, last_application: null, damages: [], last_observation: null },
    climate: null,
    network: null,
    layers: {
      avisos: capa(avisos, `avisos ${nombre}`),
      agua: capa("grave", "Agua útil 40 %, bajo el umbral de 50 %"),
      riego: capa("neutro"),
      cultivo: { level: "neutro", reason: "", group: "Frutos secos" },
      cuaderno: capa("neutro"),
    },
    attention: 0,
    ...extra,
  };
}

describe("estado del campo", () => {
  it("ordena por el nivel de Avisos y después por nombre", () => {
    const l = [lote("B", "bien"), lote("C", "grave"), lote("A", "sin_dato"), lote("D", "aviso"), lote("A2", "grave")];
    expect(ordenarPorAtencion(l).map((x) => x.name)).toEqual(["A2", "C", "D", "B", "A"]);
  });

  it("pinta cada capa con su color", () => {
    const l = lote("L", "aviso");
    expect(colorLote(l, "agua")).toBe(COLOR_NIVEL.grave.relleno);
    expect(colorLote(l, "avisos")).toBe(COLOR_NIVEL.aviso.relleno);
    expect(colorLote(l, "cultivo")).toBe(tono("#92400e"));
    expect(colorLote(l, "riego")).toBe(colorRiego(3));
    const sin = lote("S", "sin_dato", { layers: { ...l.layers, agua: { level: "sin_dato", reason: "Sin sensor de suelo" } } });
    expect(colorLote(sin, "agua")).toBe(COLOR_NIVEL.sin_dato.relleno);
  });

  it("en el mapa quedan quietos los lotes sin dato y, en Cuaderno, los que no tienen nada reciente", () => {
    const l = lote("L", "aviso");
    expect(loteQuieto(l, "avisos")).toBe(false);
    expect(loteQuieto(lote("S", "sin_dato"), "avisos")).toBe(true);
    const nada = lote("N", "bien", { layers: { ...l.layers, cuaderno: { level: "neutro", reason: "Nada reciente" } } });
    expect(loteQuieto(nada, "cuaderno")).toBe(true);
    // El gris de "Otros" cultivos es un dato: no se confunde con el de Cuaderno.
    expect(colorQuieto(COLOR_NIVEL.neutro.relleno, "cultivo")).toBe(false);
  });

  it("riego: más oscuro cuanto más reciente", () => {
    expect(colorRiego(0)).toBe(tono("#0369a1"));
    expect(colorRiego(5)).toBe(tono("#0ea5e9"));
    expect(colorRiego(10)).toBe(tono("#7dd3fc"));
    expect(colorRiego(30)).toBe(tono("#e0f2fe"));
    expect(colorRiego(null)).toBe(COLOR_NIVEL.sin_dato.relleno);
  });

  it("la leyenda de Cultivo lista los grupos presentes", () => {
    const l = [lote("A", "bien"), lote("B", "bien", { crop: { code: "olivo", name: "Olivo", group: "Olivo", variety: null, planted_year: null, phenology: null, phenology_old: null } })];
    expect(leyendaCapa("cultivo", l).map((x) => x.texto)).toEqual(["Frutos secos", "Olivo", "Sin cultivo cargado"]);
    expect(leyendaCapa("agua", l).map((x) => x.texto)).toContain("Bajo el umbral");
  });

  it("tabla: ordena con los vacíos al final y baja un CSV con coma decimal", () => {
    const filas = filasTabla([lote("A", "bien", { water: { ...lote("x", "bien").water, pct: 62.25 } }), lote("B", "bien", { water: { ...lote("x", "bien").water, pct: null } }), lote("C", "bien")]);
    expect(ordenarTabla(filas, "agua", true).map((f) => f.lote)).toEqual(["C", "A", "B"]);
    expect(ordenarTabla(filas, "agua", false).map((f) => f.lote)).toEqual(["A", "C", "B"]);
    const csv = csvTabla(filas).split("\n");
    expect(csv[0].startsWith("Lote;Cultivo;Agua útil (%)")).toBe(true);
    expect(csv[1]).toContain(";62,3;");
  });

  it("código fenológico legible", () => {
    expect(textoEstadoFenologico("inicio_floracion")).toBe("Inicio floracion");
    expect(textoEstadoFenologico(undefined)).toBeNull();
  });
});
