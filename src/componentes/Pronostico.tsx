// Tarjeta "Pronóstico" de la ficha del campo (bloque 3, D-172): 7 días con frase, los avisos de helada,
// aplicar y lluvia, y el gráfico de 72 h con la banda entre modelos y lo medido por el C01 del campo. El
// gráfico se abre solo y resaltado cuando la banda toca un umbral. Todo viene armado de la base.
import { Cloud, CloudRain, CloudSun, Sun } from "lucide-react";
import { useCallback, useState } from "react";

import { Grafico } from "@/componentes/Grafico";
import { Tarjeta } from "@/componentes/ui";
import { VIGENCIA } from "@/datos/cache";
import { COLOR_NIVEL } from "@/datos/estadoCampo";
import {
  diaCorto,
  estaciones,
  etiquetaUmbral,
  nombreEstacion,
  horaEmision,
  lluviaDia,
  repartirAvisos,
  numero,
  pronosticoCampo,
  serieGrafico,
  type IconoDia,
  type Pronostico,
} from "@/datos/pronostico";
import { useConsulta } from "@/datos/useConsulta";

const ICONO: Record<
  IconoDia,
  { Icono: typeof Sun; color: string; nombre: string }
> = {
  sol: { Icono: Sun, color: "#f59e0b", nombre: "Soleado" },
  sol_nube: {
    Icono: CloudSun,
    color: "#64748b",
    nombre: "Parcialmente nublado",
  },
  nube: { Icono: Cloud, color: "#94a3b8", nombre: "Nublado" },
  lluvia: { Icono: CloudRain, color: "#0284c7", nombre: "Lluvia" },
};

export function PronosticoCampo({ campo }: { campo: string }) {
  const c = useConsulta(
    useCallback(async () => pronosticoCampo(campo), [campo]),
    `pronostico:${campo}`,
    VIGENCIA.listas,
  );
  const p = c.datos?.pronostico ?? null;
  if (c.datos?.ausente) return null; // la base todavía no lo tiene (bloque 3 sin aplicar)
  if (c.error && !p) {
    return (
      <Tarjeta titulo="Pronóstico" guia="pronostico">
        <p className="text-[13px] text-texto-2">
          No se pudo traer el pronóstico: {c.error}
        </p>
      </Tarjeta>
    );
  }
  if (!p) {
    return (
      <Tarjeta titulo="Pronóstico" guia="pronostico">
        <p className="text-[13px] text-texto-3">Cargando…</p>
      </Tarjeta>
    );
  }
  if (!p.available) {
    return (
      <Tarjeta titulo="Pronóstico" guia="pronostico">
        <p className="text-[13px] text-texto-2">{p.reason}.</p>
      </Tarjeta>
    );
  }
  return <TarjetaPronostico p={p} />;
}

