// Rutas de la web. Sin sesión solo se ven ingresar, crear cuenta y recuperar; con sesión, el
// marco con las secciones. La base vuelve a controlar cada permiso (RLS).
import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import { ProveedorDeGuias } from "@/componentes/Guia";
import { Marco } from "@/componentes/Marco";
import { Cargando } from "@/componentes/ui";
import { Admin } from "@/paginas/Admin";
import { Calibracion } from "@/paginas/Calibracion";
import { PuntoCalibracion, SueloElectrodo } from "@/paginas/CargaCalibracion";
import { Campo } from "@/paginas/Campo";
import { Campos } from "@/paginas/Campos";
import { CultivoLote } from "@/paginas/CultivoLote";
import { DibujarLote } from "@/paginas/DibujarLote";
import { DividirLote } from "@/paginas/DividirLote";
import { UnirLotes } from "@/paginas/UnirLotes";
import { CopaLote } from "@/paginas/CopaLote";
import { CubiertaLote } from "@/paginas/CubiertaLote";
import { CargarAgua } from "@/paginas/CargarAgua";
import { UnidadesRiego } from "@/paginas/UnidadesRiego";
import { CargarCuaderno } from "@/paginas/CargarCuaderno";
import { CuadernoCampo } from "@/paginas/CuadernoCampo";
import { CrearCuenta, Ingresar, Recuperar } from "@/paginas/Cuenta";
import { EditarCampo, NuevoCampo } from "@/paginas/EditarCampo";
import { Equipo } from "@/paginas/Equipo";
import { GestionSitio, NuevoSitio } from "@/paginas/GestionSitio";
import { Equipos } from "@/paginas/Equipos";
import { Inicio } from "@/paginas/Inicio";
import { InformeLote } from "@/paginas/InformeLote";
import { Lote } from "@/paginas/Lote";
import { Mapa } from "@/paginas/Mapa";
import { RiegoLote } from "@/paginas/RiegoLote";
import { MiCuenta } from "@/paginas/MiCuenta";
import { Alertas } from "@/paginas/Alertas";
import { NuevaAlerta } from "@/paginas/NuevaAlerta";
import { Sitio } from "@/paginas/Sitio";
import { SueloSitio } from "@/paginas/SueloSitio";
import { Vincular } from "@/paginas/Vincular";
import { ProveedorDeSesion, useSesion } from "@/sesion/SesionContexto";

function ConSesion({ children }: { children: ReactNode }) {
  const { sesion, cargando } = useSesion();
  if (cargando)
    return (
      <div className="fondo-noche flex min-h-screen items-center justify-center">
        <Cargando noche />
      </div>
    );
  if (!sesion) return <Navigate to="/ingresar" replace />;
  return <Marco>{children}</Marco>;
}

/** La lista de campos con sus números es de admin y staff; para el resto, Inicio ya es su lista. */
function ListaDeCampos() {
  const { perfil, esAdmin } = useSesion();
  return perfil && !esAdmin ? <Navigate to="/" replace /> : <Campos />;
}

function SinSesion({ children }: { children: ReactNode }) {
  const { sesion, cargando } = useSesion();
  if (!cargando && sesion) return <Navigate to="/" replace />;
  return children;
}

export function App() {
  return (
    <ProveedorDeSesion>
      <BrowserRouter>
        <ProveedorDeGuias>
          <Routes>
            <Route
              path="/ingresar"
              element={
                <SinSesion>
                  <Ingresar />
                </SinSesion>
              }
            />
            <Route
              path="/crear-cuenta"
              element={
                <SinSesion>
                  <CrearCuenta />
                </SinSesion>
              }
            />
            <Route path="/recuperar" element={<Recuperar />} />
            <Route
              path="/"
              element={
                <ConSesion>
                  <Inicio />
                </ConSesion>
              }
            />
            <Route
              path="/equipos"
              element={
                <ConSesion>
                  <Equipos />
                </ConSesion>
              }
            />
            <Route
              path="/equipo/:id"
              element={
                <ConSesion>
                  <Equipo />
                </ConSesion>
              }
            />
            <Route
              path="/mapa"
              element={
                <ConSesion>
                  <Mapa />
                </ConSesion>
              }
            />
            <Route
              path="/campos"
              element={
                <ConSesion>
                  <ListaDeCampos />
                </ConSesion>
              }
            />
            <Route
              path="/campos/nuevo"
              element={
                <ConSesion>
                  <NuevoCampo />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:id/editar"
              element={
                <ConSesion>
                  <EditarCampo />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:id"
              element={
                <ConSesion>
                  <Campo />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/lote/:id"
              element={
                <ConSesion>
                  <Lote />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/agua"
              element={
                <ConSesion>
                  <CargarAgua />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:id/unidades"
              element={
                <ConSesion>
                  <UnidadesRiego />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/cuaderno/cargar"
              element={
                <ConSesion>
                  <CargarCuaderno />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:id/cuaderno"
              element={
                <ConSesion>
                  <CuadernoCampo />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/dibujar"
              element={
                <ConSesion>
                  <DibujarLote />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/lote/:id/informe"
              element={
                <ConSesion>
                  <InformeLote />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/lote/:id/cultivo"
              element={
                <ConSesion>
                  <CultivoLote />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/lote/:id/copa"
              element={
                <ConSesion>
                  <CopaLote />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/lote/:id/dividir"
              element={
                <ConSesion>
                  <DividirLote />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/unir"
              element={
                <ConSesion>
                  <UnirLotes />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/lote/:id/riego"
              element={
                <ConSesion>
                  <RiegoLote />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/lote/:id/cubierta"
              element={
                <ConSesion>
                  <CubiertaLote />
                </ConSesion>
              }
            />
            <Route
              path="/campo/:campo/sitio/nuevo"
              element={
                <ConSesion>
                  <NuevoSitio />
                </ConSesion>
              }
            />
            <Route
              path="/sitio/:id/gestion"
              element={
                <ConSesion>
                  <GestionSitio />
                </ConSesion>
              }
            />
            <Route
              path="/sitio/:id"
              element={
                <ConSesion>
                  <Sitio />
                </ConSesion>
              }
            />
            <Route
              path="/sitio/:id/calibracion/punto"
              element={
                <ConSesion>
                  <PuntoCalibracion />
                </ConSesion>
              }
            />
            <Route
              path="/sitio/:id/calibracion/suelo"
              element={
                <ConSesion>
                  <SueloElectrodo />
                </ConSesion>
              }
            />
            <Route
              path="/sitio/:id/calibracion"
              element={
                <ConSesion>
                  <Calibracion />
                </ConSesion>
              }
            />
            <Route
              path="/sitio/:id/suelo"
              element={
                <ConSesion>
                  <SueloSitio />
                </ConSesion>
              }
            />
            <Route
              path="/admin/:seccion?"
              element={
                <ConSesion>
                  <Admin />
                </ConSesion>
              }
            />
            <Route
              path="/vincular"
              element={
                <ConSesion>
                  <Vincular />
                </ConSesion>
              }
            />
            <Route
              path="/cuenta"
              element={
                <ConSesion>
                  <MiCuenta />
                </ConSesion>
              }
            />
            <Route
              path="/alertas"
              element={
                <ConSesion>
                  <Alertas />
                </ConSesion>
              }
            />
            <Route
              path="/alertas/nueva"
              element={
                <ConSesion>
                  <NuevaAlerta />
                </ConSesion>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ProveedorDeGuias>
      </BrowserRouter>
    </ProveedorDeSesion>
  );
}
