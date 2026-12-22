// Resumen del campo por campaña (D-142, D-145): superficie, cultivos, edad de las plantaciones, riego,
// lotes con y sin sitio, y el agua, las aplicaciones y la cosecha cargadas en la campaña por lote. Cada lote entra con lo que tenía en
// esa campaña (forma, cultivo, riego), también los que ya terminaron. Se baja como planilla.
import { Download, NotebookPen } from "lucide-react";
import { useCallback, useState } from "react";
import { Link } from "react-router";

import { Aviso, Boton, Cargando, Tarjeta } from "@/componentes/ui";
import { mm, NOMBRE_METODO, textoHa, type MetodoRiego } from "@/datos/campos";
import { aguaPorUnidad, NOMBRE_TIPO_UNIDAD } from "@/datos/unidades";
import { NOMBRE_TIPO_CUBIERTA, type TipoCubierta } from "@/datos/cubierta";
import { csvResumen, RANGO_EDAD, resumenCampo, textoTotales, type Grupo, type LoteDelResumen } from "@/datos/lotes";
import { useConsulta } from "@/datos/useConsulta";

/** "12.000 kg · 8.000 kg/ha"; sin cosecha, una raya. */
function textoCosecha(n: LoteDelResumen["notebook"]): string {
  if (!n?.harvests) return "—";
  if (n.harvest_kg == null) return `${n.harvests} sin kg`;
  const kg = `${Math.round(n.harvest_kg).toLocaleString("es-AR")} kg`;
  return n.harvest_kg_ha != null ? `${kg} · ${Math.round(n.harvest_kg_ha).toLocaleString("es-AR")} kg/ha` : kg;
}

const metodo = (m: string | null) => (m ? (NOMBRE_METODO[m as MetodoRiego] ?? m) : "Sin riego cargado");

function Tabla({ titulo, filas }: { titulo: string; filas: (Grupo & { nombre: string })[] }) {
  if (!filas.length) return null;
  return (
    <div className="min-w-[200px] flex-1">
      <p className="mb-1 text-xs font-bold tracking-wider text-texto uppercase">{titulo}</p>
      {filas.map((f) => (
        <div key={f.nombre} className="flex items-center gap-2 border-t border-separador py-1 text-[13px] first:border-t-0">
          <span className="min-w-0 flex-1 truncate text-tinta">{f.nombre}</span>
          <span className="text-xs text-texto-3">{f.plots === 1 ? "1 lote" : `${f.plots} lotes`}</span>
          <span className="w-[72px] text-right font-medium text-tinta">{textoHa(f.area_ha)}</span>
        </div>
      ))}
    </div>
  );
}

