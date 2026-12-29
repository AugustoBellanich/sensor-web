// Listas largas plegadas (D-193): a la vista, un resumen o las primeras filas; el resto, con un botón que dice
// cuántas son. Un solo nivel: nada plegable adentro de algo plegado (criterio 16 de docs/estilo.md).
import { ChevronDown, ChevronUp } from "lucide-react";
import { Children, useState, type PropsWithChildren } from "react";

export function BotonVer({ abierto, alCambiar, texto }: { abierto: boolean; alCambiar: (v: boolean) => void; /** "Ver las 15 lluvias" */ texto: string }) {
  const Icono = abierto ? ChevronUp : ChevronDown;
  return (
    <button
      type="button"
      aria-expanded={abierto}
      onClick={() => alCambiar(!abierto)}
      className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-acento-oscuro hover:underline"
    >
      {abierto ? "Ver menos" : texto}
      <Icono size={14} aria-hidden />
    </button>
  );
}

/** Las primeras filas y el botón para ver todas. Con una sola fila de más, se muestra entera. */
export function ListaCorta({ visibles, texto, children }: PropsWithChildren<{ visibles: number; texto: string }>) {
  const [abierto, setAbierto] = useState(false);
  const filas = Children.toArray(children);
  const larga = filas.length > visibles + 1;
  return (
    <>
      {larga && !abierto ? filas.slice(0, visibles) : filas}
      {larga ? <BotonVer abierto={abierto} alCambiar={setAbierto} texto={texto} /> : null}
    </>
  );
}
