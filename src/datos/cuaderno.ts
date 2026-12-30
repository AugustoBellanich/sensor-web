// Cuaderno del lote (etapa 2 de lotes del campo; D-143, D-146): aplicación, fertilización, labor,
// cosecha, daño y observación. Mismo archivo en la app y en la web (cambiar en los dos). La base valida
// todo (_validar_evento_lote); acá se arma el formulario, se valida antes de enviar y se resume cada
// evento en una línea. Una carga en varios lotes es una fila por lote con el mismo client_id.
import { mensajeBase } from "./errores";
import { nuevoId } from "./ids";
import { supabase } from "./supabase";
import { tono } from "@/tema/tono";

export type TipoCuaderno = "aplicacion" | "fertilizacion" | "labor" | "cosecha" | "dano" | "observacion";

export const TIPOS_CUADERNO: readonly TipoCuaderno[] = ["aplicacion", "fertilizacion", "labor", "cosecha", "dano", "observacion"];

export const NOMBRE_TIPO_CUADERNO: Record<TipoCuaderno, string> = {
  aplicacion: "Aplicación",
  fertilizacion: "Fertilización",
  labor: "Labor",
  cosecha: "Cosecha",
  dano: "Daño",
  observacion: "Observación",
};

/** Color de cada tipo en las listas. */
export const COLOR_TIPO: Record<TipoCuaderno, string> = {
  aplicacion: tono("#b45309"),
  fertilizacion: tono("#15803d"),
  labor: tono("#475569"),
  cosecha: tono("#7c3aed"),
  dano: tono("#b91c1c"),
  observacion: tono("#0369a1"),
};

type Opcion = { valor: string; texto: string };

/** Un dato del formulario. `si`: solo se muestra (y se manda) cuando otro dato tiene uno de esos valores. */
export type CampoCuaderno = {
  clave: string;
  etiqueta: string;
  tipo: "texto" | "numero" | "entero" | "opcion" | "sino";
  obligatorio?: boolean;
  opciones?: Opcion[];
  ayuda?: string;
  ejemplo?: string;
  si?: { clave: string; valores: string[] };
};

const UNIDADES_APLICACION: Opcion[] = [
  { valor: "L/ha", texto: "L/ha" },
  { valor: "kg/ha", texto: "kg/ha" },
  { valor: "cm3/100L", texto: "cm³/100 L" },
  { valor: "g/100L", texto: "g/100 L" },
  { valor: "L", texto: "L en total" },
  { valor: "kg", texto: "kg en total" },
];
const UNIDADES_FERTILIZACION: Opcion[] = [
  { valor: "kg/ha", texto: "kg/ha" },
  { valor: "L/ha", texto: "L/ha" },
  { valor: "t/ha", texto: "t/ha" },
  { valor: "kg/planta", texto: "kg por planta" },
];

