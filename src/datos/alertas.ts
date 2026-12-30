// Alertas, etapa 1 (bloque 4, D-167 y D-173): reglas personales, registro y prueba hacia atrás. La base evalúa
// (alertas_turno, cada 5 minutos) y la app manda las notificaciones; la web arma, pausa y borra reglas, muestra el
// registro y lo baja en CSV. Misma lógica que sensor-app/src/datos/alertas.ts (D-83): cambiar en los dos.
import type { Resultado } from "./cuenta";
import { mensajeBase } from "./errores";
import { fechaHoraArg } from "./grafico";
import { supabase } from "./supabase";

export type Alcance = "sitio" | "lote" | "campo";
export type Gravedad = "info" | "aviso" | "grave";

export type Condicion = {
  op?: "<" | "<=" | ">" | ">=";
  /** null en agua útil: el umbral del lote. */
  value?: number | null;
  duration_min?: number;
  hysteresis?: number;
  /** Sin datos: horas sin lecturas. */
  hours?: number;
};

export type Plantilla = {
  code: string;
  name: string;
  variable: string;
  severity: Gravedad;
  condition: Condicion;
  help: string;
};

export type Regla = {
  id: string;
  template: string | null;
  name: string;
  scope: Alcance;
  site_id: string | null;
  plot_id: string | null;
  establishment_id: string | null;
  variable: string;
  condition: Condicion;
  severity: Gravedad;
  min_gap_min: number;
  active: boolean;
  paused_reason: string | null;
  created_at: string;
};

export type TipoEvento = "disparo" | "dudosa" | "atrasado" | "sin_permiso";

export type Evento = {
  id: string;
  rule_id: string | null;
  site_id: string | null;
  establishment_id: string | null;
  kind: TipoEvento;
  severity: Gravedad;
  variable: string;
  started_at: string;
  until_at: string | null;
  value: number | null;
  extreme: number | null;
  title: string;
  body: string;
  notified_at: string | null;
  push_status: string | null;
  seen_at: string | null;
  created_at: string;
};

export type NuevaRegla = {
  template: string | null;
  name: string;
  scope: Alcance;
  site_id: string | null;
  plot_id: string | null;
  establishment_id: string | null;
  variable: string;
  condition: Condicion;
  severity: Gravedad;
};

export type Prueba =
  | { disponible: false; motivo: string }
  | {
      disponible: true;
      dias: number;
      cantidad: number;
      disparos: { site_name: string | null; t: string; value: number | null }[];
    };

/** Las mismas variables que _alerta_variables() en la base. */
export const VARIABLES: Record<
  string,
  {
    nombre: string;
    unidad: string;
    equipo: "B01" | "C01" | null;
    decimales: number;
  }
> = {
  air_temp: {
    nombre: "Temperatura del aire",
    unidad: "°C",
    equipo: "C01",
    decimales: 1,
  },
  humidity: {
    nombre: "Humedad del aire",
    unidad: "%",
    equipo: "C01",
    decimales: 0,
  },
  dpv: { nombre: "DPV", unidad: "kPa", equipo: "C01", decimales: 2 },
  soil_e1: {
    nombre: "Humedad del suelo, capa 1",
    unidad: "%",
    equipo: "B01",
    decimales: 1,
  },
  soil_e2: {
    nombre: "Humedad del suelo, capa 2",
    unidad: "%",
    equipo: "B01",
    decimales: 1,
  },
  soil_e3: {
    nombre: "Humedad del suelo, capa 3",
    unidad: "%",
    equipo: "B01",
    decimales: 1,
  },
  soil_temp: {
    nombre: "Temperatura del suelo",
    unidad: "°C",
    equipo: "B01",
    decimales: 1,
  },
  agua_util: { nombre: "Agua útil", unidad: "%", equipo: "B01", decimales: 0 },
  battery: { nombre: "Batería", unidad: "%", equipo: null, decimales: 0 },
  sin_datos: { nombre: "Sin datos", unidad: "h", equipo: null, decimales: 0 },
  forecast_min: {
    nombre: "Mínima pronosticada",
    unidad: "°C",
    equipo: null,
    decimales: 1,
  },
};

