import { describe, expect, it } from "vitest";

import { agruparPorCampo, compararSitios, diferencia, GRUPOS_REGLAS, nombreModelo, reglasSinNombre, valorRegla, type Par } from "@/datos/modeloPronostico";

const par = (x: Partial<Par>): Par => ({ site_id: "s1", variable: "temp_c", valid_at: "2026-12-29T15:00:00Z", lead_day: 1, forecast: 28, observed: 30, ...x });
/** Las claves de la versión 2 de forecast_rules. */
const V2 = {
  fresco_c: 20, helada_c: 2, lluvia_mm: 2, caluroso_c: 32, delta_t_max: 8, delta_t_min: 2, lluvia_prob: 50, nublado_pct: 70, soleado_pct: 30,
  ventoso_kmh: 40, aplicar_min_h: 2, corrida_max_h: 18, umbrales_frio: [0, 2], lluvia_seca_mm: 0.2, umbrales_calor: [35], viento_max_kmh: 15,
  viento_min_kmh: 3, aplicar_desde_h: 7, aplicar_hasta_h: 20, calor_extremo_c: 38, secado_espera_h: 24, secado_min_dias: 2, umbral_max_dias: 14,
  aplicar_horizonte_h: 48, secado_ventana_dias: 7, lluvia_importante_mm: 10, lluvia_importante_prob: 50,
};
const regla = (clave: string) => GRUPOS_REGLAS.flatMap((g) => g.reglas).find((r) => r.claves[0] === clave)!;

describe("modelo de pronóstico", () => {
  it("diferencia: con signo y sin signo", () => {
    expect(diferencia([])).toBeNull();
    expect(diferencia([{ forecast: 28, observed: 30 }, { forecast: 31, observed: 30 }])).toEqual({ media: -0.5, error: 1.5, n: 2 });
  });

  it("compara cada C01 por variable, plazo y hora argentina", () => {
    const r = compararSitios([
      par({}),
      par({ valid_at: "2026-12-30T15:00:00Z", forecast: 26 }),
      par({ valid_at: "2026-12-30T02:00:00Z", forecast: 20, observed: 20 }), // 23 h del 29/12
      par({ lead_day: 2, forecast: 27 }),
      par({ variable: "rh_pct", forecast: 50, observed: 45 }),
      par({ site_id: "s2" }),
    ]);
    expect(r.map((x) => x.sitio)).toEqual(["s1", "s2"]);
    expect(r[0].dias).toBe(2);
    expect(r[0].porHora[12]).toEqual({ media: -3, error: 3, n: 2 });
    expect(r[0].porHora[23]?.media).toBe(0);
    expect(r[0].porHora[0]).toBeNull();
    expect(r[0].resumen.map((x) => [x.variable, x.plazo, x.dif.n])).toEqual([["temp_c", 1, 3], ["temp_c", 2, 1], ["rh_pct", 1, 1]]);
  });

  it("agrupa por campo y dice por qué falta la comparación", () => {
    const ahora = Date.parse("2026-12-30T20:00:00Z");
    const campo = (id: string, name: string, x = {}) => ({ id, name, lat: -28, archived_at: null, ...x });
    const sitio = (id: string, establishment_id: string) => ({ id, name: `Sitio ${id}`, establishment_id, lat: null });
    const c01 = (id: string, establishment_id: string, site_id: string, last_reading_at: string | null, type = "C01") => ({ id, type, site_id, site_name: null, establishment_id, last_reading_at });
    const r = agruparPorCampo(
      [
        campo("m", "Campo Milkaut"),
        campo("e", "EEA"),
        campo("n", "Nuevo", { lat: null }),
        campo("p", "Por empezar"),
        campo("v", "Viejo", { archived_at: "2026-12-01T00:00:00Z" }),
      ],
      [sitio("s1", "e"), sitio("s2", "e"), sitio("s3", "m"), sitio("s4", "p")],
      [
        c01("C01-A", "e", "s1", "2026-12-30T19:50:00Z"),
        c01("C01-B", "e", "s2", null),
        c01("C01-249376", "m", "s3", "2026-12-15T17:03:47Z"),
        c01("B01-X", "n", "s9", "2026-12-30T19:50:00Z", "B01"),
        c01("C01-P", "p", "s4", "2026-12-30T19:50:00Z"),
      ],
      compararSitios([par({ site_id: "s1" })]),
      ahora,
    );
    expect(r.map((c) => [c.nombre, c.sitios.map((s) => s.nombre), c.notas])).toEqual([
      ["EEA", ["Sitio s1"], ["C01-B todavía no mandó datos."]],
      ["Campo Milkaut", [], ["C01-249376 no manda desde el 15/12."]],
      ["Nuevo", [], ["Sin ubicación: no tiene pronóstico.", "Sin C01: no hay con qué comparar."]],
      ["Por empezar", [], ["C01-P manda datos: se compara cada noche."]],
    ]);
  });

  it("un campo archivado queda solo si tiene horas comparadas", () => {
    const viejo = [{ id: "v", name: "Viejo", lat: -28, archived_at: "2026-12-29T00:00:00Z" }];
    const sitios = [{ id: "s1", name: "Clima", establishment_id: "v", lat: null }];
    expect(agruparPorCampo(viejo, sitios, [], [], 0)).toEqual([]);
    expect(agruparPorCampo(viejo, sitios, [], compararSitios([par({})]), 0)[0].notas).toEqual(["Ya no tiene un C01: no se suman días."]);
  });

  it("reglas: valor, rango, lista y versión sin esa clave", () => {
    expect(valorRegla(regla("caluroso_c"), V2)).toBe("32 °C");
    expect(valorRegla(regla("delta_t_min"), V2)).toBe("2 a 8 °C");
    expect(valorRegla(regla("umbrales_frio"), V2)).toBe("0 y 2 °C");
    expect(valorRegla(regla("lluvia_seca_mm"), V2)).toBe("0,2 mm/h");
    expect(valorRegla(regla("calor_extremo_c"), { fresco_c: 20 })).toBeNull();
  });

  it("todas las reglas vigentes tienen nombre; una nueva se avisa", () => {
    expect(reglasSinNombre(V2)).toEqual([]);
    expect(reglasSinNombre({ ...V2, granizo: 1 })).toEqual(["granizo"]);
  });

  it("un modelo sin nombre sale con su código", () => {
    expect(nombreModelo("icon_seamless")).toBe("ICON (Alemania)");
    expect(nombreModelo("otro")).toBe("otro");
  });
});
