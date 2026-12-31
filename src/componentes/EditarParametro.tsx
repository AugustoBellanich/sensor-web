// Ventana de un parámetro que se edita (D-203): valor nuevo con su fuente o su ensayo, el motivo y las versiones anteriores.
// Admin edita; staff ve las versiones. La base vuelve a controlar todo (set_parameter).
import { Save, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { Aviso, Boton, Campo, Cargando, Estado, Segmento } from "@/componentes/ui";
import {
  armarPedido, BORRADOR_VACIO, borradorDe, coincideConFuente, diaDeVersion, esFactorP, FUENTE_NUEVA, guardarParametro, TEXTO_BASE, textoDaFuente, textoLotes,
  textoValor, TIPOS_FUENTE, umbralDeP, versionesParametro, type Borrador, type Catalogo, type FuenteReferencia, type Parametro, type VersionParametro,
} from "@/datos/parametros";
import { leerNumero } from "@/datos/riego";
import { useConsulta } from "@/datos/useConsulta";

const ROTULO = "text-xs font-bold tracking-wider text-texto uppercase";
const CAJA = "rounded-campo border border-borde bg-superficie px-3 text-[15px] text-tinta";
const TIPO_ESTADO = { coincide: "ok", difiere: "aviso", medido: "gris" } as const;
const citar = (f: FuenteReferencia) => `${f.authors}${f.year ? `, ${f.year}` : ""}. ${f.title}`;

type Props = { p: Parametro; catalogo: Catalogo; puedeEditar: boolean; alCerrar: () => void; alGuardar: () => void };

export function EditarParametro({ p, catalogo, puedeEditar, alCerrar, alGuardar }: Props) {
  const [b, setB] = useState<Borrador>(BORRADOR_VACIO);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const formulario = useRef<HTMLFormElement>(null);
  const v = useConsulta(useCallback(() => versionesParametro(p.key), [p.key]));
  const versiones = v.datos?.versiones ?? [];

  // Con algo escrito se cierra solo con "Cancelar": un clic afuera no borra el formulario.
  const escrito = JSON.stringify(b) !== JSON.stringify(BORRADOR_VACIO);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && !escrito && alCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [escrito, alCerrar]);

  const poner = (x: Partial<Borrador>) => {
    setB((a) => ({ ...a, ...x }));
    setError(null);
  };

  /** Repone una versión y lleva al formulario, que queda más arriba. */
  function volverA(x: VersionParametro) {
    poner(borradorDe(x));
    formulario.current?.scrollIntoView({ block: "start" });
    formulario.current?.querySelector("input")?.focus();
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const r = armarPedido(p, b);
    if ("falta" in r) return setError(r.falta);
    setGuardando(true);
    const g = await guardarParametro(r.pedido);
    setGuardando(false);
    if (!g.ok) return setError(g.mensaje);
    alGuardar();
    alCerrar();
  }

  const titulo = esFactorP(p) ? `Factor p: ${p.label}` : p.label;
  return (
    <div
      className="fixed inset-0 z-[1200] flex items-start justify-center overflow-y-auto bg-[rgba(15,23,42,0.55)] p-4 sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && !escrito && alCerrar()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="flex w-full max-w-[560px] flex-col gap-4 rounded-xl border border-linea bg-tarjeta p-5 shadow-[0_16px_40px_rgba(15,23,42,0.22)] sm:max-h-[calc(100dvh-2rem)] sm:overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-tinta">{titulo}</h2>
            <p className="text-[13px] text-texto-2">
              {p.value == null ? "Usa el valor general" : `En uso: ${textoValor(p.value, p.unit)}`}
              {p.version ? ` · versión ${p.version}` : ""}
            </p>
          </div>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="-mt-1 -mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-chico text-texto-3 hover:text-texto">
            <X size={18} aria-hidden />
          </button>
        </div>
        {puedeEditar ? (
          <form ref={formulario} onSubmit={guardar} className="flex flex-col gap-4">
            <Formulario p={p} catalogo={catalogo} b={b} poner={poner} />
            <Aviso mensaje={error} />
            <div className="flex flex-wrap justify-end gap-2">
              <Boton variante="secundario" onClick={alCerrar} disabled={guardando}>
                Cancelar
              </Boton>
              <Boton type="submit" icono={Save} cargando={guardando}>
                Guardar versión {(p.version ?? 0) + 1}
              </Boton>
            </div>
          </form>
        ) : null}
        {p.version ? (
          <section>
            <h3 className="mb-1 text-[13px] font-semibold text-tinta">Versiones</h3>
            <Aviso mensaje={v.error} />
            {v.cargando ? <Cargando /> : null}
            {versiones.map((x, i) => (
              <Version key={x.version} x={x} unidad={p.unit} fuentes={catalogo.sources} enUso={i === 0} alVolver={puedeEditar && i > 0 ? () => volverA(x) : undefined} />
            ))}
          </section>
        ) : null}
      </div>
    </div>
  );
}