export const CAMPOS_CUADERNO: Record<TipoCuaderno, CampoCuaderno[]> = {
  aplicacion: [
    { clave: "product", etiqueta: "Producto comercial", tipo: "texto", obligatorio: true, ejemplo: "Como figura en el marbete" },
    { clave: "active_ingredient", etiqueta: "Principio activo", tipo: "texto" },
    { clave: "dose", etiqueta: "Dosis", tipo: "numero", obligatorio: true },
    { clave: "dose_unit", etiqueta: "Unidad de la dosis", tipo: "opcion", obligatorio: true, opciones: UNIDADES_APLICACION },
    { clave: "spray_volume_l_ha", etiqueta: "Volumen de caldo (L/ha)", tipo: "numero" },
    { clave: "target", etiqueta: "Plaga u objetivo", tipo: "texto", ejemplo: "Ej.: carpocapsa" },
    { clave: "withholding_days", etiqueta: "Carencia (días)", tipo: "entero", ayuda: "La del marbete para este cultivo." },
    {
      clave: "equipment",
      etiqueta: "Equipo",
      tipo: "opcion",
      opciones: [
        { valor: "pulverizadora", texto: "Pulverizadora" },
        { valor: "mochila", texto: "Mochila" },
        { valor: "otro", texto: "Otro" },
      ],
    },
    { clave: "senasa_reg", etiqueta: "N.º de registro SENASA", tipo: "texto" },
    { clave: "applied_by", etiqueta: "Aplicó", tipo: "texto" },
    { clave: "recommended_by", etiqueta: "Recomendó (técnico)", tipo: "texto" },
    { clave: "recommender_license", etiqueta: "Matrícula del técnico", tipo: "texto" },
  ],
  fertilizacion: [
    { clave: "product", etiqueta: "Producto o fórmula", tipo: "texto", obligatorio: true, ejemplo: "Ej.: urea, 15-15-15, compost" },
    { clave: "dose", etiqueta: "Dosis", tipo: "numero", obligatorio: true },
    { clave: "dose_unit", etiqueta: "Unidad de la dosis", tipo: "opcion", obligatorio: true, opciones: UNIDADES_FERTILIZACION },
    {
      clave: "method",
      etiqueta: "Forma",
      tipo: "opcion",
      obligatorio: true,
      opciones: [
        { valor: "suelo", texto: "Al suelo" },
        { valor: "foliar", texto: "Foliar" },
        { valor: "fertirriego", texto: "Fertirriego" },
      ],
    },
    { clave: "organic", etiqueta: "Orgánico o enmienda", tipo: "sino", ayuda: "Estiércol, compost u otra enmienda orgánica." },
  ],
  labor: [
    {
      clave: "type",
      etiqueta: "Labor",
      tipo: "opcion",
      obligatorio: true,
      opciones: [
        { valor: "poda", texto: "Poda" },
        { valor: "raleo", texto: "Raleo" },
        { valor: "desbrote", texto: "Desbrote" },
        { valor: "desmalezado", texto: "Desmalezado" },
        { valor: "laboreo", texto: "Laboreo del suelo" },
        { valor: "otra", texto: "Otra" },
      ],
    },
    { clave: "other", etiqueta: "Cuál", tipo: "texto", obligatorio: true, si: { clave: "type", valores: ["otra"] } },
  ],
  cosecha: [
    { clave: "quantity", etiqueta: "Cantidad", tipo: "numero", obligatorio: true },
    {
      clave: "unit",
      etiqueta: "Unidad",
      tipo: "opcion",
      obligatorio: true,
      opciones: [
        { valor: "kg", texto: "kg" },
        { valor: "t", texto: "t" },
        { valor: "bins", texto: "Bins" },
        { valor: "cajas", texto: "Cajas" },
      ],
    },
    {
      clave: "kg_per_unit",
      etiqueta: "kg por bin o caja",
      tipo: "numero",
      ayuda: "Para pasar a kg y calcular el rendimiento.",
      si: { clave: "unit", valores: ["bins", "cajas"] },
    },
    { clave: "destination", etiqueta: "Destino", tipo: "texto", ejemplo: "Ej.: cooperativa, secadero" },
  ],
  dano: [
    {
      clave: "cause",
      etiqueta: "Causa",
      tipo: "opcion",
      obligatorio: true,
      opciones: [
        { valor: "helada", texto: "Helada" },
        { valor: "granizo", texto: "Granizo" },
        { valor: "viento", texto: "Viento" },
        { valor: "plaga", texto: "Plaga" },
        { valor: "enfermedad", texto: "Enfermedad" },
        { valor: "sequia", texto: "Sequía" },
        { valor: "otra", texto: "Otra" },
      ],
    },
    { clave: "other", etiqueta: "Cuál", tipo: "texto", si: { clave: "cause", valores: ["otra"] } },
    { clave: "percent", etiqueta: "Daño estimado (% del lote)", tipo: "numero" },
  ],
  observacion: [
    // Las opciones salen de la lista del cultivo del lote (plot_phenology_stages, D-165): las pone la pantalla.
    { clave: "phenology_code", etiqueta: "Estado fenológico", tipo: "opcion", opciones: [] },
    { clave: "phenology", etiqueta: "Otro estado o detalle", tipo: "texto", ejemplo: "Ej.: 50 % de flores abiertas" },
    { clave: "pest", etiqueta: "Plaga o enfermedad vista", tipo: "texto" },
  ],
};

