// Alertas activas en la ficha del campo (bloque 4, 11.3 y 11.4): las reglas propias que tocan el campo, sus lotes o
// sus sitios, y el acceso para armar una nueva con el campo elegido. Las reglas son personales (D-173, 1).
import { Bell, Plus } from "lucide-react";
import { Link } from "react-router";

import { Tarjeta } from "@/componentes/ui";
import {
  misReglas,
  reglasDelCampo,
  textoCondicion,
  VARIABLES,
} from "@/datos/alertas";
import type { DetalleCampo } from "@/datos/campos";
import { useConsulta } from "@/datos/useConsulta";

export function AlertasCampo({ campo }: { campo: DetalleCampo }) {
  const c = useConsulta(misReglas, "mis-alertas", 60_000);
  const reglas = reglasDelCampo(c.datos?.reglas ?? [], campo).filter(
    (r) => r.active,
  );
  if (c.error && !c.datos) return null; // sin la base de alertas todavía (o sin red): no ocupa lugar
  return (
    <Tarjeta
      titulo="Alertas activas"
      icono={Bell}
      derecha={
        <Link
          to={`/alertas/nueva?campo=${campo.id}`}
          className="inline-flex items-center gap-1 text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
        >
          <Plus size={14} aria-hidden />
          Nueva
        </Link>
      }
    >
      {reglas.length ? (
        <ul className="flex flex-col gap-1.5">
          {reglas.map((r) => (
            <li key={r.id} className="flex items-start gap-2 text-[13px]">
              <Bell
                size={14}
                className="mt-0.5 shrink-0 text-texto-3"
                aria-hidden
              />
              <span className="min-w-0">
                <span className="font-medium text-tinta">{r.name}</span>
                <span className="text-texto-2">
                  {" "}
                  · {VARIABLES[r.variable]?.nombre ?? r.variable}{" "}
                  {textoCondicion(r.variable, r.condition)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-texto-2">
          No tenés alertas en este campo. <Link to="/alertas">Ver todas</Link>
        </p>
      )}
    </Tarjeta>
  );
}
