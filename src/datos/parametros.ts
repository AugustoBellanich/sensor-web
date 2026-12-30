// Parámetros con su referencia (Administración → Parámetros y fuentes, solo admin y staff). La lista vive en la base
// (reference_parameters y reference_sources); acá se agrupa para mostrarla. Etapa 1: solo lectura
// (sensor-central, docs/propuestas/parametros-y-referencias.md).
import { CERCA_DEL_ROCIO, DELTA_T, DIAS_HABITUAL, MIN_DIAS_HABITUAL } from "./aire";
import { mensajeBase } from "./errores";
import { CALOR_EXTREMO_C } from "./informe";
import { EFICIENCIA_DEFECTO } from "./riego";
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
export type Catalogo = { parameters: Parametro[]; sources: FuenteReferencia[]; crops_without_p: string[] };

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
