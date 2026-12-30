// Cuaderno del lote en su ficha (D-143): los eventos del más nuevo al más viejo, con filtro por tipo.
// Cada uno en una línea; lo anulado queda tachado con el motivo. Quien edita el campo carga, corrige
// y anula desde acá.
import { Ban, NotebookPen, Pencil, Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { Link } from "react-router";

import { BotonVer } from "@/componentes/Plegado";
import { Aviso, Boton, Cargando, Segmento, Tarjeta } from "@/componentes/ui";
import {
  anularEventoCuaderno,
  COLOR_TIPO,
  cuadernoLote,
  NOMBRE_TIPO_CUADERNO,
  resumenEvento,
  textoAvisoCarencia,
  textoCarencia,
  TIPOS_CUADERNO,
  type EventoCuaderno,
  type TipoCuaderno,
} from "@/datos/cuaderno";
import { useConsulta } from "@/datos/useConsulta";
import { tono } from "@/tema/tono";

const dmy = (f: string) => f.split("-").reverse().join("/");
const FILTROS = [{ valor: "todo" as const, texto: "Todo" }, ...TIPOS_CUADERNO.map((t) => ({ valor: t, texto: NOMBRE_TIPO_CUADERNO[t] }))];
const VISIBLES = 3;

export function CuadernoLote({ campo, lote, puedeEditar }: { campo: string; lote: string; puedeEditar: boolean }) {
  const c = useConsulta(useCallback(() => cuadernoLote(lote), [lote]));
  const [filtro, setFiltro] = useState<TipoCuaderno | "todo">("todo");
  const [todos, setTodos] = useState(false);
  const cargados = c.datos?.eventos ?? [];
  const eventos = cargados.filter((e) => filtro === "todo" || e.kind === filtro);
  // Plegado (D-193): cuántos hay de cada tipo y los últimos; el filtro y el resto, al abrir.
  const larga = cargados.length > VISIBLES + 1;
  const vistos = todos || !larga ? eventos : cargados.slice(0, VISIBLES);
  const cuenta = TIPOS_CUADERNO.map((t) => ({ t, n: cargados.filter((e) => e.kind === t && !e.voided_at).length })).filter((x) => x.n);
  return (
    <Tarjeta
      titulo="Cuaderno"
      icono={NotebookPen}
      guia="cuaderno"
      derecha={
        puedeEditar ? (
          <Link
            to={`/campo/${campo}/cuaderno/cargar?lote=${lote}`}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
          >
            <Plus size={14} aria-hidden />
            Cargar
          </Link>
        ) : null
      }
    >
      {larga && todos ? (
        <div className="mb-2 overflow-x-auto">
          <Segmento etiqueta="Tipo" opciones={FILTROS} valor={filtro} alCambiar={setFiltro} />
        </div>
      ) : null}
      {larga && !todos ? (
        <p className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-texto-2">
          {cuenta.map(({ t, n }) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: COLOR_TIPO[t] }} />
              {NOMBRE_TIPO_CUADERNO[t]}: <span className="font-medium text-tinta">{n}</span>
            </span>
          ))}
        </p>
      ) : null}
      <Aviso mensaje={c.error} />
      {c.cargando && !c.datos ? <Cargando /> : null}
      {c.datos && !c.error && !eventos.length ? (
        <p className="text-[13px] text-texto-2">
          {filtro === "todo"
            ? "Sin nada cargado: aplicaciones, fertilizaciones, labores, cosechas, daños y observaciones."
            : `Sin ${NOMBRE_TIPO_CUADERNO[filtro].toLowerCase()} cargada.`}
        </p>
      ) : null}
      {vistos.map((e) => (
        <FilaEvento key={e.id} e={e} campo={campo} lote={lote} puedeEditar={puedeEditar} alCambiar={c.actualizar} />
      ))}
      {larga ? (
        <BotonVer
          abierto={todos}
          alCambiar={(v) => {
            setTodos(v);
            setFiltro("todo");
          }}
          texto={`Ver las ${cargados.length} anotaciones`}
        />
      ) : null}
    </Tarjeta>
  );
}

