// Carga por unidades de riego (D-147): lo que se arma antes de mandarlo a la base. La web y la app
// tienen la misma prueba (en la app, con jest).
import { describe, expect, it, vi } from "vitest";

vi.mock("@/datos/supabase", () => ({ supabase: {}, URL_BASE: "https://x.supabase.co" }));

import { armarCarga, avisoLectura, conReparto, mensajeUnidades, textoLotesUnidad, unidadesDelLote, type RiegoDelCampo, type Unidad } from "@/datos/unidades";

const AHORA = new Date("2026-12-10T15:00:00Z");
const base = {
  fecha: "2026-12-10",
  hora: "08:00",
  forma: "horas" as const,
  duracion: "",
  medidorDesde: "",
  medidorHasta: "",
  volumen: "",
  lamina: "",
  caudal: "",
  notas: "",
};

const unidad = (u: Partial<Unidad>): Unidad => ({
  id: "u1",
  name: "Sector 1",
  kind: "sector",
  meter_id: null,
  meter_name: null,
  nominal_flow_lps: null,
  notes: null,
  archived_at: null,
  plots: [],
  area_ha: 0,
  ...u,
});

describe("armarCarga", () => {
  it("toma las horas de cada unidad sin pedir las del riego", () => {
    const r = armarCarga(base, { unidades: [{ id: "u1", duracion: "2" }, { id: "u2", duracion: "1:30" }] }, null, AHORA, "id-1");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.carga.units).toEqual([
      { unit_id: "u1", duration_min: 120 },
      { unit_id: "u2", duration_min: 90 },
    ]);
    expect(r.carga.duration_min).toBeNull();
    expect(r.carga.plot_ids).toBeUndefined();
    expect(r.carga.client_id).toBe("id-1");
    expect(r.carga.started_at).toBe("2026-12-10T08:00:00-03:00");
  });

  it("sin horas en ninguna parte, las pide", () => {
    const r = armarCarga(base, { unidades: [{ id: "u1", duracion: "" }] }, null, AHORA);
    expect(r).toEqual({ ok: false, mensaje: "Poné las horas del riego, o las de cada unidad." });
  });

  it("con las horas del riego, las unidades sin horas usan esas", () => {
    const r = armarCarga({ ...base, duracion: "3" }, { unidades: [{ id: "u1", duracion: "" }, { id: "u2", duracion: "1" }] }, null, AHORA);
    expect(r.ok && r.carga.duration_min).toBe(180);
    expect(r.ok && r.carga.units).toEqual([
      { unit_id: "u1", duration_min: null },
      { unit_id: "u2", duration_min: 60 },
    ]);
  });

  it("rechaza horas de unidad mal escritas", () => {
    const r = armarCarga({ ...base, duracion: "3" }, { unidades: [{ id: "u1", duracion: "dos" }] }, null, AHORA);
    expect(r.ok).toBe(false);
  });

  it("pide al menos una unidad o un lote", () => {
    expect(armarCarga(base, { unidades: [] }, null, AHORA)).toEqual({ ok: false, mensaje: "Elegí al menos una unidad." });
    expect(armarCarga(base, { lotes: [] }, null, AHORA)).toEqual({ ok: false, mensaje: "Elegí al menos un lote." });
  });

  it("con medidor, la lectura final tiene que ser mayor y lleva el medidor", () => {
    const f = { ...base, forma: "caudalimetro" as const, medidorDesde: "100", medidorHasta: "100" };
    expect(armarCarga(f, { lotes: ["a", "b"] }, "m1", AHORA)).toEqual({
      ok: false,
      mensaje: "La lectura final tiene que ser mayor que la inicial.",
    });
    const r = armarCarga({ ...f, medidorHasta: "350,5" }, { lotes: ["a", "b"] }, "m1", AHORA);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.carga.meter_id).toBe("m1");
    expect(r.carga.meter_end_m3).toBe(350.5);
    expect(r.carga.plot_ids).toEqual(["a", "b"]);
    expect(r.carga.units).toBeUndefined();
  });

  it("sin caudalímetro no manda medidor", () => {
    const r = armarCarga({ ...base, forma: "volumen", volumen: "500" }, { lotes: ["a", "b"] }, "m1", AHORA);
    expect(r.ok && r.carga.meter_id).toBeNull();
  });
});

describe("conReparto", () => {
  it("por unidades siempre; por lotes, con volumen en más de uno", () => {
    expect(conReparto({ unidades: [{ id: "u1", duracion: "" }] }, "horas")).toBe(true);
    expect(conReparto({ unidades: [] }, "horas")).toBe(false);
    expect(conReparto({ lotes: ["a", "b"] }, "volumen")).toBe(true);
    expect(conReparto({ lotes: ["a", "b"] }, "caudalimetro")).toBe(true);
    expect(conReparto({ lotes: ["a", "b"] }, "horas")).toBe(false);
    expect(conReparto({ lotes: ["a"] }, "volumen")).toBe(false);
  });
});

describe("avisoLectura", () => {
  const ultima = { meter_end_m3: 1200, started_at: "2026-12-08T11:00:00Z", group_id: "g" };
  it("avisa si la lectura al empezar es menor que la última", () => {
    expect(avisoLectura(1100, ultima)).toMatch(/menor que la última cargada .*1200 m³ el 8\/12\/2026/);
  });
  it("no avisa si sigue o si no hay lecturas", () => {
    expect(avisoLectura(1200, ultima)).toBeNull();
    expect(avisoLectura(1100, null)).toBeNull();
    expect(avisoLectura(null, ultima)).toBeNull();
  });
});

describe("unidades del lote y textos", () => {
  const r: RiegoDelCampo = {
    on: "2026-12-10",
    can_edit: true,
    meters: [],
    warnings: [],
    units: [
      unidad({
        plots: [
          { plot_id: "a", plot_name: "L1", irrigated_area_ha: null, area_ha: 2, valid_from: "2026-12-01", valid_to: null },
          { plot_id: "b", plot_name: "L2", irrigated_area_ha: 1.5, area_ha: 1.5, valid_from: "2026-12-01", valid_to: null },
        ],
        area_ha: 3.5,
      }),
      unidad({ id: "u2", name: "Vieja", archived_at: "2026-11-01", plots: [{ plot_id: "a", plot_name: "L1", irrigated_area_ha: null, area_ha: 2, valid_from: "2026-01-01", valid_to: null }] }),
    ],
  };
  it("solo las unidades activas", () => {
    expect(unidadesDelLote(r, "a").map((x) => x.unidad.name)).toEqual(["Sector 1"]);
    expect(unidadesDelLote(r, "b")[0].parte).toBe(1.5);
    expect(unidadesDelLote(r, "c")).toEqual([]);
    expect(unidadesDelLote(null, "a")).toEqual([]);
  });
  it("lista los lotes con su parte", () => {
    expect(textoLotesUnidad(r.units[0])).toBe("L1 y L2 (1,50 ha) · 3,50 ha");
    expect(textoLotesUnidad(unidad({}))).toBe("Sin lotes");
  });
});

describe("mensajeUnidades", () => {
  it("nombra el dato que falta", () => {
    expect(mensajeUnidades("field_required: duration_min")).toBe("Falta las horas.");
    expect(mensajeUnidades("invalid_field: nominal_flow_lps")).toBe("Revisá el caudal nominal.");
    expect(mensajeUnidades("unit_without_plots")).toMatch(/no tiene lotes/);
  });
});
