// Cubierta de un lote (D-148 a D-150, D-153), como en la app: invernadero, macrotúnel, microtúnel o
// malla, desde una fecha. Misma fecha que la vigente = corrección; fecha posterior = cambio (la
// anterior queda en el historial); "A cielo abierto" la saca. Si hay lluvias cargadas que bajo la
// cubierta nueva no cuentan, la base las informa y se confirman para anularlas con motivo.
import { Save } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";

import { Barra, Contenido } from "@/componentes/Marco";
import { Aviso, Boton, Campo, Cargando, Tarjeta, Titulo } from "@/componentes/ui";
import { detalleCampo, type DetalleCampo } from "@/datos/campos";
import {
  AYUDA_TIPO_CUBIERTA,
  cubiertasLote,
  guardarCubierta,
  NOMBRE_TIPO_CUBIERTA,
  TIPOS_CUBIERTA,
  type Cubierta,
  type TipoCubierta,
} from "@/datos/cubierta";
import { fechaArgHoy } from "@/datos/riego";
import { useConsulta } from "@/datos/useConsulta";

const fecha = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

export function CubiertaLote() {
  const { campo: campoId = "", id: loteId = "" } = useParams();
  const c = useConsulta(
    useCallback(async () => {
      const [d, h] = await Promise.all([detalleCampo(campoId), cubiertasLote(loteId)]);
      return { campo: d.campo, cubiertas: h.cubiertas, error: d.error ?? h.error };
    }, [campoId, loteId]),
  );
  const k = c.datos?.campo ?? null;
  const lote = k?.plots.find((p) => p.id === loteId) ?? null;
  return (
    <>
      <Barra
        migas={[
          { texto: "Inicio", a: "/" },
          { texto: k?.name ?? "Campo", a: `/campo/${campoId}` },
          { texto: lote?.name ?? "Lote", a: `/campo/${campoId}/lote/${loteId}` },
          { texto: "Cubierta del cultivo" },
        ]}
      />
      <Contenido ancho={1080}>
        <Aviso mensaje={c.error} />
        {c.cargando && !k ? <Cargando /> : null}
        {k && !k.can_edit ? (
          <Aviso tipo="aviso" mensaje="Solo el dueño y los editores del campo cambian la cubierta del lote." />
        ) : null}
        {k && k.can_edit && lote && c.datos ? (
          <Formulario key={c.datos.cubiertas.length} loteId={loteId} campo={k} historial={c.datos.cubiertas} />
        ) : null}
      </Contenido>
    </>
  );
}

