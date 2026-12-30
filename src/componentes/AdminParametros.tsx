// Administración → Parámetros y fuentes: los valores agronómicos, los cortes y los métodos que usa la plataforma, con su
// referencia y su enlace. Etapa 1: solo muestra (sensor-central, docs/propuestas/parametros-y-referencias.md).
import { ExternalLink } from "lucide-react";
import { useCallback, useState } from "react";

import { BotonVer } from "@/componentes/Plegado";
import { Aviso, Cargando, Estado, Segmento, Tarjeta } from "@/componentes/ui";
import { agruparPorFuente, AREAS, diferenciaDe, filtrar, leerParametros, textoValor, type Catalogo, type Filtro, type Grupo, type Parametro } from "@/datos/parametros";
import { useConsulta } from "@/datos/useConsulta";

const fecha = (t: string) => t.slice(0, 10).split("-").map(Number).reverse().join("/");

export function AdminParametros() {
  const c = useConsulta(useCallback(() => leerParametros(), []));
  const catalogo = c.datos?.catalogo;
  return (
    <div className="mt-4 flex flex-col gap-4">
      <Aviso mensaje={c.error} />
      {c.cargando && !catalogo ? <Cargando /> : null}
      {catalogo ? <Lista catalogo={catalogo} /> : null}
    </div>
  );
}

function Lista({ catalogo }: { catalogo: Catalogo }) {
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const visibles = filtrar(catalogo, filtro);
  const cuantos = (f: Filtro) => filtrar(catalogo, f).length;
  const distintos = cuantos("distintos");
  const opciones: { valor: Filtro; texto: string }[] = [
    { valor: "todos", texto: `Todos (${cuantos("todos")})` },
    { valor: "sin_fuente", texto: `Sin referencia (${cuantos("sin_fuente")})` },
    { valor: "por_leer", texto: `Por comprobar (${cuantos("por_leer")})` },
    ...(distintos || filtro === "distintos" ? [{ valor: "distintos" as const, texto: `Distintos (${distintos})` }] : []),
  ];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-[13px] text-texto-2">Valores que usan los cálculos, y de dónde sale cada uno. Solo lectura.</p>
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
                  grupos={agruparPorFuente(suyos, catalogo.sources)}
                  total={suyos.length}
                  sinP={a.area === "cultivos" && filtro === "todos" ? catalogo.crops_without_p : []}
                />
              ) : null;
            })}
          </div>
        ))}
      </div>
      {!visibles.length ? <p className="text-[13px] text-texto-2">Ninguno.</p> : null}
    </>
  );
}

function Area({ titulo, explica, plegada, grupos, total, sinP }: { titulo: string; explica?: string; plegada: boolean; grupos: Grupo[]; total: number; sinP: string[] }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Tarjeta titulo={titulo}>
      {explica ? <p className="mb-3 text-[13px] text-texto-2">{explica}</p> : null}
      {!plegada || abierto ? (
        <div className="flex flex-col gap-5">
          {grupos.map((g) => (
            <GrupoFuente key={g.clave} g={g} />
          ))}
        </div>
      ) : null}
      {sinP.length ? <p className="mt-3 text-xs text-texto-3">Sin valor propio: {sinP.join(", ")}.</p> : null}
      {plegada ? <BotonVer abierto={abierto} alCambiar={setAbierto} texto={`Ver los ${total} valores`} /> : null}
    </Tarjeta>
  );
}

function GrupoFuente({ g }: { g: Grupo }) {
  const muchos = g.parametros.length > 12 && g.parametros.every((p) => p.label.length < 28);
  return (
    <div>
      <div className={muchos ? "grid gap-x-6 sm:grid-cols-2" : ""}>
        {g.parametros.map((p) => (
          <Fila key={p.key} p={p} />
        ))}
      </div>
      <Referencia g={g} />
    </div>
  );
}

function Fila({ p }: { p: Parametro }) {
  const distinto = diferenciaDe(p);
  return (
    <div className="border-t border-separador py-1.5 text-[13px]">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-texto-2">{p.label}</span>
        <span className="text-right text-tinta tabular-nums">{textoValor(p.value, p.unit)}</span>
      </div>
      {distinto ? <Estado tipo="aviso">{distinto}</Estado> : null}
    </div>
  );
}

function Referencia({ g }: { g: Grupo }) {
  const { fuente, detalle, base } = g;
  if (base === "sin_fuente") {
    return (
      <div className="border-t border-separador pt-1.5">
        <Estado tipo="aviso">Sin referencia</Estado>
      </div>
    );
  }
  return (
    <div className="border-t border-separador pt-1.5 text-xs text-texto-3">
      {base === "propio" ? <span>{`Definido por el proyecto. ${detalle}${fuente ? "" : "."}`}</span> : <span>Fuente:</span>}{" "}
      {fuente ? (
        <>
          <a href={fuente.url} target="_blank" rel="noreferrer">
            {fuente.authors}
            {fuente.year ? `, ${fuente.year}` : ""}. {fuente.title}
            <ExternalLink size={11} className="ml-1 inline align-baseline" aria-hidden />
          </a>
          .{base === "fuente" && detalle ? ` ${detalle}.` : ""}{" "}
          {fuente.read_on ? `Comprobada el ${fecha(fuente.read_on)}.` : <span className="text-aviso">Falta comprobarla en el documento.</span>}
          {fuente.note ? ` ${fuente.note}` : ""}
        </>
      ) : null}
    </div>
  );
}
