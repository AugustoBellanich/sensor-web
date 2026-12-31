// Alertas (bloque 4, D-167 y D-173): las reglas propias, con un interruptor para pausar cada una, y el registro de
// los últimos 90 días, con lo que avisó y lo que no avisó y por qué. El registro se baja en CSV. Las notificaciones
// llegan a la app; la web arma y revisa. Igual que la pantalla Alertas de la app (sensor-app), en el ritmo de la web.
import { Bell, Download, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

import { useAlertasSinVer } from "@/componentes/AlertasSinVer";
import { useGuia } from "@/componentes/Guia";
import { Barra, Contenido } from "@/componentes/Marco";
import { Procesando } from "@/componentes/Procesando";
import {
  Aviso,
  Boton,
  Cargando,
  Estado,
  Tarjeta,
  Titulo,
} from "@/componentes/ui";
import {
  activarRegla,
  borrarRegla,
  cargarAlertas,
  csvRegistro,
  fechaCorta,
  marcarVistosHasta,
  QUE_PASO,
  textoCondicion,
  textoEvento,
  TIPOS_A_VER,
  VARIABLES,
  type Evento,
  type Regla,
} from "@/datos/alertas";
import { useAccion } from "@/datos/useAccion";
import { useConsulta } from "@/datos/useConsulta";

const GRAVEDAD = {
  grave: "Grave",
  aviso: "Aviso",
  info: "Información",
} as const;

function descargar(eventos: Evento[], sitios: Record<string, string>) {
  const archivo = new Blob([csvRegistro(eventos, sitios)], {
    type: "text/csv;charset=utf-8",
  });
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = `alertas_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

/** Interruptor accesible (role="switch"): activa o pausa una regla. */
function Interruptor({
  activo,
  alCambiar,
  etiqueta,
}: {
  activo: boolean;
  alCambiar: (v: boolean) => void;
  etiqueta: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      onClick={() => alCambiar(!activo)}
      className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors ${activo ? "bg-acento-oscuro" : "bg-(--t-cbd5e1)"}`}
    >
      <span
        aria-hidden
        className={`absolute top-[3px] h-4 w-4 rounded-full bg-tarjeta transition-[left] ${activo ? "left-[19px]" : "left-[3px]"}`}
      />
    </button>
  );
}

function FilaRegla({
  r,
  alCambiar,
  alBorrar,
}: {
  r: Regla;
  alCambiar: (v: boolean) => void;
  alBorrar: () => void;
}) {
  const variable = VARIABLES[r.variable]?.nombre ?? r.variable;
  return (
    <li className="flex items-center gap-3 border-t border-linea py-2.5 first:border-t-0">
      <Interruptor
        activo={r.active}
        alCambiar={alCambiar}
        etiqueta={r.active ? `Pausar ${r.name}` : `Activar ${r.name}`}
      />
      <div className="min-w-0 flex-1">
        <p
          className={`truncate text-[13.5px] font-medium ${r.active ? "text-tinta" : "text-texto-3"}`}
        >
          {r.name}
        </p>
        <p className="text-[12.5px] text-texto-2">
          {variable} {textoCondicion(r.variable, r.condition)} ·{" "}
          {GRAVEDAD[r.severity]}
          {!r.active
            ? ` · en pausa${r.paused_reason ? `: ${r.paused_reason}` : ""}`
            : ""}
        </p>
      </div>
      <button
        type="button"
        onClick={alBorrar}
        aria-label={`Borrar ${r.name}`}
        title="Borrar"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-texto-3 hover:bg-fondo hover:text-error"
      >
        <Trash2 size={15} aria-hidden />
      </button>
    </li>
  );
}