const OP: Record<string, string> = { "<": "<", "<=": "≤", ">": ">", ">=": "≥" };

export function numero(v: number, decimales = 1): string {
  return v.toLocaleString("es-AR", {
    maximumFractionDigits: decimales,
    minimumFractionDigits: 0,
  });
}

function valorCon(variable: string, v: number): string {
  const x = VARIABLES[variable];
  const u = x?.unidad ?? "";
  return `${numero(v, x?.decimales ?? 1)} ${u}`.trim();
}

function horas(min: number): string {
  if (min % 60 === 0) return `${min / 60} h`;
  return `${min} min`;
}

/** "≤ 0 °C", "≥ 35 °C durante 2 h", "6 h sin datos", "bajo el umbral del lote". */
export function textoCondicion(variable: string, c: Condicion): string {
  if (variable === "sin_datos") return `${c.hours ?? 6} h sin datos`;
  if (variable === "agua_util" && c.value == null)
    return "bajo el umbral del lote";
  if (c.op == null || c.value == null) return "—";
  const base = `${OP[c.op] ?? c.op} ${valorCon(variable, c.value)}`;
  return c.duration_min ? `${base} durante ${horas(c.duration_min)}` : base;
}

/** Lo que dice el registro en la columna "Qué pasó". */
export const QUE_PASO: Record<TipoEvento, string> = {
  disparo: "Avisó",
  dudosa: "No avisó: lectura dudosa",
  atrasado: "No avisó: dato atrasado",
  sin_permiso: "En pausa: sin permiso",
};

/** "2/12 3:40", hora de Argentina. */
export function fechaCorta(t: string): string {
  const f = fechaHoraArg(t); // "2026-12-02 03:40:00"
  return `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))} ${f.slice(11, 16)}`;
}

/**
 * El texto del evento para leerlo cualquier día: la base escribe "hoy" y "mañana" al disparar. Si no es de hoy, van
 * con la fecha ("el 29/12 a las 12:47").
 */
export function textoEvento(
  e: Pick<Evento, "body" | "created_at">,
  ahora = Date.now(),
): string {
  const dia = (ms: number) => fechaHoraArg(new Date(ms).toISOString());
  const creado = Date.parse(e.created_at);
  if (dia(creado).slice(0, 10) === dia(ahora).slice(0, 10)) return e.body;
  return e.body.replace(/(hoy|mañana) a las (?=\d)/g, (_, cual: string) => {
    const f = dia(creado + (cual === "hoy" ? 0 : 86400e3));
    return `el ${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))} a las `;
  });
}

/** "En los últimos 30 días habría avisado 4 veces: 2/12, 5/12…". */
export function textoPrueba(p: Prueba, maximo = 6): string {
  if (!p.disponible) return p.motivo;
  if (p.cantidad === 0)
    return `En los últimos ${p.dias} días no habría avisado.`;
  const fechas = p.disparos.slice(0, maximo).map((d) => {
    const f = fechaHoraArg(d.t); // "2026-12-02 03:40:00"
    return `${Number(f.slice(8, 10))}/${Number(f.slice(5, 7))}`;
  });
  const resto = p.cantidad > maximo ? "…" : "";
  return `En los últimos ${p.dias} días habría avisado ${p.cantidad === 1 ? "1 vez" : `${p.cantidad} veces`}: ${fechas.join(", ")}${resto}.`;
}

