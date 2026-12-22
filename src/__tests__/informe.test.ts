import { describe, expect, it, vi } from "vitest";

import type { Dia, Electrodo } from "@/datos/agro";
import type { EventoAgua } from "@/datos/campos";
import type { EventoCuaderno } from "@/datos/cuaderno";
import {
  agrupar, agruparAire, armarInforme, conSigno, formaVigente, heredaClima, inicioMs, mover, num, periodoDe, periodoInicial, sostenida, sumarDias, textoPeriodo,
  type Crudo, type SitioSuelo,
} from "@/datos/informe";
import { eje, marcasDeTiempo } from "@/datos/informeEjes";
import { metrosEntre } from "@/datos/informeCarga";
import type { PuntoSerie } from "@/datos/series";

vi.mock("@/datos/supabase", () => ({ supabase: {} }));

const H = 3600e3;
const semana = periodoDe("semana", "2026-12-16");
const hora = (t: number, hv: [number | null, number | null, number | null], n = 6) =>
  ({ t: new Date(t).toISOString(), family: "B01", n, e1_mv: 500, e2_mv: 500, e3_mv: 500, e1_hv: hv[0], e2_hv: hv[1], e3_hv: hv[2], e1_hg: null, e2_hg: null, e3_hg: null, soil_temp: 25 }) as unknown as PuntoSerie;
const aire = (dia: string, d: Partial<Dia> = {}): Dia => ({
  dia, family: "C01", n: 72, horas_datos: 24, tmin: 18, tmax: 34, tmed: 26, hum_min: 40, hum_max: 90, hum_med: 60, dpv_med: 1.5, dpv_max: 3,
  rocio_min: 10, horas_frio: 0, horas_frio_0_72: 0, horas_helada: 0, horas_calor: 5, gdd: 16, ...d,
});
const suelo = (dia: string): Dia => ({ ...aire(dia), family: "B01", tmin: 22, tmax: 28, tmed: 25 });
const dias = (desde: string, n: number) => Array.from({ length: n }, (_, i) => sumarDias(desde, i));
const punto = (hv: number) => ({ mv: null, hv, hg: null });
const electrodo = (index: number, niveles = false): Electrodo => ({
  index, depth: index * 20, texture: null, calibrated: true, pmp: niveles ? punto(10) : null, cc: niveles ? punto(30) : null, sat: niveles ? punto(45) : null,
});
/** Una semana de promedios por hora con la humedad que diga la función (hora 0 = lunes 0 h). */
const sitio = (f: (h: number) => number, d: Partial<SitioSuelo> = {}): SitioSuelo => ({
  id: "s1", nombre: "Fin riego", lat: -28.4676, lng: -65.7284, equipos: ["B01-X"], electrodos: [1, 2, 3].map((i) => electrodo(i)),
  dias: dias("2026-12-14", 7).map(suelo),
  serie: Array.from({ length: 168 }, (_, h) => hora(inicioMs("2026-12-14") + h * H, [f(h), f(h), f(h)])),
  mojados: [], curvas: { total: 900, sondas: [0, 26, 1].map((provisional) => ({ estandar: 900 - provisional, provisional, extrapolada: 0, sinCurva: 0 })) }, ...d,
});
const crudo = (d: Partial<Crudo> = {}): Crudo => ({
  periodo: semana, ahora: Date.parse("2026-12-22T15:00:00Z"), campo: { nombre: "Prueba" }, lugar: null, copa: [], pozos: [],
  lote: { nombre: "L1", cultivo: "Almendro", fenologia: null, umbral: 50 },
  formas: [], actividades: [], sistemas: [], cubiertas: [], agua: [], cuaderno: [], suelo: [], otrosSitios: [], clima: null, ...d,
});
const clima = (d: Dia[], previos: Dia[] = []) => ({ id: "c", nombre: "Clima", equipos: ["C01-X"], metros: 360, dias: d, previos, horas: [] });
const evento = (d: Partial<EventoAgua>): EventoAgua => ({
  id: "e", kind: "riego", started_at: "2026-12-16T10:00:00Z", duration_min: 480, origin: "manual", notes: null, voided_at: null, created_by_name: "Ana", gross_mm: 12, net_mm: 11, ...d,
});
const titulos = (c: Crudo) => armarInforme(c).frases.map((f) => f.titulo);

