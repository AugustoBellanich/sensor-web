// Lee de la base todo lo que usa el informe del lote (datos/informe.ts hace las cuentas). Usa las mismas
// funciones que las pantallas, con los permisos de quien lo pide: no agrega nada en la base.
import {
  aguaLote, detalleCampo, historialLote, historialSitio, sistemasRiego, type DetalleCampo, type SitioCampo,
} from "./campos";
import { medicionesCopa } from "./copa";
import { cuadernoLote } from "./cuaderno";
import { cubiertasLote } from "./cubierta";
import { mensajeBase } from "./errores";
import { estadoCampo } from "./estadoCampo";
import { centro, dentro, desdeGeoJson, type Punto } from "./geo";
import {
  COBERTURA_MINIMA, diaDe, formaVigente, heredaClima, inicioMs, largo, MAX_DIAS_DETALLE, MAX_DIAS_POR_HORA, mover, sumarDias, toca,
  type ConteoCurvas, type Crudo, type FuenteClima, type Periodo, type SitioSuelo,
} from "./informe";
import { actividadesLote, inicioCampana } from "./lotes";
import { inicioDelDia } from "./fechas";
import { diarioSitio, infoSitio, mojadosSitio, serieSitio, type PuntoSerie } from "./series";
import { sueloLote } from "./suelo";
import { supabase } from "./supabase";

const HORA = 3600e3;
/** La API devuelve hasta 1000 filas por pedido: los promedios por hora se piden de a 20 días. */
const DIAS_POR_PEDIDO = 20;
/** Cuántos sitios del campo se prueban, del más cercano al más lejano, buscando un C01 con datos. */
const MAX_CANDIDATOS = 6;
/** Las carencias más largas de los marbetes entran en este plazo. */
const DIAS_CARENCIA = 180;

/** Metros entre dos puntos (plano local: alcanza para distancias dentro de un campo). */
export function metrosEntre(a: Punto, b: Punto): number {
  const rad = Math.PI / 180;
  const x = (b.longitude - a.longitude) * rad * Math.cos(((a.latitude + b.latitude) / 2) * rad);
  return Math.hypot(x, (b.latitude - a.latitude) * rad) * 6371008.8;
}
const punto = (s: { lat: number | null; lng: number | null }): Punto | null =>
  s.lat != null && s.lng != null ? { latitude: s.lat, longitude: s.lng } : null;

async function serie(sitio: string, desde: number, hasta: number, porHora: boolean) {
  const tramos: [number, number][] = [];
  const paso = (porHora ? DIAS_POR_PEDIDO : 400) * 24 * HORA;
  for (let t = desde; t < hasta; t += paso) tramos.push([t, Math.min(hasta, t + paso)]);
  const r = await Promise.all(tramos.map(([a, b]) => serieSitio(sitio, a, b, porHora ? 3600 : 86400)));
  const b01: PuntoSerie[] = r.flatMap((x) => x.b01);
  return { b01, c01: r.flatMap((x) => x.c01), error: r.find((x) => x.error)?.error ?? null };
}

/** Equipos de esa familia que estuvieron en el sitio en el período. */
async function equiposDe(sitio: string, familia: string, desde: number, hasta: number) {
  const { pasos, error } = await historialSitio(sitio);
  const l = pasos.filter((x) => x.device_type.toUpperCase() === familia && Date.parse(x.start_at) < hasta && (!x.end_at || Date.parse(x.end_at) > desde));
  return { equipos: [...new Set(l.map((x) => x.device_id))], error };
}

/** Con qué curva se calculó la humedad del período: cuenta las marcas que la base dejó en cada lectura. */
async function curvasDe(sitio: string, desde: number, hasta: number): Promise<{ curvas: ConteoCurvas | null; error: string | null }> {
  let error: string | null = null;
  const contar = async (marcas?: string[]) => {
    let q = supabase.from("readings_b01").select("id", { count: "exact", head: true }).eq("site_id", sitio)
      .gte("timestamp", new Date(desde).toISOString()).lt("timestamp", new Date(hasta).toISOString());
    if (marcas) q = q.overlaps("qc_flags", marcas);
    const r = await q;
    if (r.error) error = mensajeBase(r.error.message);
    return r.count ?? 0;
  };
  const [total, ...sondas] = await Promise.all([
    contar(),
    ...[1, 2, 3].map(async (i) => {
      const [estandar, provisional, extrapolada, sinCurva] = await Promise.all([
        contar([`e${i}_estandar`]),
        contar([`e${i}_provisional`]),
        contar([`e${i}_extrapolado`, `e${i}_extrapolado_lejos`]),
        contar([`e${i}_sin_calibracion`, `e${i}_calibracion_invalida`, `e${i}_fuera_de_calibracion`, `e${i}_sin_medicion`]),
      ]);
      return { estandar, provisional, extrapolada, sinCurva };
    }),
  ] as const);
  return { curvas: error ? null : { total, sondas }, error };
}

