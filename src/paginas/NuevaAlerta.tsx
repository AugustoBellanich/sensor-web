// Nueva alerta (bloque 4, 11.3 y 11.4): se elige una plantilla, después el sitio, el lote o el campo, y después el
// número. Antes de guardar muestra la prueba hacia atrás ("en los últimos 30 días habría avisado 4 veces: 2/12…"),
// con el mismo paso que usa la base al evaluar. "Avisarme" en los datos del sitio llega acá con el sitio elegido
// (?sitio=…&campo=…).
import { Bell, Check } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { Barra, Contenido } from "@/componentes/Marco";
import { Procesando } from "@/componentes/Procesando";
import {
  Aviso,
  Boton,
  Cargando,
  Segmento,
  Tarjeta,
  Titulo,
} from "@/componentes/ui";
import {
  cargarAlertas,
  crearRegla,
  probarRegla,
  reglaDesdePlantilla,
  textoPrueba,
  VARIABLES,
  type Alcance,
  type Plantilla,
  type Prueba,
} from "@/datos/alertas";
import { detalleCampo, misCampos } from "@/datos/campos";
import { useAccion } from "@/datos/useAccion";
import { useConsulta } from "@/datos/useConsulta";

const SELECTOR =
  "h-10 w-full rounded-lg border border-borde bg-superficie px-3 text-[14px] text-tinta";
const ETIQUETA = "text-xs font-bold tracking-wider text-texto uppercase";
/** Variables con "durante": las que cambian de a poco y pueden cruzar el umbral por una lectura suelta. */
const CON_DURACION = new Set(["air_temp", "humidity", "dpv", "soil_temp"]);

const textoNumero = (v: number | null | undefined) =>
  v == null ? "" : String(v).replace(".", ",");