describe("períodos", () => {
  it("semana de lunes a domingo, mes entero y campaña desde el mes del campo", () => {
    expect(semana).toEqual({ tipo: "semana", desde: "2026-12-14", hasta: "2026-12-20" });
    expect(periodoDe("semana", "2026-12-20")).toEqual(semana); // el domingo es de la semana que termina
    expect(periodoDe("mes", "2028-02-10")).toMatchObject({ desde: "2028-02-01", hasta: "2028-02-29" });
    expect(periodoDe("campana", "2026-12-16", 7)).toMatchObject({ desde: "2026-07-01", hasta: "2027-06-30" });
    expect(periodoDe("campana", "2026-12-16", 1)).toMatchObject({ desde: "2026-01-01", hasta: "2026-12-31" });
  });
  it("arranca en el último período completo; la campaña, en la de hoy", () => {
    expect(periodoInicial("dia", "2026-12-22").desde).toBe("2026-12-21");
    expect(periodoInicial("semana", "2026-12-22")).toEqual(semana);
    expect(periodoInicial("mes", "2026-12-22").desde).toBe("2026-11-01");
    expect(periodoInicial("campana", "2026-12-22").desde).toBe("2026-07-01");
  });
  it("anterior y siguiente", () => {
    expect(mover(periodoDe("mes", "2026-03-31"), -1).hasta).toBe("2026-02-28");
    expect(mover(periodoDe("campana", "2026-12-16", 7), -1, 7).desde).toBe("2025-07-01");
    expect(mover({ tipo: "fechas", desde: "2026-12-01", hasta: "2026-12-10" }, -1)).toMatchObject({ desde: "2026-11-21", hasta: "2026-11-30" });
    expect(mover({ tipo: "fechas", desde: "2026-12-01", hasta: "2026-12-10" }, 1)).toMatchObject({ desde: "2026-12-11", hasta: "2026-12-20" });
  });
  it("se escriben como se dicen", () => {
    expect(textoPeriodo(semana)).toBe("Lunes 14 al domingo 20 de diciembre de 2026");
    expect(textoPeriodo(periodoDe("semana", "2027-01-01"))).toBe("Lunes 28 de diciembre de 2026 al domingo 3 de enero de 2027");
    expect(textoPeriodo(periodoDe("dia", "2026-12-20"))).toBe("Domingo 20 de diciembre de 2026");
    expect(textoPeriodo(periodoDe("mes", "2026-12-20"))).toBe("Diciembre de 2026");
  });
});

describe("cuentas", () => {
  it("números con coma, sin menos cero", () => {
    expect([num(-0.04), num(1234.5), num(null), conSigno(2.42), conSigno(-0.02), conSigno(-1.26)]).toEqual(["0,0", "1.234,5", "—", "+2,4", "0,0", "−1,3"]);
  });
  it("agrupa desde las 0 h de Argentina y cada hora pesa igual", () => {
    const t = inicioMs("2026-12-14");
    const g = agrupar([hora(t, [10, null, null], 1), hora(t + 5 * H, [20, null, null], 3), hora(t + 6 * H, [30, null, null])], "hv", 6, "2026-12-14");
    expect(g.map((x) => [x.t - t, x.v[0], x.v[1]])).toEqual([[0, 15, null], [6 * H, 30, null]]);
  });
  it("por mes: extremos, sumas y media por horas con datos", () => {
    const [g] = agruparAire([aire("2026-12-01", { tmin: 5, tmed: 20, horas_datos: 6 }), aire("2026-12-02", { tmax: 40, tmed: 30, horas_datos: 18 })], true);
    expect(g).toMatchObject({ texto: "dic 26", tmin: 5, tmax: 40, tmed: 27.5, calor: 10, gdd: 32 });
  });
  it("una subida cuenta solo si sigue en pie 6 a 12 h después", () => {
    const t = inicioMs("2026-12-14") + 48 * H;
    const m = { t: new Date(t).toISOString(), electrodo: 2, subida: 6, unidad: "hv" as const };
    const serie = (f: (h: number) => number) => sitio(f).serie;
    expect(sostenida(m, serie((h) => (h >= 48 ? 26 : 20)))).toBe(6);
    expect(sostenida(m, serie((h) => (h >= 48 && h < 51 ? 26 : 20)))).toBeNull(); // pico que vuelve
    expect(sostenida(m, serie((h) => (h >= 48 ? 26 : 20)).slice(0, 52))).toBeNull(); // todavía no se sabe
  });
});

