// Ícono de cada familia de equipos (suelo, clima, receptor…), reloj corto del último dato y
// batería con ícono: los mismos criterios que la app (componentes/Familia, HaceCorto, BateriaCorta).
import {
  Battery,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  Clock,
  CloudRain,
  Cpu,
  MapPin,
  RadioTower,
  Sprout,
  Thermometer,
  Waves,
  type LucideIcon,
} from "lucide-react";

import { esReciente, hace, haceCorto } from "@/datos/estado";
import { FAMILIAS, type Familia } from "@/datos/familias";
import { tono } from "@/tema/tono";

export const ICONO_FAMILIA: Record<Familia, LucideIcon> = {
  suelo: Sprout,
  clima: Thermometer,
  lluvia: CloudRain,
  agua: Waves,
  gateway: RadioTower,
  otro: Cpu,
};

/** Color con transparencia (#rrggbb + alfa 0–1). */
export const conAlfa = (hex: string, alfa: number) => `${hex}${Math.round(alfa * 255).toString(16).padStart(2, "0")}`;

/** Cuadro con el ícono de la familia; `noche` para las cabeceras oscuras (con halo). */
export function IconoFamilia({ familia, tamano = 40, noche = false, icono }: { familia: Familia | null; tamano?: number; noche?: boolean; icono?: LucideIcon }) {
  const f = familia ? FAMILIAS[familia] : null;
  const Icono = icono ?? (familia ? ICONO_FAMILIA[familia] : MapPin);
  const matiz = noche ? (f?.noche ?? "#38bdf8") : (f?.color ?? tono("#475569"));
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center border"
      style={{
        width: tamano,
        height: tamano,
        borderRadius: Math.round(tamano * 0.29),
        background: noche ? "#111827" : tono("#ffffff"),
        borderColor: noche ? conAlfa(matiz, 0.35) : tono("#e6eaf0"),
        boxShadow: noche ? `0 0 28px ${conAlfa(matiz, 0.2)}` : undefined,
        color: matiz,
      }}
    >
      <Icono size={Math.round(tamano * 0.5)} strokeWidth={noche ? 2 : 1.9} />
    </span>
  );
}

/** "SUELO", "CLIMA"… en el tono de la familia (cabeceras de la app). */
export function EtiquetaFamilia({ familia }: { familia: Familia }) {
  return (
    <span className="text-[11px] font-bold tracking-[0.06em] uppercase" style={{ color: FAMILIAS[familia].color }}>
      {FAMILIAS[familia].corto}
    </span>
  );
}

/** Ícono de la familia, solo, en su color (filas y listas de la web). */
export function IconoFam({ familia, tamano = 16 }: { familia: Familia | null; tamano?: number }) {
  const Icono = familia ? ICONO_FAMILIA[familia] : MapPin;
  return <Icono size={tamano} strokeWidth={1.9} className="shrink-0" style={{ color: familia ? FAMILIAS[familia].color : tono("#64748b") }} aria-hidden />;
}

/** "Suelo B01-24E4F6": nombre de la familia en su color y el código en mono. */
export function FamiliaYCodigo({ familia, codigo }: { familia: Familia | null; codigo: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      {familia ? (
        <span className="font-semibold" style={{ color: FAMILIAS[familia].color }}>
          {FAMILIAS[familia].corto}
        </span>
      ) : null}
      <span className="font-mono text-texto-3">{codigo}</span>
    </span>
  );
}

/** Reloj + "3 h", "25 d"; verde con menos de una hora, gris si no. */
export function HaceCorto({ fecha }: { fecha: string | null }) {
  const corto = haceCorto(fecha);
  const fresco = esReciente(fecha);
  return (
    <span className={`inline-flex items-center gap-1 text-[12.5px] ${fresco ? "text-ok" : "text-texto-2"}`} title={fecha ? hace(fecha) : undefined}>
      <Clock size={13} strokeWidth={1.9} className={fresco ? "text-ok" : "text-texto-3"} aria-hidden />
      <span className="sr-only">Último dato </span>
      {corto ?? "Sin datos"}
    </span>
  );
}

/** Ícono según lo que le queda + %; ámbar debajo de 25 %, rojo debajo de 10 %. */
export function BateriaCorta({ pct }: { pct: number | null | undefined }) {
  if (pct == null || !Number.isFinite(pct)) return <span className="text-[13px] text-texto-3">—</span>;
  const Icono = pct < 10 ? BatteryWarning : pct < 25 ? BatteryLow : pct < 70 ? BatteryMedium : pct > 0 ? BatteryFull : Battery;
  const color = pct < 10 ? "text-error" : pct < 25 ? "text-aviso" : "text-texto-3";
  return (
    <span className={`inline-flex items-center gap-1 text-[12.5px] ${pct < 10 ? "text-error" : "text-texto-2"}`}>
      <Icono size={16} strokeWidth={1.8} className={color} aria-hidden />
      <span className="sr-only">Batería </span>
      {Math.round(pct)} %
    </span>
  );
}
