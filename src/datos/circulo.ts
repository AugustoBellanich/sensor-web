// Lotes circulares (pivotes), completos o en sector (D-152). Misma lógica en app y web (D-83): cambiar en
// los dos. El círculo se guarda como un polígono común de 96 lados: la base no sabe de círculos. Al volver
// a abrir el dibujo, circuloDe() lo reconoce por su forma y recupera el centro, el radio y el sector.
import type { Punto } from "./geo";

/** Ángulos en grados desde el norte, en sentido horario. El sector va de `desde` a `hasta`. */
export type Sector = { desde: number; hasta: number };
export type Circulo = { centro: Punto; radio: number; sector: Sector | null };
/** Lo que se está dibujando: puede faltar el centro o el radio. `borde`: ángulo del punto que cambia el radio. */
export type DibujoCirculo = {
  centro: Punto | null;
  radio: number | null;
  sector: Sector | null;
  borde: number;
};

export const CIRCULO_VACIO: DibujoCirculo = { centro: null, radio: null, sector: null, borde: 90 };
/** Media vuelta: el sector con el que se empieza. */
export const SECTOR_INICIAL: Sector = { desde: 0, hasta: 180 };

const LADOS = 96;
const RADIO_MIN_M = 6; // 0,01 ha, el mínimo que acepta la base
const RADIO_MAX_M = 5000;

const rad = (g: number) => (g * Math.PI) / 180;
const vuelta = (g: number) => ((g % 360) + 360) % 360;
const decimal = (x: number) => Math.round(x * 10) / 10;

/** Metros por grado en una latitud (elipsoide WGS84, como mide la base). */
function metrosPorGrado(latitud: number): { lat: number; lng: number } {
  const a = 6378137;
  const e2 = 0.00669437999014;
  const w = 1 - e2 * Math.sin(rad(latitud)) ** 2;
  return {
    lat: rad(a * (1 - e2)) / w ** 1.5,
    lng: rad(a * Math.cos(rad(latitud))) / Math.sqrt(w),
  };
}

/** El punto que está a `metros` del centro en la dirección `angulo`. */
export function puntoEn(centro: Punto, angulo: number, metros: number): Punto {
  const m = metrosPorGrado(centro.latitude);
  return {
    latitude: centro.latitude + (metros * Math.cos(rad(angulo))) / m.lat,
    longitude: centro.longitude + (metros * Math.sin(rad(angulo))) / m.lng,
  };
}

/** Distancia (m) y dirección (grados desde el norte) del centro a un punto. */
export function medir(centro: Punto, p: Punto): { metros: number; angulo: number } {
  const m = metrosPorGrado(centro.latitude);
  const x = (p.longitude - centro.longitude) * m.lng;
  const y = (p.latitude - centro.latitude) * m.lat;
  return { metros: Math.hypot(x, y), angulo: vuelta((Math.atan2(x, y) * 180) / Math.PI) };
}

/** Grados que abarca el sector (0 si empieza y termina en el mismo ángulo). */
export const amplitud = (s: Sector): number => vuelta(s.hasta - s.desde);

/** Por qué no se puede usar todavía, o null si está completo. */
export function errorCirculo(d: DibujoCirculo): string | null {
  if (!d.centro) return "Falta el centro.";
  if (d.radio == null) return "Falta el radio.";
  if (d.radio < RADIO_MIN_M || d.radio > RADIO_MAX_M) return `El radio va de ${RADIO_MIN_M} a ${RADIO_MAX_M.toLocaleString("es-AR")} m.`;
  if (d.sector && amplitud(d.sector) < 1) return "El sector empieza y termina en el mismo ángulo.";
  return null;
}

/** Los vértices del polígono. En un sector, el primero es el centro. */
export function puntosDeCirculo(d: DibujoCirculo): Punto[] {
  if (errorCirculo(d) || !d.centro || d.radio == null) return [];
  const { centro, radio, sector } = d;
  if (!sector) return Array.from({ length: LADOS }, (_, i) => puntoEn(centro, (i * 360) / LADOS, radio));
  const abarca = amplitud(sector);
  const lados = Math.max(12, Math.ceil((abarca * LADOS) / 360));
  return [
    centro,
    ...Array.from({ length: lados + 1 }, (_, i) => puntoEn(centro, sector.desde + (i * abarca) / lados, radio)),
  ];
}