/** Valores del formulario: texto tal como se escribió, o sí/no. */
export type ValoresCuaderno = Record<string, string | boolean | undefined>;

export type EventoCuadernoParaBase = {
  client_id: string;
  kind: TipoCuaderno;
  occurred_on: string;
  occurred_time: string | null;
  data: Record<string, string | number | boolean>;
  notes: string | null;
};

/** Una fila del cuaderno (plot_notebook o establishment_notebook). */
export type EventoCuaderno = {
  id: string;
  client_id: string;
  plot_id: string;
  plot_name?: string;
  kind: TipoCuaderno;
  occurred_on: string;
  occurred_time: string | null;
  data: Record<string, string | number | boolean>;
  notes: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  voided_at: string | null;
  void_reason: string | null;
  crop_code: string | null;
  crop_name: string | null;
  area_ha: number | null;
  harvest_from: string | null;
  harvest_kg: number | null;
  kg_per_ha: number | null;
  withholding: { event_id: string; product: string; applied_on: string; harvest_from: string } | null;
};

export type Producto = { id: string; kind: "fitosanitario" | "fertilizante"; name: string; active_ingredient: string | null; default_unit: string | null };

// ---------------------------------------------------------------- fechas y números

/** Hoy en Argentina (AAAA-MM-DD). */
export function hoyArg(ahora: Date = new Date()): string {
  return new Date(ahora.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
}

/** "1,5" o "1.5" → 1.5; vacío o inválido → null. */
export function leerNumeroCuaderno(texto: string): number | null {
  const t = texto.trim().replace(/\s/g, "").replace(",", ".");
  if (!t || !/^-?\d*\.?\d+$/.test(t)) return null;
  return Number(t);
}

const dmy = (f: string) => f.split("-").reverse().join("/");
const sumarDias = (f: string, dias: number) =>
  new Date(Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10) + dias)).toISOString().slice(0, 10);
const coma = (v: number, d = 1) => v.toLocaleString("es-AR", { maximumFractionDigits: d });

// ---------------------------------------------------------------- formulario

/** Los datos que se ven con los valores actuales (los que dependen de otro aparecen solo si corresponde). */
export function camposVisibles(tipo: TipoCuaderno, v: ValoresCuaderno): CampoCuaderno[] {
  return CAMPOS_CUADERNO[tipo].filter((c) => !c.si || c.si.valores.includes(String(v[c.si.clave] ?? "")));
}

/** Pasa los datos guardados de un evento a valores del formulario (para corregirlo). */
export function valoresDe(e: Pick<EventoCuaderno, "kind" | "data">): ValoresCuaderno {
  const v: ValoresCuaderno = {};
  for (const c of CAMPOS_CUADERNO[e.kind]) {
    const x = e.data[c.clave];
    if (x == null) continue;
    v[c.clave] = c.tipo === "sino" ? Boolean(x) : typeof x === "number" ? String(x).replace(".", ",") : String(x);
  }
  return v;
}

type Armado = { ok: true; evento: EventoCuadernoParaBase } | { ok: false; mensaje: string };