export function TarjetaPronostico({
  p,
}: {
  p: Extract<Pronostico, { available: true }>;
}) {
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const ver = abierto ?? p.chart.show;
  const avisos = repartirAvisos(p);
  return (
    <Tarjeta
      titulo="Pronóstico"
      guia="pronostico"
      derecha={<span className="text-xs text-texto-3">{p.legend}</span>}
      className={p.chart.show ? "border-[#f59e0b]" : ""}
    >
      <div className="flex flex-col">
        {avisos.arriba.map(({ clave, texto, aviso: a }) => {
          return (
            <div
              key={clave}
              className="flex gap-2.5 border-t border-separador py-2 first:border-t-0"
            >
              <span
                className="w-1.5 shrink-0 rounded-full"
                style={{ background: COLOR_NIVEL[a.level].relleno }}
                aria-hidden
              />
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wide text-texto-3">
                  {texto}
                </div>
                <div className="text-[13.5px] text-tinta">{a.text}</div>
                {a.detail ? (
                  <div className="text-xs text-texto-3">{a.detail}</div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-col">
        {p.days.map((d) => {
          const i = ICONO[d.icon] ?? ICONO.sol_nube;
          const lluvia = lluviaDia(d);
          return (
            <div
              key={d.date}
              className="grid grid-cols-[56px_20px_minmax(0,1fr)_88px_64px] items-center gap-2 whitespace-nowrap border-t border-separador py-1.5 text-[13px] first:border-t-0"
            >
              <span className="font-semibold text-tinta" title={d.name}>
                {diaCorto(d.name)}
              </span>
              <i.Icono
                size={18}
                strokeWidth={1.9}
                color={i.color}
                aria-label={i.nombre}
              />
              <span className="truncate text-texto-2" title={d.text}>
                {d.text}
              </span>
              <span className="text-right text-xs tabular-nums text-[#0369a1]">
                {lluvia ?? ""}
              </span>
              <span className="text-right tabular-nums">
                <b className="text-tinta">{numero(d.tmax.med)}°</b> /{" "}
                {numero(d.tmin.med)}°
              </span>
            </div>
          );
        })}
      </div>

      {/* Los avisos sin nada que decir (sin helada ni calor, sin lluvia), en una línea chica (D-174). */}
      {avisos.abajo.length ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-texto-3">
          {avisos.abajo.map(({ clave, aviso: a }) => (
            <span
              key={clave}
              className="inline-flex items-center gap-1.5"
              title={a.detail ?? undefined}
            >
              <span
                className="size-1.5 rounded-full"
                style={{ background: COLOR_NIVEL[a.level].relleno }}
                aria-hidden
              />
              {a.text}
            </span>
          ))}
        </p>
      ) : null}

      {ver ? (
        <div
          className={`mt-3 rounded-lg ${p.chart.show ? "border border-[#f59e0b] p-2.5" : ""}`}
        >
          {p.chart.show && p.chart.reason ? (
            <span className="mb-1.5 inline-block rounded-full bg-[#fef3c7] px-2 py-0.5 text-xs font-bold text-[#b45309]">
              {p.chart.reason}
            </span>
          ) : null}
          <Grafico72 p={p} />
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setAbierto(!ver)}
        className="mt-2 text-[13px] font-medium text-acento-oscuro hover:underline"
      >
        {ver ? "Ocultar el detalle" : "Ver detalle (72 h)"}
      </button>

      <p className="mt-2 text-[11.5px] text-texto-3">
        Pronóstico {horaEmision(p.issued_at)}, consenso de {p.n_models}{" "}
        {p.n_models === 1 ? "modelo" : "modelos"}
        {p.is_fallback ? " (fuente de respaldo)" : ""}.{" "}
        {(p.sources ?? []).map((s) => s.attribution).join(" · ")}
      </p>
    </Tarjeta>
  );
}

function Grafico72({ p }: { p: Extract<Pronostico, { available: true }> }) {
  // Con varios C01 en el campo, se elige con cuál comparar; el pronóstico es el mismo (es de la zona).
  const lista = estaciones(p);
  const [elegida, setElegida] = useState<string | null>(null);
  const medido = lista.find((m) => m.site_id === elegida) ?? lista[0] ?? null;
  const s = serieGrafico(p, medido);
  if (!s.tiempos.length)
    return <p className="text-[13px] text-texto-2">Sin horas para graficar.</p>;
  const series = [
    {
      nombre: "Pronóstico (mediana)",
      color: "#0f172a",
      valores: s.pronosticada,
    },
    ...(medido
      ? [
          {
            nombre: `Medido (${medido.site_name})`,
            color: "#0284c7",
            valores: s.medida,
          },
        ]
      : []),
  ];
  return (
    <>
      {lista.length > 1 ? (
        <label className="mb-2 flex items-center gap-2 text-[12.5px] text-texto-2">
          Comparar con
          <select
            value={medido?.site_id ?? ""}
            onChange={(e) => setElegida(e.target.value)}
            className="h-[28px] min-w-0 flex-1 rounded-lg border border-linea bg-white px-2 text-[12.5px] text-tinta"
          >
            {lista.map((m) => (
              <option key={m.site_id} value={m.site_id}>
                {nombreEstacion(m)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <Grafico
        titulo="Temperatura"
        unidad="°C"
        decimales={1}
        tiempos={s.tiempos}
        desde={s.tiempos[0]}
        hasta={s.tiempos[s.tiempos.length - 1]}
        intervaloS={3600}
        series={series}
        banda={
          s.conBanda
            ? {
                nombre: "Entre modelos",
                color: "#64748b",
                min: s.min,
                max: s.max,
              }
            : undefined
        }
        umbrales={p.chart.thresholds.map((v) => ({
          valor: v,
          etiqueta: etiquetaUmbral(v),
          color: v <= 2 ? "#0284c7" : "#dc2626",
        }))}
        alto={220}
        nota={`La línea es lo más probable; la franja gris va del modelo más frío al más caliente. El pronóstico es de la zona${lista.length > 1 ? ": es el mismo para todas las estaciones del campo" : ""}.`}
      />
    </>
  );
}
