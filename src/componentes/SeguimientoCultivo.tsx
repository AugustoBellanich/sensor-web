// Seguimiento del cultivo en la ficha del lote (I52): consumo de agua estimado para los próximos días, etapa, grados-día
// y horas de frío, con los parámetros de cada cultivo (datos/cultivo.ts). Funciona con lo que haya cargado: lo que no se
// puede calcular dice por qué, y abajo, para quien edita el campo, qué dato lo completa.
import { Leaf } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { ConAyuda } from "@/componentes/Ayuda";
import { ConIcono } from "@/componentes/Indice";
import { Cargando, FilaDato, Tarjeta } from "@/componentes/ui";
import { num } from "@/datos/agro";
import { VIGENCIA } from "@/datos/cache";
import { listasCultivos, mm, type Cultivo, type DetalleCampo, type EventoAgua, type Lote } from "@/datos/campos";
import { cuadernoLote } from "@/datos/cuaderno";
import {
  acumular,
  aguaDelCultivo,
  diasEntre,
  faltantes,
  inicioGrados,
  invierno,
  NOMBRE_ETAPA,
  PARAMETROS,
  seguimiento,
  sensorDeAire,
  suma,
  sumarDias,
  tbaseDe,
  type Acumulado,
  type DiaAgua,
  type EstadoCargado,
  type Seguimiento,
  type SensorAire,
} from "@/datos/cultivo";
import { REGLAS_CUBIERTA } from "@/datos/cubierta";
import type { EstadoLote } from "@/datos/estadoCampo";
import { centro, desdeGeoJson } from "@/datos/geo";
import { diaArg } from "@/datos/lluvia";
import { diaCorto, pronosticoCampo } from "@/datos/pronostico";
import { fechaArgHoy, totalMm } from "@/datos/riego";
import { diarioSitio } from "@/datos/series";
import { AYUDA } from "@/datos/textos";
import { useConsulta } from "@/datos/useConsulta";
import { tono } from "@/tema/tono";

const dmy = (f: string) => f.slice(0, 10).split("-").reverse().join("/");
const dm = (f: string) => dmy(f).slice(0, 5);

type Props = {
  campo: DetalleCampo;
  lote: Lote;
  estado: EstadoLote | null;
  /** ¿Tiene el sistema de riego cargado? */
  sistema: boolean;
  /** Riegos y lluvias del lote (30 días o más); null mientras se leen o si fallaron. */
  eventos: EventoAgua[] | null;
};

export function SeguimientoCultivo(p: Props) {
  const [cultivos, setCultivos] = useState<Cultivo[] | null>(null);
  useEffect(() => {
    let vigente = true;
    void listasCultivos().then((r) => vigente && setCultivos(r.cultivos));
    return () => {
      vigente = false;
    };
  }, []);
  const a = p.lote.activity;
  const cultivo = cultivos?.find((c) => c.code === a?.crop_code);
  // Sin un cultivo de la lista (o con "Otro", forestal o monte) no hay de qué hacer el seguimiento.
  if (!a || !cultivo || ["otro", "forestal", "monte_nativo"].includes(cultivo.code)) return null;
  return <Panel key={`${p.lote.id}:${cultivo.code}`} {...p} actividad={a} cultivo={cultivo} />;
}

/** Resumen diario del sensor hasta ayer (hoy está a medias) y, en perennes, la última brotación anotada en el cuaderno. */
async function aireDelCultivo(sitio: string | null, desde: string | null, hoy: string, tbase: number, perenne: string | null) {
  const ayer = sumarDias(hoy, -1);
  if (!sitio || !desde || desde > ayer) return { dias: [], brotacion: null, error: null };
  const [d, c] = await Promise.all([
    diarioSitio(sitio, desde, ayer, tbase),
    // La brotación observada es mejor comienzo que el calendario.
    perenne ? cuadernoLote(perenne, sumarDias(hoy, -300), hoy) : { eventos: [], error: null },
  ]);
  const brotacion = c.eventos
    .filter((e) => !e.voided_at && (e.data as Record<string, unknown>).phenology_code === "brotacion")
    .map((e) => e.occurred_on)
    .sort()
    .at(-1);
  return { dias: d.dias, brotacion: brotacion ?? null, error: d.error, incompleto: !!c.error };
}