export function ResumenCampo({ campo, nombre }: { campo: string; nombre: string }) {
  const [fecha, setFecha] = useState<string | null>(null);
  const c = useConsulta(useCallback(() => resumenCampo(campo, fecha), [campo, fecha]));
  const r = c.datos?.resumen ?? null;

  function bajar() {
    if (!r) return;
    const blob = new Blob([csvResumen(r, NOMBRE_METODO, NOMBRE_TIPO_CUBIERTA)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${nombre} - campaña ${r.season.label.replace("/", "-")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <Tarjeta
      titulo="Resumen de la campaña"
      derecha={
        r ? (
          <span className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Campaña"
              value={r.season.start}
              onChange={(e) => setFecha(e.target.value)}
              className="h-[30px] rounded-lg border border-linea bg-white px-2 text-[13px] text-tinta outline-none focus:ring-2 focus:ring-acento-oscuro"
            >
              {r.seasons.map((s) => (
                <option key={s.start} value={s.start}>
                  Campaña {s.label}
                </option>
              ))}
            </select>
            <Boton type="button" variante="secundario" icono={Download} disabled={!r.plots.length} onClick={bajar}>
              Planilla
            </Boton>
            <Link
              to={`/campo/${campo}/cuaderno`}
              className="inline-flex h-[30px] items-center gap-1.5 rounded-lg border border-linea bg-white px-2.5 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
            >
              <NotebookPen size={14} aria-hidden />
              Cuaderno
            </Link>
          </span>
        ) : null
      }
    >
      <Aviso mensaje={c.error} />
      {c.cargando && !r ? <Cargando /> : null}
      {r && !r.plots.length ? <p className="text-[13px] text-texto-2">No hay lotes en esta campaña.</p> : null}
      {r && r.plots.length ? (
        <div className="flex flex-col gap-4">
          <p className="text-[13px] text-texto-2">{textoTotales(r.totals)}</p>
          <div className="flex flex-wrap gap-5">
            <Tabla titulo="Cultivo" filas={r.by_crop.map((g) => ({ ...g, nombre: g.crop_name ?? "Sin cultivo" }))} />
            <Tabla titulo="Riego" filas={r.by_irrigation.map((g) => ({ ...g, nombre: metodo(g.method) }))} />
            {r.by_cover?.length ? (
              <Tabla
                titulo="Bajo cubierta"
                filas={r.by_cover.map((g) => ({ ...g, nombre: NOMBRE_TIPO_CUBIERTA[g.kind as TipoCubierta] ?? g.kind }))}
              />
            ) : null}
            <Tabla titulo="Edad de la plantación" filas={r.by_age.map((g) => ({ ...g, nombre: RANGO_EDAD[g.range] }))} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead>
                <tr className="text-xs text-texto-3">
                  <th className="py-1.5 pr-2 font-medium">Lote</th>
                  <th className="py-1.5 pr-2 font-medium">Cultivo</th>
                  <th className="py-1.5 pr-2 text-right font-medium">Edad</th>
                  <th className="py-1.5 pr-2 text-right font-medium">Superficie</th>
                  <th className="py-1.5 pr-2 font-medium">Riego</th>
                  <th className="py-1.5 pr-2 text-right font-medium">Riegos</th>
                  <th className="py-1.5 pr-2 text-right font-medium">Lluvia</th>
                  <th className="py-1.5 pr-2 text-right font-medium">Aplic.</th>
                  <th className="py-1.5 pr-2 text-right font-medium">Cosecha</th>
                </tr>
              </thead>
              <tbody>
                {r.plots.map((l) => (
                  <tr key={l.id} className="border-t border-separador">
                    <td className="py-1.5 pr-2">
                      <Link to={`/campo/${campo}/lote/${l.id}`} className="font-medium text-tinta no-underline hover:underline">
                        {l.name}
                      </Link>
                      {l.ended_on ? <span className="ml-1.5 text-xs text-texto-3">terminó {l.ended_on.split("-").reverse().join("/")}</span> : null}
                      {l.has_site ? <span className="ml-1.5 text-xs text-[#047857]">con sitio</span> : null}
                    </td>
                    <td className="py-1.5 pr-2 text-texto-2">{[l.crop_name, l.variety].filter(Boolean).join(" ") || "—"}</td>
                    <td className="py-1.5 pr-2 text-right text-texto-2">{l.age_years != null ? `${l.age_years} años` : "—"}</td>
                    <td className="py-1.5 pr-2 text-right text-tinta">{textoHa(l.area_ha)}</td>
                    <td className="py-1.5 pr-2 text-texto-2">{l.irrigation_method ? metodo(l.irrigation_method) : "—"}</td>
                    <td className="py-1.5 pr-2 text-right text-texto-2">
                      {l.water.irrigations ? `${l.water.irrigations} · ${mm(l.water.irrigation_mm, 0)}` : "—"}
                    </td>
                    <td className="py-1.5 pr-2 text-right text-texto-2">{l.water.rain_mm != null ? mm(l.water.rain_mm, 0) : "—"}</td>
                    <td className="py-1.5 pr-2 text-right text-texto-2">{l.notebook?.applications || "—"}</td>
                    <td className="py-1.5 pr-2 text-right text-texto-2" title={l.notebook?.harvests_without_kg ? "Hay cosechas en bins o cajas sin kg por unidad" : undefined}>
                      {textoCosecha(l.notebook)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <AguaPorUnidad campo={campo} inicio={r.season.start} />
          <p className="text-xs text-texto-3">
            Campaña del {r.season.start.split("-").reverse().join("/")} al{" "}
            {new Date(new Date(`${r.season.end}T12:00:00`).getTime() - 86400e3).toISOString().slice(0, 10).split("-").reverse().join("/")}. Cada lote,
            con su forma, cultivo y riego al {r.season.reference_date.split("-").reverse().join("/")} (o al día antes de terminar).
            {r.by_cover?.length ? " La cubierta es la última que tuvo en la campaña, aunque ya se haya sacado." : ""} La edad
            cuenta desde el año de implantación hasta el inicio de la campaña. El mes de inicio se cambia en Editar.
          </p>
        </div>
      ) : null}
    </Tarjeta>
  );
}

/** Riego de la campaña por unidad (D-147); no aparece si el campo no tiene unidades. */
function AguaPorUnidad({ campo, inicio }: { campo: string; inicio: string }) {
  const c = useConsulta(useCallback(() => aguaPorUnidad(campo, inicio), [campo, inicio]));
  const filas = c.datos?.datos ?? [];
  if (!filas.length) return c.datos?.error ? <Aviso mensaje={c.datos.error} /> : null;
  return (
    <div>
      <p className="mb-1 flex items-center justify-between text-xs font-bold tracking-wider text-texto uppercase">
        Agua por unidad de riego
        <Link to={`/campo/${campo}/unidades`} className="font-medium tracking-normal text-acento-oscuro normal-case no-underline hover:underline">
          Unidades
        </Link>
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-[13px]">
          <thead>
            <tr className="text-xs text-texto-3">
              <th className="py-1.5 pr-2 font-medium">Unidad</th>
              <th className="py-1.5 pr-2 text-right font-medium">Superficie</th>
              <th className="py-1.5 pr-2 text-right font-medium">Riegos</th>
              <th className="py-1.5 pr-2 text-right font-medium">m³</th>
              <th className="py-1.5 pr-2 text-right font-medium">mm</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((u) => (
              <tr key={u.id} className="border-t border-separador">
                <td className={`py-1.5 pr-2 ${u.archived ? "text-texto-3" : "text-tinta"}`}>
                  {u.name}
                  <span className="ml-1.5 text-xs text-texto-3">{NOMBRE_TIPO_UNIDAD[u.kind]}{u.archived ? " · archivada" : ""}</span>
                </td>
                <td className="py-1.5 pr-2 text-right text-texto-2">{textoHa(u.area_ha)}</td>
                <td className="py-1.5 pr-2 text-right text-texto-2">{u.irrigations || "—"}</td>
                <td className="py-1.5 pr-2 text-right text-texto-2">
                  {u.volume_m3 != null ? Math.round(u.volume_m3).toLocaleString("es-AR") : "—"}
                </td>
                <td className="py-1.5 pr-2 text-right text-tinta">{u.mm != null ? mm(u.mm, 0) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
