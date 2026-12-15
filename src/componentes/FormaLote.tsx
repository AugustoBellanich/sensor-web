// Cómo se dibuja la forma: por esquinas o como círculo (D-152), con los controles de cada modo. El
// círculo se define en el mapa (centro y borde) o con números: radio en metros, centro en coordenadas y,
// si el pivote no da la vuelta completa, los ángulos del sector.
import { useState } from "react";

import { BotonesEsquinas } from "@/componentes/MapaDibujo";
import { Boton, Campo, Segmento } from "@/componentes/ui";
import {
  conSector,
  errorCirculo,
  leerCentro,
  leerNumero,
  SECTOR_INICIAL,
  textoCentro,
  textoNumero,
  type DibujoCirculo,
} from "@/datos/circulo";
import { MODOS, type Forma } from "@/datos/useForma";

export function FormaLote({
  forma,
  elegido,
  alElegir,
}: {
  forma: Forma;
  elegido: number | null;
  alElegir: (i: number | null) => void;
}) {
  return (
    <div data-guia="forma" className="flex flex-col items-start gap-3">
      <Segmento
        etiqueta="Forma"
        opciones={MODOS}
        valor={forma.modo}
        alCambiar={(m) => {
          alElegir(null);
          forma.setModo(m);
        }}
      />
      {forma.modo === "circulo" ? (
        <PanelCirculo valor={forma.circulo} alCambiar={forma.setCirculo} alVaciar={forma.vaciar} />
      ) : (
        <>
          <p className="text-[13px] text-texto-2">
            Clic en el mapa: agrega una esquina. Arrastrar una esquina: la mueve. Clic en una esquina: la elige para
            borrarla.
          </p>
          <BotonesEsquinas puntos={forma.puntos} alCambiar={forma.setEsquinas} elegido={elegido} alElegir={alElegir} />
        </>
      )}
    </div>
  );
}

function PanelCirculo({
  valor: d,
  alCambiar,
  alVaciar,
}: {
  valor: DibujoCirculo;
  alCambiar: (d: DibujoCirculo) => void;
  alVaciar: () => void;
}) {
  const error = errorCirculo(d);
  return (
    <div className="flex w-full flex-col gap-3 [&>[role=radiogroup]]:self-start">
      <p className="text-[13px] text-texto-2">
        {!d.centro
          ? "Clic en el centro del círculo."
          : d.radio == null
            ? "Clic en el borde, o escribí el radio."
            : d.sector
              ? "Arrastrá el centro, el borde o los extremos del sector para ajustarlo."
              : "Arrastrá el centro o el borde para ajustarlo."}
      </p>
      <CampoTexto
        etiqueta="Radio (m)"
        valor={d.radio == null ? "" : textoNumero(d.radio)}
        leer={leerNumero}
        alCambiar={(radio) => alCambiar({ ...d, radio })}
        placeholder="Ej.: 400"
        numerico
      />
      <CampoTexto
        etiqueta="Centro (latitud, longitud)"
        valor={d.centro ? textoCentro(d.centro) : ""}
        leer={leerCentro}
        alCambiar={(centro) => alCambiar({ ...d, centro })}
        placeholder="-28.4696, -65.7795"
      />
      <Segmento
        etiqueta="Vuelta"
        opciones={
          [
            { valor: "completa", texto: "Vuelta completa" },
            { valor: "sector", texto: "Sector" },
          ] as const
        }
        valor={d.sector ? "sector" : "completa"}
        alCambiar={(v) => alCambiar(conSector(d, v === "sector" ? (d.sector ?? SECTOR_INICIAL) : null))}
      />
      {d.sector ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            {(["desde", "hasta"] as const).map((k) => (
              <CampoTexto
                key={k}
                etiqueta={k === "desde" ? "Desde (°)" : "Hasta (°)"}
                valor={textoNumero(d.sector![k])}
                leer={leerAngulo}
                alCambiar={(x) => alCambiar(conSector(d, { ...d.sector!, [k]: x }))}
                numerico
              />
            ))}
          </div>
          <p className="text-xs text-texto-2">En sentido horario: 0 es el norte, 90 el este, 180 el sur y 270 el oeste.</p>
        </>
      ) : null}
      {d.centro && d.radio != null && error ? <p className="text-[13px] text-error">{error}</p> : null}
      <div>
        <Boton type="button" variante="texto" disabled={!d.centro && d.radio == null} onClick={alVaciar}>
          Empezar de nuevo
        </Boton>
      </div>
    </div>
  );
}

const leerAngulo = (t: string): number | null => {
  const n = leerNumero(t);
  return n != null && n >= 0 && n <= 360 ? n % 360 : null;
};

/** Texto que cambia el dibujo apenas es válido; al salir, muestra lo que quedó. */
function CampoTexto<T>({
  etiqueta,
  valor,
  leer,
  alCambiar,
  placeholder,
  numerico = false,
}: {
  etiqueta: string;
  valor: string;
  leer: (t: string) => T | null;
  alCambiar: (v: T) => void;
  placeholder?: string;
  numerico?: boolean;
}) {
  const [borrador, setBorrador] = useState<string | null>(null);
  return (
    <Campo
      etiqueta={etiqueta}
      value={borrador ?? valor}
      inputMode={numerico ? "decimal" : undefined}
      placeholder={placeholder}
      autoComplete="off"
      onChange={(e) => {
        setBorrador(e.target.value);
        const v = leer(e.target.value);
        if (v != null) alCambiar(v);
      }}
      onBlur={() => setBorrador(null)}
    />
  );
}