function useAire(sitio: string | null, desde: string | null, hoy: string, tbase: number, lote: string, perenne: boolean) {
  return useConsulta(
    useCallback(() => aireDelCultivo(sitio, desde, hoy, tbase, perenne ? lote : null), [sitio, desde, hoy, tbase, perenne, lote]),
    `cultivo:${lote}:${sitio}:${desde}:${hoy}:${tbase}`,
    VIGENCIA.cubiertas,
  );
}

function Panel({ campo, lote, estado, sistema, eventos, actividad: a, cultivo }: Props & { actividad: NonNullable<Lote["activity"]>; cultivo: Cultivo }) {
  const hoy = fechaArgHoy();
  const ayer = sumarDias(hoy, -1);
  const { code: codigo, name: nombre, group_name: grupo, perennial: perenne } = cultivo;
  const par = PARAMETROS[codigo];
  const tbase = tbaseDe(codigo);
  const feno = estado?.crop?.phenology ?? null;
  const cargado: EstadoCargado = feno ? { on: feno.on, label: feno.label ?? feno.text, bbch: feno.bbch, viejo: !!estado?.crop?.phenology_old } : null;
  const seg = seguimiento(a, perenne, grupo, cargado, hoy);

  // Agua: el pronóstico es del aire libre; adentro de un invernadero o un túnel no vale (D-148).
  const aireLibre = !lote.cover || REGLAS_CUBIERTA[lote.cover.kind].clima;
  const pron = useConsulta(useCallback(() => pronosticoCampo(campo.id), [campo.id]), `pronostico:${campo.id}`, VIGENCIA.listas);
  const dias = pron.datos?.pronostico?.available ? pron.datos.pronostico.days : [];
  const agua = aguaDelCultivo(seg, dias);

  // Aire: el sensor del lote o el más cercano del campo.
  const cubiertaDe = (id: string) => campo.plots.find((x) => x.id === id)?.cover?.kind ?? null;
  const sensor = sensorDeAire(
    { id: lote.id, centro: centro(desdeGeoJson(lote.boundary)), cubierta: lote.cover?.kind ?? null },
    campo.sites,
    cubiertaDe,
  );
  const sitio = sensor?.id ?? null;
  const frio = par?.frio ? invierno(hoy) : null;
  const inicioCiclo = inicioGrados(a, perenne, null, hoy)?.fecha ?? null;
  const desde = [inicioCiclo, frio?.desde].filter((x): x is string => !!x).sort()[0] ?? null;
  const aire = useAire(sitio, desde, hoy, tbase, lote.id, perenne);

  const falta = campo.can_edit
    ? faltantes({ codigo, perenne, siembra: a.start_date, variedad: a.variety, estado: cargado, sistema })
    : [];

  return (
    <Tarjeta titulo="Seguimiento del cultivo" icono={Leaf} guia="seguimiento" derecha={<span className="text-[13px] text-texto-2">{nombre}</span>}>
      <div className="flex flex-col gap-4">
        <Parte titulo="Agua">
          {!aireLibre ? (
            <Nota>Bajo cubierta no se estima el consumo: el pronóstico es del aire libre.</Nota>
          ) : pron.cargando && !pron.datos ? (
            <Cargando />
          ) : agua.length ? (
            <Agua dias={agua} nombres={new Map(dias.map((d) => [d.date, d.name]))} seg={seg} hoy={hoy} eventos={eventos} />
          ) : (
            <Nota>Sin pronóstico del campo por ahora.</Nota>
          )}
        </Parte>

        <Parte titulo="Desarrollo">
          <FilaDato etiqueta={<ConAyuda que="la etapa" texto={AYUDA.etapaCultivo}>Etapa</ConAyuda>}>{textoEtapa(seg, a.start_date, hoy)}</FilaDato>
          {cargado ? (
            <FilaDato etiqueta="Estado fenológico">
              {cargado.label} <span className="text-texto-3">· {dm(cargado.on)}</span>
            </FilaDato>
          ) : null}
          <GradosDia
            sensor={sensor}
            inicio={inicioGrados(a, perenne, aire.datos?.brotacion ?? null, hoy)}
            consulta={aire}
            hasta={ayer}
            tbase={tbase}
            bajoCubierta={!aireLibre}
          />
          {par?.nota ? <p className="border-t border-separador pt-2 text-[13px] text-texto-2">{par.nota}</p> : null}
        </Parte>

        {frio ? (
          <Parte titulo="Frío">
            <Frio sensor={sensor} inv={frio} consulta={aire} />
          </Parte>
        ) : null}

        {falta.length ? (
          <Parte titulo="Para completar">
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px] text-texto-2">
              {falta.map((f) => (
                <li key={f.que}>
                  <Link
                    to={f.donde === "cuaderno" ? `/campo/${campo.id}/cuaderno/cargar?lote=${lote.id}&tipo=observacion` : `/campo/${campo.id}/lote/${lote.id}/${f.donde}`}
                    className="font-medium text-acento-oscuro no-underline hover:underline"
                  >
                    {f.que}
                  </Link>
                  : {f.para}
                </li>
              ))}
            </ul>
          </Parte>
        ) : null}
      </div>
    </Tarjeta>
  );
}

