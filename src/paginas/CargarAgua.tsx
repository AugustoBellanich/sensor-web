// Cargar un riego o una lluvia (D-51, D-52), como en la app: fecha y hora de ahora, la duración del
// último riego y los lotes que se quieran marcar (el mismo turno puede regar varios; una lluvia,
// todo el campo). La cantidad es opcional y se carga como se sepa. La base calcula los mm de cada
// lote con su sistema de riego.
// La lluvia se carga una vez para todo el campo (D-193), o como el total de un día en los lotes elegidos,
// que ahí reemplaza a la del campo.
// Si el campo tiene unidades de riego (D-147), el riego se carga por unidad (o por lote, a elección) y la
// base lo reparte; la vista previa muestra lo que le toca a cada lote. Un volumen en varios lotes también
// se reparte por superficie (R55). ?carga=<id> corrige una carga repartida entera.
import { CloudRain, Droplets } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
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
import { detalleCampo, textoHa, type DetalleCampo } from "@/datos/campos";
import {
  aguaLote,
  armarEvento,
  enviarEvento,
  fechaArgHoy,
  formasPara,
  horaArgAhora,
  leerDuracion,
  leerNumero,
  mm,
  nuevoId,
  NOMBRE_FORMA,
  NOMBRE_METODO,
  sistemasRiego,
  tasaMmH,
  type FormaCantidad,
  type SistemaRiego,
  type TipoEvento,
} from "@/datos/riego";
import {
  armarCarga,
  avisoLectura,
  cargaDeRiego,
  cargarRiego,
  conReparto,
  corregirCarga,
  medidoresActivos,
  riegoDelCampo,
  TEXTO_REPARTO,
  textoLotesUnidad,
  unidadesActivas,
  unidadesDelLote,
  vistaPrevia,
  type CargaGuardada,
  type Destino,
  type Reparticion,
  type RiegoDelCampo,
} from "@/datos/unidades";
import { NOMBRE_TIPO_CUBIERTA, sinLluvia } from "@/datos/cubierta";
import { cargarLluviaCampo, lluviasCampo, ponerLluviaLote } from "@/datos/lluvia";
import { useConsulta } from "@/datos/useConsulta";

const DIA_MS = 86400e3;
const TIPOS = [
  { valor: "riego", texto: "Riego" },
  { valor: "lluvia", texto: "Lluvia" },
] as const;
const VALE = [
  { valor: "campo", texto: "Todo el campo" },
  { valor: "lotes", texto: "Solo algunos lotes" },
] as const;
const POR = [
  { valor: "unidad", texto: "Por unidad" },
  { valor: "lote", texto: "Por lote" },
] as const;

