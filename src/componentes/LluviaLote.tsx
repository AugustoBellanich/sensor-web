// Poner otro valor de lluvia en un lote para un día, o volver al del campo (D-193). Va debajo de la fila de la
// lluvia, en la ficha del lote.
import { useState } from "react";

import { Boton } from "@/componentes/ui";
import { mm } from "@/datos/campos";
import { ponerLluviaLote, volverAlCampo } from "@/datos/lluvia";
import { leerNumero } from "@/datos/riego";

export function CorregirLluviaLote({
  lote, dia, valor, campo, corregida, alCerrar, alCambiar,
}: {
  lote: string;
  dia: string;
  /** Total del lote ese día, hoy. */
  valor: number | null;
  /** Lo que dice el campo ese día. */
  campo: number | null;
  corregida: boolean;
  alCerrar: () => void;
  alCambiar: () => void;
}) {
  const [cantidad, setCantidad] = useState(valor != null ? String(valor).replace(".", ",") : "");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState<"guardar" | "volver" | null>(null);

  async function hacer(que: "guardar" | "volver") {
    setError(null);
    const v = leerNumero(cantidad);
    if (que === "guardar" && (v == null || v < 0 || v > 1000)) return setError("Poné los milímetros (0 si en el lote no llovió).");
    setTrabajando(que);
    const r = que === "guardar" ? await ponerLluviaLote(lote, dia, v!, motivo) : await volverAlCampo(lote, dia);
    setTrabajando(null);
    if (!r.ok) return setError(r.mensaje);
    alCerrar();
    alCambiar();
  }

  return (
    <form
      className="col-span-full flex flex-wrap items-center gap-2 pb-1"
      onSubmit={(e) => {
        e.preventDefault();
        void hacer("guardar");
      }}
    >
      <label className="flex items-center gap-1.5 text-texto-2">
        En este lote, el {dia.split("-").reverse().join("/")}:
        <input
          autoFocus
          inputMode="decimal"
          aria-label="Milímetros en este lote"
          value={cantidad}
          onChange={(e) => setCantidad(e.target.value)}
          className="h-[32px] w-[76px] rounded-lg border border-linea px-2.5 text-[13px] text-tinta outline-none focus:ring-2 focus:ring-acento-oscuro"
        />
        mm
      </label>
      <input
        aria-label="Motivo"
        placeholder="Motivo (opcional)"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        className="h-[32px] min-w-[150px] flex-1 rounded-lg border border-linea px-2.5 text-[13px] outline-none focus:ring-2 focus:ring-acento-oscuro"
      />
      <Boton type="submit" variante="secundario" cargando={trabajando === "guardar"} disabled={!!trabajando}>
        Guardar
      </Boton>
      {corregida ? (
        <Boton type="button" variante="texto" cargando={trabajando === "volver"} disabled={!!trabajando} onClick={() => void hacer("volver")}>
          Volver al valor del campo{campo != null ? ` (${mm(campo, 2)})` : ""}
        </Boton>
      ) : null}
      <Boton type="button" variante="texto" onClick={alCerrar}>
        Cancelar
      </Boton>
      <span className="w-full text-xs text-texto-3">Reemplaza toda la lluvia de ese día en este lote. En los demás no cambia.</span>
      {error ? <span className="w-full text-xs text-error">{error}</span> : null}
    </form>
  );
}