type Resultado = { crudo: Crudo | null; campo: DetalleCampo | null; error: string | null };

export async function cargarInforme(campoId: string, loteId: string, p: Periodo, ahora = Date.now()): Promise<Resultado> {
  const falla = (error: string, campo: DetalleCampo | null = null): Resultado => ({ crudo: null, campo, error });
  const desde = inicioMs(p.desde);
  const hasta = Math.min(inicioMs(sumarDias(p.hasta, 1)), ahora);
  const manana = sumarDias(p.hasta, 1);
  const d = await detalleCampo(campoId);
  // La ficha del lote cuenta lo cargado desde el comienzo de la campaña.
  const campana = inicioCampana(p.hasta, d.campo?.season_start_month ?? 7);
  const primero = (a: string) => (a < campana ? a : campana);
  const [h, act, sis, cub, est, agua, cuad, copa, pozos] = await Promise.all([
    historialLote(loteId), actividadesLote(loteId), sistemasRiego(loteId), cubiertasLote(loteId), estadoCampo(campoId),
    // Un día de más a cada lado: un riego de la noche anterior explica una subida de la madrugada.
    aguaLote(loteId, inicioDelDia(primero(sumarDias(p.desde, -1))), inicioDelDia(sumarDias(manana, 1))),
    cuadernoLote(loteId, primero(sumarDias(p.desde, -DIAS_CARENCIA)), manana),
    medicionesCopa(loteId), sueloLote(loteId),
  ]);
  const error = d.error ?? h.error ?? act.error ?? sis.error ?? cub.error ?? est.error ?? agua.error ?? cuad.error ?? copa.error ?? pozos.error;
  if (error) return falla(error, d.campo);
  const campo = d.campo;
  const lote = campo?.plots.find((x) => x.id === loteId) ?? campo?.ended_plots.find((x) => x.id === loteId);
  if (!campo || !lote) return falla("No tenés acceso a este lote o no existe.", campo);
  if (desde >= hasta) return falla("Ese período todavía no empezó.", campo);

  // Sitios del lote con la forma que tenía al cierre del período. Si es la de hoy, manda lo que dice la base.
  const forma = formaVigente(h.formas, p);
  const borde = desdeGeoJson(forma?.boundary);
  const enLote = (s: SitioCampo) => {
    if (!forma || !forma.valid_to) return s.plot_id === loteId;
    const x = punto(s);
    return !!x && dentro(x, borde);
  };
  const propios = campo.sites.filter(enLote);
  const porHora = largo(p) <= MAX_DIAS_POR_HORA;
  const leidos = await Promise.all(propios.map(async (s) => ({ s, ...(await diarioSitio(s.id, p.desde, p.hasta)) })));
  const errorDias = leidos.find((x) => x.error)?.error;
  if (errorDias) return falla(errorDias, campo);

  const conSuelo = leidos.filter((x) => x.dias.some((k) => k.family === "B01"));
  const suelo = await Promise.all(conSuelo.map(async ({ s, dias }): Promise<{ sitio: SitioSuelo; error: string | null }> => {
    const [info, ser, moj, cur, eq] = await Promise.all([
      infoSitio(s.id),
      serie(s.id, desde, hasta, porHora),
      porHora ? mojadosSitio(s.id, desde, hasta) : { mojados: [], error: null },
      curvasDe(s.id, desde, hasta),
      equiposDe(s.id, "B01", desde, hasta),
    ]);
    return {
      sitio: {
        id: s.id, nombre: s.name, lat: s.lat, lng: s.lng, equipos: eq.equipos, electrodos: info.info?.electrodes ?? [],
        dias, serie: ser.b01, mojados: moj.mojados, curvas: cur.curvas,
      },
      error: info.error ?? ser.error ?? moj.error ?? cur.error ?? eq.error,
    };
  }));
  const errorSuelo = suelo.find((x) => x.error)?.error;
  if (errorSuelo) return falla(errorSuelo, campo);

  const clima = await buscarClima(campo, propios, leidos, centro(borde), heredaClima(cub.cubiertas, p), p, desde, hasta);
  if (clima.error) return falla(clima.error, campo);

  const e = est.estado?.plots.find((x) => x.id === loteId) ?? null;
  const fen = e?.crop?.phenology;
  return {
    campo,
    error: null,
    crudo: {
      periodo: p,
      ahora,
      campo: { nombre: campo.name },
      lugar: campo,
      copa: copa.mediciones,
      pozos: pozos.sitios,
      lote: {
        nombre: lote.name,
        cultivo: e?.crop?.name ?? null,
        fenologia: fen?.label ? { fecha: fen.on, texto: fen.label } : null,
        umbral: e?.water.threshold ?? null,
      },
      formas: h.formas,
      actividades: act.actividades,
      sistemas: sis.sistemas,
      cubiertas: cub.cubiertas,
      agua: agua.eventos,
      cuaderno: cuad.eventos,
      suelo: suelo.map((x) => x.sitio),
      otrosSitios: propios.filter((s) => !conSuelo.some((x) => x.s.id === s.id))
        .map((s) => ({ nombre: s.name, lat: s.lat, lng: s.lng, equipo: s.device?.id ?? null, tipo: s.device?.type ?? null })),
      clima: clima.fuente,
    },
  };
}