/** Si los vértices están a la misma distancia del centro y repartidos parejo, el radio y los ángulos. */
function arco(centro: Punto, borde: Punto[], cerrado: boolean): { radio: number; desde: number; abarca: number } | null {
  const medidas = borde.map((p) => medir(centro, p));
  const radio = medidas.reduce((a, m) => a + m.metros, 0) / medidas.length;
  if (!radio || medidas.some((m) => Math.abs(m.metros - radio) > Math.max(0.05, radio * 0.001))) return null;
  // El borde puede venir en cualquiera de los dos sentidos: se mide en el horario.
  const pasos = medidas.slice(1).map((m, i) => vuelta(m.angulo - medidas[i].angulo));
  if (pasos[0] > 180) return arco(centro, [...borde].reverse(), cerrado);
  const paso = pasos.reduce((a, x) => a + x, 0) / pasos.length;
  if (paso > 16 || pasos.some((x) => Math.abs(x - paso) > 1)) return null;
  const abarca = paso * pasos.length;
  if (cerrado ? Math.abs(abarca + paso - 360) > 1 : abarca >= 360) return null;
  return { radio, desde: medidas[0].angulo, abarca };
}

/** Reconoce un círculo o un sector en los vértices de un lote; null si es otra forma. */
export function circuloDe(puntos: Punto[]): Circulo | null {
  if (puntos.length < 14) return null;
  const [primero, ...resto] = puntos;
  const s = arco(primero, resto, false);
  if (s)
    return {
      centro: primero,
      radio: decimal(s.radio),
      sector: { desde: vuelta(decimal(s.desde)), hasta: vuelta(decimal(s.desde + s.abarca)) },
    };
  // Las sumas se hacen respecto del primer vértice para no perder decimales.
  const centro = {
    latitude: primero.latitude + puntos.reduce((a, p) => a + p.latitude - primero.latitude, 0) / puntos.length,
    longitude: primero.longitude + puntos.reduce((a, p) => a + p.longitude - primero.longitude, 0) / puntos.length,
  };
  const c = arco(centro, puntos, true);
  return c ? { centro, radio: decimal(c.radio), sector: null } : null;
}

/** Para volver a dibujar: el punto que cambia el radio va al este, o al medio del sector. */
export function aDibujo(c: Circulo): DibujoCirculo {
  return { ...c, borde: c.sector ? vuelta(c.sector.desde + amplitud(c.sector) / 2) : 90 };
}

/** Tocar el mapa: primero el centro, después el borde. Con las dos cosas puestas no cambia nada. */
export function tocar(d: DibujoCirculo, p: Punto): DibujoCirculo {
  if (!d.centro) return { ...d, centro: p };
  if (d.radio == null) return moverBorde(d, p);
  return d;
}

/** Mover el punto del borde: cambia el radio, al metro. */
export function moverBorde(d: DibujoCirculo, p: Punto): DibujoCirculo {
  if (!d.centro) return d;
  const m = medir(d.centro, p);
  return { ...d, radio: Math.min(RADIO_MAX_M, Math.max(RADIO_MIN_M, Math.round(m.metros))), borde: m.angulo };
}

/** Mover uno de los extremos del sector: cambia el ángulo, al grado. */
export function moverExtremo(d: DibujoCirculo, cual: keyof Sector, p: Punto): DibujoCirculo {
  if (!d.centro || !d.sector) return d;
  return conSector(d, { ...d.sector, [cual]: vuelta(Math.round(medir(d.centro, p).angulo)) });
}

/** Cambiar el sector (null: vuelta completa); el punto del borde queda en el medio. */
export function conSector(d: DibujoCirculo, sector: Sector | null): DibujoCirculo {
  return { ...d, sector, borde: sector ? vuelta(sector.desde + amplitud(sector) / 2) : d.borde };
}

/** Número escrito a mano, con coma o punto decimal. null si no es un número. */
export function leerNumero(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/** "-28.4696, -65.7795" (como las copia Google Maps). null si no son coordenadas válidas. */
export function leerCentro(texto: string): Punto | null {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(texto);
  if (!m) return null;
  const p = { latitude: Number(m[1]), longitude: Number(m[2]) };
  return Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180 ? p : null;
}

export const textoCentro = (p: Punto): string => `${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)}`;
export const textoNumero = (x: number): string => String(decimal(x)).replace(".", ",");
