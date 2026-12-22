// La hoja A4 del informe del lote, con el formato de los documentos del proyecto (logos, secciones numeradas,
// sondas con su color). El estilo va acá y no en estilos.css: @page rige para todo el documento, así que solo
// tiene que existir mientras el informe está en pantalla.
import type { ReactNode } from "react";

import { Croquis, GraficoAire, GraficoHoras, GraficoSuelo } from "@/componentes/InformeGraficos";
import { fechaHora } from "@/datos/fechas";
import {
  conSigno, horasPorPunto, num, VERSION_INFORME, type Crudo, type GrupoAire, type Informe,
} from "@/datos/informe";
import { eje, nombreSonda } from "@/datos/informeEjes";
import { COLOR_SONDA } from "@/datos/sondas";
import { textoHa } from "@/datos/campos";

const UNIDAD = { hv: "Humedad volumétrica (%)", hg: "Humedad gravimétrica (%)", mv: "Señal de la sonda (mV; más mV, más seco)" } as const;

export function HojaInforme({ informe: i, crudo, conAutor }: { informe: Informe; crudo: Crudo; conAutor: boolean }) {
  const horas = horasPorPunto(i.dias);
  const cadaCuanto = horas === 1 ? "por hora" : horas === 24 ? "por día" : `de ${horas} horas`;
  // Los sitios de la misma unidad comparten el eje: así se comparan de un vistazo.
  const rango = (u: "hv" | "hg" | "mv") =>
    eje(i.suelo.filter((s) => s.unidad === u).flatMap((s) => s.tramos.flatMap((t) => t.v.filter((v): v is number => v != null))), u === "mv" ? 40 : 8);
  const conAgua = i.suelo.filter((s) => s.aguaUtil);
  const sucesos = i.agua.length <= 12
    ? crudo.agua.filter((e) => i.agua.some((x) => x.id === e.id)).map((e) => ({ t: Date.parse(e.started_at), letra: e.kind === "riego" ? "R" : "L" }))
    : [];
  const unidades = [...new Set(i.suelo.map((s) => s.unidad))];
  const cultivo = crudo.lote.cultivo ?? null;
  const fuenteUnDia = i.dias === 1 ? (crudo.clima?.horas ?? []) : [];
  let n = 0;

  return (
    <div className="hoja-caja">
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
            {i.textoPeriodo}. Campo {crudo.campo.nombre}
            {i.forma ? `, ${textoHa(i.forma.area_ha)}` : ""}. {i.enCurso}
          </p>
        </div>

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

        <Seccion n={++n} titulo="El lote" sub="Como estaba en el período">
          <div className="dos">
            {i.forma ? <Croquis forma={i.forma} marcas={i.marcas} /> : <p className="nada">Sin forma dibujada.</p>}
            <table className="ficha">
              <tbody>
                {i.lote.map((d) => <tr key={d.etiqueta}><td>{d.etiqueta}</td><td>{d.valor}</td></tr>)}
                <tr><td>Sitios</td><td>{i.marcas.length ? i.marcas.map((m, k) => `${k + 1}. ${m.nombre}`).join("; ") : "Ninguno"}</td></tr>
              </tbody>
            </table>
          </div>
        </Seccion>

        <Seccion n={++n} titulo="Suelo" sub={i.suelo.length ? `${i.suelo.length} ${i.suelo.length === 1 ? "sitio" : "sitios"} del lote` : ""}>
          {!i.suelo.length ? <p className="nada">Sin datos de suelo en el período.</p> : (
            <>
              <p className="cuerpo">
                {unidades.map((u) => UNIDAD[u]).join(" y ")}, promedios {cadaCuanto}.{sucesos.length ? " R: riego cargado. L: lluvia cargada." : ""}
              </p>
              <div className={i.suelo.length > 1 ? "figs" : "figs una"}>
                {i.suelo.map((s) => (
                  <figure key={s.id}>
                    <figcaption><b>{s.nombre}</b>{s.equipos.length ? ` · ${s.equipos.join(", ")}` : ""}</figcaption>
                    <GraficoSuelo sitio={s} periodo={i.periodo} rango={rango(s.unidad)} horas={horas} sucesos={sucesos} />
                  </figure>
                ))}
              </div>
              <table>
                <thead><tr><th>Sitio</th><th>Sonda</th><th className="r">Media</th><th className="r">Mínima</th><th className="r">Máxima</th><th className="r">Cambio</th></tr></thead>
                <tbody>
                  {i.suelo.flatMap((s) => s.sondas.map((x) => (
                    <tr key={`${s.id}${x.indice}`}>
                      <td>{x.indice === 1 ? s.nombre : ""}</td>
                      <td><span className="punto" style={{ background: COLOR_SONDA[x.indice - 1] }} />{nombreSonda(x)}</td>
                      {[num(x.media, s.unidad === "mv" ? 0 : 1), num(x.min, s.unidad === "mv" ? 0 : 1), num(x.max, s.unidad === "mv" ? 0 : 1), conSigno(x.cambio, s.unidad === "mv" ? 0 : 1)]
                        .map((v, k) => <td key={k} className="r">{v}</td>)}
                    </tr>
                  )))}
                </tbody>
              </table>
              {conAgua.length ? (
                <table>
                  <thead><tr><th>Agua útil</th><th className="r">Media</th><th className="r">Día más bajo</th><th className="r">Días bajo el umbral{crudo.lote.umbral == null ? "" : ` (${num(crudo.lote.umbral, 0)} %)`}</th></tr></thead>
                  <tbody>
                    {conAgua.map((s) => (
                      <tr key={s.id}>
                        <td>{s.nombre}{s.aguaUtil!.capas < 3 ? ` (${s.aguaUtil!.capas} de 3 profundidades)` : ""}</td>
                        <td className="r">{num(s.aguaUtil!.media, 0)} %</td>
                        <td className="r">{num(s.aguaUtil!.min, 0)} %</td>
                        <td className="r">{s.aguaUtil!.bajoUmbral == null ? "—" : `${s.aguaUtil!.bajoUmbral} de ${s.aguaUtil!.dias}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              {i.suelo.some((s) => s.temp) ? (
                <p className="cuerpo pie">
                  Temperatura del suelo: {i.suelo.filter((s) => s.temp).map((s) => `${s.nombre}, media ${num(s.temp!.media)} °C (${num(s.temp!.min)} a ${num(s.temp!.max)})`).join("; ")}.
                </p>
              ) : null}
            </>
          )}
        </Seccion>

        <Seccion n={++n} titulo="Riegos y lluvias" sub={i.textoAgua}>
          {i.agua.length ? (
            <table>
              <thead><tr><th>Fecha</th><th>Tipo</th><th className="r">Lámina</th><th>Detalle</th>{conAutor ? <th>Cargó</th> : null}</tr></thead>
              <tbody>
                {i.agua.map((a) => (
                  <tr key={a.id}><td className="fijo">{a.cuando}</td><td>{a.tipo}</td><td className="r fijo">{a.mm}</td><td>{a.detalle}</td>{conAutor ? <td>{a.cargo ?? "—"}</td> : null}</tr>
                ))}
              </tbody>
            </table>
          ) : <p className="nada">Sin riegos ni lluvias cargados en el período.</p>}
          {i.revisar ? <div className="nota"><b>A revisar:</b> {i.revisar}</div> : null}
        </Seccion>

        <Seccion n={++n} titulo="Clima" sub={crudo.clima && i.climaDe ? (crudo.clima.metros == null ? "Del lote" : "Del campo") : ""}>
          {i.climaDe ? (
            <>
              <p className="cuerpo">{i.climaDe}{fuenteUnDia.length ? " Temperatura del aire (°C) por hora." : " Barra: de la mínima a la máxima (°C). Línea: media."}</p>
              <div className="ancho">
                {fuenteUnDia.length ? <GraficoHoras horas={fuenteUnDia} periodo={i.periodo} /> : <GraficoAire grupos={i.aireGrafico} />}
              </div>
              <TablaAire filas={i.aire} total={i.totalAire} porMes={i.dias > 31} />
            </>
          ) : <p className="nada">{i.sinClima}</p>}
        </Seccion>

        <Seccion n={++n} titulo="Manejo" sub="Cuaderno del lote">
          {i.manejo.length ? (
            <table>
              <thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th>{conAutor ? <th>Cargó</th> : null}</tr></thead>
              <tbody>
                {i.manejo.map((m) => (
                  <tr key={m.id}><td className="fijo">{m.cuando}</td><td>{m.tipo}</td><td>{m.detalle}</td>{conAutor ? <td>{m.cargo ?? "—"}</td> : null}</tr>
                ))}
              </tbody>
            </table>
          ) : <p className="nada">Sin registros en el cuaderno en el período.</p>}
        </Seccion>

        <Seccion n={++n} titulo="Sobre estos datos" sub="Equipos y método">
          {i.equipos.length ? (
            <table>
              <thead><tr><th>Equipo</th><th>Horas con datos</th><th>Curva de humedad</th></tr></thead>
              <tbody>{i.equipos.map((e) => <tr key={e.equipo}><td className="fijo">{e.equipo}</td><td className="fijo">{e.horas}</td><td>{e.calculo}</td></tr>)}</tbody>
            </table>
          ) : null}
          <ul className="frases chico">
            {i.suelo.length ? (
              <>
                <li><b>Curva estándar o provisional:</b> muestra bien los cambios; el valor absoluto puede diferir del real hasta calibrar cada sonda en su suelo.</li>
                <li><b>Mínima, máxima y cambio de humedad:</b> salen de los promedios {cadaCuanto}. El cambio es la media {i.dias === 1 ? "de las últimas 3 horas menos la de las primeras 3" : "del último día con datos menos la del primero"}.</li>
              </>
            ) : null}
            {conAgua.length ? <li><b>Agua útil:</b> 0 % en marchitez y 100 % en capacidad de campo, con los niveles, las profundidades y el umbral cargados hoy.</li> : null}
            {i.climaDe ? (
              <>
                <li><b>Temperatura del aire:</b> con sol fuerte y poco viento, la máxima dentro del abrigo del sensor puede quedar por encima de la real.</li>
                <li><b>Horas de frío:</b> a 7,2 °C o menos. <b>Grados-día:</b> por día, media de la máxima y la mínima menos 10 °C, sin bajar de cero.</li>
              </>
            ) : null}
            {i.equipos.length ? <li><b>Horas con datos:</b> no cuentan los cortes de más de 3 horas.</li> : null}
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
.hoja p, .hoja h1, .hoja h2, .hoja ul, .hoja figure { margin: 0; }
.hoja header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 7mm; border-bottom: 1px solid #e2e8f0; }
.hoja .logos { display: flex; align-items: center; gap: 5mm; }
.hoja .logos .inta { height: 11mm; } .hoja .logos .sensor { height: 10mm; } .hoja .logos .sep { width: 1px; height: 11mm; background: #cbd5e1; }
.hoja .meta { text-align: right; font-size: 8pt; line-height: 1.6; color: #64748b; } .hoja .meta b { color: #0f172a; font-weight: 600; }
.hoja .titulo { margin-top: 7mm; }
.hoja .kicker { font-size: 8pt; letter-spacing: .14em; text-transform: uppercase; color: #0284c7; font-weight: 600; }
.hoja h1 { font-size: 22pt; line-height: 1.2; font-weight: 700; color: #0f172a; margin: 1.5mm 0 2.5mm; letter-spacing: -.01em; }
.hoja .bajada { color: #475569; font-size: 10.5pt; }
.hoja .cifras { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5mm; margin: 6mm 0 4mm; padding: 4mm 0; border-top: 1.2px solid #0f172a; border-bottom: 1px solid #e2e8f0; font-size: 8.5pt; }
.hoja .cifras .v { font-size: 18pt; font-weight: 700; color: #0f172a; line-height: 1.15; } .hoja .cifras small { font-size: 9pt; font-weight: 400; color: #475569; } .hoja .cifras .d { font-size: 8pt; color: #64748b; }
.hoja .frases { list-style: disc; padding-left: 5mm; } .hoja .frases li { margin-bottom: 1.2mm; }
.hoja .frases.chico { margin: 3mm 0 0 11.5mm; font-size: 8.5pt; color: #475569; }
.hoja section { margin-top: 7mm; }
.hoja .cabeza { display: flex; align-items: center; gap: 3.5mm; margin-bottom: 3mm; break-after: avoid; break-inside: avoid; }
.hoja .num { width: 8mm; height: 8mm; border-radius: 50%; background: #0f172a; color: #fff; font-weight: 600; display: flex; align-items: center; justify-content: center; flex: none; }
.hoja h2 { font-size: 13pt; font-weight: 650; color: #0f172a; } .hoja .sub { margin-left: auto; font-size: 8.5pt; color: #64748b; }
.hoja .cuerpo { margin: 0 0 2.5mm 11.5mm; break-after: avoid; } .hoja .pie { margin-top: 3mm; font-size: 9pt; color: #475569; break-after: auto; }
.hoja .nada { margin-left: 11.5mm; color: #64748b; }
.hoja .dos { display: grid; grid-template-columns: 52mm 1fr; gap: 6mm; margin-left: 11.5mm; align-items: center; break-inside: avoid; } .hoja .dos table { width: 100%; margin: 0; }
.hoja svg { display: block; width: 100%; height: auto; } .hoja svg text { font: 9px Inter, Arial, sans-serif; fill: #64748b; } .hoja svg text.f { fill: #1e293b; }
.hoja .croquis { max-height: 62mm; } .hoja svg text.c { font-size: 6px; fill: #1e293b; } .hoja svg text.n { font-size: 5.5px; font-weight: 700; fill: #fff; }
.hoja .figs { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 5mm; margin: 0 0 3mm 11.5mm; } .hoja .figs.una { grid-template-columns: 110mm; }
.hoja figure, .hoja svg, .hoja tr, .hoja .nota { break-inside: avoid; } .hoja figcaption { font-size: 8.5pt; color: #475569; margin-bottom: 1mm; }
.hoja .ancho { margin: 0 0 3mm 11.5mm; }
.hoja table { border-collapse: collapse; width: calc(100% - 11.5mm); margin: 0 0 3mm 11.5mm; font-size: 8.5pt; font-variant-numeric: tabular-nums; }
.hoja thead { display: table-header-group; }
.hoja th { text-align: left; font-size: 7.5pt; letter-spacing: .06em; text-transform: uppercase; color: #64748b; font-weight: 600; padding: 0 3mm 2mm 0; border-bottom: 1.2px solid #0f172a; vertical-align: bottom; }
.hoja td { padding: 1.3mm 3mm 1.3mm 0; border-bottom: 1px solid #e2e8f0; vertical-align: top; } .hoja .r { text-align: right; } .hoja .fijo { white-space: nowrap; }
.hoja .aire th { text-transform: none; letter-spacing: 0; } .hoja .total td { font-weight: 600; color: #0f172a; }
.hoja .ficha td:first-child { color: #64748b; width: 28mm; }
.hoja .punto { display: inline-block; width: 2.4mm; height: 2.4mm; border-radius: 50%; margin-right: 2mm; }
.hoja .nota { margin: 3mm 0 0 11.5mm; border: 1px solid #fcd34d; border-left: 3px solid #b45309; border-radius: 2mm; padding: 2.5mm 4mm; font-size: 9pt; color: #78350f; } .hoja .nota b { color: #b45309; }
.hoja .cierre { margin-top: 6mm; padding-top: 3mm; border-top: 1px solid #e2e8f0; font-size: 8pt; color: #64748b; }
`;
