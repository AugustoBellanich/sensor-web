import { describe, expect, it } from "vitest";

import { tono } from "@/tema/tono";

import {
  filasTabla,
  textoDiasTarjeta,
  type EstadoLote,
} from "@/datos/estadoCampo";
import {
  colorUmbral,
  diaCorto,
  extrasDia,
  estaciones,
  faltaEnLaBase,
  nombreEstacion,
  avisoPulverizar,
  repartirAvisos,
  umbralesVisibles,
  etiquetaUmbral,
  horaEmision,
  lluviaDia,
  nivelDiasUmbral,
  numero,
  serieGrafico,
  valorDiasUmbral,
  type DiaPronostico,
  type DiasUmbral,
  type Pronostico,
} from "@/datos/pronostico";

type Disponible = Extract<Pronostico, { available: true }>;

function pronostico(extra: Partial<Disponible> = {}): Disponible {
  const hora = (t: string, temp: number) => ({
    t,
    loc: t,
    temp,
    temp_min: temp - 1,
    temp_max: temp + 2,
    rh: 50,
    wind: 10,
    precip: 0,
    prob: 5,
    delta_t: 6,
  });
  return {
    available: true,
    establishment_id: "e",
    point: { lat: -28.3, lng: -65.6 },
    scope: "zona",
    legend: "Pronóstico de la zona, sin ajustar al lote",
    issued_at: "2026-12-18T10:00:00Z",
    is_fallback: false,
    n_models: 4,
    models: ["ecmwf_ifs025", "gem_seamless", "gfs_seamless", "icon_seamless"],
    sources: [
      {
        code: "open_meteo",
        name: "Open-Meteo",
        attribution: "Datos del pronóstico: Open-Meteo.com (CC BY 4.0)",
        url: null,
        license: null,
      },
    ],
    days: [],
    alerts: {
      helada: { level: "bien", text: "Sin riesgo de helada esta semana" },
      aplicar: { level: "bien", text: "Mejor momento: mañana de 13 a 20 h" },
      lluvia: { level: "neutro", text: "Sin lluvia esperada en 7 días" },
    },
    hours_72: [
      hora("2026-12-18T12:00:00Z", 30),
      hora("2026-12-18T13:00:00Z", 31),
    ],
    chart: { thresholds: [0, 2, 35], show: false, reason: null },
    measured: {
      site_id: "s",
      site_name: "Estación",
      hours: [
        { t: "2026-12-18T11:00:00Z", temp: 29, rh: 40 },
        { t: "2026-12-18T12:00:00Z", temp: 30.5, rh: 40 },
      ],
    },
    rules_version: 1,
    generated_at: "2026-12-18T12:30:00Z",
    ...extra,
  };
}

describe("pronóstico del campo (D-172)", () => {
  it("dice la hora de la emisión en hora argentina", () => {
    expect(horaEmision("2026-12-18T10:00:00Z")).toBe("del 18/12 a las 7:00");
    expect(horaEmision("2026-12-18T22:30:00Z")).toBe("del 18/12 a las 19:30");
  });

  it("escribe los números con coma", () => {
    expect(numero(12.34, 1)).toBe("12,3");
    expect(numero(null)).toBe("—");
    expect(numero(-0.4)).toBe("0");
    expect(numero(-1.5, 1)).toBe("-1,5");
  });

  it("dice la lluvia del día solo si vale la pena", () => {
    const d = (rain_mm: number | null, rain_prob: number | null) =>
      ({ rain_mm, rain_prob }) as DiaPronostico;
    expect(lluviaDia(d(0.3, 20))).toBeNull();
    expect(lluviaDia(d(3, 80))).toBe("3,0 mm · 80 %");
    expect(lluviaDia(d(12, 70))).toBe("12 mm · 70 %");
    expect(lluviaDia(d(null, null))).toBeNull();
  });

  it("junta lo medido y lo pronosticado en un mismo eje de horas", () => {
    const s = serieGrafico(pronostico());
    expect(s.tiempos.map((t) => new Date(t).toISOString())).toEqual([
      "2026-12-18T11:00:00.000Z",
      "2026-12-18T12:00:00.000Z",
      "2026-12-18T13:00:00.000Z",
    ]);
    expect(s.medida).toEqual([29, 30.5, null]);
    expect(s.pronosticada).toEqual([null, 30, 31]);
    expect(s.min).toEqual([null, 29, 30]);
    expect(s.max).toEqual([null, 32, 33]);
    expect(s.conBanda).toBe(true);
  });

  it("conserva lo que se había pronosticado para las horas pasadas, junto a lo medido", () => {
    const pasada = (t: string, temp: number) => ({
      t,
      loc: t,
      temp,
      temp_min: temp - 2,
      temp_max: temp + 1,
      n: 4,
      issued_at: "2026-12-17T22:00:00Z",
    });
    const hours_past = [
      pasada("2026-12-18T10:00:00Z", 26),
      pasada("2026-12-18T11:00:00Z", 28),
    ];
    const s = serieGrafico(pronostico({ hours_past }));
    expect(s.pronosticada).toEqual([26, 28, 30, 31]);
    expect(s.medida).toEqual([null, 29, 30.5, null]);
    expect(s.min).toEqual([24, 26, 29, 30]);
    expect(s.max).toEqual([27, 29, 32, 33]);
    // Sin C01 no hay con qué comparar: solo las horas que vienen.
    expect(
      serieGrafico(pronostico({ hours_past, measured: null })).pronosticada,
    ).toEqual([30, 31]);
  });

  it("los umbrales no usan el rojo de lo medido", () => {
    expect(colorUmbral(0)).toBe(tono("#0284c7"));
    expect(colorUmbral(35)).toBe(tono("#7c3aed"));
  });

  it("con un solo modelo (respaldo) no hay banda", () => {
    expect(
      serieGrafico(
        pronostico({ n_models: 1, is_fallback: true, measured: null }),
      ).conBanda,
    ).toBe(false);
  });

  it("nombra las líneas de umbral", () => {
    expect(etiquetaUmbral(0)).toBe("Helada 0 °C");
    expect(etiquetaUmbral(35)).toBe("35 °C");
  });
});

