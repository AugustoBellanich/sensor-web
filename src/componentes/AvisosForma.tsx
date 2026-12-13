// Avisos de la base sobre la forma que se está dibujando (R52): lotes que se pisan, sitios del lote
// que quedan afuera y sitios sin lote que caen adentro. No impiden guardar.
import { useEffect, useState } from "react";

import { Aviso } from "@/componentes/ui";
import { aGeoJson, seCruza, type Punto } from "@/datos/geo";
import { avisosForma, revisarForma } from "@/datos/lotes";

export function AvisosForma({
  campo,
  lote,
  puntos,
}: {
  campo: string;
  lote: string | null;
  puntos: Punto[];
}) {
  const [avisos, setAvisos] = useState<string[]>([]);
  const clave = JSON.stringify(puntos);
  useEffect(() => {
    if (puntos.length < 3 || seCruza(puntos)) {
      setAvisos([]);
      return;
    }
    let vigente = true;
    // Espera a que se deje de mover esquinas para preguntar.
    const t = setTimeout(async () => {
      const r = await revisarForma(campo, aGeoJson(puntos), lote);
      if (vigente) setAvisos(r.revision ? avisosForma(r.revision) : []);
    }, 600);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
    // puntos va por su clave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campo, lote, clave]);
  if (!avisos.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {avisos.map((a) => (
        <Aviso key={a} tipo="aviso" mensaje={a} />
      ))}
    </div>
  );
}
