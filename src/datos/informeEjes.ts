// Ejes y rótulos de los gráficos del informe del lote (componentes/InformeGraficos.tsx).
import { diaCorto, inicioMs, largo, sumarDias, type Fechas } from "./informe";
import { MESES } from "./lotes";

const HORA = 3600e3;

/** Extremos y marcas "lindas" de un eje que cubre los valores. */
export function eje(valores: number[], minimoRango: number): { lo: number; hi: number; marcas: number[] } {
  let min = Math.min(...valores);
  let max = Math.max(...valores);
  if (max - min < minimoRango) {
    const m = (min + max) / 2;
    min = m - minimoRango / 2;
    max = m + minimoRango / 2;
  }
  const crudo = (max - min) / 4;
  const pot = 10 ** Math.floor(Math.log10(crudo));
  const paso = [1, 2, 5, 10].map((x) => x * pot).find((x) => x >= crudo)!;
  const lo = Math.floor(min / paso) * paso;
  const hi = Math.ceil(max / paso) * paso;
  return { lo, hi, marcas: Array.from({ length: Math.round((hi - lo) / paso) + 1 }, (_, i) => lo + i * paso) };
}

/** Rótulos del eje de tiempo: horas en un día, días en períodos cortos, fechas o meses en los largos. */
export function marcasDeTiempo(p: Fechas): { t: number; texto: string }[] {
  const dias = largo(p);
  const ini = inicioMs(p.desde);
  if (dias === 1) return [0, 6, 12, 18, 24].map((h) => ({ t: ini + h * HORA, texto: `${h} h` }));
  const lista = Array.from({ length: dias }, (_, i) => sumarDias(p.desde, i));
  if (dias <= 14) return lista.map((f) => ({ t: inicioMs(f) + 12 * HORA, texto: dias <= 8 ? diaCorto(f) : `${Number(f.slice(8))}/${Number(f.slice(5, 7))}` }));
  if (dias <= 62) return lista.filter((_, i) => i % (dias <= 31 ? 5 : 10) === 0).map((f) => ({ t: inicioMs(f) + 12 * HORA, texto: `${Number(f.slice(8))}/${Number(f.slice(5, 7))}` }));
  return lista.filter((f) => f.endsWith("-01")).map((f) => ({ t: inicioMs(f), texto: MESES[Number(f.slice(5, 7)) - 1]!.slice(0, 3) }));
}

/** Dónde van las líneas verticales: cada 6 h en un día, cada día hasta dos semanas, cada semana o cada mes después. */
export function cortes(p: Fechas): number[] {
  const dias = largo(p);
  const ini = inicioMs(p.desde);
  if (dias === 1) return [6, 12, 18].map((h) => ini + h * HORA);
  const lista = Array.from({ length: dias }, (_, i) => sumarDias(p.desde, i)).slice(1);
  if (dias > 62) return lista.filter((f) => f.endsWith("-01")).map(inicioMs);
  return lista.filter((f) => dias <= 14 || new Date(`${f}T00:00:00Z`).getUTCDay() === 1).map(inicioMs);
}

export const nombreSonda = (s: { indice: number; profundidad: number | null }) => `S${s.indice}${s.profundidad == null ? "" : ` · ${s.profundidad} cm`}`;