describe("ejes y distancias", () => {
  it("el eje cubre los datos y no exagera un cambio chico", () => {
    expect(eje([14.9, 27.1], 8)).toEqual({ lo: 10, hi: 30, marcas: [10, 15, 20, 25, 30] });
    const chico = eje([20, 20.1], 8);
    expect(chico.hi - chico.lo).toBeGreaterThanOrEqual(8);
  });
  it("rótulos según el largo", () => {
    expect(marcasDeTiempo(periodoDe("dia", "2026-12-20")).map((m) => m.texto)).toEqual(["0 h", "6 h", "12 h", "18 h", "24 h"]);
    expect(marcasDeTiempo(semana).map((m) => m.texto)).toEqual(["lun 14", "mar 15", "mié 16", "jue 17", "vie 18", "sáb 19", "dom 20"]);
    expect(marcasDeTiempo(periodoDe("campana", "2026-12-20"))).toHaveLength(12);
  });
  it("metros entre dos puntos: 0,001° de latitud son 111 m", () => {
    expect(metrosEntre({ latitude: -28.467, longitude: -65.728 }, { latitude: -28.468, longitude: -65.728 })).toBeCloseTo(111.2, 0);
  });
});

describe("vigencias", () => {
  const forma = (id: string, desde: string, hasta: string | null) => ({ id, valid_from: desde, valid_to: hasta, area_ha: 1, boundary: { type: "Polygon" as const, coordinates: [] }, created_by_name: null });
  it("usa la forma del cierre del período; antes de la primera, la primera", () => {
    const l = [forma("b", "2026-12-20", null), forma("a", "2026-11-06", "2026-12-20")];
    expect(formaVigente(l, semana)?.id).toBe("b");
    expect(formaVigente(l, periodoDe("mes", "2026-11-10"))?.id).toBe("a");
    expect(formaVigente(l, periodoDe("mes", "2026-08-10"))?.id).toBe("a");
  });
  it("bajo invernadero no vale el clima del campo; bajo malla sí", () => {
    const c = (kind: "invernadero" | "malla", hasta: string | null = null) => [{ id: "1", plot_id: "l", valid_from: "2026-10-01", valid_to: hasta, kind, notes: null }];
    expect(heredaClima(c("invernadero"), semana)).toBe(false);
    expect(heredaClima(c("invernadero", "2026-12-14"), semana)).toBe(true); // se sacó antes
    expect(heredaClima(c("malla"), semana)).toBe(true);
    expect(armarInforme(crudo({ cubiertas: c("invernadero") })).sinClima).toContain("bajo cubierta");
  });
});

