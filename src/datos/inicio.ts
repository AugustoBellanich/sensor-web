// Inicio: qué se muestra de cada campo (sensor-central/docs/propuestas/pagina-de-inicio.md, sección 2).
// Funciones puras, se prueban con vitest: qué avisos van y en qué orden, cuándo un dato es viejo y qué
// valor del suelo representa a cada sitio. No calcula valores nuevos: usa los de perfil.ts y agro.ts.
import { aguaUtilPerfil, num, referencias, UNIDADES, type Unidad } from "./agro";
import type { Campo } from "./campos";
import type { EstadoEquipo } from "./equipos";
import type { EstadoCampo } from "./estadoCampo";
import { aliasPropio, tituloEquipo } from "./familias";
import { estadoDeMarcas } from "./calibracion";
import { aguaPerfil, capasSuelo, ESTADO_CORTO, unidadDelSitio } from "./perfil";
import { fraseCausa, nivel, type SaludEquipo } from "./salud";
import type { InfoSitio, PuntoSerie } from "./series";

/** Hasta esta cantidad de campos, franjas a todo el ancho; con más, fichas. */
export const MAX_FRANJAS = 3;
/** Sitios de suelo que entran en una ficha. */
export const MAX_SUELO_FICHA = 4;
/** Con más de esto el dato no es "ahora" (el mismo corte que los mapas, D-96). */
export const VIEJO_MS = 2 * 60 * 60 * 1000;

export const esViejo = (t: string | null | undefined, ahora = Date.now()): boolean =>
  !t || !(ahora - Date.parse(t) <= VIEJO_MS);

// ---------------------------------------------------------------- avisos

export type AvisoCampo = {
  nivel: "grave" | "aviso";
  /** Equipo o lote. */
  quien: string;
  texto: string;
  /** Dónde se ve el detalle. */
  a: string;
};

/**
 * Los avisos de un campo, del más grave al menos. Un problema va una sola vez: si el receptor está sin
 * conexión, sus sensores no suman otro aviso por lo mismo (sí por su batería). Lo de los equipos sale de
 * network_health; por eso los avisos "red" de los lotes, que repiten lo mismo, no se toman.
 */
export function avisosCampo(salud: SaludEquipo[], estado: EstadoCampo | null, ahora = new Date()): AvisoCampo[] {
  const conProblema = salud.filter((e) => nivel(e) === "aviso" || nivel(e) === "grave");
  const caidos = new Set(
    conProblema.filter((e) => e.type === "N01" && e.causes.some((c) => c.code === "sin-conexion")).map((e) => e.device_id),
  );
  const receptorDe = (e: SaludEquipo, datos: Record<string, unknown>) =>
    typeof datos?.gateway_id === "string" ? datos.gateway_id : e.gateway_id;
  const sinDatosPor = new Map<string, number>();
  const lista: (AvisoCampo & { peso: number })[] = [];

  for (const e of conProblema)
    for (const c of e.causes) {
      const g = receptorDe(e, c.data);
      if (c.code === "sin-conexion-gateway" && g && caidos.has(g)) {
        sinDatosPor.set(g, (sinDatosPor.get(g) ?? 0) + 1);
        continue;
      }
      lista.push({
        nivel: c.severity >= 4 ? "grave" : "aviso",
        quien: aliasPropio(e.alias, e.device_id) ?? e.site_name ?? e.device_id,
        texto: fraseCausa(c, e.type, ahora),
        a: `/equipo/${e.device_id}`,
        peso: c.severity,
      });
    }
  for (const x of lista) {
    const n = sinDatosPor.get(x.a.slice("/equipo/".length));
    if (n && x.texto.startsWith("Sin conexión")) x.texto += ` ${n === 1 ? "1 equipo no envía" : `${n} equipos no envían`} datos por eso.`;
  }
  for (const l of estado?.plots ?? [])
    for (const i of l.layers.avisos.items ?? []) {
      if (i.layer === "red" || (i.level !== "grave" && i.level !== "aviso")) continue;
      lista.push({
        nivel: i.level,
        quien: l.name,
        texto: i.reason,
        a: `/campo/${estado!.establishment_id}/lote/${l.id}`,
        peso: i.level === "grave" ? 4 : 1,
      });
    }
  return lista.sort((a, b) => b.peso - a.peso).map((x) => ({ nivel: x.nivel, quien: x.quien, texto: x.texto, a: x.a }));
}

