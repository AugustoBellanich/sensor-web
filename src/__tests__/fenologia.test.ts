import { describe, expect, it } from "vitest";

import type { EstadoFenologico } from "@/datos/estadoCampo";
import { avisoInicio, errorEstado, estadosDelGrupo, nombreEstado, ultimoEstado } from "@/datos/fenologia";

const e = (group_name: string, code: string, sort: number): EstadoFenologico => ({ group_name, code, label: code, bbch: null, sort });
const LISTA = [e("Olivo", "envero", 2), e("Olivo", "floracion", 1), e("General", "maduracion", 1)];

describe("estado fenológico en la ficha del cultivo", () => {
  it("la lista es la del grupo, en orden; sin una propia, la general", () => {
    expect(estadosDelGrupo(LISTA, "Olivo").map((x) => x.code)).toEqual(["floracion", "envero"]);
    expect(estadosDelGrupo(LISTA, "Extensivos").map((x) => x.code)).toEqual(["maduracion"]);
    expect(estadosDelGrupo(LISTA, null).map((x) => x.code)).toEqual(["maduracion"]);
  });

  it("el último anotado, sin anulados, sin otros eventos y sin los de un cultivo anterior", () => {
    const x = (occurred_on: string, codigo: string | null, extra = {}) => ({
      kind: "observacion" as const, occurred_on, created_at: `${occurred_on}T10:00:00Z`, voided_at: null, data: (codigo ? { phenology_code: codigo } : { pest: "pulgón" }) as Record<string, string>, ...extra,
    });
    const eventos = [x("2026-10-05", "floracion"), x("2026-11-02", "cuaje"), x("2026-12-01", "envero", { voided_at: "2026-12-02" }), x("2026-12-10", null)];
    expect(ultimoEstado(eventos, "2022-01-01")).toEqual({ codigo: "cuaje", texto: null, fecha: "2026-11-02" });
    expect(ultimoEstado(eventos, "2022-01-01", "2026-10-31")?.codigo).toBe("floracion");
    expect(ultimoEstado(eventos, "2026-11-20")).toBeNull();
    // El mismo día vale el cargado después.
    expect(ultimoEstado([x("2026-11-02", "b", { created_at: "2026-11-02T12:00:00Z" }), x("2026-11-02", "a")], null)?.codigo).toBe("b");
  });

  it("lo escrito a mano en el cuaderno también vale, con su fecha", () => {
    const u = ultimoEstado([{ kind: "observacion", occurred_on: "2026-11-02", created_at: "2026-11-02T10:00:00Z", voided_at: null, data: { phenology: "50 % de flores" } }], null)!;
    expect(u).toEqual({ codigo: null, texto: "50 % de flores", fecha: "2026-11-02" });
    expect(nombreEstado(u, LISTA)).toBe("50 % de flores");
    expect(nombreEstado({ codigo: "envero", texto: null, fecha: "" }, [{ ...LISTA[0]!, label: "Envero" }])).toBe("Envero");
    expect(nombreEstado({ codigo: "inicio_floracion", texto: null, fecha: "" }, LISTA)).toBe("Inicio floracion");
  });

  it("la fecha tiene que caer dentro del cultivo", () => {
    expect(errorEstado("2026-12-20", "2026-12-01", null, "2026-12-30")).toBeNull();
    expect(errorEstado("", "2026-12-01", null, "2026-12-30")).toMatch(/qué día/);
    expect(errorEstado("2026-12-31", "2026-12-01", null, "2026-12-30")).toMatch(/futura/);
    expect(errorEstado("2026-11-30", "2026-12-01", null, "2026-12-30")).toMatch(/01\/12\/2026/);
    expect(errorEstado("2026-12-20", "2026-12-01", "2026-12-10", "2026-12-30")).toMatch(/fin del cultivo/);
  });

  it("avisa si el inicio parece el día de carga", () => {
    expect(avisoInicio(true, 2018, "2026-12-21")).toMatch(/2018/);
    expect(avisoInicio(true, 2022, "2022-08-01")).toBeNull();
    expect(avisoInicio(false, 2018, "2026-12-21")).toBeNull();
    expect(avisoInicio(true, null, "2026-12-21")).toBeNull();
  });
});