/** Valida el formulario y arma el evento para la base (con un client_id nuevo si no se da uno). */
export function armarEventoCuaderno(
  f: { tipo: TipoCuaderno; fecha: string; hora?: string; valores: ValoresCuaderno; notas: string },
  hoy: string = hoyArg(),
  clientId: string = nuevoId(),
): Armado {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha)) return { ok: false, mensaje: "Poné la fecha." };
  if (f.fecha > hoy) return { ok: false, mensaje: "La fecha no puede ser futura." };
  if (f.fecha < "2000-01-01") return { ok: false, mensaje: "Revisá la fecha." };
  const data: Record<string, string | number | boolean> = {};
  for (const c of camposVisibles(f.tipo, f.valores)) {
    const x = f.valores[c.clave];
    if (c.tipo === "sino") {
      if (typeof x === "boolean") data[c.clave] = x;
      continue;
    }
    const t = typeof x === "string" ? x.trim() : "";
    if (!t) {
      if (c.obligatorio) return { ok: false, mensaje: `Falta ${c.etiqueta.toLowerCase()}.` };
      continue;
    }
    if (c.tipo === "texto" || c.tipo === "opcion") {
      if (t.length > 200) return { ok: false, mensaje: `${c.etiqueta}: hasta 200 caracteres.` };
      data[c.clave] = t;
      continue;
    }
    const n = leerNumeroCuaderno(t);
    if (n == null) return { ok: false, mensaje: `${c.etiqueta}: escribí un número.` };
    if (c.tipo === "entero" && !Number.isInteger(n)) return { ok: false, mensaje: `${c.etiqueta}: un número entero.` };
    const fuera = rango(c.clave, n);
    if (fuera) return { ok: false, mensaje: `${c.etiqueta}: ${fuera}.` };
    data[c.clave] = n;
  }
  const notas = f.notas.trim();
  if (f.tipo === "observacion" && !data.phenology && !data.phenology_code && !data.pest && !notas)
    return { ok: false, mensaje: "Cargá el estado fenológico, la plaga o una nota." };
  if (notas.length > 2000) return { ok: false, mensaje: "La nota es demasiado larga." };
  const hora = f.tipo === "aplicacion" && f.hora && /^\d{2}:\d{2}$/.test(f.hora) ? f.hora : null;
  return { ok: true, evento: { client_id: clientId, kind: f.tipo, occurred_on: f.fecha, occurred_time: hora, data, notes: notas || null } };
}

function rango(clave: string, n: number): string | null {
  switch (clave) {
    case "dose":
      return n <= 0 || n > 100000 ? "mayor que 0" : null;
    case "quantity":
      return n <= 0 || n > 100000000 ? "mayor que 0" : null;
    case "kg_per_unit":
      return n <= 0 || n > 5000 ? "entre 0 y 5000" : null;
    case "spray_volume_l_ha":
      return n <= 0 || n > 10000 ? "entre 0 y 10000" : null;
    case "withholding_days":
      return n < 0 || n > 365 ? "entre 0 y 365" : null;
    case "percent":
      return n < 0 || n > 100 ? "entre 0 y 100" : null;
  }
  return null;
}

// ---------------------------------------------------------------- mostrar

const textoOpcion = (tipo: TipoCuaderno, clave: string, valor: unknown) =>
  CAMPOS_CUADERNO[tipo].find((c) => c.clave === clave)?.opciones?.find((o) => o.valor === valor)?.texto ??
  (valor == null ? null : String(valor));

/** kg de una cosecha: kg, t, o bins y cajas con kg por unidad. Sin dato para pasar a kg: null. */
export function kgCosecha(d: Record<string, unknown>): number | null {
  const q = typeof d.quantity === "number" ? d.quantity : null;
  if (q == null) return null;
  if (d.unit === "kg") return q;
  if (d.unit === "t") return q * 1000;
  return typeof d.kg_per_unit === "number" ? q * d.kg_per_unit : null;
}

