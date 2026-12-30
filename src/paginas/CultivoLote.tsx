// Cultivo del lote (D-54), como en la app: cultivo de la lista de la base (o "otro" escrito),
// variedad con sugerencias, marco de plantación (con plantas por hectárea), año de implantación si es
// perenne, cubierta entre hileras y fechas. El estado fenológico se elige de la lista del cultivo con la
// fecha en que se vio y queda en el cuaderno (datos/fenologia.ts). Se puede copiar de otro lote. Un cultivo
// nuevo en el mismo lote (se arrancó y se plantó otra cosa) cierra el anterior el día antes y queda en
// el historial del lote (D-145); si las fechas se pisan con otro cultivo, se avisa. Un cultivo anterior
// se abre con ?actividad=<id> para corregirlo o borrarlo (R53): sacarle el fin lo deja en curso otra vez.
import { Save, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";

import { Barra, Contenido } from "@/componentes/Marco";
import {
  Aviso,
  Boton,
  Campo,
  Cargando,
  Segmento,
  Tarjeta,
  Titulo,
} from "@/componentes/ui";
import {
  borrarActividad,
  detalleCampo,
  guardarActividad,
  listasCultivos,
  NOMBRE_CUBIERTA,
  plantasPorHa,
  tipoDeCultivo,
  type Actividad,
  type Cultivo,
  type DetalleCampo,
  type Lote,
  type Variedad,
} from "@/datos/campos";
import { armarEventoCuaderno, cuadernoLote, enviarEventoCuaderno, hoyArg, textoEstadoFenologico, type EventoCuaderno, type EventoCuadernoParaBase } from "@/datos/cuaderno";
import type { EstadoFenologico } from "@/datos/estadoCampo";
import { avisoInicio, errorEstado, estadosDelGrupo, listaFenologia, ultimoEstado } from "@/datos/fenologia";
import { actividadesLote, actividadSuperpuesta, type ActividadConFechas, type ActividadDelLote } from "@/datos/lotes";
import { leerNumero } from "@/datos/riego";
import { useConsulta } from "@/datos/useConsulta";

type Cubierta = NonNullable<Actividad["inter_row_cover"]>;
const numTexto = (v: number | null | undefined) =>
  v == null ? "" : String(v).replace(".", ",");
const dmy = (f: string | null) => (f ? f.split("-").reverse().join("/") : null);
const rango = (a: ActividadConFechas) =>
  `${dmy(a.start_date) ?? "sin inicio"} a ${dmy(a.end_date) ?? "hoy"}`;
/** El día anterior (AAAA-MM-DD). */
const diaAntes = (f: string) =>
  new Date(Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10) - 1)).toISOString().slice(0, 10);
const sinTilde = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function CultivoLote() {
  const { campo: campoId = "", id: loteId = "" } = useParams();
  const [params] = useSearchParams();
  const pedida = params.get("actividad");
  const c = useConsulta(
    useCallback(async () => {
      const [d, l, h, f, n] = await Promise.all([
        detalleCampo(campoId),
        listasCultivos(),
        actividadesLote(loteId),
        listaFenologia(),
        cuadernoLote(loteId),
      ]);
      return {
        campo: d.campo,
        cultivos: l.cultivos,
        variedades: l.variedades,
        actividades: h.actividades,
        estados: f.estados,
        eventos: n.eventos,
        error: d.error ?? l.error ?? h.error ?? f.error ?? n.error,
      };
    }, [campoId, loteId]),
  );
  const k = c.datos?.campo ?? null;
  const lote = k?.plots.find((p) => p.id === loteId) ?? null;
  // Un cultivo anterior elegido para corregir (el actual se edita sin parámetro).
  const anterior =
    c.datos?.actividades.find((a) => a.id === pedida && a.id !== lote?.activity?.id) ?? null;
  return (
    <>
      <Barra
        migas={[
          { texto: "Inicio", a: "/" },
          { texto: k?.name ?? "Campo", a: `/campo/${campoId}` },
          {
            texto: lote?.name ?? "Lote",
            a: `/campo/${campoId}/lote/${loteId}`,
          },
          { texto: "Cultivo" },
        ]}
      />
      <Contenido ancho={900}>
        <Aviso mensaje={c.error} />
        {c.cargando && !k ? <Cargando /> : null}
        {k && !k.can_edit ? (
          <Aviso
            tipo="aviso"
            mensaje="Solo el dueño y los editores del campo cargan el cultivo."
          />
        ) : null}
        {k && k.can_edit && lote && c.datos ? (
          <>
            <Titulo titulo={anterior ? `Cultivo anterior · ${lote.name}` : `Cultivo · ${lote.name}`} />
            <Formulario
              key={anterior?.id ?? "actual"}
              anterior={anterior}
              campo={k}
              lote={lote}
              cultivos={c.datos.cultivos}
              variedades={c.datos.variedades}
              actividades={c.datos.actividades}
              estados={c.datos.estados}
              eventos={c.datos.eventos}
            />
          </>
        ) : null}
      </Contenido>
    </>
  );
}

