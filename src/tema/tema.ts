// Modo claro u oscuro (D-199). Se elige en este navegador: claro (el de siempre), oscuro o automático, que sigue al
// sistema. index.html lo aplica antes de cargar la página, para que no se vea un destello blanco.
import { useSyncExternalStore } from "react";

export type Aspecto = "claro" | "oscuro" | "auto";
export const CLAVE_ASPECTO = "pref:aspecto";
export const ASPECTOS: readonly { valor: Aspecto; texto: string }[] = [
  { valor: "claro", texto: "Claro" },
  { valor: "oscuro", texto: "Oscuro" },
  { valor: "auto", texto: "Automático" },
];

const sistema = () => globalThis.matchMedia?.("(prefers-color-scheme: dark)") ?? null;
const oyentes = new Set<() => void>();
let memoria: Aspecto | null = null;

export function leerAspecto(): Aspecto {
  if (memoria) return memoria;
  try {
    const v = localStorage.getItem(CLAVE_ASPECTO);
    return v === "oscuro" || v === "auto" ? v : "claro";
  } catch {
    return "claro";
  }
}

export const esOscuro = (a: Aspecto, sistemaOscuro: boolean) => a === "oscuro" || (a === "auto" && sistemaOscuro);
const oscuroAhora = () => esOscuro(leerAspecto(), sistema()?.matches ?? false);

function aplicar() {
  document.documentElement.dataset.tema = oscuroAhora() ? "oscuro" : "claro";
  oyentes.forEach((f) => f());
}

export function elegirAspecto(a: Aspecto) {
  memoria = a;
  try {
    localStorage.setItem(CLAVE_ASPECTO, a);
  } catch {
    // Sin almacenamiento, vale hasta cerrar la página.
  }
  aplicar();
}

/** Al empezar: aplica el modo y lo sigue si cambia el del sistema o se elige en otra pestaña. */
export function iniciarTema() {
  aplicar();
  sistema()?.addEventListener("change", aplicar);
  window.addEventListener("storage", (e) => {
    if (e.key !== CLAVE_ASPECTO) return;
    memoria = null;
    aplicar();
  });
}

const escuchar = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
export const useAspecto = () => useSyncExternalStore(escuchar, leerAspecto);
export const useOscuro = () => useSyncExternalStore(escuchar, oscuroAhora);
