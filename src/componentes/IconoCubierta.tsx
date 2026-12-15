// Ícono de cada tipo de cubierta (D-148): el mismo en el lote, el campo, el mapa y el sitio.
import { Grid3x3, Tent, Warehouse, type LucideIcon } from "lucide-react";

import type { TipoCubierta } from "@/datos/cubierta";

export const ICONO_CUBIERTA: Record<TipoCubierta, LucideIcon> = {
  invernadero: Warehouse,
  macrotunel: Tent,
  microtunel: Tent,
  malla: Grid3x3,
};
