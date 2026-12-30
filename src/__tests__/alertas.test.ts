import { describe, expect, it } from "vitest";

import {
  csvRegistro,
  fechaCorta,
  reglaDesdePlantilla,
  reglasDelCampo,
  textoCondicion,
  textoEvento,
  textoPrueba,
  type Evento,
  type Plantilla,
  type Regla,
} from "@/datos/alertas";

const helada: Plantilla = {
  code: "helada",
  name: "Helada",
  variable: "air_temp",
  severity: "grave",
  condition: { op: "<=", value: 0, duration_min: 0, hysteresis: 1 },
  help: "",
};
const agua: Plantilla = {
  code: "agua_baja",
  name: "Agua útil baja",
  variable: "agua_util",
  severity: "aviso",
  condition: { op: "<", value: null, duration_min: 0, hysteresis: 5 },
  help: "",
};
const sinDatos: Plantilla = {
  code: "sin_datos",
  name: "Sin datos",
  variable: "sin_datos",
  severity: "info",
  condition: { hours: 6 },
  help: "",
};

describe("texto de la condición", () => {
  it("umbral, duración, umbral del lote y sin datos", () => {
    expect(textoCondicion("air_temp", { op: "<=", value: -1.5 })).toBe(
      "≤ -1,5 °C",
    );
    expect(
      textoCondicion("air_temp", { op: ">=", value: 35, duration_min: 120 }),
    ).toBe("≥ 35 °C durante 2 h");
    expect(
      textoCondicion("air_temp", { op: ">=", value: 35, duration_min: 30 }),
    ).toBe("≥ 35 °C durante 30 min");
    expect(textoCondicion("agua_util", { op: "<", value: null })).toBe(
      "bajo el umbral del lote",
    );
    expect(textoCondicion("sin_datos", { hours: 6 })).toBe("6 h sin datos");
  });
});

describe("prueba hacia atrás", () => {
  it("cuenta y fechas", () => {
    const disparos = ["2026-12-02T06:40:00Z", "2026-12-05T07:00:00Z"].map(
      (t) => ({ site_name: "S", t, value: -1 }),
    );
    expect(
      textoPrueba({ disponible: true, dias: 30, cantidad: 2, disparos }),
    ).toBe("En los últimos 30 días habría avisado 2 veces: 2/12, 5/12.");
    expect(
      textoPrueba({
        disponible: true,
        dias: 30,
        cantidad: 1,
        disparos: disparos.slice(0, 1),
      }),
    ).toBe("En los últimos 30 días habría avisado 1 vez: 2/12.");
    expect(
      textoPrueba({ disponible: true, dias: 30, cantidad: 0, disparos: [] }),
    ).toBe("En los últimos 30 días no habría avisado.");
    expect(textoPrueba({ disponible: false, motivo: "Sin historia" })).toBe(
      "Sin historia",
    );
  });
  it("con muchos avisos corta y pone puntos suspensivos", () => {
    const disparos = Array.from({ length: 8 }, (_, i) => ({
      site_name: "S",
      t: `2026-12-${String(i + 10)}T12:00:00Z`,
      value: 0,
    }));
    expect(
      textoPrueba({ disponible: true, dias: 30, cantidad: 8, disparos }),
    ).toMatch(/: 10\/12, 11\/12, 12\/12, 13\/12, 14\/12, 15\/12….$/);
  });
});

describe("regla desde la plantilla", () => {
  it("helada para un sitio, con el número elegido", () => {
    const r = reglaDesdePlantilla(
      helada,
      { scope: "sitio", id: "s1", nombre: "Clima Pecan" },
      1,
      0,
    );
    expect(r).toMatchObject({
      name: "Helada · Clima Pecan",
      scope: "sitio",
      site_id: "s1",
      plot_id: null,
      establishment_id: null,
      variable: "air_temp",
      severity: "grave",
      condition: { op: "<=", value: 1, duration_min: 0, hysteresis: 1 },
    });
  });
  it("agua útil vacía queda con el umbral del lote (null)", () => {
    expect(
      reglaDesdePlantilla(agua, { scope: "lote", id: "l1", nombre: "P1" }, null)
        .condition.value,
    ).toBeNull();
  });
  it("sin datos guarda horas", () => {
    expect(
      reglaDesdePlantilla(
        sinDatos,
        { scope: "campo", id: "c1", nombre: "EEA" },
        12,
      ).condition,
    ).toEqual({ hours: 12 });
  });
});