// ---------------------------------------------------------------- campos

export type SitioConSensor = { id: string; titulo: string; tipo: "B01" | "C01" };

export type CampoInicio = {
  id: string;
  nombre: string;
  avisos: AvisoCampo[];
  /** El dato más nuevo de los sensores del campo. */
  ultimo: string | null;
  /** Equipos en el campo, con receptores. */
  equipos: number;
  sitios: SitioConSensor[];
};

const PESO = { grave: 2, aviso: 1 } as const;

/** Los campos donde el usuario tiene un rol, con los que piden atención primero. */
export function armarCampos(campos: Campo[], equipos: EstadoEquipo[], salud: SaludEquipo[], estados: Map<string, EstadoCampo>): CampoInicio[] {
  return campos
    .filter((c) => c.my_role !== null)
    .map((c) => {
      const suyos = equipos.filter((e) => e.establishment_id === c.id && e.activity !== "retired");
      const sensores = suyos.filter((e) => e.type === "B01" || e.type === "C01");
      const fechas = sensores.map((e) => e.last_reading_at).filter((t): t is string => !!t);
      return {
        id: c.id,
        nombre: c.name,
        avisos: avisosCampo(salud.filter((s) => s.establishment_id === c.id), estados.get(c.id) ?? null),
        ultimo: fechas.length ? fechas.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b)) : null,
        equipos: suyos.length,
        sitios: sensores
          .filter((e) => e.site_id)
          .map((e) => ({ id: e.site_id!, titulo: tituloEquipo(e), tipo: e.type as "B01" | "C01" }))
          .sort((a, b) => a.titulo.localeCompare(b.titulo, "es")),
      };
    })
    .sort((a, b) => peso(b) - peso(a) || a.nombre.localeCompare(b.nombre, "es"));
}

const peso = (c: CampoInicio) => (c.avisos[0] ? PESO[c.avisos[0].nivel] : 0);

/** Equipos del usuario que no salen en ningún campo de Inicio: sin ubicar, o en un campo de otra persona. */
export function equiposAparte(equipos: EstadoEquipo[], campos: CampoInicio[]): { sinUbicar: number; ajenos: number } {
  const propios = new Set(campos.map((c) => c.id));
  const suyos = equipos.filter((e) => e.my_role !== null && e.activity !== "retired");
  return {
    sinUbicar: suyos.filter((e) => !e.site_id).length,
    ajenos: suyos.filter((e) => e.site_id && !(e.establishment_id && propios.has(e.establishment_id))).length,
  };
}

// ---------------------------------------------------------------- valores

export type LecturaSitio = { sitio: SitioConSensor; info: InfoSitio; serie: PuntoSerie[] };
export type PuntoCurva = { t: number; v: number | null };

export type AireCampo = { id: string; titulo: string; /** Hay más de un C01: se dice de qué sitio es el dato. */ varios: boolean; t: string; viejo: boolean; temp: number | null; humedad: number | null; curva: PuntoCurva[] };

/** El aire del campo: el C01 con el dato más nuevo. */
export function aireCampo(lecturas: LecturaSitio[], ahora = Date.now()): AireCampo | null {
  const con = lecturas
    .filter((l) => l.sitio.tipo === "C01" && l.info.last_c01)
    .sort((a, b) => Date.parse(b.info.last_c01!.t) - Date.parse(a.info.last_c01!.t));
  const l = con[0];
  if (!l) return null;
  const u = l.info.last_c01!;
  return {
    id: l.sitio.id,
    titulo: l.sitio.titulo,
    varios: lecturas.filter((x) => x.sitio.tipo === "C01").length > 1,
    t: u.t,
    viejo: esViejo(u.t, ahora),
    temp: u.air_temp,
    humedad: u.humidity,
    curva: l.serie.filter((p) => p.family === "C01").map((p) => ({ t: Date.parse(p.t), v: p.air_temp })),
  };
}

