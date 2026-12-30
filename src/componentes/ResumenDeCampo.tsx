// Un campo en Inicio: franja a todo el ancho o ficha, con los mismos datos. Los avisos llegan de la pantalla;
// las lecturas y el pronóstico los pide cada campo recién cuando está a la vista, y si uno falla el resto se ve.
import { ChevronRight, CircleCheck, Clock, Droplet, OctagonAlert, Star, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { Curva } from "@/componentes/Curva";
import { IconoFam } from "@/componentes/familia";
import { AvisoLectura } from "@/componentes/Lectura";
import { IconoDelDia } from "@/componentes/Pronostico";
import { num } from "@/datos/agro";
import { VIGENCIA } from "@/datos/cache";
import { hace } from "@/datos/estado";
import { COLOR_NIVEL } from "@/datos/estadoCampo";
import { FAMILIAS } from "@/datos/familias";
import {
  aireCampo,
  esViejo,
  MAX_SUELO_FICHA,
  sueloSitio,
  type AireCampo,
  type AvisoCampo,
  type CampoInicio,
  type LecturaSitio,
  type SitioConSensor,
  type SueloSitio,
} from "@/datos/inicio";
import { diaCorto, lluviaDia, numero, pronosticoCampo, repartirAvisos, type Pronostico } from "@/datos/pronostico";
import { infoSitio, serieSitio } from "@/datos/series";
import { useConsulta } from "@/datos/useConsulta";

async function leerSitios(sitios: SitioConSensor[]) {
  const ahora = Date.now();
  const r = await Promise.all(
    sitios.map(async (sitio) => {
      const [i, s] = await Promise.all([infoSitio(sitio.id), serieSitio(sitio.id, ahora - 86400e3, ahora, 3600)]);
      const lectura: LecturaSitio | null = i.info ? { sitio, info: i.info, serie: [...s.b01, ...s.c01] } : null;
      return { lectura, error: i.error ?? s.error };
    }),
  );
  return {
    lecturas: r.map((x) => x.lectura).filter((x) => x !== null),
    error: r.find((x) => x.error)?.error ?? null,
  };
}

/** Pasa a true cuando el elemento entra en pantalla (o está por entrar) y no vuelve atrás. */
function useALaVista() {
  const ref = useRef<HTMLElement>(null);
  const [visto, setVisto] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (visto || !ref.current) return;
    const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setVisto(true), { rootMargin: "300px" });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [visto]);
  return [ref, visto] as const;
}

type Props = {
  campo: CampoInicio;
  ficha: boolean;
  favorito: boolean;
  /** Sin esto no hay estrella (un solo campo: no hay qué ordenar). */
  alternarFavorito?: () => void;
};

export function ResumenDeCampo({ campo, ficha, favorito, alternarFavorito }: Props) {
  const [ref, visto] = useALaVista();
  return (
    <section ref={ref} data-guia="campo-inicio" aria-label={campo.nombre} className="min-w-0 overflow-hidden rounded-xl border border-linea bg-tarjeta">
      <div className="flex items-stretch bg-noche text-noche-texto">
      {alternarFavorito ? (
        <button
          type="button"
          data-guia="favorito"
          aria-pressed={favorito}
          aria-label={`Favorito: ${campo.nombre}`}
          title={favorito ? "Quitar de favoritos" : "Marcar como favorito"}
          onClick={alternarFavorito}
          className={`flex w-11 shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent hover:bg-noche-2 hover:text-white ${favorito ? "text-aviso-noche" : "text-noche-texto"}`}
        >
          <Star size={17} strokeWidth={1.9} fill={favorito ? "currentColor" : "none"} aria-hidden />
        </button>
      ) : null}
      <Link to={`/campo/${campo.id}`} className={`flex min-h-[46px] min-w-0 flex-1 items-center gap-x-3.5 py-2.5 pr-[18px] text-noche-texto no-underline hover:bg-noche-2 ${alternarFavorito ? "pl-1" : "pl-[18px]"}`}>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3.5 gap-y-0.5">
          <h2 className="max-w-full truncate text-[15px] font-semibold text-white">{campo.nombre}</h2>
          {campo.sitios.length ? <Frescura t={campo.ultimo} /> : null}
        </span>
        <span className="inline-flex items-center gap-1 text-[13px] whitespace-nowrap">
          <span className={ficha ? "sr-only" : "sr-only sm:not-sr-only"}>Abrir campo</span>
          <ChevronRight size={15} aria-hidden />
        </span>
      </Link>
      </div>
      <Aviso campo={campo} />
      {visto ? <Cuerpo campo={campo} ficha={ficha} /> : <div className={ficha ? "min-h-[220px]" : "min-h-[170px]"} />}
    </section>
  );
}

