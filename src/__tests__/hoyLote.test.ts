import { describe, expect, it } from "vitest";

import type { DatoAhora } from "@/datos/datoAhora";
import type { EstadoLote, Nivel, SitioEstado } from "@/datos/estadoCampo";
import { aguaHoy, avisosHoy, riegoHoy, temperaturasHoy, ultimaDelLote } from "@/datos/hoyLote";

const AHORA = Date.parse("2026-12-30T21:00:00Z");
const sitio = (id: string, capas = 3, unit: "hv" | "mv" = "hv"): SitioEstado => ({
  id, name: id, t: "2026-12-30T20:40:00Z", water: { unit, t: null, pct: capas ? 50 : null, over_cc: [], capas, trend: null },
});
const AGUA: EstadoLote["water"] = {
  pct: 62.4, min: 62.4, max: 62.4, n: 1, sites_b01: 1, calibrated: 1, dispersed: false, over_cc_sites: 0, waterlogged_sites: 0, trend: "secando", t: null, fresh: true, p: 0.4, p_source: "cultivo", threshold: 60,
};
const SECO: EstadoLote["irrigation"] = { last_irrigation_at: null, last_rain_at: null, last_at: null, last_rain_mm: null, mm_7d: 0, days: null };

function lote(nivelAgua: Nivel, extra: Partial<EstadoLote> = {}): EstadoLote {
  const capa = { level: "neutro" as Nivel, reason: "" };
  return {
    id: "l", name: "L", crop: null, cover: null, sites: [sitio("a")], water: AGUA, irrigation: SECO,
    notebook: { withholding: null, last_application: null, damages: [], last_observation: null },
    climate: null, network: null, attention: 0,
    layers: { avisos: capa, agua: { level: nivelAgua, reason: "" }, riego: capa, cultivo: capa, cuaderno: capa },
    ...extra,
  };
}

describe("agua útil de hoy", () => {
  it("dice cómo está contra el umbral y hacia dónde va", () => {
    expect(aguaHoy(lote("aviso"))).toMatchObject({ valor: "62 %", detalle: ["Cerca del umbral de 60 %, secando"], falta: null });
    expect(aguaHoy(lote("grave"))!.detalle[0]).toBe("Bajo el umbral de 60 %, secando");
    expect(aguaHoy(lote("bien", { water: { ...AGUA, trend: null } }))!.detalle).toEqual(["Umbral: 60 %"]);
  });
  it("cuánto falta para el umbral, o la pregunta de la base si el suelo no se secó", () => {
    const con = (d: object) => aguaHoy(lote("bien", { water: { ...AGUA, trend: null, days_to_threshold: { rules_version: 1, ...d } as never } }))!.detalle;
    expect(con({ state: "estimado", days: 6, text: "Unos 6 días" })).toEqual(["Umbral: 60 %", "Hasta el umbral: unos 6 días"]);
    expect(con({ state: "sin_secado_limpio", since: "2026-12-26", text: "El suelo no se secó" })).toEqual(["Umbral: 60 %", "El suelo no se secó"]);
    expect(con({ state: "sin_secado_limpio", text: "Se estima después de 2 días" })).toEqual(["Umbral: 60 %"]);
    expect(con({ state: "ya_bajo_umbral", text: "Ya está bajo el umbral" })).toEqual(["Umbral: 60 %"]);
  });
  it("con varios sitios, el rango y cuántos entran", () => {
    const l = lote("bien", { water: { ...AGUA, min: 40, max: 80, n: 2, sites_b01: 3, trend: null } });
    expect(aguaHoy(l)!.detalle).toEqual(["Umbral: 60 %", "Entre 40 y 80 % en 2 sitios", "Con 2 de 3 sitios"]);
  });
  it("sin poder calcularla, dice qué falta y en qué sitio", () => {
    const sin = { ...AGUA, pct: null, n: 0, calibrated: 0 };
    expect(aguaHoy(lote("sin_dato", { water: sin, sites: [sitio("x", 0)] }))).toMatchObject({ valor: null, falta: { sitio: "x", texto: "Faltan la capacidad de campo y el punto de marchitez" } });
    expect(aguaHoy(lote("sin_dato", { water: sin, sites: [sitio("x", 0, "mv")] }))!.falta!.texto).toBe("Falta calibrar las sondas");
    expect(aguaHoy(lote("sin_dato", { water: { ...sin, calibrated: 1 } }))).toMatchObject({ detalle: ["Sin lecturas en las últimas 24 h"], falta: null });
  });
  it("sin sensor de suelo no se habla de agua útil", () => {
    expect(aguaHoy(lote("sin_dato", { water: { ...AGUA, sites_b01: 0 } }))).toBeNull();
  });
});

