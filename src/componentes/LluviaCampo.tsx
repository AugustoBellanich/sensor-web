// Tarjeta "Lluvia del campo" (D-193): el total de la campaña con su período a la vista, los últimos 30 días y las
// barras por mes; la lista, plegada, para corregir o anular una lluvia una sola vez para todos los lotes.
import { Ban, CloudRain, Pencil } from "lucide-react";
import { useCallback, useState } from "react";
import { Link } from "react-router";

import { BarrasAgua } from "@/componentes/BarrasAgua";
import { BotonVer } from "@/componentes/Plegado";
import { Aviso, Boton, Cargando, Tarjeta } from "@/componentes/ui";
import { mm } from "@/datos/campos";
import { fechaHoraArg } from "@/datos/grafico";
import { inicioCampana, nombreCampana } from "@/datos/lotes";
import { anularLluviaCampo, barrasAgua, corregirLluviaCampo, cuantas, lluviasCampo, type LluviaCampo as Lluvia } from "@/datos/lluvia";
import { fechaArgHoy, leerNumero } from "@/datos/riego";
import { useConsulta } from "@/datos/useConsulta";

const dmy = (f: string) => f.split("-").reverse().join("/");
const CAJA = "h-[32px] rounded-lg border border-linea px-2.5 text-[13px] outline-none focus:ring-2 focus:ring-acento-oscuro";

export function LluviaCampo({ campo, mesCampana, puedeEditar, alCambiar }: { campo: string; mesCampana: number; puedeEditar: boolean; alCambiar: () => void }) {
  const hoy = fechaArgHoy();
  const inicio = inicioCampana(hoy, mesCampana);
  const c = useConsulta(useCallback(() => lluviasCampo(campo, inicio, hoy), [campo, inicio, hoy]));
  const [abierto, setAbierto] = useState(false);
  const lluvias = c.datos?.lluvias ?? [];
  const total = lluvias.reduce((s, l) => s + (l.depth_mm ?? 0), 0);
  const hace30 = new Date(Date.parse(hoy) - 29 * 86400e3).toISOString().slice(0, 10);
  const ultimos = lluvias.filter((l) => l.day >= hace30).reduce((s, l) => s + (l.depth_mm ?? 0), 0);
  const listo = () => {
    c.actualizar();
    alCambiar();
  };
  return (
    <Tarjeta
      titulo="Lluvia del campo"
      icono={CloudRain}
      guia="lluvia"
      derecha={
        puedeEditar ? (
          <Link to={`/campo/${campo}/agua?tipo=lluvia`} className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline">
            Cargar
          </Link>
        ) : null
      }
    >
      <Aviso mensaje={c.error} />
      {c.cargando && !c.datos ? <Cargando /> : null}
      {c.datos && !c.error && !lluvias.length ? (
        <p className="text-[13px] text-texto-2">Sin lluvias cargadas en la campaña {nombreCampana(inicio)}, desde el {dmy(inicio)}.</p>
      ) : null}
      {lluvias.length ? (
        <>
          <p className="flex flex-wrap items-baseline gap-x-2 text-[13px] text-texto-2">
            <span className="text-[22px] font-semibold text-tinta">{mm(total, 0)}</span>
            desde el {dmy(inicio)} (campaña {nombreCampana(inicio)})
          </p>
          <p className="mb-3 text-[13px] text-texto-2">
            {cuantas(lluvias.length, lluvias.filter((l) => l.depth_mm == null).length, "lluvia")}. Últimos 30 días: {mm(ultimos, 0)}.
          </p>
          <BarrasAgua
            barras={barrasAgua(lluvias.map((l) => ({ kind: "lluvia" as const, started_at: l.started_at, gross_mm: l.depth_mm })), inicio, hoy, "mes")}
            etiqueta="Lluvia por mes de la campaña"
          />
          {abierto ? (
            <div className="mt-2">
              {lluvias.map((l) => (
                <Fila key={l.id} l={l} puedeEditar={puedeEditar} alCambiar={listo} />
              ))}
            </div>
          ) : null}
          <BotonVer abierto={abierto} alCambiar={setAbierto} texto={lluvias.length === 1 ? "Ver la lluvia" : `Ver las ${lluvias.length} lluvias`} />
        </>
      ) : null}
    </Tarjeta>
  );
}

