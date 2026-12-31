// Parámetros con su referencia (Administración → Parámetros y fuentes, solo admin y staff). La lista vive en la base
// (reference_parameters y reference_sources); acá se agrupa para mostrarla. Los que traen rango los edita admin, con la
// fuente y el motivo (D-203): el control de verdad lo hace set_parameter en la base. El resto se cambia por migración
// (sensor-central, docs/propuestas/edicion-de-parametros.md).
import { CERCA_DEL_ROCIO, DELTA_T, DIAS_HABITUAL, MIN_DIAS_HABITUAL } from "./aire";
import { mensajeBase } from "./errores";
import { fechaHoraArg } from "./grafico";
import { CALOR_EXTREMO_C } from "./informe";
import { EFICIENCIA_DEFECTO, leerNumero } from "./riego";
import { supabase } from "./supabase";

export type Valor = number | string;
/** Qué respalda el valor: coincide o difiere con una fuente leída, fuente sin leer, medido, criterio propio o nada. */
export type Base = "coincide" | "difiere" | "sin_leer" | "medido" | "criterio" | "sin_respaldo";
export type Parametro = {
  key: string;
  area: string;
  label: string;
  unit: string | null;
  /** El que se usa hoy. */
  value: Valor | null;
  /** El que respalda la referencia. */
  reference_value: Valor;
  changed: boolean;
  basis: Base;
  source: string | null;
  source_2: string | null;
  /** De dónde salió el valor y qué dice la fuente. */
  why: string | null;
  /** Decisión de sensor-central que lo fijó. */
  decision: string | null;
  fixed: boolean;
  /** Con rango, admin lo edita. */
  min?: number | null;
  max?: number | null;
  /** Versión en uso, si se edita. */
  version?: number | null;
  /** Lotes vigentes que usan este p (sin p propio). */
  plots?: number | null;
};
export type FuenteReferencia = {
  code: string;
  title: string;
  authors: string;
  year: number | null;
  url: string;
  kind: string;
  /** Día en que se comprobó el valor en el documento; null = falta leerlo. */
  read_on: string | null;
  note: string | null;
};
export type CultivoSinP = { key: string; label: string; plots: number };
export type Catalogo = { parameters: Parametro[]; sources: FuenteReferencia[]; crops_without_p: string[]; crops_to_assign?: CultivoSinP[] };

/** `columna`: en pantallas anchas, 0 a la izquierda y 1 a la derecha. */
export const AREAS: { area: string; titulo: string; columna: 0 | 1; explica?: string; plegada?: boolean }[] = [
  { area: "cultivos", titulo: "Cultivos", columna: 0, explica: "Factor p: parte del agua útil que se puede gastar antes de regar." },
  { area: "riego", titulo: "Riego", columna: 1, explica: "Se usa si el lote no tiene una eficiencia cargada." },
  { area: "aire", titulo: "Aire", columna: 1 },
  { area: "cubierta", titulo: "Clima bajo cubierta", columna: 0 },
  { area: "pronostico", titulo: "Pronóstico", columna: 1, explica: "El resto de las reglas está en Modelo de pronóstico." },
  { area: "suelo", titulo: "Suelo", columna: 0 },
  { area: "estado_campo", titulo: "Estado del campo", columna: 0, plegada: true },
  { area: "calidad", titulo: "Marcas de calidad", columna: 1, plegada: true },
  { area: "avisos_agua", titulo: "Avisos de lluvia y riego", columna: 0, plegada: true },
  { area: "red", titulo: "Salud de los equipos", columna: 1, plegada: true },
];

/** Valores que la web todavía tiene copiados en su código. Si no coinciden con el que se usa, la lista lo dice. */
export const COPIAS_WEB: Record<string, number> = {
  "aire.rocio_mojado": CERCA_DEL_ROCIO,
  "aire.habitual_dias": DIAS_HABITUAL,
  "aire.habitual_min": MIN_DIAS_HABITUAL,
  "pronostico.delta_t_min": DELTA_T.min,
  "pronostico.delta_t_max": DELTA_T.max,
  "pronostico.calor_extremo": CALOR_EXTREMO_C,
  ...Object.fromEntries(Object.entries(EFICIENCIA_DEFECTO).map(([metodo, v]) => [`eficiencia.${metodo}`, v])),
};

/** "0,88", "2 °C", "Magnus-Tetens". */
export function textoValor(v: Valor | null, unidad: string | null): string {
  if (v == null) return "Sin valor";
  const t = typeof v === "number" ? String(v).replace(".", ",").replace("-", "−") : v;
  return unidad ? `${t} ${unidad}` : t;
}

/** Qué no coincide en un parámetro, o null. */
export function diferenciaDe(p: Parametro): string | null {
  if (p.changed) return `Cambiado: la referencia es ${textoValor(p.reference_value, p.unit)}`;
  const copia = COPIAS_WEB[p.key];
  return copia != null && copia !== p.value ? `La web usa ${textoValor(copia, p.unit)}` : null;
}

