import { describe, expect, it } from "vitest";

import type { Dia } from "@/datos/agro";
import type { SitioCampo } from "@/datos/campos";
import {
  acumular,
  aguaDelCultivo,
  anclar,
  etapaDeBbch,
  etapaPorDias,
  inicioGrados,
  invierno,
  PARAMETROS,
  porteDe,
  seguimiento,
  sensorDeAire,
  suma,
  tramos,
  ultimoInicio,
} from "@/datos/cultivo";

const HOY = "2026-12-30";
const act = (crop_code: string | null, start_date: string | null = null, inter_row_cover: "cubierta_vegetal" | null = null) => ({ crop_code, start_date, inter_row_cover });
const estado = (bbch: string, viejo = false) => ({ on: "2026-12-20", label: "x", bbch, viejo });

describe("etapa y Kc", () => {
  it("los parámetros tienen Kc posibles y duraciones que no pasan del año", () => {
    for (const [c, p] of Object.entries(PARAMETROS)) {
      for (const k of [...p.kc, ...(p.kcCubierta ?? [])]) expect(k, c).toSatisfy((x: number) => x >= 0.3 && x <= 1.25);
      if (p.dias) expect(p.dias.reduce((a, b) => a + b, 0), c).toBeLessThanOrEqual(365);
    }
  });

  it("la curva de FAO-56: meseta, recta, meseta y recta", () => {
    const kc = [0.4, 1.2, 0.6] as const;
    const d = [20, 40, 50, 30] as const;
    expect(etapaPorDias(-1, kc, d)).toBeNull();
    expect(etapaPorDias(0, kc, d)).toEqual({ etapa: "inicial", kc: 0.4 });
    expect(etapaPorDias(40, kc, d)!.kc).toBeCloseTo(0.8);
    expect(etapaPorDias(60, kc, d)).toEqual({ etapa: "media", kc: 1.2 });
    expect(etapaPorDias(125, kc, d)!.kc).toBeCloseTo(0.9);
    expect(etapaPorDias(140, kc, d)).toBeNull();
  });

  it("el estado fenológico pasa a etapa según el grupo", () => {
    expect(etapaDeBbch("00", "Vid")).toBe("reposo");
    expect(etapaDeBbch("07", "Frutos secos")).toBe("inicial");
    expect(etapaDeBbch("6", "Carozo y pepita")).toBe("inicial");
    expect(etapaDeBbch("6", "General")).toBe("media");
    expect(etapaDeBbch("71", "Frutos secos")).toBe("desarrollo");
    expect(etapaDeBbch("79", "Frutos secos")).toBe("media");
    expect(etapaDeBbch("89", "Vid")).toBe("final");
    expect(etapaDeBbch(null, "Vid")).toBeNull();
  });
});

