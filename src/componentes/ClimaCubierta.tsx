// Clima bajo cubierta (D-150, D-153): en un sitio con C01 dentro de un lote cubierto, las horas del
// período con humedad alta (y la racha más larga, riesgo de condensación), temperatura
// alta y DPV fuera de rango. Los umbrales son de bibliografía y los ajusta el laboratorio; la base
// los aplica (site_cover_daily) y los devuelve con cada día, para decir con qué valores se contó.
import { useCallback } from "react";

import { ICONO_CUBIERTA } from "@/componentes/IconoCubierta";
import { Aviso, FilaDato, Tarjeta } from "@/componentes/ui";
import { VIGENCIA } from "@/datos/cache";
import { climaCubierta, NOMBRE_TIPO_CUBIERTA, resumenCubierta, sitiosBajoCubierta } from "@/datos/cubierta";
import { fechaHoraArg } from "@/datos/grafico";
import { useConsulta } from "@/datos/useConsulta";

const diaArg = (t: number) => fechaHoraArg(t).slice(0, 10);
const MAX_DIAS = 400;
const h = (v: number) => `${v.toLocaleString("es-AR", { maximumFractionDigits: v < 10 ? 1 : 0 })} h`;
const kpa = (v: number) => v.toLocaleString("es-AR", { maximumFractionDigits: 2 });

export function ClimaCubierta({ sitio, desde, hasta }: { sitio: string; desde: number; hasta: number }) {
  const cubierto = useConsulta(useCallback(() => sitiosBajoCubierta(), []), "cubiertas", VIGENCIA.cubiertas);
  const tipo = cubierto.datos?.sitios.get(sitio) ?? null;
  const ini = Math.max(desde, hasta - (MAX_DIAS - 1) * 86400e3);
  const c = useConsulta(
    useCallback(
      async () => (tipo ? climaCubierta(sitio, diaArg(ini), diaArg(hasta)) : { dias: [], error: null }),
      [tipo, sitio, ini, hasta],
    ),
    tipo ? `sitio:${sitio}:cubierta:${diaArg(ini)}:${diaArg(hasta)}` : undefined,
    VIGENCIA.cubiertas,
  );
  if (!tipo) return null;
  const r = resumenCubierta(c.datos?.dias ?? []);
  const u = r.umbrales;
  const Icono = ICONO_CUBIERTA[tipo];
  return (
    <Tarjeta titulo={`Clima bajo cubierta · ${NOMBRE_TIPO_CUBIERTA[tipo]}`}>
      {c.error ? <p className="text-[13px] text-texto-2">{c.error}</p> : null}
      {!c.error && !r.horasDatos ? (
        <p className="text-[13px] text-texto-2">{c.cargando ? "Calculando…" : "Sin lecturas del aire en el período."}</p>
      ) : null}
      {r.horasDatos ? (
        <>
          {r.diasRiesgo ? (
            <div className="mb-2">
              <Aviso
                tipo="aviso"
                mensaje={`Riesgo alto de condensación: ${h(r.rachaMaxima)} seguidas con humedad de ${u.hr_alta} % o más. Puede favorecer enfermedades por hongos; podría convenir ventilar.`}
              />
            </div>
          ) : null}
          <FilaDato icono={Icono} etiqueta={`Horas con humedad ≥ ${u.hr_alta} %`}>
            {h(r.horasHrAlta)}
          </FilaDato>
          <FilaDato etiqueta="Racha más larga de humedad alta">{h(r.rachaMaxima)}</FilaDato>
          <FilaDato etiqueta={`Días con rachas de ${u.racha_hr_alta} h o más (riesgo alto)`}>
            {r.diasRiesgo}
          </FilaDato>
          <FilaDato etiqueta={`Horas a ${u.temp_alta} °C o más`}>{h(r.horasTempAlta)}</FilaDato>
          <FilaDato etiqueta={`Horas con DPV bajo (< ${kpa(u.dpv_bajo)} kPa)`}>{h(r.horasDpvBajo)}</FilaDato>
          <FilaDato etiqueta={`Horas con DPV alto (> ${kpa(u.dpv_alto)} kPa)`}>{h(r.horasDpvAlto)}</FilaDato>
          <p className="mt-2 text-xs text-texto-3">
            Sobre {h(r.horasDatos)} con datos en {r.dias === 1 ? "1 día" : `${r.dias} días`}
            {ini > desde ? ` (últimos ${MAX_DIAS} días)` : ""}. Umbrales de referencia, de bibliografía.
          </p>
        </>
      ) : null}
    </Tarjeta>
  );
}
