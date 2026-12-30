// Inicio: los campos con su situación, el aire, el suelo y el pronóstico; admin y staff ven todos. Los favoritos
// van arriba. Hasta 3 campos, franjas; con más, fichas. Reglas en datos/inicio.ts; plan en sensor-central/docs/propuestas/pagina-de-inicio.md.
import { Plus } from "lucide-react";
import { useCallback, useMemo } from "react";
import { Link } from "react-router";

import { CartelSinVer } from "@/componentes/AlertasSinVer";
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
import { favoritosPrimero, useFavoritos } from "@/datos/favoritos";
import { armarCampos, equiposAparte, MAX_FRANJAS } from "@/datos/inicio";
import { saludRed } from "@/datos/salud";
import { useConsulta } from "@/datos/useConsulta";
import { useSesion } from "@/sesion/SesionContexto";

async function cargar() {
  const [e, h, c] = await Promise.all([estadoEquipos(), saludRed(), misCampos()]);
  return { campos: c.campos, equipos: e.equipos, salud: h.equipos, error: c.error ?? e.error ?? h.error };
}

/** Los avisos de lotes van aparte: es lo más lento y no tiene que frenar al resto. */
async function cargarLotes(ids: string[]) {
  const r = await Promise.all(ids.map(estadoCampo));
  return { estados: r.map((x) => x.estado).filter((x) => x !== null), error: r.find((x) => x.error)?.error ?? null, incompleto: !ids.length };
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
  const ids = (c.datos?.campos ?? []).map((x) => x.id).join(",");
  const lotes = useConsulta(useCallback(() => cargarLotes(ids ? ids.split(",") : []), [ids]), `inicio:lotes:${ids}`, VIGENCIA.listas);
  const { perfil, esAdmin } = useSesion();
  const [favoritos, alternarFavorito] = useFavoritos(perfil?.id);
  useGuia("resumen", !!c.datos);
  const armados = useMemo(() => {
    if (!c.datos) return [];
    const estados = new Map((lotes.datos?.estados ?? []).map((x) => [x.establishment_id, x]));
    return armarCampos(c.datos.campos, c.datos.equipos, c.datos.salud, estados);
  }, [c.datos, lotes.datos]);
  const campos = favoritosPrimero(armados, favoritos);
  const aparte = c.datos ? equiposAparte(c.datos.equipos, armados) : null;
  // "Sin avisos" se dice recién cuando también se leyeron los lotes.
  const lotesLeidos = !!lotes.datos && !lotes.cambiando && !lotes.datos.incompleto && !lotes.error;
  const conAvisos = campos.filter((x) => x.avisos.length).length;
  const fichas = campos.length > MAX_FRANJAS;
  const avisos = conAvisos ? n(conAvisos, "campo pide", "campos piden") + " atención." : campos.length && lotesLeidos ? "Sin avisos." : "";
  return (
    <Contenido>
      <Titulo
        titulo={esAdmin ? "Todos los campos" : "Mis campos"}
        datos={`${hoy()}. ${c.fallo ? "" : avisos}`}
        acciones={
          <Link
            to="/campos/nuevo"
            data-guia="nuevo-campo"
            className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-linea bg-tarjeta px-3 text-[13px] font-medium text-texto-2 no-underline hover:bg-fondo hover:text-tinta"
          >
            <Plus size={15} strokeWidth={1.9} aria-hidden />
            Nuevo campo
          </Link>
        }
      />
      <CartelSinVer />
      <AvisoLectura consultas={ids ? [c, lotes] : [c]} />
      {c.cargando ? <Cargando texto="Leyendo los campos…" /> : null}
      {c.datos && !c.fallo && !campos.length ? (
        <p className="text-[13px] text-texto-2">Todavía no tenés campos. Creá uno con "Nuevo campo"; si alguien te suma al suyo, aparece acá.</p>
      ) : null}
      <div className={fichas ? "grid grid-cols-[repeat(auto-fill,minmax(min(100%,370px),1fr))] items-start gap-4" : "flex flex-col gap-4"}>
        {campos.map((k) => (
          <ResumenDeCampo
            key={k.id}
            campo={k}
            ficha={fichas}
            favorito={favoritos.includes(k.id)}
            alternarFavorito={campos.length > 1 ? () => alternarFavorito(k.id) : undefined}
          />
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
          {esAdmin ? <Link to="/campos">Lista de campos</Link> : null}
        </p>
      ) : null}
      <div className="lg:max-w-[420px]">
        <CamposArchivados alRestaurar={c.actualizar} />
      </div>
    </Contenido>
  );
}
