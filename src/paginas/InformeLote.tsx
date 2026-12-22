// Informe del lote por período (D-182): se elige día, semana, mes, campaña o fechas, se ve la hoja A4 y se guarda como
// PDF con Imprimir del navegador. El período va en la dirección, así se puede volver al mismo informe.
import { ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router";

import { CalendarioRango } from "@/componentes/Calendario";
import { HojaInforme } from "@/componentes/HojaInforme";
import { AvisoLectura } from "@/componentes/Lectura";
import { Barra, Contenido } from "@/componentes/Marco";
import { Aviso, Boton, Cargando, Segmento } from "@/componentes/ui";
import { textoDias } from "@/datos/grafico";
import {
  armarInforme, largo, MAX_DIAS, mover, periodoDe, periodoInicial, TIPOS_INFORME, TITULO_INFORME, type Periodo, type TipoInforme,
} from "@/datos/informe";
import { cargarInforme } from "@/datos/informeCarga";
import { fechaArgHoy } from "@/datos/riego";
import { useConsulta } from "@/datos/useConsulta";
import { detalleCampo } from "@/datos/campos";
import { VIGENCIA } from "@/datos/cache";

const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** El período de la dirección (?tipo=semana&fecha=… o ?tipo=fechas&desde=…&hasta=…); si no sirve, la última semana. */
function leerPeriodo(q: URLSearchParams, hoy: string, mes: number): Periodo {
  const tipo = q.get("tipo") as TipoInforme | null;
  const [fecha, desde, hasta] = [q.get("fecha"), q.get("desde"), q.get("hasta")];
  if (tipo === "fechas" && desde && hasta && ES_FECHA.test(desde) && ES_FECHA.test(hasta) && desde <= hasta && desde <= hoy) return { tipo, desde, hasta };
  const t = tipo === "dia" || tipo === "mes" || tipo === "campana" ? tipo : "semana";
  return fecha && ES_FECHA.test(fecha) && fecha <= hoy ? periodoDe(t, fecha, mes) : periodoInicial(t, hoy, mes);
}

/** Espera la imagen satelital: si se imprime antes, sale el cuadro gris. Con mala señal sigue igual a los 10 segundos. */
async function imagenesListas() {
  const urls = [...document.querySelectorAll<SVGImageElement>(".hoja image")].map((x) => x.href.baseVal);
  const carga = Promise.all(urls.map((u) => {
    const i = new Image();
    i.src = u;
    return i.decode().catch(() => {});
  }));
  await Promise.race([carga, new Promise((r) => setTimeout(r, 10_000))]);
}

export function InformeLote() {
  const { campo = "", id = "" } = useParams();
  const [q, setQ] = useSearchParams();
  const [conAutor, setConAutor] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const [calendario, setCalendario] = useState(false);
  const hoy = fechaArgHoy();
  // El mes en que empieza la campaña es del campo: hace falta antes de elegir el período.
  const k = useConsulta(useCallback(() => detalleCampo(campo), [campo]), `campo:${campo}:informe`, VIGENCIA.listas);
  const mes = k.datos?.campo?.season_start_month ?? 7;
  const { tipo, desde, hasta } = leerPeriodo(q, hoy, mes);
  const p = useMemo<Periodo>(() => ({ tipo, desde, hasta }), [tipo, desde, hasta]);
  const listo = !k.cargando;
  const largoDemas = largo(p) > MAX_DIAS;

  const c = useConsulta(
    useCallback(async () => (listo && !largoDemas ? cargarInforme(campo, id, p) : { crudo: null, campo: null, error: null }), [campo, id, p, listo, largoDemas]),
  );
  const crudo = c.cambiando ? null : (c.datos?.crudo ?? null);
  const informe = useMemo(() => (crudo ? armarInforme(crudo) : null), [crudo]);
  const lugar = k.datos?.campo;
  const nombre = (lugar?.plots.find((x) => x.id === id) ?? lugar?.ended_plots.find((x) => x.id === id))?.name ?? "Lote";

  // El navegador propone el título de la página como nombre del PDF.
  useEffect(() => {
    if (!informe) return;
    const antes = document.title;
    document.title = `${TITULO_INFORME[tipo]} ${nombre} ${desde}${desde === hasta ? "" : ` a ${hasta}`}`;
    return () => {
      document.title = antes;
    };
  }, [informe, nombre, tipo, desde, hasta]);

  const ir = (x: Periodo) =>
    setQ(x.tipo === "fechas" ? { tipo: x.tipo, desde: x.desde, hasta: x.hasta } : { tipo: x.tipo, fecha: x.desde }, { replace: true });
  const siguiente = mover(p, 1, mes);
  const imprimir = async () => {
    setPreparando(true);
    await imagenesListas();
    setPreparando(false);
    window.print();
  };

  return (
    <>
      <Barra
        migas={[
          { texto: "Campos", a: "/campos" },
          { texto: lugar?.name ?? "Campo", a: `/campo/${campo}` },
          { texto: nombre, a: `/campo/${campo}/lote/${id}` },
          { texto: "Informe" },
        ]}
      >
        <Boton icono={Printer} disabled={!informe || preparando} onClick={() => void imprimir()}>
          {preparando ? "Cargando las imágenes…" : "Guardar PDF o imprimir"}
        </Boton>
      </Barra>
      <Contenido ancho={860}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
          <div className="relative">
            <Segmento
              etiqueta="Período del informe"
              opciones={TIPOS_INFORME}
              valor={tipo}
              alCambiar={(t) => (t === "fechas" ? setCalendario((a) => !a) : (setCalendario(false), ir(periodoInicial(t, hoy, mes))))}
            />
            {calendario ? (
              <div className="absolute left-0 top-[calc(100%+6px)] z-30">
                <CalendarioRango
                  valor={{ desde, hasta: hasta > hoy ? hoy : hasta }}
                  maximo={hoy}
                  alCerrar={() => setCalendario(false)}
                  alAplicar={(d) => {
                    setCalendario(false);
                    ir({ tipo: "fechas", ...d });
                  }}
                />
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-1 text-[13px] text-texto-2">
            <Flecha etiqueta="Período anterior" onClick={() => ir(mover(p, -1, mes))}><ChevronLeft size={16} aria-hidden /></Flecha>
            <span className="min-w-[170px] text-center tabular-nums">{textoDias(p)}</span>
            <Flecha etiqueta="Período siguiente" disabled={siguiente.desde > hoy} onClick={() => ir(siguiente)}><ChevronRight size={16} aria-hidden /></Flecha>
          </div>
          <label className="flex items-center gap-2 text-[13px] text-texto-2">
            <input type="checkbox" checked={conAutor} onChange={(e) => setConAutor(e.target.checked)} />
            Mostrar quién cargó cada registro
          </label>
        </div>
        {largoDemas ? <Aviso tipo="aviso" mensaje={`El informe va hasta ${MAX_DIAS} días. Elegí un período más corto.`} /> : null}
        <div className="print:hidden"><AvisoLectura consultas={[k, c]} /></div>
        {!informe && !c.error && !k.error && !largoDemas ? <Cargando texto="Armando el informe…" /> : null}
        {informe && crudo ? <HojaInforme informe={informe} crudo={crudo} conAutor={conAutor} /> : null}
      </Contenido>
    </>
  );
}

function Flecha({ etiqueta, children, ...resto }: { etiqueta: string; children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={etiqueta} title={etiqueta} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white hover:text-tinta disabled:opacity-35" {...resto}>
      {children}
    </button>
  );
}
