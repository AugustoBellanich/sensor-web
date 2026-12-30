// Alertas sin ver: cuántas dispararon desde la última vez que se abrió Alertas. Marco las lee una vez para toda la
// web y las comparte: número rojo en el menú y cartel en Inicio. Se vuelven a leer cada 5 minutos con la pestaña a la
// vista, el mismo paso con que la base evalúa las reglas. Si la lectura falla no se muestra nada: Alertas dice el error.
import { createContext, useContext, useEffect, useMemo, type PropsWithChildren } from "react";
import { Link } from "react-router";

import { Aviso } from "@/componentes/ui";
import { alertasSinVer, textoEvento, type SinVer } from "@/datos/alertas";
import { useConsulta } from "@/datos/useConsulta";

const CADA_MS = 5 * 60_000;

type Valor = SinVer & { releer: () => Promise<void> };
const Contexto = createContext<Valor>({ cantidad: 0, ultima: null, releer: async () => {} });

export function ProveedorAlertasSinVer({ children }: PropsWithChildren) {
  const { datos, actualizar } = useConsulta(alertasSinVer, "alertas-sin-ver", 60_000);
  useEffect(() => {
    const reloj = setInterval(() => {
      if (document.visibilityState === "visible") void actualizar();
    }, CADA_MS);
    return () => clearInterval(reloj);
  }, [actualizar]);
  const cantidad = datos?.cantidad ?? 0;
  const ultima = datos?.ultima ?? null;
  const valor = useMemo(() => ({ cantidad, ultima, releer: actualizar }), [cantidad, ultima, actualizar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useAlertasSinVer = () => useContext(Contexto);

/** Número en rojo sobre la campana del menú: en el teléfono la palabra "Alertas" queda cortada y la campana no. */
export function NumeroSinVer() {
  const { cantidad } = useAlertasSinVer();
  if (!cantidad) return null;
  return (
    <span className="absolute -top-2 left-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#dc2626] px-[3px] text-[10.5px] leading-none font-semibold text-white tabular-nums">
      <span aria-hidden>{cantidad > 99 ? "99+" : cantidad}</span>
      <span className="sr-only">{cantidad} sin ver</span>
    </span>
  );
}

/** Cartel de Inicio: la última alerta sin ver y cuántas hay. Desaparece al abrir Alertas. */
export function CartelSinVer() {
  const { cantidad, ultima } = useAlertasSinVer();
  if (!cantidad || !ultima) return null;
  const cuantas = cantidad === 1 ? "1 alerta sin ver" : `${cantidad} alertas sin ver. La última`;
  return (
    <Aviso
      tipo={ultima.severity === "grave" ? "error" : "aviso"}
      mensaje={`${cuantas}: ${ultima.title}. ${textoEvento(ultima)}`}
      accion={
        <Link to="/alertas" className="shrink-0 font-medium">
          Ver alertas
        </Link>
      }
    />
  );
}
