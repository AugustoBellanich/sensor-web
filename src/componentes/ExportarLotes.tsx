// Descargar en KML los lotes elegidos de un campo y, si se quiere, su perímetro.
import { Download } from "lucide-react";
import { useState } from "react";

import { Boton } from "@/componentes/ui";
import { textoHa, type DetalleCampo, type Lote } from "@/datos/campos";
import { descargarKml, type PoligonoParaExportar } from "@/datos/exportarPoligono";

export function paraExportar(l: Lote, cultivo: string): PoligonoParaExportar | null {
  return l.boundary ? { nombre: l.name, detalle: `${cultivo} · ${textoHa(l.area_ha)}`, forma: l.boundary } : null;
}

export function ExportarLotes({
  campo,
  cultivoDe,
  alCerrar,
}: {
  campo: DetalleCampo;
  cultivoDe: (l: Lote) => string;
  alCerrar: () => void;
}) {
  const conForma = campo.plots.filter((l) => l.boundary);
  const sinForma = campo.plots.length - conForma.length;
  const [quitados, setQuitados] = useState<ReadonlySet<string>>(new Set());
  const [perimetro, setPerimetro] = useState(false);
  const elegidos = conForma.filter((l) => !quitados.has(l.id));
  const todos = elegidos.length === conForma.length;

  function alternar(id: string) {
    const n = new Set(quitados);
    if (!n.delete(id)) n.add(id);
    setQuitados(n);
  }

  function descargar() {
    const p = elegidos.flatMap((l) => paraExportar(l, cultivoDe(l)) ?? []);
    if (perimetro && campo.boundary)
      p.unshift({ nombre: `Perímetro de ${campo.name}`, detalle: textoHa(campo.area_ha), forma: campo.boundary });
    const unico = elegidos.length === 1 && !perimetro ? ` - ${elegidos[0]!.name}` : " - lotes";
    descargarKml(campo.name + unico, p);
    alCerrar();
  }

  const casilla = "flex items-center gap-2 py-1 text-[13px] text-tinta";
  return (
    <div className="mb-3 rounded-lg border border-linea p-3" role="group" aria-label="Descargar lotes en KML">
      <p className="mb-2 text-[13px] text-texto-2">KML para Google Earth, QGIS y otros programas.</p>
      {conForma.length > 1 ? (
        <label className={`${casilla} border-b border-separador font-medium`}>
          <input
            type="checkbox"
            checked={todos}
            onChange={() => setQuitados(todos ? new Set(conForma.map((l) => l.id)) : new Set())}
          />
          Todos los lotes ({conForma.length})
        </label>
      ) : null}
      <div className="max-h-[220px] overflow-y-auto">
        {conForma.map((l) => (
          <label key={l.id} className={casilla}>
            <input type="checkbox" checked={!quitados.has(l.id)} onChange={() => alternar(l.id)} />
            <span className="min-w-0 flex-1 truncate">{l.name}</span>
            <span className="text-xs text-texto-3">{textoHa(l.area_ha)}</span>
          </label>
        ))}
      </div>
      {campo.boundary ? (
        <label className={`${casilla} border-t border-separador`}>
          <input type="checkbox" checked={perimetro} onChange={(e) => setPerimetro(e.target.checked)} />
          Perímetro del campo
        </label>
      ) : null}
      {sinForma ? (
        <p className="mt-1 text-xs text-texto-3">
          {sinForma === 1 ? "1 lote sin dibujar no se incluye." : `${sinForma} lotes sin dibujar no se incluyen.`}
        </p>
      ) : null}
      <div className="mt-3 flex gap-2">
        <Boton icono={Download} disabled={!elegidos.length && !perimetro} onClick={descargar}>
          Descargar KML
        </Boton>
        <Boton variante="secundario" onClick={alCerrar}>
          Cancelar
        </Boton>
      </div>
    </div>
  );
}