/** Lo principal del evento en una línea. */
export function resumenEvento(e: Pick<EventoCuaderno, "kind" | "data" | "notes"> & { kg_per_ha?: number | null }): string {
  const d = e.data;
  const n = (x: unknown) => (typeof x === "number" ? coma(x, 2) : null);
  const partes: (string | null)[] = (() => {
    switch (e.kind) {
      case "aplicacion":
        return [
          d.product as string,
          d.dose != null ? `${n(d.dose)} ${textoOpcion("aplicacion", "dose_unit", d.dose_unit)}` : null,
          (d.target as string) ?? null,
          d.withholding_days != null ? `carencia ${d.withholding_days} días` : null,
        ];
      case "fertilizacion":
        return [
          d.product as string,
          d.dose != null ? `${n(d.dose)} ${textoOpcion("fertilizacion", "dose_unit", d.dose_unit)}` : null,
          textoOpcion("fertilizacion", "method", d.method)?.toLowerCase() ?? null,
          d.organic ? "orgánico" : null,
        ];
      case "labor":
        return [d.type === "otra" ? (d.other as string) : textoOpcion("labor", "type", d.type)];
      case "cosecha": {
        const kg = kgCosecha(d);
        const unidad = textoOpcion("cosecha", "unit", d.unit)?.toLowerCase();
        return [
          `${n(d.quantity)} ${unidad}${kg != null && d.unit !== "kg" ? ` (${coma(kg, 0)} kg)` : ""}`,
          e.kg_per_ha != null ? `${coma(e.kg_per_ha, 0)} kg/ha` : null,
          (d.destination as string) ?? null,
        ];
      }
      case "dano":
        return [
          d.cause === "otra" && d.other ? (d.other as string) : textoOpcion("dano", "cause", d.cause),
          d.percent != null ? `${n(d.percent)} %` : null,
        ];
      case "observacion":
        return [textoEstadoFenologico(d.phenology_code), (d.phenology as string) ?? null, (d.pest as string) ?? null];
    }
  })();
  return [...partes, e.notes].filter(Boolean).join(" · ");
}

/** "Se puede cosechar desde el 01/12/2026" para una aplicación con carencia. */
export function textoCarencia(fecha: string, dias: number | null | undefined): string | null {
  if (dias == null) return null;
  return `Se puede cosechar desde el ${dmy(sumarDias(fecha, dias))}.`;
}

/**
 * La aplicación del lote (no anulada) cuya carencia todavía no pasó en esa fecha: la de cosecha más
 * tardía. Sirve para avisar al cargar una cosecha; no prohíbe.
 */
export function carenciaVigente(
  eventos: Pick<EventoCuaderno, "id" | "kind" | "occurred_on" | "data" | "voided_at">[],
  fecha: string,
): { producto: string; aplicada: string; desde: string } | null {
  let mejor: { producto: string; aplicada: string; desde: string } | null = null;
  for (const e of eventos) {
    if (e.kind !== "aplicacion" || e.voided_at || typeof e.data.withholding_days !== "number") continue;
    if (e.occurred_on > fecha) continue;
    const desde = sumarDias(e.occurred_on, e.data.withholding_days);
    if (desde > fecha && (!mejor || desde > mejor.desde))
      mejor = { producto: String(e.data.product ?? "una aplicación"), aplicada: e.occurred_on, desde };
  }
  return mejor;
}

export function textoAvisoCarencia(c: { producto: string; aplicada: string; desde: string }): string {
  return `Dentro de la carencia de ${c.producto} (aplicado el ${dmy(c.aplicada)}): se podía cosechar desde el ${dmy(c.desde)}.`;
}

/** Sugerencias de producto: lo cargado en el campo primero, después la lista; sin repetir. */
export function sugerirProductos(texto: string, delCampo: string[], lista: string[], max = 8): string[] {
  const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const t = norm(texto);
  const vistos = new Set<string>();
  const salida: string[] = [];
  for (const p of [...delCampo, ...lista]) {
    const k = norm(p);
    if (!k || vistos.has(k) || (t && !k.includes(t)) || k === t) continue;
    vistos.add(k);
    salida.push(p.trim());
    if (salida.length >= max) break;
  }
  return salida;
}

// ---------------------------------------------------------------- errores