describe("informe", () => {
  it("compara con la semana anterior solo si las dos están completas", () => {
    const d = dias("2026-12-14", 7).map((x) => aire(x));
    const antes = dias("2026-12-07", 7).map((x) => aire(x, { horas_calor: 2, tmed: 24 }));
    expect(armarInforme(crudo({ clima: clima(d, antes) })).cifras.map((c) => [c.valor, c.detalle])).toEqual([
      ["—", "nada cargado"], ["26,0", "semana anterior: 24,0"], ["35", "semana anterior: 14"], ["112", "semana anterior: 112"],
    ]);
    expect(armarInforme(crudo({ clima: clima(d, antes.slice(3)) })).cifras[2]!.detalle).toBe("sin período anterior para comparar");
    expect(armarInforme(crudo({ clima: clima(d.slice(2), antes) })).cifras[2]!.detalle).toBe("con 120 de 168 h de datos");
  });
  it("un período en curso no se compara y dice hasta cuándo hay datos", () => {
    const i = armarInforme(crudo({ ahora: Date.parse("2026-12-17T03:00:00Z"), clima: clima(dias("2026-12-14", 3).map((x) => aire(x))) }));
    expect(i.enCurso).toBe("Período en curso: datos hasta el 17/12/2026 a las 00:00.");
    expect(i.cifras[1]!.detalle).toBe("hasta ahora");
    expect(i.equipos[0]!.horas).toBe("72 de 72");
  });
  it("sin nada cargado no inventa ceros", () => {
    const i = armarInforme(crudo());
    expect(i.cifras.map((c) => c.valor)).toEqual(["—", "—", "—", "—"]);
    expect(i.frases).toEqual([{ titulo: "A completar", texto: "no hay riegos ni lluvias cargados." }]);
    expect(i.sinClima).toBe("Sin datos de aire del campo en el período.");
  });
  it("cambio de humedad: del primer al último día; menos de 1 punto no es un cambio", () => {
    const sube = armarInforme(crudo({ suelo: [sitio((h) => 15 + h / 48)] }));
    expect(sube.frases[0]).toEqual({ titulo: "Suelo, Fin riego", texto: "la humedad subió entre el comienzo y el final: +3,0 a 20 cm, +3,0 a 40 cm y +3,0 a 60 cm (puntos de %)." });
    expect(sube.equipos[0]!.calculo).toBe("curva a 20 cm, estándar; a 40 cm, estándar (97\u00a0%), provisional (3\u00a0%); a 60 cm, estándar (99\u00a0%), provisional (menos de 1\u00a0%)");
    expect(armarInforme(crudo({ suelo: [sitio(() => 15)] })).frases[0]!.texto).toBe("la humedad cambió menos de 1 punto en todas las profundidades.");
  });
  it("agua útil: cuenta los días bajo el umbral con los niveles cargados", () => {
    const s = sitio((h) => (h < 72 ? 25 : 15), { electrodos: [1, 2, 3].map((i) => electrodo(i, true)) }); // 75 % tres días, 25 % cuatro
    const i = armarInforme(crudo({ suelo: [s] }));
    expect(i.suelo[0]!.aguaUtil).toMatchObject({ dias: 7, bajoUmbral: 4, capas: 3 });
    expect(i.suelo[0]!.aguaUtil!.min).toBeCloseTo(25);
    expect(i.frases[0]).toEqual({ titulo: "Agua útil baja", texto: "menos de 50 %, el umbral del lote, en Fin riego (4 de 7 días)." });
  });
  it("una subida sostenida se avisa solo si no hay un riego cargado cerca", () => {
    const t = new Date(inicioMs("2026-12-16") + 7 * H).toISOString();
    const s = sitio((h) => (h >= 55 ? 26 : 20), { mojados: [{ t, electrodo: 1, subida: 6, unidad: "hv" }] });
    expect(armarInforme(crudo({ suelo: [s] })).revisar).toContain("Fin riego, a 20 cm, mié 16/12 a las 07:00");
    expect(armarInforme(crudo({ suelo: [s], agua: [evento({})] })).revisar).toBeNull();
  });
  it("riegos: solo los del período en hora argentina, con su total", () => {
    const i = armarInforme(crudo({ agua: [
      evento({}), evento({ id: "l", kind: "lluvia", started_at: "2026-12-14T15:00:00Z", duration_min: null, gross_mm: 9 }),
      evento({ id: "n", started_at: "2026-12-21T02:30:00Z", gross_mm: null }), // domingo 23:30 en Argentina
      evento({ id: "x", started_at: "2026-12-21T03:30:00Z" }), // ya es lunes
    ] }));
    expect(i.manejo.map((a) => [a.id, a.cuando, a.detalle])).toEqual([["l", "lun 14/12", "9,0 mm"], ["e", "mié 16/12, 07:00", "12,0 mm · 8 h"], ["n", "dom 20/12, 23:30", "sin cantidad · 8 h"]]);
    expect(i.textoAgua).toBe("21,0 mm brutos, 1 sin cantidad");
  });
  it("carencia de una aplicación anterior que sigue vigente al cierre", () => {
    const a = { id: "a", kind: "aplicacion", occurred_on: "2026-12-10", occurred_time: null, data: { product: "Producto A", withholding_days: 14 }, notes: null, voided_at: null, created_by_name: null } as unknown as EventoCuaderno;
    const i = armarInforme(crudo({ cuaderno: [a] }));
    expect(i.manejo).toEqual([]);
    expect(i.frases[0]).toEqual({ titulo: "Carencia vigente", texto: "Producto A, aplicado el 10/12/2026. Se puede cosechar desde el 24/12/2026." });
  });
  it("helada, calor extremo y como mucho cinco frases, con lo que falta al final", () => {
    const d = dias("2026-12-14", 7).map((x, i) => aire(x, i === 0 ? { tmin: -1.5, horas_helada: 3 } : i === 3 ? { tmax: 38.1 } : {}));
    const sitios = ["A", "B", "C", "D"].map((nombre) => sitio((h) => 15 + h / 48, { id: nombre, nombre }));
    expect(titulos(crudo({ clima: clima(d), suelo: sitios }))).toEqual(["Helada", "Calor extremo", "Suelo, A", "Suelo, B", "A completar"]);
  });
});

