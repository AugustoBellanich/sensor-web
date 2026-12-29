import { describe, expect, it } from "vitest";

import { esEscritura } from "@/datos/cache";
import { mensajeBase } from "@/datos/errores";
import { barrasAgua, cuantas, diaArg, lluviaComun, pasoDe } from "@/datos/lluvia";

const e = (kind: "riego" | "lluvia", started_at: string, gross_mm: number | null) => ({ kind, started_at, gross_mm });

describe("barras de agua", () => {
  it("por mes, con los meses vacíos en 0 y el último hasta hoy", () => {
    const b = barrasAgua([e("lluvia", "2026-10-01T12:10:00Z", 1), e("lluvia", "2026-12-26T05:50:00Z", 0.5), e("riego", "2026-12-03T10:00:00Z", 8)], "2026-10-01", "2026-12-29", "mes");
    expect(b.map((x) => [x.etiqueta, x.lluvia, x.riego])).toEqual([["oct", 1, 0], ["nov", 0, 0], ["dic", 0.5, 8]]);
    expect(b[2]!.hasta).toBe("2026-12-29");
  });
  it("cuenta el día argentino, no el de UTC", () => {
    expect(diaArg("2026-12-01T00:00:00+00:00")).toBe("2026-11-30");
    const b = barrasAgua([e("lluvia", "2026-12-01T00:00:00Z", 2.25)], "2026-11-01", "2026-12-29", "mes");
    expect(b.map((x) => x.lluvia)).toEqual([2.25, 0]);
  });
  it("por semana cubre todo el período sin repetir días", () => {
    const b = barrasAgua([], "2026-09-30", "2026-12-29");
    expect(b[0]!.desde).toBe("2026-09-30");
    expect(b.at(-1)!.hasta).toBe("2026-12-29");
    b.slice(1).forEach((x, i) => expect(Date.parse(x.desde) - Date.parse(b[i]!.hasta)).toBe(86400e3));
  });
  it("cruza el año y deja afuera lo de otro período", () => {
    const b = barrasAgua([e("lluvia", "2025-01-01T12:00:00Z", 9)], "2026-11-15", "2027-01-10", "mes");
    expect(b.map((x) => x.titulo)).toEqual(["nov 2026", "dic 2026", "ene 2027"]);
    expect(b.every((x) => x.lluvia === 0)).toBe(true);
  });
  it("elige el paso por el largo", () => {
    expect([pasoDe("2026-12-01", "2026-12-31"), pasoDe("2026-09-30", "2026-12-29"), pasoDe("2025-12-29", "2026-12-29")]).toEqual(["dia", "semana", "mes"]);
  });
});

describe("textos y valor común", () => {
  it("cuenta con singular y sin medir", () => {
    expect([cuantas(1, 0, "lluvia"), cuantas(15, 0, "lluvia"), cuantas(3, 1, "riego")]).toEqual(["1 lluvia", "15 lluvias", "3 riegos, 1 sin medir"]);
  });
  const l = (rain_mm: number | null) => ({ water: { rain_mm } });
  it("la lluvia del campo es la de la mayoría; los lotes sin lluvia no cuentan", () => {
    expect(lluviaComun([l(169.25), l(169.25), l(160), l(null), l(null), l(0)])).toBe(169.25);
    expect(lluviaComun([l(10), l(12)])).toBeNull();
    expect(lluviaComun([l(10)])).toBeNull();
    expect(lluviaComun([])).toBeNull();
  });
});

it("las listas nuevas no vacían la caché; las escrituras sí", () => {
  const u = (f: string) => `https://x.supabase.co/rest/v1/rpc/${f}`;
  expect(["establishment_rains", "plot_rain_changes"].map((f) => esEscritura(u(f), "POST"))).toEqual([false, false]);
  expect(["add_field_rain", "edit_field_rain", "void_field_rain", "set_plot_rain", "clear_plot_rain"].every((f) => esEscritura(u(f), "POST"))).toBe(true);
});

it("los errores de la lluvia del campo salen en español", () => {
  expect(mensajeBase("field_rain_voided")).toMatch(/anulada/);
  expect(mensajeBase("rain_correction_not_found")).toMatch(/valor del campo/);
});
