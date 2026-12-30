// Un lote que dejó de existir (D-145): cuándo terminó, de dónde venía y en qué siguió, su última
// forma, sus riegos y lluvias hasta el fin, y las acciones para corregir un error de carga
// (reabrir, o deshacer la división o la unión). Sus datos siguen en las campañas en que existió.
import { CloudRain, Droplets, FileText, Flag, History, RotateCcw, Spline, Undo2 } from "lucide-react";
import { useCallback, useState } from "react";
import { useNavigate } from "react-router";

import { EnlacesLotes } from "@/componentes/HistoriaLote";
import { ListaCorta } from "@/componentes/Plegado";
import { CuadernoLote } from "@/componentes/CuadernoLote";
import { MapaCampo } from "@/componentes/MapaCampo";
import { Aviso, Boton, Cargando, Dato, Tarjeta, Titulo } from "@/componentes/ui";
import { aguaLote, anillo, mm, textoHa, type DetalleCampo } from "@/datos/campos";
import { fechaHoraArg } from "@/datos/grafico";
import { deshacerCambio, reabrirLote, type LoteTerminado as Terminado } from "@/datos/lotes";
import { useConsulta } from "@/datos/useConsulta";

const fecha = (t: string) => fechaHoraArg(t).slice(0, 10).split("-").reverse().join("/");
const dia = (f: string) => f.slice(0, 10).split("-").reverse().join("/");

export function LoteTerminado({ campo, lote, alCambiar }: { campo: DetalleCampo; lote: Terminado; alCambiar: () => void }) {
  const navegar = useNavigate();
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const agua = useConsulta(
    useCallback(() => {
      const fin = new Date(`${lote.ended_on}T12:00:00-03:00`).getTime();
      const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
      return aguaLote(lote.id, iso(fin - 730 * 86400e3), lote.ended_on);
    }, [lote.id, lote.ended_on]),
  );
  const eventos = (agua.datos?.eventos ?? [])
    .filter((e) => !e.voided_at)
    .sort((x, y) => y.started_at.localeCompare(x.started_at));

  async function reabrir() {
    setError(null);
    setTrabajando(true);
    const r = await reabrirLote(lote.id);
    setTrabajando(false);
    if (!r.ok) return setError(r.mensaje);
    alCambiar();
  }

  async function deshacer() {
    setError(null);
    const tipo = lote.continued_in[0]?.kind ?? lote.origin[0]?.kind;
    if (!window.confirm(`Se deshace la ${tipo === "union" ? "unión" : "división"}: se borran los lotes que salieron de ella y vuelven los de antes. ¿Seguir?`))
      return;
    setTrabajando(true);
    const r = await deshacerCambio(lote.id);
    setTrabajando(false);
    if (!r.ok) return setError(r.mensaje);
    if (r.restaurados.includes(lote.id)) alCambiar();
    else navegar(`/campo/${campo.id}/lote/${r.restaurados[0]}`);
  }

  return (
    <>
      <Titulo
        titulo={lote.name}
        datos={
          <>
            <Dato icono={Flag}>Terminó el {dia(lote.ended_on)}</Dato>
            <Dato icono={Spline}>{textoHa(lote.area_ha)}</Dato>
          </>
        }
        acciones={
          <Boton variante="texto" icono={FileText} onClick={() => navegar(`/campo/${campo.id}/lote/${lote.id}/informe?tipo=mes&fecha=${lote.ended_on}`)}>
            Informe
          </Boton>
        }
      />
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
          <Tarjeta titulo="Historia" icono={History}>
            <div className="flex flex-col gap-1.5 text-[13px] text-texto-2">
              {lote.origin.length ? (
                <p>
                  Venía de la {lote.origin[0]!.kind === "division" ? "división" : "unión"} de{" "}
                  <EnlacesLotes campo={campo.id} lotes={lote.origin} /> ({dia(lote.origin[0]!.on_date)}).
                </p>
              ) : null}
              {lote.continued_in.length ? (
                <p>
                  {lote.continued_in[0]!.kind === "division" ? "Se dividió en " : "Se unió en "}
                  <EnlacesLotes campo={campo.id} lotes={lote.continued_in} /> el {dia(lote.ended_on)}.
                </p>
              ) : (
                <p>Se terminó el {dia(lote.ended_on)}.</p>
              )}
              <p>Sus datos siguen en el resumen de las campañas en que existió.</p>
              {campo.can_edit && lote.continued_in[0]?.kind === "union" ? (
                <p>
                  Si la unión fue un error, se deshace desde{" "}
                  <EnlacesLotes campo={campo.id} lotes={lote.continued_in} /> mientras no tenga datos propios.
                </p>
              ) : null}
            </div>
            {campo.can_edit && (lote.can_reopen || lote.can_undo) ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {lote.can_reopen ? (
                  <Boton type="button" variante="secundario" icono={RotateCcw} cargando={trabajando} onClick={reabrir}>
                    Reabrir (fue un error)
                  </Boton>
                ) : null}
                {!lote.can_reopen && lote.can_undo ? (
                  <Boton type="button" variante="secundario" icono={Undo2} cargando={trabajando} onClick={deshacer}>
                    Deshacer la {lote.continued_in[0]?.kind === "union" ? "unión" : "división"}
                  </Boton>
                ) : null}
              </div>
            ) : null}
            {error ? (
              <div className="mt-3">
                <Aviso mensaje={error} />
              </div>
            ) : null}
          </Tarjeta>
          <Tarjeta titulo="Riegos y lluvias (dos años antes del fin)" icono={CloudRain}>
            {agua.cargando ? <Cargando /> : null}
            <Aviso mensaje={agua.error} />
            {!agua.cargando && !agua.error && !eventos.length ? (
              <p className="text-[13px] text-texto-2">Sin riegos ni lluvias cargados.</p>
            ) : null}
            <ListaCorta visibles={5} texto={`Ver los ${eventos.length} riegos y lluvias`}>
            {eventos.map((e) => {
              const riego = e.kind === "riego";
              const Icono = riego ? Droplets : CloudRain;
              return (
                <div key={e.id} className="flex items-center gap-2.5 border-t border-separador py-2 text-[13px] first:border-t-0">
                  <span className={`inline-flex w-[80px] items-center gap-1.5 font-medium ${riego ? "text-(--t-0369a1)" : "text-(--t-4338ca)"}`}>
                    <Icono size={15} strokeWidth={1.9} aria-hidden />
                    {riego ? "Riego" : "Lluvia"}
                  </span>
                  <span className="flex-1 text-texto-2">{fecha(e.started_at)}</span>
                  <span className="font-medium text-tinta">{mm(e.gross_mm)}</span>
                </div>
              );
            })}
            </ListaCorta>
          </Tarjeta>
          <CuadernoLote campo={campo.id} lote={lote.id} puedeEditar={false} />
        </div>
        <div className="flex min-w-0 flex-[2_1_330px] flex-col gap-4">
          <Tarjeta titulo="Última forma" icono={Spline}>
            {lote.boundary ? (
              <MapaCampo alto={260} etiqueta={`Última forma de ${lote.name}`} poligonos={[{ id: lote.id, puntos: anillo(lote.boundary), destacado: true }]} puntos={[]} />
            ) : (
              <p className="text-[13px] text-texto-2">Sin forma dibujada.</p>
            )}
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