/** Una alerta nueva a partir de la plantilla: nombre, variable, gravedad y condición con el número elegido. */
export function reglaDesdePlantilla(
  p: Plantilla,
  alcance: { scope: Alcance; id: string; nombre: string },
  valor: number | null,
  duracionMin?: number,
): NuevaRegla {
  const condition: Condicion =
    p.variable === "sin_datos"
      ? { hours: valor ?? p.condition.hours ?? 6 }
      : {
          ...p.condition,
          value:
            p.variable === "agua_util"
              ? valor
              : (valor ?? p.condition.value ?? null),
          ...(duracionMin != null ? { duration_min: duracionMin } : {}),
        };
  return {
    template: p.code,
    name: `${p.name} · ${alcance.nombre}`,
    scope: alcance.scope,
    site_id: alcance.scope === "sitio" ? alcance.id : null,
    plot_id: alcance.scope === "lote" ? alcance.id : null,
    establishment_id: alcance.scope === "campo" ? alcance.id : null,
    variable: p.variable,
    condition,
    severity: p.severity,
  };
}

/** Las reglas que tocan un campo: las del campo, las de sus lotes y las de sus sitios. */
export function reglasDelCampo(
  reglas: Regla[],
  campo: { id: string; plots: { id: string }[]; sites: { id: string }[] },
): Regla[] {
  const lotes = new Set(campo.plots.map((x) => x.id));
  const sitios = new Set(campo.sites.map((x) => x.id));
  return reglas.filter(
    (r) =>
      r.establishment_id === campo.id ||
      (r.plot_id != null && lotes.has(r.plot_id)) ||
      (r.site_id != null && sitios.has(r.site_id)),
  );
}

