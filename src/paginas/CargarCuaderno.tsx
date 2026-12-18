// Cargar o corregir un evento del cuaderno del lote (D-143, D-146), como en la app: qué se hizo,
// cuándo, los datos de cada tipo y en qué lotes (una aplicación o una labor pueden ser de varios).
// Para corregir se entra con ?evento=<id>: el tipo y los lotes no cambian. En aplicaciones con
// carencia muestra desde cuándo se puede cosechar; una cosecha dentro de una carencia se avisa.
import { NotebookPen } from "lucide-react";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";

import { Barra, Contenido } from "@/componentes/Marco";
import { Aviso, Boton, Campo, Cargando, Segmento, Tarjeta, Titulo } from "@/componentes/ui";
import {
  armarEventoCuaderno,
  camposVisibles,
  carenciaVigente,
  corregirEventoCuaderno,
  cuadernoLote,
  enviarEventoCuaderno,
  hoyArg,
  leerNumeroCuaderno,
  NOMBRE_TIPO_CUADERNO,
  productos,
  sugerirProductos,
  textoAvisoCarencia,
  textoCarencia,
  TIPOS_CUADERNO,
  valoresDe,
  type CampoCuaderno,
  type EventoCuaderno,
  type Producto,
  type TipoCuaderno,
  type ValoresCuaderno,
} from "@/datos/cuaderno";
import { detalleCampo, textoHa, type DetalleCampo } from "@/datos/campos";
import { estadosFenologicos, type EstadoFenologico } from "@/datos/estadoCampo";
import { useConsulta } from "@/datos/useConsulta";

const OPCIONES_TIPO = TIPOS_CUADERNO.map((t) => ({ valor: t, texto: NOMBRE_TIPO_CUADERNO[t] }));

export function CargarCuaderno() {
  const { campo: campoId = "" } = useParams();
  const [q] = useSearchParams();
  const loteId = q.get("lote");
  const eventoId = q.get("evento");
  const c = useConsulta(
    useCallback(async () => {
      const [d, p, n] = await Promise.all([
        detalleCampo(campoId),
        productos(),
        loteId ? cuadernoLote(loteId) : Promise.resolve({ eventos: [] as EventoCuaderno[], error: null }),
      ]);
      return { campo: d.campo, productos: p.productos, eventos: n.eventos, error: d.error ?? p.error ?? n.error };
    }, [campoId, loteId]),
  );
  const k = c.datos?.campo ?? null;
  const lote = k?.plots.find((x) => x.id === loteId) ?? null;
  const evento = eventoId ? (c.datos?.eventos.find((e) => e.id === eventoId) ?? null) : null;
  const tipoPedido = q.get("tipo") as TipoCuaderno | null;
  return (
    <>
      <Barra
        migas={[
          { texto: "Campos", a: "/campos" },
          { texto: k?.name ?? "Campo", a: `/campo/${campoId}` },
          ...(lote ? [{ texto: lote.name, a: `/campo/${campoId}/lote/${lote.id}` }] : []),
          { texto: eventoId ? "Corregir en el cuaderno" : "Cargar en el cuaderno" },
        ]}
      />
      <Contenido ancho={1080}>
        <Aviso mensaje={c.error} />
        {c.cargando && !k ? <Cargando /> : null}
        {k && !k.can_edit ? (
          <Aviso tipo="aviso" mensaje="Solo el dueño y los editores del campo cargan en el cuaderno." />
        ) : null}
        {k && k.can_edit && c.datos && eventoId && !evento && !c.cargando ? (
          <Aviso tipo="aviso" mensaje="Ese evento ya no existe o es de otro lote." />
        ) : null}
        {k && k.can_edit && c.datos && (!eventoId || evento) ? (
          <Formulario
            key={evento?.id ?? "nuevo"}
            campo={k}
            loteId={loteId}
            evento={evento}
            tipoInicial={evento?.kind ?? (tipoPedido && TIPOS_CUADERNO.includes(tipoPedido) ? tipoPedido : "aplicacion")}
            eventosLote={c.datos.eventos}
            lista={c.datos.productos}
          />
        ) : null}
      </Contenido>
    </>
  );
}