export function Alertas() {
  const c = useConsulta(cargarAlertas);
  const { ejecutar, procesando } = useAccion();
  const d = c.datos;
  useGuia("alertas", !!d);
  const reglas = d?.reglas ?? [];
  const eventos = useMemo(() => d?.eventos ?? [], [d]);
  const activas = reglas.filter((r) => r.active).length;

  // Abrir el registro deja todo como visto y apaga el número del menú. Lo que era nuevo sigue señalado hasta salir.
  const { releer } = useAlertasSinVer();
  const [nuevas, setNuevas] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const sinVer = eventos.filter((e) => !e.seen_at);
    if (!sinVer.length) return;
    setNuevas((x) => new Set([...x, ...sinVer.map((e) => e.id)]));
    void marcarVistosHasta(eventos[0].created_at).then(releer);
  }, [eventos, releer]);

  const cambiar = (r: Regla, v: boolean) =>
    void ejecutar(v ? "Activando…" : "Pausando…", async () => {
      const x = await activarRegla(r.id, v);
      if (!x.ok) window.alert(x.mensaje);
      await c.actualizar();
    });
  const borrar = (r: Regla) => {
    if (
      !window.confirm(
        `¿Borrar "${r.name}"? Lo que ya avisó queda en el registro.`,
      )
    )
      return;
    void ejecutar("Borrando…", async () => {
      const x = await borrarRegla(r.id);
      if (!x.ok) window.alert(x.mensaje);
      await c.actualizar();
    });
  };

  return (
    <>
      <Barra migas={[{ texto: "Alertas" }]}>
        <Link
          to="/alertas/nueva"
          data-guia="nueva-alerta"
          className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-boton bg-boton px-3 text-[13px] font-medium text-white no-underline hover:bg-boton-2"
        >
          <Plus size={15} strokeWidth={2} aria-hidden />
          Nueva alerta
        </Link>
      </Barra>
      <Contenido ancho={960}>
        <Procesando texto={procesando} />
        <Titulo
          titulo="Alertas"
          icono={<Bell size={20} aria-hidden />}
          datos={d ? `${activas} ${activas === 1 ? "activa" : "activas"} de 30` : null}
        />
        <Aviso mensaje={c.error} />
        {c.cargando && !d ? <Cargando texto="Leyendo las alertas…" /> : null}
        {d ? (
          <>
            <Tarjeta titulo="Mis alertas" guia="mis-alertas">
              {reglas.length ? (
                <ul>
                  {reglas.map((r) => (
                    <FilaRegla
                      key={r.id}
                      r={r}
                      alCambiar={(v) => cambiar(r, v)}
                      alBorrar={() => borrar(r)}
                    />
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-texto-2">
                  Todavía no armaste alertas. Con{" "}
                  <Link to="/alertas/nueva">Nueva alerta</Link> elegís qué
                  vigilar, dónde y desde qué valor; antes de guardar te muestra
                  cuántas veces habría avisado en los últimos 30 días.
                </p>
              )}
              {reglas.length && d.telefonos === 0 ? (
                <div className="mt-3">
                  <Aviso
                    tipo="aviso"
                    mensaje="Ningún teléfono recibe estas alertas. Para que lleguen, abrí la app SENSOR con esta cuenta, entrá en Cuenta, Alertas y permití las notificaciones."
                  />
                </div>
              ) : null}
              <p className="mt-3 text-[12px] text-texto-3">
                Las notificaciones llegan a la app SENSOR del teléfono. Solo
                cuentan las lecturas válidas.
              </p>
            </Tarjeta>
            <Tarjeta
              titulo="Registro"
              guia="registro"
              derecha={
                eventos.length ? (
                  <Boton
                    variante="secundario"
                    icono={Download}
                    onClick={() => descargar(eventos, d.sitios)}
                  >
                    CSV
                  </Boton>
                ) : null
              }
            >
              {eventos.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="text-[11.5px] tracking-wide text-texto-3 uppercase">
                      <tr>
                        <th className="py-1.5 pr-3 font-semibold">Cuándo</th>
                        <th className="py-1.5 pr-3 font-semibold">Alerta</th>
                        <th className="py-1.5 pr-3 font-semibold">Qué pasó</th>
                        <th className="py-1.5 font-semibold">Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {eventos.map((e) => (
                        <tr
                          key={e.id}
                          className="border-t border-linea align-top"
                        >
                          <td className="py-2 pr-3 whitespace-nowrap text-texto-2 tabular-nums">
                            {fechaCorta(e.started_at)}
                          </td>
                          <td className="py-2 pr-3 text-tinta">
                            {e.title}
                            {nuevas.has(e.id) &&
                            TIPOS_A_VER.includes(e.kind) ? (
                              <span className="ml-2 rounded-full bg-[#dc2626] px-1.5 py-px text-[11px] font-semibold text-white">
                                Nueva
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2 pr-3 whitespace-nowrap">
                            <Estado
                              tipo={
                                e.kind === "disparo"
                                  ? e.severity === "grave"
                                    ? "error"
                                    : "aviso"
                                  : "gris"
                              }
                            >
                              {QUE_PASO[e.kind]}
                            </Estado>
                          </td>
                          <td className="py-2 text-texto-2">{textoEvento(e)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-[13px] text-texto-2">
                  Sin avisos en los últimos 90 días.
                </p>
              )}
            </Tarjeta>
          </>
        ) : null}
      </Contenido>
    </>
  );
}
