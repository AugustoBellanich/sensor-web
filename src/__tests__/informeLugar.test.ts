import { describe, expect, it, vi } from "vitest";

import type { Electrodo } from "@/datos/agro";
import type { SistemaRiego } from "@/datos/campos";
import type { MedicionCopa } from "@/datos/copa";
import { cortes } from "@/datos/informeEjes";
import { familiaDe, fichaCampo, filasSuelo, textoCopa, textoNiveles, textoSistema, type Lugar } from "@/datos/informeLugar";
import { largoEscala, mapaFijo } from "@/datos/mapaFijo";
import type { SueloDeLote } from "@/datos/suelo";

vi.mock("@/datos/supabase", () => ({ supabase: {} }));

const p = (latitude: number, longitude: number) => ({ latitude, longitude });
const lote = [p(-28.466824, -65.728911), p(-28.466857, -65.728508), p(-28.467776, -65.728208), p(-28.4678, -65.728583)];

describe("mapa satelital fijo", () => {
  it("encuadra el lote adentro, centrado, con el norte arriba", () => {
    const m = mapaFijo(lote, 300, 232, 12)!;
    const xy = lote.map(m.a);
    const xs = xy.map((q) => q[0]);
    const ys = xy.map((q) => q[1]);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(12);
    expect(Math.min(...ys)).toBeCloseTo(12, 5);
    expect(Math.max(...ys)).toBeCloseTo(220, 5);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(150, 5);
    expect(xy[0]![1]).toBeLessThan(xy[2]![1]);
  });
  it("las teselas cubren todo el cuadro y no pasan del último nivel con imagen", () => {
    const { teselas: t } = mapaFijo(lote, 300, 232, 12)!;
    expect(Math.min(...t.map((q) => q.x))).toBeLessThanOrEqual(0);
    expect(Math.min(...t.map((q) => q.y))).toBeLessThanOrEqual(0);
    expect(Math.max(...t.map((q) => q.x + q.lado))).toBeGreaterThanOrEqual(300);
    expect(Math.max(...t.map((q) => q.y + q.lado))).toBeGreaterThanOrEqual(232);
    expect(t.every((q) => q.url.includes("/tile/17/"))).toBe(true);
    // Un campo de varios kilómetros usa un nivel más lejano y pocas teselas.
    const lejos = mapaFijo([p(-28.4, -65.8), p(-28.5, -65.7)], 300, 232)!.teselas;
    expect(lejos.length).toBeLessThan(25);
    expect(lejos[0]!.url).not.toContain("/tile/17/");
  });
  it("el relieve usa su capa, con menos detalle para que se lean los nombres", () => {
    const campo = [p(-28.46, -65.735), p(-28.477, -65.722)];
    const zoom = (f: "imagen" | "relieve") => Number(/tile\/(\d+)\//.exec(mapaFijo(campo, 300, 240, 12, 0, f)!.teselas[0]!.url)![1]);
    expect(mapaFijo(campo, 300, 240, 12, 0, "relieve")!.teselas[0]!.url).toContain("World_Topo_Map");
    expect(zoom("relieve")).toBeLessThanOrEqual(zoom("imagen"));
  });
  it("la escala mide metros reales y el mínimo evita acercar de más", () => {
    const m = mapaFijo(lote, 300, 232, 12)!;
    const [a, b] = [m.a(p(-28.467, -65.7285)), m.a(p(-28.468, -65.7285))];
    expect((b[1] - a[1]) / m.porMetro).toBeCloseTo(111.2, 0);
    expect(208 / mapaFijo(lote, 300, 232, 12, 400)!.porMetro).toBeCloseTo(400, 0);
    expect(largoEscala(1.9, 84)).toBe(20);
    expect(largoEscala(0.17, 84)).toBe(200);
    expect(mapaFijo([], 300, 232)).toBeNull();
  });
});

const l = (crop_name: string | null, area_ha = 1) => ({ area_ha, activity: crop_name ? { crop_name, crop: null, activity_type: "crop" } : null });
const lugar = (d: object = {}) => ({
  name: "Campo", description: null, province: null, department: null, area_ha: 74.1, boundary: null, season_start_month: 7,
  plots: [l("Otro"), l("Otro"), l("Otro"), l("Olivo"), l("Olivo"), l("Nogal"), l(null)],
  ...d,
}) as unknown as Lugar;
const de = (x: Lugar) => Object.fromEntries(fichaCampo(x).map((r) => [r.etiqueta, r.valor.replaceAll("\u00a0", " ")]));

describe("establecimiento", () => {
  it("cuenta lotes y cultivos; “Otro” va al final", () => {
    expect(de(lugar())).toEqual({
      Nombre: "Campo", Ubicación: "Sin cargar", Superficie: "74,1 ha", Lotes: "7, con 7,00 ha en total",
      Cultivos: "Olivo (2 lotes), Nogal y Otro (3 lotes). 1 lote sin cultivo cargado.", Campaña: "De julio a junio",
    });
  });
  it("un campo vacío no inventa nada", () => {
    expect(de(lugar({ plots: [], area_ha: null, province: "Catamarca", department: "Capital", season_start_month: 1 }))).toMatchObject({
      Ubicación: "Capital, Catamarca", Superficie: "Sin perímetro dibujado", Lotes: "Ninguno", Cultivos: "Sin cargar", Campaña: "De enero a diciembre",
    });
  });
  it("familia del equipo", () => {
    expect([familiaDe("b01"), familiaDe("N01"), familiaDe("X"), familiaDe(null)]).toEqual(["suelo", "receptor", "otro", "otro"]);
  });
});

describe("detalle del lote", () => {
  const e = (index: number, pmp: number | null, cc: number | null) =>
    ({ index, depth: index * 20, texture: null, calibrated: true, pmp: pmp == null ? null : { hv: pmp }, cc: cc == null ? null : { hv: cc }, sat: null }) as unknown as Electrodo;
  const capa = (d: object) => ({ top_cm: 0, bottom_cm: 80, texture_class: null, sand_pct: null, silt_pct: null, clay_pct: null, bulk_density: null, organic_matter_pct: null, ph: null, ec_ds_m: null, gravel_pct: null, ...d });
  it("el suelo, capa por capa, con lo que esté cargado", () => {
    const pozos = [
      { site_id: "s", name: "Norte", description: { layers: [capa({ texture_class: "Franco", sand_pct: 42, silt_pct: 38, clay_pct: 20, bulk_density: 1.4, ph: 7.8, organic_matter_pct: 1.6 }), capa({ top_cm: 80, bottom_cm: 100 })] }, depths: [] },
      { site_id: "t", name: "Sur", description: null, depths: [] },
    ] as unknown as SueloDeLote;
    expect(filasSuelo(pozos)).toEqual([
      { punto: "Norte", capa: "0 a 80 cm", textura: "Franco (arena 42, limo 38, arcilla 20 %)", densidad: "1,40 g/cm³", otros: "materia orgánica 1,6 %; pH 7,8" },
      { punto: "Norte", capa: "80 a 100 cm", textura: "Sin cargar", densidad: "Sin cargar", otros: "" },
    ]);
  });
  it("marchitez y capacidad de campo, juntas si son iguales", () => {
    expect(textoNiveles([e(1, 9, 26), e(2, 9, 26), e(3, 9, 26)])).toBe("9,0 y 26,0 %");
    expect(textoNiveles([e(1, 9, 26), e(2, 10, 28), e(3, null, null)])).toBe("9,0 y 26,0 % a 20 cm, 10,0 y 28,0 % a 40 cm");
    expect(textoNiveles([])).toBeNull();
  });
  it("sistema de riego con lo que esté cargado", () => {
    const g = { method: "goteo", emitter_flow_lph: 4, emitter_spacing_m: 0.5, application_rate_mmh: 1.33, water_source: "perforación", has_flowmeter: true } as unknown as SistemaRiego;
    expect(textoSistema(g)).toBe("Goteo; emisores de 4 l/h cada 0,50 m; 1,3 mm/h; agua: perforación; con caudalímetro");
    expect(textoSistema({ method: "surco" } as SistemaRiego)).toBe("Surco");
  });
  it("la copa es la última hasta el cierre del período", () => {
    const m = (measured_on: string, height_m: number, voided_at: string | null = null) => ({ measured_on, height_m, fc: 0.42, method: "manual", voided_at }) as unknown as MedicionCopa;
    const l3 = [m("2026-12-01", 3.4), m("2026-12-10", 9, "2026-12-11"), m("2026-12-30", 3.8)];
    expect(textoCopa(l3, "2026-12-20")).toBe("3,4 m de alto y cubre 42 % del suelo (medida el 01/12/2026)");
    expect(textoCopa(l3, "2026-01-01")).toBeNull();
  });
});

describe("líneas verticales de los gráficos", () => {
  it("horas, días, semanas o meses según el largo", () => {
    const n = (desde: string, hasta: string) => cortes({ desde, hasta }).length;
    expect(n("2026-12-20", "2026-12-20")).toBe(3);
    expect(n("2026-12-14", "2026-12-20")).toBe(6);
    expect(n("2026-12-01", "2026-12-31")).toBe(4); // los lunes
    expect(n("2025-07-01", "2026-06-30")).toBe(11);
  });
});