function Formulario({
  campo,
  loteId,
  evento,
  tipoInicial,
  eventosLote,
  lista,
}: {
  campo: DetalleCampo;
  loteId: string | null;
  evento: EventoCuaderno | null;
  tipoInicial: TipoCuaderno;
  eventosLote: EventoCuaderno[];
  lista: Producto[];
}) {
  const navegar = useNavigate();
  const lote = campo.plots.find((x) => x.id === loteId) ?? null;
  const [tipo, setTipo] = useState<TipoCuaderno>(tipoInicial);
  const [lotes, setLotes] = useState<string[]>(loteId ? [loteId] : []);
  const [fecha, setFecha] = useState(evento?.occurred_on ?? hoyArg());
  const [hora, setHora] = useState(evento?.occurred_time?.slice(0, 5) ?? "");
  const [valores, setValores] = useState<ValoresCuaderno>(evento ? valoresDe(evento) : {});
  const [notas, setNotas] = useState(evento?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // Estados fenológicos de la lista del cultivo del primer lote elegido (D-165); con lotes de cultivos
  // distintos, la base rechaza el que no corresponda.
  const loteFenologia = evento?.plot_id ?? lotes[0] ?? null;
  const fenologia = useConsulta(
    useCallback(
      async (): Promise<{ estados: EstadoFenologico[]; error: string | null }> =>
        tipo === "observacion" && loteFenologia ? estadosFenologicos(loteFenologia) : { estados: [], error: null },
      [tipo, loteFenologia],
    ),
  );
  const opcionesFenologia = (fenologia.datos?.estados ?? []).map((e) => ({ valor: e.code, texto: e.label }));

  const clase = tipo === "aplicacion" ? "fitosanitario" : "fertilizante";
  const sugeridos = useMemo(
    () =>
      sugerirProductos(
        String(valores.product ?? ""),
        eventosLote.filter((e) => e.kind === tipo && typeof e.data.product === "string").map((e) => String(e.data.product)),
        lista.filter((p) => p.kind === clase).map((p) => p.name),
      ),
    [valores.product, eventosLote, lista, tipo, clase],
  );
  const carencia =
    tipo === "aplicacion" ? textoCarencia(fecha, leerNumeroCuaderno(String(valores.withholding_days ?? ""))) : null;
  const enCarencia =
    tipo === "cosecha" && fecha ? carenciaVigente(eventosLote.filter((e) => e.id !== evento?.id), fecha) : null;

  function cambiar(clave: string, v: string | boolean) {
    setValores((x) => {
      const nuevo = { ...x, [clave]: v };
      // Un producto de la lista completa principio activo y unidad si están vacíos.
      if (clave === "product" && typeof v === "string") {
        const p = lista.find((y) => y.kind === clase && y.name.toLowerCase() === v.trim().toLowerCase());
        if (p?.active_ingredient && !x.active_ingredient && tipo === "aplicacion") nuevo.active_ingredient = p.active_ingredient;
        if (p?.default_unit && !x.dose_unit) nuevo.dose_unit = p.default_unit;
      }
      return nuevo;
    });
  }

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    if (!evento && !lotes.length) return setError("Elegí al menos un lote.");
    const r = armarEventoCuaderno({ tipo, fecha, hora, valores, notas });
    if (!r.ok) return setError(r.mensaje);
    setGuardando(true);
    const e = evento
      ? await corregirEventoCuaderno(evento.id, {
          occurred_on: r.evento.occurred_on,
          occurred_time: r.evento.occurred_time,
          data: r.evento.data,
          notes: r.evento.notes,
        })
      : await enviarEventoCuaderno(lotes, r.evento);
    setGuardando(false);
    if (!e.ok)
      return setError(
        "sinRed" in e && e.sinRed
          ? "Sin conexión con la base. Los datos cargados se conservan en el formulario: volvé a intentar."
          : e.mensaje,
      );
    navegar(lote ? `/campo/${campo.id}/lote/${lote.id}` : `/campo/${campo.id}/cuaderno`);
  }

  const todosElegidos = lotes.length === campo.plots.length;
  return (
    <>
      <Titulo
        titulo={evento ? `Corregir ${NOMBRE_TIPO_CUADERNO[tipo].toLowerCase()}` : "Cargar en el cuaderno"}
        datos={<span>{lote ? `${lote.name} · ${campo.name}` : campo.name}</span>}
      />
      <form onSubmit={guardar} className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
          {!evento ? (
            <div className="overflow-x-auto">
              <Segmento etiqueta="Qué se carga" opciones={OPCIONES_TIPO} valor={tipo} alCambiar={setTipo} />
            </div>
          ) : null}
          <Tarjeta titulo="Cuándo">
            <div className="grid grid-cols-2 gap-4">
              <Campo etiqueta="Fecha" type="date" value={fecha} max={hoyArg()} onChange={(e) => setFecha(e.target.value)} />
              {tipo === "aplicacion" ? (
                <Campo etiqueta="Hora (opcional)" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
              ) : null}
            </div>
          </Tarjeta>
          <Tarjeta titulo={NOMBRE_TIPO_CUADERNO[tipo]}>
            <div className="grid gap-4 sm:grid-cols-2">
              {camposVisibles(tipo, valores)
                .filter((c) => c.clave !== "phenology_code" || opcionesFenologia.length)
                .map((c) => (c.clave === "phenology_code" ? { ...c, opciones: opcionesFenologia } : c))
                .map((c) => (
                <CampoDato
                  key={`${tipo}-${c.clave}`}
                  c={c}
                  valor={valores[c.clave]}
                  alCambiar={(v) => cambiar(c.clave, v)}
                  sugeridos={c.clave === "product" ? sugeridos : undefined}
                />
              ))}
            </div>
            {carencia ? <p className="mt-3 text-[13px] text-texto-2">{carencia}</p> : null}
            {enCarencia ? (
              <div className="mt-3">
                <Aviso tipo="aviso" mensaje={`${textoAvisoCarencia(enCarencia)} Se puede guardar igual.`} />
              </div>
            ) : null}
          </Tarjeta>
          <Tarjeta titulo="Notas">
            <Campo
              etiqueta={tipo === "observacion" ? "Nota" : "Notas (opcional)"}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
            />
          </Tarjeta>
          <Aviso mensaje={error} />
          <div className="flex gap-2">
            <Boton type="submit" icono={NotebookPen} cargando={guardando}>
              Guardar
            </Boton>
            <Boton type="button" variante="secundario" onClick={() => navegar(-1)}>
              Cancelar
            </Boton>
          </div>
        </div>
        {!evento && campo.plots.length > 1 ? (
          <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-4">
            <Tarjeta
              titulo="Lotes"
              derecha={
                <button
                  type="button"
                  className="text-[13px] font-medium text-acento-oscuro hover:underline"
                  onClick={() => setLotes(todosElegidos && loteId ? [loteId] : campo.plots.map((x) => x.id))}
                >
                  {todosElegidos && loteId ? "Solo este" : "Todo el campo"}
                </button>
              }
            >
              {campo.plots.map((x) => (
                <label
                  key={x.id}
                  className="flex cursor-pointer items-center gap-3 border-t border-separador py-2 text-[13px] first:border-t-0"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#0369a1]"
                    checked={lotes.includes(x.id)}
                    onChange={(e) => setLotes((l) => (e.target.checked ? [...l, x.id] : l.filter((y) => y !== x.id)))}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-tinta">{x.name}</span>
                    <span className="text-xs text-texto-3">
                      {[textoHa(x.area_ha), x.activity?.crop_name ?? x.activity?.crop].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </label>
              ))}
              {lotes.length > 1 ? (
                <p className="mt-2 text-xs text-texto-3">Se carga una vez en cada lote; después se corrige o se anula en cada uno.</p>
              ) : null}
            </Tarjeta>
          </div>
        ) : null}
        {!evento && campo.plots.length <= 1 && !loteId ? (
          <Aviso tipo="aviso" mensaje="Entrá desde un lote para cargar en su cuaderno." />
        ) : null}
      </form>
    </>
  );
}

/** Un dato del formulario según su tipo: texto (con sugerencias), número, lista o sí/no. */
function CampoDato({
  c,
  valor,
  alCambiar,
  sugeridos,
}: {
  c: CampoCuaderno;
  valor: string | boolean | undefined;
  alCambiar: (v: string | boolean) => void;
  sugeridos?: string[];
}) {
  const id = `dato-${c.clave}`;
  const etiqueta = c.obligatorio ? c.etiqueta : `${c.etiqueta} (opcional)`;
  if (c.tipo === "sino")
    return (
      <label className="flex cursor-pointer items-center gap-2.5 self-end pb-3 text-[14px] text-tinta">
        <input type="checkbox" className="h-4 w-4" checked={valor === true} onChange={(e) => alCambiar(e.target.checked)} />
        {c.etiqueta}
        {c.ayuda ? <span className="text-xs text-texto-3">{c.ayuda}</span> : null}
      </label>
    );
  if (c.tipo === "opcion")
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-xs font-bold tracking-wider text-texto uppercase">
          {etiqueta}
        </label>
        <select
          id={id}
          value={typeof valor === "string" ? valor : ""}
          onChange={(e) => alCambiar(e.target.value)}
          className="h-12 rounded-campo border border-borde bg-superficie px-3 text-[15px] text-tinta"
        >
          <option value="">Elegí</option>
          {c.opciones?.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        {c.ayuda ? <p className="text-xs text-texto-2">{c.ayuda}</p> : null}
      </div>
    );
  return (
    <>
      <Campo
        id={id}
        etiqueta={etiqueta}
        value={typeof valor === "string" ? valor : ""}
        onChange={(e) => alCambiar(e.target.value)}
        inputMode={c.tipo === "texto" ? undefined : "decimal"}
        placeholder={c.ejemplo}
        ayuda={c.ayuda}
        list={sugeridos?.length ? `${id}-sugeridos` : undefined}
        autoComplete="off"
      />
      {sugeridos?.length ? (
        <datalist id={`${id}-sugeridos`}>
          {sugeridos.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      ) : null}
    </>
  );
}
