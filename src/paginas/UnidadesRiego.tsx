// Unidades de riego del campo (etapa 3 de lotes del campo; D-144, D-147): lo que se abre de una vez
// (turno, válvula, sector, bomba) con sus lotes, enteros o en parte, desde una fecha; y los caudalímetros,
// aparte (de una unidad, compartidos o de toda la finca). Optativo: un campo sin unidades carga por lote.
import { Archive, Gauge, Pencil, Plus, Waypoints } from "lucide-react";
import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router";

import { Barra, Contenido } from "@/componentes/Marco";
import { Aviso, Boton, Campo, Cargando, Tarjeta, Titulo } from "@/componentes/ui";
import { detalleCampo, textoHa, type DetalleCampo } from "@/datos/campos";
import { fechaArgHoy, leerNumero } from "@/datos/riego";
import {
  archivarMedidor,
  archivarUnidad,
  guardarMedidor,
  guardarUnidad,
  medidoresActivos,
  NOMBRE_TIPO_UNIDAD,
  riegoDelCampo,
  sacarLote,
  sumarLote,
  textoParte,
  TIPOS_UNIDAD,
  unidadesActivas,
  type Medidor,
  type RiegoDelCampo,
  type TipoUnidad,
  type Unidad,
} from "@/datos/unidades";
import { useConsulta } from "@/datos/useConsulta";

const fechaCorta = (d: string) => d.split("-").reverse().join("/");
const m3 = (v: number) => `${v.toLocaleString("es-AR", { maximumFractionDigits: 1 })} m³`;

export function UnidadesRiego() {
  const { id = "" } = useParams();
  const c = useConsulta(
    useCallback(async () => {
      const [d, r] = await Promise.all([detalleCampo(id), riegoDelCampo(id)]);
      return { campo: d.campo, riego: r.datos, error: d.error ?? r.error };
    }, [id]),
  );
  const k = c.datos?.campo ?? null;
  const r = c.datos?.riego ?? null;
  const editar = !!r?.can_edit;
  const activas = unidadesActivas(r);
  const archivadas = r?.units.filter((u) => u.archived_at) ?? [];
  const [nueva, setNueva] = useState(false);
  return (
    <>
      <Barra
        migas={[
          { texto: "Campos", a: "/campos" },
          { texto: k?.name ?? "Campo", a: `/campo/${id}` },
          { texto: "Unidades de riego" },
        ]}
      >
        {editar && activas.length ? (
          <Link
            to={`/campo/${id}/agua?tipo=riego`}
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-tinta bg-tinta px-3 text-[13px] font-medium text-white no-underline hover:bg-[#1e293b]"
          >
            Cargar riego
          </Link>
        ) : null}
      </Barra>
      <Contenido ancho={1080}>
        <Aviso mensaje={c.error} />
        {c.cargando && !c.datos ? <Cargando /> : null}
        {k && r ? (
          <>
            <Titulo titulo="Unidades de riego" icono={<Waypoints size={22} aria-hidden />} datos={<span>{k.name}</span>} />
            <p className="mb-4 max-w-[760px] text-[13px] text-texto-2">
              Una unidad es lo que se abre de una vez: un turno, una válvula, un sector o una bomba. Con unidades, el riego
              se carga por unidad y la base lo reparte entre sus lotes (por superficie si es un volumen, con el sistema de
              cada lote si son horas). Es optativo: sin unidades, el riego se sigue cargando por lote.
            </p>
            {r.warnings.map((w) => (
              <div key={w.plot_id} className="mb-3">
                <Aviso
                  tipo="aviso"
                  mensaje={`${w.plot_name} está entero en ${w.units.join(" y ")}: si cada unidad riega una parte, poné la superficie de cada parte; si no, el agua se cuenta dos veces.`}
                />
              </div>
            ))}
            <div className="flex flex-wrap items-start gap-4">
              <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
                {activas.map((u) => (
                  <TarjetaUnidad key={u.id} u={u} campo={k} riego={r} editar={editar} alCambiar={c.actualizar} />
                ))}
                {!activas.length ? (
                  <Tarjeta>
                    <p className="text-[13px] text-texto-2">Este campo no tiene unidades de riego.</p>
                  </Tarjeta>
                ) : null}
                {editar ? (
                  nueva ? (
                    <FormUnidad
                      campo={k.id}
                      medidores={medidoresActivos(r)}
                      alTerminar={() => {
                        setNueva(false);
                        c.actualizar();
                      }}
                    />
                  ) : (
                    <div>
                      <Boton type="button" icono={Plus} onClick={() => setNueva(true)}>
                        {activas.length ? "Otra unidad" : "Crear la primera unidad"}
                      </Boton>
                    </div>
                  )
                ) : null}
                {archivadas.length ? (
                  <Tarjeta titulo="Unidades archivadas">
                    {archivadas.map((u) => (
                      <Fila key={u.id} texto={`${u.name} · ${NOMBRE_TIPO_UNIDAD[u.kind]}`} tachado>
                        {editar ? <Restaurar alRestaurar={() => archivarUnidad(u.id, false)} alCambiar={c.actualizar} /> : null}
                      </Fila>
                    ))}
                  </Tarjeta>
                ) : null}
              </div>
              <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-4">
                <Medidores campo={k.id} riego={r} editar={editar} alCambiar={c.actualizar} />
              </div>
            </div>
          </>
        ) : null}
      </Contenido>
    </>
  );
}

function Fila({ texto, tachado, children }: { texto: ReactNode; tachado?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-separador py-2 text-[13px] first:border-t-0">
      <span className={`min-w-0 flex-1 ${tachado ? "text-texto-3" : "text-tinta"}`}>{texto}</span>
      {children}
    </div>
  );
}

function Restaurar({ alRestaurar, alCambiar }: { alRestaurar: () => Promise<{ ok: boolean; mensaje?: string }>; alCambiar: () => void }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Boton
        type="button"
        variante="texto"
        onClick={async () => {
          const x = await alRestaurar();
          if (!x.ok) return setError(x.mensaje ?? null);
          alCambiar();
        }}
      >
        Restaurar
      </Boton>
      {error ? <span className="w-full text-xs text-error">{error}</span> : null}
    </>
  );
}

