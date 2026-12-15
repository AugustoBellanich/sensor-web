// Umbrales del clima bajo cubierta (D-150, D-153): valores de bibliografía que el laboratorio ajusta
// con los datos propios. Solo admin y staff los cambian (la base lo vuelve a controlar); cada cambio
// queda en la auditoría y se aplica al recalcular, sin tocar lecturas.
import { Save } from "lucide-react";
import { useCallback, useState } from "react";

import { Aviso, Boton, Campo, Cargando, Tarjeta } from "@/componentes/ui";
import { guardarUmbral, umbralesCubierta, UMBRALES_DEFECTO, type Umbral } from "@/datos/cubierta";
import { leerNumero } from "@/datos/riego";
import { useConsulta } from "@/datos/useConsulta";

const fecha = (t: string) => t.slice(0, 10).split("-").reverse().join("/");

export function AdminUmbrales() {
  const c = useConsulta(useCallback(() => umbralesCubierta(), []));
  return (
    <div className="mt-4 flex max-w-[820px] flex-col gap-4">
      <p className="text-[13px] text-texto-2">
        Con estos valores la ficha de un sitio bajo cubierta cuenta las horas de humedad alta, temperatura alta y DPV
        fuera de rango. Son de bibliografía; ajustalos cuando haya datos propios. Cambiarlos recalcula todo el
        historial al mostrarlo; las lecturas no cambian.
      </p>
      <Aviso mensaje={c.error} />
      {c.cargando && !c.datos ? <Cargando /> : null}
      {c.datos?.umbrales.map((u) => <FilaUmbral key={`${u.key}-${u.updated_at}`} u={u} alGuardar={c.actualizar} />)}
    </div>
  );
}

function FilaUmbral({ u, alGuardar }: { u: Umbral; alGuardar: () => void }) {
  const [valor, setValor] = useState(String(u.value).replace(".", ","));
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const n = leerNumero(valor);
  const cambiado = n != null && n !== Number(u.value);

  async function guardar() {
    if (n == null) return setError("Escribí un número.");
    setError(null);
    setGuardando(true);
    const r = await guardarUmbral(u.key, n);
    setGuardando(false);
    if (r.ok) alGuardar();
    else setError(r.mensaje);
  }

  return (
    <Tarjeta titulo={u.description}>
      <div className="flex flex-wrap items-end gap-3">
        <Campo
          etiqueta={`Valor (${u.unit})`}
          inputMode="decimal"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          className="w-[180px]"
        />
        <Boton icono={Save} cargando={guardando} disabled={!cambiado} onClick={() => void guardar()}>
          Guardar
        </Boton>
      </div>
      <p className="mt-2 text-xs text-texto-3">
        Por defecto: {String(UMBRALES_DEFECTO[u.key]).replace(".", ",")} {u.unit}
      </p>
      {u.source ? <p className="text-xs text-texto-3">Fuente del valor por defecto: {u.source}</p> : null}
      <p className="text-xs text-texto-3">
        {u.updated_by ? `Último cambio: ${fecha(u.updated_at)}` : "Sin cambios desde el valor por defecto."}
      </p>
      {error ? (
        <div className="mt-2">
          <Aviso mensaje={error} />
        </div>
      ) : null}
    </Tarjeta>
  );
}
