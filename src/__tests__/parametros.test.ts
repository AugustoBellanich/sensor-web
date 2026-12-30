import { describe, expect, it } from "vitest";

import { agrupar, AREAS, COPIAS_WEB, diferenciaDe, filtrar, textoValor, type Catalogo, type Parametro } from "@/datos/parametros";

const p = (x: Partial<Parametro>): Parametro => ({
  key: "x", area: "aire", label: "X", unit: null, value: 1, reference_value: 1, changed: false, basis: "criterio", source: null, source_2: null, why: "Motivo", decision: "D-1", fixed: false, ...x,
});
const fuente = (code: string, read_on: string | null) => ({ code, title: "T", authors: "A", year: 2000, url: "https://x", kind: "articulo", read_on, note: null });

describe("parámetros y fuentes", () => {
  it("valores con coma, unidad y signo", () => {
    expect(textoValor(0.88, null)).toBe("0,88");
    expect(textoValor(-75, "dBm")).toBe("−75 dBm");
    expect(textoValor("Magnus-Tetens", null)).toBe("Magnus-Tetens");
    expect(textoValor(null, "°C")).toBe("Sin valor");
  });

  it("avisa si el valor en uso ya no es el de la referencia o si la web tiene otro", () => {
    expect(diferenciaDe(p({ changed: true, value: 85, reference_value: 90, unit: "%" }))).toBe("Cambiado: la referencia es 90 %");
    expect(diferenciaDe(p({ key: "pronostico.delta_t_max", value: 9, reference_value: 9, unit: "°C" }))).toBe("La web usa 8 °C");
    expect(diferenciaDe(p({ key: "pronostico.delta_t_max", value: 8, reference_value: 8 }))).toBeNull();
  });

  // Los valores de la migración 20270103120000: si cambia una copia del código, hay que pasar el cambio a la lista.
  it("las copias de la web son las de la lista", () => {
    expect(COPIAS_WEB).toEqual({
      "aire.rocio_mojado": 2, "aire.habitual_dias": 30, "aire.habitual_min": 14,
      "pronostico.delta_t_min": 2, "pronostico.delta_t_max": 8, "pronostico.calor_extremo": 38,
      "eficiencia.goteo": 0.88, "eficiencia.goteo_subterraneo": 0.88, "eficiencia.microaspersion": 0.82, "eficiencia.pivote": 0.84,
      "eficiencia.aspersion": 0.7, "eficiencia.surco": 0.62, "eficiencia.manto_melga": 0.62,
    });
  });

  it("filtra por respaldo y agrupa por fuente y motivo", () => {
    const c: Catalogo = {
      parameters: [
        p({ key: "a", basis: "sin_respaldo", why: "Sin ensayo" }),
        p({ key: "b", basis: "coincide", source: "uno", source_2: "dos", why: null }),
        p({ key: "c", basis: "difiere", source: "uno" }),
        p({ key: "d", basis: "coincide", source: "uno", source_2: "dos", why: null }),
        p({ key: "e", basis: "medido", changed: true }),
        p({ key: "f", basis: "sin_leer", source: "falta" }),
        p({ key: "g" }),
      ],
      sources: [fuente("uno", "2026-12-30"), fuente("dos", "2026-12-30"), fuente("falta", null)],
      crops_without_p: [],
    };
    const claves = (f: Parameters<typeof filtrar>[1]) => filtrar(c, f).map((x) => x.key);
    expect(claves("todos")).toHaveLength(7);
    expect(claves("fuente")).toEqual(["b", "d"]);
    expect(claves("propios")).toEqual(["e", "g"]);
    expect(claves("revisar")).toEqual(["a", "c", "f"]);
    expect(claves("distintos")).toEqual(["e"]);
    const grupos = agrupar(c.parameters, c.sources);
    expect(grupos.map((g) => g.parametros.map((x) => x.key))).toEqual([["a"], ["b", "d"], ["c"], ["e"], ["f"], ["g"]]);
    expect(grupos[1].fuentes.map((f) => f.code)).toEqual(["uno", "dos"]);
  });

  it("cada área se muestra una sola vez", () => {
    expect(new Set(AREAS.map((a) => a.area)).size).toBe(10);
  });
});
