// Administración → Parámetros y fuentes: los valores agronómicos, los cortes y los métodos que usa la plataforma, con su
// referencia y su enlace. El factor p por cultivo y los de clima bajo cubierta los edita admin; staff ve sus versiones (D-203).
import { ExternalLink } from "lucide-react";
import { useCallback, useState } from "react";

import { EditarParametro } from "@/componentes/EditarParametro";
import { BotonVer } from "@/componentes/Plegado";
import { Aviso, Cargando, Estado, Segmento, Tarjeta } from "@/componentes/ui";
import {
  A_REVISAR, agrupar, AREAS, diferenciaDe, esEditable, filtrar, leerParametros, parametroNuevo, TEXTO_BASE, textoLotes, textoValor,
  type Catalogo, type CultivoSinP, type Filtro, type Grupo, type Parametro,
} from "@/datos/parametros";
import { useConsulta } from "@/datos/useConsulta";
import { useSesion } from "@/sesion/SesionContexto";

const fecha = (t: string) => t.slice(0, 10).split("-").map(Number).reverse().join("/");

export function AdminParametros() {
  const c = useConsulta(useCallback(() => leerParametros(), []));
  const catalogo = c.datos?.catalogo;
  return (
    <div className="mt-4 flex flex-col gap-4">
      <Aviso mensaje={c.error} />
      {c.cargando && !catalogo ? <Cargando /> : null}
      {catalogo ? <Lista catalogo={catalogo} alGuardar={c.actualizar} /> : null}
    </div>
  );
}

function Lista({ catalogo, alGuardar }: { catalogo: Catalogo; alGuardar: () => void }) {
  const { esAdminTotal } = useSesion();
  const [abierto, setAbierto] = useState<Parametro | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const visibles = filtrar(catalogo, filtro);
  const cuantos = (f: Filtro) => filtrar(catalogo, f).length;
  const distintos = cuantos("distintos");
  const opciones: { valor: Filtro; texto: string }[] = [
    { valor: "todos", texto: `Todos (${cuantos("todos")})` },
    { valor: "fuente", texto: `Con fuente (${cuantos("fuente")})` },
    { valor: "propios", texto: `Propios (${cuantos("propios")})` },
    { valor: "revisar", texto: `A revisar (${cuantos("revisar")})` },
    ...(distintos || filtro === "distintos" ? [{ valor: "distintos" as const, texto: `Distintos (${distintos})` }] : []),
  ];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-[13px] text-texto-2">Valores que usan los cálculos, de dónde salió cada uno y qué dice la fuente.</p>
        <div className="max-w-full overflow-x-auto">
          <Segmento opciones={opciones} valor={filtro} alCambiar={setFiltro} etiqueta="Qué parámetros ver" />
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {[0, 1].map((columna) => (
          <div key={columna} className="flex min-w-0 flex-col gap-4">
            {AREAS.filter((a) => a.columna === columna).map((a) => {
              const suyos = visibles.filter((p) => p.area === a.area);
              return suyos.length ? (
                <Area
                  key={`${a.area}${filtro}`}
                  titulo={a.titulo}
                  explica={a.explica}
                  plegada={!!a.plegada && filtro === "todos"}
                  grupos={agrupar(suyos, catalogo.sources)}
                  total={suyos.length}
                  sinP={a.area === "cultivos" && filtro === "todos" ? catalogo.crops_without_p : []}
                  sinPropio={esAdminTotal ? (catalogo.crops_to_assign ?? []) : []}
                  alAbrir={setAbierto}
                  verbo={esAdminTotal ? "Editar" : "Versiones"}
                />
              ) : null;
            })}
          </div>
        ))}
      </div>
      {!visibles.length ? <p className="text-[13px] text-texto-2">Ninguno.</p> : null}
      {abierto ? <EditarParametro p={abierto} catalogo={catalogo} puedeEditar={esAdminTotal} alCerrar={() => setAbierto(null)} alGuardar={alGuardar} /> : null}
    </>
  );
}

type Abrir = { alAbrir: (p: Parametro) => void; verbo: "Editar" | "Versiones" };

