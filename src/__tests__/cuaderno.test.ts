// Funciones puras de src/datos/cuaderno.ts (mismo archivo en sensor-app, probado con jest).
import { describe, expect, it, vi } from "vitest";

vi.mock("../datos/supabase", () => ({ supabase: {} }));

import {
  armarEventoCuaderno,
  camposVisibles,
  carenciaVigente,
  csvAplicaciones,
  kgCosecha,
  mensajeCuaderno,
  resumenEvento,
  sugerirProductos,
  textoCarencia,
  valoresDe,
  type EventoCuaderno,
} from "../datos/cuaderno";

const HOY = "2026-12-13";

describe("armar el evento", () => {
  it("aplicación con lo obligatorio, números con coma y hora", () => {
    const r = armarEventoCuaderno(
      { tipo: "aplicacion", fecha: "2026-12-10", hora: "07:30", valores: { product: " Cobre X ", dose: "1,5", dose_unit: "L/ha", withholding_days: "14", target: "" }, notas: "" },
      HOY,
      "id-1",
    );
    expect(r).toEqual({
      ok: true,
      evento: { client_id: "id-1", kind: "aplicacion", occurred_on: "2026-12-10", occurred_time: "07:30", data: { product: "Cobre X", dose: 1.5, dose_unit: "L/ha", withholding_days: 14 }, notes: null },
    });
  });
  it("pide lo obligatorio y revisa rangos", () => {
    const f = (valores: Record<string, string>) => armarEventoCuaderno({ tipo: "aplicacion", fecha: "2026-12-10", valores, notas: "" }, HOY);
    expect(f({ dose: "1", dose_unit: "L/ha" })).toEqual({ ok: false, mensaje: "Falta producto comercial." });
    expect(f({ product: "A", dose: "0", dose_unit: "L/ha" })).toEqual({ ok: false, mensaje: "Dosis: mayor que 0." });
    expect(f({ product: "A", dose: "x", dose_unit: "L/ha" })).toEqual({ ok: false, mensaje: "Dosis: escribí un número." });
    expect(f({ product: "A", dose: "1", dose_unit: "L/ha", withholding_days: "2,5" })).toEqual({ ok: false, mensaje: "Carencia (días): un número entero." });
  });
  it("la fecha no puede ser futura y la hora va solo en aplicaciones", () => {
    expect(armarEventoCuaderno({ tipo: "labor", fecha: "2026-12-14", valores: { type: "poda" }, notas: "" }, HOY)).toEqual({ ok: false, mensaje: "La fecha no puede ser futura." });
    const r = armarEventoCuaderno({ tipo: "labor", fecha: "2026-12-13", hora: "08:00", valores: { type: "poda" }, notas: "" }, HOY);
    expect(r.ok && r.evento.occurred_time).toBe(null);
  });
  it("lo que depende de otro dato entra solo si corresponde", () => {
    expect(camposVisibles("labor", { type: "poda" }).map((c) => c.clave)).toEqual(["type"]);
    expect(armarEventoCuaderno({ tipo: "labor", fecha: HOY, valores: { type: "otra" }, notas: "" }, HOY)).toEqual({ ok: false, mensaje: "Falta cuál." });
    const r = armarEventoCuaderno({ tipo: "cosecha", fecha: HOY, valores: { quantity: "100", unit: "kg", kg_per_unit: "20" }, notas: "" }, HOY);
    expect(r.ok && r.evento.data).toEqual({ quantity: 100, unit: "kg" });
  });
  it("una observación necesita algo", () => {
    expect(armarEventoCuaderno({ tipo: "observacion", fecha: HOY, valores: {}, notas: " " }, HOY).ok).toBe(false);
    expect(armarEventoCuaderno({ tipo: "observacion", fecha: HOY, valores: {}, notas: "Brotación pareja" }, HOY).ok).toBe(true);
  });
  it("sí/no se manda como booleano y vuelve al formulario", () => {
    const r = armarEventoCuaderno({ tipo: "fertilizacion", fecha: HOY, valores: { product: "Compost", dose: "10", dose_unit: "t/ha", method: "suelo", organic: true }, notas: "" }, HOY);
    expect(r.ok && r.evento.data.organic).toBe(true);
    expect(valoresDe({ kind: "fertilizacion", data: { product: "Compost", dose: 2.5, organic: true } })).toEqual({ product: "Compost", dose: "2,5", organic: true });
  });
});

