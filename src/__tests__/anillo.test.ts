import { describe, expect, it } from "vitest";

import { GRUPOS_CULTIVO } from "@/componentes/IconoCultivo";
import { aclarar, armarAnillo, contraste, elegirCultivo, lugarRotulo, textoParte, tintaSobre, trazoSector } from "@/datos/anillo";
import { hexTono } from "@/tema/tono";

const c = (crop_group: string | null, crop_name: string | null, area_ha: number | null, plots = 1) => ({ crop_group, crop_name, area_ha, plots });

describe("anillo de cultivos", () => {
  const eea = armarAnillo([
    c("Olivo", "Olivo", 10, 11),
    c(null, null, 6, 19),
    c("Otros", "Otro", 1, 5),
    c("Frutos secos", "Almendro", 1, 2),
    c("Frutos secos", "Pecán", 2, 2),
  ]);

  it("agrupa y ordena por superficie, con Otros y Sin cultivo al final", () => {
    expect(eea.total).toBe(20);
    expect(eea.grupos.map((g) => g.nombre)).toEqual(["Olivo", "Frutos secos", "Otros", "Sin cultivo"]);
    expect(eea.grupos[1]).toMatchObject({ plots: 4, area_ha: 3, parte: 0.15, entero: false });
    expect(eea.grupos[1].cultivos.map((x) => x.nombre)).toEqual(["Pecán", "Almendro"]);
  });

  it("un grupo que es un solo cultivo con su nombre va entero", () => {
    expect(eea.grupos.map((g) => g.entero)).toEqual([true, false, true, true]);
    expect(armarAnillo([c("Cítricos", "Naranjo", 1)]).grupos[0].entero).toBe(false);
  });

  it("los sectores cierran la vuelta sin huecos", () => {
    let antes = 0;
    for (const x of eea.grupos.flatMap((g) => g.cultivos)) {
      expect(x.desde).toBeCloseTo(antes, 9);
      antes = x.hasta;
    }
    expect(antes).toBeCloseTo(2 * Math.PI, 9);
    expect(eea.grupos[1].desde).toBeCloseTo(Math.PI, 9);
    expect(eea.grupos[1].hasta).toBe(eea.grupos[1].cultivos[1].hasta);
  });

  it("un cultivo fuera de la lista va en Otros; sin superficie no rompe", () => {
    expect(armarAnillo([c(null, "Quinoa", 1), c("Otros", "Otro", 1)]).grupos).toHaveLength(1);
    const nada = armarAnillo([c("Olivo", "Olivo", null)]);
    expect(nada.total).toBe(0);
    expect(nada.grupos[0]).toMatchObject({ parte: 0, plots: 1 });
    expect(armarAnillo([]).grupos).toEqual([]);
  });

  it("elige los lotes de un grupo, de un cultivo o sin cultivo", () => {
    const l = (id: string, crop_group: string | null, crop_name: string | null) => ({ id, crop_group, crop_name });
    const lotes = [l("a", "Frutos secos", "Pecán"), l("b", "Frutos secos", "Nogal"), l("c", "Olivo", "Olivo"), l("d", null, null), l("e", null, "Quinoa"), l("f", "Otros", "Otro")];
    const ids = (clave: string) => [...(elegirCultivo(clave, lotes, null)?.lotes ?? [])].join("");
    expect([ids("Frutos secos"), ids("Frutos secos|Pecán"), ids("Olivo"), ids("Sin cultivo"), ids("Otros"), ids("Otros|Quinoa")]).toEqual(["ab", "a", "c", "d", "ef", "e"]);
    expect(elegirCultivo("Frutos secos|Pecán", lotes, "2025/26")).toMatchObject({ nombre: "Pecán", campana: "2025/26" });
    expect(elegirCultivo("Vid", lotes, null)).toBeNull();
  });

  it("porcentajes", () => {
    expect([textoParte(0.5), textoParte(0.006), textoParte(0), textoParte(1)]).toEqual(["50 %", "< 1 %", "0 %", "100 %"]);
  });

  it("dibuja una vuelta entera en dos mitades y sin números rotos", () => {
    expect(trazoSector(60, 150, 0, 2 * Math.PI).match(/A/g)).toHaveLength(4);
    expect(trazoSector(60, 150, 0, Math.PI / 2)).toBe("M0 -150A150 150 0 0 1 150 0L60 0A60 60 0 0 0 0 -60Z");
    expect(trazoSector(60, 150, 0, 4)).toContain(" 0 1 1 ");
  });

  it("el rótulo va derecho, a lo largo del radio o no va", () => {
    expect(lugarRotulo(66, 152, 0, Math.PI, 30, 11)?.giro).toBe(0);
    const derecha = lugarRotulo(98, 152, 1.4, 1.6, 46, 11)!;
    expect(Math.abs(derecha.giro)).toBeLessThan(10);
    // Abajo a la izquierda: gira para que no quede cabeza abajo.
    const abajo = lugarRotulo(98, 152, 3.6, 3.8, 46, 11)!;
    expect(Math.abs(((abajo.giro + 180) % 360) - 180)).toBeLessThanOrEqual(90);
    expect(lugarRotulo(98, 152, 1, 1.03, 46, 11)).toBeNull();
    expect(lugarRotulo(98, 152, 1.4, 1.6, 80, 11)).toBeNull();
  });

  it("los rótulos se leen sobre el color de cualquier grupo y sus tonos", () => {
    for (const oscuro of [false, true])
      for (const { color } of Object.values(GRUPOS_CULTIVO))
        for (const t of oscuro ? [0, 0.6, 0.72, 0.84] : [0, 0.5, 0.64, 0.82]) {
          const f = aclarar(hexTono(color, oscuro), t, hexTono("#ffffff", oscuro));
          expect(contraste(f, tintaSobre(f))).toBeGreaterThanOrEqual(4.5);
        }
  });

  it("aclara hacia el blanco", () => {
    expect([aclarar("#000000", 0.5), aclarar("#4d7c0f", 0), aclarar("#4d7c0f", 1)]).toEqual(["#808080", "#4d7c0f", "#ffffff"]);
  });
});