function Frescura({ t }: { t: string | null }) {
  const viejo = esViejo(t);
  const Icono = viejo ? Clock : CircleCheck;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12.5px] whitespace-nowrap ${viejo ? "text-aviso-noche" : "text-ok-noche"}`}>
      <Icono size={14} strokeWidth={1.9} aria-hidden />
      {!t ? "Sin datos" : viejo ? `Último dato ${hace(t)}` : `Dato ${hace(t)}`}
    </span>
  );
}

function Aviso({ campo }: { campo: CampoInicio }) {
  const a: AvisoCampo | undefined = campo.avisos[0];
  if (!a) return null;
  const Icono = a.nivel === "grave" ? OctagonAlert : TriangleAlert;
  const mas = campo.avisos.length - 1;
  return (
    <div data-guia="avisos-inicio" className="flex items-start gap-2.5 border-b border-separador px-[18px] py-2.5 text-[13px] text-texto">
      <Icono size={16} strokeWidth={1.9} className="mt-0.5 shrink-0" color={COLOR_NIVEL[a.nivel].texto} aria-label={COLOR_NIVEL[a.nivel].nombre} />
      <span className="min-w-0">
        <Link to={a.a} className="font-semibold text-tinta no-underline hover:underline">
          {a.quien}
        </Link>
        <span aria-hidden> · </span>
        {a.texto}
        {mas ? (
          <>
            {" "}
            <Link to={`/campo/${campo.id}`} className="whitespace-nowrap no-underline hover:underline">
              y {mas} {mas === 1 ? "aviso más" : "avisos más"}
            </Link>
          </>
        ) : null}
      </span>
    </div>
  );
}

function Cuerpo({ campo, ficha }: { campo: CampoInicio; ficha: boolean }) {
  const ids = campo.sitios.map((s) => s.id).join(",");
  const { sitios } = campo;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- los sitios cambian solo si cambian sus ids
  const l = useConsulta(useCallback(() => leerSitios(sitios), [ids]), `inicio:${campo.id}:${ids}`, VIGENCIA.listas);
  const p = useConsulta(useCallback(() => pronosticoCampo(campo.id), [campo.id]), `pronostico:${campo.id}`, VIGENCIA.listas);
  const lecturas = l.datos?.lecturas ?? [];
  const aire = aireCampo(lecturas);
  const suelo = lecturas.filter((x) => x.sitio.tipo === "B01").map((x) => sueloSitio(x));
  const hayAire = campo.sitios.some((s) => s.tipo === "C01");
  const haySuelo = campo.sitios.some((s) => s.tipo === "B01");
  const pron = p.datos?.pronostico ?? null;

  const partes: { clave: string; ancho: string; contenido: ReactNode }[] = [];
  if (!campo.equipos)
    partes.push({
      clave: "vacio",
      ancho: "1fr",
      contenido: (
        <p className="text-[13px] text-texto-2">
          Todavía no hay equipos. <Link to={`/campo/${campo.id}/sitio/nuevo`}>Crear un sitio</Link>
        </p>
      ),
    });
  if (hayAire)
    partes.push({ clave: "aire", ancho: "minmax(190px,0.8fr)", contenido: l.cargando ? <Hueco lineas={3} /> : <Aire aire={aire} ficha={ficha} /> });
  if (haySuelo)
    partes.push({
      clave: "suelo",
      ancho: "minmax(300px,1.7fr)",
      contenido: l.cargando ? <Hueco lineas={campo.sitios.filter((s) => s.tipo === "B01").length + 1} /> : <Suelo sitios={suelo} ficha={ficha} campo={campo.id} />,
    });
  if (!p.datos?.ausente)
    partes.push({ clave: "pronostico", ancho: "minmax(250px,1.2fr)", contenido: p.cargando ? <Hueco lineas={4} /> : <Dias p={pron} error={p.error} ficha={ficha} /> });

  return (
    <>
      {l.error ? (
        <div className="px-[18px] pt-3">
          <AvisoLectura consultas={[l]} />
        </div>
      ) : null}
      <div
        className={ficha ? "flex flex-col divide-y divide-separador" : "grid grid-cols-1 divide-y divide-separador lg:grid-cols-(--columnas) lg:divide-x lg:divide-y-0"}
        style={{ "--columnas": partes.map((x) => x.ancho).join(" ") } as React.CSSProperties}
      >
        {partes.map((x) => (
          <div key={x.clave} className="min-w-0 px-[18px] py-3.5">
            {x.contenido}
          </div>
        ))}
      </div>
    </>
  );
}

/** Lugar reservado mientras se lee, para que la pantalla no salte. */
function Hueco({ lineas }: { lineas: number }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="text-[12.5px] text-texto-3">Leyendo…</span>
      {Array.from({ length: lineas }, (_, i) => (
        <span key={i} aria-hidden className="h-4 rounded bg-superficie" />
      ))}
    </div>
  );
}

function Rotulo({ children }: { children: ReactNode }) {
  return <h3 className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-medium text-texto-3">{children}</h3>;
}

function Aire({ aire, ficha }: { aire: AireCampo | null; ficha: boolean }) {
  if (!aire)
    return (
      <>
        <Rotulo>
          <IconoFam familia="clima" tamano={15} /> Aire
        </Rotulo>
        <p className="text-[13px] text-texto-3">Sin datos</p>
      </>
    );
  const curva = aire.viejo || aire.curva.length < 2 ? null : (
    <div className={ficha ? "min-w-0 flex-1" : "mt-3"}>
      <Curva puntos={aire.curva} color={FAMILIAS.clima.color} rango={4} unidad="°C" alto={ficha ? 34 : 30} />
      <span className="text-xs text-texto-3">Últimas 24 h</span>
    </div>
  );
  return (
    <Link to={`/sitio/${aire.id}`} title={aire.titulo} className="block text-inherit no-underline">
      <Rotulo>
        <IconoFam familia="clima" tamano={15} /> {aire.viejo ? "Aire, último dato" : "Aire, ahora"}
      </Rotulo>
      <div className={ficha ? "flex items-end gap-5" : ""}>
        <div>
          <span className={`block leading-tight font-semibold ${aire.viejo ? "text-2xl text-texto-3" : "text-[32px] text-tinta"}`}>{aire.temp != null ? `${num(aire.temp)} °C` : "—"}</span>
          {aire.humedad != null ? <span className="block text-[13px] text-texto-2">{num(aire.humedad, 0)} % de humedad</span> : null}
          {aire.varios ? <span className="block text-[12.5px] text-texto-3">{aire.titulo}</span> : null}
          {aire.viejo ? (
            <span className="mt-1 flex items-center gap-1.5 text-[12.5px] text-texto-3">
              <Clock size={13} aria-hidden /> {hace(aire.t)}
            </span>
          ) : null}
        </div>
        {curva}
      </div>
    </Link>
  );
}

function Suelo({ sitios, ficha, campo }: { sitios: SueloSitio[]; ficha: boolean; campo: string }) {
  const vistos = ficha ? sitios.slice(0, MAX_SUELO_FICHA) : sitios;
  const mas = sitios.length - vistos.length;
  const columnas = ficha ? "grid-cols-[minmax(0,1fr)_56px_minmax(76px,auto)]" : "grid-cols-[minmax(0,1fr)_minmax(76px,auto)] sm:grid-cols-[minmax(0,1fr)_84px_minmax(84px,auto)_60px]";
  return (
    <>
      <Rotulo>
        <IconoFam familia="suelo" tamano={15} /> Humedad del suelo, 24 h
      </Rotulo>
      <div className="flex flex-col divide-y divide-separador">
        {vistos.map((s) => (
          <Link key={s.id} to={`/sitio/${s.id}`} className={`grid ${columnas} items-center gap-3 py-1.5 text-[13px] text-inherit no-underline hover:bg-(--t-fafbfc)`}>
            <span className="min-w-0">
              <span className="block truncate text-tinta">{s.titulo}</span>
              <span className="block truncate text-xs text-texto-3">
                {[s.valor ? s.etiqueta : null, s.origen, s.viejo && s.t ? hace(s.t) : null].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className={ficha ? "" : "hidden sm:block"}>{s.viejo ? null : <Curva puntos={s.curva} color={FAMILIAS.suelo.color} rango={s.rango} unidad="%" />}</span>
            <span className={`text-right whitespace-nowrap ${!s.valor ? "text-xs text-texto-3" : s.viejo ? "text-texto-3" : "font-semibold text-tinta"}`}>{s.valor ?? s.etiqueta}</span>
            {ficha ? null : <span className="hidden text-right whitespace-nowrap text-texto-2 sm:block">{s.temp != null ? `${num(s.temp)} °C` : "—"}</span>}
          </Link>
        ))}
      </div>
      {mas > 0 ? (
        <Link to={`/campo/${campo}`} className="mt-1.5 inline-block text-[12.5px] no-underline hover:underline">
          {mas} {mas === 1 ? "sitio más" : "sitios más"}
        </Link>
      ) : null}
    </>
  );
}

function Dias({ p, error, ficha }: { p: Pronostico | null; error: string | null; ficha: boolean }) {
  if (!p || !p.available)
    return (
      <>
        <Rotulo>Pronóstico</Rotulo>
        <p className="text-[13px] text-texto-3">{p && !p.available ? `${p.reason}.` : (error ?? "Sin pronóstico")}</p>
      </>
    );
  const dias = p.days.slice(0, 3);
  const aviso = repartirAvisos(p).arriba.find((a) => a.clave === "temperatura")?.aviso;
  const fuentes = (p.sources ?? []).map((s) => s.attribution).join(" · ");
  return (
    <>
      <Rotulo>Pronóstico de la zona</Rotulo>
      {ficha ? (
        <div className="grid grid-cols-3 gap-2 text-[13px]">
          {dias.map((d) => (
            <div key={d.date} title={d.text}>
              <span className="flex items-center gap-1.5 text-texto-2">
                <IconoDelDia icono={d.icon} /> {diaCorto(d.name)}
              </span>
              <span className="block font-semibold text-tinta">
                {numero(d.tmax.med)}° / {numero(d.tmin.med)}°
              </span>
              <Lluvia texto={lluviaDia(d)} />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-separador text-[13px]">
          {dias.map((d) => (
            <div key={d.date} className="grid grid-cols-[52px_18px_minmax(0,1fr)_auto] items-center gap-2 py-1.5">
              <span className="whitespace-nowrap text-texto-2">{diaCorto(d.name)}</span>
              <IconoDelDia icono={d.icon} />
              <span className="min-w-0">
                {d.text}
                <Lluvia texto={lluviaDia(d)} />
              </span>
              <span className="font-semibold whitespace-nowrap text-tinta">
                {numero(d.tmax.med)}° / {numero(d.tmin.med)}°
              </span>
            </div>
          ))}
        </div>
      )}
      {aviso ? (
        <p className="mt-2 flex items-start gap-1.5 text-[13px]" style={{ color: COLOR_NIVEL[aviso.level].texto }}>
          <TriangleAlert size={15} strokeWidth={1.9} className="mt-0.5 shrink-0" aria-hidden /> {aviso.text}
        </p>
      ) : null}
      {fuentes ? <p className="mt-2 text-[11.5px] text-texto-3">{fuentes}</p> : null}
    </>
  );
}

function Lluvia({ texto }: { texto: string | null }) {
  return texto ? (
    <span className="flex items-center gap-1 text-[12.5px] whitespace-nowrap text-(--t-0369a1)">
      <Droplet size={12} strokeWidth={2.2} aria-label="Lluvia" /> {texto}
    </span>
  ) : null;
}
