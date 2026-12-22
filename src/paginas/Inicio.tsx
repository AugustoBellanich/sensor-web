// Inicio: los campos del usuario con su situación, el aire, el suelo y el pronóstico. Hasta 3 campos, franjas;
// con más, fichas. Reglas en datos/inicio.ts; plan en sensor-central/docs/propuestas/pagina-de-inicio.md.
import { Plus } from "lucide-react";
import { Link } from "react-router";

import { CamposArchivados } from "@/componentes/Archivados";
import { useGuia } from "@/componentes/Guia";
import { AvisoLectura } from "@/componentes/Lectura";
import { Contenido } from "@/componentes/Marco";
import { ResumenDeCampo } from "@/componentes/ResumenDeCampo";
import { Cargando, Titulo } from "@/componentes/ui";
import { VIGENCIA } from "@/datos/cache";
import { misCampos } from "@/datos/campos";
import { estadoEquipos } from "@/datos/equipos";
import { estadoCampo } from "@/datos/estadoCampo";
import { armarCampos, equiposAparte, MAX_FRANJAS } from "@/datos/inicio";
import { saludRed } from "@/datos/salud";
import { useConsulta } from "@/datos/useConsulta";
import { useSesion } from "@/sesion/SesionContexto";

async function cargar() {
  const [e, h, { c, estados }] = await Promise.all([
    estadoEquipos(),
    saludRed(),
    misCampos().then(async (c) => ({
      c,
      estados: await Promise.all(c.campos.filter((x) => x.my_role !== null).map((x) => estadoCampo(x.id))),
    })),
  ]);
  const porCampo = new Map(estados.flatMap((x) => (x.estado ? [[x.estado.establishment_id, x.estado] as const] : [])));
  const campos = armarCampos(c.campos, e.equipos, h.equipos, porCampo);
  return {
    campos,
    aparte: equiposAparte(e.equipos, campos),
    error: c.error ?? e.error ?? h.error,
    incompleto: estados.some((x) => x.error),
  };
}

const FECHA = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "numeric", month: "long" });
/** "Martes 22 de diciembre". */
const hoy = () => {
  const t = FECHA.format(new Date()).replace(",", "");
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const n = (v: number, uno: string, varios: string) => `${v} ${v === 1 ? uno : varios}`;

export function Inicio() {
  const c = useConsulta(cargar, "inicio", VIGENCIA.listas);
  const { esAdmin } = useSesion();
  useGuia("resumen", !!c.datos);
  const campos = c.datos?.campos ?? [];
  const aparte = c.datos?.aparte;
  const conAvisos = campos.filter((x) => x.avisos.length).length;
  const fichas = campos.length > MAX_FRANJAS;
  const avisos = conAvisos ? n(conAvisos, "campo pide", "campos piden") + " atención." : campos.length ? "Sin avisos." : "";
  return (
    <Contenido>
      <Titulo
        titulo="Mis campos"
        datos={`${hoy()}. ${c.fallo ? "" : avisos}`}
        acciones={
          <Link
            to="/campos/nuevo"
            data-guia="nuevo-campo"
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-white px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
          >
            <Plus size={15} strokeWidth={1.9} aria-hidden />
            Nuevo campo
          </Link>
        }
      />
      <AvisoLectura consultas={[c]} />
      {c.cargando ? <Cargando texto="Leyendo los campos…" /> : null}
      {c.datos && !c.fallo && !campos.length ? (
        <p className="text-[13px] text-texto-2">Todavía no tenés campos. Creá uno con "Nuevo campo"; si alguien te suma al suyo, aparece acá.</p>
      ) : null}
      <div className={fichas ? "grid grid-cols-[repeat(auto-fill,minmax(min(100%,370px),1fr))] items-start gap-4" : "flex flex-col gap-4"}>
        {campos.map((k) => (
          <ResumenDeCampo key={k.id} campo={k} ficha={fichas} />
        ))}
      </div>
      {aparte && (aparte.sinUbicar || aparte.ajenos || esAdmin) ? (
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-texto-3">
          {aparte.sinUbicar ? (
            <span>
              {n(aparte.sinUbicar, "equipo", "equipos")} sin ubicar. <Link to="/equipos">Ver en Equipos</Link>
            </span>
          ) : null}
          {aparte.ajenos ? (
            <span>
              {n(aparte.ajenos, "equipo", "equipos")} en campos de otras personas. <Link to="/equipos">Ver en Equipos</Link>
            </span>
          ) : null}
          {esAdmin ? <Link to="/campos">Todos los campos</Link> : null}
        </p>
      ) : null}
      <div className="lg:max-w-[420px]">
        <CamposArchivados alRestaurar={c.actualizar} />
      </div>
    </Contenido>
  );
}
