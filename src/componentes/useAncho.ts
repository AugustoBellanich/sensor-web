// Ancho real de una caja, para los dibujos cuyo texto tiene que quedar del mismo tamaño en la computadora y en el celular.
import { useEffect, useState } from "react";

export function useAncho<T extends HTMLElement = HTMLDivElement>() {
  // Con estado y no con una referencia: la caja puede aparecer después, cuando llegan los datos.
  const [caja, setCaja] = useState<T | null>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    if (!caja) return;
    const o = new ResizeObserver(([x]) => setAncho(x.contentRect.width));
    o.observe(caja);
    return () => o.disconnect();
  }, [caja]);
  return [setCaja, ancho] as const;
}
