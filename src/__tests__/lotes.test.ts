// Funciones puras de src/datos/lotes.ts (mismo archivo en sensor-app, probado con jest).
import { describe, expect, it, vi } from "vitest";

vi.mock("../datos/supabase", () => ({ supabase: {} }));

import {
  actividadSuperpuesta,
  avisosForma,
  csvResumen,
  inicioCampana,
  nombreCampana,
  textoContinuacion,
  textoOrigen,
  textoTotales,
  type ResumenCampo,
} from "../datos/lotes";

describe("campaña", () => {
  it("empieza en el mes elegido del año que corresponde", () => {
    expect(inicioCampana("2026-12-13", 7)).toBe("2026-07-01");
    expect(inicioCampana("2026-03-01", 7)).toBe("2025-07-01");
    expect(inicioCampana("2026-07-01", 7)).toBe("2026-07-01");
    expect(inicioCampana("2026-09-30", 10)).toBe("2025-10-01");
    expect(inicioCampana("2026-05-05", 1)).toBe("2026-01-01");
  });
  it("se nombra con los dos años, o con uno si empieza en enero", () => {
    expect(nombreCampana("2026-07-01")).toBe("2026/27");
    expect(nombreCampana("2099-10-01")).toBe("2099/00");
    expect(nombreCampana("2026-01-01")).toBe("2026");
  });
});

describe("historia", () => {
  const l = (name: string, kind: "division" | "union") => ({ id: name, name, kind, on_date: "2026-12-10" });
  it("dice de dónde viene un lote", () => {
    expect(textoOrigen([])).toBeNull();
    expect(textoOrigen([l("L1", "division")])).toBe("Viene de la división de L1 (10/12/2026)");
    expect(textoOrigen([l("A", "union"), l("B", "union"), l("C", "union")])).toBe("Viene de la unión de A, B y C (10/12/2026)");
  });
  it("dice en qué siguió", () => {
    expect(textoContinuacion([])).toBeNull();
    expect(textoContinuacion([l("A", "division"), l("B", "division")])).toBe("Se dividió en A y B");
    expect(textoContinuacion([l("M", "union")])).toBe("Se unió en M");
  });
});

describe("cultivos que se pisan", () => {
  const a = (id: string, start_date: string | null, end_date: string | null) => ({ id, start_date, end_date, crop_name: id });
  const lista = [a("olivo", "2010-07-01", "2026-11-30"), a("vid", "2026-12-01", null)];
  it("encuentra la que se pisa", () => {
    expect(actividadSuperpuesta(lista, "2026-12-15", null)?.id).toBe("vid");
    expect(actividadSuperpuesta(lista, "2020-01-01", "2020-12-31")?.id).toBe("olivo");
  });
  it("las fechas son inclusivas y la propia no cuenta", () => {
    expect(actividadSuperpuesta(lista, "2026-11-30", "2026-11-30")?.id).toBe("olivo");
    expect(actividadSuperpuesta([lista[0]!], "2026-12-01", null)).toBeNull();
    expect(actividadSuperpuesta(lista, "2026-12-05", null, "vid")).toBeNull();
  });
  it("sin inicio cuenta desde siempre", () => {
    expect(actividadSuperpuesta([a("x", null, "2000-01-01")], "1999-01-01", "1999-02-01")?.id).toBe("x");
  });
});

describe("avisos de la forma", () => {
  it("arma un aviso por superposición y uno por cada grupo de sitios", () => {
    const avisos = avisosForma({
      area_ha: 4,
      overlaps: [{ id: "l2", name: "L2", overlap_ha: 1.5, overlap_pct: 37.5 }],
      sites_outside: [{ id: "s1", name: "S1" }],
      sites_inside_without_plot: [{ id: "s4", name: "S4" }, { id: "s5", name: "S5" }],
    });
    expect(avisos).toHaveLength(3);
    expect(avisos[0]).toContain("L2: 1,5 ha (38 % de este lote)");
    expect(avisos[1]).toContain("El sitio S1 queda fuera");
    expect(avisos[2]).toContain("Los sitios S4, S5 caen adentro");
  });
  it("sin nada que avisar, no avisa", () => {
    expect(avisosForma({ area_ha: 1, overlaps: [], sites_outside: [], sites_inside_without_plot: [] })).toEqual([]);
  });
});

describe("planilla del resumen", () => {
  it("usa punto y coma, coma decimal y comillas cuando hace falta", () => {
    const r = {
      season: { start: "2026-07-01", end: "2027-07-01", label: "2026/27", start_month: 7, reference_date: "2026-12-13" },
      plots: [
        {
          id: "1", name: "Lote; norte", ended_on: null, area_ha: 2.5, activity_type: "crop", crop_code: "olivo", crop_name: "Olivo",
          crop_group: "Frutales", variety: "Arbequina", planted_year: 2010, age_years: 16, irrigation_method: "goteo", has_site: true,
          water: { irrigations: 3, irrigation_mm: 60.5, irrigation_m3: null, rain_mm: null },
        },
      ],
    } as unknown as ResumenCampo;
    const csv = csvResumen(r, { goteo: "Goteo" });
    expect(csv.startsWith("﻿Campaña 2026/27\n")).toBe(true);
    expect(csv).toContain('"Lote; norte";2,5;Olivo;Arbequina;2010;16;Goteo;;sí;3;60,5;;');
  });
});

describe("frase de totales del resumen", () => {
  const base = { plots: 2, area_ha: 2.6, area_union_ha: 2.6, without_activity: 0, with_site: 1, without_site: 1, ended: 0 };
  it("sin superposición ni lotes terminados", () => {
    expect(textoTotales(base)).toBe("2 lotes, 2,60 ha. 1 con sitio de medición, 1 sin sitio.");
  });
  it("con lotes bajo cubierta", () => {
    expect(textoTotales({ ...base, covered_area_ha: 0.5 })).toBe("2 lotes, 2,60 ha, 0,50 ha bajo cubierta. 1 con sitio de medición, 1 sin sitio.");
  });
  it("lotes superpuestos", () => {
    expect(textoTotales({ ...base, area_ha: 3.1 })).toContain("los lotes se superponen: sumados dan 3,10 ha");
  });
  it("un lote dividido en la campaña: no dice que se superponen y va en singular", () => {
    const t = textoTotales({ ...base, plots: 4, area_ha: 3.9, ended: 1 }, true);
    expect(t).toContain("entran los que terminaron y los que siguieron en su lugar");
    expect(t).not.toContain("superponen");
    expect(t).toContain("1 terminó.");
  });
});
