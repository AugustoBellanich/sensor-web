// Unidades de riego (etapa 3 de lotes del campo; D-144, D-147). Mismo archivo en la app y en la web
// (cambiar en los dos; la app suma al final la cola sin señal). Una unidad (turno, válvula, sector, bomba) agrupa lotes, enteros o en parte; el
// caudalímetro va aparte (de una unidad, compartido o de toda la finca). La base reparte cada carga
// (_repartir_riego): acá se arma la carga, se pide la vista previa y se muestra cómo quedó.
import { mensajeBase } from "./errores";
import { nuevoId } from "./ids";
import { armarEvento, leerDuracion, type FormaCantidad, type FormularioEvento } from "./riego";
import { supabase } from "./supabase";

export type TipoUnidad = "turno" | "valvula" | "sector" | "bomba" | "otro";
export const TIPOS_UNIDAD: readonly TipoUnidad[] = ["sector", "turno", "valvula", "bomba", "otro"];
export const NOMBRE_TIPO_UNIDAD: Record<TipoUnidad, string> = {
  turno: "Turno",
  valvula: "Válvula",
  sector: "Sector",
  bomba: "Bomba",
  otro: "Otro",
};

export type LoteDeUnidad = {
  plot_id: string;
  plot_name: string;
  /** Parte del lote en la unidad; null = todo el lote. */
  irrigated_area_ha: number | null;
  /** Superficie con la que reparte la unidad (la parte, o la regada del lote). */
  area_ha: number | null;
  valid_from: string;
  valid_to: string | null;
};

export type Unidad = {
  id: string;
  name: string;
  kind: TipoUnidad;
  meter_id: string | null;
  meter_name: string | null;
  nominal_flow_lps: number | null;
  notes: string | null;
  archived_at: string | null;
  plots: LoteDeUnidad[];
  area_ha: number;
};

export type Lectura = { meter_end_m3: number; started_at: string; group_id: string } | null;

export type Medidor = {
  id: string;
  name: string;
  notes: string | null;
  device_id: string | null;
  archived_at: string | null;
  units: number;
  last_reading: Lectura;
};

export type RiegoDelCampo = {
  on: string;
  can_edit: boolean;
  units: Unidad[];
  meters: Medidor[];
  warnings: { code: "plot_in_two_units"; plot_id: string; plot_name: string; units: string[] }[];
};

export const unidadesActivas = (r: RiegoDelCampo | null | undefined): Unidad[] =>
  r?.units.filter((u) => !u.archived_at) ?? [];
export const medidoresActivos = (r: RiegoDelCampo | null | undefined): Medidor[] =>
  r?.meters.filter((m) => !m.archived_at) ?? [];

/** Unidades (activas) en las que está un lote hoy, con su parte. */
export function unidadesDelLote(r: RiegoDelCampo | null | undefined, lote: string): { unidad: Unidad; parte: number | null }[] {
  return unidadesActivas(r).flatMap((u) => {
    const l = u.plots.find((p) => p.plot_id === lote);
    return l ? [{ unidad: u, parte: l.irrigated_area_ha }] : [];
  });
}

const ha = (v: number) => `${v.toFixed(v < 10 ? 2 : 1).replace(".", ",")} ha`;

/** "entero" o "1,50 ha". */
export const textoParte = (parte: number | null): string => (parte == null ? "entero" : ha(parte));

/** "L1 y L2 · 5,00 ha". */
export function textoLotesUnidad(u: Unidad): string {
  if (!u.plots.length) return "Sin lotes";
  const nombres = u.plots.map((p) => (p.irrigated_area_ha == null ? p.plot_name : `${p.plot_name} (${ha(p.irrigated_area_ha)})`));
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : nombres[0];
  return `${lista} · ${ha(u.area_ha)}`;
}

// ---------------------------------------------------------------- cargas

export type Reparto = "igual" | "sistema" | "superficie" | "superficie_por_horas" | "caudal_por_horas";