describe("para los gráficos", () => {
  it("suma los milímetros por día y separa riego de lluvia; sin cantidad no suma", () => {
    const i = armarInforme(crudo({ agua: [
      evento({ id: "a" }), evento({ id: "b", gross_mm: 3 }), evento({ id: "c", kind: "lluvia", gross_mm: 4.5 }), evento({ id: "d", started_at: "2026-12-18T10:00:00Z", gross_mm: null }),
    ] }));
    expect(i.aguaDias).toEqual([{ dia: "2026-12-16", riego: 15, lluvia: 4.5 }]);
  });
  it("el agua útil de cada día es la misma serie que da la media y los días bajo el umbral", () => {
    const i = armarInforme(crudo({ suelo: [sitio((h) => (h < 48 ? 15 : 25), { electrodos: [1, 2, 3].map((k) => electrodo(k, true)) })] }));
    const a = i.suelo[0]!.aguaUtil!;
    expect(a.serie.map((x) => Math.round(x.pct))).toEqual([25, 25, 75, 75, 75, 75, 75]);
    expect(a.bajoUmbral).toBe(2);
    expect(a.media).toBeCloseTo(a.serie.reduce((s, x) => s + x.pct, 0) / 7, 9);
  });
});

describe("ficha del lote", () => {
  const act = (d: object = {}) => ({
    id: "a", activity_type: "crop", crop_code: "almendro", crop: null, crop_name: "Almendro", variety: null, row_spacing_m: 6, plant_spacing_m: 3, planted_year: 2022,
    inter_row_cover: "cubierta_vegetal", phenological_stage: "Llenado de fruto", start_date: "2022-08-01", end_date: null, ...d,
  }) as unknown as Crudo["actividades"][number];
  const forma = { id: "f", valid_from: "2026-11-06", valid_to: null, area_ha: 0.3985, boundary: { type: "Polygon" as const, coordinates: [] }, created_by_name: null };
  const lugar = { name: "Campo", description: null, province: null, department: null, area_ha: 1, boundary: null, plots: [], season_start_month: 7 } as Crudo["lugar"];
  const anota = (kind: string, occurred_on: string, data: object = {}) => ({ id: kind + occurred_on, kind, occurred_on, occurred_time: null, data, notes: null, voided_at: null, created_by_name: null }) as unknown as EventoCuaderno;
  const ficha = (d: Partial<Crudo>) => {
    const i = armarInforme(crudo({ formas: [forma], ...d }));
    return Object.fromEntries([...i.lote, ...i.loteDetalle].map((r) => [r.etiqueta, r.valor.replaceAll("\u00a0", " ")]));
  };
  it("edad, marco y plantas del lote según el marco", () => {
    expect(ficha({ actividades: [act()] })).toMatchObject({ Cultivo: "Almendro", Plantación: "2022 (4 años)", Marco: "6 × 3 m", Plantas: "556 por ha; unas 221 en el lote, según el marco" });
  });
  it("con dos cultivos no estima cuántas plantas hay", () => {
    expect(ficha({ actividades: [act(), act({ id: "b", crop_name: "Olivo" })] }).Plantas).toBe("556 por ha; 556 por ha");
  });
  it("el estado sin fecha de la ficha solo sale en un informe reciente; uno observado manda", () => {
    expect(ficha({ actividades: [act()] }).Estado).toBe("Llenado de fruto (según la ficha del lote, sin fecha)");
    expect(ficha({ actividades: [act()], periodo: periodoDe("mes", "2026-10-10") }).Estado).toBeUndefined();
    const lote = { nombre: "L1", cultivo: "Almendro", fenologia: { fecha: "2026-12-10", texto: "Floración" }, umbral: 50 };
    expect(ficha({ actividades: [act()], lote }).Estado).toBe("Floración (observado el 10/12/2026)");
  });
  it("nombra lo que hubo antes", () => {
    expect(ficha({ actividades: [act(), act({ id: "v", crop_name: "Olivo", start_date: "2010-03-01", end_date: "2021-12-31" })] })).toMatchObject({ Cultivo: "Almendro", Antes: "Olivo (2010 a 2021)" });
  });
  it("la campaña cuenta desde su comienzo hasta el cierre del informe", () => {
    const agua = [evento({ id: "1", started_at: "2026-06-30T12:00:00Z" }), evento({ id: "2", started_at: "2026-07-01T12:00:00Z" }), evento({ id: "3" }), evento({ id: "4", kind: "lluvia", gross_mm: 9 }), evento({ id: "5", started_at: "2026-12-21T12:00:00Z" })];
    const cuaderno = [anota("aplicacion", "2026-06-10"), anota("labor", "2026-08-10"), anota("cosecha", "2026-12-01", { quantity: 1.2, unit: "t" })];
    expect(ficha({ lugar, agua, cuaderno }).Campaña).toBe("2026/27, desde el 01/07/2026: 2 riegos (24 mm), 1 lluvia (9 mm), 1 labor y 1 cosecha (1.200 kg)");
    expect(ficha({ lugar }).Campaña).toBe("2026/27, desde el 01/07/2026: sin riegos, lluvias ni manejo cargados");
    expect(ficha({ lugar, periodo: periodoDe("campana", "2026-12-16", 7) }).Campaña).toBeUndefined(); // es el mismo período
  });
  it("el agua útil del lote es la media de sus puntos y encabeza el resumen", () => {
    const con = { electrodos: [1, 2, 3].map((k) => electrodo(k, true)) };
    const i = armarInforme(crudo({ suelo: [sitio(() => 15, { id: "a", ...con }), sitio(() => 25, { id: "b", ...con })] }));
    expect(i.cifras).toHaveLength(4);
    expect(i.cifras[0]).toEqual({ valor: "50", unidad: "%", titulo: "Agua útil media", detalle: "umbral del lote: 50 %" });
  });
});
