import { describe, expect, it } from "vitest";

import type { Campo } from "../datos/campos";
import type { EstadoEquipo } from "../datos/equipos";
import type { EstadoCampo } from "../datos/estadoCampo";
import { aireCampo, armarCampos, avisosCampo, equiposAparte, esViejo, sueloSitio, tramos, type LecturaSitio } from "../datos/inicio";
import type { SaludEquipo } from "../datos/salud";
import type { InfoSitio, PuntoSerie } from "../datos/series";

const AHORA = Date.parse("2026-12-22T18:00:00Z");
const hace = (h: number) => new Date(AHORA - h * 3600e3).toISOString();

const salud = (id: string, causas: [string, number, Record<string, unknown>?][], extra: Partial<SaludEquipo> = {}): SaludEquipo =>
  ({
    device_id: id,
    type: id.slice(0, 3),
    alias: null,
    site_name: `Sitio ${id}`,
    establishment_id: "c1",
    gateway_id: null,
    state: causas[0]?.[0] ?? "al-dia",
    severity: causas[0]?.[1] ?? 0,
    causes: causas.map(([code, severity, data]) => ({ code, severity, title: code, advice: "", data: data ?? {} })),
    ...extra,
  }) as SaludEquipo;

const estado = (items: { level: string; layer: string; reason: string }[]) =>
  ({ establishment_id: "c1", plots: [{ id: "l1", name: "S1-07", layers: { avisos: { level: "aviso", reason: "", items } } }] }) as unknown as EstadoCampo;

const campo = (id: string, name = id, my_role: Campo["my_role"] = "owner") => ({ id, name, my_role }) as Campo;
const equipo = (id: string, extra: Partial<EstadoEquipo> = {}) =>
  ({ id, type: id.slice(0, 3), alias: null, activity: "active", my_role: "owner", site_id: `s-${id}`, site_name: `Sitio ${id}`, establishment_id: "c1", last_reading_at: hace(0.1), ...extra }) as EstadoEquipo;

describe("avisosCampo", () => {
  it("con el receptor caído, sus sensores no suman otro aviso por lo mismo, pero sí por su batería", () => {
    const a = avisosCampo(
      [
        salud("C01-1", [["bateria-critica", 5, { battery_pct: 0 }], ["sin-conexion-gateway", 2, { gateway_id: "N01-1" }]]),
        salud("N01-1", [["sin-conexion", 6, { since: hace(168) }]]),
      ],
      null,
      new Date(AHORA),
    );
    expect(a.map((x) => x.quien)).toEqual(["Sitio N01-1", "Sitio C01-1"]);
    expect(a[0]).toMatchObject({ nivel: "grave", a: "/equipo/N01-1" });
    expect(a[0].texto).toContain("Sin conexión hace 7 días");
    expect(a[0].texto).toContain("1 equipo no envía datos por eso.");
    expect(a[1].texto).toContain("Batería crítica (0 %)");
  });
  it("si el receptor no está en la lista (es de otra persona), el aviso del sensor queda", () => {
    expect(avisosCampo([salud("B01-1", [["sin-conexion-gateway", 2, { gateway_id: "N01-9" }]])], null)).toHaveLength(1);
  });
  it("de los lotes toma agua, clima y cuaderno; lo de la red ya está por equipo", () => {
    const a = avisosCampo(
      [salud("B01-1", [["intermitente", 1]])],
      estado([
        { level: "aviso", layer: "red", reason: "repetido" },
        { level: "grave", layer: "agua", reason: "Agua útil 32 %, bajo el umbral de 40 %" },
        { level: "info", layer: "cuaderno", reason: "no va" },
      ]),
    );
    expect(a.map((x) => x.quien)).toEqual(["S1-07", "Sitio B01-1"]);
    expect(a[0].a).toBe("/campo/c1/lote/l1");
  });
  it("sin problemas, o con equipos que nunca enviaron, no hay avisos", () => {
    expect(avisosCampo([salud("B01-1", []), salud("B01-2", [], { state: "sin-datos" })], estado([]))).toEqual([]);
  });
});