/** 150 → "2:30"; 180 → "3". */
const duracionTexto = (min: number) =>
  min % 60
    ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`
    : String(min / 60);
const numTexto = (v: number | null) => (v == null ? "" : String(v).replace(".", ","));
/** ISO → fecha y hora argentinas. */
const fechaHoraArg = (iso: string) => {
  const d = new Date(Date.parse(iso) - 3 * 3600e3).toISOString();
  return { fecha: d.slice(0, 10), hora: d.slice(11, 16) };
};

export function CargarAgua() {
  const { campo: campoId = "" } = useParams();
  const [q] = useSearchParams();
  const loteId = q.get("lote");
  const cargaId = q.get("carga");
  const c = useConsulta(
    useCallback(async () => {
      const ahora = Date.now();
      const [d, s, w, r, g] = await Promise.all([
        detalleCampo(campoId),
        loteId
          ? sistemasRiego(loteId)
          : Promise.resolve({ sistemas: [] as SistemaRiego[], error: null }),
        loteId
          ? aguaLote(
              loteId,
              new Date(ahora - 120 * DIA_MS).toISOString(),
              new Date(ahora + DIA_MS).toISOString(),
            )
          : Promise.resolve({ eventos: [], error: null }),
        riegoDelCampo(campoId),
        cargaId
          ? cargaDeRiego(cargaId)
          : Promise.resolve({ datos: null as CargaGuardada | null, error: null }),
      ]);
      const ultimo = [...w.eventos]
        .reverse()
        .find((e) => e.kind === "riego" && e.duration_min);
      return {
        campo: d.campo,
        sistema: s.sistemas.find((x) => !x.valid_to) ?? null,
        ultimaDuracion: ultimo?.duration_min ?? null,
        riego: r.datos,
        carga: g.datos,
        error: d.error ?? s.error ?? w.error ?? r.error ?? g.error,
      };
    }, [campoId, loteId, cargaId]),
  );
  const k = c.datos?.campo ?? null;
  const lote = k?.plots.find((x) => x.id === loteId) ?? null;
  const tipo: TipoEvento = q.get("tipo") === "lluvia" ? "lluvia" : "riego";
  const titulo = cargaId ? "Corregir riego" : tipo === "riego" ? "Cargar riego" : "Cargar lluvia";
  return (
    <>
      <Barra
        migas={[
          { texto: "Inicio", a: "/" },
          { texto: k?.name ?? "Campo", a: `/campo/${campoId}` },
          ...(lote
            ? [{ texto: lote.name, a: `/campo/${campoId}/lote/${lote.id}` }]
            : []),
          { texto: titulo },
        ]}
      />
      <Contenido ancho={1080}>
        <Aviso mensaje={c.error} />
        {c.cargando && !k ? <Cargando /> : null}
        {k && !k.can_edit ? (
          <Aviso
            tipo="aviso"
            mensaje="Solo el dueño y los editores del campo cargan riegos y lluvias."
          />
        ) : null}
        {c.datos?.carga?.voided_at ? (
          <Aviso tipo="aviso" mensaje="Esa carga está anulada: no se corrige." />
        ) : null}
        {k && k.can_edit && c.datos && (!cargaId || (c.datos.carga && !c.datos.carga.voided_at)) ? (
          <Formulario
            campo={k}
            loteId={loteId}
            tipoInicial={cargaId ? "riego" : tipo}
            sistema={c.datos.sistema}
            ultimaDuracion={c.datos.ultimaDuracion}
            riego={c.datos.riego}
            carga={c.datos.carga}
          />
        ) : null}
      </Contenido>
    </>
  );
}

type Props = {
  campo: DetalleCampo;
  loteId: string | null;
  tipoInicial: TipoEvento;
  sistema: SistemaRiego | null;
  ultimaDuracion: number | null;
  riego: RiegoDelCampo | null;
  carga: CargaGuardada | null;
};

function Formulario({
  campo,
  loteId,
  tipoInicial,
  sistema,
  ultimaDuracion,
  riego,
  carga,
}: Props) {
  const navegar = useNavigate();
  const lote = campo.plots.find((x) => x.id === loteId) ?? null;
  const unidades = unidadesActivas(riego);
  const medidores = medidoresActivos(riego);
  const inicio = carga ? fechaHoraArg(carga.started_at) : null;
  const [tipo, setTipo] = useState<TipoEvento>(tipoInicial);
  const [por, setPor] = useState<"unidad" | "lote">(
    carga ? (carga.units ? "unidad" : "lote") : unidades.length ? "unidad" : "lote",
  );
  const [elegidas, setElegidas] = useState<{ id: string; duracion: string }[]>(
    carga?.units
      ? carga.units.map((u) => ({ id: u.unit_id, duracion: u.duration_min ? duracionTexto(u.duration_min) : "" }))
      : loteId
        ? unidadesDelLote(riego, loteId).map((x) => ({ id: x.unidad.id, duracion: "" }))
        : [],
  );
  const [vale, setVale] = useState<"campo" | "lotes">("campo");
  // Reintentar lo mismo después de un corte usa el mismo id: la base no lo duplica.
  const envio = useRef({ clave: "", id: "" });
  const [lotes, setLotes] = useState<string[]>(
    carga?.plot_ids ?? (loteId ? [loteId] : tipoInicial === "lluvia" ? [] : campo.plots.map((x) => x.id)),
  );
  const [fecha, setFecha] = useState(inicio?.fecha ?? fechaArgHoy());
  const [hora, setHora] = useState(inicio?.hora ?? horaArgAhora());
  const [forma, setForma] = useState<FormaCantidad>(
    carga?.input_method ?? formasPara(tipoInicial, sistema?.method ?? null)[0],
  );
  const [duracion, setDuracion] = useState(
    carga
      ? carga.duration_min
        ? duracionTexto(carga.duration_min)
        : ""
      : ultimaDuracion
        ? duracionTexto(ultimaDuracion)
        : "",
  );
  const [medidorDesde, setMedidorDesde] = useState(numTexto(carga?.meter_start_m3 ?? null));
  const [medidorHasta, setMedidorHasta] = useState(numTexto(carga?.meter_end_m3 ?? null));
  const [volumen, setVolumen] = useState(numTexto(carga?.volume_m3 ?? null));
  const [lamina, setLamina] = useState(numTexto(carga?.depth_mm ?? null));
  const [caudal, setCaudal] = useState(numTexto(carga?.flow_lps ?? null));
  const [notas, setNotas] = useState(carga?.notes ?? "");
  const [medidor, setMedidor] = useState<string>(() => {
    if (carga) return carga.meter_id ?? "";
    const ms = new Set(
      unidades.filter((u) => elegidas.some((e) => e.id === u.id)).map((u) => u.meter_id),
    );
    return ms.size === 1 ? ([...ms][0] ?? "") : "";
  });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [reparto, setReparto] = useState<Reparticion | null>(null);
  const [errorPrevia, setErrorPrevia] = useState<string | null>(null);

  const porUnidad = tipo === "riego" && por === "unidad" && (unidades.length > 0 || !!carga?.units);
  const formas = formasPara(tipo, sistema?.method ?? null);
  const pide = {
    duracion:
      forma === "horas" ||
      forma === "caudal_y_horas" ||
      (tipo === "riego" && forma !== "sin_cantidad"),
    medidor: forma === "caudalimetro",
    volumen: forma === "volumen",
    lamina: forma === "lamina",
    caudal: forma === "caudal_y_horas",
  };
  const area = sistema?.irrigated_area_ha ?? lote?.area_ha ?? null;
  const min = leerDuracion(duracion);
  const a = lote?.activity;
  const tasa = sistema
    ? tasaMmH(
        sistema,
        a?.row_spacing_m ?? null,
        a?.plant_spacing_m ?? null,
        lote?.area_ha ?? null,
      )
    : null;
  const previa = (() => {
    const v = leerNumero;
    if (forma === "horas")
      return tasa != null && min ? tasa * (min / 60) : null;
    if (forma === "lamina") return v(lamina);
    if (!area) return null;
    const m2 = area * 10000;
    if (forma === "caudalimetro") {
      const x = v(medidorDesde);
      const y = v(medidorHasta);
      return x != null && y != null && y >= x ? ((y - x) * 1000) / m2 : null;
    }
    if (forma === "volumen")
      return v(volumen) != null ? (v(volumen)! * 1000) / m2 : null;
    if (forma === "caudal_y_horas")
      return v(caudal) != null && min ? (v(caudal)! * min * 60) / m2 : null;
    return null;
  })();

  const destino: Destino = porUnidad ? { unidades: elegidas } : { lotes };
  const formulario = {
    fecha,
    hora,
    forma,
    duracion: pide.duracion ? duracion : "",
    medidorDesde,
    medidorHasta,
    volumen,
    lamina,
    caudal,
    notas,
  };
  const repartida = tipo === "riego" && (porUnidad || !!carga || conReparto(destino, forma));
  const clave = JSON.stringify({ formulario, destino, medidor, repartida });

  // Vista previa de la base (cómo se reparte), con una pausa para no consultar en cada tecla.
  useEffect(() => {
    if (!repartida) {
      setReparto(null);
      setErrorPrevia(null);
      return;
    }
    const r = armarCarga(formulario, destino, medidor || null);
    if (!r.ok) {
      setReparto(null);
      setErrorPrevia(null);
      return;
    }
    const { client_id: _id, ...resto } = r.carga;
    let vigente = true;
    const t = setTimeout(async () => {
      const p = await vistaPrevia(resto);
      if (!vigente) return;
      setReparto(p.datos);
      setErrorPrevia(p.error);
    }, 400);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clave resume formulario, destino y medidor
  }, [clave]);

  const ultima = medidores.find((m) => m.id === medidor)?.last_reading ?? null;
  const ultimaValida = ultima && carga && ultima.group_id === carga.id ? null : ultima;
  const aviso = forma === "caudalimetro" ? avisoLectura(leerNumero(medidorDesde), ultimaValida) : null;

  const lluviaEnLotes = tipo === "lluvia" && vale === "lotes";

  function cambiarTipo(t: TipoEvento) {
    setTipo(t);
    setVale("campo");
    setLotes(loteId ? [loteId] : t === "lluvia" ? [] : campo.plots.map((x) => x.id));
    setForma(formasPara(t, sistema?.method ?? null)[0]);
  }

  function elegirUnidad(id: string, si: boolean) {
    const nuevas = si ? [...elegidas, { id, duracion: "" }] : elegidas.filter((e) => e.id !== id);
    setElegidas(nuevas);
    const ms = new Set(unidades.filter((u) => nuevas.some((e) => e.id === u.id)).map((u) => u.meter_id));
    if (ms.size === 1 && [...ms][0]) setMedidor([...ms][0]!);
  }

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    const volver = () =>
      navegar(lote ? `/campo/${campo.id}/lote/${lote.id}` : `/campo/${campo.id}`);
    if (carga || porUnidad) {
      const r = armarCarga(formulario, destino, medidor || null);
      if (!r.ok) return setError(r.mensaje);
      setGuardando(true);
      if (carga) {
        const { client_id: _id, ...resto } = r.carga;
        const x = await corregirCarga(carga.id, resto);
        setGuardando(false);
        if (!x.ok) return setError(x.mensaje);
        return volver();
      }
      const x = await cargarRiego(r.carga);
      setGuardando(false);
      if (!x.ok)
        return setError(
          x.sinRed
            ? "Sin conexión con la base. Los datos cargados se conservan en el formulario: volvé a intentar."
            : x.mensaje,
        );
      return volver();
    }
    const destinoLotes = lotes.filter((x) => elegibles.some((y) => y.id === x));
    if (!destinoLotes.length && (tipo === "riego" || lluviaEnLotes))
      return setError(
        tipo === "lluvia" && lotes.length
          ? "Los lotes elegidos están bajo invernadero o macrotúnel: la lluvia no se carga en ellos."
          : "Elegí al menos un lote.",
      );
    if (lluviaEnLotes) {
      const v = leerNumero(lamina);
      if (!fecha) return setError("Poné la fecha.");
      if (v == null || v < 0 || v > 1000) return setError("Poné los milímetros (0 si ahí no llovió).");
      setGuardando(true);
      const r = await Promise.all(destinoLotes.map((x) => ponerLluviaLote(x, fecha, v, notas)));
      setGuardando(false);
      const mal = destinoLotes.filter((_, i) => !r[i]!.ok).map((x) => campo.plots.find((y) => y.id === x)?.name);
      const motivo = r.find((x) => !x.ok);
      if (motivo && !motivo.ok) return setError(`Sin guardar en ${mal.join(", ")}: ${motivo.mensaje} Podés volver a guardar.`);
      return volver();
    }
    const r = armarEvento({
      tipo,
      fecha,
      hora,
      forma,
      duracion: pide.duracion ? duracion : "",
      medidorDesde,
      medidorHasta,
      volumen,
      lamina,
      caudal,
      notas,
    });
    if (!r.ok) return setError(r.mensaje);
    setGuardando(true);
    let e: { ok: true } | { ok: false; mensaje: string; sinRed?: boolean };
    if (tipo === "lluvia") {
      const { client_id: _id, ...resto } = r.evento;
      const claveEnvio = JSON.stringify(resto);
      if (envio.current.clave !== claveEnvio) envio.current = { clave: claveEnvio, id: nuevoId() };
      e = await cargarLluviaCampo(campo.id, { ...r.evento, client_id: envio.current.id });
    } else e = await enviarEvento(destinoLotes, r.evento);
    setGuardando(false);
    if (!e.ok)
      return setError(
        e.sinRed
          ? "Sin conexión con la base. Los datos cargados se conservan en el formulario: volvé a intentar."
          : e.mensaje,
      );
    volver();
  }

  // D-149: en invernadero y macrotúnel no llueve; cuenta la fecha de la lluvia, no la de hoy.
  const elegibles = tipo === "lluvia" ? campo.plots.filter((x) => !sinLluvia(x.cover, fecha)) : campo.plots;
  const cubiertos = campo.plots.filter((x) => !elegibles.includes(x)).map((x) => x.name);
  const todosElegidos = elegibles.every((x) => lotes.includes(x.id));
  const titulo = carga ? "Corregir riego" : tipo === "riego" ? "Cargar riego" : "Cargar lluvia";
  return (
    <>
      <Titulo
        titulo={titulo}
        datos={
          <span>{lote ? `${lote.name} · ${campo.name}` : campo.name}</span>
        }
        acciones={
          carga ? null : (
            <Segmento
              etiqueta="Tipo"
              opciones={TIPOS}
              valor={tipo}
              alCambiar={cambiarTipo}
            />
          )
        }
      />
      {carga ? (
        <p className="mb-4 max-w-[760px] text-[13px] text-texto-2">
          Es una carga repartida en {carga.rows.filter((x) => !x.voided_at).length} lotes: se corrige entera y la base la
          vuelve a repartir. Un lote anulado a mano sigue anulado.
        </p>
      ) : null}
      <form onSubmit={guardar} className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
          {tipo === "riego" && unidades.length && !carga ? (
            <div>
              <Segmento etiqueta="Cargar" opciones={POR} valor={por} alCambiar={setPor} />
            </div>
          ) : null}
          {tipo === "lluvia" ? (
            <div>
              <Segmento
                etiqueta="Vale para"
                opciones={VALE}
                valor={vale}
                alCambiar={(v) => {
                  setVale(v);
                  setForma("lamina");
                }}
              />
              <p className="mt-2 text-[13px] text-texto-2">
                {vale === "campo"
                  ? "Vale para todos los lotes a cielo abierto."
                  : "El total de ese día en los lotes elegidos. Reemplaza a la lluvia del campo; 0 mm si ahí no llovió."}
              </p>
            </div>
          ) : null}
          <Tarjeta titulo="Cuándo">
            <div className="grid grid-cols-2 gap-4">
              <Campo
                etiqueta="Fecha"
                type="date"
                value={fecha}
                max={fechaArgHoy()}
                onChange={(e) => setFecha(e.target.value)}
              />
              {lluviaEnLotes ? null : (
                <Campo
                  etiqueta={tipo === "riego" ? "Empezó a las" : "Hora"}
                  type="time"
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                />
              )}
            </div>
            {tipo === "lluvia" ? <LluviaDelDia campo={campo.id} fecha={fecha} enLotes={lluviaEnLotes} /> : null}
          </Tarjeta>
          <Tarjeta
            titulo={tipo === "riego" ? "Cantidad de riego" : "Precipitación"}
          >
            <div className="mb-4 overflow-x-auto">
              <Segmento
                etiqueta="Forma"
                opciones={(lluviaEnLotes ? (["lamina"] as const) : formas).map((f) => ({
                  valor: f,
                  texto:
                    f === "lamina" && tipo === "lluvia"
                      ? "Milímetros (pluviómetro)"
                      : NOMBRE_FORMA[f],
                }))}
                valor={forma}
                alCambiar={setForma}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {pide.duracion ? (
                <Campo
                  etiqueta={
                    porUnidad && forma === "horas"
                      ? "Horas (si todas regaron lo mismo)"
                      : forma === "horas" || forma === "caudal_y_horas"
                        ? "Duración (horas)"
                        : "Duración (horas, opcional)"
                  }
                  value={duracion}
                  onChange={(e) => setDuracion(e.target.value)}
                  placeholder="Ej.: 3 o 2:30"
                  ayuda={
                    !carga && ultimaDuracion && duracion === duracionTexto(ultimaDuracion)
                      ? "La del último riego de este lote."
                      : undefined
                  }
                />
              ) : null}
              {pide.medidor && tipo === "riego" && medidores.length ? (
                <div className="flex flex-col gap-2">
                  <label htmlFor="medidor" className="text-xs font-bold tracking-wider text-texto uppercase">
                    Caudalímetro
                  </label>
                  <select
                    id="medidor"
                    value={medidor}
                    onChange={(e) => setMedidor(e.target.value)}
                    className="h-12 rounded-campo border border-borde bg-superficie px-3 text-[15px] text-tinta"
                  >
                    <option value="">Sin elegir</option>
                    {medidores.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  {ultimaValida ? (
                    <span className="text-xs text-texto-3">
                      Última lectura: {numTexto(ultimaValida.meter_end_m3)} m³.{" "}
                      {medidorDesde !== numTexto(ultimaValida.meter_end_m3) ? (
                        <button
                          type="button"
                          className="font-medium text-acento-oscuro hover:underline"
                          onClick={() => setMedidorDesde(numTexto(ultimaValida.meter_end_m3))}
                        >
                          Usarla al empezar
                        </button>
                      ) : null}
                    </span>
                  ) : null}
                </div>
              ) : null}
              {pide.medidor ? (
                <>
                  <Campo
                    etiqueta="Medidor al empezar (m³)"
                    inputMode="decimal"
                    value={medidorDesde}
                    onChange={(e) => setMedidorDesde(e.target.value)}
                  />
                  <Campo
                    etiqueta="Al terminar (m³)"
                    inputMode="decimal"
                    value={medidorHasta}
                    onChange={(e) => setMedidorHasta(e.target.value)}
                  />
                </>
              ) : null}
              {pide.volumen ? (
                <Campo
                  etiqueta="Volumen (m³)"
                  inputMode="decimal"
                  value={volumen}
                  onChange={(e) => setVolumen(e.target.value)}
                />
              ) : null}
              {pide.lamina ? (
                <Campo
                  etiqueta="Milímetros"
                  inputMode="decimal"
                  value={lamina}
                  onChange={(e) => setLamina(e.target.value)}
                />
              ) : null}
              {pide.caudal ? (
                <Campo
                  etiqueta="Caudal (L/s)"
                  inputMode="decimal"
                  value={caudal}
                  onChange={(e) => setCaudal(e.target.value)}
                />
              ) : null}
            </div>
            {aviso ? (
              <div className="mt-3">
                <Aviso tipo="aviso" mensaje={aviso} />
              </div>
            ) : null}
            {forma === "sin_cantidad" ? (
              <p className="text-[13px] text-texto-2">
                Queda registrado igual: explica la subida de humedad en el
                gráfico.
              </p>
            ) : null}
            {tipo === "riego" && forma === "horas" && lote && tasa == null && !repartida ? (
              <div className="mt-3">
                <Aviso
                  tipo="aviso"
                  mensaje={
                    sistema
                      ? "El sistema de riego del lote no alcanza para pasar las horas a mm: se guarda la duración."
                      : "Este lote no tiene cargado el sistema de riego: se guarda la duración y los mm se calculan cuando lo cargues."
                  }
                />
              </div>
            ) : null}
            {previa != null && lote && !repartida && tipo === "riego" ? (
              <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-fondo px-3 py-2 text-[14px] font-medium text-tinta">
                <Droplets size={17} className="text-(--t-0369a1)" aria-hidden />
                ≈ {mm(previa)} mm
                {lotes.length > 1 ? ` en ${lote.name}` : ""}
              </p>
            ) : null}
          </Tarjeta>
          {repartida ? <VistaReparto reparto={reparto} error={errorPrevia} /> : null}
          <Tarjeta titulo="Notas">
            <Campo
              etiqueta="Notas (opcional)"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder={
                tipo === "riego"
                  ? "Ej.: turno de la mañana"
                  : "Ej.: con granizo"
              }
            />
          </Tarjeta>
          <Aviso mensaje={error} />
          <div className="flex gap-2">
            <Boton
              type="submit"
              icono={tipo === "riego" ? Droplets : CloudRain}
              cargando={guardando}
            >
              Guardar
            </Boton>
            <Boton
              type="button"
              variante="secundario"
              onClick={() => navegar(-1)}
            >
              Cancelar
            </Boton>
          </div>
        </div>
        {porUnidad ? (
          <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-4">
            <Tarjeta
              titulo="Unidades regadas"
              derecha={
                <Link
                  to={`/campo/${campo.id}/unidades`}
                  className="text-[13px] font-medium text-acento-oscuro no-underline hover:underline"
                >
                  Unidades
                </Link>
              }
            >
              {unidades.map((u) => {
                const e = elegidas.find((x) => x.id === u.id);
                return (
                  <div key={u.id} className="border-t border-separador py-2 first:border-t-0">
                    <label className="flex cursor-pointer items-center gap-3 text-[13px]">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-(--t-0369a1)"
                        checked={!!e}
                        onChange={(ev) => elegirUnidad(u.id, ev.target.checked)}
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-tinta">{u.name}</span>
                        <span className="text-xs text-texto-3">{textoLotesUnidad(u)}</span>
                      </span>
                    </label>
                    {e && (forma === "horas" || elegidas.length > 1) && forma !== "lamina" && forma !== "sin_cantidad" ? (
                      <input
                        value={e.duracion}
                        onChange={(ev) =>
                          setElegidas((l) => l.map((x) => (x.id === u.id ? { ...x, duracion: ev.target.value } : x)))
                        }
                        placeholder="Horas de esta unidad (opcional)"
                        aria-label={`Horas de ${u.name}`}
                        className="mt-1.5 ml-7 h-[32px] w-[220px] rounded-lg border border-linea px-2.5 text-[13px] outline-none focus:ring-2 focus:ring-acento-oscuro"
                      />
                    ) : null}
                  </div>
                );
              })}
            </Tarjeta>
          </div>
        ) : tipo === "lluvia" && vale === "campo" ? (
          cubiertos.length ? (
            <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-4">
              <Tarjeta titulo="Sin lluvia">
                <p className="text-[13px] text-texto-2">
                  Bajo cubierta en esa fecha: {cubiertos.join(", ")}.
                </p>
              </Tarjeta>
            </div>
          ) : null
        ) : campo.plots.length > 1 ? (
          <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-4">
            <Tarjeta
              titulo={tipo === "riego" ? "Lotes regados" : "Lotes"}
              derecha={
                <button
                  type="button"
                  className="text-[13px] font-medium text-acento-oscuro hover:underline"
                  onClick={() =>
                    setLotes(
                      todosElegidos && loteId
                        ? [loteId]
                        : elegibles.map((x) => x.id),
                    )
                  }
                >
                  {todosElegidos && loteId ? "Solo este" : tipo === "lluvia" ? "Marcar todos" : "Todo el campo"}
                </button>
              }
            >
              {elegibles.map((x) => (
                <label
                  key={x.id}
                  className="flex cursor-pointer items-center gap-3 border-t border-separador py-2 text-[13px] first:border-t-0"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-(--t-0369a1)"
                    checked={lotes.includes(x.id)}
                    onChange={(e) =>
                      setLotes((l) =>
                        e.target.checked
                          ? [...l, x.id]
                          : l.filter((y) => y !== x.id),
                      )
                    }
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-tinta">{x.name}</span>
                    <span className="text-xs text-texto-3">
                      {[
                        textoHa(x.area_ha),
                        x.irrigation_method
                          ? NOMBRE_METODO[x.irrigation_method]
                          : null,
                        x.cover ? NOMBRE_TIPO_CUBIERTA[x.cover.kind] : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </label>
              ))}
              {cubiertos.length ? (
                <p className="mt-2 text-xs text-texto-3">
                  Sin lluvia, por estar bajo cubierta: {cubiertos.join(", ")}.
                </p>
              ) : null}
              {tipo === "riego" && lotes.length > 1 ? (
                <p className="mt-2 text-xs text-texto-3">
                  {forma === "horas"
                    ? "Se carga un riego en cada lote; los mm de cada uno salen de su propio sistema de riego."
                    : forma === "lamina"
                      ? "Se cargan los mismos mm en cada lote."
                      : forma === "sin_cantidad"
                        ? "Se carga un riego en cada lote."
                        : "El volumen se reparte entre los lotes según su superficie."}
                </p>
              ) : null}
            </Tarjeta>
          </div>
        ) : null}
      </form>
    </>
  );
}

/** Lo que ya hay cargado ese día en el campo, para no cargar la misma lluvia dos veces. */
function LluviaDelDia({ campo, fecha, enLotes }: { campo: string; fecha: string; enLotes: boolean }) {
  const c = useConsulta(
    useCallback(() => (fecha ? lluviasCampo(campo, fecha, fecha) : Promise.resolve({ lluvias: [], error: null })), [campo, fecha]),
  );
  const l = c.datos?.lluvias ?? [];
  if (!l.length) return null;
  const medido = l.reduce((s, x) => s + (x.depth_mm ?? 0), 0);
  return (
    <div className="mt-3">
      <Aviso
        tipo="aviso"
        mensaje={`Ese día el campo ya tiene ${l.length === 1 ? "una lluvia" : `${l.length} lluvias`}${medido ? ` (${mm(medido, 2)} mm)` : ""}. ${enLotes ? "En los lotes elegidos se reemplaza." : "Esta se suma."}`}
      />
    </div>
  );
}

/** Lo que la base le daría a cada lote. */
function VistaReparto({ reparto, error }: { reparto: Reparticion | null; error: string | null }) {
  return (
    <Tarjeta titulo="Cómo se reparte">
      {error ? <p className="text-[13px] text-texto-2">{error}</p> : null}
      {!reparto && !error ? (
        <p className="text-[13px] text-texto-3">Completá la cantidad para ver lo que le toca a cada lote.</p>
      ) : null}
      {reparto ? (
        <>
          <p className="mb-2 text-[13px] text-texto-2">
            {TEXTO_REPARTO[reparto.split]}
            {reparto.total_m3 != null ? ` Total: ${numTexto(reparto.total_m3)} m³.` : ""}
          </p>
          <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_70px_70px] gap-x-3 text-[13px]">
            <span className="text-xs text-texto-3">Lote</span>
            <span className="text-xs text-texto-3">Unidad</span>
            <span className="text-right text-xs text-texto-3">m³</span>
            <span className="text-right text-xs text-texto-3">mm del lote</span>
            {reparto.rows.map((f) => (
              <div key={`${f.plot_id}-${f.unit_id ?? ""}`} className="contents">
                <span className="truncate border-t border-separador py-1.5 text-tinta">
                  {f.plot_name}
                  {f.partial_area_ha != null ? (
                    <span className="text-texto-3"> ({textoHa(f.partial_area_ha)})</span>
                  ) : null}
                </span>
                <span className="truncate border-t border-separador py-1.5 text-texto-2">{f.unit_name ?? "—"}</span>
                <span className="border-t border-separador py-1.5 text-right text-texto-2">
                  {f.volume_m3 != null ? numTexto(Math.round(f.volume_m3 * 10) / 10) : "—"}
                </span>
                <span className="border-t border-separador py-1.5 text-right font-medium text-tinta">
                  {mm(f.gross_mm)}
                  {f.partial_area_ha != null && f.volume_m3 != null && f.partial_area_ha > 0 ? (
                    <span className="block text-xs font-normal text-texto-3">
                      {mm((f.volume_m3 * 1000) / (f.partial_area_ha * 10000))} en la parte
                    </span>
                  ) : null}
                </span>
              </div>
            ))}
          </div>
          {reparto.rows.some((f) => f.partial_area_ha != null) ? (
            <p className="mt-2 text-xs text-texto-3">
              Los mm de un lote regado en parte son el promedio en todo el lote; debajo, los de la parte regada.
            </p>
          ) : null}
          {reparto.warnings.map((w) => (
            <p key={`${w.code}-${w.plot_id}`} className="mt-2 text-xs text-texto-3">
              {w.code === "no_rate"
                ? `${w.plot_name} no tiene el sistema de riego completo: se guardan las horas y los mm se calculan cuando lo cargues.`
                : `${w.plot_name} está entero en dos unidades: el agua se cuenta dos veces. Poné la parte de cada una en Unidades de riego.`}
            </p>
          ))}
        </>
      ) : null}
    </Tarjeta>
  );
}
