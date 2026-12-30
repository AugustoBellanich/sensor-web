// Administración → Modelo de pronóstico (D-201): cómo se arma hoy, con qué reglas y cuánto difiere de lo que miden los C01.
// Solo muestra. El ajuste de cada campo irá acá cuando esté hecho (docs/propuestas/pronostico-del-campo.md, sección 4).
import { ChevronDown, ChevronUp, CloudDownload, GitCompareArrows, ListChecks, Workflow } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";

import { BotonVer } from "@/componentes/Plegado";
import { Aviso, Cargando, Estado, FilaDato, Tarjeta } from "@/componentes/ui";
import { fechaHoraArg, marcasEje } from "@/datos/grafico";
import {
  DIAS_COMPARACION,
  GRUPOS_REGLAS,
  leerModelo,
  MIN_DIAS_AJUSTE,
  nombreModelo,
  reglasSinNombre,
  valorRegla,
  type Bajada,
  type CampoComparado,
  type Diferencia,
  type Fuente,
  type ModeloPronostico,
  type VersionReglas,
} from "@/datos/modeloPronostico";
import { useConsulta } from "@/datos/useConsulta";
import { tono } from "@/tema/tono";

const ROL: Record<Fuente["role"], string> = { principal: "Principal", respaldo: "Respaldo", inactiva: "Inactiva" };
const VARIABLE = { temp_c: "Temperatura", rh_pct: "Humedad del aire" } as const;
const UNIDAD = { temp_c: "°C", rh_pct: "%" } as const;

/** "30/12 7:30" */
function cuando(t: string) {
  const f = fechaHoraArg(t);
  return `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))} ${Number(f.slice(11, 13))}:${f.slice(14, 16)}`;
}
const num = (v: number) => Math.abs(v).toFixed(1).replace(".", ",");
/** "−1,6 °C", con signo siempre. */
const conSigno = (v: number, unidad: string) => `${num(v) === "0,0" ? "" : v < 0 ? "−" : "+"}${num(v)} ${unidad}`;

export function AdminPronostico() {
  const c = useConsulta(useCallback(() => leerModelo(), []));
  const m = c.datos;
  return (
    <div className="mt-4 flex flex-col gap-4">
      <Aviso mensaje={c.error} />
      {c.cargando && !m ? <Cargando /> : null}
      {m ? (
        <>
          <ComoSeArma m={m} />
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              <Comparacion campos={m.campos} hayError={!!c.error} />
              <Bajadas bajadas={m.bajadas} fuentes={m.fuentes} />
            </div>
            <Reglas versiones={m.versiones} />
          </div>
        </>
      ) : null}
    </div>
  );
}

function ComoSeArma({ m }: { m: ModeloPronostico }) {
  const principal = m.fuentes.find((f) => f.role === "principal");
  const respaldo = m.fuentes.find((f) => f.role === "respaldo");
  const vigente = m.versiones[0];
  const pasos: { titulo: string; texto: ReactNode }[] = [
    {
      titulo: "Datos",
      texto: principal ? `${principal.models.map(nombreModelo).join(", ")}. Se bajan de ${principal.name}, dos veces por día.` : "Sin fuente principal.",
    },
    {
      titulo: "Consenso",
      texto: "Por hora, la mediana de los modelos. El rango va del más bajo al más alto.",
    },
    {
      titulo: "Frases y avisos",
      texto: vigente ? `Salen del consenso, con las reglas de la versión ${vigente.version}.` : "Sin reglas cargadas.",
    },
    { titulo: "Ajuste al lote", texto: "Todavía no se aplica. Se juntan las diferencias con cada C01." },
  ];
  return (
    <Tarjeta titulo="Cómo se arma" icono={Workflow}>
      <ol className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        {pasos.map((p, i) => (
          <li key={p.titulo} className="flex gap-3">
            <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-segmento text-xs font-semibold text-texto-2">
              {i + 1}
            </span>
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-medium text-tinta">{p.titulo}</h3>
              <p className="mt-0.5 text-[13px] text-texto-2">{p.texto}</p>
            </div>
          </li>
        ))}
      </ol>
      {respaldo ? (
        <p className="mt-3 text-xs text-texto-3">
          Si {principal?.name ?? "la principal"} falla: {respaldo.name}, con {respaldo.models.length === 1 ? "un solo modelo y sin rango" : `${respaldo.models.length} modelos`}.
        </p>
      ) : null}
    </Tarjeta>
  );
}