describe("seguimiento", () => {
  it("anual: sale de la siembra; sin ella, la pide", () => {
    expect(seguimiento(act("girasol"), false, "Extensivos", null, HOY)).toEqual({ tipo: "falta", que: "siembra" });
    expect(seguimiento(act("girasol", "2027-01-05"), false, "Extensivos", null, HOY).tipo).toBe("sin_sembrar");
    expect(seguimiento(act("girasol", "2026-05-01"), false, "Extensivos", null, HOY).tipo).toBe("terminado");
    const s = seguimiento(act("girasol", "2026-12-19"), false, "Extensivos", null, HOY);
    expect(s).toMatchObject({ tipo: "activo", etapa: "inicial", origen: "siembra" });
    if (s.tipo === "activo") {
      expect(s.kc(HOY)).toBe(0.35);
      expect(s.kc("2027-02-20")).toBe(1.08);
    }
  });

  it("el estado cargado manda sobre la fecha, y el viejo sigue ubicando el ciclo mientras dure", () => {
    expect(seguimiento(act("girasol", "2026-12-19"), false, "Extensivos", estado("6"), HOY)).toMatchObject({ etapa: "media", origen: "estado" });
    const viejo = (on: string, bbch: string) => ({ on, label: "x", bbch, viejo: true });
    // 4 hojas el 1/12 con siembra del 20/11: venía adelantado y hoy, 29 días después, sigue en crecimiento.
    expect(seguimiento(act("girasol", "2026-11-20"), false, "Extensivos", viejo("2026-12-01", "14"), HOY)).toMatchObject({ etapa: "desarrollo", origen: "estado", ciclo: { inicio: "2026-11-06" } });
    // Anterior a la siembra (otro cultivo) o de un ciclo que ya terminó: no cuenta.
    expect(seguimiento(act("girasol", "2026-12-19"), false, "Extensivos", viejo("2026-11-01", "6"), HOY)).toMatchObject({ etapa: "inicial", origen: "siembra" });
    expect(seguimiento(act("almendro"), true, "Frutos secos", viejo("2026-03-20", "89"), HOY)).toMatchObject({ etapa: "media", origen: "calendario" });
  });

  it("perenne de hoja caduca: calendario en verano, reposo en invierno; la fecha de carga no cuenta", () => {
    expect(seguimiento(act("almendro", "2026-12-19"), true, "Frutos secos", null, HOY)).toMatchObject({ etapa: "media", origen: "calendario" });
    expect(seguimiento(act("almendro"), true, "Frutos secos", null, "2026-07-10")).toMatchObject({ tipo: "reposo", ciclo: { origen: "calendario", inicio: "2025-09-01" } });
    expect(seguimiento(act("almendro"), true, "Frutos secos", estado("00"), "2026-08-20")).toMatchObject({ tipo: "reposo" });
    expect(seguimiento(act("pistacho"), true, "Frutos secos", null, HOY)).toEqual({ tipo: "falta", que: "estado" });
  });

  it("perenne de hoja perenne: siempre consume, también fuera del ciclo", () => {
    const s = seguimiento(act("olivo"), true, "Olivo", null, "2026-07-10");
    expect(s.tipo).toBe("activo");
    if (s.tipo === "activo") expect(s.kc("2026-07-10")).toBe(0.5);
    const c = seguimiento(act("naranjo"), true, "Cítricos", estado("6"), HOY);
    expect(c).toMatchObject({ origen: "calendario" });
  });

  it("lo observado corre el ciclo lo mínimo y desde ahí sigue solo", () => {
    const d = [20, 40, 50, 30] as const;
    expect(tramos(d)[2]).toEqual({ etapa: "media", desde: 60, hasta: 110 });
    // Adelantado: a los 10 días ya está en desarrollo; atrasado: a los 80 sigue en desarrollo; en fecha: no se toca.
    expect(anclar("2026-12-01", "2026-12-11", "desarrollo", d)).toBe("2026-11-21");
    expect(anclar("2026-10-01", "2026-12-20", "desarrollo", d)).toBe("2026-10-22");
    expect(anclar("2026-11-01", "2026-12-01", "desarrollo", d)).toBe("2026-11-01");
    expect(anclar(null, "2026-12-20", "inicial", d)).toBe("2026-12-10");
    // Brotación vista en agosto: es el ciclo que empieza, no el del año anterior.
    const s = seguimiento(act("almendro"), true, "Frutos secos", { on: "2026-08-20", label: "Brotación", bbch: "07", viejo: false }, "2026-08-25");
    expect(s).toMatchObject({ tipo: "activo", etapa: "inicial", origen: "estado", ciclo: { inicio: "2026-08-20" } });
    // Sin fecha de siembra, con lo observado alcanza.
    expect(seguimiento(act("girasol"), false, "Extensivos", estado("6"), HOY)).toMatchObject({ tipo: "activo", etapa: "media", origen: "estado" });
  });

  it("el porte decide cómo se dibuja", () => {
    expect([porteDe("girasol", false), porteDe("almendro", true), porteDe("olivo", true), porteDe("naranjo", true)]).toEqual(["anual", "caduco", "perenne", "perenne"]);
  });

  it("con cubierta viva entre hileras usa su Kc", () => {
    const s = seguimiento(act("pecan", null, "cubierta_vegetal"), true, "Frutos secos", null, HOY);
    if (s.tipo !== "activo") throw new Error("activo");
    expect(s.kc(HOY)).toBe(1.15);
  });

  it("consumo parejo: el Kc medio todo el año, sin pedir ni usar el estado", () => {
    for (const [c, kc] of [["tuna", 0.4], ["palto", 0.85], ["alfalfa", 0.95], ["pastura", 0.95]] as const) {
      expect(porteDe(c, true), c).toBe("perenne");
      for (const [e, hoy] of [[null, HOY], [null, "2026-07-10"], [estado("00"), HOY]] as const) {
        const s = seguimiento(act(c), true, "Otros frutales", e, hoy);
        if (s.tipo !== "activo") throw new Error(c);
        expect(s.kc(hoy), c).toBe(kc);
      }
    }
  });

  it("higuera y granado: calendario en verano, reposo en invierno", () => {
    const s = seguimiento(act("higuera"), true, "Otros frutales", null, HOY);
    expect(s).toMatchObject({ tipo: "activo", etapa: "media", origen: "calendario" });
    if (s.tipo === "activo") expect(s.kc(HOY)).toBe(0.8);
    expect(seguimiento(act("granado"), true, "Otros frutales", null, "2026-07-10").tipo).toBe("reposo");
  });

  it("avellano: la flor de invierno no abre el ciclo; la brotación sí", () => {
    const visto = (on: string, bbch: string) => ({ on, label: "x", bbch, viejo: false });
    expect(seguimiento(act("avellano"), true, "Frutos secos", visto("2026-07-15", "6"), "2026-07-20").tipo).toBe("reposo");
    expect(seguimiento(act("avellano"), true, "Frutos secos", visto("2026-09-20", "07"), "2026-09-25")).toMatchObject({ tipo: "activo", etapa: "inicial" });
  });

  it("sin duraciones confiables, el consumo aparece con el estado cargado", () => {
    for (const c of ["arandano", "cana_azucar", "pistacho"]) {
      expect(seguimiento(act(c), true, "Otros frutales", null, HOY), c).toEqual({ tipo: "falta", que: "estado" });
      expect(seguimiento(act(c), true, "Otros frutales", estado("79"), HOY).tipo, c).toBe("activo");
    }
  });

  it("sin coeficiente no se inventa", () => {
    for (const c of ["membrillo", "jojoba", "tabaco", "anis", "verdeo", "otro", null]) expect(seguimiento(act(c), true, null, null, HOY).tipo).toBe("sin_parametros");
  });
});

