// Carga datos al entrar a la pantalla y cuando cambia lo que se pide; `actualizar` vuelve a
// pedirlos. También recarga al volver a la pestaña del navegador si pasaron más de 5 minutos.
//
// Con `clave` usa la caché del navegador (cache.ts): muestra enseguida lo guardado y, si pasó la
// `vigencia`, lo vuelve a pedir por detrás. La clave tiene que nombrar todo lo que cambia el pedido.
//
// Si un pedido falla y ya había datos de lo mismo, quedan a la vista y `error` dice qué pasó.
// La función tiene que devolver { error } además de sus datos (igual que en la app). Con
// `incompleto` avisa que faltó una parte que no se informa como error: se muestra, pero no se guarda.
import { useCallback, useEffect, useRef, useState } from "react";

import { generacionCache, guardarCache, leerCache } from "./cache";

const RECARGA_MS = 5 * 60 * 1000;

type Resultado = { error: string | null; incompleto?: boolean };
type Estado<T> = {
  de: unknown; // qué se pidió: la clave o, sin ella, la función
  datos: T | null;
  error: string | null;
  cuando: number;
};

export function useConsulta<T extends Resultado>(cargar: () => Promise<T>, clave?: string, vigencia = 0) {
  const de: unknown = clave ?? cargar;
  const deCache = (): Estado<T> | null => {
    const g = clave ? leerCache<T>(clave) : null;
    return g ? { de, datos: g.datos, error: null, cuando: g.cuando } : null;
  };
  const [guardado, setEstado] = useState<Estado<T>>(() => deCache() ?? { de, datos: null, error: null, cuando: 0 });
  const [pidiendo, setPidiendo] = useState(false);
  let estado = guardado;
  if (estado.de !== de) {
    // Cambió lo que se pide y está en la caché: se muestra ya, sin pasar por lo anterior.
    const g = deCache();
    if (g) {
      estado = g;
      setEstado(g);
    }
  }
  const ultima = useRef(0);
  const cuando = useRef(0);

  const ejecutar = useCallback(async () => {
    const n = ++ultima.current;
    const generacion = generacionCache();
    setPidiendo(true);
    const r = await cargar();
    if (clave && !r.error && !r.incompleto) guardarCache(clave, r, generacion);
    if (n !== ultima.current) return; // llegó una respuesta vieja: se descarta
    cuando.current = Date.now();
    setPidiendo(false);
    const id: unknown = clave ?? cargar;
    setEstado((x) =>
      r.error && x.de === id && x.datos && !x.datos.error
        ? { ...x, error: r.error }
        : { de: id, datos: r, error: r.error, cuando: cuando.current },
    );
  }, [cargar, clave]);

  useEffect(() => {
    const g = clave ? leerCache<T>(clave) : null;
    if (g && Date.now() - g.cuando < vigencia) cuando.current = g.cuando;
    else void ejecutar();
    const alVolver = () => {
      if (document.visibilityState === "visible" && Date.now() - cuando.current > RECARGA_MS) void ejecutar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      ultima.current++; // lo que esté en camino ya no es de esta pantalla
      setPidiendo(false);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [ejecutar, clave, vigencia]);

  const cambiando = estado.datos !== null && estado.de !== de;
  return {
    datos: estado.datos,
    error: cambiando ? null : estado.error,
    /** Todavía no hay nada para mostrar. */
    cargando: estado.datos === null,
    /** Se están volviendo a pedir los mismos datos que se ven. */
    actualizando: pidiendo && estado.datos !== null && !cambiando,
    /** Lo que se ve es de lo pedido antes (p. ej. otro período), mientras llega lo nuevo. */
    cambiando,
    /** Hora de los datos que se ven. */
    cuando: estado.cuando,
    /** Falló y no hay datos anteriores: lo que falte en `datos` no es un cero. */
    fallo: !cambiando && !!estado.datos?.error,
    actualizar: ejecutar,
  };
}