function Parte({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-1.5 text-xs font-semibold text-texto-3">{titulo}</h3>
      {children}
    </div>
  );
}

/** Letra chica debajo de un dato: base, fechas y de qué sensor sale. */
const Detalle = ({ children }: { children: ReactNode }) => <p className="pb-2 text-xs text-texto-3">{children}</p>;

const Nota = ({ children }: { children: ReactNode }) => <p className="text-[13px] text-texto-2">{children}</p>;

function textoEtapa(s: Seguimiento, siembra: string | null, hoy: string): ReactNode {
  switch (s.tipo) {
    case "activo": {
      const de = { estado: "según el estado cargado", siembra: `${diasEntre(siembra ?? hoy, hoy)} días desde la siembra`, calendario: "según calendario" }[s.origen];
      return (
        <>
          {NOMBRE_ETAPA[s.etapa]} <span className="text-texto-3">· {de}</span>
        </>
      );
    }
    case "reposo":
      return "Reposo";
    case "sin_sembrar":
      return `Siembra el ${dmy(s.siembra)}`;
    case "terminado":
      return (
        <>
          Ciclo cumplido <span className="text-texto-3">· sembrado el {dmy(s.siembra)}</span>
        </>
      );
    case "falta":
      return s.que === "siembra" ? "Falta la fecha de siembra" : "Falta el estado fenológico";
    case "sin_parametros":
      return "Sin datos de referencia";
  }
}

// ---------------------------------------------------------------- agua

const COLOR_ETC = tono("#0ea5e9");

