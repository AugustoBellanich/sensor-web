// Mochila pulverizadora, para el aviso de pulverización del pronóstico: lucide no la tiene. Mismo trazo y mismas
// opciones que los demás íconos (tamaño, color, grosor).
import { createLucideIcon } from "lucide-react";

export const Mochila = createLucideIcon("mochila-pulverizadora", [
  ["path", { d: "M5 6V3.5h4V6", key: "tapa" }],
  ["rect", { x: "2.5", y: "6", width: "9", height: "14.5", rx: "2.5", key: "tanque" }],
  ["path", { d: "M2.5 12h9", key: "nivel" }],
  ["path", { d: "M11.5 17.5h1.75a2 2 0 0 0 2-2V8.5L18 5.75", key: "lanza" }],
  ["path", { d: "M20.5 3.5h.01", key: "gota1" }],
  ["path", { d: "M21.5 6.75h.01", key: "gota2" }],
  ["path", { d: "M19.5 9.25h.01", key: "gota3" }],
]);
