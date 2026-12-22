// Campos favoritos: van primero en Inicio. Se guardan en el navegador, por usuario (como las guías): no pasan
// por la base, así que en otro navegador o en la app no aparecen.
import { useState } from "react";

export const claveFavoritos = (usuario: string) => `favoritos:1:${usuario}`;

export function leerFavoritos(guardado: string | null): string[] {
  try {
    const x: unknown = JSON.parse(guardado ?? "[]");
    return Array.isArray(x) ? x.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export const alternar = (favoritos: string[], id: string) => (favoritos.includes(id) ? favoritos.filter((x) => x !== id) : [...favoritos, id]);

/** Los favoritos arriba de todos; dentro de cada grupo queda el orden que traían (primero lo que pide atención). */
export function favoritosPrimero<T extends { id: string }>(campos: T[], favoritos: string[]): T[] {
  const f = new Set(favoritos);
  return [...campos.filter((c) => f.has(c.id)), ...campos.filter((c) => !f.has(c.id))];
}

function leer(usuario: string): string[] {
  try {
    return leerFavoritos(localStorage.getItem(claveFavoritos(usuario)));
  } catch {
    return [];
  }
}

export function useFavoritos(usuario: string | undefined): [string[], (id: string) => void] {
  const [e, setE] = useState<{ de: string | undefined; ids: string[] }>({ de: undefined, ids: [] });
  // El perfil llega después de la primera pantalla: se lee cuando se sabe de quién son.
  if (e.de !== usuario) setE({ de: usuario, ids: usuario ? leer(usuario) : [] });
  const cambiar = (id: string) => {
    if (!usuario) return;
    // Se parte de lo guardado: puede haber cambiado en otra pestaña.
    const ids = alternar(leer(usuario), id);
    setE({ de: usuario, ids });
    try {
      localStorage.setItem(claveFavoritos(usuario), JSON.stringify(ids));
    } catch {
      // sin almacenamiento: vale hasta recargar
    }
  };
  return [e.ids, cambiar];
}