function FilaEvento({
  e,
  campo,
  lote,
  puedeEditar,
  alCambiar,
}: {
  e: EventoCuaderno;
  campo: string;
  lote: string;
  puedeEditar: boolean;
  alCambiar: () => void;
}) {
  const anulado = !!e.voided_at;
  const [anulando, setAnulando] = useState(false);
  const extra = [
    e.kind === "aplicacion" ? textoCarencia(e.occurred_on, e.data.withholding_days as number | undefined) : null,
    e.created_by_name ? `Cargó ${e.created_by_name}` : null,
  ].filter(Boolean);
  return (
    <div className="grid grid-cols-[96px_86px_minmax(0,1fr)_auto] items-start gap-2.5 border-t border-separador py-2 text-[13px] first:border-t-0">
      <span className="font-medium" style={{ color: anulado ? tono("#94a3b8") : COLOR_TIPO[e.kind] }}>
        {NOMBRE_TIPO_CUADERNO[e.kind]}
      </span>
      <span className="text-texto-2">
        {dmy(e.occurred_on)}
        {e.occurred_time ? ` ${e.occurred_time.slice(0, 5)}` : ""}
      </span>
      <span className="min-w-0">
        <span className={`block truncate ${anulado ? "text-texto-3 line-through" : "text-tinta"}`}>{resumenEvento(e)}</span>
        {anulado ? (
          <span className="block text-xs text-texto-3">Anulado: {e.void_reason}</span>
        ) : extra.length ? (
          <span className="block text-xs text-texto-3">{extra.join(" · ")}</span>
        ) : null}
        {!anulado && e.withholding ? (
          <span className="block text-xs text-(--t-b45309)">
            {textoAvisoCarencia({ producto: e.withholding.product, aplicada: e.withholding.applied_on, desde: e.withholding.harvest_from })}
          </span>
        ) : null}
      </span>
      {puedeEditar && !anulado ? (
        <span className="flex items-center gap-0.5">
          <Link
            to={`/campo/${campo}/cuaderno/cargar?lote=${lote}&evento=${e.id}`}
            title="Corregir"
            aria-label="Corregir"
            className="flex h-7 w-7 items-center justify-center rounded-md text-texto-3 hover:bg-fondo hover:text-tinta"
          >
            <Pencil size={14} aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() => setAnulando(true)}
            title="Anular"
            aria-label="Anular"
            className="flex h-7 w-7 items-center justify-center rounded-md text-texto-3 hover:bg-fondo hover:text-error"
          >
            <Ban size={14} aria-hidden />
          </button>
        </span>
      ) : (
        <span />
      )}
      {anulando ? (
        <Anular
          id={e.id}
          alCerrar={() => setAnulando(false)}
          alAnular={() => {
            setAnulando(false);
            alCambiar();
          }}
        />
      ) : null}
    </div>
  );
}

/** Anular un evento mal cargado: queda tachado con el motivo. */
function Anular({ id, alAnular, alCerrar }: { id: string; alAnular: () => void; alCerrar: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  return (
    <form
      className="col-span-full flex flex-wrap items-center gap-2 pb-1"
      onSubmit={async (ev) => {
        ev.preventDefault();
        setTrabajando(true);
        const r = await anularEventoCuaderno(id, motivo);
        setTrabajando(false);
        if (!r.ok) return setError(r.mensaje);
        alAnular();
      }}
    >
      <input
        autoFocus
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        placeholder="Motivo (ej.: era de otro lote)"
        aria-label="Motivo"
        className="h-[32px] min-w-[220px] flex-1 rounded-lg border border-linea px-2.5 text-[13px] outline-none focus:ring-2 focus:ring-acento-oscuro"
      />
      <Boton type="submit" variante="secundario" cargando={trabajando} disabled={!motivo.trim()}>
        Anular
      </Boton>
      <Boton type="button" variante="texto" onClick={alCerrar}>
        Cancelar
      </Boton>
      {error ? <span className="w-full text-xs text-error">{error}</span> : null}
    </form>
  );
}