function Fila({ l, puedeEditar, alCambiar }: { l: Lluvia; puedeEditar: boolean; alCambiar: () => void }) {
  const [modo, setModo] = useState<"corregir" | "anular" | null>(null);
  const detalle = [l.created_by_name, l.notes].filter(Boolean).join(" · ");
  const boton = "flex h-7 w-7 items-center justify-center rounded-md text-texto-3 hover:bg-fondo";
  return (
    <div className="border-t border-separador py-2 text-[13px] first:border-t-0">
      <div className="flex items-center gap-2.5">
        <span className="w-[76px] shrink-0 text-tinta">{dmy(l.day)}</span>
        <span className="min-w-0 flex-1 truncate text-xs text-texto-3" title={detalle}>{detalle}</span>
        <span className="font-medium text-tinta">{l.depth_mm != null ? mm(l.depth_mm, 2) : "sin medir"}</span>
        {puedeEditar ? (
          <span className="flex">
            <button type="button" title="Corregir en todo el campo" aria-label="Corregir en todo el campo" className={`${boton} hover:text-tinta`} onClick={() => setModo(modo === "corregir" ? null : "corregir")}>
              <Pencil size={14} aria-hidden />
            </button>
            <button type="button" title="Anular en todo el campo" aria-label="Anular en todo el campo" className={`${boton} hover:text-error`} onClick={() => setModo(modo === "anular" ? null : "anular")}>
              <Ban size={14} aria-hidden />
            </button>
          </span>
        ) : null}
      </div>
      {l.corrections.length ? (
        <p className="mt-0.5 text-xs text-texto-3">Con otro valor ese día: {l.corrections.map((x) => `${x.name} (${mm(x.depth_mm, 2)})`).join(", ")}.</p>
      ) : null}
      {modo ? <Formulario l={l} modo={modo} alCerrar={() => setModo(null)} alCambiar={alCambiar} /> : null}
    </div>
  );
}

function Formulario({ l, modo, alCerrar, alCambiar }: { l: Lluvia; modo: "corregir" | "anular"; alCerrar: () => void; alCambiar: () => void }) {
  const momento = fechaHoraArg(l.started_at);
  const [fecha, setFecha] = useState(momento.slice(0, 10));
  const [hora, setHora] = useState(momento.slice(11, 16));
  const [cantidad, setCantidad] = useState(l.depth_mm != null ? String(l.depth_mm).replace(".", ",") : "");
  const [notas, setNotas] = useState(l.notes ?? "");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  async function guardar() {
    setError(null);
    const v = leerNumero(cantidad);
    if (modo === "corregir" && cantidad.trim() && (v == null || v <= 0 || v > 1000))
      return setError("Poné los milímetros (más de 0), o dejalo vacío si no se midió.");
    if (modo === "corregir" && (!fecha || !hora)) return setError("Poné la fecha y la hora.");
    setTrabajando(true);
    const r =
      modo === "corregir"
        ? await corregirLluviaCampo(l.id, { started_at: `${fecha}T${hora}:00-03:00`, depth_mm: v, notes: notas.trim() || null })
        : await anularLluviaCampo(l.id, motivo);
    setTrabajando(false);
    if (!r.ok) return setError(r.mensaje);
    alCerrar();
    alCambiar();
  }
  return (
    <form
      className="mt-2 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      {modo === "corregir" ? (
        <>
          <input type="date" aria-label="Fecha" value={fecha} max={fechaArgHoy()} onChange={(e) => setFecha(e.target.value)} className={CAJA} />
          <input type="time" aria-label="Hora" value={hora} onChange={(e) => setHora(e.target.value)} className={CAJA} />
          <label className="flex items-center gap-1.5 text-texto-2">
            <input autoFocus inputMode="decimal" aria-label="Milímetros" value={cantidad} onChange={(e) => setCantidad(e.target.value)} className={`${CAJA} w-[76px]`} />
            mm
          </label>
          <input aria-label="Notas" placeholder="Notas (opcional)" value={notas} onChange={(e) => setNotas(e.target.value)} className={`${CAJA} min-w-[140px] flex-1`} />
        </>
      ) : (
        <input autoFocus aria-label="Motivo" placeholder="Motivo (ej.: cargada dos veces)" value={motivo} onChange={(e) => setMotivo(e.target.value)} className={`${CAJA} min-w-[180px] flex-1`} />
      )}
      <Boton type="submit" variante="secundario" cargando={trabajando} disabled={modo === "anular" && !motivo.trim()}>
        {modo === "corregir" ? "Guardar" : "Anular"}
      </Boton>
      <Boton type="button" variante="texto" onClick={alCerrar}>
        Cancelar
      </Boton>
      <span className="w-full text-xs text-texto-3">Cambia en todos los lotes, menos en los que tienen otro valor ese día.</span>
      {error ? <span className="w-full text-xs text-error">{error}</span> : null}
    </form>
  );
}