function Formulario({
  loteId,
  campo,
  historial,
}: {
  loteId: string;
  campo: DetalleCampo;
  historial: Cubierta[];
}) {
  const navegar = useNavigate();
  const lote = campo.plots.find((p) => p.id === loteId)!;
  const vigente = historial.find((h) => !h.valid_to) ?? null;
  const [tipo, setTipo] = useState<TipoCubierta | null>(vigente?.kind ?? null);
  const [notas, setNotas] = useState(vigente?.notes ?? "");
  const [desde, setDesde] = useState(vigente?.valid_from ?? fechaArgHoy());
  const [error, setError] = useState<string | null>(null);
  const [lluvias, setLluvias] = useState<{ cantidad: number; dias: string } | null>(null);
  const [guardando, setGuardando] = useState(false);

  const esCorreccion = !!vigente && desde === vigente.valid_from;
  const sinCambios = !vigente && !tipo;

  async function guardar(ev: FormEvent | null, anular = false) {
    ev?.preventDefault();
    if (!desde) return setError("Poné desde cuándo.");
    if (sinCambios) return setError("Elegí el tipo de cubierta.");
    setError(null);
    setGuardando(true);
    const r = await guardarCubierta(loteId, tipo, desde, notas.trim() || null, anular);
    setGuardando(false);
    if (r.ok) return navegar(`/campo/${campo.id}/lote/${loteId}`);
    if (r.lluvias) {
      setLluvias(r.lluvias);
      return;
    }
    setError(r.mensaje);
  }

  return (
    <>
      <Titulo
        titulo={`Cubierta del cultivo · ${lote.name}`}
        datos={
          <span>
            {vigente
              ? `${NOMBRE_TIPO_CUBIERTA[vigente.kind]} desde el ${fecha(vigente.valid_from)}`
              : "A cielo abierto"}
          </span>
        }
      />
      <form onSubmit={(e) => void guardar(e)} className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
          <Tarjeta titulo="Tipo de cubierta">
            <div className="flex flex-wrap gap-2">
              {[null, ...TIPOS_CUBIERTA].map((t) => (
                <button
                  key={t ?? "abierto"}
                  type="button"
                  onClick={() => {
                    setTipo(t);
                    setLluvias(null);
                    setError(null);
                  }}
                  aria-pressed={tipo === t}
                  className={`h-8 rounded-full border px-3 text-[13px] transition-colors ${tipo === t ? "border-boton bg-boton text-white" : "border-linea bg-tarjeta text-texto-2 hover:text-tinta"}`}
                >
                  {t ? NOMBRE_TIPO_CUBIERTA[t] : "A cielo abierto"}
                </button>
              ))}
            </div>
            <p className="mt-3 text-[13px] text-texto-2">
              {tipo
                ? AYUDA_TIPO_CUBIERTA[tipo]
                : vigente
                  ? "Se saca la cubierta desde la fecha elegida: la lluvia vuelve a contar."
                  : "El lote está a cielo abierto."}
            </p>
          </Tarjeta>
          <Tarjeta titulo="Vigencia">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo
                etiqueta="Notas (opcional)"
                value={notas}
                maxLength={500}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Ej.: nave 2, polietileno de 150 µm"
              />
              <Campo
                etiqueta="Desde"
                type="date"
                value={desde}
                max={fechaArgHoy()}
                onChange={(e) => {
                  setDesde(e.target.value);
                  setLluvias(null);
                  setError(null);
                }}
                ayuda={
                  vigente
                    ? esCorreccion
                      ? tipo
                        ? "Misma fecha que la cubierta actual: se corrige, no se agrega otra."
                        : "Misma fecha en que empezó: se borra, como si no se hubiera cargado."
                      : "La cubierta actual queda en el historial hasta esta fecha."
                    : "Desde cuándo el lote está bajo cubierta."
                }
              />
            </div>
          </Tarjeta>
          {lluvias ? (
            <Tarjeta titulo="Lluvias ya cargadas">
              <p className="text-[13px] text-texto-2">
                Hay {lluvias.cantidad === 1 ? "una lluvia cargada" : `${lluvias.cantidad} lluvias cargadas`} desde esa
                fecha ({lluvias.dias}). Bajo esta cubierta{" "}
                {lluvias.cantidad === 1 ? "no cuenta: se anula" : "no cuentan: se anulan"} con el motivo «Lote bajo
                cubierta» y {lluvias.cantidad === 1 ? "queda" : "quedan"} en el historial.
              </p>
              <div className="mt-3 flex gap-2">
                <Boton type="button" cargando={guardando} onClick={() => void guardar(null, true)}>
                  Anular y guardar
                </Boton>
                <Boton type="button" variante="secundario" onClick={() => setLluvias(null)}>
                  Volver
                </Boton>
              </div>
            </Tarjeta>
          ) : null}
          <Aviso mensaje={error} />
          {lluvias ? null : (
            <div className="flex gap-2">
              <Boton type="submit" icono={Save} cargando={guardando} disabled={sinCambios}>
                Guardar
              </Boton>
              <Boton type="button" variante="secundario" onClick={() => navegar(-1)}>
                Cancelar
              </Boton>
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-[2_1_300px] flex-col gap-4 lg:sticky lg:top-[84px]">
          <Tarjeta titulo="Qué cambia">
            <ul className="flex list-disc flex-col gap-1.5 pl-4 text-[13px] text-texto-2">
              <li>Invernadero y macrotúnel: la lluvia no se carga en el lote; en «todo el campo» se saltea.</li>
              <li>Microtúnel y malla: la lluvia se carga igual.</li>
              <li>
                Un C01 dentro de un lote cubierto mide el clima de adentro: la ficha del sitio muestra horas de humedad
                alta, temperatura alta y DPV.
              </li>
              <li>El riego, el cultivo y el cuaderno no cambian.</li>
            </ul>
          </Tarjeta>
          {historial.some((h) => h.valid_to) ? (
            <Tarjeta titulo="Cubiertas anteriores">
              {historial
                .filter((h) => h.valid_to)
                .map((h) => (
                  <p key={h.id} className="border-t border-separador py-2 text-[13px] text-texto-2 first:border-t-0">
                    {fecha(h.valid_from)} a {fecha(h.valid_to!)} · {NOMBRE_TIPO_CUBIERTA[h.kind]}
                    {h.notes ? ` · ${h.notes}` : ""}
                  </p>
                ))}
            </Tarjeta>
          ) : null}
        </div>
      </form>
    </>
  );
}
