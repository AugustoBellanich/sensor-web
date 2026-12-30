// Medidor por zonas, igual que la app (sensor-app/src/componentes/Medidor): pista gris con la
// zona del valor en color pleno, marca en el valor, cortes centrados y el estado en una frase.
import { CircleCheck, Info, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";

import { cortes, finesVisuales, ubicar, type Escala, type Nivel } from "@/datos/medidor";
import { tono } from "@/tema/tono";

const ICONO: Record<Nivel, LucideIcon> = { bien: CircleCheck, aviso: TriangleAlert, grave: OctagonAlert, info: Info };

export const COLOR_NIVEL: Record<Nivel, { activa: string; fuerte: string }> = {
  bien: { activa: tono("#059669"), fuerte: tono("#047857") },
  aviso: { activa: "#f59e0b", fuerte: tono("#b45309") },
  grave: { activa: tono("#dc2626"), fuerte: tono("#b91c1c") },
  info: { activa: tono("#0284c7"), fuerte: tono("#0369a1") },
};

type Props = {
  escala: Escala;
  valor: number | null;
  nombre: string;
  /** La línea de estado entera, ya armada ("Agua útil al 95 %"). */
  oracion?: string | null;
  soloBarra?: boolean;
};

export function Medidor({ escala, valor, nombre, oracion, soloBarra }: Props) {
  if (valor === null || !Number.isFinite(valor)) return null;
  const u = ubicar(valor, escala);
  const fines = finesVisuales(escala);
  const Icono = ICONO[u.zona.nivel];
  const color = COLOR_NIVEL[u.zona.nivel].fuerte;
  const linea = oracion ?? (u.frase ? `${u.zona.nombre}: ${u.frase}` : u.zona.nombre);
  return (
    <div className="flex flex-col gap-1" role="img" aria-label={`${nombre}: ${linea}`}>
      <div className="relative flex h-3.5 items-center">
        <div className="flex h-1 w-full gap-0.5 overflow-hidden rounded-full">
          {escala.zonas.map((z, i) => (
            <span
              key={i}
              style={{ flex: Math.max(0.0001, fines[i] - (i === 0 ? 0 : fines[i - 1])), background: i === u.indice ? COLOR_NIVEL[z.nivel].activa : tono("#e2e8f0") }}
            />
          ))}
        </div>
        <span className="absolute h-3 w-0.5 -translate-x-1/2 rounded-sm bg-tinta shadow-[0_0_0_1.5px_var(--color-tarjeta)]" style={{ left: `${u.posicion * 100}%` }} />
      </div>
      <div className="relative h-3 text-[9.5px] font-medium tracking-wide text-(--t-94a3b8)" aria-hidden>
        {cortes(escala).map((c) => (
          <span
            key={c.valor}
            className={`absolute ${c.posicion < 0.06 ? "" : c.posicion > 0.94 ? "-translate-x-full" : "-translate-x-1/2"}`}
            style={{ left: `${c.posicion * 100}%` }}
          >
            {c.texto}
          </span>
        ))}
      </div>
      {soloBarra ? null : (
        <p className="flex items-center gap-1.5 text-xs font-medium" style={{ color }}>
          <Icono size={13} aria-hidden />
          {linea}
        </p>
      )}
    </div>
  );
}