function Agua({ dias, nombres, seg, hoy, eventos }: { dias: DiaAgua[]; nombres: Map<string, string>; seg: Seguimiento; hoy: string; eventos: EventoAgua[] | null }) {
  const conKc = dias.some((d) => d.etc != null);
  const que = conKc ? "etc" : "et0";
  const tope = Math.max(...dias.map((d) => d[que] ?? 0), 1);
  const deHoy = dias.find((d) => d.fecha === hoy);
  const lluvia = suma(dias, "lluvia");
  const semana = eventos?.filter((e) => e.gross_mm !== 0 && diaArg(e.started_at) > sumarDias(hoy, -7) && diaArg(e.started_at) <= hoy);
  const riego = semana ? totalMm(semana, "riego") : null;
  const llovido = semana ? totalMm(semana, "lluvia") : null;
  return (
    <>
      <p className="mb-2 text-[13px] text-texto-2">{conKc ? "Consumo estimado por día, en mm" : "Evapotranspiración de referencia por día, en mm"}</p>
      <div className="mb-3 grid grid-cols-7 gap-1.5" role="img" aria-label={`${conKc ? "Consumo estimado" : "Evapotranspiración de referencia"} por día: ${dias.map((d) => `${dm(d.fecha)} ${mm(d[que])}`).join(", ")}`}>
        {dias.map((d) => (
          <div key={d.fecha} className="flex min-w-0 flex-col items-center gap-1">
            <span className="text-[13px] font-medium text-tinta">{num(d[que])}</span>
            <span aria-hidden className="flex h-12 w-full items-end justify-center">
              <span className="w-full max-w-7 rounded-t-[3px]" style={{ height: `${((d[que] ?? 0) / tope) * 100}%`, background: COLOR_ETC }} />
            </span>
            <span className={`text-xs ${d.fecha === hoy ? "font-semibold text-tinta" : "text-texto-3"}`}>{d.fecha === hoy ? "Hoy" : diaCorto(nombres.get(d.fecha) ?? dm(d.fecha))}</span>
          </div>
        ))}
      </div>
      {conKc ? (
        <FilaDato etiqueta={<ConAyuda que="el consumo estimado" texto={AYUDA.consumoCultivo}>{`Total de ${dias.length} días`}</ConAyuda>}>
          <span className="font-medium">{mm(suma(dias, "etc"), 0)}</span>
          {deHoy?.kc != null ? <span className="text-texto-3"> · Kc {num(deHoy.kc, 2)}</span> : null}
        </FilaDato>
      ) : (
        <FilaDato etiqueta={<ConAyuda que="la evapotranspiración de referencia" texto={AYUDA.et0}>{`Total de ${dias.length} días`}</ConAyuda>}>
          <span className="font-medium">{mm(suma(dias, "et0"), 0)}</span>
        </FilaDato>
      )}
      {lluvia != null ? <FilaDato etiqueta="Lluvia pronosticada">{mm(lluvia, 0)}</FilaDato> : null}
      {riego && llovido ? (
        <FilaDato etiqueta="Cargado en los últimos 7 días">
          {riego.n + llovido.n === 0 ? "Sin riegos ni lluvias" : `riego ${mm(riego.mm, 0)} · lluvia ${mm(llovido.mm, 0)}`}
        </FilaDato>
      ) : null}
      {conKc ? null : <p className="border-t border-separador pt-2 text-[13px] text-texto-2">{porQueSinConsumo(seg)}</p>}
    </>
  );
}

function porQueSinConsumo(s: Seguimiento): string {
  if (s.tipo === "sin_parametros") return "Este cultivo no tiene coeficiente de consumo de referencia.";
  if (s.tipo === "falta") return s.que === "siembra" ? "El consumo del cultivo se estima con la fecha de siembra." : "El consumo del cultivo se estima con el estado fenológico.";
  if (s.tipo === "reposo") return "En reposo no se estima el consumo del cultivo.";
  if (s.tipo === "terminado") return "El ciclo ya se cumplió: si el cultivo sigue en el lote, revisá la fecha de siembra.";
  return "El consumo del cultivo se estima desde la siembra.";
}

// ---------------------------------------------------------------- aire

type ConsultaAire = { cargando: boolean; error: string | null; datos: { dias: Parameters<typeof acumular>[0]; error: string | null } | null };

const deDonde = (s: SensorAire): string =>
  s.propio ? s.nombre : `${s.nombre}${s.metros != null ? `, a ${s.metros < 1000 ? `${Math.round(s.metros / 10) * 10} m` : `${num(s.metros / 1000)} km`}` : ""}`;

