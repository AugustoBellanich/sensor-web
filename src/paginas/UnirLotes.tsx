// Unir lotes en uno nuevo desde una fecha (D-145): se eligen los lotes, el nombre y de cuál se copia el
// cultivo y el riego. Si los lotes se tocan, el borde es su unión; si no, se dibuja. Los lotes
// unidos terminan ese día y sus sitios pasan al lote nuevo.
import { Check, Merge } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";

import { BotonesEsquinas, MapaDibujo } from "@/componentes/MapaDibujo";
import { Barra, Contenido } from "@/componentes/Marco";
import { Aviso, Boton, Campo, Cargando, Tarjeta, Titulo } from "@/componentes/ui";
import { anillo, detalleCampo, textoHa, type DetalleCampo } from "@/datos/campos";
import { aGeoJson, areaHa, seCruza, type Punto } from "@/datos/geo";
import { unirLotes } from "@/datos/lotes";
import { fechaArgHoy } from "@/datos/riego";
import { useConsulta } from "@/datos/useConsulta";
import { AvisoUnidades } from "@/componentes/AvisoUnidades";
import { cultivoDe } from "@/paginas/Campo";
import { encuadreDelCampo } from "@/paginas/DibujarLote";

export function UnirLotes() {
  const { campo: campoId = "" } = useParams();
  const c = useConsulta(useCallback(() => detalleCampo(campoId), [campoId]));
  const k = c.datos?.campo ?? null;
  return (
    <>
      <Barra
        migas={[
          { texto: "Inicio", a: "/" },
          { texto: k?.name ?? "Campo", a: `/campo/${campoId}` },
          { texto: "Unir lotes" },
        ]}
      />
      <Contenido>
        <Aviso mensaje={c.error} />
        {c.cargando && !k ? <Cargando /> : null}
        {k && !k.can_edit ? <Aviso tipo="aviso" mensaje="Solo el dueño y los editores del campo unen lotes." /> : null}
        {k && k.can_edit ? (
          <>
            <Titulo titulo="Unir lotes" datos="Para lotes que pasan a manejarse como uno solo (se sacó un alambrado, se replantó todo junto)." />
            <Editor campo={k} />
          </>
        ) : null}
      </Contenido>
    </>
  );
}

