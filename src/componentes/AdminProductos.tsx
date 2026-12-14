// Lista de productos del cuaderno (farm_inputs, D-146): la mantienen admin y staff. Sirve para
// sugerir al cargar una aplicación o una fertilización; quien carga puede escribir cualquier otro.
// Un producto no se borra (puede estar en cuadernos cargados): se desactiva y deja de sugerirse.
import { Plus } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";

import { Aviso, Boton, Campo, Cargando, Segmento, Tarjeta } from "@/componentes/ui";
import { mensajeBase } from "@/datos/errores";
import { supabase } from "@/datos/supabase";
import { useConsulta } from "@/datos/useConsulta";

type Clase = "fitosanitario" | "fertilizante";
type Fila = { id: string; kind: Clase; name: string; active_ingredient: string | null; default_unit: string | null; active: boolean };

const CLASES = [
  { valor: "fitosanitario" as const, texto: "Fitosanitarios" },
  { valor: "fertilizante" as const, texto: "Fertilizantes" },
];
const UNIDADES: Record<Clase, string[]> = {
  fitosanitario: ["L/ha", "kg/ha", "cm3/100L", "g/100L"],
  fertilizante: ["kg/ha", "L/ha", "t/ha", "kg/planta"],
};

export function AdminProductos() {
  const [clase, setClase] = useState<Clase>("fitosanitario");
  const c = useConsulta(
    useCallback(async () => {
      const { data, error } = await supabase
        .from("farm_inputs")
        .select("id, kind, name, active_ingredient, default_unit, active")
        .order("name");
      return { filas: (data ?? []) as Fila[], error: error ? mensajeBase(error.message) : null };
    }, []),
  );
  const filas = (c.datos?.filas ?? []).filter((f) => f.kind === clase);
  return (
    <div className="flex flex-col gap-4 pt-4">
      <p className="max-w-[760px] text-[13px] text-texto-2">
        Productos que se sugieren al cargar una aplicación o una fertilización en el cuaderno del lote. Quien carga puede escribir
        otro; los que ya cargó en su campo también se le sugieren. Un producto no se borra: se desactiva.
      </p>
      <Segmento etiqueta="Clase" opciones={CLASES} valor={clase} alCambiar={setClase} />
      <Nuevo clase={clase} alAgregar={c.actualizar} />
      <Tarjeta titulo={`${filas.length} ${filas.length === 1 ? "producto" : "productos"}`}>
        <Aviso mensaje={c.error} />
        {c.cargando && !c.datos ? <Cargando /> : null}
        {c.datos && !filas.length ? <p className="text-[13px] text-texto-2">La lista está vacía.</p> : null}
        {filas.map((f) => (
          <FilaProducto key={f.id} f={f} alCambiar={c.actualizar} />
        ))}
      </Tarjeta>
    </div>
  );
}

function Nuevo({ clase, alAgregar }: { clase: Clase; alAgregar: () => void }) {
  const [nombre, setNombre] = useState("");
  const [activo, setActivo] = useState("");
  const [unidad, setUnidad] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  async function agregar(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setError("Escribí el nombre.");
    setGuardando(true);
    const { error: x } = await supabase.from("farm_inputs").insert({
      kind: clase,
      name: nombre.trim(),
      active_ingredient: clase === "fitosanitario" ? activo.trim() || null : null,
      default_unit: unidad || null,
    });
    setGuardando(false);
    if (x) return setError(x.message.includes("uq_farm_inputs_nombre") ? "Ese producto ya está en la lista." : mensajeBase(x.message));
    setNombre("");
    setActivo("");
    setUnidad("");
    setError(null);
    alAgregar();
  }
  return (
    <Tarjeta titulo="Agregar">
      <form onSubmit={agregar} className="flex flex-wrap items-end gap-3">
        <Campo className="min-w-[220px] flex-[2_1_220px]" etiqueta="Nombre comercial" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        {clase === "fitosanitario" ? (
          <Campo className="min-w-[200px] flex-[2_1_200px]" etiqueta="Principio activo" value={activo} onChange={(e) => setActivo(e.target.value)} />
        ) : null}
        <div className="flex flex-col gap-2">
          <label htmlFor="unidad-producto" className="text-xs font-bold tracking-wider text-texto uppercase">
            Unidad habitual
          </label>
          <select
            id="unidad-producto"
            value={unidad}
            onChange={(e) => setUnidad(e.target.value)}
            className="h-12 rounded-campo border border-borde bg-superficie px-3 text-[15px] text-tinta"
          >
            <option value="">Sin unidad</option>
            {UNIDADES[clase].map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <Boton type="submit" icono={Plus} cargando={guardando} className="h-12">
          Agregar
        </Boton>
      </form>
      {error ? (
        <div className="mt-3">
          <Aviso mensaje={error} />
        </div>
      ) : null}
    </Tarjeta>
  );
}

function FilaProducto({ f, alCambiar }: { f: Fila; alCambiar: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  async function cambiar() {
    setTrabajando(true);
    const { error: x } = await supabase.from("farm_inputs").update({ active: !f.active }).eq("id", f.id);
    setTrabajando(false);
    if (x) return setError(mensajeBase(x.message));
    alCambiar();
  }
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-separador py-2 text-[13px] first:border-t-0">
      <span className={`min-w-0 flex-1 ${f.active ? "text-tinta" : "text-texto-3 line-through"}`}>
        {f.name}
        {f.active_ingredient ? <span className="ml-1.5 text-texto-3">({f.active_ingredient})</span> : null}
      </span>
      <span className="w-[80px] text-texto-2">{f.default_unit ?? "—"}</span>
      <Boton type="button" variante="texto" cargando={trabajando} onClick={cambiar}>
        {f.active ? "Desactivar" : "Activar"}
      </Boton>
      {error ? <span className="w-full text-xs text-error">{error}</span> : null}
    </div>
  );
}