const leerNumero = (s: string): number | null => {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

export function NuevaAlerta() {
  const [buscar] = useSearchParams();
  const navegar = useNavigate();
  const { ejecutar, procesando } = useAccion();
  const a = useConsulta(cargarAlertas);
  const cs = useConsulta(misCampos, "mis-campos");
  const plantillas = useMemo(() => a.datos?.plantillas ?? [], [a.datos]);

  const [codigo, setCodigo] = useState<string>(buscar.get("plantilla") ?? "");
  const [campoId, setCampoId] = useState<string>(buscar.get("campo") ?? "");
  const [alcance, setAlcance] = useState<Alcance>(
    buscar.get("sitio") ? "sitio" : "campo",
  );
  const [destino, setDestino] = useState<string>(buscar.get("sitio") ?? "");
  const [valor, setValor] = useState("");
  const [duracionH, setDuracionH] = useState("");
  const [prueba, setPrueba] = useState<Prueba | null>(null);
  const [probando, setProbando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const p: Plantilla | undefined = plantillas.find((x) => x.code === codigo);
  const variable = p ? VARIABLES[p.variable] : undefined;

  // El campo elegido: sus lotes y sitios.
  const cargarCampo = useCallback(
    () =>
      campoId
        ? detalleCampo(campoId)
        : Promise.resolve({ campo: null, error: null }),
    [campoId],
  );
  const dc = useConsulta(cargarCampo);
  const campo = dc.datos?.campo ?? null;

  // Al elegir una plantilla: su número y su duración por defecto; la helada pronosticada no va por sitio.
  const elegir = (x: Plantilla) => {
    setCodigo(x.code);
    setValor(
      textoNumero(
        x.variable === "sin_datos" ? x.condition.hours : x.condition.value,
      ),
    );
    setDuracionH(
      x.condition.duration_min
        ? textoNumero(x.condition.duration_min / 60)
        : "",
    );
    if (x.variable === "forecast_min" && alcance === "sitio") {
      setAlcance("campo");
      setDestino("");
    }
  };
  useEffect(() => {
    if (p && valor === "" && p.variable !== "agua_util")
      setValor(
        textoNumero(
          p.variable === "sin_datos" ? p.condition.hours : p.condition.value,
        ),
      );
    // Solo al llegar las plantillas con una elegida desde la dirección.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.code]);

  const sitios = useMemo(
    () =>
      (campo?.sites ?? []).filter(
        (s) =>
          !variable?.equipo || !s.device || s.device.type === variable.equipo,
      ),
    [campo, variable],
  );
  const alcances: { valor: Alcance; texto: string }[] =
    p?.variable === "forecast_min"
      ? [
          { valor: "campo", texto: "Campo" },
          { valor: "lote", texto: "Lote" },
        ]
      : [
          { valor: "sitio", texto: "Sitio" },
          { valor: "lote", texto: "Lote" },
          { valor: "campo", texto: "Campo" },
        ];

  const objetivo =
    alcance === "campo"
      ? campo
        ? { scope: "campo" as const, id: campo.id, nombre: campo.name }
        : null
      : alcance === "lote"
        ? (() => {
            const l = campo?.plots.find((x) => x.id === destino);
            return l
              ? { scope: "lote" as const, id: l.id, nombre: l.name }
              : null;
          })()
        : (() => {
            const s = campo?.sites.find((x) => x.id === destino);
            return s
              ? { scope: "sitio" as const, id: s.id, nombre: s.name }
              : null;
          })();

  const n = leerNumero(valor);
  const dur = leerNumero(duracionH);
  const numeroBien =
    p?.variable === "agua_util"
      ? !Number.isNaN(n)
      : n != null && !Number.isNaN(n);
  const duracionBien =
    dur == null || (!Number.isNaN(dur) && dur >= 0 && dur <= 48);
  const regla =
    p && objetivo && numeroBien && duracionBien
      ? reglaDesdePlantilla(
          p,
          objetivo,
          n,
          CON_DURACION.has(p.variable)
            ? Math.round((dur ?? 0) * 60)
            : undefined,
        )
      : null;
  const clave = regla ? JSON.stringify(regla) : "";

  // La prueba hacia atrás, un momento después del último cambio.
  useEffect(() => {
    setPrueba(null);
    if (!regla) return;
    let vigente = true;
    const t = setTimeout(async () => {
      setProbando(true);
      const r = await probarRegla(regla);
      if (!vigente) return;
      setProbando(false);
      setPrueba(r.prueba);
      if (r.error) setError(r.error);
    }, 600);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const guardar = () =>
    regla &&
    void ejecutar("Guardando la alerta…", async () => {
      const r = await crearRegla(regla);
      if (r.ok) navegar("/alertas");
      else setError(r.mensaje);
    });

  return (
    <>
      <Barra
        migas={[{ texto: "Alertas", a: "/alertas" }, { texto: "Nueva alerta" }]}
      />
      <Contenido ancho={760}>
        <Procesando texto={procesando} />
        <Titulo titulo="Nueva alerta" icono={<Bell size={20} aria-hidden />} />
        <Aviso mensaje={a.error ?? cs.error ?? error} />
        {a.cargando || cs.cargando ? <Cargando texto="Preparando…" /> : null}

        {plantillas.length ? (
          <Tarjeta titulo="1. Qué vigilar">
            <div
              role="radiogroup"
              aria-label="Plantilla"
              className="grid gap-2 sm:grid-cols-2"
            >
              {plantillas.map((x) => {
                const activa = x.code === codigo;
                return (
                  <button
                    key={x.code}
                    type="button"
                    role="radio"
                    aria-checked={activa}
                    onClick={() => elegir(x)}
                    className={`flex flex-col gap-0.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      activa
                        ? "border-acento-oscuro bg-tarjeta ring-1 ring-acento-oscuro"
                        : "border-linea bg-tarjeta hover:bg-fondo"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-[13.5px] font-semibold text-tinta">
                      {activa ? (
                        <Check
                          size={14}
                          className="text-acento-oscuro"
                          aria-hidden
                        />
                      ) : null}
                      {x.name}
                    </span>
                    <span className="text-[12.5px] text-texto-2">{x.help}</span>
                  </button>
                );
              })}
            </div>
          </Tarjeta>
        ) : null}

        {p ? (
          <Tarjeta titulo="2. Dónde">
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5">
                <span className={ETIQUETA}>Campo</span>
                <select
                  value={campoId}
                  onChange={(e) => {
                    setCampoId(e.target.value);
                    setDestino("");
                  }}
                  className={SELECTOR}
                >
                  <option value="">Elegí</option>
                  {(cs.datos?.campos ?? []).map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </label>
              {campoId ? (
                <div className="flex flex-col gap-1.5">
                  <span className={ETIQUETA}>Para</span>
                  <div className="self-start">
                    <Segmento
                      etiqueta="Para"
                      opciones={alcances}
                      valor={alcance}
                      alCambiar={(v) => {
                        setAlcance(v);
                        setDestino("");
                      }}
                    />
                  </div>
                  <p className="text-[12px] text-texto-3">
                    {alcance === "campo"
                      ? p.variable === "forecast_min"
                        ? "Con el pronóstico del campo."
                        : "Vigila cada sitio del campo que tenga el dato; avisa por sitio."
                      : alcance === "lote"
                        ? "Vigila cada sitio del lote que tenga el dato; avisa por sitio."
                        : "Un solo sitio."}
                  </p>
                </div>
              ) : null}
              {campoId && alcance !== "campo" ? (
                dc.cargando ? (
                  <Cargando texto="Leyendo el campo…" />
                ) : (
                  <label className="flex flex-col gap-1.5">
                    <span className={ETIQUETA}>
                      {alcance === "lote" ? "Lote" : "Sitio"}
                    </span>
                    <select
                      value={destino}
                      onChange={(e) => setDestino(e.target.value)}
                      className={SELECTOR}
                    >
                      <option value="">Elegí</option>
                      {(alcance === "lote" ? (campo?.plots ?? []) : sitios).map(
                        (x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ),
                      )}
                    </select>
                    {alcance === "sitio" &&
                    variable?.equipo &&
                    campo &&
                    sitios.length < campo.sites.length ? (
                      <span className="text-[12px] text-texto-3">
                        Solo los sitios con un {variable.equipo}.
                      </span>
                    ) : null}
                  </label>
                )
              ) : null}
            </div>
          </Tarjeta>
        ) : null}

        {p && objetivo ? (
          <Tarjeta titulo="3. Desde qué valor">
            <div className="flex flex-wrap items-end gap-4">
              <label className="flex flex-col gap-1.5">
                <span className={ETIQUETA}>
                  {p.variable === "sin_datos"
                    ? "Horas sin datos"
                    : `${variable?.nombre ?? ""} ${p.condition.op === ">=" || p.condition.op === ">" ? "desde" : "hasta"}`}
                </span>
                <span className="flex items-center gap-2">
                  <input
                    inputMode="decimal"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    placeholder={
                      p.variable === "agua_util" ? "umbral del lote" : ""
                    }
                    aria-invalid={!numeroBien}
                    className="h-10 w-36 rounded-lg border border-borde bg-superficie px-3 text-[14px] text-tinta tabular-nums"
                  />
                  <span className="text-[13px] text-texto-2">
                    {variable?.unidad}
                  </span>
                </span>
              </label>
              {CON_DURACION.has(p.variable) ? (
                <label className="flex flex-col gap-1.5">
                  <span className={ETIQUETA}>Durante</span>
                  <span className="flex items-center gap-2">
                    <input
                      inputMode="decimal"
                      value={duracionH}
                      onChange={(e) => setDuracionH(e.target.value)}
                      placeholder="0"
                      aria-invalid={!duracionBien}
                      className="h-10 w-24 rounded-lg border border-borde bg-superficie px-3 text-[14px] text-tinta tabular-nums"
                    />
                    <span className="text-[13px] text-texto-2">h</span>
                  </span>
                </label>
              ) : null}
            </div>
            {p.variable === "agua_util" ? (
              <p className="mt-2 text-[12px] text-texto-3">
                Vacío: usa el umbral de riego del lote de cada sitio.
              </p>
            ) : null}
            {!numeroBien || !duracionBien ? (
              <p className="mt-2 text-[12.5px] text-error">Revisá el número.</p>
            ) : null}

            <div className="mt-4 border-t border-linea pt-3">
              <p className={ETIQUETA}>Prueba con los últimos 30 días</p>
              <p className="mt-1 text-[13.5px] text-tinta" aria-live="polite">
                {probando || (regla && !prueba)
                  ? "Probando…"
                  : prueba
                    ? textoPrueba(prueba)
                    : "—"}
              </p>
              {prueba?.disponible && prueba.cantidad > 0 ? (
                <p className="mt-1 text-[12px] text-texto-3">
                  Con las lecturas válidas y la calibración de hoy.
                </p>
              ) : null}
            </div>
          </Tarjeta>
        ) : null}

        {p ? (
          <div className="flex gap-2">
            <Boton disabled={!regla} onClick={guardar}>
              Guardar alerta
            </Boton>
            <Boton variante="secundario" onClick={() => navegar("/alertas")}>
              Cancelar
            </Boton>
          </div>
        ) : null}
      </Contenido>
    </>
  );
}
