import { describe, expect, it } from "vitest";

import {
  cercaDelRocio,
  compararDpv,
  cuadroDpv,
  deltaT,
  dpv,
  estadoDeltaT,
  habitual,
  hojaMojada,
  horasDelDia,
  percentil,
  puntoRocio,
  type PuntoAire,
} from "@/datos/aire";

/** Hora argentina a ISO en UTC. */
const a = (dia: string, h: number, min = 0) =>
  new Date(Date.parse(`${dia}T00:00:00-03:00`) + h * 3600e3 + min * 60e3).toISOString();
const p = (dia: string, h: number, t: number | null, hr: number | null, min = 0): PuntoAire => ({
  t: a(dia, h, min),
  air_temp: t,
  humidity: hr,
});
const diaMenos = (dia: string, n: number) => new Date(Date.parse(dia) - n * 86400e3).toISOString().slice(0, 10);

describe("fórmulas, contra lo que da SensorDB", () => {
  it("DPV", () => {
    expect(dpv(31.3, 41)).toBeCloseTo(2.69623768896544, 10);
    expect(dpv(0.5, 99.5)).toBeCloseTo(0.0031669349699752, 10);
  });
  it("punto de rocío", () => {
    expect(puntoRocio(31.3, 41)).toBeCloseTo(16.4705095725059, 10);
    expect(puntoRocio(5, 95)).toBeCloseTo(4.26740783333783, 10);
  });
  it("Delta T, con la HR llevada al borde fuera de 5 a 99 %", () => {
    expect(deltaT(31.3, 41)).toBeCloseTo(9.59377265309481, 10);
    expect(deltaT(22.3, 87)).toBeCloseTo(1.65303727504105, 10);
    expect(deltaT(44.9, 3)).toBeCloseTo(26.5751900280325, 10);
  });
  it("sin dato o con HR imposible, nada", () => {
    for (const f of [dpv, puntoRocio, deltaT]) {
      expect(f(null, 50)).toBeNull();
      expect(f(20, null)).toBeNull();
      expect(f(20, 0)).toBeNull();
      expect(f(20, 101)).toBeNull();
    }
  });
});

describe("lo habitual", () => {
  const hoy = "2026-12-30";
  const previos = (n: number) => Array.from({ length: n }, (_, i) => p(diaMenos(hoy, i + 1), 12, 20 + i, 50));
  it("percentil como percentile_cont", () => {
    expect(percentil([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(percentil([1, 2, 3, 4, 5], 0.9)).toBeCloseTo(4.6);
  });
  it("pide 14 días a esa hora", () => {
    expect(habitual(previos(13), hoy)[12]).toBeNull();
    const h = habitual(previos(14), hoy);
    expect(h[12]?.n).toBe(14);
    expect(h[11]).toBeNull();
  });
  it("no cuenta el mismo día ni los de más de 30 días atrás", () => {
    const x = [...previos(30), p(hoy, 12, 45, 5), p(diaMenos(hoy, 31), 12, 45, 5)];
    expect(habitual(x, hoy)[12]?.n).toBe(30);
  });
  it("compara con la franja, no con la mediana", () => {
    const h = { hora: 12, n: 30, bajo: 1.12, medio: 2.73, alto: 3.95 };
    expect(compararDpv(2.71, h)).toEqual({ nivel: "habitual", texto: "Habitual para las 12 h (2,73)" });
    expect(compararDpv(4.55, h)?.nivel).toBe("alto");
    expect(compararDpv(0.9, h)?.texto).toBe("Más bajo que lo habitual a las 12 h (2,73)");
    expect(compararDpv(2, null)).toBeNull();
  });
});

describe("un día", () => {
  it("las horas del día en Argentina, no en UTC", () => {
    const x = [p("2026-12-29", 23, 25, 50), p("2026-12-30", 0, 25, 50), p("2026-12-30", 22, 25, 50), p("2026-12-30", 5, null, 50)];
    expect(horasDelDia(x, "2026-12-30").map((h) => h.hora)).toEqual([0, 22]);
  });
  it("cortes de Delta T: 2 y 8 entran", () => {
    expect([1.9, 2, 8, 8.1].map((v) => estadoDeltaT(v).nivel)).toEqual(["humedo", "bien", "bien", "seco"]);
  });
});

describe("hoja mojada", () => {
  const h = (dia: string, desde: number, n: number, t: number, hr: number) => Array.from({ length: n }, (_, i) => p(dia, desde + i, t, hr));
  const hasta = Date.parse(a("2026-12-30", 12, 30));
  it("cuenta 24 h y 30 días, y el último período aunque pase la medianoche", () => {
    const x = [p("2026-11-30", 12, 15, 95), p("2026-11-30", 13, 15, 95), ...h("2026-12-28", 22, 5, 18, 95), p("2026-12-29", 3, 20, 60), p("2026-12-30", 11, 25, 50)];
    expect(hojaMojada(x, hasta)).toEqual({ en24: 0, en30: 6, conDatos24: 1, conDatos30: 8, ultimo: { inicio: Date.parse(a("2026-12-28", 22)), horas: 5, enCurso: false } });
  });
  it("una hora sin datos corta el período; el que llega a la última hora está en curso", () => {
    const x = [...h("2026-12-30", 6, 3, 15, 95), p("2026-12-30", 9, null, null), ...h("2026-12-30", 10, 3, 15, 95)];
    expect(hojaMojada(x, hasta)).toEqual({ en24: 6, en30: 6, conDatos24: 6, conDatos30: 6, ultimo: { inicio: Date.parse(a("2026-12-30", 10)), horas: 3, enCurso: true } });
  });
  it("sin datos no inventa", () => {
    expect(hojaMojada([], hasta)).toEqual({ en24: 0, en30: 0, conDatos24: 0, conDatos30: 0, ultimo: null });
    expect(cercaDelRocio(null, 90)).toBeNull();
    expect([cercaDelRocio(20, 95), cercaDelRocio(20, 60)]).toEqual([true, false]);
  });
});

describe("cuadro por día y hora", () => {
  it("promedia por hora los intervalos cortos y deja ver el día sin datos", () => {
    const c = cuadroDpv([p("2026-12-28", 12, 30, 50), p("2026-12-28", 12, 30, 50, 10), p("2026-12-30", 0, 20, 50)], 600)!;
    expect(c.pasoH).toBe(1);
    expect(c.filas.map((f) => f.dia)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30"]);
    expect(c.filas[0].celdas).toHaveLength(24);
    expect(c.filas[0].celdas[12]).toBeCloseTo(dpv(30, 50)!);
    expect(c.filas[1].celdas.every((v) => v == null)).toBe(true);
  });
  it("con 3 h son 8 columnas; más largo, no hay cuadro", () => {
    const x = [p("2026-12-28", 21, 30, 50)];
    expect(cuadroDpv(x, 10800)!.filas[0].celdas.map((v) => v != null)).toEqual([false, false, false, false, false, false, false, true]);
    expect(cuadroDpv(x, 21600)).toBeNull();
    expect(cuadroDpv([], 3600)).toBeNull();
    expect(cuadroDpv([p("2026-10-01", 1, 20, 50), p("2026-12-30", 1, 20, 50)], 3600)).toBeNull();
  });
});
