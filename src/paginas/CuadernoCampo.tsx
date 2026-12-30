// Cuaderno del campo (D-143): todo lo cargado en los cuadernos de sus lotes en una campaña, con
// filtros por tipo y por lote, y las planillas para bajar: el registro de aplicaciones (lo que piden
// las BPA, sección 4 de la propuesta de lotes) y el cuaderno completo.
import { Download, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";

import { Barra, Contenido } from "@/componentes/Marco";
import { Aviso, Boton, Cargando, Segmento, Tarjeta, Titulo } from "@/componentes/ui";
import {
  COLOR_TIPO,
  csvAplicaciones,
  csvCuaderno,
  cuadernoCampo,
  NOMBRE_TIPO_CUADERNO,
  resumenEvento,
  TIPOS_CUADERNO,
  type TipoCuaderno,
} from "@/datos/cuaderno";
import { detalleCampo } from "@/datos/campos";
import { resumenCampo } from "@/datos/lotes";
import { useConsulta } from "@/datos/useConsulta";
import { tono } from "@/tema/tono";

const dmy = (f: string) => f.split("-").reverse().join("/");
const diaAntes = (f: string) => new Date(Date.parse(`${f}T12:00:00Z`) - 86400e3).toISOString().slice(0, 10);
const FILTROS = [{ valor: "todo" as const, texto: "Todo" }, ...TIPOS_CUADERNO.map((t) => ({ valor: t, texto: NOMBRE_TIPO_CUADERNO[t] }))];

function bajar(texto: string, nombre: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function CuadernoCampo() {
  const { id = "" } = useParams();
  const [campana, setCampana] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoCuaderno | "todo">("todo");
  const [lote, setLote] = useState("");
  const c = useConsulta(
    useCallback(async () => {
      const [d, r] = await Promise.all([detalleCampo(id), resumenCampo(id, campana)]);
      const s = r.resumen?.season;
      const n = s ? await cuadernoCampo(id, s.start, s.end) : { eventos: [], error: null };
      return { campo: d.campo, resumen: r.resumen, eventos: n.eventos, error: d.error ?? r.error ?? n.error };
    }, [id, campana]),
  );
  const k = c.datos?.campo ?? null;
  const r = c.datos?.resumen ?? null;
  const todos = c.datos?.eventos ?? [];
  const lotes = [...new Map(todos.map((e) => [e.plot_id, e.plot_name ?? ""])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const eventos = todos.filter((e) => (tipo === "todo" || e.kind === tipo) && (!lote || e.plot_id === lote));
  const titulo = `${k?.name ?? "Campo"}, campaña ${r?.season.label ?? ""}`;
  const archivo = (que: string) => `${que} ${k?.name ?? "campo"} ${r?.season.label.replace("/", "-") ?? ""}.csv`;
  return (
    <>
      <Barra
        migas={[
          { texto: "Inicio", a: "/" },
          { texto: k?.name ?? "Campo", a: `/campo/${id}` },
          { texto: "Cuaderno" },
        ]}
      >
        {k?.can_edit && k.plots.length ? (
          <Link
            to={`/campo/${id}/cuaderno/cargar`}
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-boton bg-boton px-3 text-[13px] font-medium text-white no-underline hover:bg-boton-2"
          >
            <Plus size={15} strokeWidth={1.9} aria-hidden />
            Cargar
          </Link>
        ) : null}
      </Barra>
      <Contenido>
        <Aviso mensaje={c.error} />
        {c.cargando && !c.datos ? <Cargando texto="Leyendo el cuaderno…" /> : null}
        {k && r ? (
          <>
            <Titulo
              titulo="Cuaderno del campo"
              datos={<span>{`${k.name} · campaña ${r.season.label}, del ${dmy(r.season.start)} al ${dmy(diaAntes(r.season.end))}`}</span>}
              acciones={
                r.seasons.length > 1 ? (
                  <select
                    aria-label="Campaña"
                    value={r.season.start}
                    onChange={(e) => setCampana(e.target.value)}
                    className="h-[34px] rounded-lg border border-linea bg-tarjeta px-2 text-[13px] text-tinta"
                  >
                    {r.seasons.map((s) => (
                      <option key={s.start} value={s.start}>
                        Campaña {s.label}
                      </option>
                    ))}
                  </select>
                ) : null
              }
            />
            <Tarjeta
              titulo={`${eventos.length} ${eventos.length === 1 ? "registro" : "registros"}`}
              derecha={
                <span className="flex flex-wrap gap-2">
                  <Boton
                    type="button"
                    variante="secundario"
                    icono={Download}
                    disabled={!todos.some((e) => e.kind === "aplicacion" && !e.voided_at)}
                    onClick={() => bajar(csvAplicaciones(todos, `Registro de aplicaciones: ${titulo}`), archivo("Aplicaciones"))}
                  >
                    Planilla de aplicaciones
                  </Boton>
                  <Boton
                    type="button"
                    variante="secundario"
                    icono={Download}
                    disabled={!todos.length}
                    onClick={() => bajar(csvCuaderno(todos, `Cuaderno: ${titulo}`), archivo("Cuaderno"))}
                  >
                    Todo
                  </Boton>
                </span>
              }
            >
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <div className="overflow-x-auto">
                  <Segmento etiqueta="Tipo" opciones={FILTROS} valor={tipo} alCambiar={setTipo} />
                </div>
                {lotes.length > 1 ? (
                  <select
                    aria-label="Lote"
                    value={lote}
                    onChange={(e) => setLote(e.target.value)}
                    className="h-[30px] rounded-lg border border-linea bg-tarjeta px-2 text-[13px] text-tinta"
                  >
                    <option value="">Todos los lotes</option>
                    {lotes.map(([lid, nombre]) => (
                      <option key={lid} value={lid}>
                        {nombre}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
              {!eventos.length ? (
                <p className="text-[13px] text-texto-2">Nada cargado en esta campaña{tipo === "todo" && !lote ? "" : " con ese filtro"}.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-[13px]">
                    <thead>
                      <tr className="text-xs text-texto-3">
                        <th className="py-1.5 pr-3 font-medium">Fecha</th>
                        <th className="py-1.5 pr-3 font-medium">Lote</th>
                        <th className="py-1.5 pr-3 font-medium">Tipo</th>
                        <th className="py-1.5 pr-3 font-medium">Detalle</th>
                        <th className="py-1.5 font-medium">Cultivo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {eventos.map((e) => {
                        const anulado = !!e.voided_at;
                        return (
                          <tr key={e.id} className="border-t border-separador align-top">
                            <td className="py-2 pr-3 whitespace-nowrap text-texto-2">{dmy(e.occurred_on)}</td>
                            <td className="py-2 pr-3">
                              <Link to={`/campo/${id}/lote/${e.plot_id}`} className="text-tinta no-underline hover:underline">
                                {e.plot_name}
                              </Link>
                            </td>
                            <td className="py-2 pr-3 font-medium" style={{ color: anulado ? tono("#94a3b8") : COLOR_TIPO[e.kind] }}>
                              {NOMBRE_TIPO_CUADERNO[e.kind]}
                            </td>
                            <td className={`py-2 pr-3 ${anulado ? "text-texto-3 line-through" : "text-tinta"}`}>
                              {resumenEvento(e)}
                              {anulado ? <span className="block text-xs no-underline">Anulado: {e.void_reason}</span> : null}
                            </td>
                            <td className="py-2 text-texto-2">{e.crop_name ?? "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Tarjeta>
          </>
        ) : null}
      </Contenido>
    </>
  );
}