describe("reglas del campo", () => {
  const base = {
    template: null,
    name: "x",
    variable: "air_temp",
    condition: {},
    severity: "aviso",
    min_gap_min: 120,
    active: true,
    paused_reason: null,
    created_at: "",
  } as const;
  const reglas: Regla[] = [
    {
      ...base,
      id: "1",
      scope: "campo",
      establishment_id: "c1",
      plot_id: null,
      site_id: null,
    },
    {
      ...base,
      id: "2",
      scope: "lote",
      establishment_id: null,
      plot_id: "l1",
      site_id: null,
    },
    {
      ...base,
      id: "3",
      scope: "sitio",
      establishment_id: null,
      plot_id: null,
      site_id: "s9",
    },
    {
      ...base,
      id: "4",
      scope: "sitio",
      establishment_id: null,
      plot_id: null,
      site_id: "s1",
    },
  ];
  it("las del campo, sus lotes y sus sitios", () => {
    expect(
      reglasDelCampo(reglas, {
        id: "c1",
        plots: [{ id: "l1" }],
        sites: [{ id: "s1" }],
      }).map((r) => r.id),
    ).toEqual(["1", "2", "4"]);
  });
});

describe("registro en CSV", () => {
  it("cabecera, comillas y nombre del sitio", () => {
    const e: Evento = {
      id: "e",
      rule_id: "r",
      site_id: "s1",
      establishment_id: null,
      kind: "atrasado",
      severity: "grave",
      variable: "air_temp",
      started_at: "2026-12-02T06:40:00Z",
      until_at: null,
      value: -0.5,
      extreme: -1.5,
      title: "Helada · Pecan",
      body: 'Habría avisado, "tarde"',
      notified_at: null,
      push_status: null,
      seen_at: null,
      created_at: "2026-12-03T10:00:00Z",
    };
    const lineas = csvRegistro([e], { s1: "Clima Pecan" })
      .replace("﻿", "")
      .trim()
      .split("\r\n");
    expect(lineas[0]).toBe(
      "fecha_arg,fecha_utc,alerta,que_paso,variable,valor,extremo,sitio,gravedad,texto,notificacion",
    );
    expect(lineas[1]).toBe(
      '2026-12-02 03:40:00,2026-12-02T06:40:00Z,Helada · Pecan,No avisó: dato atrasado,Temperatura del aire,-0.5,-1.5,Clima Pecan,grave,"Habría avisado, ""tarde""",',
    );
  });
});

describe("texto y fecha del evento", () => {
  const created_at = "2026-12-29T15:50:00Z";
  const otroDia = Date.parse("2026-12-30T12:00:00Z");
  it("el mismo día queda como lo escribió la base", () => {
    const body = "Clima Pecan: temperatura del aire 39,0 °C hoy a las 12:47.";
    expect(textoEvento({ body, created_at }, Date.parse("2026-12-30T02:59:00Z"))).toBe(body);
  });
  it("otro día, hoy y mañana pasan a la fecha", () => {
    expect(textoEvento({ body: "Clima Pecan: 39,0 °C hoy a las 12:47.", created_at }, otroDia)).toBe(
      "Clima Pecan: 39,0 °C el 29/12 a las 12:47.",
    );
    expect(textoEvento({ body: "Pecan: sin datos desde hoy a las 9:05.", created_at }, otroDia)).toBe(
      "Pecan: sin datos desde el 29/12 a las 9:05.",
    );
    expect(textoEvento({ body: "Mínima de 1 °C mañana a las 5:00", created_at }, otroDia)).toBe(
      "Mínima de 1 °C el 30/12 a las 5:00",
    );
    const lunes = "Pecan: sin datos desde el lunes 28 a las 9:05.";
    expect(textoEvento({ body: lunes, created_at }, otroDia)).toBe(lunes);
  });
  it("fecha corta en hora de Argentina", () => {
    expect(fechaCorta("2026-12-29T15:47:11+00:00")).toBe("29/12 12:47");
  });
});
