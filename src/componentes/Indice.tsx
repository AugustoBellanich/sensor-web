// Ícono de cada dato o índice (medido o calculado), el mismo en todas las pantallas y en la app
// (sensor-app/src/componentes/Indice.tsx, D-83; cambiar en las dos): así la
// mínima, las horas de frío o el DPV se reconocen sin leer la etiqueta. Color suave, del tono de
// la variable (rojo calor, azul agua, celeste frío).
import {
  Battery,
  CalendarRange,
  CloudRain,
  Cpu,
  Database,
  Droplet,
  Droplets,
  Flame,
  Gauge,
  Layers,
  MoveVertical,
  Snowflake,
  Sprout,
  Sun,
  Thermometer,
  ThermometerSnowflake,
  ThermometerSun,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { tono } from "@/tema/tono";

export const INDICE = {
  temperatura: { icono: Thermometer, color: tono("#dc2626") },
  humedad: { icono: Droplets, color: tono("#2563eb") },
  minima: { icono: ThermometerSnowflake, color: tono("#0284c7") },
  maxima: { icono: ThermometerSun, color: tono("#dc2626") },
  dpv: { icono: Gauge, color: tono("#0f766e") },
  rocio: { icono: Droplet, color: tono("#0369a1") },
  horasFrio: { icono: Snowflake, color: tono("#0284c7") },
  horasHelada: { icono: Snowflake, color: tono("#4338ca") },
  horasCalor: { icono: Flame, color: tono("#ea580c") },
  gradosDia: { icono: Sun, color: tono("#d97706") },
  amplitud: { icono: MoveVertical, color: tono("#64748b") },
  tempSuelo: { icono: Thermometer, color: tono("#ea580c") },
  aguaUtil: { icono: Sprout, color: tono("#047857") },
  riego: { icono: Droplets, color: tono("#0369a1") },
  lluvia: { icono: CloudRain, color: tono("#4338ca") },
  bateria: { icono: Battery, color: tono("#64748b") },
  suelo: { icono: Layers, color: tono("#8f6f45") },
  equipo: { icono: Cpu, color: tono("#64748b") },
  lecturas: { icono: Database, color: tono("#64748b") },
  desde: { icono: CalendarRange, color: tono("#64748b") },
} satisfies Record<string, { icono: LucideIcon; color: string }>;

export type ClaveIndice = keyof typeof INDICE;

export function IconoIndice({ que, tamano = 15 }: { que: ClaveIndice; tamano?: number }) {
  const { icono: Icono, color } = INDICE[que];
  return <Icono size={tamano} strokeWidth={1.9} style={{ color }} className="shrink-0" aria-hidden />;
}

/** Etiqueta con su ícono adelante. */
export function ConIcono({ que, children }: { que: ClaveIndice; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <IconoIndice que={que} tamano={14} />
      {children}
    </span>
  );
}