function Area({
  titulo, explica, plegada, grupos, total, sinP, sinPropio, ...abrir
}: { titulo: string; explica?: string; plegada: boolean; grupos: Grupo[]; total: number; sinP: string[]; sinPropio: CultivoSinP[] } & Abrir) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Tarjeta titulo={titulo}>
      {explica ? <p className="mb-3 text-[13px] text-texto-2">{explica}</p> : null}
      {!plegada || abierto ? (
        <div className="flex flex-col gap-5">
          {grupos.map((g) => (
            <GrupoFuente key={g.clave} g={g} {...abrir} />
          ))}
        </div>
      ) : null}
      {sinP.length ? <p className="mt-3 text-xs text-texto-3">Sin valor propio: {sinP.join(", ")}.</p> : null}
      {sinP.length && sinPropio.length ? (
        <label className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-texto-2">
          Asignar valor a
          <select
            value=""
            onChange={(e) => {
              const cultivo = sinPropio.find((s) => s.key === e.target.value);
              if (cultivo) abrir.alAbrir(parametroNuevo(cultivo));
            }}
            className="h-[34px] rounded-lg border border-linea bg-tarjeta px-2 text-[13px] text-tinta"
          >
            <option value="">Elegí un cultivo</option>
            {sinPropio.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
                {s.plots ? ` (${textoLotes(s.plots)})` : ""}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {plegada ? <BotonVer abierto={abierto} alCambiar={setAbierto} texto={`Ver los ${total} valores`} /> : null}
    </Tarjeta>
  );
}

function GrupoFuente({ g, ...abrir }: { g: Grupo } & Abrir) {
  const muchos = g.parametros.length > 12 && g.parametros.every((p) => p.label.length < 28);
  return (
    <div>
      <div className={muchos ? "grid gap-x-6 sm:grid-cols-2" : ""}>
        {g.parametros.map((p) => (
          <Fila key={p.key} p={p} {...abrir} />
        ))}
      </div>
      <Referencia g={g} />
    </div>
  );
}

function Fila({ p, alAbrir, verbo }: { p: Parametro } & Abrir) {
  const distinto = diferenciaDe(p);
  return (
    <div className="border-t border-separador py-1.5 text-[13px]">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-texto-2">
          {p.label}
          {p.plots ? <span className="text-xs text-texto-3"> · {textoLotes(p.plots)}</span> : null}
        </span>
        <span className="flex shrink-0 items-baseline gap-3 text-right text-tinta tabular-nums">
          {textoValor(p.value, p.unit)}
          {esEditable(p) ? (
            <button type="button" onClick={() => alAbrir(p)} aria-label={`${verbo}: ${p.label}`} className="text-[13px] font-medium text-acento-oscuro hover:underline">
              {verbo}
            </button>
          ) : null}
        </span>
      </div>
      {distinto ? <Estado tipo="aviso">{distinto}</Estado> : null}
    </div>
  );
}

function Referencia({ g }: { g: Grupo }) {
  const { base, fuentes, motivo, decision } = g;
  const texto = TEXTO_BASE[base];
  return (
    <div className="flex flex-col gap-1 border-t border-separador pt-1.5 text-xs text-texto-3">
      {A_REVISAR.includes(base) ? <Estado tipo="aviso">{texto}</Estado> : <span className="font-semibold text-texto-2">{texto}</span>}
      {motivo || decision ? <p>{[motivo ? `${motivo}.` : "", decision ? `(${decision})` : ""].filter(Boolean).join(" ")}</p> : null}
      {fuentes.map((f) => (
        <p key={f.code}>
          <a href={f.url} target="_blank" rel="noreferrer">
            {f.authors}
            {f.year ? `, ${f.year}` : ""}. {f.title}
            <ExternalLink size={11} className="ml-1 inline align-baseline" aria-hidden />
          </a>
          . {f.read_on ? `Leída el ${fecha(f.read_on)}.` : "Sin leer."}
          {f.note ? ` ${f.note}` : ""}
        </p>
      ))}
    </div>
  );
}