export type SueloSitio = {
  id: string;
  titulo: string;
  t: string | null;
  viejo: boolean;
  /** "62 %", "18,4 % vol"; null sin calibración o sin datos. */
  valor: string | null;
  /** Qué es el valor: "agua útil", "40 cm", o por qué no hay. */
  etiqueta: string;
  /** "Curva estándar", "Extrapolado"…; null si está calibrado. */
  origen: string | null;
  temp: number | null;
  curva: PuntoCurva[];
  /** Diferencia mínima que ocupa todo el alto de la curva, para no agrandar el ruido. */
  rango: number;
};

const clave = (i: 1 | 2 | 3, u: Unidad) => `e${i}_${u}` as const;

/**
 * El suelo de un sitio en un solo valor: agua útil del perfil si tiene PMP y CC; si no, la humedad de la
 * profundidad del medio (las profundidades no se promedian); sin curva, "Sin calibración" y nunca mV.
 */
export function sueloSitio(l: LecturaSitio, ahora = Date.now()): SueloSitio {
  const u = l.info.last_b01;
  const base = { id: l.sitio.id, titulo: l.sitio.titulo, t: u?.t ?? null, viejo: esViejo(u?.t, ahora), temp: u?.soil_temp ?? null, curva: [], rango: 2, origen: null };
  if (!u) return { ...base, valor: null, etiqueta: "Sin datos" };
  const unidad = unidadDelSitio(l.info);
  if (unidad === "mv") return { ...base, valor: null, etiqueta: "Sin calibración" };
  const capas = capasSuelo(l.info, unidad);
  const puntos = l.serie.filter((p) => p.family === "B01");
  const agua = aguaPerfil(capas);
  if (agua != null) {
    const refs = capas.map((c) => ({ i: c.i, refs: referencias(l.info.electrodes.find((e) => e.index === c.i), unidad) }));
    return {
      ...base,
      valor: `${num(agua, 0)} %`,
      etiqueta: "agua útil",
      rango: 10,
      curva: puntos.map((p) => ({ t: Date.parse(p.t), v: aguaUtilPerfil(refs.map((r) => ({ valor: p[clave(r.i, unidad)], refs: r.refs }))).pct })),
    };
  }
  const con = capas.filter((c) => c.valor != null).sort((a, b) => (a.profundidad ?? a.i) - (b.profundidad ?? b.i));
  const medio = con[Math.floor((con.length - 1) / 2)];
  if (!medio) return { ...base, valor: null, etiqueta: "Sin datos" };
  const estado = estadoDeMarcas(u.qc_flags, medio.i);
  return {
    ...base,
    origen: estado && estado !== "calibrado" ? ESTADO_CORTO[estado] : null,
    valor: `${num(medio.valor, UNIDADES[unidad].decimales)} ${UNIDADES[unidad].corto}`,
    etiqueta: medio.profundidad != null ? `${medio.profundidad} cm` : `sonda ${medio.i}`,
    curva: puntos.map((p) => ({ t: Date.parse(p.t), v: p[clave(medio.i, unidad)] })),
  };
}

/** Tramos seguidos de la curva: un hueco de datos corta la línea en lugar de unirla. */
export function tramos(curva: PuntoCurva[], saltoMs = 2.5 * 3600e3): { t: number; v: number }[][] {
  const r: { t: number; v: number }[][] = [];
  let ultimo: number | null = null;
  for (const p of [...curva].sort((a, b) => a.t - b.t)) {
    if (p.v == null || !Number.isFinite(p.v)) continue;
    if (ultimo === null || p.t - ultimo > saltoMs) r.push([]);
    r.at(-1)!.push({ t: p.t, v: p.v });
    ultimo = p.t;
  }
  return r;
}