const BOM = "﻿";
function celda(v: string | number | null | undefined): string {
  if (v == null) return "";
  const s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : v;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Registro en CSV (coma, punto decimal, hora de Argentina y UTC), como las lecturas (csv.ts). */
export function csvRegistro(
  eventos: Evento[],
  sitios: Record<string, string> = {},
): string {
  const cab = [
    "fecha_arg",
    "fecha_utc",
    "alerta",
    "que_paso",
    "variable",
    "valor",
    "extremo",
    "sitio",
    "gravedad",
    "texto",
    "notificacion",
  ];
  const filas = eventos.map((e) =>
    [
      fechaHoraArg(e.started_at),
      e.started_at,
      e.title,
      QUE_PASO[e.kind] ?? e.kind,
      VARIABLES[e.variable]?.nombre ?? e.variable,
      e.value,
      e.extreme,
      e.site_id ? (sitios[e.site_id] ?? "") : "",
      e.severity,
      e.body,
      e.push_status ?? "",
    ]
      .map(celda)
      .join(","),
  );
  return BOM + [cab.join(","), ...filas].join("\r\n") + "\r\n";
}

type ConError<T> = T & { error: string | null };
const hecho = (e: { message: string } | null): Resultado =>
  e ? { ok: false, mensaje: mensajeBase(e.message) } : { ok: true };
const fallo = (e: { message: string } | null) =>
  e ? mensajeBase(e.message) : null;

/** Plantillas, reglas propias y el registro de los últimos 90 días (hasta 500). */
export async function cargarAlertas(): Promise<
  ConError<{
    plantillas: Plantilla[];
    reglas: Regla[];
    eventos: Evento[];
    sitios: Record<string, string>;
    /** Teléfonos propios que reciben los avisos; null si no se pudo saber. */
    telefonos: number | null;
  }>
> {
  const desde = new Date(Date.now() - 90 * 86400e3).toISOString();
  const [p, r, e, t] = await Promise.all([
    supabase.rpc("alert_templates"),
    supabase
      .from("alert_rules")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("alert_events")
      .select(
        "id, rule_id, site_id, establishment_id, kind, severity, variable, started_at, until_at, value, extreme, title, body, notified_at, push_status, seen_at, created_at",
      )
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("push_tokens")
      .select("platform", { count: "exact" })
      .limit(1),
  ]);
  const reglas = (r.data ?? []) as Regla[];
  const eventos = (e.data ?? []) as Evento[];
  const ids = [
    ...new Set(
      [
        ...reglas.map((x) => x.site_id),
        ...eventos.map((x) => x.site_id),
      ].filter((x): x is string => !!x),
    ),
  ];
  const n = ids.length
    ? await supabase.from("sites").select("id, name").in("id", ids)
    : { data: [], error: null };
  const sitios = Object.fromEntries(
    ((n.data ?? []) as { id: string; name: string }[]).map((x) => [
      x.id,
      x.name,
    ]),
  );
  return {
    plantillas: (p.data ?? []) as Plantilla[],
    reglas,
    eventos,
    sitios,
    telefonos: t.error ? null : (t.count ?? null),
    error: fallo(p.error ?? r.error ?? e.error),
  };
}

/** Lo que el dueño de la regla tiene que ver: lo que avisó y la regla que quedó en pausa por falta de permiso. */
export const TIPOS_A_VER: TipoEvento[] = ["disparo", "sin_permiso"];

export type SinVer = {
  cantidad: number;
  ultima: Pick<
    Evento,
    "id" | "severity" | "title" | "body" | "started_at" | "created_at"
  > | null;
};

/** Cuántas alertas quedaron sin ver y la última, en los mismos 90 días que muestra el registro. */
export async function alertasSinVer(): Promise<ConError<SinVer>> {
  const desde = new Date(Date.now() - 90 * 86400e3).toISOString();
  const { data, count, error } = await supabase
    .from("alert_events")
    .select("id, severity, title, body, started_at, created_at", {
      count: "exact",
    })
    .is("seen_at", null)
    .in("kind", TIPOS_A_VER)
    .gte("created_at", desde)
    .order("created_at", { ascending: false })
    .limit(1);
  return {
    cantidad: count ?? 0,
    ultima: ((data ?? []) as NonNullable<SinVer["ultima"]>[])[0] ?? null,
    error: fallo(error),
  };
}

/** Solo las reglas propias (para la ficha del campo). */
export async function misReglas(): Promise<ConError<{ reglas: Regla[] }>> {
  const { data, error } = await supabase
    .from("alert_rules")
    .select("*")
    .order("created_at", { ascending: false });
  return { reglas: (data ?? []) as Regla[], error: fallo(error) };
}

export async function crearRegla(n: NuevaRegla): Promise<Resultado> {
  const { error } = await supabase.from("alert_rules").insert(n);
  return hecho(error);
}

export async function activarRegla(
  id: string,
  activa: boolean,
): Promise<Resultado> {
  const { error } = await supabase
    .from("alert_rules")
    .update({ active: activa, paused_reason: null })
    .eq("id", id);
  return hecho(error);
}

export async function borrarRegla(id: string): Promise<Resultado> {
  const { error } = await supabase.from("alert_rules").delete().eq("id", id);
  return hecho(error);
}

export async function probarRegla(
  n: NuevaRegla,
  dias = 30,
): Promise<ConError<{ prueba: Prueba | null }>> {
  const { data, error } = await supabase.rpc("alert_backtest", {
    p_rule: n,
    p_dias: dias,
  });
  if (error || !data)
    return {
      prueba: null,
      error: fallo(error) ?? "No se pudo probar la alerta.",
    };
  const d = data as {
    available: boolean;
    reason?: string;
    days?: number;
    count?: number;
    fires?: { site_name: string | null; t: string; value: number | null }[];
  };
  return {
    prueba: d.available
      ? {
          disponible: true,
          dias: d.days ?? dias,
          cantidad: d.count ?? 0,
          disparos: d.fires ?? [],
        }
      : { disponible: false, motivo: d.reason ?? "No se puede probar." },
    error: null,
  };
}

/** Marca como vistos los eventos hasta `hasta` (created_at), también los que no entraron en las 500 filas del registro. */
export async function marcarVistosHasta(hasta: string): Promise<void> {
  const { data } = await supabase
    .from("alert_events")
    .select("id")
    .is("seen_at", null)
    .lte("created_at", hasta);
  const ids = ((data ?? []) as { id: string }[]).map((x) => x.id);
  if (ids.length) await supabase.rpc("mark_alert_events_seen", { p_ids: ids });
}
