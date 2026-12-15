// Dividir un lote en partes desde una fecha (D-145). Cada parte se dibuja (o se carga de un archivo)
// y se agrega a la lista; para empezar, se puede copiar el borde del lote y mover las esquinas. Al
// guardar, el lote original termina ese día, las partes nacen con su forma (y, si se elige, con el
// cultivo y el sistema de riego del original), y cada sitio pasa a la parte que contiene su punto.
import { Check, Copy, Plus, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { ImportarPoligono } from "@/componentes/ImportarPoligono";
import { FormaLote } from "@/componentes/FormaLote";
import { aLatLng, MapaDibujo } from "@/componentes/MapaDibujo";
import { useGuia } from "@/componentes/Guia";
import { Barra, Contenido } from "@/componentes/Marco";
import { Aviso, Boton, Campo, Cargando, Tarjeta, Titulo } from "@/componentes/ui";
import { anillo, detalleCampo, textoHa, type DetalleCampo, type Lote } from "@/datos/campos";
import { aGeoJson, areaHa, dentro, desdeGeoJson, seCruza, type Punto } from "@/datos/geo";
import { dividirLote, type Division } from "@/datos/lotes";
import { fechaArgHoy } from "@/datos/riego";
import { useConsulta } from "@/datos/useConsulta";
import { useForma } from "@/datos/useForma";
import { referenciasDelCampo } from "@/paginas/DibujarLote";
import { AvisoUnidades } from "@/componentes/AvisoUnidades";

export function DividirLote() {
  const { campo: campoId = "", id = "" } = useParams();
  const c = useConsulta(useCallback(() => detalleCampo(campoId), [campoId]));
  const k = c.datos?.campo ?? null;
  const lote = k?.plots.find((l) => l.id === id) ?? null;
  return (
    <>
      <Barra
        migas={[
          { texto: "Campos", a: "/campos" },
          { texto: k?.name ?? "Campo", a: `/campo/${campoId}` },
          { texto: lote?.name ?? "Lote", a: `/campo/${campoId}/lote/${id}` },
          { texto: "Dividir" },
        ]}
      />
      <Contenido>
        <Aviso mensaje={c.error} />
        {c.cargando && !k ? <Cargando /> : null}
        {k && !k.can_edit ? <Aviso tipo="aviso" mensaje="Solo el dueño y los editores del campo dividen lotes." /> : null}
        {k && k.can_edit && lote ? (
          <>
            <Titulo
              titulo={`Dividir ${lote.name}`}
              datos="Dibujá cada parte y agregala a la lista. Para empezar rápido: copiá el borde del lote y mové las esquinas."
            />
            <div className="mb-4">
              <AvisoUnidades campo={k.id} lotes={[lote.id]} accion="dividir" />
            </div>
            <Editor campo={k} lote={lote} />
          </>
        ) : null}
      </Contenido>
    </>
  );
}

type Parte = { nombre: string; puntos: Punto[] };

function Editor({ campo, lote }: { campo: DetalleCampo; lote: Lote }) {
  useGuia("dibujar", true);
  const navegar = useNavigate();
  const [partes, setPartes] = useState<Parte[]>([]);
  const forma = useForma();
  const { puntos } = forma;
  const [elegido, setElegido] = useState<number | null>(null);
  const [nombre, setNombre] = useState(`${lote.name} A`);
  const [desde, setDesde] = useState(fechaArgHoy());
  const [copiar, setCopiar] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<Division | null>(null);
  const [vez, setVez] = useState(0);

  const base = desdeGeoJson(lote.boundary);
  const encuadre = useMemo(() => base.map(aLatLng), [lote.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const sitios = campo.sites.filter((s) => s.plot_id === lote.id && s.lat != null && s.lng != null);
  const sinParte = sitios.filter(
    (s) => !partes.some((p) => dentro({ latitude: s.lat!, longitude: s.lng! }, p.puntos)),
  );
  const suma = partes.reduce((a, p) => a + areaHa(p.puntos), 0);
  const total = areaHa(base);
  const cruzado = seCruza(puntos);
  const letra = (n: number) => String.fromCharCode(65 + (n % 26));

  function agregar() {
    setError(null);
    if (puntos.length < 3) return setError("Falta dibujar la parte.");
    if (cruzado) return setError("Dos lados se cruzan: mové o borrá una esquina.");
    if (!nombre.trim()) return setError("Poné un nombre a la parte.");
    setPartes((x) => [...x, { nombre: nombre.trim(), puntos }]);
    forma.vaciar();
    setElegido(null);
    setNombre(`${lote.name} ${letra(partes.length + 1)}`);
  }

  async function guardar() {
    setError(null);
    if (partes.length < 2) return setError("Hacen falta al menos dos partes.");
    setGuardando(true);
    const r = await dividirLote(
      lote.id,
      desde,
      partes.map((p) => ({ name: p.nombre, boundary: aGeoJson(p.puntos) })),
      copiar,
    );
    setGuardando(false);
    if (!r.ok) return setError(r.mensaje);
    if (r.division.sites_unassigned.length) return setHecho(r.division);
    navegar(`/campo/${campo.id}`);
  }

  if (hecho)
    return (
      <Tarjeta titulo="Lote dividido">
        <p className="text-[13px] text-texto-2">
          {lote.name} se dividió en {hecho.parts.map((p) => p.name).join(", ")}.
        </p>
        <div className="mt-3">
          <Aviso
            tipo="aviso"
            mensaje={`${hecho.sites_unassigned.map((s) => s.name).join(", ")} no cae${hecho.sites_unassigned.length === 1 ? "" : "n"} en ninguna parte y quedó sin lote. Asignalo desde la gestión del sitio.`}
          />
        </div>
        <Link to={`/campo/${campo.id}`} className="mt-3 inline-block text-[13px] font-medium text-acento-oscuro no-underline hover:underline">
          Volver al campo
        </Link>
      </Tarjeta>
    );

  return (
    <div className="flex flex-wrap items-start gap-4">
      <div data-guia="mapa" className="min-w-0 flex-[3_1_560px]">
        <MapaDibujo
          puntos={puntos}
          alCambiar={forma.setEsquinas}
          circulo={forma.modo === "circulo" ? { valor: forma.circulo, alCambiar: forma.setCirculo } : undefined}
          elegido={elegido}
          alElegir={setElegido}
          referencias={[
            ...referenciasDelCampo(campo, [lote.id]),
            { id: "base", puntos: anillo(lote.boundary), estilo: "base" },
            ...partes.map((p, i) => ({ id: `parte-${i}`, puntos: p.puntos.map(aLatLng), estilo: "hecho" as const, nombre: p.nombre })),
          ]}
          encuadre={vez ? puntos.map(aLatLng) : encuadre}
          vez={vez}
        />
      </div>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 lg:sticky lg:top-[84px]">
        <Tarjeta titulo={`Partes (${partes.length})`} derecha={<span className="text-xs text-texto-3">{textoHa(suma)} de {textoHa(total)}</span>}>
          {partes.length ? (
            partes.map((p, i) => (
              <div key={i} className="flex items-center gap-2 border-t border-separador py-1.5 text-[13px] first:border-t-0">
                <span className="min-w-0 flex-1 truncate text-tinta">{p.nombre}</span>
                <span className="text-xs text-texto-3">{textoHa(areaHa(p.puntos))}</span>
                <button
                  type="button"
                  aria-label={`Quitar ${p.nombre}`}
                  className="flex h-6 w-6 items-center justify-center rounded text-texto-3 hover:bg-fondo hover:text-error"
                  onClick={() => setPartes((x) => x.filter((_, j) => j !== i))}
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
            ))
          ) : (
            <p className="text-[13px] text-texto-2">Todavía no hay partes.</p>
          )}
          {partes.length >= 2 && Math.abs(suma - total) > Math.max(0.05, total * 0.05) ? (
            <div className="mt-2">
              <Aviso
                tipo="aviso"
                mensaje={suma > total ? "Las partes suman más que el lote: puede haber partes que se pisan." : "Las partes no cubren todo el lote: lo que falta queda sin lote."}
              />
            </div>
          ) : null}
          {partes.length && sinParte.length ? (
            <div className="mt-2">
              <Aviso tipo="aviso" mensaje={`Sin parte por ahora: ${sinParte.map((s) => s.name).join(", ")}. Un sitio que no cae en ninguna parte queda sin lote.`} />
            </div>
          ) : null}
        </Tarjeta>
        <Tarjeta titulo="Parte nueva" derecha={<span className="text-xs text-texto-3">{textoHa(areaHa(puntos))}</span>}>
          <div className="flex flex-col gap-3">
            <FormaLote forma={forma} elegido={elegido} alElegir={setElegido} />
            <Boton
              type="button"
              variante="secundario"
              icono={Copy}
              onClick={() => {
                forma.cargar(base);
                setElegido(null);
              }}
            >
              Copiar el borde del lote
            </Boton>
            {cruzado ? <Aviso mensaje="Dos lados se cruzan: mové o borrá una esquina." /> : null}
            <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <Boton type="button" icono={Plus} disabled={puntos.length < 3 || cruzado} onClick={agregar}>
              Agregar parte
            </Boton>
          </div>
        </Tarjeta>
        <ImportarPoligono
          deshabilitado={guardando}
          alCargar={(nuevos) => {
            forma.cargar(nuevos);
            setElegido(null);
            setVez((v) => v + 1);
          }}
          alCargarVarios={(poligonos) =>
            setPartes((x) => [...x, ...poligonos.filter((p) => !seCruza(p.puntos)).map((p) => ({ nombre: p.nombre, puntos: p.puntos }))])
          }
        />
        <Tarjeta titulo="División">
          <div className="flex flex-col gap-3">
            <Campo
              etiqueta="Desde"
              type="date"
              value={desde}
              max={fechaArgHoy()}
              onChange={(e) => setDesde(e.target.value)}
              ayuda={`${lote.name} termina ese día; las partes empiezan ese día.`}
            />
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-tinta">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#0369a1]" checked={copiar} onChange={(e) => setCopiar(e.target.checked)} />
              Las partes siguen con el cultivo, el sistema de riego y la cubierta de {lote.name} (la superficie regada se vuelve a cargar)
            </label>
          </div>
        </Tarjeta>
        <Aviso mensaje={error} />
        <div className="flex flex-wrap gap-2">
          <Boton icono={Check} cargando={guardando} disabled={partes.length < 2} onClick={guardar}>
            Dividir
          </Boton>
          <Boton variante="secundario" onClick={() => navegar(-1)}>
            Cancelar
          </Boton>
        </div>
      </div>
    </div>
  );
}