export const TEXTO_REPARTO: Record<Reparto, string> = {
  igual: "Los mismos milímetros en todos los lotes.",
  sistema: "Cada lote calcula sus milímetros con su sistema de riego y sus horas.",
  superficie: "El volumen se reparte por superficie: la misma lámina en toda la superficie regada.",
  superficie_por_horas: "Entre las unidades, por superficie × horas; dentro de cada una, por superficie.",
  caudal_por_horas: "Entre las unidades, por caudal × horas; dentro de cada una, por superficie.",
};

/** Lo que se manda a add_irrigation (y sin client_id, a la vista previa). */
export type CargaRiego = {
  client_id: string;
  units?: { unit_id: string; duration_min: number | null }[];
  plot_ids?: string[];
  started_at: string;
  input_method: FormaCantidad;
  duration_min: number | null;
  meter_id: string | null;
  meter_start_m3: number | null;
  meter_end_m3: number | null;
  volume_m3: number | null;
  depth_mm: number | null;
  flow_lps: number | null;
  notes: string | null;
};

export type FilaReparto = {
  plot_id: string;
  plot_name: string;
  unit_id: string | null;
  unit_name: string | null;
  partial_area_ha: number | null;
  area_ha: number | null;
  plot_area_ha: number | null;
  input_method: string;
  duration_min: number | null;
  volume_m3: number | null;
  depth_mm: number | null;
  gross_mm: number | null;
};

export type Reparticion = {
  establishment_id: string;
  day: string;
  input_method: FormaCantidad;
  split: Reparto;
  total_m3: number | null;
  rows: FilaReparto[];
  warnings: { code: "plot_in_two_units" | "no_rate"; plot_id: string; plot_name: string }[];
};

export type Destino = { unidades: { id: string; duracion: string }[] } | { lotes: string[] };

/** Valida el formulario y arma la carga (por unidades o por lotes). */
export function armarCarga(
  f: Omit<FormularioEvento, "tipo">,
  destino: Destino,
  medidor: string | null,
  ahora: Date = new Date(),
  id: string = nuevoId(),
): { ok: true; carga: CargaRiego } | { ok: false; mensaje: string } {
  let unidades: { unit_id: string; duration_min: number | null }[] | null = null;
  if ("unidades" in destino) {
    if (!destino.unidades.length) return { ok: false, mensaje: "Elegí al menos una unidad." };
    unidades = [];
    for (const u of destino.unidades) {
      const d = u.duracion.trim() ? leerDuracion(u.duracion) : null;
      if (u.duracion.trim() && d == null) return { ok: false, mensaje: "Las horas de cada unidad se escriben como 2,5 o 2:30." };
      unidades.push({ unit_id: u.id, duration_min: d });
    }
  } else if (!destino.lotes.length) {
    return { ok: false, mensaje: "Elegí al menos un lote." };
  }
  const todasConHoras = !!unidades?.length && unidades.every((u) => u.duration_min != null);
  const sinHoras = !f.duracion.trim();
  const r = armarEvento(
    { ...f, tipo: "riego", duracion: sinHoras && f.forma === "horas" && todasConHoras ? "1" : f.duracion },
    ahora,
    id,
  );
  if (!r.ok) {
    return f.forma === "horas" && unidades && r.mensaje.startsWith("Poné cuánto duró")
      ? { ok: false, mensaje: "Poné las horas del riego, o las de cada unidad." }
      : r;
  }
  const e = r.evento;
  if (sinHoras) e.duration_min = null;
  if (e.input_method === "caudalimetro" && (e.meter_end_m3 ?? 0) <= (e.meter_start_m3 ?? 0)) {
    return { ok: false, mensaje: "La lectura final tiene que ser mayor que la inicial." };
  }
  return {
    ok: true,
    carga: {
      client_id: e.client_id,
      ...(unidades ? { units: unidades } : { plot_ids: (destino as { lotes: string[] }).lotes }),
      started_at: e.started_at,
      input_method: e.input_method,
      duration_min: e.duration_min,
      meter_id: e.input_method === "caudalimetro" ? medidor : null,
      meter_start_m3: e.meter_start_m3,
      meter_end_m3: e.meter_end_m3,
      volume_m3: e.volume_m3,
      depth_mm: e.depth_mm,
      flow_lps: e.flow_lps,
      notes: e.notes,
    },
  };
}

