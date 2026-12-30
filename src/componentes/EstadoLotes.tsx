// Estado del campo por capas (D-165): botones de capa, leyenda del mapa, tarjetas de lote ordenadas por
// atención y la tabla de lotes (ordenable y descargable). Los datos llegan de establishment_status.
import { ArrowDown, ArrowUp, CircleAlert, Download, OctagonAlert, TrendingDown, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";

import { BotonVer } from "@/componentes/Plegado";
import { usePreferencia } from "@/componentes/SelectorDato";
import { Segmento } from "@/componentes/ui";
import {
  CAPA_INICIAL,
  CAPAS,
  COLOR_NIVEL,
  COLUMNAS_TABLA,
  colorLote,
  csvTabla,
  datosTarjeta,
  filasTabla,
  colorQuieto,
  conteoCapa,
  leyendaCapa,
  ordenarPorAtencion,
  ordenarTabla,
  type CapaLote,
  type EstadoLote,
  type FilaTabla,
  type Nivel,
} from "@/datos/estadoCampo";
import { tono } from "@/tema/tono";

/** Capa elegida, recordada en este navegador (como el dato del mapa, D-96). */
export function useCapaLote(): [CapaLote, (c: CapaLote) => void] {
  return usePreferencia<CapaLote>("campo.capa", CAPA_INICIAL);
}

export function SelectorCapa({ capa, alCambiar }: { capa: CapaLote; alCambiar: (c: CapaLote) => void }) {
  return (
    <div data-guia="capas" className="flex flex-wrap items-center gap-2">
      <span className="text-[12.5px] text-texto-3">Lotes:</span>
      <Segmento etiqueta="Capa de los lotes" opciones={CAPAS} valor={capa} alCambiar={alCambiar} />
    </div>
  );
}

export function LeyendaCapa({ capa, lotes }: { capa: CapaLote; lotes: EstadoLote[] }) {
  // En Cultivo, "Sin cultivo cargado" solo si hay alguno: el mapa puede estar mostrando un solo cultivo.
  const items = leyendaCapa(capa, lotes).filter((i) => capa !== "cultivo" || lotes.some((l) => colorLote(l, capa) === i.color));
  return (
    <div data-guia="leyenda" className="pointer-events-auto rounded-lg bg-tarjeta/95 px-2.5 py-2 text-[11.5px] text-texto-2 shadow">
      {items.map((i) => (
        <div key={i.texto} className="flex items-center gap-1.5 leading-5">
          <span aria-hidden className="inline-block h-2.5 w-3.5 rounded-sm border" style={colorQuieto(i.color, capa) ? { background: tono("#ffffff"), borderColor: "#a3b18f" } : { background: i.color, borderColor: i.color === tono("#e0f2fe") ? "#38bdf8" : i.color }} />
          {i.texto}
        </div>
      ))}
      {capa === "agua" ? <div className="mt-1 leading-4 text-texto-3">Borde punteado: sitios muy distintos</div> : null}
    </div>
  );
}

/** Ícono además del color para grave y aviso (F8: no depender solo de rojo y verde). */
export function IconoNivel({ nivel }: { nivel: Nivel }) {
  const c = COLOR_NIVEL[nivel];
  if (nivel === "grave") return <OctagonAlert size={15} strokeWidth={2} color={c.texto} aria-label={c.nombre} />;
  if (nivel === "aviso") return <CircleAlert size={15} strokeWidth={2} color={c.texto} aria-label={c.nombre} />;
  return <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c.relleno }} />;
}

export function TarjetasLotes({ campo, lotes, capa }: { campo: string; lotes: EstadoLote[]; capa: CapaLote }) {
  const orden = useMemo(() => ordenarPorAtencion(lotes), [lotes]);
  const [abierto, setAbierto] = useState(false);
  // Muchos lotes: el resumen por estado y los que piden atención; el resto, con el botón (D-193).
  const larga = orden.length > MAX_TARJETAS + 1;
  const conAviso = orden.filter((l) => ["grave", "aviso"].includes(l.layers.avisos.level));
  const vistos = larga && !abierto ? conAviso.slice(0, MAX_TARJETAS) : orden;
  return (
    <div data-guia="tarjetas-lotes" className="flex flex-col">
      {larga ? <ResumenLotes capa={capa} lotes={lotes} /> : null}
      {vistos.map((l) => {
        const c = l.layers[capa];
        const fondo = l.layers.avisos.level;
        const tendencia = capa === "agua" ? l.water.trend : null;
        return (
          <Link
            key={l.id}
            to={`/campo/${campo}/lote/${l.id}`}
            className="flex items-start gap-2.5 border-t border-separador py-2.5 text-inherit no-underline first:border-t-0 hover:bg-(--t-fafbfc)"
          >
            <span aria-hidden className="mt-1 h-8 w-1.5 shrink-0 rounded-full" style={{ background: colorLote(l, capa) }} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-[13.5px] font-medium text-tinta">{l.name}</span>
                {fondo === "grave" || fondo === "aviso" ? <IconoNivel nivel={fondo} /> : null}
                {tendencia === "secando" ? <TrendingDown size={14} className="text-texto-3" aria-label="Secando" /> : null}
                {tendencia === "mojando" ? <TrendingUp size={14} className="text-texto-3" aria-label="Mojando" /> : null}
              </span>
              <span className="text-[12.5px]" style={{ color: COLOR_NIVEL[c.level].texto }}>
                {c.reason}
              </span>
              {datosTarjeta(l, capa).length ? (
                <span className="truncate text-xs text-texto-3">{datosTarjeta(l, capa).join(" · ")}</span>
              ) : null}
            </span>
          </Link>
        );
      })}
      {larga ? <BotonVer abierto={abierto} alCambiar={setAbierto} texto={`Ver los ${orden.length} lotes`} /> : null}
    </div>
  );
}

