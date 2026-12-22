// Fichas del establecimiento y de los sitios del lote para el informe (D-182). Puro, igual que informe.ts.
import type { Electrodo } from "./agro";
import type { DetalleCampo, SistemaRiego } from "./campos";
import { NOMBRE_ACTIVIDAD, NOMBRE_METODO, textoHa } from "./campos";
import type { MedicionCopa } from "./copa";
import { dmy, enLista, num } from "./informe";
import { MESES } from "./lotes";
import type { SueloDeLote } from "./suelo";

export type Renglon = { etiqueta: string; valor: string };
export type Lugar = Pick<DetalleCampo, "name" | "description" | "province" | "department" | "area_ha" | "boundary" | "plots" | "sites" | "season_start_month">;

export type FamiliaSitio = "suelo" | "clima" | "receptor" | "otro";
/** Los colores de familia de docs/estilo.md. */
export const COLOR_SITIO: Record<FamiliaSitio, string> = { suelo: "#0284c7", clima: "#ea580c", receptor: "#7c3aed", otro: "#64748b" };
export const NOMBRE_SITIO: Record<FamiliaSitio, string> = { suelo: "Suelo (B01)", clima: "Clima (C01)", receptor: "Receptor (N01)", otro: "Otro sitio" };
export const familiaDe = (tipo: string | null | undefined): FamiliaSitio =>
  ({ B01: "suelo", C01: "clima", N01: "receptor" } as Record<string, FamiliaSitio>)[tipo?.toUpperCase() ?? ""] ?? "otro";

/** Cuántos cultivos se nombran; el resto se cuenta. */
const MAX_CULTIVOS = 6;

export function fichaCampo(l: Lugar): Renglon[] {
  const cultivos = new Map<string, number>();
  let sinCultivo = 0;
  for (const p of l.plots) {
    const a = p.activity;
    if (!a) {
      sinCultivo++;
      continue;
    }
    const n = a.crop_name ?? a.crop ?? NOMBRE_ACTIVIDAD[a.activity_type];
    cultivos.set(n, (cultivos.get(n) ?? 0) + 1);
  }
  const orden = [...cultivos].sort((a, b) => Number(a[0] === "Otro") - Number(b[0] === "Otro") || b[1] - a[1] || a[0].localeCompare(b[0], "es"));
  const lista = orden.slice(0, MAX_CULTIVOS).map(([n, k]) => (k > 1 ? `${n} (${k} lotes)` : n));
  const mas = orden.length - lista.length;
  const enLotes = l.plots.reduce((s, p) => s + (p.area_ha ?? 0), 0);
  const equipos = new Map<string, number>();
  for (const s of l.sites) if (s.device) equipos.set(s.device.type.toUpperCase(), (equipos.get(s.device.type.toUpperCase()) ?? 0) + 1);
  const QUE: Record<string, string> = { B01: "de suelo", C01: "de clima", N01: "receptor" };
  const cierre = MESES[(l.season_start_month + 10) % 12]!;
  return [
    { etiqueta: "Nombre", valor: l.name },
    { etiqueta: "Ubicación", valor: [l.department, l.province].filter(Boolean).join(", ") || "Sin cargar" },
    ...(l.description ? [{ etiqueta: "Descripción", valor: l.description }] : []),
    { etiqueta: "Superficie", valor: l.area_ha == null ? "Sin perímetro dibujado" : textoHa(l.area_ha) },
    { etiqueta: "Lotes", valor: l.plots.length ? `${l.plots.length}${enLotes ? `, con ${textoHa(enLotes)} en total` : ""}` : "Ninguno" },
    {
      etiqueta: "Cultivos",
      valor: lista.length
        ? `${mas ? `${lista.join(", ")} y ${mas} más` : enLista(lista)}.${sinCultivo ? ` ${sinCultivo}\u00a0${sinCultivo === 1 ? "lote" : "lotes"} sin cultivo cargado.` : ""}`
        : "Sin cargar",
    },
    { etiqueta: "Equipos", valor: [...equipos].sort().map(([t, k]) => `${k}\u00a0${t}${QUE[t] ? ` (${QUE[t]})` : ""}`).join(", ") || "Ninguno instalado" },
    { etiqueta: "Campaña", valor: `De ${MESES[l.season_start_month - 1]} a ${cierre}` },
  ];
}

/** "Goteo; 4 l/h cada 0,5 m; 1,3 mm/h; caudal 2 l/s; agua de perforación; con caudalímetro". */
export function textoSistema(s: SistemaRiego): string {
  const n = (v: number) => num(v, v % 1 ? 1 : 0);
  return [
    NOMBRE_METODO[s.method],
    s.emitter_flow_lph ? `emisores de ${n(s.emitter_flow_lph)} l/h${s.emitter_spacing_m ? ` cada ${num(s.emitter_spacing_m, 2)} m` : ""}` : null,
    s.application_rate_mmh ? `${num(s.application_rate_mmh)} mm/h` : null,
    s.delivery_flow_lps ? `caudal de ${n(s.delivery_flow_lps)} l/s` : null,
    s.irrigated_area_ha ? `${textoHa(s.irrigated_area_ha)} regadas` : null,
    s.water_source ? `agua: ${s.water_source}` : null,
    s.has_flowmeter ? "con caudalímetro" : null,
  ].filter(Boolean).join("; ");
}

/** La última copa medida hasta el cierre del período; null si no hay. */
export function textoCopa(mediciones: MedicionCopa[], hasta: string): string | null {
  const m = mediciones.filter((x) => !x.voided_at && x.measured_on <= hasta).sort((a, b) => b.measured_on.localeCompare(a.measured_on))[0];
  if (!m) return null;
  const t = [m.height_m == null ? null : `${num(m.height_m)} m de alto`, m.fc == null ? null : `cubre ${num(m.fc * 100, 0)} % del suelo`].filter(Boolean);
  return t.length ? `${enLista(t as string[])} (${m.method === "estimado" ? "estimada" : "medida"} el ${dmy(m.measured_on)})` : null;
}

export type FilaSitio = { nombre: string; equipo: string; sondas: string; suelo: string; niveles: string };

/** Profundidades, textura y niveles de un sitio con sondas. */
export function filaSitio(s: { id: string; nombre: string; equipos: string[]; electrodos: Electrodo[] }, pozos: SueloDeLote): FilaSitio {
  const prof = s.electrodos.map((e) => e.depth).filter((d): d is number => d != null);
  const capas = pozos.find((x) => x.site_id === s.id)?.description?.layers ?? [];
  const conTextura = capas.filter((c) => c.texture_class);
  const niveles = s.electrodos.filter((e) => e.pmp?.hv != null && e.cc?.hv != null);
  const iguales = niveles.length === 3 && niveles.every((e) => e.pmp!.hv === niveles[0]!.pmp!.hv && e.cc!.hv === niveles[0]!.cc!.hv);
  const par = (e: Electrodo) => `${num(e.pmp!.hv)} y ${num(e.cc!.hv)} %`;
  return {
    nombre: s.nombre,
    equipo: s.equipos.join(", ") || "—",
    sondas: prof.length ? `${enLista(prof.map((d) => num(d, 0)))} cm` : "Sin cargar",
    suelo: conTextura.map((c) => `${c.texture_class} (${num(c.top_cm, 0)}–${num(c.bottom_cm, 0)} cm)`).join("; ") || "Sin cargar",
    niveles: !niveles.length ? "Sin cargar" : iguales ? par(niveles[0]!) : niveles.map((e) => `S${e.index}: ${par(e)}`).join("; "),
  };
}
