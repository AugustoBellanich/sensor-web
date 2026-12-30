// Pronóstico del campo (bloque 3, D-172): lo arma la base (establishment_forecast) con el consenso de los
// modelos, las frases y los avisos; acá solo se muestra. Los cortes de las frases están en forecast_rules,
// con versión (regla 9): la respuesta dice cuál usó.
import { supabase } from "./supabase";
import { mensajeBase } from "./errores";
import type { Nivel } from "./estadoCampo";
import { tono } from "@/tema/tono";

export type Rango = {
  med: number | null;
  min: number | null;
  max: number | null;
};
export type IconoDia = "sol" | "sol_nube" | "nube" | "lluvia";

export type DiaPronostico = {
  date: string;
  name: string;
  text: string;
  icon: IconoDia;
  tmax: Rango;
  tmin: Rango;
  rain_mm: number | null;
  rain_prob: number | null;
  gust_kmh: number | null;
  et0_mm: number | null;
  hours: number;
};

export type AvisoPronostico = {
  level: Nivel;
  text: string;
  detail?: string | null;
};
export type HoraPronostico = {
  t: string;
  loc: string;
  temp: number | null;
  temp_min: number | null;
  temp_max: number | null;
  rh: number | null;
  wind: number | null;
  precip: number | null;
  prob: number | null;
  delta_t: number | null;
};

/** Una hora ya pasada: la mediana y el rango de la última emisión anterior a esa hora. */
export type HoraPasada = Pick<
  HoraPronostico,
  "t" | "loc" | "temp" | "temp_min" | "temp_max"
> & { n: number; issued_at: string };

export type Pronostico =
  | {
      available: false;
      reason: string;
      rules_version: number;
      generated_at: string;
    }
  | {
      available: true;
      establishment_id: string;
      point: { lat: number; lng: number };
      scope: "zona";
      legend: string;
      issued_at: string;
      is_fallback: boolean;
      n_models: number;
      models: string[];
      sources:
        | {
            code: string;
            name: string;
            attribution: string;
            url: string | null;
            license: string | null;
          }[]
        | null;
      days: DiaPronostico[];
      alerts: {
        helada: AvisoPronostico;
        /** Riesgo de la época: helada, calor extremo o tranquilo (D-174; desde la migración del aviso de temperatura). */
        temperatura?: AvisoPronostico & {
          kind?: "helada" | "calor" | "normal";
        };
        aplicar: AvisoPronostico;
        lluvia: AvisoPronostico;
      };
      hours_72: HoraPronostico[];
      /** Lo que se había pronosticado para las últimas 24 h, con emisiones anteriores a cada hora (desde la migración del pronóstico pasado). */
      hours_past?: HoraPasada[];
      chart: { thresholds: number[]; show: boolean; reason: string | null };
      measured: Medido | null;
      /** Todos los C01 del campo (desde la migración de ajustes); el primero es `measured`. */
      measured_sites?: Medido[];
      rules_version: number;
      generated_at: string;
    };

/** La base todavía no tiene el pronóstico del campo (migración del bloque 3 sin aplicar): no se muestra nada. */
export function faltaEnLaBase(
  error: { code?: string; message?: string } | null,
): boolean {
  return (
    !!error &&
    (error.code === "PGRST202" ||
      /could not find the function/i.test(error.message ?? ""))
  );
}

export async function pronosticoCampo(id: string): Promise<{
  pronostico: Pronostico | null;
  error: string | null;
  ausente?: boolean;
}> {
  const { data, error } = await supabase.rpc("establishment_forecast", {
    p_establishment_id: id,
  });
  if (faltaEnLaBase(error))
    return { pronostico: null, error: null, ausente: true };
  return {
    pronostico: (data as Pronostico) ?? null,
    error: error ? mensajeBase(error.message) : null,
  };
}

/** Orden fijo de los avisos debajo de los días (sección 2.2). */
export type AvisoMostrado = {
  clave: string;
  texto: string;
  aviso: AvisoPronostico;
};

/**
 * El aviso para pulverizar, dicho completo (pedido de Augusto, 30/12/2026): la base manda "Sin ventanas buenas en 48 h"
 * y "Sobre todo por viento fuerte". Solo cambia las palabras; una frase que no conoce queda como vino.
 */
export function avisoPulverizar(a: AvisoPronostico): AvisoPronostico {
  return {
    ...a,
    text: a.text.replace(/^Sin ventanas buenas en (\d+) h$/, "Sin horas adecuadas en las próximas $1 h"),
    detail: a.detail?.replace(/^Sobre todo por /, "Motivo principal: "),
  };
}

