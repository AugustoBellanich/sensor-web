// Marco de las pantallas con sesión: barra noche arriba con INTA | SENSOR, las secciones
// (Inicio, Mapa, Equipos, Alertas) y la cuenta; debajo, la barra con el camino (Inicio › Campo › Lote › Sitio)
// y el contenido a todo el ancho. Sin menú lateral: son pocas secciones y así queda espacio.
import {
  Bell,
  ChevronRight,
  Cpu,
  House,
  LogOut,
  MapPinned,
  Moon,
  ShieldCheck,
  Sun,
  type LucideIcon,
} from "lucide-react";
import type { PropsWithChildren, ReactNode } from "react";
import { Link, NavLink } from "react-router";

import {
  NumeroSinVer,
  ProveedorAlertasSinVer,
} from "@/componentes/AlertasSinVer";
import { AvisoApp } from "@/componentes/AvisoApp";
import { BotonGuia } from "@/componentes/Guia";
import { cerrarSesion } from "@/datos/cuenta";
import { useSesion } from "@/sesion/SesionContexto";
import { elegirAspecto, useOscuro } from "@/tema/tema";

const SECCIONES: {
  ruta: string;
  texto: string;
  icono: LucideIcon;
  fin?: boolean;
  admin?: boolean;
}[] = [
  { ruta: "/", texto: "Inicio", icono: House, fin: true },
  { ruta: "/mapa", texto: "Mapa", icono: MapPinned },
  { ruta: "/equipos", texto: "Equipos", icono: Cpu },
  { ruta: "/alertas", texto: "Alertas", icono: Bell },
  { ruta: "/admin", texto: "Administración", icono: ShieldCheck, admin: true },
];

const ROL = {
  user: "Usuario",
  staff: "Equipo del proyecto",
  admin: "Administrador",
} as const;

export function Marco({ children }: PropsWithChildren) {
  return (
    <ProveedorAlertasSinVer>
      <MarcoConMenu>{children}</MarcoConMenu>
    </ProveedorAlertasSinVer>
  );
}

function MarcoConMenu({ children }: PropsWithChildren) {
  const { perfil, sesion, esAdmin } = useSesion();
  const nombre = perfil?.nombre ?? sesion?.user.email ?? "";
  const iniciales = nombre
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <div className="flex min-h-screen flex-col bg-fondo print:block print:min-h-0 print:bg-white">
      <header className="fondo-noche sticky top-0 z-[1000] flex flex-wrap print:hidden items-center gap-x-8 gap-y-2 px-5 py-2.5 text-noche-texto lg:px-7">
        <Link
          to="/"
          className="flex items-center gap-3.5 no-underline"
          aria-label="Inicio"
        >
          <img
            src="/branding/inta-blanco.png"
            alt="INTA"
            className="h-11 w-11"
          />
          <span aria-hidden className="h-8 w-px bg-[#334155]" />
          <img
            src="/branding/isologotipo-blanco.svg"
            alt="SENSOR"
            className="h-10 w-auto"
          />
        </Link>
        <nav
          aria-label="Secciones"
          data-guia="secciones"
          className="relative order-3 w-full overflow-x-auto sm:order-none sm:w-auto"
        >
          <ul className="flex gap-1 whitespace-nowrap">
            {SECCIONES.filter((x) => !x.admin || esAdmin).map(
              ({ ruta, texto, icono: Icono, fin }) => (
                <li key={ruta}>
                  <NavLink
                    to={ruta}
                    end={fin}
                    className={({ isActive }) =>
                      `flex h-9 items-center gap-2 rounded-lg px-2 text-[13.5px] sm:px-3 no-underline transition-colors ${
                        isActive
                          ? "bg-white/10 font-medium text-white"
                          : "text-[#cbd5e1] hover:bg-white/5 hover:text-white"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="relative">
                          <Icono
                            size={16}
                            strokeWidth={1.9}
                            className={
                              isActive ? "text-acento" : "text-noche-texto-2"
                            }
                            aria-hidden
                          />
                          {ruta === "/alertas" ? <NumeroSinVer /> : null}
                        </span>
                        {texto}
                      </>
                    )}
                  </NavLink>
                </li>
              ),
            )}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <BotonGuia />
          <BotonAspecto />
          <NavLink
            to="/cuenta"
            className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1 no-underline hover:bg-white/5"
            title="Cuenta"
          >
            <span className="hidden min-w-0 flex-col text-right text-[12.5px] md:flex">
              <span className="truncate font-medium text-white">{nombre}</span>
              <span className="truncate text-noche-texto-2">
                {perfil ? ROL[perfil.rol] : "Cuenta"}
              </span>
            </span>
            <span
              aria-hidden
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-noche-borde text-xs font-semibold text-noche-texto"
            >
              {iniciales || "?"}
            </span>
          </NavLink>
          <button
            type="button"
            onClick={() => void cerrarSesion()}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-noche-texto-2 hover:bg-white/5 hover:text-white"
          >
            <LogOut size={17} aria-hidden />
          </button>
        </div>
      </header>
      <div className="print:hidden">
        <AvisoApp />
      </div>
      <div className="flex min-w-0 flex-1 flex-col print:block">{children}</div>
    </div>
  );
}

/** Cambia entre claro y oscuro. "Automático" se elige en Cuenta. */
function BotonAspecto() {
  const oscuro = useOscuro();
  const Icono = oscuro ? Sun : Moon;
  const texto = oscuro ? "Modo claro" : "Modo oscuro";
  return (
    <button
      type="button"
      onClick={() => elegirAspecto(oscuro ? "claro" : "oscuro")}
      aria-label={texto}
      title={texto}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-noche-texto-2 hover:bg-white/5 hover:text-white"
    >
      <Icono size={17} strokeWidth={1.9} aria-hidden />
    </button>
  );
}

/** Barra de cada pantalla: el camino hasta acá (cada tramo es un enlace) y acciones. */
export function Barra({
  migas,
  children,
}: PropsWithChildren<{ migas: { texto: ReactNode; a?: string }[] }>) {
  return (
    <div className="flex min-h-[48px] flex-wrap items-center justify-between gap-2.5 border-b border-linea bg-tarjeta px-5 py-1.5 lg:px-7 print:hidden">
      <nav
        aria-label="Ubicación"
        className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px]"
      >
        {migas.map((m, i) => (
          <span key={i} className="inline-flex min-w-0 items-center gap-1.5">
            {i > 0 ? (
              <ChevronRight
                size={13}
                className="shrink-0 text-(--t-94a3b8)"
                aria-hidden
              />
            ) : null}
            {m.a ? (
              <Link
                to={m.a}
                className="truncate text-texto-3 no-underline hover:text-tinta"
              >
                {m.texto}
              </Link>
            ) : i === migas.length - 1 ? (
              <span
                aria-current="page"
                className="truncate font-medium text-tinta"
              >
                {m.texto}
              </span>
            ) : (
              <span className="truncate text-texto-3">{m.texto}</span>
            )}
          </span>
        ))}
      </nav>
      {children ? (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      ) : null}
    </div>
  );
}

/** Contenido de la pantalla, con ancho máximo y márgenes. */
export function Contenido({
  children,
  ancho = 1440,
}: PropsWithChildren<{ ancho?: number }>) {
  return (
    <main
      className="mx-auto flex w-full flex-col gap-4 px-5 pt-5 pb-10 lg:px-7 print:block print:p-0"
      style={{ maxWidth: ancho }}
    >
      {children}
    </main>
  );
}