function Selector({
  id,
  etiqueta,
  valor,
  alCambiar,
  children,
}: {
  id: string;
  etiqueta: string;
  valor: string;
  alCambiar: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs font-bold tracking-wider text-texto uppercase">
        {etiqueta}
      </label>
      <select
        id={id}
        value={valor}
        onChange={(e) => alCambiar(e.target.value)}
        className="h-12 rounded-campo border border-borde bg-superficie px-3 text-[15px] text-tinta"
      >
        {children}
      </select>
    </div>
  );
}

function TarjetaUnidad({
  u,
  campo,
  riego,
  editar,
  alCambiar,
}: {
  u: Unidad;
  campo: DetalleCampo;
  riego: RiegoDelCampo;
  editar: boolean;
  alCambiar: () => void;
}) {
  const [modo, setModo] = useState<"ver" | "editar" | "sumar">("ver");
  const [sacando, setSacando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const datos = [
    NOMBRE_TIPO_UNIDAD[u.kind],
    u.meter_name ? `Medidor: ${u.meter_name}` : "Sin medidor",
    u.nominal_flow_lps ? `${String(u.nominal_flow_lps).replace(".", ",")} L/s` : null,
    u.area_ha ? textoHa(u.area_ha) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  if (modo === "editar")
    return (
      <FormUnidad
        campo={campo.id}
        medidores={medidoresActivos(riego)}
        unidad={u}
        alTerminar={() => {
          setModo("ver");
          alCambiar();
        }}
      />
    );
  return (
    <Tarjeta
      titulo={u.name}
      derecha={
        editar ? (
          <div className="flex gap-1">
            <Boton type="button" variante="texto" icono={Pencil} onClick={() => setModo("editar")}>
              Editar
            </Boton>
            <Boton
              type="button"
              variante="texto"
              icono={Archive}
              onClick={async () => {
                const x = await archivarUnidad(u.id, true);
                if (!x.ok) return setError(x.mensaje);
                alCambiar();
              }}
            >
              Archivar
            </Boton>
          </div>
        ) : null
      }
    >
      <p className="mb-2 text-[13px] text-texto-2">{datos}</p>
      {u.notes ? <p className="mb-2 text-[13px] text-texto-3">{u.notes}</p> : null}
      {u.plots.map((p) => (
        <div key={p.plot_id}>
          <Fila
            texto={
              <>
                <Link to={`/campo/${campo.id}/lote/${p.plot_id}`} className="font-medium text-tinta no-underline hover:underline">
                  {p.plot_name}
                </Link>
                <span className="ml-2 text-texto-3">
                  {textoParte(p.irrigated_area_ha)}
                  {p.irrigated_area_ha == null && p.area_ha ? ` (${textoHa(p.area_ha)})` : ""} · desde {fechaCorta(p.valid_from)}
                </span>
              </>
            }
          >
            {editar && sacando !== p.plot_id ? (
              <Boton type="button" variante="texto" onClick={() => setSacando(p.plot_id)}>
                Sacar
              </Boton>
            ) : null}
          </Fila>
          {sacando === p.plot_id ? (
            <SacarLote
              unidad={u.id}
              lote={p.plot_id}
              desdeMin={p.valid_from}
              alCancelar={() => setSacando(null)}
              alTerminar={() => {
                setSacando(null);
                alCambiar();
              }}
            />
          ) : null}
        </div>
      ))}
      {!u.plots.length ? <p className="text-[13px] text-texto-2">Todavía no tiene lotes.</p> : null}
      {editar ? (
        modo === "sumar" ? (
          <SumarLote
            u={u}
            campo={campo}
            riego={riego}
            alCancelar={() => setModo("ver")}
            alTerminar={() => {
              setModo("ver");
              alCambiar();
            }}
          />
        ) : (
          <div className="mt-2">
            <Boton type="button" variante="secundario" icono={Plus} onClick={() => setModo("sumar")}>
              Sumar un lote
            </Boton>
          </div>
        )
      ) : null}
      <Aviso mensaje={error} />
    </Tarjeta>
  );
}

function FormUnidad({
  campo,
  medidores,
  unidad,
  alTerminar,
}: {
  campo: string;
  medidores: Medidor[];
  unidad?: Unidad;
  alTerminar: () => void;
}) {
  const [nombre, setNombre] = useState(unidad?.name ?? "");
  const [tipo, setTipo] = useState<TipoUnidad>(unidad?.kind ?? "sector");
  const [medidor, setMedidor] = useState(unidad?.meter_id ?? "");
  const [caudal, setCaudal] = useState(unidad?.nominal_flow_lps != null ? String(unidad.nominal_flow_lps).replace(".", ",") : "");
  const [notas, setNotas] = useState(unidad?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setError("Escribí el nombre.");
    const q = caudal.trim() ? leerNumero(caudal) : null;
    if (caudal.trim() && (q == null || q <= 0)) return setError("El caudal va en L/s (más de 0).");
    setGuardando(true);
    const x = await guardarUnidad(campo, {
      ...(unidad ? { id: unidad.id } : {}),
      name: nombre.trim(),
      kind: tipo,
      meter_id: medidor || null,
      nominal_flow_lps: q,
      notes: notas.trim() || null,
    });
    setGuardando(false);
    if (!x.ok) return setError(x.mensaje);
    alTerminar();
  }
  return (
    <Tarjeta titulo={unidad ? `Editar ${unidad.name}` : "Nueva unidad de riego"}>
      <form onSubmit={guardar} className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Sector 1, Turno mañana" />
        <Selector id="tipo-unidad" etiqueta="Tipo" valor={tipo} alCambiar={(v) => setTipo(v as TipoUnidad)}>
          {TIPOS_UNIDAD.map((t) => (
            <option key={t} value={t}>
              {NOMBRE_TIPO_UNIDAD[t]}
            </option>
          ))}
        </Selector>
        <Selector id="medidor-unidad" etiqueta="Caudalímetro" valor={medidor} alCambiar={setMedidor}>
          <option value="">Sin medidor</option>
          {medidores.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Selector>
        <Campo
          etiqueta="Caudal nominal (L/s, opcional)"
          inputMode="decimal"
          value={caudal}
          onChange={(e) => setCaudal(e.target.value)}
          ayuda="Sirve para repartir un medidor general entre unidades por caudal × horas."
        />
        <Campo className="sm:col-span-2" etiqueta="Notas (opcional)" value={notas} onChange={(e) => setNotas(e.target.value)} />
        <div className="flex gap-2 sm:col-span-2">
          <Boton type="submit" cargando={guardando}>
            Guardar
          </Boton>
          <Boton type="button" variante="secundario" onClick={alTerminar}>
            Cancelar
          </Boton>
        </div>
      </form>
      {!medidores.length ? (
        <p className="mt-3 text-xs text-texto-3">Los caudalímetros se agregan a la derecha, en Caudalímetros.</p>
      ) : null}
      <div className="mt-3">
        <Aviso mensaje={error} />
      </div>
    </Tarjeta>
  );
}

function SumarLote({
  u,
  campo,
  riego,
  alCancelar,
  alTerminar,
}: {
  u: Unidad;
  campo: DetalleCampo;
  riego: RiegoDelCampo;
  alCancelar: () => void;
  alTerminar: () => void;
}) {
  // Primero los lotes que no están en ninguna unidad (un lote en dos unidades va con la parte de cada una).
  const enOtra = new Set(unidadesActivas(riego).flatMap((x) => x.plots.map((p) => p.plot_id)));
  const libres = campo.plots
    .filter((p) => !u.plots.some((x) => x.plot_id === p.id))
    .sort((a, b) => Number(enOtra.has(a.id)) - Number(enOtra.has(b.id)));
  const [lote, setLote] = useState(libres[0]?.id ?? "");
  const [entero, setEntero] = useState(true);
  const [parte, setParte] = useState("");
  const [desde, setDesde] = useState(fechaArgHoy());
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  if (!libres.length)
    return (
      <div className="mt-2 flex items-center gap-2 text-[13px] text-texto-2">
        Todos los lotes del campo ya están en esta unidad.
        <Boton type="button" variante="texto" onClick={alCancelar}>
          Cerrar
        </Boton>
      </div>
    );
  async function guardar(e: FormEvent) {
    e.preventDefault();
    const ha = entero ? null : leerNumero(parte);
    if (!entero && (ha == null || ha <= 0)) return setError("Poné la superficie de la parte, en ha.");
    setGuardando(true);
    const x = await sumarLote(u.id, lote, ha, desde);
    setGuardando(false);
    if (!x.ok) return setError(x.mensaje);
    alTerminar();
  }
  const elegido = campo.plots.find((p) => p.id === lote);
  return (
    <form onSubmit={guardar} className="mt-3 grid gap-3 rounded-lg bg-fondo p-3 sm:grid-cols-2">
      <Selector id={`lote-${u.id}`} etiqueta="Lote" valor={lote} alCambiar={setLote}>
        {libres.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.area_ha ? ` (${textoHa(p.area_ha)})` : ""}
            {enOtra.has(p.id) ? " · ya en otra unidad" : ""}
          </option>
        ))}
      </Selector>
      <Campo etiqueta="Desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
      <label className="flex items-center gap-2 text-[13px] text-tinta sm:col-span-2">
        <input type="checkbox" className="h-4 w-4" checked={!entero} onChange={(e) => setEntero(!e.target.checked)} />
        La unidad riega solo una parte del lote
      </label>
      {!entero ? (
        <Campo
          etiqueta="Superficie de la parte (ha)"
          inputMode="decimal"
          value={parte}
          onChange={(e) => setParte(e.target.value)}
          ayuda={elegido?.area_ha ? `El lote tiene ${textoHa(elegido.area_ha)}.` : undefined}
        />
      ) : null}
      <div className="flex gap-2 sm:col-span-2">
        <Boton type="submit" cargando={guardando}>
          Sumar
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
      <div className="sm:col-span-2">
        <Aviso mensaje={error} />
      </div>
    </form>
  );
}

