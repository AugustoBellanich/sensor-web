// Aviso al dividir o unir lotes que están en una unidad de riego (D-147): el lote que termina sale de
// sus unidades, y los lotes nuevos no entran solos.
import { useCallback } from "react";
import { Link } from "react-router";

import { Aviso } from "@/componentes/ui";
import { riegoDelCampo, unidadesDelLote } from "@/datos/unidades";
import { useConsulta } from "@/datos/useConsulta";

export function AvisoUnidades({ campo, lotes, accion }: { campo: string; lotes: string[]; accion: "dividir" | "unir" }) {
  const c = useConsulta(useCallback(() => riegoDelCampo(campo), [campo]));
  const nombres = [...new Set(lotes.flatMap((l) => unidadesDelLote(c.datos?.datos, l).map((x) => x.unidad.name)))];
  if (!nombres.length) return null;
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : nombres[0];
  return (
    <div className="flex flex-col gap-1">
      <Aviso
        tipo="aviso"
        mensaje={`${accion === "dividir" ? "El lote está" : "Hay lotes"} en ${lista}. Al ${accion}, ${accion === "dividir" ? "sale" : "salen"} de la unidad desde esa fecha; el lote nuevo no entra solo.`}
      />
      <Link to={`/campo/${campo}/unidades`} className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline">
        Después, sumalo en Unidades de riego
      </Link>
    </div>
  );
}
