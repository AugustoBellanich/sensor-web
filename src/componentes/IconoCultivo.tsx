// Ícono de un lote según lo que tiene plantado: el grupo del cultivo en la lista de la base (D-54,
// tabla crops: frutos secos, vid, cítricos…), o el tipo de actividad si el cultivo no está en la
// lista. Sirve para reconocer los lotes de un vistazo; el nombre del cultivo va siempre al lado
// (el color nunca va solo). Igual en la app (sensor-app/src/componentes/IconoCultivo.tsx).
import {
  Apple,
  Carrot,
  Cherry,
  Citrus,
  Clover,
  Grape,
  Leaf,
  Nut,
  Shapes,
  Spline,
  Trees,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { tono } from "@/tema/tono";

// También son los símbolos de los lotes en el mapa (simboloLote.tsx, D-178).
// eslint-disable-next-line react-refresh/only-export-components
export const GRUPOS_CULTIVO: Record<string, { icono: LucideIcon; color: string }> = {
  "Frutos secos": { icono: Nut, color: tono("#92400e") },
  Olivo: { icono: Leaf, color: tono("#4d7c0f") },
  Vid: { icono: Grape, color: tono("#7e22ce") },
  "Carozo y pepita": { icono: Apple, color: tono("#dc2626") },
  Cítricos: { icono: Citrus, color: tono("#ea580c") },
  "Otros frutales": { icono: Cherry, color: tono("#be185d") },
  "Hortalizas y aromáticas": { icono: Carrot, color: tono("#16a34a") },
  Extensivos: { icono: Wheat, color: tono("#ca8a04") },
  Forrajes: { icono: Clover, color: tono("#65a30d") },
  Forestal: { icono: Trees, color: tono("#166534") },
  Otros: { icono: Shapes, color: tono("#64748b") },
};

const SIN_CULTIVO = { icono: Spline, color: tono("#334155") };

export function IconoCultivo({ grupo, tamano = 16 }: { grupo: string | null; tamano?: number }) {
  const { icono: Icono, color } = (grupo && GRUPOS_CULTIVO[grupo]) || SIN_CULTIVO;
  return <Icono size={tamano} strokeWidth={1.9} style={{ color }} className="shrink-0" aria-hidden />;
}