const LLAMAN: readonly Nivel[] = ["grave", "aviso", "info"];

/**
 * Qué avisos van arriba y cuáles en la línea chica de abajo (D-174). Pulverización va siempre arriba: es una acción.
 * Temperatura y lluvia suben solo si tienen algo que decir (grave, aviso o info); si no, quedan abajo.
 * Con la base anterior (sin `temperatura`), el de helada hace de aviso de temperatura.
 */
export function repartirAvisos(p: Extract<Pronostico, { available: true }>): {
  arriba: AvisoMostrado[];
  abajo: AvisoMostrado[];
} {
  const t = p.alerts.temperatura;
  const temperatura: AvisoMostrado = {
    clave: "temperatura",
    texto:
      !t || t.kind === "helada"
        ? "Helada"
        : t.kind === "calor"
          ? "Calor extremo"
          : "Temperatura",
    aviso: t ?? p.alerts.helada,
  };
  const todos: AvisoMostrado[] = [
    temperatura,
    { clave: "aplicar", texto: "Pulverización", aviso: avisoPulverizar(p.alerts.aplicar) },
    { clave: "lluvia", texto: "Lluvia", aviso: p.alerts.lluvia },
  ];
  const arriba = todos.filter(
    (a) => a.clave === "aplicar" || LLAMAN.includes(a.aviso.level),
  );
  return { arriba, abajo: todos.filter((a) => !arriba.includes(a)) };
}

/** "13,5" con coma; sin decimales si no hacen falta. */
export function numero(v: number | null | undefined, decimales = 0): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return (Math.round(v * 10 ** decimales) / 10 ** decimales)
    .toFixed(decimales)
    .replace(".", ",");
}

/** Hora argentina de la emisión: "del 18/12 a las 7:00". */
export function horaEmision(iso: string): string {
  const d = new Date(iso);
  const f = new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const p = (t: string) => f.find((x) => x.type === t)?.value ?? "";
  return `del ${p("day")}/${p("month")} a las ${Number(p("hour"))}:${p("minute")}`;
}

/** Lluvia del día para la franja: null si no vale la pena decirla (menos de 0,5 mm). */
export function lluviaDia(d: DiaPronostico): string | null {
  if (d.rain_mm == null || d.rain_mm < 0.5) return null;
  return `${numero(d.rain_mm, d.rain_mm < 10 ? 1 : 0)} mm${d.rain_prob != null ? ` · ${numero(d.rain_prob)} %` : ""}`;
}

/**
 * Lo que la frase agrega además del cielo y la temperatura ("Ventoso", "Riesgo de helada"), para los días que van en
 * una sola línea: el resto de la frase ya lo dicen el ícono y los grados.
 */
export function extrasDia(d: Pick<DiaPronostico, "text">): string[] {
  return d.text
    .split(", ")
    .slice(1)
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1));
}

/** Nombre corto del día para que la fila entre en una línea: "Hoy", "Mañana", "Dom 20", "Mié 23". */
export function diaCorto(nombre: string): string {
  const [dia, ...resto] = nombre.split(" ");
  if (!resto.length) return nombre;
  return `${dia.slice(0, 3)} ${resto.join(" ")}`;
}

export type Medido = {
  site_id: string;
  site_name: string;
  plot_name?: string | null;
  hours: { t: string; temp: number | null; rh: number | null }[];
};

/** Los C01 con que se puede comparar el pronóstico: todos los del campo, o el único que daba la versión anterior. */
export function estaciones(
  p: Extract<Pronostico, { available: true }>,
): Medido[] {
  if (p.measured_sites?.length) return p.measured_sites;
  return p.measured ? [p.measured] : [];
}

/** "Clima Pecan (lote Pecan)", o solo el sitio si no está en un lote. */
export function nombreEstacion(m: Medido): string {
  return m.plot_name ? `${m.site_name} (lote ${m.plot_name})` : m.site_name;
}

/**
 * Serie del gráfico de 72 h: lo medido por el C01 (últimas 24 h) y lo pronosticado, en un mismo eje de horas.
 * La banda es el rango entre modelos; con un solo modelo no hay banda.
 * El pronóstico de las horas pasadas se conserva para compararlo con lo medido; sin C01 no hay con qué, y no va.
 */