type Leido = { s: SitioCampo; dias: Awaited<ReturnType<typeof diarioSitio>>["dias"] };

/**
 * El C01 del informe: uno del lote o, si el lote no está bajo una cubierta que cambia el clima, el más cercano del
 * campo que no esté bajo cubierta. Se prefiere el primero con datos de casi todo el período; si no hay, el que más tenga.
 */
async function buscarClima(
  campo: DetalleCampo, propios: SitioCampo[], leidos: Leido[], medio: Punto | null, hereda: boolean, p: Periodo, desde: number, hasta: number,
): Promise<{ fuente: FuenteClima | null; error: string | null }> {
  const horas = (dias: Leido["dias"]) => dias.filter((x) => x.family === "C01").reduce((a, x) => a + (x.horas_datos ?? 0), 0);
  let mejor: { s: SitioCampo; dias: Leido["dias"]; metros: number | null } | null = null;
  for (const x of leidos) if (horas(x.dias) > (mejor ? horas(mejor.dias) : 0)) mejor = { ...x, metros: null };

  if (!mejor && hereda && medio) {
    const lejos = (s: SitioCampo) => metrosEntre(medio, punto(s)!);
    const candidatos = campo.sites
      .filter((s) => punto(s) && !propios.some((x) => x.id === s.id) && (!s.device || s.device.type.toUpperCase() === "C01"))
      .sort((a, b) => Number(!a.device) - Number(!b.device) || lejos(a) - lejos(b))
      .slice(0, MAX_CANDIDATOS);
    const total = (hasta - desde) / HORA;
    for (const s of candidatos) {
      if (s.plot_id) {
        const c = await cubiertasLote(s.plot_id);
        if (c.error) return { fuente: null, error: c.error };
        if (c.cubiertas.some((x) => toca(p, x.valid_from, x.valid_to))) continue;
      }
      const r = await diarioSitio(s.id, p.desde, p.hasta);
      if (r.error) return { fuente: null, error: r.error };
      if (horas(r.dias) > (mejor ? horas(mejor.dias) : 0)) mejor = { s, dias: r.dias, metros: lejos(s) };
      if (mejor && horas(mejor.dias) >= COBERTURA_MINIMA * total) break;
    }
  }
  if (!mejor) return { fuente: null, error: null };

  const antes = mover(p, -1, campo.season_start_month);
  const comparar = p.hasta < diaDe(hasta); // con el período en curso no se compara
  const detalle = largo(p) <= MAX_DIAS_DETALLE;
  const [eq, prev, ser] = await Promise.all([
    equiposDe(mejor.s.id, "C01", desde, hasta),
    comparar ? diarioSitio(mejor.s.id, antes.desde, antes.hasta) : { dias: [], error: null },
    detalle ? serie(mejor.s.id, desde, hasta, true) : { c01: [], error: null },
  ]);
  return {
    fuente: { id: mejor.s.id, nombre: mejor.s.name, equipos: eq.equipos, metros: mejor.metros, dias: mejor.dias, previos: prev.dias, horas: ser.c01 },
    error: eq.error ?? prev.error ?? ser.error,
  };
}