function Formulario({
  campo,
  lote,
  cultivos,
  variedades,
  actividades,
  estados,
  eventos,
  anterior,
}: {
  campo: DetalleCampo;
  lote: Lote;
  cultivos: Cultivo[];
  variedades: Variedad[];
  actividades: ActividadDelLote[];
  /** Estados fenológicos de todos los grupos. */
  estados: EstadoFenologico[];
  /** Cuaderno del lote, para mostrar el último estado anotado. */
  eventos: EventoCuaderno[];
  /** Cultivo anterior que se corrige; sin él, se edita el actual. */
  anterior: ActividadDelLote | null;
}) {
  const navegar = useNavigate();
  const actual = anterior ?? lote.activity;
  // "nuevo": otro cultivo en el lote; el actual termina el día antes del inicio del nuevo.
  const [modo, setModo] = useState<"editar" | "nuevo">("editar");
  const inicial = modo === "nuevo" ? null : actual;
  const [codigo, setCodigo] = useState(inicial?.crop_code ?? "");
  const [otro, setOtro] = useState(
    inicial && (!inicial.crop_code || inicial.crop_code === "otro")
      ? (inicial.crop ?? "")
      : "",
  );
  const [variedad, setVariedad] = useState(inicial?.variety ?? "");
  const [entreHileras, setEntreHileras] = useState(
    numTexto(inicial?.row_spacing_m),
  );
  const [entrePlantas, setEntrePlantas] = useState(
    numTexto(inicial?.plant_spacing_m),
  );
  const [anio, setAnio] = useState(
    inicial?.planted_year ? String(inicial.planted_year) : "",
  );
  const [cubierta, setCubierta] = useState<Cubierta | null>(
    inicial?.inter_row_cover ?? null,
  );
  const [estado, setEstado] = useState("");
  const [visto, setVisto] = useState(hoyArg());
  // El cultivo ya se guardó y falta su estado: se reintenta solo el estado, con el mismo client_id.
  const [pendiente, setPendiente] = useState<EventoCuadernoParaBase | null>(null);
  const [inicio, setInicio] = useState(inicial?.start_date ?? "");
  const [fin, setFin] = useState(inicial?.end_date ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const pisa = actividadSuperpuesta(actividades, inicio || null, fin || null, actual?.id ?? null);
  const anteriores = actividades.filter((x) => x.id !== actual?.id && x.id !== lote.activity?.id);

  const cultivo = cultivos.find((x) => x.code === codigo);
  const perenne = !!cultivo?.perennial || (!cultivo && !!otro);
  const opcionesEstado = estadosDelGrupo(estados, cultivo?.group_name);
  const anotado = inicial ? ultimoEstado(eventos, inicial.start_date) : null;
  const sinFecha = !anotado && inicial?.phenological_stage ? inicial.phenological_stage : null;
  const hileras = leerNumero(entreHileras);
  const plantas = leerNumero(entrePlantas);
  const avisoAnio = avisoInicio(perenne, /^\d{4}$/.test(anio.trim()) ? Number(anio) : null, inicio);
  const pl = plantasPorHa(hileras, plantas);
  const otrosLotes = campo.plots.filter((p) => p.id !== lote.id && p.activity);
  const grupos = useMemo(() => {
    const g = new Map<string, Cultivo[]>();
    for (const x of [...cultivos].sort((a, b) => a.sort - b.sort))
      g.set(x.group_name, [...(g.get(x.group_name) ?? []), x]);
    return [...g.entries()];
  }, [cultivos]);
  const sugeridas = useMemo(() => {
    const vistos = new Set<string>();
    const t = sinTilde(variedad);
    const salida: string[] = [];
    const delCampo = campo.plots.flatMap((p) =>
      p.activity?.crop_code === codigo && p.activity.variety
        ? [p.activity.variety]
        : [],
    );
    for (const v of [
      ...delCampo,
      ...variedades.filter((x) => x.crop_code === codigo).map((x) => x.name),
    ]) {
      const n = sinTilde(v);
      if (!n || vistos.has(n) || (t && !n.includes(t)) || n === t) continue;
      vistos.add(n);
      salida.push(v.trim());
      if (salida.length >= 8) break;
    }
    return salida;
  }, [variedad, variedades, codigo, campo.plots]);

  function copiar(p: Lote) {
    const a = p.activity;
    if (!a) return;
    setCodigo(a.crop_code ?? "");
    setEstado("");
    setOtro(!a.crop_code || a.crop_code === "otro" ? (a.crop ?? "") : "");
    setVariedad(a.variety ?? "");
    setEntreHileras(numTexto(a.row_spacing_m));
    setEntrePlantas(numTexto(a.plant_spacing_m));
    setAnio(a.planted_year ? String(a.planted_year) : "");
    setCubierta(a.inter_row_cover);
    setInicio(a.start_date ?? "");
  }

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    if (!codigo && !otro.trim()) return setError("Elegí el cultivo.");
    if (codigo === "otro" && !otro.trim())
      return setError("Escribí qué cultivo es.");
    if (!inicio)
      return setError(
        codigo && !perenne ? "Poné la fecha de siembra." : "Poné la fecha de inicio; puede ser aproximada.",
      );
    if (fin && fin < inicio)
      return setError("La fecha de fin tiene que ser posterior al inicio.");
    if (
      entreHileras.trim() &&
      (hileras == null || hileras <= 0 || hileras > 50)
    )
      return setError("Distancia entre hileras: entre 0 y 50 m.");
    if (
      entrePlantas.trim() &&
      (plantas == null || plantas <= 0 || plantas > 50)
    )
      return setError("Distancia entre plantas: entre 0 y 50 m.");
    const malEstado = estado ? errorEstado(visto, inicio, fin || null, hoyArg()) : null;
    if (malEstado) return setError(malEstado);
    const a = anio.trim() ? Number(anio) : null;
    if (
      a != null &&
      (!Number.isInteger(a) || a < 1900 || a > Number(hoyArg().slice(0, 4)) + 1)
    )
      return setError("Revisá el año de implantación.");
    if (modo === "nuevo" && actual?.start_date && inicio <= actual.start_date)
      return setError("El cultivo nuevo tiene que empezar después del inicio del actual.");
    setError(null);
    setGuardando(true);
    // El actual termina el día antes; si el nuevo no se guarda, vuelve a quedar como estaba.
    const cierre =
      modo === "nuevo" && actual
        ? await guardarActividad(lote.id, { ...actual, end_date: diaAntes(inicio) })
        : null;
    if (cierre && !cierre.ok) {
      setGuardando(false);
      return setError(cierre.mensaje);
    }
    const r = await guardarActividad(lote.id, {
      id: inicial?.id,
      activity_type: tipoDeCultivo(cultivo),
      crop_code: codigo || null,
      crop: codigo === "otro" || !codigo ? otro : null,
      variety: variedad,
      row_spacing_m: hileras,
      plant_spacing_m: plantas,
      planted_year: a,
      inter_row_cover: cubierta,
      // Lo que ya decía la ficha no se toca: si se elige un estado, la base lo copia desde el cuaderno.
      phenological_stage: inicial?.phenological_stage ?? null,
      start_date: inicio,
      end_date: fin || null,
    });
    if (!r.ok && cierre && actual) await guardarActividad(lote.id, actual);
    if (!r.ok) {
      setGuardando(false);
      return setError(r.mensaje);
    }
    const repetido = anotado?.codigo === estado && anotado.fecha === visto;
    const obs = estado && !repetido ? armarEventoCuaderno({ tipo: "observacion", fecha: visto, valores: { phenology_code: estado }, notas: "" }) : null;
    if (obs?.ok) return anotar(obs.evento);
    volver();
  }

  const volver = () => navegar(`/campo/${campo.id}/lote/${lote.id}`);

  async function anotar(e: EventoCuadernoParaBase) {
    setGuardando(true);
    const r = await enviarEventoCuaderno([lote.id], e);
    setGuardando(false);
    if (r.ok) return volver();
    setPendiente(e);
    setError(r.sinRed ? "sin conexión con la base." : r.mensaje);
  }

  const chip = (activo: boolean) =>
    `h-8 rounded-full border px-3 text-[13px] ${activo ? "border-boton bg-boton text-white" : "border-linea bg-tarjeta text-texto-2 hover:text-tinta"}`;
  if (pendiente)
    return (
      <div className="flex flex-col gap-4">
        <Aviso mensaje={`El cultivo se guardó, pero el estado fenológico no: ${error ?? ""}`} />
        <div className="flex flex-wrap gap-2">
          <Boton type="button" icono={Save} cargando={guardando} onClick={() => void anotar(pendiente)}>
            Guardar el estado
          </Boton>
          <Boton type="button" variante="secundario" onClick={volver}>
            Volver al lote
          </Boton>
        </div>
      </div>
    );
  return (
    <form onSubmit={guardar} className="flex flex-col gap-4">
      {anterior ? (
        <Aviso
          tipo="aviso"
          mensaje="Corregís un cultivo anterior del lote. Si terminó por error (por ejemplo, se cargó otro cultivo que no era), borrá la fecha de fin y vuelve a quedar en curso."
        />
      ) : null}
      {actual && !anterior ? (
        <Segmento
          etiqueta="Qué cambia"
          opciones={
            [
              { valor: "editar", texto: "Corrijo o completo los datos" },
              { valor: "nuevo", texto: "Otro cultivo en el lote" },
            ] as const
          }
          valor={modo}
          alCambiar={(m) => {
            setModo(m);
            setEstado("");
            setInicio(m === "nuevo" ? "" : (actual.start_date ?? ""));
            setFin(m === "nuevo" ? "" : (actual.end_date ?? ""));
          }}
        />
      ) : null}
      {modo === "nuevo" && actual ? (
        <Aviso
          tipo="aviso"
          mensaje={`${actual.crop_name ?? actual.crop ?? "El cultivo actual"} termina el día antes del inicio del nuevo y queda en el historial del lote. Si el lote cambió de forma, redibujalo; si se partió o se juntó con otro, usá Dividir o Unir.`}
        />
      ) : null}
      {!inicial && otrosLotes.length ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-texto-3">
          Copiar de otro lote:
          {otrosLotes.map((p) => (
            <button
              key={p.id}
              type="button"
              className="font-medium text-acento-oscuro hover:underline"
              onClick={() => copiar(p)}
            >
              {p.name}
            </button>
          ))}
        </p>
      ) : null}
      <Tarjeta titulo="Cultivo">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label
              htmlFor="cultivo"
              className="text-xs font-bold tracking-wider text-texto uppercase"
            >
              Cultivo
            </label>
            <select
              id="cultivo"
              value={codigo}
              onChange={(e) => {
                setCodigo(e.target.value);
                setEstado("");
              }}
              className="h-12 rounded-campo border border-borde bg-superficie px-3 text-[15px] text-tinta"
            >
              <option value="">Elegí un cultivo</option>
              {grupos.map(([g, lista]) => (
                <optgroup key={g} label={g}>
                  {lista.map((x) => (
                    <option key={x.code} value={x.code}>
                      {x.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          {codigo === "otro" || (!codigo && otro) ? (
            <Campo
              etiqueta="Cultivo"
              value={otro}
              onChange={(e) => setOtro(e.target.value)}
            />
          ) : null}
          <div className="flex flex-col gap-2">
            <Campo
              etiqueta="Variedad (opcional)"
              value={variedad}
              onChange={(e) => setVariedad(e.target.value)}
              ayuda="Queda registrada; todavía no cambia la etapa ni el consumo estimados."
            />
            {sugeridas.length && codigo ? (
              <div className="flex flex-wrap gap-1.5">
                {sugeridas.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVariedad(v)}
                    className="rounded-full bg-fondo px-2.5 py-1 text-xs text-texto-2 hover:text-tinta"
                  >
                    {v}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </Tarjeta>
      {anterior || (!codigo && !otro) ? null : (
        <Tarjeta titulo="Estado fenológico">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="estado-fenologico" className="text-xs font-bold tracking-wider text-texto uppercase">
                Estado (opcional)
              </label>
              <select
                id="estado-fenologico"
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                className="h-12 rounded-campo border border-borde bg-superficie px-3 text-[15px] text-tinta"
              >
                <option value="">{anotado ? "Sin cambios" : "Elegí un estado"}</option>
                {opcionesEstado.map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.label}
                  </option>
                ))}
              </select>
            </div>
            {estado ? <Campo etiqueta="Visto el" type="date" value={visto} max={hoyArg()} onChange={(e) => setVisto(e.target.value)} /> : null}
          </div>
          <p className="mt-2 text-[13px] text-texto-2">
            {anotado
              ? `Último anotado: ${estados.find((x) => x.code === anotado.codigo && x.group_name === opcionesEstado[0]?.group_name)?.label ?? textoEstadoFenologico(anotado.codigo)}, visto el ${dmy(anotado.fecha)}. `
              : sinFecha
                ? `La ficha dice “${sinFecha}”, sin fecha. Elegí el estado y qué día lo viste. `
                : ""}
            Queda en el cuaderno con su fecha.
          </p>
        </Tarjeta>
      )}
      <Tarjeta titulo="Marco de plantación">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Entre hileras (m)"
            inputMode="decimal"
            value={entreHileras}
            onChange={(e) => setEntreHileras(e.target.value)}
            placeholder="Ej.: 7"
          />
          <Campo
            etiqueta="Entre plantas (m)"
            inputMode="decimal"
            value={entrePlantas}
            onChange={(e) => setEntrePlantas(e.target.value)}
            placeholder="Ej.: 5"
          />
        </div>
        {pl ? (
          <p className="mt-2 text-[13px] text-texto-2">
            = {pl.toLocaleString("es-AR")} plantas por hectárea
          </p>
        ) : null}
        <div className="mt-4 flex flex-col gap-2">
          <span className="text-xs font-bold tracking-wider text-texto uppercase">
            Cobertura entre hileras (opcional)
          </span>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(NOMBRE_CUBIERTA) as Cubierta[]).map((x) => (
              <button
                key={x}
                type="button"
                aria-pressed={cubierta === x}
                onClick={() => setCubierta(cubierta === x ? null : x)}
                className={chip(cubierta === x)}
              >
                {NOMBRE_CUBIERTA[x]}
              </button>
            ))}
          </div>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Fechas">
        <div className={`grid gap-4 ${perenne ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {perenne ? (
            <Campo etiqueta="Año de implantación" inputMode="numeric" value={anio} onChange={(e) => setAnio(e.target.value)} placeholder="Ej.: 2018" ayuda="Dice la edad de las plantas." />
          ) : null}
          <Campo
            etiqueta={!codigo || perenne ? "Inicio" : "Fecha de siembra"}
            type="date"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            ayuda={!codigo ? "Siembra o implantación." : perenne ? "Desde cuándo está en el lote; puede ser aproximada. No se renueva en cada campaña." : "Con esta fecha se estima la etapa del cultivo."}
          />
          <Campo
            etiqueta="Fin (opcional)"
            type="date"
            value={fin}
            onChange={(e) => setFin(e.target.value)}
          />
        </div>
        {avisoAnio ? (
          <div className="mt-3">
            <Aviso tipo="aviso" mensaje={avisoAnio} />
          </div>
        ) : null}
        {pisa && !(modo === "nuevo" && pisa.id === actual?.id) ? (
          <div className="mt-3">
            <Aviso
              tipo="aviso"
              mensaje={`Las fechas se pisan con ${pisa.crop_name ?? "otro cultivo"} (${rango(pisa)}). Se puede guardar si es a propósito (por ejemplo, un intercultivo); si no, revisá las fechas.`}
            />
          </div>
        ) : null}
      </Tarjeta>
      {anteriores.length ? (
        <Tarjeta titulo="Cultivos anteriores del lote">
          {anteriores.map((x) => (
            <div key={x.id} className="flex items-center gap-2 border-t border-separador py-1.5 text-[13px] first:border-t-0">
              <span className="min-w-0 flex-1 truncate text-tinta">{x.crop_name ?? "Sin cultivo"}</span>
              <span className="text-xs text-texto-3">{rango(x)}</span>
              <Link
                to={`/campo/${campo.id}/lote/${lote.id}/cultivo?actividad=${x.id}`}
                className="text-xs font-medium text-acento-oscuro hover:underline"
              >
                Corregir
              </Link>
            </div>
          ))}
        </Tarjeta>
      ) : null}
      <Aviso mensaje={error} />
      <div className="flex flex-wrap items-center gap-2">
        <Boton type="submit" icono={Save} cargando={guardando}>
          Guardar
        </Boton>
        <Boton type="button" variante="secundario" onClick={() => navegar(-1)}>
          Cancelar
        </Boton>
        {inicial && modo === "editar" ? (
          borrar ? (
            <span className="ml-auto inline-flex items-center gap-2 text-[13px] text-texto-2">
              ¿Borrar este cultivo del lote?
              <Boton
                type="button"
                variante="secundario"
                icono={Trash2}
                onClick={async () => {
                  const r = await borrarActividad(inicial.id);
                  if (r.ok) navegar(`/campo/${campo.id}/lote/${lote.id}`);
                  else setError(r.mensaje);
                }}
              >
                Sí, borrar
              </Boton>
            </span>
          ) : (
            <Boton
              type="button"
              variante="texto"
              icono={Trash2}
              className="ml-auto"
              onClick={() => setBorrar(true)}
            >
              Borrar
            </Boton>
          )
        ) : null}
      </div>
    </form>
  );
}
