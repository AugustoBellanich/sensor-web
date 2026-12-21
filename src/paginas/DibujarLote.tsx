// Dibujar sobre el mapa satelital (D-34), como en la app: un lote nuevo, redibujar un lote o el
// perímetro del campo (?perimetro=1). Un clic agrega una esquina; arrastrar una esquina la mueve;
// clic en una esquina la elige para borrarla. También como círculo o sector, para pivotes (D-152). A la derecha, la superficie, los avisos (lotes que se
// pisan, sitios afuera; R52) y lo que se guarda: el lote lleva nombre y desde cuándo vale la forma (la
// anterior queda en el historial, o se reemplaza si es una corrección del dibujo); el perímetro no
// lleva historial. Un archivo con varios polígonos puede crear todos los lotes de una vez (D-145).
import { Check, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";

import { AvisosForma } from "@/componentes/AvisosForma";
import { ImportarPoligono } from "@/componentes/ImportarPoligono";
import { FormaLote } from "@/componentes/FormaLote";
import { aLatLng, MapaDibujo, type Referencia } from "@/componentes/MapaDibujo";
import { useGuia } from "@/componentes/Guia";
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
  anillo,
  crearLote,
  detalleCampo,
  perimetroCampo,
  redibujarLote,
  renombrarLote,
  textoHa,
  type DetalleCampo,
} from "@/datos/campos";
import { loteConNombre } from "@/datos/nombreLote";
import { aGeoJson, areaHa, dentro, desdeGeoJson, seCruza, type Punto } from "@/datos/geo";
import { fechaHoraArg } from "@/datos/grafico";
import type { PoligonoImportado } from "@/datos/importarPoligono";
import { avisosForma, crearLotes, revisarForma } from "@/datos/lotes";
import { fechaArgHoy } from "@/datos/riego";
import { textoNumero } from "@/datos/circulo";
import { useConsulta } from "@/datos/useConsulta";
import { useForma } from "@/datos/useForma";

const fecha = (t: string) =>
  fechaHoraArg(t).slice(0, 10).split("-").reverse().join("/");

export function DibujarLote() {
  const { campo: campoId = "" } = useParams();
  const [q] = useSearchParams();
  const esPerimetro = q.get("perimetro") === "1";
  const loteId = esPerimetro ? null : q.get("lote");
  const c = useConsulta(useCallback(() => detalleCampo(campoId), [campoId]));
  const k = c.datos?.campo ?? null;
  const lote = loteId ? (k?.plots.find((l) => l.id === loteId) ?? null) : null;
  const titulo = esPerimetro
    ? "Perímetro del campo"
    : lote
      ? `Redibujar ${lote.name}`
      : "Nuevo lote";
  return (
    <>
      <Barra
        migas={[
          { texto: "Campos", a: "/campos" },
          { texto: k?.name ?? "Campo", a: `/campo/${campoId}` },
          ...(esPerimetro ? [{ texto: "Editar", a: `/campo/${campoId}/editar` }] : []),
          ...(lote
            ? [{ texto: lote.name, a: `/campo/${campoId}/lote/${lote.id}` }]
            : []),
          {
            texto: esPerimetro
              ? "Perímetro del campo"
              : lote
                ? "Redibujar"
                : "Nuevo lote",
          },
        ]}
      />
      <Contenido>
        <Aviso mensaje={c.error} />
        {c.cargando && !k ? <Cargando /> : null}
        {k && !k.can_edit ? (
          <Aviso
            tipo="aviso"
            mensaje="Solo el dueño y los editores del campo dibujan lotes."
          />
        ) : null}
        {k && k.can_edit && (!loteId || lote) ? (
          <>
            <Titulo titulo={titulo} />
            <Editor key={loteId ?? "nuevo"} campo={k} loteId={loteId} esPerimetro={esPerimetro} />
          </>
        ) : null}
      </Contenido>
    </>
  );
}

/** El perímetro y los otros lotes del campo, de referencia en el mapa. */
export function referenciasDelCampo(campo: DetalleCampo, sin: string[] = [], conPerimetro = true): Referencia[] {
  return [
    ...(conPerimetro && campo.boundary
      ? [{ id: "perimetro", puntos: anillo(campo.boundary), estilo: "perimetro" as const }]
      : []),
    ...campo.plots
      .filter((l) => l.boundary && !sin.includes(l.id))
      .map((l) => ({ id: l.id, puntos: anillo(l.boundary), estilo: "otro" as const })),
  ];
}

/** Todo lo dibujado del campo, para encuadrar el mapa al abrir. */
export function encuadreDelCampo(campo: DetalleCampo, extra: Punto[] = []): [number, number][] {
  const todo = [
    ...extra.map(aLatLng),
    ...(campo.boundary ? anillo(campo.boundary) : []),
    ...campo.plots.flatMap((l) => (l.boundary ? anillo(l.boundary) : [])),
  ];
  if (!todo.length && campo.lat != null && campo.lng != null) todo.push([campo.lat, campo.lng]);
  return todo;
}