/** Aviso si la lectura inicial es menor que la última cargada de ese medidor. */
export function avisoLectura(desde: number | null, ultima: Lectura): string | null {
  if (desde == null || !ultima || desde >= ultima.meter_end_m3) return null;
  const dia = new Date(ultima.started_at).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });
  return `La lectura al empezar es menor que la última cargada de este medidor (${String(ultima.meter_end_m3).replace(".", ",")} m³ el ${dia}). Revisá si el medidor se reinició o si falta un riego.`;
}

/** ¿Hace falta la vista previa de la base? Por unidades siempre; por lotes, con volumen en varios. */
export function conReparto(destino: Destino, forma: FormaCantidad): boolean {
  if ("unidades" in destino) return destino.unidades.length > 0;
  return destino.lotes.length > 1 && (forma === "caudalimetro" || forma === "volumen" || forma === "caudal_y_horas");
}

// ---------------------------------------------------------------- base

const CAMPOS: Record<string, string> = {
  duration_min: "las horas",
  meter_end_m3: "la lectura del medidor",
  volume_m3: "el volumen",
  flow_lps: "el caudal",
  depth_mm: "los milímetros",
  name: "el nombre",
  kind: "el tipo",
  nominal_flow_lps: "el caudal nominal",
  irrigated_area_ha: "la superficie",
  valid_from: "la fecha",
  input_method: "la forma de cargar",
};

export function mensajeUnidades(texto: string | null | undefined): string {
  const m = texto?.match(/(field_required|invalid_field): (\w+)/);
  if (m) return m[1] === "field_required" ? `Falta ${CAMPOS[m[2]] ?? m[2]}.` : `Revisá ${CAMPOS[m[2]] ?? m[2]}.`;
  return mensajeBase(texto);
}

const sinRed = (texto: string) => /network|fetch|timeout|abort/i.test(texto);

type Res = { ok: true } | { ok: false; mensaje: string };
const res = (error: { message: string } | null): Res => (error ? { ok: false, mensaje: mensajeUnidades(error.message) } : { ok: true });

export async function riegoDelCampo(campo: string, dia?: string): Promise<{ datos: RiegoDelCampo | null; error: string | null }> {
  const { data, error } = await supabase.rpc("establishment_irrigation", { p_establishment_id: campo, p_on: dia ?? null });
  return { datos: (data as RiegoDelCampo) ?? null, error: error ? mensajeUnidades(error.message) : null };
}

export type DatosUnidad = { id?: string; name: string; kind: TipoUnidad; meter_id: string | null; nominal_flow_lps: number | null; notes: string | null };

export async function guardarUnidad(campo: string, u: DatosUnidad): Promise<{ ok: true; id: string } | { ok: false; mensaje: string }> {
  const { data, error } = await supabase.rpc("save_irrigation_unit", { p_establishment_id: campo, p_unit: u });
  return error ? { ok: false, mensaje: mensajeUnidades(error.message) } : { ok: true, id: data as string };
}

export async function archivarUnidad(id: string, archivar: boolean): Promise<Res> {
  const { error } = await supabase.rpc("set_irrigation_unit_archived", { p_id: id, p_archived: archivar });
  return res(error);
}

export async function guardarMedidor(campo: string, m: { id?: string; name: string; notes: string | null }): Promise<{ ok: true; id: string } | { ok: false; mensaje: string }> {
  const { data, error } = await supabase.rpc("save_water_meter", { p_establishment_id: campo, p_meter: m });
  return error ? { ok: false, mensaje: mensajeUnidades(error.message) } : { ok: true, id: data as string };
}

export async function archivarMedidor(id: string, archivar: boolean): Promise<Res> {
  const { error } = await supabase.rpc("set_water_meter_archived", { p_id: id, p_archived: archivar });
  return res(error);
}

