// "Hoy" en la ficha del lote: lo primero que se mira. Avisos, agua útil contra el umbral, último riego o lluvia y temperatura.
// Solo con equipos o avisos: sin ellos no hay nada medido hoy. Qué se dice, en datos/hoyLote.ts.
import { Gauge } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { ConAyuda } from "@/componentes/Ayuda";
import { IconoNivel } from "@/componentes/EstadoLotes";
import { HaceCorto } from "@/componentes/familia";
import { ConIcono, type ClaveIndice } from "@/componentes/Indice";
import { Tarjeta } from "@/componentes/ui";
import type { DatoAhora } from "@/datos/datoAhora";
import { COLOR_NIVEL, type EstadoLote } from "@/datos/estadoCampo";
import { aguaHoy, avisosHoy, riegoHoy, temperaturasHoy, ultimaDelLote } from "@/datos/hoyLote";
import { AYUDA } from "@/datos/textos";

const enlace = "font-medium text-acento-oscuro no-underline hover:underline";

export function HoyLote({ estado: l, datos, puedeEditar }: { estado: EstadoLote; datos: ReadonlyMap<string, DatoAhora>; puedeEditar: boolean }) {
  const avisos = avisosHoy(l);
  if (!avisos.length && !l.sites.some((s) => s.t)) return null;
  const agua = aguaHoy(l);
  const riego = riegoHoy(l);
  const peor = l.network?.worst?.device_id;
  return (
    <Tarjeta titulo="Hoy" icono={Gauge} guia="hoy" derecha={<HaceCorto fecha={ultimaDelLote(l)} />}>
      {avisos.length ? (
        <ul className="m-0 mb-4 flex list-none flex-col gap-1.5 p-0">
          {avisos.map((a) => (
            <li key={`${a.layer}:${a.reason}`} className="flex items-start gap-2 text-[13.5px] font-medium" style={{ color: COLOR_NIVEL[a.level].texto }}>
              <span className="mt-0.5 shrink-0">
                <IconoNivel nivel={a.level} />
              </span>
              {a.layer === "red" && peor ? (
                <Link to={`/equipo/${peor}`} className="text-inherit no-underline hover:underline">
                  {a.reason}
                </Link>
              ) : (
                a.reason
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] sm:gap-x-6">
        {agua ? (
          <Cifra
            ancha
            que="aguaUtil"
            etiqueta={
              <ConAyuda que="el agua útil" texto={AYUDA.aguaUtil}>
                <ConIcono que="aguaUtil">Agua útil</ConIcono>
              </ConAyuda>
            }
            valor={agua.valor}
            color={agua.color}
            detalle={agua.detalle}
          >
            {agua.falta ? (
              <span className="text-[13px] text-texto-2">
                {agua.falta.texto}.{" "}
                {puedeEditar ? (
                  <Link to={`/sitio/${agua.falta.sitio}/calibracion`} className={enlace}>
                    Cargar
                  </Link>
                ) : null}
              </span>
            ) : null}
          </Cifra>
        ) : null}
        {riego ? <Cifra que={riego.que} etiqueta={riego.etiqueta} valor={riego.valor} detalle={riego.detalle} /> : null}
        {temperaturasHoy(l, datos).map((t) => (
          <Cifra key={t.que} que={t.que} etiqueta={t.etiqueta} valor={t.valor} detalle={t.detalle} />
        ))}
      </div>
    </Tarjeta>
  );
}

function Cifra({ que, etiqueta, valor, color, detalle, ancha = false, children }: { que: ClaveIndice; /** En celular ocupa la fila entera. */ ancha?: boolean; etiqueta: ReactNode; valor: string | null; color?: string | null; detalle: string[]; children?: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 ${ancha ? "col-span-2 sm:col-span-1" : ""}`}>
      <span className="text-[13px] text-texto-2">{typeof etiqueta === "string" ? <ConIcono que={que}>{etiqueta}</ConIcono> : etiqueta}</span>
      {valor ? (
        <span className="text-[22px] leading-7 font-semibold text-tinta" style={color ? { color } : undefined}>
          {valor}
        </span>
      ) : null}
      {detalle.map((d) => (
        <span key={d} className="text-[13px] text-texto-2">
          {d}
        </span>
      ))}
      {children}
    </div>
  );
}