const MAX_TARJETAS = 5;

/** Barra con la parte de los lotes en cada estado de la capa elegida, y cuántos son. */
function ResumenLotes({ capa, lotes }: { capa: CapaLote; lotes: EstadoLote[] }) {
  const partes = conteoCapa(capa, lotes);
  return (
    <div className="mb-1">
      <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {partes.map((p) => (
          <span key={p.texto} title={`${p.texto}: ${p.n}`} style={{ flexGrow: p.n, background: p.color }} />
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-texto-2">
        {partes.map((p) => (
          <span key={p.texto} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            {p.texto}: <span className="font-medium text-tinta">{p.n}</span>
          </span>
        ))}
      </p>
    </div>
  );
}

function bajar(texto: string, nombre: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + texto], { type: "text/csv;charset=utf-8" }));
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(a.href);
}

const num = (v: number | null, dec = 0) => (v == null ? "—" : (Math.round(v * 10 ** dec) / 10 ** dec).toString().replace(".", ","));

export function TablaLotes({ lotes, nombreCampo }: { lotes: EstadoLote[]; nombreCampo: string }) {
  const [orden, setOrden] = useState<{ clave: keyof FilaTabla; asc: boolean } | null>(null);
  const filas = useMemo(() => {
    const f = filasTabla(lotes);
    return orden ? ordenarTabla(f, orden.clave, orden.asc) : f;
  }, [lotes, orden]);
  // Los días hasta el umbral llegan con el bloque 3 de la base: sin él, la columna no se muestra.
  const conDias = lotes.some((l) => l.water.days_to_threshold !== undefined);
  const columnas = conDias ? COLUMNAS_TABLA : COLUMNAS_TABLA.filter((c) => c.clave !== "diasUmbral");
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => bajar(csvTabla(filas), `${nombreCampo} - lotes ${new Date().toISOString().slice(0, 10)}.csv`)}
          className="inline-flex h-[30px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-2.5 text-[12.5px] font-medium text-texto-2 hover:bg-fondo hover:text-tinta"
        >
          <Download size={14} aria-hidden />
          Descargar CSV
        </button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-linea bg-tarjeta">
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            <tr>
              {columnas.map((c) => {
                const activa = orden?.clave === c.clave;
                return (
                  <th key={c.clave} className={`border-b border-linea px-2.5 py-2 font-semibold text-texto-2 ${c.numero ? "text-right" : "text-left"}`}>
                    <button
                      type="button"
                      onClick={() => setOrden({ clave: c.clave, asc: activa ? !orden!.asc : true })}
                      className="inline-flex items-center gap-1 hover:text-tinta"
                    >
                      {c.texto}
                      {activa ? orden!.asc ? <ArrowUp size={12} aria-label="ascendente" /> : <ArrowDown size={12} aria-label="descendente" /> : null}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.lote} className="border-t border-separador">
                <td className="px-2.5 py-1.5 font-medium text-tinta">{f.lote}</td>
                <td className="px-2.5 py-1.5">{f.cultivo}</td>
                <td className="px-2.5 py-1.5 text-right font-mono">{num(f.agua)}</td>
                <td className="px-2.5 py-1.5 text-right font-mono">{num(f.umbral)}</td>
                {conDias ? (
                  <td className="px-2.5 py-1.5 text-right font-mono" title={f.textoUmbral ?? undefined}>
                    {f.diasUmbral != null && f.textoUmbral?.startsWith("Más de") ? `> ${f.diasUmbral - 1}` : num(f.diasUmbral)}
                  </td>
                ) : null}
                <td className="px-2.5 py-1.5 text-right font-mono">{num(f.diasRiego)}</td>
                <td className="px-2.5 py-1.5 text-right font-mono">{num(f.lamina7, 1)}</td>
                <td className="px-2.5 py-1.5 text-right font-mono">{num(f.minima, 1)}</td>
                <td className="px-2.5 py-1.5">{f.fenologia ?? "—"}</td>
                <td className="px-2.5 py-1.5">{f.carencia ?? "—"}</td>
                <td className="px-2.5 py-1.5">{f.avisos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