function Editor({ campo }: { campo: DetalleCampo }) {
  const navegar = useNavigate();
  const [q] = useSearchParams();
  const [elegidos, setElegidos] = useState<string[]>(() => (q.get("lotes") ?? "").split(",").filter((x) => campo.plots.some((l) => l.id === x)));
  const [nombre, setNombre] = useState("");
  const [desde, setDesde] = useState(fechaArgHoy());
  const [copiarDe, setCopiarDe] = useState<string>("");
  const [dibujar, setDibujar] = useState(false);
  const [puntos, setPuntos] = useState<Punto[]>([]);
  const [elegido, setElegido] = useState<number | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const encuadre = useMemo(() => encuadreDelCampo(campo), [campo]);
  const suma = campo.plots.filter((l) => elegidos.includes(l.id)).reduce((a, l) => a + (l.area_ha ?? 0), 0);

  async function guardar() {
    setError(null);
    if (elegidos.length < 2) return setError("Elegí al menos dos lotes.");
    if (!nombre.trim()) return setError("Poné un nombre al lote nuevo.");
    if (dibujar && (puntos.length < 3 || seCruza(puntos))) return setError("Dibujá el borde del lote nuevo (sin lados que se crucen).");
    setGuardando(true);
    const r = await unirLotes(elegidos, desde, nombre, dibujar ? aGeoJson(puntos) : null, copiarDe || null);
    setGuardando(false);
    if (!r.ok) {
      if (/no se tocan/.test(r.mensaje)) setDibujar(true);
      return setError(r.mensaje);
    }
    navegar(`/campo/${campo.id}/lote/${r.id}`);
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="min-w-0 flex-[3_1_560px]">
        <MapaDibujo
          puntos={puntos}
          alCambiar={setPuntos}
          elegido={elegido}
          alElegir={setElegido}
          dibujando={dibujar}
          referencias={[
            ...(campo.boundary ? [{ id: "perimetro", puntos: anillo(campo.boundary), estilo: "perimetro" as const }] : []),
            ...campo.plots
              .filter((l) => l.boundary)
              .map((l) => ({
                id: l.id,
                puntos: anillo(l.boundary),
                estilo: elegidos.includes(l.id) ? ("hecho" as const) : ("otro" as const),
                nombre: l.name,
              })),
          ]}
          encuadre={encuadre}
        />
      </div>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 lg:sticky lg:top-[84px]">
        <Tarjeta titulo="Lotes que se unen" derecha={<span className="text-xs text-texto-3">{textoHa(suma)}</span>}>
          <div className="flex max-h-[36vh] flex-col overflow-y-auto">
            {campo.plots.map((l) => (
              <label key={l.id} className="flex cursor-pointer items-center gap-2.5 border-t border-separador py-1.5 text-[13px] first:border-t-0">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-(--t-0369a1)"
                  checked={elegidos.includes(l.id)}
                  onChange={(e) => {
                    setElegidos((x) => (e.target.checked ? [...x, l.id] : x.filter((y) => y !== l.id)));
                    if (!e.target.checked && copiarDe === l.id) setCopiarDe("");
                  }}
                />
                <span className="min-w-0 flex-1 truncate text-tinta">{l.name}</span>
                <span className="shrink-0 text-xs text-texto-3">{cultivoDe(l)} · {textoHa(l.area_ha)}</span>
              </label>
            ))}
          </div>
        </Tarjeta>
        <Tarjeta titulo="Lote nuevo">
          <div className="flex flex-col gap-3">
            <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Cuadro norte" />
            <Campo
              etiqueta="Desde"
              type="date"
              value={desde}
              max={fechaArgHoy()}
              onChange={(e) => setDesde(e.target.value)}
              ayuda="Los lotes elegidos terminan ese día y el nuevo empieza ese día."
            />
            <div className="flex flex-col gap-2">
              <label htmlFor="copiar" className="text-xs font-bold tracking-wider text-texto uppercase">
                Cultivo, riego y cubierta
              </label>
              <select
                id="copiar"
                value={copiarDe}
                onChange={(e) => setCopiarDe(e.target.value)}
                className="h-[38px] rounded-lg border border-linea bg-tarjeta px-2.5 text-[13px] text-tinta outline-none focus:ring-2 focus:ring-acento-oscuro"
              >
                <option value="">Sin copiar (se cargan después)</option>
                {campo.plots
                  .filter((l) => elegidos.includes(l.id))
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      Copiar de {l.name} ({cultivoDe(l)})
                    </option>
                  ))}
              </select>
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-tinta">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-(--t-0369a1)" checked={dibujar} onChange={(e) => setDibujar(e.target.checked)} />
              Dibujar el borde del lote nuevo (si no, es la unión de los lotes, que tienen que tocarse)
            </label>
            {dibujar ? (
              <>
                <BotonesEsquinas puntos={puntos} alCambiar={setPuntos} elegido={elegido} alElegir={setElegido} />
                <p className="text-xs text-texto-3">
                  {textoHa(areaHa(puntos))} · {puntos.length} esquinas. Clic en el mapa: agrega una esquina.
                </p>
              </>
            ) : null}
          </div>
        </Tarjeta>
        <AvisoUnidades campo={campo.id} lotes={elegidos} accion="unir" />
        <Aviso mensaje={error} />
        <div className="flex flex-wrap gap-2">
          <Boton icono={dibujar ? Check : Merge} cargando={guardando} disabled={elegidos.length < 2 || !nombre.trim()} onClick={guardar}>
            Unir {elegidos.length >= 2 ? `${elegidos.length} lotes` : ""}
          </Boton>
          <Boton variante="secundario" onClick={() => navegar(-1)}>
            Cancelar
          </Boton>
        </div>
        <p className="text-xs text-texto-3">Si fue un error, se deshace desde el lote nuevo mientras no tenga datos propios.</p>
      </div>
    </div>
  );
}
