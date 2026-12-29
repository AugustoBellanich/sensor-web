// Caché de lecturas en el navegador: al volver a una pantalla se ve lo último que se leyó y, si ya
// venció, se vuelve a pedir por detrás (useConsulta). Es una copia para mostrar rápido: la base manda.
// - Separada por usuario y por versión publicada de la web (una versión nueva empieza vacía).
// - Se borra al cerrar sesión o cambiar de usuario.
// - Se vacía con cualquier escritura hecha desde este navegador (esEscritura, en supabase.ts).
// - Lo que cambia por afuera (una SD bajada con la app, otro usuario) se ve al vencer o con Actualizar.
const PREFIJO = "cache:";
const GENERACION = "cache-generacion";
const MAX_ENTRADAS = 60;

const MIN = 60_000;
/** Cuánto vale cada dato antes de volver a pedirlo. */
export const VIGENCIA = {
  ahora: 1 * MIN, // última lectura de un sitio
  listas: 2 * MIN, // equipos, mapa, campos, lote
  cubiertas: 10 * MIN, // qué sitios están bajo cubierta
} as const;

/** Más viejo que esto no se muestra ni mientras se actualiza. */
export const MAX_EDAD = 24 * 60 * MIN;

const VIGENCIA_PERIODO: Record<string, number> = {
  "24h": 5 * MIN,
  "7d": 5 * MIN,
  "30d": 15 * MIN,
  "90d": 30 * MIN,
  todo: 30 * MIN,
};

/**
 * Vigencia de los gráficos de un período. Los que llegan hasta hoy cambian con cada lectura; un rango de
 * días ya terminado solo cambia si se baja una SD o se recalibra, y vale más.
 */
export function vigenciaPeriodo(periodo: string, ultimoDia: string | null, hoy: string): number {
  if (periodo !== "fechas") return VIGENCIA_PERIODO[periodo] ?? 5 * MIN;
  return ultimoDia && ultimoDia < hoy ? 6 * 60 * MIN : 15 * MIN;
}

type Guardado<T> = { datos: T; cuando: number };

let usuario: string | null = null;

function almacen(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // navegador sin almacenamiento: la web anda igual, sin caché
  }
}

const prefijoPropio = () => `${PREFIJO}${__COMPILACION__}:${usuario}:`;

function claves(a: Storage): string[] {
  const r: string[] = [];
  for (let i = 0; i < a.length; i++) {
    const k = a.key(i);
    if (k?.startsWith(PREFIJO)) r.push(k);
  }
  return r;
}

// Las pantallas guardan algunos datos en Map, que JSON no conserva.
const aTexto = (_: string, v: unknown) => (v instanceof Map ? { $map: [...v] } : v);
const deTexto = (_: string, v: unknown) =>
  v && typeof v === "object" && "$map" in v ? new Map((v as { $map: [unknown, unknown][] }).$map) : v;

/** Quién tiene la sesión. Al cambiar (o cerrar sesión: null) se borra lo de cualquier otro. */
export function usarCacheDe(nuevo: string | null) {
  usuario = nuevo;
  const a = almacen();
  if (!a) return;
  const propio = nuevo ? prefijoPropio() : null;
  for (const k of claves(a)) if (!propio || !k.startsWith(propio)) a.removeItem(k);
}

export function leerCache<T>(clave: string, ahora = Date.now()): Guardado<T> | null {
  if (!usuario) return null;
  try {
    const texto = almacen()?.getItem(prefijoPropio() + clave);
    if (!texto) return null;
    const g = JSON.parse(texto, deTexto) as Guardado<T>;
    return ahora - g.cuando >= 0 && ahora - g.cuando < MAX_EDAD ? g : null;
  } catch {
    return null;
  }
}

/** Cambia con cada escritura: lo pedido antes de una escritura no se guarda después de ella. */
export function generacionCache(): string {
  try {
    return `${usuario}/${almacen()?.getItem(GENERACION) ?? ""}`;
  } catch {
    return `${usuario}/`;
  }
}

export function guardarCache<T>(clave: string, datos: T, generacion: string, ahora = Date.now()) {
  const a = almacen();
  if (!a || !usuario || generacion !== generacionCache()) return;
  const k = prefijoPropio() + clave;
  const texto = JSON.stringify({ datos, cuando: ahora }, aTexto);
  try {
    const otras = claves(a).filter((x) => x !== k);
    if (otras.length >= MAX_ENTRADAS) soltarViejas(a, otras, otras.length - MAX_ENTRADAS + 1);
    a.setItem(k, texto);
  } catch {
    // Lleno: se suelta la mitad más vieja y se prueba una vez más. Si no entra, queda sin guardar.
    try {
      const todas = claves(a);
      soltarViejas(a, todas, Math.ceil(todas.length / 2));
      a.setItem(k, texto);
    } catch {
      return;
    }
  }
}

function soltarViejas(a: Storage, ks: string[], cuantas: number) {
  const edad = (k: string) => Number(/"cuando":(\d+)\}$/.exec(a.getItem(k) ?? "")?.[1] ?? 0);
  ks.map((k) => [k, edad(k)] as const)
    .sort((x, y) => x[1] - y[1])
    .slice(0, cuantas)
    .forEach(([k]) => a.removeItem(k));
}

/** Después de cargar o corregir algo: se vuelve a leer todo. */
export function vaciarCache() {
  const a = almacen();
  if (!a) return;
  try {
    for (const k of claves(a)) a.removeItem(k);
    a.setItem(GENERACION, `${Date.now()}-${Math.random()}`);
  } catch {
    // Sin espacio ni para la marca: ya se borró lo guardado.
  }
}

// Funciones de la base que solo leen. Una que no esté acá cuenta como escritura y vacía la caché: si
// falta una lectura nueva se pierde rapidez, nunca se muestra un dato viejo.
const LECTURAS = new Set([
  "admin_deletion_requests", "admin_device_registrations", "admin_list_users", "alert_backtest",
  "alert_templates", "archived_establishments",
  "calibration_point_preview", "check_plot_shape", "covered_sites", "device_members", "device_overview",
  "device_registration_state", "device_site_history", "establishment_detail", "establishment_forecast", "establishment_irrigation",
  "establishment_members", "establishment_notebook", "establishment_rains", "establishment_removal_info", "establishment_status", "establishment_summary",
  "estimate_soil_levels", "gateway_activity", "irrigation_group", "irrigation_units_season", "map_now",
  "meter_last_reading", "my_account_deletion", "my_contacts", "my_establishments", "my_establishments_status", "network_health",
  "pending_invitations", "plot_canopy", "plot_history", "plot_notebook", "plot_phenology_stages", "plot_rain_changes", "plot_removal_info", "plot_soil",
  "plot_water", "preview_irrigation", "site_calibration", "site_case_temp", "site_cover_daily",
  "site_daily", "site_data_info", "site_device_history", "site_lora_signal", "site_removal_info",
  "site_series", "site_soil", "site_water", "site_wetting", "visible_sites",
]);

/** ¿Este pedido a la base puede cambiar datos? */
export function esEscritura(url: string, metodo: string): boolean {
  if (metodo === "GET" || metodo === "HEAD") return false;
  const camino = new URL(url, "http://x").pathname;
  const funcion = /\/rest\/v1\/rpc\/(\w+)$/.exec(camino)?.[1];
  if (funcion) return !LECTURAS.has(funcion);
  return camino.includes("/rest/v1/") || camino.includes("/functions/v1/");
}