export function serieGrafico(
  p: Extract<Pronostico, { available: true }>,
  medido: Medido | null = p.measured,
): {
  tiempos: number[];
  pronosticada: (number | null)[];
  medida: (number | null)[];
  min: (number | null)[];
  max: (number | null)[];
  conBanda: boolean;
} {
  const porHora = new Map<
    number,
    {
      p?: Pick<HoraPronostico, "temp" | "temp_min" | "temp_max">;
      m?: number | null;
    }
  >();
  for (const h of [...(medido ? (p.hours_past ?? []) : []), ...p.hours_72])
    porHora.set(Date.parse(h.t), {
      ...(porHora.get(Date.parse(h.t)) ?? {}),
      p: h,
    });
  for (const h of medido?.hours ?? [])
    porHora.set(Date.parse(h.t), {
      ...(porHora.get(Date.parse(h.t)) ?? {}),
      m: h.temp,
    });
  const tiempos = [...porHora.keys()].sort((a, b) => a - b);
  const fila = tiempos.map((t) => porHora.get(t)!);
  return {
    tiempos,
    pronosticada: fila.map((f) => f.p?.temp ?? null),
    medida: fila.map((f) => f.m ?? null),
    min: fila.map((f) => f.p?.temp_min ?? null),
    max: fila.map((f) => f.p?.temp_max ?? null),
    conBanda: p.n_models > 1,
  };
}

/**
 * Umbrales que vale la pena dibujar: los que quedan a menos de 4 °C de lo que muestra el gráfico (pronóstico,
 * franja y medido). Así en verano no aparecen las líneas de helada y la curva no queda aplastada. De dos umbrales a
 * menos de 3 °C entre sí (0 y 2 °C), queda el más extremo, para que los rótulos no se pisen.
 */
export function umbralesVisibles(
  umbrales: number[],
  valores: (number | null)[],
): number[] {
  const vs = valores.filter(
    (v): v is number => v != null && Number.isFinite(v),
  );
  if (!vs.length) return [];
  const min = Math.min(...vs);
  const max = Math.max(...vs);
  const cerca = [...new Set(umbrales)]
    .filter((u) => u >= min - 4 && u <= max + 4)
    .sort((a, b) => a - b);
  const medio = (min + max) / 2;
  return cerca.filter((u, i) => {
    const vecino = cerca.find((o, j) => j !== i && Math.abs(o - u) < 3);
    if (vecino == null) return true;
    // El más alejado del medio del gráfico es el más extremo.
    return Math.abs(u - medio) > Math.abs(vecino - medio);
  });
}

/** Color de cada umbral: celeste los de frío, violeta los de calor (el rojo es de la temperatura medida). */
export function colorUmbral(v: number): string {
  return v <= 2 ? tono("#0284c7") : tono("#7c3aed");
}

/** Etiqueta de cada línea de umbral del gráfico. */
export function etiquetaUmbral(v: number): string {
  return v <= 0 ? "Helada 0 °C" : `${numero(v)} °C`;
}

// ---------------------------------------------------------------------
// Días hasta el umbral (water.days_to_threshold de establishment_status)
// ---------------------------------------------------------------------

export type DiasUmbral = {
  state: "estimado" | "ya_bajo_umbral" | "sin_secado_limpio" | "sin_dato";
  days?: number | null;
  more_than?: number | null;
  slope_pct_day?: number | null;
  since?: string | null;
  et0_scaled?: boolean;
  rain_before?: { date: string; mm: number; prob: number; name: string } | null;
  text: string | null;
  rules_version: number;
};

/** Nivel de color del aviso "Agua del lote": aviso hasta 3 días, info hasta 7, bien más allá. */
export function nivelDiasUmbral(d: DiasUmbral | null | undefined): Nivel {
  if (!d || d.state === "sin_dato" || d.state === "sin_secado_limpio")
    return "sin_dato";
  if (d.state === "ya_bajo_umbral") return "grave";
  if (d.days == null) return "bien";
  return d.days <= 3 ? "aviso" : d.days <= 7 ? "info" : "bien";
}

/** Número para ordenar y exportar: los días, 0 si ya está bajo, el máximo + 1 si es "más de"; null si no se estima. */
export function valorDiasUmbral(
  d: DiasUmbral | null | undefined,
): number | null {
  if (!d) return null;
  if (d.state === "ya_bajo_umbral") return 0;
  if (d.state !== "estimado") return null;
  return d.days ?? (d.more_than != null ? d.more_than + 1 : null);
}