export const TEXTO_BASE: Record<Base, string> = {
  coincide: "Coincide con la fuente",
  difiere: "La fuente da otro valor",
  sin_leer: "Falta leer la fuente",
  medido: "Medido por el proyecto",
  criterio: "Criterio del proyecto",
  sin_respaldo: "Sin respaldo",
};
/** Los que piden una decisión: buscarles fuente, ensayarlos o cambiarlos. */
export const A_REVISAR: Base[] = ["difiere", "sin_leer", "sin_respaldo"];

export type Filtro = "todos" | "fuente" | "propios" | "revisar" | "distintos";

export function filtrar(c: Catalogo, filtro: Filtro): Parametro[] {
  return c.parameters.filter((p) => {
    if (filtro === "fuente") return p.basis === "coincide";
    if (filtro === "propios") return p.basis === "medido" || p.basis === "criterio";
    if (filtro === "revisar") return A_REVISAR.includes(p.basis);
    return filtro === "distintos" ? diferenciaDe(p) != null : true;
  });
}

export type Grupo = { clave: string; base: Base; fuentes: FuenteReferencia[]; motivo: string | null; decision: string | null; parametros: Parametro[] };

/** Junta los que comparten respaldo y motivo, en el orden en que aparecen. */
export function agrupar(parametros: Parametro[], fuentes: FuenteReferencia[]): Grupo[] {
  const m = new Map(fuentes.map((s) => [s.code, s]));
  const grupos = new Map<string, Grupo>();
  for (const p of parametros) {
    const clave = [p.basis, p.source, p.source_2, p.why, p.decision].join("|");
    const g = grupos.get(clave);
    if (g) g.parametros.push(p);
    else {
      const suyas = [p.source, p.source_2].flatMap((c) => (c && m.get(c)) || []);
      grupos.set(clave, { clave, base: p.basis, fuentes: suyas, motivo: p.why, decision: p.decision, parametros: [p] });
    }
  }
  return [...grupos.values()];
}

export async function leerParametros(): Promise<{ catalogo: Catalogo | null; error: string | null }> {
  const { data, error } = await supabase.rpc("parameter_catalog");
  return error ? { catalogo: null, error: mensajeBase(error.message) } : { catalogo: data as Catalogo, error: null };
}

// ------------------------------------------------------------------ edición (D-203)

export const esEditable = (p: Parametro): boolean => p.min != null && p.max != null;
export const esFactorP = (p: { key: string }): boolean => p.key.startsWith("p.");

/** Umbral de agua útil (%) que resulta de un p, como en la base. */
export const umbralDeP = (p: number): number => Math.round((1 - p) * 100);

/** "1 lote", "11 lotes". */
export const textoLotes = (n: number): string => (n === 1 ? "1 lote" : `${n} lotes`);

/** Un cultivo que usa el p general, listo para darle uno propio. */
export const parametroNuevo = (c: CultivoSinP): Parametro => ({
  key: c.key, area: "cultivos", label: c.label, unit: null, value: null, reference_value: "", changed: false, basis: "coincide", source: null, source_2: null,
  why: null, decision: null, fixed: false, min: 0.1, max: 0.9, version: null, plots: c.plots,
});

export type VersionParametro = {
  version: number;
  value: number;
  basis: "coincide" | "difiere" | "medido";
  source_code: string | null;
  source_min: number | null;
  source_max: number | null;
  evidence: string | null;
  reason: string;
  valid_from: string;
  autor: { full_name: string | null } | null;
};

export const TIPOS_FUENTE = [
  { valor: "inta", texto: "INTA" },
  { valor: "organismo", texto: "Organismo público" },
  { valor: "extension", texto: "Extensión universitaria" },
  { valor: "articulo", texto: "Artículo o tesis" },
  { valor: "empresa", texto: "Empresa" },
] as const;

export const FUENTE_NUEVA = "nueva";
/** Lo escrito en el formulario, como texto. `fuente`: código de una cargada, FUENTE_NUEVA o "". */
export type Borrador = {
  valor: string;
  medido: boolean;
  fuente: string;
  titulo: string;
  autores: string;
  anio: string;
  tipo: string;
  enlace: string;
  desde: string;
  hasta: string;
  ensayo: string;
  motivo: string;
};
export const BORRADOR_VACIO: Borrador = { valor: "", medido: false, fuente: "", titulo: "", autores: "", anio: "", tipo: "inta", enlace: "", desde: "", hasta: "", ensayo: "", motivo: "" };

const conComa = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

/** El formulario con los datos de una versión anterior; el motivo se escribe de nuevo. */
export const borradorDe = (v: VersionParametro): Borrador => ({
  ...BORRADOR_VACIO,
  valor: conComa(v.value),
  medido: v.basis === "medido",
  fuente: v.source_code ?? "",
  desde: conComa(v.source_min),
  hasta: v.source_max === v.source_min ? "" : conComa(v.source_max),
  ensayo: v.evidence ?? "",
});

