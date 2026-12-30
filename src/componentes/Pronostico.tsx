// Tarjeta "Pronóstico" de la ficha del campo (bloque 3, D-172): 7 días con frase, los avisos de helada,
// pulverización y lluvia, y el gráfico de 72 h con la banda entre modelos y lo medido por el C01 del campo. El
// gráfico se abre solo cuando la banda toca un umbral. Todo viene armado de la base.
import { Cloud, CloudRain, CloudSun, Droplet, Sun, Thermometer, type LucideIcon } from "lucide-react";
import { useCallback, useState } from "react";

import { Grafico } from "@/componentes/Grafico";
import { Mochila } from "@/componentes/IconoMochila";
import { Tarjeta } from "@/componentes/ui";
import { VIGENCIA } from "@/datos/cache";
import { COLOR_NIVEL } from "@/datos/estadoCampo";
import {
  colorUmbral,
  diaCorto,
  extrasDia,
  estaciones,
  etiquetaUmbral,
  nombreEstacion,
  horaEmision,
  lluviaDia,
  repartirAvisos,
  umbralesVisibles,
  numero,
  pronosticoCampo,
  serieGrafico,
  type DiaPronostico,
  type IconoDia,
  type Pronostico,
} from "@/datos/pronostico";
import { useConsulta } from "@/datos/useConsulta";
import { tono } from "@/tema/tono";

const ICONO: Record<
  IconoDia,
  { Icono: typeof Sun; color: string; nombre: string }
> = {
  sol: { Icono: Sun, color: "#f59e0b", nombre: "Soleado" },
  sol_nube: {
    Icono: CloudSun,
    color: tono("#64748b"),
    nombre: "Parcialmente nublado",
  },
  nube: { Icono: Cloud, color: tono("#94a3b8"), nombre: "Nublado" },
  lluvia: { Icono: CloudRain, color: tono("#0284c7"), nombre: "Lluvia" },
};

const ICONO_AVISO: Record<string, LucideIcon> = { temperatura: Thermometer, aplicar: Mochila, lluvia: CloudRain };

/** El ícono del cielo de un día, con su nombre para el lector de pantalla. */
export function IconoDelDia({ icono, tamano = 16 }: { icono: IconoDia; tamano?: number }) {
  const i = ICONO[icono] ?? ICONO.sol_nube;
  return <i.Icono size={tamano} strokeWidth={1.9} color={i.color} aria-label={i.nombre} className="shrink-0" />;
}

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
      <Tarjeta titulo="Pronóstico de la zona" icono={CloudSun} guia="pronostico">
        <p className="text-[13px] text-texto-2">
          No se pudo traer el pronóstico: {c.error}
        </p>
      </Tarjeta>
    );
  }
  if (!p) {
    return (
      <Tarjeta titulo="Pronóstico de la zona" icono={CloudSun} guia="pronostico">
        <p className="text-[13px] text-texto-3">Cargando…</p>
      </Tarjeta>
    );
  }
  if (!p.available) {
    return (
      <Tarjeta titulo="Pronóstico de la zona" icono={CloudSun} guia="pronostico">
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
      titulo="Pronóstico de la zona"
      icono={CloudSun}
      guia="pronostico"
    >
      <div className="flex flex-col">
        {avisos.arriba.map(({ clave, texto, aviso: a }) => {
          const Icono = ICONO_AVISO[clave];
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
              <Icono size={24} strokeWidth={1.7} color={COLOR_NIVEL[a.level].texto} className="shrink-0 self-center" aria-hidden />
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

      <ListaDias dias={p.days} />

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
        <div className="mt-3">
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

function Lluvia({ texto }: { texto: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums text-(--t-0369a1)">
      <Droplet size={12} strokeWidth={2.2} aria-label="Lluvia" />
      {texto}
    </span>
  );
}

/** Hoy destacado y mañana un poco menos, con la frase entera y la lluvia debajo; los demás días, chicos y en una línea. */
function ListaDias({ dias }: { dias: DiaPronostico[] }) {
  return (
    <div className="mt-3 flex flex-col">
      {dias.map((d, n) => {
        const i = ICONO[d.icon] ?? ICONO.sol_nube;
        const lluvia = lluviaDia(d);
        if (n < 2) {
          const hoy = n === 0;
          return (
            <div
              key={d.date}
              className={`grid items-center gap-3 px-3 ${hoy ? "grid-cols-[34px_minmax(0,1fr)_auto] rounded-xl bg-superficie py-3" : "grid-cols-[34px_minmax(0,1fr)_auto] py-2.5"}`}
            >
              <i.Icono
                size={hoy ? 34 : 26}
                strokeWidth={1.7}
                color={i.color}
                aria-label={i.nombre}
                className="justify-self-center"
              />
              <div className="min-w-0">
                <div
                  className={`font-semibold text-tinta ${hoy ? "text-[16px]" : "text-[14px]"}`}
                >
                  {d.name}
                </div>
                <div
                  className={`text-texto-2 ${hoy ? "text-[13.5px]" : "text-[13px]"}`}
                >
                  {d.text}
                </div>
                {lluvia ? (
                  <div className="text-[12.5px]">
                    <Lluvia texto={lluvia} />
                  </div>
                ) : null}
              </div>
              <span
                className={`whitespace-nowrap text-right tabular-nums text-texto-2 ${hoy ? "text-[16px]" : "text-[14px]"}`}
              >
                <b className={`text-tinta ${hoy ? "text-[24px]" : "text-[18px]"}`}>
                  {numero(d.tmax.med)}°
                </b>{" "}
                / {numero(d.tmin.med)}°
              </span>
            </div>
          );
        }
        return (
          <div
            key={d.date}
            title={d.text}
            className="grid grid-cols-[50px_18px_minmax(0,1fr)_auto] items-center gap-2 border-t border-separador px-3 py-1.5 text-[12.5px]"
          >
            <span className="whitespace-nowrap font-medium text-texto">
              {diaCorto(d.name)}
            </span>
            <i.Icono
              size={16}
              strokeWidth={1.9}
              color={i.color}
              aria-label={i.nombre}
            />
            <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 text-xs text-texto-2">
              {extrasDia(d).map((t) => (
                <span key={t}>{t}</span>
              ))}
              {lluvia ? <Lluvia texto={lluvia} /> : null}
            </span>
            <span className="whitespace-nowrap text-right tabular-nums text-texto-2">
              <b className="font-semibold text-tinta">{numero(d.tmax.med)}°</b>{" "}
              / {numero(d.tmin.med)}°
            </span>
          </div>
        );
      })}
    </div>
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
      color: tono("#475569"),
      valores: s.pronosticada,
    },
    ...(medido
      ? [
          {
            nombre: `Medido (${medido.site_name})`,
            color: tono("#dc2626"),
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
            className="h-[28px] min-w-0 flex-1 rounded-lg border border-linea bg-tarjeta px-2 text-[12.5px] text-tinta"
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
                color: tono("#64748b"),
                min: s.min,
                max: s.max,
              }
            : undefined
        }
        umbrales={umbralesVisibles(p.chart.thresholds, [
          ...s.pronosticada,
          ...s.min,
          ...s.max,
          ...s.medida,
        ]).map((v) => ({
          valor: v,
          etiqueta: etiquetaUmbral(v),
          color: colorUmbral(v),
        }))}
        alto={220}
        nota="Pronóstico de la zona: la línea es lo más probable y la franja va del modelo más frío al más caliente. Lo medido es del sitio, sobre lo que se había pronosticado."
      />
    </>
  );
}