function SacarLote({
  unidad,
  lote,
  desdeMin,
  alCancelar,
  alTerminar,
}: {
  unidad: string;
  lote: string;
  desdeMin: string;
  alCancelar: () => void;
  alTerminar: () => void;
}) {
  const [desde, setDesde] = useState(fechaArgHoy());
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  return (
    <form
      className="mb-2 flex flex-wrap items-end gap-2 rounded-lg bg-fondo p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setTrabajando(true);
        const x = await sacarLote(unidad, lote, desde);
        setTrabajando(false);
        if (!x.ok) return setError(x.mensaje);
        alTerminar();
      }}
    >
      <Campo etiqueta="Sale de la unidad el" type="date" value={desde} min={desdeMin} onChange={(e) => setDesde(e.target.value)} />
      <Boton type="submit" variante="secundario" cargando={trabajando} className="h-12">
        Sacar
      </Boton>
      <Boton type="button" variante="texto" onClick={alCancelar} className="h-12">
        Cancelar
      </Boton>
      <p className="w-full text-xs text-texto-3">
        Los riegos ya cargados no cambian. Si el lote entró por error ese mismo día, la relación se borra.
      </p>
      <div className="w-full">
        <Aviso mensaje={error} />
      </div>
    </form>
  );
}

function Medidores({ campo, riego, editar, alCambiar }: { campo: string; riego: RiegoDelCampo; editar: boolean; alCambiar: () => void }) {
  const activos = medidoresActivos(riego);
  const archivados = riego.meters.filter((m) => m.archived_at);
  const [nombre, setNombre] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  async function guardar(e: FormEvent, m?: Medidor) {
    e.preventDefault();
    if (!nombre.trim()) return setError("Escribí el nombre.");
    setGuardando(true);
    const x = await guardarMedidor(campo, { ...(m ? { id: m.id } : {}), name: nombre.trim(), notes: m?.notes ?? null });
    setGuardando(false);
    if (!x.ok) return setError(x.mensaje);
    setNombre("");
    setEditando(null);
    setError(null);
    alCambiar();
  }
  return (
    <Tarjeta titulo="Caudalímetros">
      <p className="mb-2 text-[13px] text-texto-2">
        Un medidor puede ser de una unidad o general de la finca. Al cargar un riego con la lectura de un medidor que comparten
        varias unidades, el volumen se reparte entre las que regaron.
      </p>
      {activos.map((m) =>
        editando === m.id ? (
          <form key={m.id} onSubmit={(e) => guardar(e, m)} className="flex flex-wrap items-end gap-2 border-t border-separador py-2">
            <Campo className="min-w-[180px] flex-1" etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <Boton type="submit" cargando={guardando} className="h-12">
              Guardar
            </Boton>
            <Boton type="button" variante="texto" className="h-12" onClick={() => setEditando(null)}>
              Cancelar
            </Boton>
          </form>
        ) : (
          <Fila
            key={m.id}
            texto={
              <>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Gauge size={14} aria-hidden />
                  {m.name}
                </span>
                <span className="block text-xs text-texto-3">
                  {m.units === 1 ? "1 unidad" : `${m.units} unidades`}
                  {m.last_reading ? ` · última lectura ${m3(m.last_reading.meter_end_m3)}` : " · sin lecturas"}
                </span>
              </>
            }
          >
            {editar ? (
              <>
                <Boton
                  type="button"
                  variante="texto"
                  onClick={() => {
                    setNombre(m.name);
                    setEditando(m.id);
                  }}
                >
                  Renombrar
                </Boton>
                <Boton
                  type="button"
                  variante="texto"
                  onClick={async () => {
                    const x = await archivarMedidor(m.id, true);
                    if (!x.ok) return setError(x.mensaje);
                    alCambiar();
                  }}
                >
                  Archivar
                </Boton>
              </>
            ) : null}
          </Fila>
        ),
      )}
      {!activos.length ? <p className="text-[13px] text-texto-2">Sin caudalímetros.</p> : null}
      {editar && !editando ? (
        <form onSubmit={(e) => guardar(e)} className="mt-3 flex flex-wrap items-end gap-2">
          <Campo className="min-w-[180px] flex-1" etiqueta="Nuevo medidor" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Medidor del pozo" />
          <Boton type="submit" icono={Plus} cargando={guardando} className="h-12">
            Agregar
          </Boton>
        </form>
      ) : null}
      {archivados.length ? (
        <div className="mt-3">
          <p className="text-xs font-bold tracking-wider text-texto-3 uppercase">Archivados</p>
          {archivados.map((m) => (
            <Fila key={m.id} texto={m.name} tachado>
              {editar ? <Restaurar alRestaurar={() => archivarMedidor(m.id, false)} alCambiar={alCambiar} /> : null}
            </Fila>
          ))}
        </div>
      ) : null}
      <div className="mt-2">
        <Aviso mensaje={error} />
      </div>
    </Tarjeta>
  );
}