function Editor({
  campo,
  loteId,
  esPerimetro,
}: {
  campo: DetalleCampo;
  loteId: string | null;
  esPerimetro: boolean;
}) {
  useGuia("dibujar", true);
  const navegar = useNavigate();
  const lote = loteId
    ? (campo.plots.find((l) => l.id === loteId) ?? null)
    : null;
  const forma = useForma(() => desdeGeoJson(esPerimetro ? campo.boundary : lote?.boundary));
  const { puntos } = forma;
  const [elegido, setElegido] = useState<number | null>(null);
  const [nombre, setNombre] = useState(lote?.name ?? "");
  const [tipo, setTipo] = useState<"cambio" | "correccion">("cambio");
  const [desde, setDesde] = useState(fechaArgHoy());
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Esquinas cargadas desde un archivo o escritas: el mapa se vuelve a encuadrar sobre ellas.
  const [cargado, setCargado] = useState<{ origen: string; vez: number; esquinas: number } | null>(null);
  const [varios, setVarios] = useState<{ archivo: string; poligonos: PoligonoImportado[] } | null>(null);
  // Un id por lote nuevo: si se guarda dos veces (doble clic, corte), la base no lo crea dos veces.
  const [idNuevo] = useState(() => crypto.randomUUID());

  const area = areaHa(puntos);
  const cruzado = seCruza(puntos);
  const fueraDelCampo =
    !esPerimetro &&
    !!campo.boundary &&
    puntos.length >= 3 &&
    puntos.some((p) => !dentro(p, desdeGeoJson(campo.boundary)));
  const encuadre = useMemo(
    () => encuadreDelCampo(campo, puntos),
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (varios)
    return (
      <ImportarVarios
        campo={campo}
        archivo={varios.archivo}
        poligonos={varios.poligonos}
        alCancelar={() => setVarios(null)}
      />
    );

  async function guardar() {
    setError(null);
    if (puntos.length < 3)
      return setError(forma.modo === "circulo" ? "Marcá el centro y el borde del círculo." : "Marcá al menos tres esquinas.");
    if (cruzado)
      return setError("Dos lados se cruzan: mové o borrá una esquina.");
    if (!esPerimetro && nombre.trim() && loteConNombre(campo.plots, nombre, lote?.id))
      return setError(`Ya hay un lote «${nombre.trim()}» en el campo: elegí otro nombre.`);
    setGuardando(true);
    const borde = aGeoJson(puntos);
    if (esPerimetro) {
      const r = await perimetroCampo(campo.id, borde);
      setGuardando(false);
      if (!r.ok) return setError(r.mensaje);
      return navegar(`/campo/${campo.id}/editar`);
    }
    if (lote) {
      if (nombre.trim() && nombre.trim() !== lote.name) {
        const n = await renombrarLote(lote.id, nombre);
        if (!n.ok) {
          setGuardando(false);
          return setError(n.mensaje);
        }
      }
      const f = tipo === "correccion" ? lote.shape_since : desde;
      if (!f) {
        setGuardando(false);
        return setError("Elegí una fecha válida.");
      }
      const r = await redibujarLote(lote.id, borde, f);
      setGuardando(false);
      if (!r.ok) return setError(r.mensaje);
      return navegar(`/campo/${campo.id}/lote/${lote.id}`);
    }
    const r = await crearLote(campo.id, nombre, borde, desde, idNuevo);
    setGuardando(false);
    if (!r.ok) return setError(r.mensaje);
    navegar(`/campo/${campo.id}/lote/${r.id}`);
  }

  async function borrarPerimetro() {
    setGuardando(true);
    const r = await perimetroCampo(campo.id, null);
    setGuardando(false);
    if (!r.ok) return setError(r.mensaje);
    navegar(`/campo/${campo.id}/editar`);
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      <div data-guia="mapa" className="min-w-0 flex-[3_1_560px]">
        <MapaDibujo
          puntos={puntos}
          alCambiar={forma.setEsquinas}
          circulo={forma.modo === "circulo" ? { valor: forma.circulo, alCambiar: forma.setCirculo } : undefined}
          elegido={elegido}
          alElegir={setElegido}
          referencias={esPerimetro ? referenciasDelCampo(campo, [], false) : referenciasDelCampo(campo, loteId ? [loteId] : [])}
          encuadre={cargado ? puntos.map(aLatLng) : encuadre}
          vez={cargado?.vez ?? 0}
        />
      </div>
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 lg:sticky lg:top-[84px]">
        <Tarjeta
          titulo={textoHa(area)}
          derecha={
            <span className="text-xs text-texto-3">
              {forma.modo === "circulo"
                ? forma.circulo.radio == null
                  ? "círculo"
                  : `radio ${textoNumero(forma.circulo.radio)} m`
                : puntos.length === 1
                  ? "1 esquina"
                  : `${puntos.length} esquinas`}
            </span>
          }
        >
          <FormaLote forma={forma} elegido={elegido} alElegir={setElegido} />
          {cruzado ? (
            <div className="mt-3">
              <Aviso mensaje="Dos lados se cruzan: la base no lo acepta. Mové o borrá una esquina." />
            </div>
          ) : null}
          {fueraDelCampo ? (
            <div className="mt-3">
              <Aviso
                tipo="aviso"
                mensaje="Parte del lote queda fuera del perímetro del campo. Se puede guardar, pero revisá el dibujo."
              />
            </div>
          ) : null}
          {!esPerimetro ? (
            <div className="mt-3">
              <AvisosForma campo={campo.id} lote={lote?.id ?? null} puntos={puntos} />
            </div>
          ) : null}
          {cargado && puntos.length ? (
            <div className="mt-3">
              <Aviso
                tipo="aviso"
                mensaje={`Cargado de ${cargado.origen}: ${cargado.esquinas} esquinas. Revisalo en el mapa antes de guardar.`}
              />
            </div>
          ) : null}
        </Tarjeta>
        <ImportarPoligono
          deshabilitado={guardando}
          alCargar={(nuevos, origen) => {
            forma.cargar(nuevos);
            setElegido(null);
            setCargado((c) => ({ origen, vez: (c?.vez ?? 0) + 1, esquinas: nuevos.length }));
          }}
          alCargarVarios={
            !esPerimetro && !lote
              ? (poligonos, archivo) => setVarios({ poligonos, archivo })
              : undefined
          }
        />
        {!esPerimetro ? (
          <Tarjeta titulo="Datos del lote">
            <div className="flex flex-col gap-4">
              <Campo
                etiqueta="Nombre del lote"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej.: Lote 3, Cuadro norte"
              />
              {lote ? (
                <Segmento
                  etiqueta="Tipo de cambio"
                  opciones={
                    [
                      { valor: "cambio", texto: "El lote cambió" },
                      { valor: "correccion", texto: "Corrijo el dibujo" },
                    ] as const
                  }
                  valor={tipo}
                  alCambiar={setTipo}
                />
              ) : null}
              {lote && tipo === "correccion" ? (
                <p className="text-[13px] text-texto-2">
                  Se reemplaza la forma vigente
                  {lote.shape_since
                    ? ` (desde el ${fecha(lote.shape_since)})`
                    : ""}{" "}
                  sin guardar la anterior. Usalo para arreglar un dibujo mal
                  hecho.
                </p>
              ) : (
                <Campo
                  etiqueta={
                    lote ? "La forma nueva vale desde" : "Vigente desde"
                  }
                  type="date"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                  ayuda={
                    lote
                      ? "La forma anterior queda guardada hasta ese día. Si el lote se partió en dos o se juntó con otro, usá Dividir o Unir desde el lote."
                      : "Ej.: inicio de campaña."
                  }
                />
              )}
            </div>
          </Tarjeta>
        ) : null}
        <Aviso mensaje={error} />
        <div className="flex flex-wrap gap-2">
          <Boton
            icono={Check}
            cargando={guardando}
            disabled={
              puntos.length < 3 ||
              cruzado ||
              (!esPerimetro && !lote && !nombre.trim())
            }
            onClick={guardar}
          >
            {esPerimetro
              ? "Guardar perímetro"
              : lote
                ? "Guardar lote"
                : "Crear lote"}
          </Boton>
          <Boton variante="secundario" onClick={() => navegar(-1)}>
            Cancelar
          </Boton>
          {esPerimetro && campo.boundary ? (
            <Boton variante="texto" icono={Trash2} onClick={borrarPerimetro}>
              Borrar el perímetro
            </Boton>
          ) : null}
        </div>
      </div>
    </div>
  );
}

type Importado = { nombre: string; puntos: Punto[]; incluir: boolean; cruzado: boolean; avisos: string[] | null };

/** Varios polígonos de un archivo como lotes nuevos: se revisan los nombres y se crean todos juntos. */
function ImportarVarios({
  campo,
  archivo,
  poligonos,
  alCancelar,
}: {
  campo: DetalleCampo;
  archivo: string;
  poligonos: PoligonoImportado[];
  alCancelar: () => void;
}) {
  const navegar = useNavigate();
  const [lista, setLista] = useState<Importado[]>(() =>
    poligonos.map((p) => {
      const cruzado = seCruza(p.puntos);
      return { nombre: p.nombre, puntos: p.puntos, incluir: !cruzado, cruzado, avisos: null };
    }),
  );
  const [desde, setDesde] = useState(fechaArgHoy());
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const elegidos = lista.filter((x) => x.incluir);
  const encuadre = useMemo(() => poligonos.flatMap((p) => p.puntos.map(aLatLng)), [poligonos]);

  // Avisos de superposición de cada polígono con los lotes que ya están (hasta 60, para no cargar la base).
  useEffect(() => {
    if (poligonos.length > 60) return;
    let vigente = true;
    void Promise.all(
      poligonos.map((p) =>
        seCruza(p.puntos) ? Promise.resolve(null) : revisarForma(campo.id, aGeoJson(p.puntos)).then((r) => r.revision),
      ),
    ).then((rs) => {
      if (!vigente) return;
      setLista((l) => l.map((x, i) => ({ ...x, avisos: rs[i] ? avisosForma({ ...rs[i]!, sites_outside: [] }) : [] })));
    });
    return () => {
      vigente = false;
    };
  }, [campo.id, poligonos]);

  async function crear() {
    setError(null);
    const sinNombre = elegidos.find((x) => !x.nombre.trim());
    if (sinNombre) return setError("Todos los lotes necesitan un nombre.");
    const repetido = elegidos.find(
      (x, i) => loteConNombre(campo.plots, x.nombre) || loteConNombre(elegidos.slice(0, i).map((y, j) => ({ id: String(j), name: y.nombre })), x.nombre),
    );
    if (repetido) return setError(`El nombre «${repetido.nombre.trim()}» se repite o ya lo usa un lote del campo: cambialo.`);
    setGuardando(true);
    const r = await crearLotes(
      campo.id,
      elegidos.map((x) => ({ name: x.nombre.trim(), boundary: aGeoJson(x.puntos) })),
      desde,
    );
    setGuardando(false);
    if (!r.ok) return setError(r.mensaje);
    navegar(`/campo/${campo.id}`);
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="min-w-0 flex-[3_1_560px]">
        <MapaDibujo
          puntos={[]}
          alCambiar={() => {}}
          elegido={null}
          alElegir={() => {}}
          dibujando={false}
          referencias={[
            ...referenciasDelCampo(campo),
            ...lista.map((x, i) => ({
              id: `importado-${i}`,
              puntos: x.puntos.map(aLatLng),
              estilo: x.incluir ? ("hecho" as const) : ("otro" as const),
              nombre: x.nombre,
            })),
          ]}
          encuadre={encuadre}
        />
      </div>
      <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-4 lg:sticky lg:top-[84px]">
        <Tarjeta
          titulo={`${elegidos.length} de ${lista.length} lotes`}
          derecha={<span className="text-xs text-texto-3">{archivo}</span>}
        >
          <div className="flex max-h-[46vh] flex-col overflow-y-auto">
            {lista.map((x, i) => (
              <div key={i} className="flex flex-col gap-1 border-t border-separador py-2 first:border-t-0">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#0369a1]"
                    checked={x.incluir}
                    disabled={x.cruzado}
                    aria-label={`Crear ${x.nombre}`}
                    onChange={(e) => setLista((l) => l.map((y, j) => (j === i ? { ...y, incluir: e.target.checked } : y)))}
                  />
                  <input
                    value={x.nombre}
                    aria-label="Nombre del lote"
                    onChange={(e) => setLista((l) => l.map((y, j) => (j === i ? { ...y, nombre: e.target.value } : y)))}
                    className="h-[30px] min-w-0 flex-1 rounded-md border border-linea px-2 text-[13px] outline-none focus:ring-2 focus:ring-acento-oscuro"
                  />
                  <span className="shrink-0 text-xs text-texto-3">{textoHa(areaHa(x.puntos))}</span>
                </div>
                {x.cruzado ? <span className="text-xs text-error">El borde se cruza: no se puede crear así.</span> : null}
                {x.avisos?.map((a) => (
                  <span key={a} className="text-xs text-[#b45309]">
                    {a}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </Tarjeta>
        <Tarjeta titulo="Datos de los lotes">
          <Campo
            etiqueta="Vigentes desde"
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            ayuda="Se crean todos o ninguno. Después, cada lote se ajusta, se renombra o se le carga el cultivo desde su ficha."
          />
        </Tarjeta>
        <Aviso mensaje={error} />
        <div className="flex flex-wrap gap-2">
          <Boton icono={Check} cargando={guardando} disabled={!elegidos.length} onClick={crear}>
            {elegidos.length === 1 ? "Crear 1 lote" : `Crear ${elegidos.length} lotes`}
          </Boton>
          <Boton variante="secundario" onClick={alCancelar}>
            Volver
          </Boton>
        </div>
      </div>
    </div>
  );
}
