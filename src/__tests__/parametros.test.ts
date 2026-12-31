import { describe, expect, it } from "vitest";

import {
  agrupar, AREAS, armarPedido, BORRADOR_VACIO, borradorDe, coincideConFuente, COPIAS_WEB, diaDeVersion, diferenciaDe, esEditable, filtrar, FUENTE_NUEVA, parametroNuevo, textoDaFuente,
  textoValor, umbralDeP, type Borrador, type Catalogo, type Parametro, type VersionParametro,
} from "@/datos/parametros";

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

describe("editar un parámetro", () => {
  const nogal = p({ key: "p.nogal", value: 0.5, min: 0.1, max: 0.9, version: 1, plots: 1 });
  const b = (x: Partial<Borrador>): Borrador => ({ ...BORRADOR_VACIO, valor: "0,45", fuente: "fao56_p", desde: "0,5", motivo: " Zona árida ", ...x });
  const falta = (x: Partial<Borrador>, par = nogal) => {
    const r = armarPedido(par, b(x));
    return "falta" in r ? r.falta : null;
  };

  it("solo se editan los que traen rango", () => {
    expect(esEditable(nogal)).toBe(true);
    expect(esEditable(p({}))).toBe(false);
    expect(esEditable(p({ min: null, max: null }))).toBe(false);
    expect(falta({}, p({}))).toMatch(/no se edita/);
  });

  it("el umbral es el de la base, sin restos de coma flotante", () => {
    expect([0.45, 0.55, 0.65, 0.3, 0.29].map(umbralDeP)).toEqual([55, 45, 35, 70, 71]);
  });

  it("con una fuente cargada", () => {
    expect(armarPedido(nogal, b({}))).toEqual({ pedido: { p_key: "p.nogal", p_value: 0.45, p_reason: "Zona árida", p_source: "fao56_p", p_source_min: 0.5 } });
    expect(armarPedido(nogal, b({ desde: "0.4", hasta: "0,45" }))).toMatchObject({ pedido: { p_source_min: 0.4, p_source_max: 0.45 } });
  });

  it("con una fuente nueva", () => {
    const nueva = { fuente: FUENTE_NUEVA, titulo: "Riego", autores: "Pérez", enlace: " https://doi.org/10.1/x ", tipo: "articulo" };
    expect(armarPedido(nogal, b(nueva))).toMatchObject({ pedido: { p_new_source: { title: "Riego", authors: "Pérez", year: null, url: "https://doi.org/10.1/x", kind: "articulo" } } });
    expect(armarPedido(nogal, b({ ...nueva, anio: "2025" }))).toMatchObject({ pedido: { p_new_source: { year: 2025 } } });
    expect(falta({ ...nueva, titulo: " " })).toMatch(/título/);
    expect(falta({ ...nueva, anio: "25" })).toMatch(/4 cifras/);
    expect(falta({ ...nueva, enlace: "http://a.com" })).toMatch(/https/);
    expect(falta({ ...nueva, enlace: "https://a.com/x y" })).toMatch(/https/);
  });

  it("medido: pide el ensayo y no manda la fuente que haya quedado escrita", () => {
    expect(falta({ medido: true })).toMatch(/ensayo/);
    expect(armarPedido(nogal, b({ medido: true, ensayo: "docs/x.md" }))).toEqual({ pedido: { p_key: "p.nogal", p_value: 0.45, p_reason: "Zona árida", p_evidence: "docs/x.md" } });
  });

  it("dice qué falta", () => {
    expect(falta({ valor: "" })).toMatch(/valor nuevo/);
    expect(falta({ valor: "0,95" })).toBe("El valor tiene que estar entre 0,1 y 0,9.");
    expect(falta({ valor: "0,455" })).toMatch(/dos decimales/);
    expect(falta({ valor: "0,29" })).toBeNull();
    expect(falta({ fuente: "" })).toMatch(/fuente/);
    expect(falta({ desde: "" })).toMatch(/da la fuente/);
    expect(falta({ hasta: "abc" })).toMatch(/da la fuente/);
    expect(falta({ hasta: "0,3" })).toMatch(/mayor/);
    expect(falta({ motivo: " " })).toMatch(/motivo/);
  });

  it("coincide con la fuente si está dentro de lo que da", () => {
    expect(coincideConFuente(b({}))).toBe(false);
    expect(coincideConFuente(b({ desde: "0,45" }))).toBe(true);
    expect(coincideConFuente(b({ desde: "0,4", hasta: "0,5" }))).toBe(true);
    expect(coincideConFuente(b({ desde: "" }))).toBeNull();
  });

  it("volver a una versión llena el formulario, sin el motivo", () => {
    const v: VersionParametro = { version: 1, value: 0.5, basis: "coincide", source_code: "fao56_p", source_min: 0.5, source_max: 0.5, evidence: null, reason: "Inicial", valid_from: "2026-12-18T03:00:00+00:00", autor: null };
    expect(borradorDe(v)).toEqual({ ...BORRADOR_VACIO, valor: "0,5", fuente: "fao56_p", desde: "0,5" });
    expect(textoDaFuente(v, null)).toBe("Da 0,5");
    expect(textoDaFuente({ ...v, source_min: 8, source_max: 12 }, "h")).toBe("Da de 8 a 12 h");
    expect(diaDeVersion(v.valid_from)).toBe("18/12/2026");
    expect(diaDeVersion("2026-12-18T02:00:00+00:00")).toBe("17/12/2026");
  });

  it("un cultivo sin p propio se puede asignar", () => {
    const pecan = parametroNuevo({ key: "p.pecan", label: "Pecán", plots: 2 });
    expect(armarPedido(pecan, b({}))).toMatchObject({ pedido: { p_key: "p.pecan" } });
  });
});