describe("días hasta el umbral (D-172, 1)", () => {
  const d = (x: Partial<DiasUmbral>): DiasUmbral => ({
    state: "estimado",
    text: null,
    rules_version: 1,
    ...x,
  });

  it("da un nivel de color según cuánto falta", () => {
    expect(nivelDiasUmbral(d({ state: "ya_bajo_umbral", days: 0 }))).toBe(
      "grave",
    );
    expect(nivelDiasUmbral(d({ days: 3 }))).toBe("aviso");
    expect(nivelDiasUmbral(d({ days: 6 }))).toBe("info");
    expect(nivelDiasUmbral(d({ days: null, more_than: 14 }))).toBe("bien");
    expect(nivelDiasUmbral(d({ state: "sin_secado_limpio" }))).toBe("sin_dato");
    expect(nivelDiasUmbral(null)).toBe("sin_dato");
  });

  it("da un número para ordenar la tabla", () => {
    expect(valorDiasUmbral(d({ days: 4 }))).toBe(4);
    expect(valorDiasUmbral(d({ state: "ya_bajo_umbral", days: 0 }))).toBe(0);
    expect(valorDiasUmbral(d({ days: null, more_than: 14 }))).toBe(15);
    expect(valorDiasUmbral(d({ state: "sin_dato" }))).toBeNull();
    expect(valorDiasUmbral(undefined)).toBeNull();
  });

  it("llega a la tabla y a la tarjeta del lote", () => {
    const base = {
      water: {
        days_to_threshold: d({
          days: 3,
          text: "Unos 3 días; antes, el domingo 20 se esperan 12 mm",
        }),
      },
    };
    const l = {
      id: "L",
      name: "L",
      crop: null,
      cover: null,
      sites: [],
      water: {
        pct: 63,
        min: 63,
        max: 63,
        n: 1,
        sites_b01: 1,
        calibrated: 1,
        dispersed: false,
        over_cc_sites: 0,
        waterlogged_sites: 0,
        trend: "secando",
        t: null,
        fresh: true,
        p: 0.5,
        p_source: "general",
        threshold: 50,
        ...base.water,
      },
      irrigation: {
        last_irrigation_at: null,
        last_rain_at: null,
        last_at: null,
        last_rain_mm: null,
        mm_7d: 0,
        days: null,
      },
      notebook: {
        withholding: null,
        last_application: null,
        damages: [],
        last_observation: null,
      },
      climate: null,
      network: null,
      layers: {
        avisos: { level: "bien", reason: "Sin avisos" },
        agua: { level: "aviso", reason: "" },
        riego: { level: "neutro", reason: "" },
        cultivo: { level: "sin_dato", reason: "" },
        cuaderno: { level: "neutro", reason: "" },
      },
      attention: 2,
    } as EstadoLote;
    const [f] = filasTabla([l]);
    expect(f.diasUmbral).toBe(3);
    expect(f.textoUmbral).toContain("12 mm");
    expect(textoDiasTarjeta(l)).toBe(
      "Umbral: unos 3 días; antes, el domingo 20 se esperan 12 mm",
    );
    const sinBloque3 = {
      ...l,
      water: { ...l.water, days_to_threshold: undefined },
    };
    expect(filasTabla([sinBloque3])[0].diasUmbral).toBeNull();
    expect(textoDiasTarjeta(sinBloque3)).toBeNull();
  });
});

describe("antes de aplicar el bloque 3", () => {
  it("reconoce que la base no tiene la función, y no lo confunde con otro error", () => {
    expect(
      faltaEnLaBase({
        code: "PGRST202",
        message:
          "Could not find the function public.establishment_forecast(p_establishment_id) in the schema cache",
      }),
    ).toBe(true);
    expect(faltaEnLaBase({ code: "42501", message: "permission denied" })).toBe(
      false,
    );
    expect(faltaEnLaBase(null)).toBe(false);
  });
});