/** "39 de 121 días medidos": solo si falta alguno. */
const cobertura = (x: Acumulado): string => (x.dias < x.de ? `, ${x.dias} de ${x.de} días medidos` : "");

const DESDE = { siembra: "la siembra del", brotación: "la brotación del", ciclo: "el" } as const;

function GradosDia({ sensor, inicio, consulta, hasta, tbase, bajoCubierta }: {
  sensor: SensorAire | null;
  inicio: ReturnType<typeof inicioGrados>;
  consulta: ConsultaAire;
  hasta: string;
  tbase: number;
  bajoCubierta: boolean;
}) {
  const etiqueta = (
    <ConAyuda que="los grados-día" texto={AYUDA.gradosDiaCultivo}>
      <ConIcono que="gradosDia">Grados-día</ConIcono>
    </ConAyuda>
  );
  if (!sensor) return <FilaDato etiqueta={etiqueta}>{bajoCubierta ? "Falta un sensor de clima adentro" : "Sin sensor de clima en el campo"}</FilaDato>;
  if (!inicio) return <FilaDato etiqueta={etiqueta}>Falta la fecha de siembra</FilaDato>;
  if (consulta.cargando && !consulta.datos) return <FilaDato etiqueta={etiqueta}>Leyendo…</FilaDato>;
  if (consulta.error) return <FilaDato etiqueta={etiqueta}>No se pudo leer</FilaDato>;
  const x = acumular(consulta.datos?.dias ?? [], inicio.fecha, hasta, "gdd");
  if (!x.dias) return <FilaDato etiqueta={etiqueta}>Sin mediciones desde el {dm(inicio.fecha)}</FilaDato>;
  // Si el sensor empezó después, se dice desde cuándo se suma de verdad.
  const tarde = x.primero != null && x.primero > sumarDias(inicio.fecha, 3);
  return (
    <>
      <FilaDato etiqueta={etiqueta}>
        <span className="font-medium">{Math.round(x.total)} °C·día</span>
      </FilaDato>
      <Detalle>
        Base {tbase} °C, desde {tarde ? `el ${dm(x.primero!)} (primer dato)` : `${DESDE[inicio.que]} ${dm(inicio.fecha)}`}. Medido en {deDonde(sensor)}
        {cobertura(x)}.
      </Detalle>
    </>
  );
}

function Frio({ sensor, inv, consulta }: { sensor: SensorAire | null; inv: ReturnType<typeof invierno>; consulta: ConsultaAire }) {
  const etiqueta = (
    <ConAyuda que="las horas de frío" texto={AYUDA.frioInvierno}>
      <ConIcono que="horasFrio">Horas de frío</ConIcono>
    </ConAyuda>
  );
  if (!sensor) return <FilaDato etiqueta={etiqueta}>Sin sensor de clima</FilaDato>;
  if (consulta.cargando && !consulta.datos) return <FilaDato etiqueta={etiqueta}>Leyendo…</FilaDato>;
  if (consulta.error) return <FilaDato etiqueta={etiqueta}>No se pudo leer</FilaDato>;
  const x = acumular(consulta.datos?.dias ?? [], inv.desde, inv.hasta, "horas_frio");
  return (
    <>
      <FilaDato etiqueta={etiqueta}>
        {x.dias ? <span className="font-medium">{Math.round(x.total)} h</span> : inv.enCurso ? "Sin mediciones todavía" : `Sin mediciones en ${inv.anio}`}
      </FilaDato>
      <Detalle>
        {x.dias || inv.enCurso
          ? `Desde el 1/5/${inv.anio}. Medido en ${deDonde(sensor)}${cobertura(x)}.`
          : `Se vuelven a contar desde el 1/5/${Number(inv.anio) + 1}.`}
      </Detalle>
    </>
  );
}
