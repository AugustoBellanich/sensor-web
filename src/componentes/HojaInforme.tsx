// La hoja A4 del informe del lote, con el formato de los documentos del proyecto (logos, secciones numeradas,
// sondas con su color). El estilo va acá y no en estilos.css: @page rige para todo el documento, así que solo
// tiene que existir mientras el informe está en pantalla.
import { useMemo, type ReactNode } from "react";

import { GraficoAgua, GraficoAguaUtil, GraficoClima, GraficoSuelo } from "@/componentes/InformeGraficos";
import { MapaInforme } from "@/componentes/MapaInforme";
import { fechaHora } from "@/datos/fechas";
import {
  agrupar, conSigno, horasPorPunto, MAX_DIAS_POR_HORA, nombreSonda, num, VERSION_INFORME, type Crudo, type GrupoAire, type Informe,
} from "@/datos/informe";
import { eje } from "@/datos/informeEjes";
import { fichaCampo } from "@/datos/informeLugar";
import { desdeGeoJson, type Punto } from "@/datos/geo";
import { FONDO_FIJO } from "@/datos/mapaFijo";
import { COLOR_SONDA } from "@/datos/sondas";

const UNIDAD = { hv: "Humedad volumétrica (%)", hg: "Humedad gravimétrica (%)", mv: "Señal de la sonda (mV; más mV, más seco)" } as const;