const NOMBRE_CLAVE: Record<string, string> = Object.fromEntries(
  Object.values(CAMPOS_CUADERNO).flatMap((cs) => cs.map((c) => [c.clave, c.etiqueta.toLowerCase()])),
);

const MENSAJES_CUADERNO: [string, string][] = [
  ["plot_event_kind_invalid", "Elegí qué se carga."],
  ["occurred_on_required", "Poné la fecha."],
  ["occurred_on_future", "La fecha no puede ser futura."],
  ["occurred_on_invalid", "Revisá la fecha."],
  ["occurred_time_only_application", "La hora se carga solo en aplicaciones."],
  ["observation_empty", "Cargá el estado fenológico, la plaga o una nota."],
  ["plot_event_voided", "Ese evento está anulado."],
  ["plot_event_not_found", "Ese evento ya no existe."],
  ["notes_too_long", "La nota es demasiado larga."],
  ["invalid_data", "Los datos no son válidos: actualizá la app."],
  ["unknown_field", "Los datos no son válidos: actualizá la app."],
];

/** Mensaje en español para un error del cuaderno; los que nombran un dato dicen cuál. */
export function mensajeCuaderno(texto: string | null | undefined): string {
  const t = texto ?? "";
  const campo = /(field_required|invalid_field): (\w+)/.exec(t);
  if (campo) {
    const nombre = NOMBRE_CLAVE[campo[2]] ?? campo[2];
    return campo[1] === "field_required" ? `Falta ${nombre}.` : `Revisá ${nombre}.`;
  }
  const m = MENSAJES_CUADERNO.find(([k]) => t.includes(k));
  return m ? m[1] : mensajeBase(t);
}

const sinRed = (t: string) => /network|fetch|Failed to fetch|timeout/i.test(t);

// ---------------------------------------------------------------- base

/** Cuaderno de un lote, del más nuevo al más viejo (desde incluido, hasta sin incluir). */
export async function cuadernoLote(lote: string, desde?: string, hasta?: string): Promise<{ eventos: EventoCuaderno[]; error: string | null }> {
  const { data, error } = await supabase.rpc("plot_notebook", { p_plot_id: lote, p_from: desde ?? null, p_to: hasta ?? null });
  return { eventos: (data ?? []) as EventoCuaderno[], error: error ? mensajeCuaderno(error.message) : null };
}

/** Cuaderno de todo el campo entre dos fechas (una campaña), con el nombre de cada lote. */
export async function cuadernoCampo(campo: string, desde: string, hasta: string): Promise<{ eventos: EventoCuaderno[]; error: string | null }> {
  const { data, error } = await supabase.rpc("establishment_notebook", { p_establishment_id: campo, p_from: desde, p_to: hasta });
  return { eventos: (data ?? []) as EventoCuaderno[], error: error ? mensajeCuaderno(error.message) : null };
}

/** Carga el evento en los lotes. sinRed: no llegó a la base (se puede reintentar con el mismo client_id). */
export async function enviarEventoCuaderno(
  lotes: string[],
  e: EventoCuadernoParaBase,
): Promise<{ ok: true } | { ok: false; mensaje: string; sinRed: boolean }> {
  try {
    const { error } = await supabase.rpc("add_plot_event", { p_plot_ids: lotes, p_event: e });
    if (!error) return { ok: true };
    return { ok: false, mensaje: mensajeCuaderno(error.message), sinRed: sinRed(error.message) };
  } catch (x) {
    const t = x instanceof Error ? x.message : String(x);
    return { ok: false, mensaje: mensajeCuaderno(t), sinRed: true };
  }
}

/** Corrige fecha, hora, datos y nota de un evento (el tipo no cambia). */
export async function corregirEventoCuaderno(
  id: string,
  e: Pick<EventoCuadernoParaBase, "occurred_on" | "occurred_time" | "data" | "notes">,
): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  const { error } = await supabase.rpc("edit_plot_event", { p_id: id, p_event: e });
  return error ? { ok: false, mensaje: mensajeCuaderno(error.message) } : { ok: true };
}