describe("último riego o lluvia", () => {
  it("lluvia, sin repetir la lámina de la semana", () => {
    const l = lote("bien", { irrigation: { ...SECO, last_rain_at: "2026-12-26T12:00:00Z", last_at: "2026-12-26T12:00:00Z", last_rain_mm: 0.5, mm_7d: 0.5, days: 4 } });
    expect(riegoHoy(l)).toEqual({ que: "lluvia", etiqueta: "Última lluvia", valor: "Hace 4 días", detalle: ["0,5 mm", "Sin riegos cargados en el año"] });
  });
  it("lluvia después de un riego, y riego después de una lluvia", () => {
    // 01:00 UTC del 21 es todavía el 20 en la Argentina.
    const i = { ...SECO, last_irrigation_at: "2026-12-21T01:00:00Z", last_rain_at: "2026-12-29T12:00:00Z", last_at: "2026-12-29T12:00:00Z", last_rain_mm: 3, mm_7d: 3, days: 1 };
    expect(riegoHoy(lote("bien", { irrigation: i }))).toMatchObject({ valor: "Ayer", detalle: ["3 mm", "Último riego: 20/12"] });
    const r = { ...i, last_irrigation_at: "2026-12-30T12:00:00Z", last_at: "2026-12-30T12:00:00Z", mm_7d: 15, days: 0 };
    expect(riegoHoy(lote("bien", { irrigation: r }))).toEqual({ que: "riego", etiqueta: "Último riego", valor: "Hoy", detalle: ["15 mm en 7 días"] });
  });
  it("sin nada cargado, nada", () => expect(riegoHoy(lote("bien"))).toBeNull());
});

describe("temperatura y avisos", () => {
  const d = (id: string, x: Partial<DatoAhora>): [string, DatoAhora] => [
    id,
    { site_id: id, device_id: id, device_type: "B01", reading_at: "2026-12-30T20:40:00Z", air_temp: null, humidity: null, soil_temp: null, e1_hv: null, e2_hv: null, e3_hv: null, e1_depth: null, e2_depth: null, e3_depth: null, ...x },
  ];
  it("entre sitios va el rango, sin promediar, y una lectura vieja no cuenta", () => {
    const l = lote("bien", { sites: [sitio("a"), sitio("b"), sitio("c")] });
    const datos = new Map([d("a", { soil_temp: 27.25 }), d("b", { soil_temp: 29.31 }), d("c", { soil_temp: 12, reading_at: "2026-12-30T15:00:00Z" }), d("otro", { soil_temp: 5 })]);
    expect(temperaturasHoy(l, datos, AHORA)).toEqual([{ que: "tempSuelo", etiqueta: "Temp. del suelo", valor: "27,3 a 29,3 °C", detalle: ["En 2 sitios"] }]);
  });
  it("aire con su humedad y la mínima", () => {
    const l = lote("bien", { climate: { site_id: "a", t: "", air_temp: 31, humidity: 40, min_24h: 19.24 } });
    expect(temperaturasHoy(l, new Map([d("a", { air_temp: 31.2, humidity: 40.4 })]), AHORA)).toEqual([
      { que: "temperatura", etiqueta: "Temp. del aire", valor: "31,2 °C", detalle: ["Humedad 40 %", "Mínima de 24 h: 19,2 °C"] },
    ]);
    expect(temperaturasHoy(l, new Map(), AHORA)).toEqual([]);
  });
  it("los avisos, el grave primero y sin repetir el del agua útil", () => {
    const l = lote("grave");
    l.layers.avisos = {
      level: "grave", reason: "",
      items: [
        { level: "aviso", layer: "red", reason: "B01-1: Datos con cortes" },
        { level: "grave", layer: "agua", reason: "Agua útil 40 %, bajo el umbral de 60 %" },
        { level: "grave", layer: "cuaderno", reason: "No cosechar hasta el 05/01 (Cobre)" },
      ],
    };
    expect(avisosHoy(l).map((x) => x.layer)).toEqual(["cuaderno", "red"]);
  });
  it("la hora es la de la lectura más nueva", () => {
    expect(ultimaDelLote(lote("bien", { sites: [sitio("a"), { ...sitio("b"), t: "2026-12-30T21:00:00Z" }, { ...sitio("c"), t: null }] }))).toBe("2026-12-30T21:00:00Z");
    expect(ultimaDelLote(lote("bien", { sites: [] }))).toBeNull();
  });
});
