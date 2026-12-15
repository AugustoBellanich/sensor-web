// La forma que se está dibujando: por esquinas o como círculo (D-152). Igual en app y web (D-83).
// `puntos` es siempre el polígono que se guarda. Un círculo ya guardado se abre como círculo.
import { useMemo, useState } from "react";

import { aDibujo, CIRCULO_VACIO, circuloDe, puntosDeCirculo, type DibujoCirculo } from "./circulo";
import type { Punto } from "./geo";

export type Modo = "esquinas" | "circulo";
export const MODOS = [
  { valor: "esquinas", texto: "Esquinas" },
  { valor: "circulo", texto: "Círculo" },
] as const;

type Estado = { modo: Modo; esquinas: Punto[]; circulo: DibujoCirculo };

function abrir(puntos: Punto[]): Estado {
  const c = circuloDe(puntos);
  return { modo: c ? "circulo" : "esquinas", esquinas: puntos, circulo: c ? aDibujo(c) : CIRCULO_VACIO };
}

export function useForma(inicial: () => Punto[] = () => []) {
  const [e, setE] = useState<Estado>(() => abrir(inicial()));
  const puntos = useMemo(() => (e.modo === "circulo" ? puntosDeCirculo(e.circulo) : e.esquinas), [e]);
  return {
    modo: e.modo,
    puntos,
    circulo: e.circulo,
    setCirculo: (circulo: DibujoCirculo) => setE((x) => ({ ...x, circulo })),
    setEsquinas: (f: Punto[] | ((p: Punto[]) => Punto[])) =>
      setE((x) => ({ ...x, modo: "esquinas", esquinas: typeof f === "function" ? f(x.esquinas) : f })),
    /** Un archivo o el borde de otro lote: si es un círculo, queda como círculo. */
    cargar: (p: Punto[]) => setE(abrir(p)),
    /** Vacía lo dibujado sin cambiar de modo. */
    vaciar: () => setE((x) => ({ modo: x.modo, esquinas: [], circulo: CIRCULO_VACIO })),
    /** De círculo a esquinas pasa el borde dibujado; al revés, lo toma si tiene forma de círculo. */
    setModo: (modo: Modo) =>
      setE((x) => {
        if (modo === x.modo) return x;
        if (modo === "esquinas") {
          const borde = puntosDeCirculo(x.circulo);
          return { ...x, modo, esquinas: borde.length ? borde : x.esquinas };
        }
        const c = circuloDe(x.esquinas);
        return { ...x, modo, circulo: c ? aDibujo(c) : CIRCULO_VACIO };
      }),
  };
}

export type Forma = ReturnType<typeof useForma>;