/** Sumar un lote a la unidad (o cambiar su parte) desde una fecha; parte null = todo el lote. */
export async function sumarLote(unidad: string, lote: string, parte: number | null, desde: string): Promise<Res> {
  const { error } = await supabase.rpc("set_unit_plot", {
    p_unit_id: unidad,
    p_plot_id: lote,
    p_irrigated_area_ha: parte,
    p_valid_from: desde,
  });
  return res(error);
}

export async function sacarLote(unidad: string, lote: string, desde: string): Promise<Res> {
  const { error } = await supabase.rpc("remove_unit_plot", { p_unit_id: unidad, p_plot_id: lote, p_on: desde });
  return res(error);
}

export async function vistaPrevia(carga: Omit<CargaRiego, "client_id">): Promise<{ datos: Reparticion | null; error: string | null }> {
  try {
    const { data, error } = await supabase.rpc("preview_irrigation", { p_load: carga });
    return { datos: (data as Reparticion) ?? null, error: error ? mensajeUnidades(error.message) : null };
  } catch (x) {
    return { datos: null, error: mensajeBase(x instanceof Error ? x.message : String(x)) };
  }
}

export async function cargarRiego(carga: CargaRiego): Promise<{ ok: true; grupo: string } | { ok: false; mensaje: string; sinRed: boolean }> {
  try {
    const { data, error } = await supabase.rpc("add_irrigation", { p_load: carga });
    if (!error) return { ok: true, grupo: (data as { group_id: string }).group_id };
    return { ok: false, mensaje: mensajeUnidades(error.message), sinRed: sinRed(error.message) };
  } catch (x) {
    const t = x instanceof Error ? x.message : String(x);
    return { ok: false, mensaje: mensajeBase(t), sinRed: true };
  }
}

export async function corregirCarga(grupo: string, carga: Omit<CargaRiego, "client_id">): Promise<Res> {
  const { error } = await supabase.rpc("edit_irrigation", { p_group_id: grupo, p_load: carga });
  return res(error);
}

export async function anularCarga(grupo: string, motivo: string): Promise<Res> {
  if (!motivo.trim()) return { ok: false, mensaje: "Escribí el motivo." };
  const { error } = await supabase.rpc("void_irrigation", { p_group_id: grupo, p_reason: motivo });
  return res(error);
}

/** Una carga guardada, con sus filas. */
export type CargaGuardada = {
  id: string;
  client_id: string;
  establishment_id: string;
  started_at: string;
  input_method: FormaCantidad;
  duration_min: number | null;
  meter_id: string | null;
  meter_name: string | null;
  meter_start_m3: number | null;
  meter_end_m3: number | null;
  volume_m3: number | null;
  depth_mm: number | null;
  flow_lps: number | null;
  units: { unit_id: string; duration_min: number | null }[] | null;
  unit_names: Record<string, string>;
  plot_ids: string[] | null;
  split: Reparto;
  total_m3: number | null;
  notes: string | null;
  voided_at: string | null;
  void_reason: string | null;
  rows: {
    id: string;
    plot_id: string;
    plot_name: string;
    unit_id: string | null;
    unit_name: string | null;
    volume_m3: number | null;
    duration_min: number | null;
    voided_at: string | null;
    void_reason: string | null;
  }[];
};

export async function cargaDeRiego(grupo: string): Promise<{ datos: CargaGuardada | null; error: string | null }> {
  const { data, error } = await supabase.rpc("irrigation_group", { p_group_id: grupo });
  return { datos: (data as CargaGuardada) ?? null, error: error ? mensajeUnidades(error.message) : null };
}

export type AguaUnidad = {
  id: string;
  name: string;
  kind: TipoUnidad;
  archived: boolean;
  area_ha: number | null;
  irrigations: number;
  volume_m3: number | null;
  mm: number | null;
};

/** Riegos, m³ y mm de cada unidad en una campaña (start = inicio de la campaña). */
export async function aguaPorUnidad(campo: string, inicio?: string): Promise<{ datos: AguaUnidad[]; error: string | null }> {
  const { data, error } = await supabase.rpc("irrigation_units_season", {
    p_establishment_id: campo,
    p_season_start: inicio ?? null,
  });
  return { datos: (data as AguaUnidad[]) ?? [], error: error ? mensajeUnidades(error.message) : null };
}
