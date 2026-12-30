// Resumen del campo por campaña (D-142, D-145): superficie, cultivos (en un anillo), edad de las plantaciones, riego,
// lotes con y sin sitio, y el agua, las aplicaciones y la cosecha cargadas en la campaña por lote. Cada lote entra con lo que tenía en
// esa campaña (forma, cultivo, riego), también los que ya terminaron. Se baja como planilla.
import { ChartPie, Download, NotebookPen } from "lucide-react";
import { useCallback, useState } from "react";
import { Link } from "react-router";

import { AnilloCultivos } from "@/componentes/AnilloCultivos";
import { BotonVer } from "@/componentes/Plegado";
import { Aviso, Boton, Cargando, Tarjeta } from "@/componentes/ui";
import { mm, NOMBRE_METODO, textoHa, type MetodoRiego } from "@/datos/campos";
import { elegirCultivo, type CultivoElegido } from "@/datos/anillo";
import { aguaPorUnidad, NOMBRE_TIPO_UNIDAD } from "@/datos/unidades";
import { NOMBRE_TIPO_CUBIERTA, type TipoCubierta } from "@/datos/cubierta";
import { csvResumen, RANGO_EDAD, resumenCampo, textoTotales, type Grupo, type LoteDelResumen } from "@/datos/lotes";
import { lluviaComun } from "@/datos/lluvia";
import { fechaArgHoy } from "@/datos/riego";
import { useConsulta } from "@/datos/useConsulta";

/** "12.000 kg · 8.000 kg/ha"; sin cosecha, una raya. */
function textoCosecha(n: LoteDelResumen["notebook"]): string {
  if (!n?.harvests) return "—";
  if (n.harvest_kg == null) return `${n.harvests} sin kg`;
  const kg = `${Math.round(n.harvest_kg).toLocaleString("es-AR")} kg`;
  return n.harvest_kg_ha != null ? `${kg} · ${Math.round(n.harvest_kg_ha).toLocaleString("es-AR")} kg/ha` : kg;
}

const dmy = (f: string) => f.split("-").reverse().join("/");
const diaAntes = (f: string) => new Date(Date.parse(f) - 86400e3).toISOString().slice(0, 10);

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

export function ResumenCampo({ campo, nombre, cultivo, alElegirCultivo }: {
  campo: string;
  nombre: string;
  /** El cultivo elegido en el anillo: el mapa del campo muestra solo sus lotes. */
  cultivo: CultivoElegido | null;
  alElegirCultivo: (c: CultivoElegido | null) => void;
}) {
  const [fecha, setFecha] = useState<string | null>(null);
  const c = useConsulta(useCallback(() => resumenCampo(campo, fecha), [campo, fecha]));
  const r = c.datos?.resumen ?? null;
  // La tabla por lote, plegada si es larga (D-193). La lluvia del campo se dice una vez, con su período; la
  // columna aparece solo si algún lote tuvo otra.
  const [verLotes, setVerLotes] = useState(false);
  const larga = (r?.plots.length ?? 0) > 6;
  const comun = r ? lluviaComun(r.plots) : null;
  const conLluvia = !!r?.plots.some((l) => l.water.rain_mm && l.water.rain_mm !== comun);
  const hoy = fechaArgHoy();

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
      icono={ChartPie}
      derecha={
        r ? (
          <span className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Campaña"
              value={r.season.start}
              onChange={(e) => {
                setFecha(e.target.value);
                alElegirCultivo(null); // los lotes elegidos eran de la otra campaña
              }}
              className="h-[30px] rounded-lg border border-linea bg-tarjeta px-2 text-[13px] text-tinta outline-none focus:ring-2 focus:ring-acento-oscuro"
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
              className="inline-flex h-[30px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-2.5 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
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
          <div className="text-[13px] text-texto-2">
            <p>{textoTotales(r.totals)}</p>
            {comun != null ? (
              <p>
                Lluvia del {dmy(r.season.start)} al {dmy(hoy < r.season.end ? hoy : diaAntes(r.season.end))}:{" "}
                <span className="font-medium text-tinta">{mm(comun, 0)}</span>
                {conLluvia ? ", salvo los lotes con otro valor en la tabla." : "."}
              </p>
            ) : null}
          </div>
          <AnilloCultivos
            cultivos={r.by_crop}
            elegido={cultivo?.clave ?? null}
            alElegir={(clave) => alElegirCultivo(clave ? elegirCultivo(clave, r.plots, hoy < r.season.end ? null : r.season.label) : null)}
          />
          <div className="flex flex-wrap gap-5">
            <Tabla titulo="Riego" filas={r.by_irrigation.map((g) => ({ ...g, nombre: metodo(g.method) }))} />
            {r.by_cover?.length ? (
              <Tabla
                titulo="Bajo cubierta"
                filas={r.by_cover.map((g) => ({ ...g, nombre: NOMBRE_TIPO_CUBIERTA[g.kind as TipoCubierta] ?? g.kind }))}
              />
            ) : null}
            <Tabla titulo="Edad de la plantación" filas={r.by_age.map((g) => ({ ...g, nombre: RANGO_EDAD[g.range] }))} />
          </div>
          {!larga || verLotes ? (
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
                  {conLluvia ? <th className="py-1.5 pr-2 text-right font-medium">Lluvia</th> : null}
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
                      {l.has_site ? <span className="ml-1.5 text-xs text-(--t-047857)">con sitio</span> : null}
                    </td>
                    <td className="py-1.5 pr-2 text-texto-2">{[l.crop_name, l.variety].filter(Boolean).join(" ") || "—"}</td>
                    <td className="py-1.5 pr-2 text-right text-texto-2">{l.age_years != null ? `${l.age_years} años` : "—"}</td>
                    <td className="py-1.5 pr-2 text-right text-tinta">{textoHa(l.area_ha)}</td>
                    <td className="py-1.5 pr-2 text-texto-2">{l.irrigation_method ? metodo(l.irrigation_method) : "—"}</td>
                    <td className="py-1.5 pr-2 text-right text-texto-2">
                      {l.water.irrigations ? `${l.water.irrigations} · ${mm(l.water.irrigation_mm, 0)}` : "—"}
                    </td>
                    {conLluvia ? (
                      <td className="py-1.5 pr-2 text-right text-texto-2">
                        {l.water.rain_mm == null ? "—" : l.water.rain_mm === comun ? <span className="text-texto-3">la del campo</span> : mm(l.water.rain_mm, 0)}
                      </td>
                    ) : null}
                    <td className="py-1.5 pr-2 text-right text-texto-2">{l.notebook?.applications || "—"}</td>
                    <td className="py-1.5 pr-2 text-right text-texto-2" title={l.notebook?.harvests_without_kg ? "Hay cosechas en bins o cajas sin kg por unidad" : undefined}>
                      {textoCosecha(l.notebook)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          ) : null}
          {larga ? (
            <div className="-mt-3">
              <BotonVer abierto={verLotes} alCambiar={setVerLotes} texto={`Ver los ${r.plots.length} lotes`} />
            </div>
          ) : null}
          <AguaPorUnidad campo={campo} inicio={r.season.start} />
          <p className="text-xs text-texto-3">
            Campaña del {dmy(r.season.start)} al {dmy(diaAntes(r.season.end))}. Cada lote,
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