function Formulario({ p, catalogo, b, poner }: { p: Parametro; catalogo: Catalogo; b: Borrador; poner: (x: Partial<Borrador>) => void }) {
  const coincide = coincideConFuente(b);
  const leidas = catalogo.sources.filter((f) => f.read_on).sort((x, y) => x.authors.localeCompare(y.authors, "es"));
  return (
    <>
      <Campo etiqueta="Valor nuevo" inputMode="decimal" autoFocus value={b.valor} onChange={(e) => poner({ valor: e.target.value })} ayuda={efecto(p, catalogo, b)} />
      <div className="flex flex-col gap-2">
        <span className={ROTULO}>Respaldo</span>
        <div>
          <Segmento
            etiqueta="Respaldo"
            opciones={[
              { valor: "fuente", texto: "De una fuente" },
              { valor: "medido", texto: "Medido por el proyecto" },
            ]}
            valor={b.medido ? "medido" : "fuente"}
            alCambiar={(x) => poner({ medido: x === "medido" })}
          />
        </div>
      </div>
      {b.medido ? (
        <Campo etiqueta="Ensayo" placeholder="Documento, planilla o carpeta" value={b.ensayo} onChange={(e) => poner({ ensayo: e.target.value })} />
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor="fuente-parametro" className={ROTULO}>
              Fuente
            </label>
            <select id="fuente-parametro" value={b.fuente} onChange={(e) => poner({ fuente: e.target.value })} className={`h-12 w-full ${CAJA}`}>
              <option value="">Elegí una fuente</option>
              <option value={FUENTE_NUEVA}>Agregar una fuente</option>
              {leidas.map((f) => (
                <option key={f.code} value={f.code}>
                  {citar(f)}
                </option>
              ))}
            </select>
          </div>
          {b.fuente === FUENTE_NUEVA ? (
            <div className="flex flex-col gap-3 rounded-xl border border-linea p-3.5">
              <p className="text-xs text-texto-2">Cargala después de leerla: queda con la fecha de hoy.</p>
              <Campo etiqueta="Título" value={b.titulo} onChange={(e) => poner({ titulo: e.target.value })} />
              <Campo etiqueta="Autores" value={b.autores} onChange={(e) => poner({ autores: e.target.value })} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Año" inputMode="numeric" value={b.anio} onChange={(e) => poner({ anio: e.target.value })} />
                <div className="flex flex-col gap-2">
                  <label htmlFor="tipo-fuente" className={ROTULO}>
                    Tipo
                  </label>
                  <select id="tipo-fuente" value={b.tipo} onChange={(e) => poner({ tipo: e.target.value })} className={`h-12 w-full ${CAJA}`}>
                    {TIPOS_FUENTE.map((t) => (
                      <option key={t.valor} value={t.valor}>
                        {t.texto}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Campo etiqueta="Enlace" inputMode="url" placeholder="https://" ayuda="Si tiene DOI, conviene usar ese enlace." value={b.enlace} onChange={(e) => poner({ enlace: e.target.value })} />
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="La fuente da" inputMode="decimal" value={b.desde} onChange={(e) => poner({ desde: e.target.value })} />
              <Campo etiqueta="Hasta" inputMode="decimal" placeholder="Si es un rango" value={b.hasta} onChange={(e) => poner({ hasta: e.target.value })} />
            </div>
            {coincide == null ? null : <Estado tipo={coincide ? "ok" : "aviso"}>{TEXTO_BASE[coincide ? "coincide" : "difiere"]}</Estado>}
          </div>
        </>
      )}
      <div className="flex flex-col gap-2">
        <label htmlFor="motivo-parametro" className={ROTULO}>
          Motivo
        </label>
        <textarea id="motivo-parametro" rows={2} value={b.motivo} onChange={(e) => poner({ motivo: e.target.value })} className={`py-2.5 ${CAJA}`} />
      </div>
    </>
  );
}

/** Qué mueve el valor escrito. En p, el umbral que resulta y cuántos lotes lo usan. */
function efecto(p: Parametro, catalogo: Catalogo, b: Borrador): string {
  const rango = `Entre ${textoValor(p.min ?? null, null)} y ${textoValor(p.max ?? null, p.unit)}.`;
  if (!esFactorP(p)) return `${rango} Recalcula los sitios bajo cubierta, también en fechas pasadas.`;
  const nuevo = leerNumero(b.valor);
  const hoy = p.value ?? catalogo.parameters.find((x) => x.key === "p.general")?.value;
  const lotes = p.plots ? `${p.plots === 1 ? "Lo usa" : "Lo usan"} ${textoLotes(p.plots)}` : "Hoy no lo usa ningún lote";
  if (nuevo == null || nuevo < (p.min ?? 0) || nuevo > (p.max ?? 1) || typeof hoy !== "number") return `${rango} ${lotes}.`;
  return `${lotes}: el umbral de agua útil pasa de ${umbralDeP(hoy)} % a ${umbralDeP(nuevo)} %.`;
}

function Version({ x, unidad, fuentes, enUso, alVolver }: { x: VersionParametro; unidad: string | null; fuentes: FuenteReferencia[]; enUso: boolean; alVolver?: () => void }) {
  const f = fuentes.find((s) => s.code === x.source_code);
  const da = textoDaFuente(x, unidad);
  return (
    <div className="flex flex-col gap-0.5 border-t border-separador py-2 text-xs text-texto-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
        <span className="text-tinta">
          <b className="tabular-nums">{textoValor(x.value, unidad)}</b> · versión {x.version}
          {enUso ? ", en uso" : ""}
        </span>
        {alVolver ? (
          <button type="button" onClick={alVolver} className="font-medium text-acento-oscuro hover:underline">
            Volver a este valor
          </button>
        ) : null}
      </div>
      <Estado tipo={TIPO_ESTADO[x.basis]}>{TEXTO_BASE[x.basis]}</Estado>
      {f ? (
        <p>
          <a href={f.url} target="_blank" rel="noreferrer">
            {citar(f)}
          </a>
          {da ? `. ${da}.` : ""}
        </p>
      ) : null}
      {x.evidence ? <p className="[overflow-wrap:anywhere]">Ensayo: {x.evidence}</p> : null}
      <p>{x.reason}.</p>
      <p className="text-texto-3">
        Desde el {diaDeVersion(x.valid_from)}
        {x.autor?.full_name ? `, ${x.autor.full_name}` : ""}
      </p>
    </div>
  );
}