describe("mostrar", () => {
  it("kg de una cosecha", () => {
    expect(kgCosecha({ quantity: 2, unit: "t" })).toBe(2000);
    expect(kgCosecha({ quantity: 10, unit: "bins", kg_per_unit: 400 })).toBe(4000);
    expect(kgCosecha({ quantity: 10, unit: "cajas" })).toBe(null);
  });
  it("una línea por evento", () => {
    expect(resumenEvento({ kind: "aplicacion", data: { product: "Cobre X", dose: 1.5, dose_unit: "cm3/100L", withholding_days: 14 }, notes: null })).toBe(
      "Cobre X · 1,5 cm³/100 L · carencia 14 días",
    );
    expect(resumenEvento({ kind: "cosecha", data: { quantity: 10, unit: "bins", kg_per_unit: 400 }, notes: "buena", kg_per_ha: 2000 })).toBe(
      "10 bins (4.000 kg) · 2.000 kg/ha · buena",
    );
    expect(resumenEvento({ kind: "labor", data: { type: "otra", other: "Atado" }, notes: null })).toBe("Atado");
    expect(resumenEvento({ kind: "dano", data: { cause: "granizo", percent: 30 }, notes: null })).toBe("Granizo · 30 %");
  });
  it("carencia", () => {
    expect(textoCarencia("2026-12-20", 14)).toBe("Se puede cosechar desde el 03/01/2027.");
    expect(textoCarencia("2026-12-20", null)).toBe(null);
    const ev = [
      { id: "a", kind: "aplicacion" as const, occurred_on: "2026-12-01", data: { product: "A", withholding_days: 10 }, voided_at: null },
      { id: "b", kind: "aplicacion" as const, occurred_on: "2026-12-05", data: { product: "B", withholding_days: 20 }, voided_at: null },
      { id: "c", kind: "aplicacion" as const, occurred_on: "2026-12-06", data: { product: "C", withholding_days: 60 }, voided_at: "x" },
    ];
    expect(carenciaVigente(ev, "2026-12-08")).toEqual({ producto: "B", aplicada: "2026-12-05", desde: "2026-12-25" });
    expect(carenciaVigente(ev, "2026-12-25")).toBe(null);
    expect(carenciaVigente(ev, "2026-11-30")).toBe(null);
  });
  it("sugiere primero lo del campo, sin repetir ni acentos", () => {
    expect(sugerirProductos("cob", ["Cobre X", "Captan"], ["cobre x", "Cobre Y", "Abamectina"])).toEqual(["Cobre X", "Cobre Y"]);
    expect(sugerirProductos("Cobre X", ["Cobre X"], [])).toEqual([]);
    expect(sugerirProductos("", ["Úrea"], ["urea"])).toEqual(["Úrea"]);
  });
  it("mensajes de la base nombran el dato", () => {
    expect(mensajeCuaderno("field_required: dose_unit")).toBe("Falta unidad de la dosis.");
    expect(mensajeCuaderno("invalid_field: percent")).toBe("Revisá daño estimado (% del lote).");
    expect(mensajeCuaderno("plot_ended: algo")).toContain("terminó");
    expect(mensajeCuaderno("plot_event_voided")).toBe("Ese evento está anulado.");
  });
});

describe("planilla de aplicaciones", () => {
  it("una fila por aplicación sin lo anulado, ordenada por fecha", () => {
    const base = {
      client_id: "c", plot_id: "p", notes: null, created_by_name: null, created_at: "", updated_at: "", void_reason: null,
      crop_code: "olivo", crop_name: "Olivo", area_ha: 2.5, harvest_kg: null, kg_per_ha: null, withholding: null, occurred_time: null,
    };
    const ev: EventoCuaderno[] = [
      { ...base, id: "2", kind: "aplicacion", plot_name: "Lote 1", occurred_on: "2026-12-10", data: { product: "B; dos", dose: 1.5, dose_unit: "L/ha", withholding_days: 7 }, voided_at: null, harvest_from: "2026-12-17" },
      { ...base, id: "1", kind: "aplicacion", plot_name: "Lote 1", occurred_on: "2026-12-01", data: { product: "A", dose: 2, dose_unit: "kg/ha" }, voided_at: null, harvest_from: null },
      { ...base, id: "3", kind: "aplicacion", plot_name: "Lote 1", occurred_on: "2026-12-02", data: { product: "Z", dose: 2, dose_unit: "kg/ha" }, voided_at: "x", harvest_from: null },
      { ...base, id: "4", kind: "labor", plot_name: "Lote 1", occurred_on: "2026-12-03", data: { type: "poda" }, voided_at: null, harvest_from: null },
    ];
    const filas = csvAplicaciones(ev, "Registro").split("\n");
    expect(filas[0]).toBe("﻿Registro");
    expect(filas).toHaveLength(5);
    expect(filas[2].startsWith("01/12/2026;;Lote 1;Olivo;2,5;A;;;2;kg/ha;")).toBe(true);
    expect(filas[3]).toContain(';"B; dos";');
    expect(filas[3]).toContain(";7;17/12/2026;");
  });
});