export async function anularEventoCuaderno(id: string, motivo: string): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  if (!motivo.trim()) return { ok: false, mensaje: "Escribí el motivo." };
  const { error } = await supabase.rpc("void_plot_event", { p_id: id, p_reason: motivo.trim() });
  return error ? { ok: false, mensaje: mensajeCuaderno(error.message) } : { ok: true };
}

/** Lista de productos que mantienen admin y staff. */
export async function productos(): Promise<{ productos: Producto[]; error: string | null }> {
  const { data, error } = await supabase
    .from("farm_inputs")
    .select("id, kind, name, active_ingredient, default_unit")
    .eq("active", true)
    .order("name");
  return { productos: (data ?? []) as Producto[], error: error ? mensajeBase(error.message) : null };
}

// ---------------------------------------------------------------- planillas (web)

const celda = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "number") return String(v).replace(".", ",");
  const t = String(v);
  return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const planilla = (titulo: string, filas: unknown[][]) =>
  `﻿${titulo}\n${filas.map((f) => f.map(celda).join(";")).join("\n")}\n`;

/** Registro de aplicaciones (BPA 2.2.1, 2.2.2 y 2.7): una fila por aplicación y lote, sin lo anulado. */
export function csvAplicaciones(eventos: EventoCuaderno[], titulo: string): string {
  const d = (e: EventoCuaderno, k: string) => e.data[k];
  const unidad = (e: EventoCuaderno) => textoOpcion("aplicacion", "dose_unit", d(e, "dose_unit"));
  return planilla(titulo, [
    ["Fecha", "Hora", "Lote", "Cultivo", "Superficie (ha)", "Producto comercial", "Principio activo", "Registro SENASA",
      "Dosis", "Unidad", "Caldo (L/ha)", "Plaga u objetivo", "Carencia (días)", "Se puede cosechar desde", "Equipo",
      "Aplicó", "Recomendó", "Matrícula", "Notas"],
    ...eventos
      .filter((e) => e.kind === "aplicacion" && !e.voided_at)
      .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on) || (a.plot_name ?? "").localeCompare(b.plot_name ?? ""))
      .map((e) => [
        dmy(e.occurred_on), e.occurred_time?.slice(0, 5), e.plot_name, e.crop_name, e.area_ha, d(e, "product"),
        d(e, "active_ingredient"), d(e, "senasa_reg"), d(e, "dose"), unidad(e), d(e, "spray_volume_l_ha"), d(e, "target"),
        d(e, "withholding_days"), e.harvest_from ? dmy(e.harvest_from) : null,
        textoOpcion("aplicacion", "equipment", d(e, "equipment")), d(e, "applied_by"), d(e, "recommended_by"),
        d(e, "recommender_license"), e.notes,
      ]),
  ]);
}

/** Todo el cuaderno: una fila por evento y lote, con lo anulado marcado. */
export function csvCuaderno(eventos: EventoCuaderno[], titulo: string): string {
  return planilla(titulo, [
    ["Fecha", "Lote", "Tipo", "Detalle", "Cultivo", "Cosecha (kg)", "Rendimiento (kg/ha)", "Cargó", "Anulado", "Motivo"],
    ...[...eventos]
      .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on) || (a.plot_name ?? "").localeCompare(b.plot_name ?? ""))
      .map((e) => [
        dmy(e.occurred_on), e.plot_name, NOMBRE_TIPO_CUADERNO[e.kind], resumenEvento({ ...e, notes: e.notes }), e.crop_name,
        e.harvest_kg, e.kg_per_ha, e.created_by_name, e.voided_at ? "sí" : null, e.void_reason,
      ]),
  ]);
}

/** "inicio_floracion" → "Inicio floracion": el código guardado, legible, cuando no hay a mano la lista. */
export function textoEstadoFenologico(codigo: unknown): string | null {
  if (typeof codigo !== "string" || !codigo) return null;
  const t = codigo.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
