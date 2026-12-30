// Historia de un lote vigente (D-145): de dónde viene (división o unión) y qué se puede hacer con él
// cuando cambia en el campo: dividirlo, terminarlo con fecha (se arrancó, se dejó de usar) o deshacer
// la división o unión de la que nació si se cargó por error. Archivar queda para lo cargado por
// error (D-45); un lote que existió y dejó de existir se termina.
import { Flag, History, Scissors, Undo2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { Aviso, Boton, Campo, Tarjeta } from "@/componentes/ui";
import type { Lote } from "@/datos/campos";
import { deshacerCambio, finalizarLote, textoOrigen, type Linaje } from "@/datos/lotes";
import { fechaArgHoy } from "@/datos/riego";

export function HistoriaLote({ campo, lote, puedeEditar }: { campo: string; lote: Lote; puedeEditar: boolean }) {
  const navegar = useNavigate();
  const [terminando, setTerminando] = useState(false);
  const [fecha, setFecha] = useState(fechaArgHoy());
  const [motivo, setMotivo] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const origen = textoOrigen(lote.origin);

  async function terminar() {
    setError(null);
    setTrabajando(true);
    const r = await finalizarLote(lote.id, fecha, motivo);
    setTrabajando(false);
    if (!r.ok) return setError(r.mensaje);
    navegar(`/campo/${campo}`);
  }

  async function deshacer() {
    setError(null);
    if (!window.confirm(`Se borran ${lote.name} y los otros lotes que salieron del mismo cambio, y vuelven los lotes de antes. ¿Seguir?`))
      return;
    setTrabajando(true);
    const r = await deshacerCambio(lote.id);
    setTrabajando(false);
    if (!r.ok) return setError(r.mensaje);
    navegar(r.restaurados.length === 1 ? `/campo/${campo}/lote/${r.restaurados[0]}` : `/campo/${campo}`);
  }

  if (!puedeEditar && !origen) return null;
  return (
    <Tarjeta titulo="Historia del lote" icono={History}>
      {origen ? (
        <p className="text-[13px] text-texto-2">
          Viene de la {lote.origin[0]!.kind === "division" ? "división" : "unión"} de <EnlacesLotes campo={campo} lotes={lote.origin} /> (
          {lote.origin[0]!.on_date.split("-").reverse().join("/")}).
        </p>
      ) : (
        <p className="text-[13px] text-texto-2">
          Si el lote cambia en el campo, se registra con fecha y lo anterior queda en las campañas pasadas.
        </p>
      )}
      {puedeEditar ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            to={`/campo/${campo}/lote/${lote.id}/dividir`}
            className="inline-flex h-[32px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
          >
            <Scissors size={14} strokeWidth={1.9} aria-hidden />
            Dividir
          </Link>
          <Boton type="button" variante="secundario" icono={Flag} onClick={() => setTerminando((x) => !x)}>
            Terminar el lote
          </Boton>
          {lote.origin.length && lote.can_undo ? (
            <Boton type="button" variante="texto" icono={Undo2} cargando={trabajando && !terminando} onClick={deshacer}>
              Deshacer la {lote.origin[0]!.kind === "division" ? "división" : "unión"}
            </Boton>
          ) : null}
        </div>
      ) : null}
      {terminando ? (
        <div className="mt-3 flex flex-col gap-3 rounded-lg border border-linea bg-fondo p-3">
          <p className="text-[13px] text-texto-2">
            Para un lote que dejó de existir (se arrancó, se dejó de cultivar, pasó a ser parte de otro). Desde esa fecha se
            cierran su forma, su cultivo, su riego y su cubierta, y sale de la lista de lotes; sus datos siguen en las campañas en que
            existió. Si fue un error de carga, se reabre desde Lotes anteriores.
          </p>
          <Campo etiqueta="Terminó el" type="date" value={fecha} max={fechaArgHoy()} onChange={(e) => setFecha(e.target.value)} />
          <Campo
            etiqueta="Motivo (opcional)"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej.: se arrancó el monte viejo"
          />
          <div className="flex gap-2">
            <Boton type="button" icono={Flag} cargando={trabajando} disabled={!fecha} onClick={terminar}>
              Terminar
            </Boton>
            <Boton type="button" variante="texto" onClick={() => setTerminando(false)}>
              Cancelar
            </Boton>
          </div>
        </div>
      ) : null}
      {error ? (
        <div className="mt-3">
          <Aviso mensaje={error} />
        </div>
      ) : null}
    </Tarjeta>
  );
}

/** "L1, L2 y L3", cada uno con su enlace. */
export function EnlacesLotes({ campo, lotes }: { campo: string; lotes: Linaje[] }) {
  return (
    <>
      {lotes.map((o, i) => (
        <span key={o.id}>
          {i ? (i === lotes.length - 1 ? " y " : ", ") : ""}
          <Link to={`/campo/${campo}/lote/${o.id}`} className="font-medium text-acento-oscuro no-underline hover:underline">
            {o.name}
          </Link>
        </span>
      ))}
    </>
  );
}
