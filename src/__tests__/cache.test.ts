import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  esEscritura,
  generacionCache,
  guardarCache,
  leerCache,
  MAX_EDAD,
  usarCacheDe,
  vaciarCache,
  vigenciaPeriodo,
} from "@/datos/cache";

class Almacen {
  m = new Map<string, string>();
  tope = Infinity;
  get length() {
    return this.m.size;
  }
  key = (i: number) => [...this.m.keys()][i] ?? null;
  getItem = (k: string) => this.m.get(k) ?? null;
  removeItem = (k: string) => void this.m.delete(k);
  setItem = (k: string, v: string) => {
    if (!this.m.has(k) && this.m.size >= this.tope) throw new Error("QuotaExceededError");
    this.m.set(k, v);
  };
}

let a: Almacen;
beforeEach(() => {
  a = new Almacen();
  vi.stubGlobal("localStorage", a);
  usarCacheDe("ana");
});

describe("caché de lecturas", () => {
  it("devuelve lo guardado con su hora, incluidos los Map", () => {
    guardarCache("equipos", { ahora: new Map([["B01", { t: 1 }]]) }, generacionCache(), Date.now() - 1000);
    const g = leerCache<{ ahora: Map<string, { t: number }> }>("equipos")!;
    expect(g.datos.ahora.get("B01")).toEqual({ t: 1 });
    expect(Date.now() - g.cuando).toBeGreaterThanOrEqual(1000);
  });
  it("no muestra lo de más de un día ni lo de una hora futura", () => {
    guardarCache("x", 1, generacionCache(), Date.now() - MAX_EDAD - 1);
    expect(leerCache("x")).toBeNull();
    guardarCache("x", 1, generacionCache(), Date.now() + 60_000);
    expect(leerCache("x")).toBeNull();
  });
  it("cada usuario ve solo lo suyo, y al cambiar o cerrar sesión se borra", () => {
    a.setItem("pref:mapa.dato", "temp_aire");
    guardarCache("x", 1, generacionCache());
    usarCacheDe("beto");
    expect(leerCache("x")).toBeNull();
    usarCacheDe("ana");
    expect(leerCache("x")).toBeNull();
    guardarCache("x", 1, generacionCache());
    usarCacheDe(null);
    expect([...a.m.keys()]).toEqual(["pref:mapa.dato"]); // lo demás del navegador no se toca
  });
  it("recargar la página con el mismo usuario la conserva", () => {
    guardarCache("x", 1, generacionCache());
    usarCacheDe("ana");
    expect(leerCache("x")?.datos).toBe(1);
  });
  it("una escritura la vacía, y lo que se había pedido antes no se guarda después", () => {
    const antes = generacionCache();
    guardarCache("x", 1, antes);
    vaciarCache();
    expect(leerCache("x")).toBeNull();
    guardarCache("x", 1, antes);
    expect(leerCache("x")).toBeNull();
    guardarCache("x", 2, generacionCache());
    expect(leerCache("x")?.datos).toBe(2);
  });
  it("lo pedido por un usuario no queda guardado para otro", () => {
    const deAna = generacionCache();
    usarCacheDe("beto");
    guardarCache("x", "de ana", deAna);
    expect(leerCache("x")).toBeNull();
  });
  it("suelta lo más viejo cuando hay muchas entradas o no hay lugar", () => {
    for (let i = 0; i < 70; i++) guardarCache(`k${i}`, i, generacionCache(), Date.now() - 100_000 + i);
    expect(a.m.size).toBe(60);
    expect(leerCache("k0")).toBeNull();
    expect(leerCache("k69")?.datos).toBe(69);
  });
  it("sin lugar en el navegador, libera la mitad y guarda", () => {
    a.tope = 4;
    for (let i = 0; i < 6; i++) guardarCache(`k${i}`, i, generacionCache(), Date.now() - 1000 + i);
    expect(leerCache("k5")?.datos).toBe(5);
    expect(leerCache("k0")).toBeNull();
  });
  it("sin almacenamiento no falla", () => {
    vi.stubGlobal("localStorage", undefined);
    guardarCache("x", 1, generacionCache());
    vaciarCache();
    expect(leerCache("x")).toBeNull();
  });
});

describe("esEscritura", () => {
  const rpc = (f: string) => esEscritura(`https://b.supabase.co/rest/v1/rpc/${f}`, "POST");
  it("las lecturas no vacían la caché", () => {
    expect(rpc("site_series")).toBe(false);
    expect(rpc("device_overview")).toBe(false);
    expect(esEscritura("https://b.supabase.co/rest/v1/readings_c01?select=*", "GET")).toBe(false);
    expect(esEscritura("https://b.supabase.co/auth/v1/token?grant_type=refresh_token", "POST")).toBe(false);
  });
  it("el estado de los campos, el pronóstico y las plantillas de alertas solo leen (I39)", () => {
    for (const f of ["establishment_status", "my_establishments_status", "establishment_forecast", "plot_phenology_stages", "alert_templates", "alert_backtest"])
      expect(rpc(f), f).toBe(false);
  });
  it("cargar, corregir o borrar sí, y también una función desconocida", () => {
    expect(rpc("add_calibration_point")).toBe(true);
    expect(rpc("void_water_event")).toBe(true);
    expect(rpc("funcion_nueva")).toBe(true);
    expect(esEscritura("https://b.supabase.co/rest/v1/plots?id=eq.1", "PATCH")).toBe(true);
    expect(esEscritura("https://b.supabase.co/functions/v1/borrar-cuenta", "POST")).toBe(true);
  });
});

describe("vigenciaPeriodo", () => {
  it("un rango terminado vale más que uno que llega a hoy", () => {
    const pasado = vigenciaPeriodo("fechas", "2026-12-10", "2026-12-17");
    expect(pasado).toBeGreaterThan(vigenciaPeriodo("fechas", "2026-12-17", "2026-12-17"));
    expect(pasado).toBeGreaterThan(vigenciaPeriodo("90d", null, "2026-12-17"));
    expect(vigenciaPeriodo("24h", null, "2026-12-17")).toBeLessThan(vigenciaPeriodo("30d", null, "2026-12-17"));
  });
});
