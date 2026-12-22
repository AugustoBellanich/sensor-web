import { describe, expect, it } from "vitest";

import { alternar, favoritosPrimero, leerFavoritos } from "../datos/favoritos";

describe("favoritos", () => {
  const campos = ["grave", "aviso", "a", "b"].map((id) => ({ id }));
  it("van arriba de todos, también de los que tienen avisos, y conservan el orden", () => {
    expect(favoritosPrimero(campos, ["b", "aviso"]).map((c) => c.id)).toEqual(["aviso", "b", "grave", "a"]);
  });
  it("sin favoritos, o con uno que ya no existe, no cambia nada", () => {
    expect(favoritosPrimero(campos, [])).toEqual(campos);
    expect(favoritosPrimero(campos, ["borrado"])).toEqual(campos);
  });
  it("se marca y se desmarca", () => {
    expect(alternar(["a"], "b")).toEqual(["a", "b"]);
    expect(alternar(["a", "b"], "a")).toEqual(["b"]);
  });
  it("lo guardado roto no rompe la pantalla", () => {
    expect(leerFavoritos(null)).toEqual([]);
    expect(leerFavoritos("{")).toEqual([]);
    expect(leerFavoritos('["a",3]')).toEqual(["a"]);
  });
});
