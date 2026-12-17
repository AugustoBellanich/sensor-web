// Estado de una lectura de la base (useConsulta): aviso con "Reintentar" cuando falla y, sobre los
// datos, de qué hora son con el botón para volver a pedirlos.
import { RefreshCw } from "lucide-react";

import { Aviso } from "@/componentes/ui";
import { horaDe } from "@/datos/grafico";

type Consulta = {
  error: string | null;
  fallo: boolean;
  cargando: boolean;
  actualizando: boolean;
  cuando: number;
  actualizar: () => Promise<void>;
};

const boton =
  "inline-flex shrink-0 items-center gap-1.5 rounded-md font-medium text-acento-oscuro hover:underline disabled:cursor-default disabled:text-texto-3 disabled:no-underline";

/** Aviso de una o más lecturas de la pantalla: qué falló, si lo que se ve es de antes, y Reintentar. */
export function AvisoLectura({ consultas }: { consultas: Consulta[] }) {
  const fallidas = consultas.filter((c) => c.error);
  if (!fallidas.length) return null;
  // Manda la que no tiene nada para mostrar: no se puede decir que "se ven los datos de las…".
  const c = fallidas.find((x) => x.fallo) ?? fallidas[0];
  const pidiendo = fallidas.some((x) => x.actualizando);
  return (
    <Aviso
      tipo={c.fallo ? "error" : "aviso"}
      mensaje={c.fallo ? c.error : `${c.error} Se ven los datos de las ${horaDe(c.cuando)}.`}
      accion={
        <button type="button" className={boton} disabled={pidiendo} onClick={() => fallidas.forEach((x) => void x.actualizar())}>
          {pidiendo ? "Reintentando…" : "Reintentar"}
        </button>
      }
    />
  );
}

/** "Leído 14:05" con el botón Actualizar. */
export function HoraLectura({ consultas }: { consultas: Consulta[] }) {
  const leidas = consultas.filter((c) => c.cuando);
  if (!leidas.length) return null;
  const pidiendo = consultas.some((c) => c.actualizando);
  return (
    <span className="inline-flex items-center gap-2 text-xs text-texto-3">
      {consultas.some((c) => c.fallo) ? null : <span>Leído {horaDe(Math.min(...leidas.map((c) => c.cuando)))}</span>}
      <button
        type="button"
        className={`${boton} min-h-[32px] px-1`}
        disabled={pidiendo}
        onClick={() => consultas.forEach((c) => void c.actualizar())}
      >
        <RefreshCw size={13} strokeWidth={2} className={pidiendo ? "animate-spin" : ""} aria-hidden />
        {pidiendo ? "Actualizando…" : "Actualizar"}
      </button>
    </span>
  );
}