describe("armarCampos", () => {
  it("grave, aviso y el resto; dentro de cada grupo, por nombre; con los que un admin ve sin tener rol", () => {
    const s = [
      salud("B01-1", [["intermitente", 1]], { establishment_id: "z" }),
      salud("N01-1", [["sin-conexion", 6]], { establishment_id: "m" }),
    ];
    const r = armarCampos([campo("b"), campo("a"), campo("z"), campo("m"), campo("ajeno", "ajeno", null)], [], s, new Map());
    expect(r.map((c) => c.id)).toEqual(["m", "z", "a", "ajeno", "b"]);
    expect(r[2]).toMatchObject({ equipos: 0, sitios: [], ultimo: null });
  });
  it("el último dato es el más nuevo de los sensores; los retirados no cuentan", () => {
    const [c] = armarCampos(
      [campo("c1")],
      [
        equipo("B01-1", { last_reading_at: "2026-12-22T14:00:00-03:00" }),
        equipo("C01-1", { last_reading_at: "2026-12-22T16:30:00+00:00" }),
        equipo("B01-2", { activity: "retired", last_reading_at: hace(0) }),
        equipo("N01-1", { last_reading_at: null }),
      ],
      [],
      new Map(),
    );
    expect(c.ultimo).toBe("2026-12-22T14:00:00-03:00"); // 17:00 UTC
    expect(c.equipos).toBe(3);
    expect(c.sitios.map((x) => x.tipo)).toEqual(["B01", "C01"]);
  });
  it("cuenta los equipos propios que quedan fuera de los campos", () => {
    const e = [equipo("B01-1"), equipo("B01-2", { site_id: null, establishment_id: null }), equipo("B01-3", { establishment_id: null }), equipo("B01-4", { my_role: null, site_id: null })];
    expect(equiposAparte(e, armarCampos([campo("c1")], e, [], new Map()))).toEqual({ sinUbicar: 1, ajenos: 1 });
  });
});

const punto = (h: number, v: Partial<PuntoSerie>): PuntoSerie => ({ t: hace(h), family: "B01", n: 1, ...v }) as PuntoSerie;
const lectura = (info: Partial<InfoSitio>, tipo: "B01" | "C01" = "B01", serie: PuntoSerie[] = []): LecturaSitio => ({
  sitio: { id: "s1", titulo: "Inicio riego", tipo },
  info: { electrodes: [], last_b01: null, prev_b01: null, last_c01: null, ...info } as InfoSitio,
  serie,
});
const niveles = (index: number, depth: number, con = true) => {
  const p = (hv: number) => (con ? { mv: null, hg: null, hv } : null);
  return { index, depth, texture: null, calibrated: con, density: null, since: "", pmp: p(10), cc: p(30), sat: p(45) };
};

describe("sueloSitio", () => {
  it("con PMP y CC, agua útil del perfil, también en la curva", () => {
    const s = sueloSitio(
      lectura({ electrodes: [niveles(1, 20)], last_b01: { t: hace(0.2), soil_temp: 25, e1_hv: 20, e1_mv: 900 } }, "B01", [punto(1, { e1_hv: 25 })]),
      AHORA,
    );
    expect(s).toMatchObject({ valor: "50 %", etiqueta: "agua útil", viejo: false, temp: 25 });
    expect(s.curva[0].v).toBeCloseTo(75);
  });
  it("sin niveles, la profundidad del medio con su etiqueta, sin promediar", () => {
    const s = sueloSitio(
      lectura({ electrodes: [niveles(1, 60, false), niveles(2, 20, false), niveles(3, 40, false)], last_b01: { t: hace(0.2), soil_temp: null, e1_hv: 30, e2_hv: 10, e3_hv: 18.44 } }),
      AHORA,
    );
    expect(s).toMatchObject({ valor: "18,4 % vol", etiqueta: "40 cm" });
  });
  it("solo mV: sin calibración, y nunca muestra mV", () => {
    expect(sueloSitio(lectura({ last_b01: { t: hace(0.2), soil_temp: 20, e1_mv: 900 } }), AHORA)).toMatchObject({ valor: null, etiqueta: "Sin calibración" });
  });
  it("sin lecturas", () => {
    expect(sueloSitio(lectura({}), AHORA)).toMatchObject({ valor: null, etiqueta: "Sin datos", viejo: true });
  });
});

describe("aireCampo", () => {
  it("con varios C01, el dato más nuevo; con más de 2 h es viejo", () => {
    const c = (h: number, air_temp: number) => lectura({ last_c01: { t: hace(h), air_temp, humidity: 40 } }, "C01");
    expect(aireCampo([c(50, 20), c(1, 31)], AHORA)).toMatchObject({ temp: 31, viejo: false, varios: true });
    expect(aireCampo([c(50, 20)], AHORA)).toMatchObject({ temp: 20, viejo: true, varios: false });
    expect(aireCampo([lectura({}, "C01")], AHORA)).toBeNull();
  });
  it("el corte es de 2 h, y sin fecha es viejo", () => {
    expect(esViejo(hace(2), AHORA)).toBe(false);
    expect(esViejo(hace(2.01), AHORA)).toBe(true);
    expect(esViejo(null, AHORA)).toBe(true);
  });
});

describe("tramos", () => {
  it("un hueco de datos corta la línea; los nulos no cuentan", () => {
    const h = 3600e3;
    expect(tramos([{ t: 0, v: 1 }, { t: h, v: null }, { t: 2 * h, v: 2 }, { t: 6 * h, v: 3 }]).map((x) => x.length)).toEqual([2, 1]);
    expect(tramos([])).toEqual([]);
  });
});