describe("ajustes del pronóstico", () => {
  it("nombre corto del día, para que la fila entre en una línea", () => {
    expect(diaCorto("Hoy")).toBe("Hoy");
    expect(diaCorto("Mañana")).toBe("Mañana");
    expect(diaCorto("Domingo 20")).toBe("Dom 20");
    expect(diaCorto("Miércoles 23")).toBe("Mié 23");
  });

  it("estaciones: todas las del campo, o la única de la versión anterior", () => {
    const p = pronostico();
    expect(estaciones(p).map((m) => m.site_id)).toEqual(["s"]);
    const otra = {
      site_id: "s2",
      site_name: "Clima Pecan",
      plot_name: "Pecan",
      hours: [{ t: "2026-12-18T12:00:00Z", temp: 33, rh: 30 }],
    };
    const dos = pronostico({ measured_sites: [p.measured!, otra] });
    expect(estaciones(dos).map((m) => m.site_id)).toEqual(["s", "s2"]);
    expect(nombreEstacion(otra)).toBe("Clima Pecan (lote Pecan)");
    expect(serieGrafico(dos, otra).medida).toEqual([33, null]);
  });
});

describe("aviso de pulverización", () => {
  it("dice completo lo que la base manda abreviado, sin cambiar el nivel", () => {
    expect(avisoPulverizar({ level: "aviso", text: "Sin ventanas buenas en 48 h", detail: "Sobre todo por viento fuerte" })).toEqual({
      level: "aviso",
      text: "Sin horas adecuadas en las próximas 48 h",
      detail: "Motivo principal: viento fuerte",
    });
  });
  it("lo demás queda como vino", () => {
    const bien = { level: "bien" as const, text: "Mejor momento: hoy de 16 a 19 h", detail: "Delta T de 2 a 8 °C, viento de 3 a 15 km/h, sin lluvia" };
    expect(avisoPulverizar(bien)).toEqual(bien);
    expect(avisoPulverizar({ level: "sin_dato", text: "Sin dato" }).text).toBe("Sin dato");
  });
});

describe("avisos según la época (D-174)", () => {
  const helada = {
    level: "bien" as const,
    text: "Sin riesgo de helada esta semana",
  };
  it("arriba aplicar y los que llaman; abajo los tranquilos", () => {
    const p = pronostico({
      alerts: {
        helada,
        temperatura: {
          kind: "calor",
          level: "aviso",
          text: "Lunes a las 15 h: puede pasar los 38 °C",
        },
        aplicar: { level: "bien", text: "Mejor momento: hoy de 16 a 19 h" },
        lluvia: {
          level: "neutro",
          text: "Solo lluvias débiles, de menos de 2 mm por día",
        },
      },
    });
    const r = repartirAvisos(p);
    expect(r.arriba.map((a) => a.texto)).toEqual(["Calor extremo", "Pulverización"]);
    expect(r.abajo.map((a) => a.aviso.text)).toEqual([
      "Solo lluvias débiles, de menos de 2 mm por día",
    ]);
  });

  it("en verano sin riesgo, la temperatura baja a la línea chica", () => {
    const p = pronostico({
      alerts: {
        helada,
        temperatura: {
          kind: "normal",
          level: "bien",
          text: "Sin helada ni calor extremo esta semana",
        },
        aplicar: { level: "neutro", text: "Sin ventana en 48 h" },
        lluvia: { level: "info", text: "Mañana: 3 mm (80 %)" },
      },
    });
    const r = repartirAvisos(p);
    expect(r.arriba.map((a) => a.clave)).toEqual(["aplicar", "lluvia"]);
    expect(r.abajo.map((a) => a.texto)).toEqual(["Temperatura"]);
  });

  it("con la base anterior, el de helada hace de aviso de temperatura", () => {
    const p = pronostico({
      alerts: {
        helada,
        aplicar: { level: "bien", text: "x" },
        lluvia: { level: "neutro", text: "y" },
      },
    });
    const r = repartirAvisos(p);
    expect(r.abajo[0]).toMatchObject({ texto: "Helada", aviso: helada });
  });
});

describe("umbrales del gráfico", () => {
  it("en verano no dibuja las líneas de helada", () => {
    expect(umbralesVisibles([0, 2, 35], [22, 30, 37, 38])).toEqual([35]);
  });
  it("en invierno, de 0 y 2 °C queda la de helada", () => {
    expect(umbralesVisibles([0, 2, 35], [1, 4, 12])).toEqual([0]);
  });
  it("sin datos, ninguno", () => {
    expect(umbralesVisibles([0, 35], [null, null])).toEqual([]);
  });
});

describe("días en una línea", () => {
  it("de la frase queda solo lo que el ícono y los grados no dicen", () => {
    expect(extrasDia({ text: "Caluroso y parcialmente nublado" })).toEqual([]);
    expect(
      extrasDia({ text: "Fresco y con lluvia, ventoso, riesgo de helada" }),
    ).toEqual(["Ventoso", "Riesgo de helada"]);
  });
});
