import { describe, expect, it, vi } from "vitest";

import { lluviasPendientes, resumenCubierta, sinLluvia, textoSalteados, UMBRALES_DEFECTO, type DiaCubierta } from "@/datos/cubierta";

vi.mock("@/datos/supabase", () => ({ supabase: {} }));

const dia = (d: Partial<DiaCubierta>): DiaCubierta => ({
  dia: "2026-11-10", n: 10, horas_datos: 24, horas_hr_alta: 0, racha_hr_alta: 0, horas_temp_alta: 0,
  horas_dpv_bajo: 0, horas_dpv_alto: 0, umbrales: null, ...d,
});

describe("lluvia bajo cubierta (D-149)", () => {
  it("no cuenta en invernadero ni macrotúnel; sí en microtúnel, malla y a cielo abierto", () => {
    const en = (kind: "invernadero" | "macrotunel" | "microtunel" | "malla") => sinLluvia({ kind, since: "2026-10-01" });
    expect([en("invernadero"), en("macrotunel"), en("microtunel"), en("malla")]).toEqual([true, true, false, false]);
    expect(sinLluvia(null)).toBe(false);
    expect(sinLluvia(undefined)).toBe(false);
  });
  it("una lluvia de antes de la cubierta se puede cargar", () => {
    const c = { kind: "invernadero", since: "2026-10-01" } as const;
    expect(sinLluvia(c, "2026-09-30")).toBe(false);
    expect(sinLluvia(c, "2026-10-01")).toBe(true);
  });
});

describe("lotes salteados por la base", () => {
  it("los nombra en singular y en plural", () => {
    expect(textoSalteados(["Nave 1"])).toBe("La lluvia no se cargó en Nave 1: estaba bajo cubierta ese día.");
    expect(textoSalteados(["A", "B", "C"])).toBe("La lluvia no se cargó en A, B y C: estaban bajo cubierta ese día.");
  });
});

describe("lluvias ya cargadas", () => {
  it("lee cuántas y qué días del mensaje de la base", () => {
    expect(lluviasPendientes("lluvias_bajo_cubierta: 2 lluvias desde el 01/11/2026 (05/11/2026, 20/11/2026)")).toEqual({
      cantidad: 2, dias: "05/11/2026, 20/11/2026",
    });
    expect(lluviasPendientes("plot_ended")).toBeNull();
  });
});

describe("resumen del clima de interior", () => {
  it("suma horas, toma la racha más larga y cuenta los días de riesgo", () => {
    const r = resumenCubierta([dia({ horas_hr_alta: 6, racha_hr_alta: 10 }), dia({ horas_hr_alta: 4, racha_hr_alta: 4 }), dia({ horas_datos: 0 })]);
    expect(r).toMatchObject({ dias: 2, horasDatos: 48, horasHrAlta: 10, rachaMaxima: 10, diasRiesgo: 1 });
    expect(r.umbrales).toEqual(UMBRALES_DEFECTO);
  });
  it("usa los umbrales con los que contó la base", () => {
    const r = resumenCubierta([dia({ racha_hr_alta: 10, umbrales: { racha_hr_alta: 12 } })]);
    expect(r.umbrales.racha_hr_alta).toBe(12);
    expect(r.diasRiesgo).toBe(0);
  });
  it("sin datos da cero", () => expect(resumenCubierta([]).horasDatos).toBe(0));
});