describe("agua", () => {
  const dias = [
    { date: "2026-12-30", et0_mm: 6, rain_mm: 1.8 },
    { date: "2026-12-31", et0_mm: 8, rain_mm: 0 },
    { date: "2027-01-01", et0_mm: null, rain_mm: 3 },
  ];
  it("ETc = ET0 × Kc, sin los días sin ET0", () => {
    const x = aguaDelCultivo(seguimiento(act("almendro"), true, "Frutos secos", null, HOY), dias);
    expect(x).toHaveLength(2);
    expect(suma(x, "etc")).toBeCloseTo(0.9 * 14);
    expect(suma(x, "et0")).toBe(14);
  });
  it("sin Kc queda la ET0 y el consumo es null, no cero", () => {
    const x = aguaDelCultivo(seguimiento(act("jojoba"), true, "Otros frutales", null, HOY), dias);
    expect(suma(x, "etc")).toBeNull();
    expect(suma(x, "et0")).toBe(14);
    expect(suma([], "lluvia")).toBeNull();
  });
});

describe("sensor de aire", () => {
  const sitio = (id: string, type: string, plot_id: string | null, lat: number): SitioCampo => ({
    id, name: id, description: null, lat, lng: -65.7, plot_id, device: { id: `d${id}`, type, alias: null, since: "2026-11-11" },
  });
  const centro = { latitude: -28.47, longitude: -65.7 };
  const sitios = [sitio("suelo", "B01", "L1", -28.47), sitio("lejos", "C01", "L9", -28.5), sitio("cerca", "C01", "L2", -28.471)];
  const abierto = () => null;

  it("el propio primero; si no, el más cercano, con la distancia", () => {
    expect(sensorDeAire({ id: "L9", centro, cubierta: null }, sitios, abierto)).toMatchObject({ id: "lejos", propio: true });
    const s = sensorDeAire({ id: "L1", centro, cubierta: null }, sitios, abierto)!;
    expect(s).toMatchObject({ id: "cerca", propio: false });
    expect(s.metros!).toBeCloseTo(111, 0);
  });
  it("bajo invernadero no vale el de afuera, ni el de un invernadero afuera; la malla sí", () => {
    expect(sensorDeAire({ id: "L1", centro, cubierta: "invernadero" }, sitios, abierto)).toBeNull();
    expect(sensorDeAire({ id: "L2", centro, cubierta: "invernadero" }, sitios, abierto)).toMatchObject({ propio: true });
    expect(sensorDeAire({ id: "L1", centro, cubierta: "malla" }, sitios, abierto)).toMatchObject({ id: "cerca" });
    expect(sensorDeAire({ id: "L1", centro, cubierta: null }, sitios, (l) => (l === "L2" ? "invernadero" : null))).toMatchObject({ id: "lejos" });
  });
});

describe("grados-día y frío", () => {
  const dia = (d: string, x: Partial<Dia> = {}): Dia => ({ dia: d, family: "C01", n: 96, horas_datos: 24, tmin: 10, tmax: 30, gdd: 10, horas_frio: 2, ...x }) as Dia;

  it("suma solo días medidos y dice cuántos son", () => {
    const x = acumular(
      [dia("2026-12-01"), dia("2026-12-02", { horas_datos: 8 }), dia("2026-12-03", { tmin: 22.16, tmax: 22.24 }), dia("2026-12-04"), dia("2026-12-05", { family: "B01" })],
      "2026-11-30", "2026-12-05", "gdd",
    );
    expect(x).toEqual({ total: 20, dias: 2, de: 6, primero: "2026-12-01" });
  });
  it("desde cuándo", () => {
    expect(inicioGrados(act("girasol", "2026-12-19"), false, null, HOY)).toEqual({ fecha: "2026-12-19", que: "siembra" });
    expect(inicioGrados(act("girasol"), false, null, HOY)).toBeNull();
    expect(inicioGrados(act("almendro", "2026-12-19"), true, null, HOY)).toEqual({ fecha: "2026-09-01", que: "ciclo" });
    expect(inicioGrados(act("almendro"), true, "2026-08-22", HOY)).toEqual({ fecha: "2026-08-22", que: "brotación" });
    expect(ultimoInicio("10-01", "2027-02-01")).toBe("2026-10-01");
  });
  it("el invierno que se muestra", () => {
    expect(invierno(HOY)).toEqual({ desde: "2026-05-01", hasta: "2026-08-31", anio: "2026", enCurso: false });
    expect(invierno("2027-03-01").anio).toBe("2026");
    expect(invierno("2027-06-10")).toEqual({ desde: "2027-05-01", hasta: "2027-06-09", anio: "2027", enCurso: true });
  });
});