function Reglas({ versiones }: { versiones: VersionReglas[] }) {
  const [abierto, setAbierto] = useState(false);
  const v = versiones[0];
  if (!v) return null;
  const otras = reglasSinNombre(v.rules);
  return (
    <Tarjeta titulo="Reglas vigentes" icono={ListChecks} derecha={<span className="text-xs text-texto-3">{`Versión ${v.version}, desde el ${cuando(v.valid_from)}`}</span>}>
      <div className="flex flex-col gap-4">
        {GRUPOS_REGLAS.map((g) => (
          <div key={g.titulo}>
            <h3 className="mb-0.5 text-xs font-medium text-texto-2">{g.titulo}</h3>
            {g.reglas.map((r) => {
              const valor = valorRegla(r, v.rules);
              return valor ? (
                <FilaDato key={r.etiqueta} etiqueta={r.etiqueta}>
                  {valor}
                </FilaDato>
              ) : null;
            })}
          </div>
        ))}
        {otras.length ? <p className="text-xs text-texto-3">Otras reglas: {otras.join(", ")}.</p> : null}
      </div>
      <div className="mt-3">
        <BotonVer abierto={abierto} alCambiar={setAbierto} texto={versiones.length === 1 ? "Ver la versión" : `Ver las ${versiones.length} versiones`} />
        {abierto ? (
          <ul className="mt-2 flex flex-col gap-2 text-[13px] text-texto-2">
            {versiones.map((x) => (
              <li key={x.version}>
                <span className="font-medium text-tinta">Versión {x.version}</span> · {cuando(x.valid_from)}. {x.reason}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Tarjeta>
  );
}

function Comparacion({ campos, hayError }: { campos: ModeloPronostico["campos"]; hayError: boolean }) {
  const conDatos = campos.filter((c) => c.sitios.length);
  return (
    <Tarjeta titulo="Diferencia con lo medido" icono={GitCompareArrows} derecha={<span className="text-xs text-texto-3">{`Últimos ${DIAS_COMPARACION} días`}</span>}>
      <p className="mb-2 text-[13px] text-texto-2">Pronosticado menos medido por cada C01, solo con lecturas buenas. Negativo: el pronóstico dio menos.</p>
      {!campos.length ? <p className="text-[13px] text-texto-2">{hayError ? "No se pudo leer la comparación." : "Todavía no hay campos."}</p> : null}
      {campos.map((c) => (
        <CampoComparacion key={c.id} campo={c} abiertoAlEntrar={conDatos.length === 1} />
      ))}
      <p className="mt-3 text-xs text-texto-3">
        Para ajustar un campo harán falta {MIN_DIAS_AJUSTE} días de datos y un C01 verificado: si el abrigo se calienta al sol, el ajuste copiaría ese error.
      </p>
    </Tarjeta>
  );
}

/** Un campo: su resumen a la vista y el detalle de cada C01 plegado (abierto si es el único con datos). */
function CampoComparacion({ campo, abiertoAlEntrar }: { campo: CampoComparado; abiertoAlEntrar: boolean }) {
  const [abierto, setAbierto] = useState(abiertoAlEntrar);
  const hay = campo.sitios.length > 0;
  const Icono = abierto ? ChevronUp : ChevronDown;
  const titulo = (
    <>
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-[13.5px] font-medium text-tinta">{campo.nombre}</span>
        <span className="text-xs text-texto-3">{hay ? (campo.sitios.length === 1 ? "1 sitio comparado" : `${campo.sitios.length} sitios comparados`) : "Sin comparación"}</span>
      </span>
      {hay ? <Icono size={16} className="shrink-0 text-texto-3" aria-hidden /> : null}
    </>
  );
  return (
    <div className="border-t border-separador py-1.5">
      {hay ? (
        <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className="flex min-h-10 w-full items-center gap-2 text-left">
          {titulo}
        </button>
      ) : (
        <div className="flex min-h-8 items-center">{titulo}</div>
      )}
      {campo.notas.map((n) => (
        <p key={n} className="pb-1 text-[13px] text-texto-2">
          {n}
        </p>
      ))}
      {hay && abierto ? (
        <div className="flex flex-col gap-5 pt-1 pb-2">
          {campo.sitios.map((s) => (
            <SitioComparado key={s.sitio} s={s} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SitioComparado({ s }: { s: CampoComparado["sitios"][number] }) {
  return (
    <div>
      <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] font-medium text-texto-2">
        {s.nombre}
        <span className="text-xs font-normal text-texto-3">{s.dias === 1 ? "1 día" : `${s.dias} días`} de datos</span>
      </h3>
      <table className="mt-1 w-full text-[13px]">
        <thead>
          <tr className="text-left text-xs text-texto-3">
            <th className="py-1.5 font-normal">Variable y plazo</th>
            <th className="py-1.5 text-right font-normal">Diferencia media</th>
            <th className="py-1.5 text-right font-normal">Error medio</th>
          </tr>
        </thead>
        <tbody>
          {s.resumen.map((r) => (
            <tr key={`${r.variable}${r.plazo}`} className="border-t border-separador">
              <td className="py-1.5 text-texto-2">
                {VARIABLE[r.variable]}, {r.plazo === 1 ? "1 día antes" : "2 días antes"}
              </td>
              <td className="py-1.5 text-right text-tinta tabular-nums">{conSigno(r.dif.media, UNIDAD[r.variable])}</td>
              <td className="py-1.5 text-right text-tinta tabular-nums">{`${num(r.dif.error)} ${UNIDAD[r.variable]}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {s.porHora.some(Boolean) ? (
        <>
          <p className="mt-3 mb-1 text-xs text-texto-3">Temperatura por hora del día, 1 día antes (°C)</p>
          <BarrasPorHora horas={s.porHora} nombre={s.nombre} />
        </>
      ) : null}
    </div>
  );
}

const W = 360;
const H = 150;
const IZQ = 30;
const ARRIBA = 8;
const PISO = 126;
const PASO = (W - IZQ - 4) / 24;
const COLOR = { barra: tono("#0284c7"), grilla: tono("#e2e8f0"), cero: tono("#94a3b8"), ejes: tono("#64748b") };

/** Diferencia media de cada hora: barras hacia arriba si el pronóstico dio más, hacia abajo si dio menos. */
function BarrasPorHora({ horas, nombre }: { horas: (Diferencia | null)[]; nombre: string }) {
  const v = horas.flatMap((h) => (h ? [h.media] : []));
  const marcas = marcasEje(Math.min(-1, ...v), Math.max(1, ...v), 4);
  const lo = marcas[0];
  const hi = marcas[marcas.length - 1];
  const y = (x: number) => ARRIBA + ((hi - x) / (hi - lo)) * (PISO - ARRIBA);
  const x = (h: number) => IZQ + h * PASO;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full max-w-[520px]" role="img" aria-label={`Diferencia media de temperatura por hora en ${nombre}`}>
      {marcas.map((m) => (
        <g key={m}>
          <line x1={IZQ} x2={W - 4} y1={y(m)} y2={y(m)} stroke={m === 0 ? COLOR.cero : COLOR.grilla} />
          <text x={IZQ - 6} y={y(m) + 4} fontSize={11} fill={COLOR.ejes} textAnchor="end">
            {String(m).replace(".", ",").replace("-", "−")}
          </text>
        </g>
      ))}
      {horas.map((h, i) =>
        h ? (
          <g key={i}>
            <rect x={x(i) + 1.5} width={PASO - 3} y={Math.min(y(0), y(h.media))} height={Math.max(1, Math.abs(y(h.media) - y(0)))} rx={1.5} fill={COLOR.barra} />
            <rect x={x(i)} width={PASO} y={0} height={PISO} fill="transparent">
              <title>{`${i} h: ${conSigno(h.media, "°C")}, error medio ${num(h.error)} °C (${h.n} días)`}</title>
            </rect>
          </g>
        ) : null,
      )}
      {[0, 6, 12, 18].map((h) => (
        <text key={h} x={x(h) + PASO / 2} y={H - 6} fontSize={11} fill={COLOR.ejes} textAnchor="middle">
          {h} h
        </text>
      ))}
    </svg>
  );
}

function Bajadas({ bajadas, fuentes }: { bajadas: Bajada[]; fuentes: Fuente[] }) {
  const nombre = (c: string) => fuentes.find((f) => f.code === c)?.name ?? c;
  return (
    <Tarjeta titulo="Últimas bajadas" icono={CloudDownload}>
      {!bajadas.length ? <p className="text-[13px] text-texto-2">Sin bajadas registradas.</p> : null}
      {bajadas.map((b) => (
        <FilaDato key={b.started_at + b.source} etiqueta={`${cuando(b.started_at)} · ${nombre(b.source)}`}>
          <Estado tipo={!b.ok ? "error" : b.is_fallback ? "aviso" : "ok"}>
            {!b.ok ? (b.error ?? "Falló") : `${b.points === 1 ? "1 punto" : `${b.points} puntos`}, ${b.runs_saved} corridas${b.is_fallback ? ", de respaldo" : ""}`}
          </Estado>
        </FilaDato>
      ))}
      {fuentes.length ? (
        <p className="mt-3 text-xs text-texto-3">
          {fuentes.map((f, i) => (
            <span key={f.code}>
              {i ? " · " : ""}
              {ROL[f.role]}: {f.attribution_url ? <a href={f.attribution_url} target="_blank" rel="noreferrer">{f.name}</a> : f.name}
              {f.license ? ` (${f.license})` : ""}
            </span>
          ))}
        </p>
      ) : null}
    </Tarjeta>
  );
}