/** Si el valor está dentro de lo que da la fuente; null si falta un dato. */
export function coincideConFuente(b: Borrador): boolean | null {
  const v = leerNumero(b.valor);
  const desde = leerNumero(b.desde);
  if (v == null || desde == null) return null;
  return v >= desde && v <= (leerNumero(b.hasta) ?? desde);
}

export type PedidoParametro = {
  p_key: string;
  p_value: number;
  p_reason: string;
  p_source?: string;
  p_new_source?: { title: string; authors: string; year: number | null; url: string; kind: string };
  p_source_min?: number;
  p_source_max?: number;
  p_evidence?: string;
};

/** Lo que se manda a la base, o qué falta corregir. */
export function armarPedido(p: Parametro, b: Borrador): { pedido: PedidoParametro } | { falta: string } {
  const valor = leerNumero(b.valor);
  const { min, max } = p;
  if (valor == null) return { falta: "Escribí el valor nuevo." };
  if (min == null || max == null) return { falta: "Este valor no se edita desde acá." };
  if (valor < min || valor > max) return { falta: `El valor tiene que estar entre ${textoValor(min, null)} y ${textoValor(max, p.unit)}.` };
  if (Math.abs(valor * 100 - Math.round(valor * 100)) > 1e-9) return { falta: "El valor puede tener hasta dos decimales." };
  const pedido: PedidoParametro = { p_key: p.key, p_value: valor, p_reason: b.motivo.trim() };
  if (b.medido) {
    if (!b.ensayo.trim()) return { falta: "Escribí dónde está el ensayo." };
    pedido.p_evidence = b.ensayo.trim();
  } else {
    if (!b.fuente) return { falta: "Elegí la fuente o agregá una." };
    if (b.fuente === FUENTE_NUEVA) {
      if (!b.titulo.trim() || !b.autores.trim()) return { falta: "Escribí el título y los autores de la fuente." };
      const anio = b.anio.trim();
      if (anio && !/^(19|20)\d{2}$/.test(anio)) return { falta: "El año tiene que tener 4 cifras." };
      if (!/^https:\/\/[^\s/]+\.\S+$/.test(b.enlace.trim())) return { falta: "El enlace tiene que empezar con https:// y no tener espacios." };
      pedido.p_new_source = { title: b.titulo.trim(), authors: b.autores.trim(), year: anio ? Number(anio) : null, url: b.enlace.trim(), kind: b.tipo };
    } else pedido.p_source = b.fuente;
    const desde = leerNumero(b.desde);
    const hasta = leerNumero(b.hasta);
    if (desde == null || (b.hasta.trim() && hasta == null)) return { falta: "Escribí qué valor da la fuente." };
    if (hasta != null && hasta < desde) return { falta: "En lo que da la fuente, el segundo valor tiene que ser mayor que el primero." };
    pedido.p_source_min = desde;
    if (hasta != null) pedido.p_source_max = hasta;
  }
  if (!pedido.p_reason) return { falta: "Escribí el motivo." };
  return { pedido };
}

/** "Da 0,5", "Da de 0,4 a 0,45". */
export const textoDaFuente = (v: VersionParametro, unidad: string | null): string | null =>
  v.source_min == null ? null : v.source_max === v.source_min ? `Da ${textoValor(v.source_min, unidad)}` : `Da de ${textoValor(v.source_min, null)} a ${textoValor(v.source_max, unidad)}`;

/** Día en hora argentina: "18/12/2026". */
export const diaDeVersion = (t: string): string => fechaHoraArg(t).slice(0, 10).split("-").map(Number).reverse().join("/");

const MENSAJES: Record<string, string> = {
  no_change: "Es el mismo valor con la misma fuente: no hay nada para guardar.",
  source_exists: "Ese enlace ya está cargado: elegí esa fuente de la lista.",
  source_unread: "Esa fuente figura sin leer: no puede respaldar un valor.",
  source_not_found: "Esa fuente ya no está en la lista. Recargá la página.",
  invalid_source_value: "Revisá qué valor da la fuente.",
  invalid_source: "Revisá los datos de la fuente nueva.",
  parameter_not_editable: "Este valor no se edita desde acá.",
};
function mensajeParametro(texto: string): string {
  const clave = Object.keys(MENSAJES).find((k) => texto.includes(k));
  return clave ? MENSAJES[clave] : mensajeBase(texto);
}

export async function guardarParametro(pedido: PedidoParametro): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  const { error } = await supabase.rpc("set_parameter", pedido);
  return error ? { ok: false, mensaje: mensajeParametro(error.message) } : { ok: true };
}

export async function versionesParametro(clave: string): Promise<{ versiones: VersionParametro[]; error: string | null }> {
  const { data, error } = await supabase
    .from("parameter_versions")
    .select("version, value, basis, source_code, source_min, source_max, evidence, reason, valid_from, autor:profiles(full_name)")
    .eq("key", clave)
    .order("version", { ascending: false });
  return { versiones: (data ?? []) as unknown as VersionParametro[], error: error ? mensajeBase(error.message) : null };
}