export function HojaInforme({ informe: i, crudo, conAutor }: { informe: Informe; crudo: Crudo; conAutor: boolean }) {
  const horas = horasPorPunto(i.dias);
  const conFina = horas > 1 && i.dias <= MAX_DIAS_POR_HORA;
  const cadaCuanto = horas === 1 ? "por hora" : horas === 24 ? "por día" : `de ${horas} horas`;
  const fina = (id: string, unidad: "hv" | "hg" | "mv") =>
    horas > 1 && i.dias <= MAX_DIAS_POR_HORA ? agrupar(crudo.suelo.find((s) => s.id === id)!.serie, unidad, 1, i.periodo.desde) : [];
  // Los sitios de la misma unidad comparten el eje: así se comparan de un vistazo.
  const rango = (u: "hv" | "hg" | "mv") =>
    eje(i.suelo.filter((s) => s.unidad === u).flatMap((s) => [...s.tramos, ...fina(s.id, s.unidad)].flatMap((t) => t.v.filter((v): v is number => v != null))), u === "mv" ? 40 : 8);
  const conAgua = i.suelo.filter((s) => s.aguaUtil);
  const conTemp = i.suelo.some((s) => s.temp);
  // Si todos los puntos miden a las mismas profundidades, van en el encabezado; si no, en cada celda.
  const comunes = [0, 1, 2].every((k) => new Set(i.suelo.map((s) => s.sondas[k]!.profundidad)).size === 1);
  // Con el mismo número que en la imagen.
  const punto = (nombre: string) => {
    const k = i.marcas.findIndex((m) => m.nombre === nombre);
    return k < 0 ? nombre : `${k + 1}. ${nombre}`;
  };
  const conOtros = i.capas.some((x) => x.otros);
  const unidades = [...new Set(i.suelo.map((s) => s.unidad))];
  const cultivo = crudo.lote.cultivo ?? null;
  const mapas = useMemo(() => encuadres(crudo, i), [crudo, i]);
  const lugar = crudo.lugar;
  let n = 0;

  return (
    <div className="hoja-caja tema-claro">
      <style>{CSS}</style>
      <article className="hoja">
        <header>
          <div className="logos">
            <img className="inta" src="/branding/inta-horizontal.png" alt="INTA" />
            <span className="sep" />
            <img className="sensor" src="/branding/isologotipo.svg" alt="SENSOR" />
          </div>
          <div className="meta">
            <b>Laboratorio AGTECH</b>
            <br />
            INTA EEA Catamarca
            <br />
            Generado el {fechaHora(crudo.ahora)}
          </div>
        </header>

        <div className="titulo">
          <div className="kicker">{i.titulo}</div>
          <h1>{[crudo.lote.nombre, cultivo].filter(Boolean).join(" · ")}</h1>
          <p className="bajada">
            {i.textoPeriodo}. {crudo.campo.nombre}. {i.enCurso}
          </p>
        </div>

        {lugar ? (
          <Seccion n={++n} titulo="El establecimiento" sub="Como está hoy">
            <div className="dos">
              {mapas.campo.length ? (
                <div>
                  <MapaInforme fondo="relieve" ancho={300} alto={240} encuadre={mapas.campo} perimetro={lugar.boundary} lotes={mapas.lotes} lote={i.forma?.boundary} nombre={crudo.lote.nombre}
                    etiqueta={`Mapa de relieve de ${lugar.name} con el lote ${crudo.lote.nombre} marcado`} />
                  <p className="leyenda">
                    {i.forma ? <span><i />{`Lote ${crudo.lote.nombre}`}</span> : null}
                    <span>Relieve: {FONDO_FIJO.relieve.credito}.</span>
                  </p>
                </div>
              ) : <p className="nada">Sin perímetro ni lotes dibujados.</p>}
              <Ficha filas={fichaCampo(lugar)} />
            </div>
          </Seccion>
        ) : null}

        <Seccion n={++n} titulo={`El lote ${crudo.lote.nombre}`} sub="Como estaba en el período">
          <div className="dos">
            {mapas.lote.length ? (
              <div>
                <MapaInforme fondo="imagen" ancho={300} alto={256} encuadre={mapas.lote} minimoM={170} lote={i.forma?.boundary} marcas={i.marcas.map((m, k) => ({ ...m, texto: String(k + 1) }))}
                  etiqueta={`Imagen satelital del lote ${crudo.lote.nombre} con los puntos donde se mide`} />
                <p className="leyenda">
                  {i.marcas.length ? `Se mide en: ${i.marcas.map((m) => punto(m.nombre)).join("; ")}. ` : ""}Imagen de referencia, no del período: {FONDO_FIJO.imagen.credito}.
                </p>
              </div>
            ) : <p className="nada">Sin forma dibujada.</p>}
            <Ficha filas={i.lote} />
          </div>
          <Ficha filas={i.loteDetalle} />
          <p className="rotulo suelo"><b>Suelo del lote</b></p>
          {i.capas.length ? (
            <table className={i.capas.length <= 8 ? "junta" : ""}>
              <thead><tr><th>Punto</th><th>Profundidad</th><th>Textura</th><th>Densidad aparente</th>{conOtros ? <th>Otros análisis</th> : null}</tr></thead>
              <tbody>
                {i.capas.map((x, k) => (
                  <tr key={k}>
                    <td className="fijo">{i.capas[k - 1]?.punto === x.punto ? "" : punto(x.punto)}</td><td className="fijo">{x.capa}</td><td>{x.textura}</td><td className="fijo">{x.densidad}</td>
                    {conOtros ? <td>{x.otros}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <p className="cuerpo pie">
            {i.capas.length ? "" : "Sin descripción del suelo cargada. "}Marchitez y capacidad de campo: {i.niveles ? `${i.niveles} de humedad` : "sin cargar"}.
          </p>
        </Seccion>

        <Seccion n={++n} titulo="Resumen del período" sub={i.textoPeriodo}>
          <div className="sangria">
          <div className="cifras">
            {i.cifras.map((c) => (
              <div key={c.titulo}>
                <p className="v">{c.valor}{c.valor === "—" ? null : <small> {c.unidad}</small>}</p>
                <p>{c.titulo}</p>
                <p className="d">{c.detalle}</p>
              </div>
            ))}
          </div>
          {i.frases.length ? (
            <ul className="frases">
              {i.frases.map((f) => <li key={f.titulo}><b>{f.titulo}:</b> {f.texto}</li>)}
            </ul>
          ) : null}
          </div>
        </Seccion>

        <Seccion n={++n} titulo="Riegos, lluvias y manejo" sub={i.textoAgua}>
          {i.aguaDias.length && i.dias > 1 ? (
            <figure>
              <figcaption className="rotulo"><b>Milímetros brutos por día</b></figcaption>
              <GraficoAgua dias={i.aguaDias} periodo={i.periodo} />
            </figure>
          ) : null}
          {i.manejo.length ? (
            <table>
              <thead><tr><th>Fecha</th><th>Registro</th><th>Detalle</th>{conAutor ? <th>Cargó</th> : null}</tr></thead>
              <tbody>
                {i.manejo.map((m) => (
                  <tr key={m.id}><td className="fijo">{m.cuando}</td><td>{m.tipo}</td><td>{m.detalle}</td>{conAutor ? <td>{m.cargo ?? "—"}</td> : null}</tr>
                ))}
              </tbody>
            </table>
          ) : <p className="nada">Sin riegos, lluvias, aplicaciones ni labores cargados en el período.</p>}
          {i.revisar ? <div className="nota"><b>A revisar:</b> {i.revisar}</div> : null}
        </Seccion>

        <Seccion n={++n} titulo="Agua en el suelo" sub={i.suelo.length ? `${i.suelo.length} ${i.suelo.length === 1 ? "punto" : "puntos"} del lote` : ""}>
          {!i.suelo.length ? <p className="nada">Sin datos de suelo en el período.</p> : (
            <>
              <p className="cuerpo">
                {unidades.map((u) => UNIDAD[u]).join(" y ")}. {conFina ? `Línea gruesa: promedios ${cadaCuanto}. Línea fina: cada hora.` : `Promedios ${cadaCuanto}.`}
              </p>
              {i.suelo.map((s) => (
                <figure key={s.id}>
                  <figcaption className="rotulo"><b>{punto(s.nombre)}</b></figcaption>
                  <GraficoSuelo sitio={s} fina={fina(s.id, s.unidad)} periodo={i.periodo} rango={rango(s.unidad)} horas={horas} />
                  {s.aguaUtil && i.dias > 1 ? (
                    <>
                      <p className="rotulo">Agua útil de cada día</p>
                      <GraficoAguaUtil serie={s.aguaUtil.serie} umbral={crudo.lote.umbral} periodo={i.periodo} nombre={s.nombre} />
                    </>
                  ) : null}
                </figure>
              ))}
              <table className={i.suelo.length <= 8 ? "junta" : ""}>
                <thead>
                  <tr>
                    <th>Punto</th>
                    {[0, 1, 2].map((k) => (
                      <th key={k} className="r"><span className="punto" style={{ background: COLOR_SONDA[k] }} />{comunes ? nombreSonda(i.suelo[0]!.sondas[k]!) : `Profundidad ${k + 1}`}</th>
                    ))}
                    {conAgua.length ? <><th className="r">Agua útil</th><th className="r">Días bajo el umbral</th></> : null}
                    {conTemp ? <th className="r">Temp. del suelo</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {i.suelo.map((s) => {
                    const d = s.unidad === "mv" ? 0 : 1;
                    const a = s.aguaUtil;
                    return (
                      <tr key={s.id}>
                        <td>{punto(s.nombre)}</td>
                        {s.sondas.map((x) => (
                          <td key={x.indice} className="r">
                            {num(x.media, d)}{x.media != null && s.unidad === "mv" ? " mV" : ""}{x.cambio == null ? "" : ` (${conSigno(x.cambio, d)})`}{comunes || x.profundidad == null ? "" : ` a ${x.profundidad} cm`}
                          </td>
                        ))}
                        {conAgua.length ? (
                          <>
                            <td className="r">{a ? `${num(a.media, 0)} %${a.capas < 3 ? ` (${a.capas} de 3 profundidades)` : ""}` : "—"}</td>
                            <td className="r">{a?.bajoUmbral == null ? "—" : `${a.bajoUmbral} de ${a.dias}`}</td>
                          </>
                        ) : null}
                        {conTemp ? <td className="r">{s.temp ? `${num(s.temp.media)} °C` : "—"}</td> : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="cuerpo pie">Humedad media y, entre paréntesis, cuánto cambió entre el comienzo y el final del período.</p>
            </>
          )}
        </Seccion>

        <Seccion n={++n} titulo="Clima" sub={crudo.clima && i.climaDe ? (crudo.clima.metros == null ? "Del lote" : "Del campo") : ""}>
          {i.climaDe ? (
            <>
              <p className="cuerpo">{i.climaDe}</p>
              <figure><GraficoClima horas={crudo.clima?.horas ?? []} dias={i.aireGrafico} periodo={i.periodo} /></figure>
              <TablaAire filas={i.aire} total={i.totalAire} porMes={i.dias > 31} />
            </>
          ) : <p className="nada">{i.sinClima}</p>}
        </Seccion>

        <Seccion n={++n} titulo="Sobre estos datos" sub="Método">
          <ul className="frases chico">
            {i.equipos.length ? (
              <li><b>Mediciones:</b> {i.equipos.map((e) => `${e.equipo}: ${e.horas} h con datos${e.calculo ? `, ${e.calculo}` : ""}.`).join(" ")} No cuentan los cortes de más de 3 horas.</li>
            ) : null}
            {i.suelo.length ? (
              <>
                <li><b>Curva estándar o provisional:</b> muestra bien los cambios; el valor absoluto puede diferir hasta calibrar en ese suelo.</li>
                <li><b>Cambio de humedad:</b> la media {i.dias === 1 ? "de las últimas 3 horas menos la de las primeras 3" : "del último día con datos menos la del primero"}.</li>
              </>
            ) : null}
            {conAgua.length ? <li><b>Agua útil:</b> 0 % en marchitez y 100 % en capacidad de campo, con lo cargado hoy. La del lote promedia sus puntos.</li> : null}
            {i.climaDe ? (
              <>
                <li><b>Temperatura del aire:</b> con sol fuerte y poco viento, la máxima medida puede quedar por encima de la real.</li>
                <li><b>Horas de frío:</b> a 7,2 °C o menos. <b>Grados-día:</b> por día, media de la máxima y la mínima menos 10 °C, sin bajar de cero.</li>
              </>
            ) : null}
            {i.suelo.length ? (
              <li><b>Subidas sin registro:</b> {i.revisaSubidas ? "solo se avisan las que se mantienen entre 6 y 12 horas después." : "se revisan en informes de hasta 62 días."}</li>
            ) : null}
            <li>
              <b>Versión:</b> informe de lote v{VERSION_INFORME}, con los datos cargados hasta el {fechaHora(crudo.ahora)}. Si después llega o se corrige un dato, otro informe del mismo período puede dar valores distintos.
            </li>
          </ul>
        </Seccion>
        <p className="cierre">Generado automáticamente por la plataforma SENSOR. No es un informe técnico ni un certificado del INTA.</p>
      </article>
    </div>
  );
}

function Ficha({ filas }: { filas: { etiqueta: string; valor: string }[] }) {
  return <table className="ficha"><tbody>{filas.map((d) => <tr key={d.etiqueta}><td>{d.etiqueta}</td><td>{d.valor}</td></tr>)}</tbody></table>;
}

/** Qué muestra cada mapa: el perímetro del campo (o, si no tiene, sus lotes) y el lote con lo que lo rodea. */
function encuadres(c: Crudo, i: Informe) {
  const lotes = (c.lugar?.plots ?? []).filter((p) => p.boundary && p.name !== c.lote.nombre).map((p) => p.boundary!);
  const propio = desdeGeoJson(i.forma?.boundary);
  const borde = desdeGeoJson(c.lugar?.boundary);
  const campo: Punto[] = borde.length ? [...borde, ...propio] : [...lotes.flatMap((l) => desdeGeoJson(l)), ...propio];
  return { campo, lotes, lote: propio };
}

function Seccion({ n, titulo, sub, children }: { n: number; titulo: string; sub: string; children: ReactNode }) {
  return (
    <section>
      <div className="cabeza"><span className="num">{n}</span><h2>{titulo}</h2><span className="sub">{sub}</span></div>
      {children}
    </section>
  );
}

function TablaAire({ filas, total, porMes }: { filas: GrupoAire[]; total: GrupoAire | null; porMes: boolean }) {
  const celdas = (g: GrupoAire) => [
    num(g.tmin), num(g.tmed), num(g.tmax), g.hmin == null ? "—" : `${num(g.hmin, 0)}–${num(g.hmax, 0)}`, num(g.dpv, 2), num(g.calor), num(g.frio), num(g.gdd),
  ].map((v, k) => <td key={k} className="r">{v}</td>);
  return (
    <table className="aire">
      <thead>
        <tr><th>{porMes ? "Mes" : "Día"}</th>{["Mín. °C", "Media °C", "Máx. °C", "HR %", "DPV kPa", "h ≥ 30 °C", "h de frío", "Grados-día"].map((t) => <th key={t} className="r">{t}</th>)}</tr>
      </thead>
      <tbody>
        {filas.map((g) => <tr key={g.clave}><td className="fijo">{g.texto}</td>{celdas(g)}</tr>)}
        {total && filas.length > 1 ? <tr className="total"><td>Período</td>{celdas(total)}</tr> : null}
      </tbody>
    </table>
  );
}

const CSS = `
@page { size: A4; margin: 16mm 17mm;
  @bottom-left { content: "PROYECTO SENSOR · Laboratorio AGTECH · INTA EEA Catamarca"; font: 7.5pt Inter, Arial, sans-serif; color: #94a3b8; }
  @bottom-right { content: "Pág. " counter(page) " de " counter(pages); font: 7.5pt Inter, Arial, sans-serif; color: #94a3b8; }
}
.hoja-caja { overflow-x: auto; }
.hoja { width: 210mm; margin: 0 auto; padding: 16mm 17mm; background: #fff; box-shadow: var(--shadow-tarjeta); box-sizing: border-box;
  font-family: Inter, Arial, sans-serif; font-size: 10pt; line-height: 1.5; color: #1e293b; }
@media print { html, body { background: #fff; } .hoja-caja { overflow: visible; } .hoja { width: auto; padding: 0; box-shadow: none; } .hoja * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
.hoja p, .hoja h1, .hoja h2, .hoja ul { margin: 0; }
.hoja header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 7mm; border-bottom: 1px solid #e2e8f0; }
.hoja .logos { display: flex; align-items: center; gap: 5mm; }
.hoja .logos .inta { height: 11mm; } .hoja .logos .sensor { height: 10mm; } .hoja .logos .sep { width: 1px; height: 11mm; background: #cbd5e1; }
.hoja .meta { text-align: right; font-size: 8pt; line-height: 1.6; color: #64748b; } .hoja .meta b { color: #0f172a; font-weight: 600; }
.hoja .titulo { margin-top: 7mm; }
.hoja .kicker { font-size: 8pt; letter-spacing: .14em; text-transform: uppercase; color: #0284c7; font-weight: 600; }
.hoja h1 { font-size: 22pt; line-height: 1.2; font-weight: 700; color: #0f172a; margin: 1.5mm 0 2.5mm; letter-spacing: -.01em; }
.hoja .bajada { color: #475569; font-size: 10.5pt; }
.hoja .cifras { break-inside: avoid; display: grid; grid-template-columns: repeat(4, 1fr); gap: 5mm; margin: 6mm 0 4mm; padding: 4mm 0; border-top: 1.2px solid #0f172a; border-bottom: 1px solid #e2e8f0; font-size: 8.5pt; }
.hoja .cifras .v { font-size: 18pt; font-weight: 700; color: #0f172a; line-height: 1.15; } .hoja .cifras small { font-size: 9pt; font-weight: 400; color: #475569; } .hoja .cifras .d { font-size: 8pt; color: #64748b; }
.hoja .frases { list-style: disc; padding-left: 5mm; } .hoja .frases li { margin-bottom: 1.2mm; }
.hoja .frases.chico { margin: 3mm 0 0 11.5mm; font-size: 8.5pt; color: #475569; }
.hoja section { margin-top: 7mm; }
.hoja .cabeza { display: flex; align-items: center; gap: 3.5mm; margin-bottom: 3mm; break-after: avoid; break-inside: avoid; }
.hoja .num { width: 8mm; height: 8mm; border-radius: 50%; background: #0f172a; color: #fff; font-weight: 600; display: flex; align-items: center; justify-content: center; flex: none; }
.hoja h2 { font-size: 13pt; font-weight: 650; color: #0f172a; } .hoja .sub { margin-left: auto; font-size: 8.5pt; color: #64748b; }
.hoja .cuerpo { margin: 0 0 2.5mm 11.5mm; break-after: avoid; } .hoja .pie { margin-top: 3mm; font-size: 9pt; color: #475569; break-after: auto; }
.hoja .nada { margin-left: 11.5mm; color: #64748b; }
.hoja .dos { display: grid; grid-template-columns: 78mm 1fr; gap: 6mm; margin-left: 11.5mm; align-items: start; break-inside: avoid; } .hoja .dos table { width: 100%; margin: 0; }
.hoja svg { display: block; width: 100%; height: auto; } .hoja svg text { font: 10.5px Inter, Arial, sans-serif; fill: #64748b; } .hoja svg text.f { fill: #1e293b; } .hoja svg text.b { fill: #fff; font-weight: 700; }
.hoja svg.mapa { border-radius: 2mm; } .hoja svg.mapa text { font-weight: 700; fill: #fff; } .hoja svg.mapa .n { font-size: 10px; } .hoja svg.mapa .r { font-size: 10.5px; paint-order: stroke; stroke: #0f172a; stroke-opacity: .75; stroke-width: 2.6px; stroke-linejoin: round; }
.hoja svg.relieve .r { fill: #0f172a; stroke: #fff; stroke-opacity: .9; } .hoja svg.relieve .l { font-size: 13px; fill: #dc2626; stroke-width: 3.4px; }
.hoja .leyenda { display: flex; flex-wrap: wrap; gap: 0 4mm; margin-top: 1.2mm; font-size: 7.5pt; color: #64748b; } .hoja .leyenda i { display: inline-block; width: 2.2mm; height: 2.2mm; border-radius: .4mm; margin-right: 1.3mm; background: #dc2626; } 
.hoja .junta { break-inside: avoid; } .hoja .aire tr.total, .hoja .aire tr:nth-last-child(2) { break-before: avoid; } .hoja .sangria { margin-left: 11.5mm; } .hoja .sangria .cifras { margin-top: 0; }
.hoja .rotulo { font-size: 8.5pt; color: #475569; margin: 1.5mm 0 .8mm; } .hoja .rotulo b { color: #0f172a; } .hoja .rotulo.suelo { margin: 4mm 0 2mm 11.5mm; font-size: 9.5pt; break-after: avoid; }
.hoja figure { margin: 0 0 3mm 11.5mm; }
.hoja figure, .hoja svg, .hoja tr, .hoja .nota { break-inside: avoid; }
.hoja table { border-collapse: collapse; width: calc(100% - 11.5mm); margin: 0 0 3mm 11.5mm; font-size: 8.5pt; font-variant-numeric: tabular-nums; }
.hoja thead { display: table-header-group; }
.hoja th { text-align: left; font-size: 7.5pt; letter-spacing: .06em; text-transform: uppercase; color: #64748b; font-weight: 600; padding: 0 3mm 2mm 0; border-bottom: 1.2px solid #0f172a; vertical-align: bottom; }
.hoja td { padding: 1.3mm 3mm 1.3mm 0; border-bottom: 1px solid #e2e8f0; vertical-align: top; } .hoja .r { text-align: right; } .hoja .fijo { white-space: nowrap; }
.hoja .aire th { text-transform: none; letter-spacing: 0; } .hoja .total td { font-weight: 600; color: #0f172a; }
.hoja .ficha td:first-child { color: #64748b; width: 24mm; } .hoja .dos .ficha tr:first-child td { padding-top: 0; } .hoja .dos + .ficha { margin-top: 2mm; }
.hoja .punto { display: inline-block; width: 2.4mm; height: 2.4mm; border-radius: 50%; margin-right: 2mm; }
.hoja .nota { margin: 3mm 0 0 11.5mm; border: 1px solid #fcd34d; border-left: 3px solid #b45309; border-radius: 2mm; padding: 2.5mm 4mm; font-size: 9pt; color: #78350f; } .hoja .nota b { color: #b45309; }
.hoja .cierre { break-before: avoid; margin-top: 4mm; padding-top: 2.5mm; border-top: 1px solid #e2e8f0; font-size: 8pt; color: #64748b; }
`;
