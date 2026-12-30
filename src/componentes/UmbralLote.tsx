// Umbral de agua útil del lote (D-165, 4): sale del p de FAO-56 del cultivo; quien edita el lote puede
// poner uno propio. Umbral = (1 − p) × 100 % de agua útil. Es orientativo: el perfil medido no es toda la
// zona de raíces.
import { useState } from "react";

import { ConAyuda } from "@/componentes/Ayuda";
import { Boton, FilaDato } from "@/componentes/ui";
import { cambiarUmbralLote, type EstadoLote } from "@/datos/estadoCampo";
import { useAccion } from "@/datos/useAccion";

const AYUDA_UMBRAL =
  "Agua útil por debajo de la cual el cultivo empieza a sufrir estrés: (1 − p) × 100 %, con p de FAO-56 para el cultivo. Es orientativo: el perfil medido no es toda la zona de raíces.";

const ORIGEN = { lote: "propio del lote", cultivo: "de FAO-56 para el cultivo", general: "general, sin dato del cultivo" } as const;

export function UmbralLote({ lote, estado, puedeEditar, alCambiar }: { lote: string; estado: EstadoLote; puedeEditar: boolean; alCambiar: () => void }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const accion = useAccion();
  const w = estado.water;

  const guardar = async (p: number | null) => {
    setError(null);
    const r = await accion.ejecutar("Guardando…", () => cambiarUmbralLote(lote, p));
    if (!r) return;
    if (r.error) return setError(r.error);
    setEditando(false);
    alCambiar();
  };

  const leido = () => {
    const umbral = Number(valor.replace(",", "."));
    if (!Number.isFinite(umbral) || umbral < 10 || umbral > 90) return setError("Escribí un umbral entre 10 y 90 %.");
    void guardar(Math.round((1 - umbral / 100) * 100) / 100);
  };

  return (
    <FilaDato etiqueta={<ConAyuda que="umbral" texto={AYUDA_UMBRAL}>Umbral de agua útil</ConAyuda>}>
      {editando ? (
        <span className="flex flex-wrap items-center gap-2">
          <input
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            aria-label="Umbral de agua útil en %"
            className="h-8 w-16 rounded-lg border border-linea px-2 text-right text-[13px]"
          />
          <span className="text-[13px]">%</span>
          <Boton cargando={accion.ocupado} onClick={leido}>Guardar</Boton>
          {w.p_source === "lote" ? (
            <Boton variante="secundario" onClick={() => void guardar(null)}>Usar el del cultivo</Boton>
          ) : null}
          <Boton variante="secundario" onClick={() => setEditando(false)}>Cancelar</Boton>
          {error ? <span className="w-full text-xs text-(--t-b91c1c)">{error}</span> : null}
        </span>
      ) : (
        <span className="flex flex-wrap items-center gap-2">
          <span>
            {w.threshold} % <span className="text-texto-3">({ORIGEN[w.p_source]}, p {String(w.p).replace(".", ",")})</span>
          </span>
          {puedeEditar ? (
            <button
              type="button"
              onClick={() => {
                setValor(String(w.threshold));
                setEditando(true);
              }}
              className="text-[13px] font-medium text-acento-oscuro hover:underline"
            >
              Cambiar
            </button>
          ) : null}
        </span>
      )}
    </FilaDato>
  );
}
