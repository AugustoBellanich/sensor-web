// Guía de cada pantalla: señala sus partes de a una, con una tarjeta corta. Se abre sola la primera vez y
// después con el botón "?" de la barra noche. Qué se recuerda y dónde va la tarjeta: datos/guia.ts; los
// textos: datos/guias.ts. Lo señalado se marca con data-guia="ancla" en la pantalla.
import { ArrowLeft, ArrowRight, Check, CircleQuestionMark } from "lucide-react";
import { createContext, use, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { createPortal } from "react-dom";

import { Boton } from "@/componentes/ui";
import {
  alCerrarla,
  claveGuias,
  ESTADO_INICIAL,
  leerEstado,
  pasosVisibles,
  recuadro,
  seAbreSola,
  ubicarTarjeta,
  type Caja,
  type EstadoGuias,
  type Paso,
} from "@/datos/guia";
import { GUIAS, type ClaveGuia } from "@/datos/guias";
import { useSesion } from "@/sesion/SesionContexto";

/** Espera antes de abrirla sola: que la pantalla termine de acomodarse. */
const ESPERA_MS = 600;

type Abierta = { guia: ClaveGuia; pasos: Paso[]; sola: boolean };
type Guias = {
  /** Cada pantalla avisa cuál es su guía y si ya cargó. */
  declarar: (guia: ClaveGuia | null, lista: boolean) => void;
  /** Abre la guía de la pantalla; si no tiene, la de inicio. */
  abrir: () => void;
  /** Olvida lo visto: cada guía se vuelve a abrir sola. */
  reiniciar: () => void;
};

const Contexto = createContext<Guias | null>(null);

function useGuias(): Guias {
  const g = use(Contexto);
  if (!g) throw new Error("Las guías se usan dentro de <ProveedorDeGuias>");
  return g;
}

/** La pantalla tiene guía. `lista`: ya cargó lo que se va a señalar. */
export function useGuia(guia: ClaveGuia, lista: boolean) {
  const { declarar } = useGuias();
  useEffect(() => {
    declarar(guia, lista);
    return () => declarar(null, false);
  }, [declarar, guia, lista]);
}

export const useReiniciarGuias = () => useGuias().reiniciar;

/** Lo que se señala, si se ve: un selector sin opciones ocupa lugar pero no muestra nada. */
const buscar = (ancla: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-guia="${ancla}"]`)].find((e) => e.offsetWidth > 20 && e.offsetHeight > 10) ?? null;

function leer(usuario: string): EstadoGuias {
  try {
    return leerEstado(localStorage.getItem(claveGuias(usuario)));
  } catch {
    // Sin almacenamiento no se podría recordar: no se abren solas, para no repetirse en cada visita.
    return { ...ESTADO_INICIAL, solas: false };
  }
}

function guardar(usuario: string, e: EstadoGuias) {
  try {
    localStorage.setItem(claveGuias(usuario), JSON.stringify(e));
  } catch {
    // sin almacenamiento: vale hasta recargar
  }
}

export function ProveedorDeGuias({ children }: PropsWithChildren) {
  const usuario = useSesion().sesion?.user.id ?? null;
  const [pantalla, setPantalla] = useState<{ guia: ClaveGuia | null; lista: boolean }>({ guia: null, lista: false });
  const [abierta, setAbierta] = useState<Abierta | null>(null);

  const mostrar = useCallback((guia: ClaveGuia, sola: boolean) => {
    const pasos = pasosVisibles(GUIAS[guia], (a) => buscar(a) !== null);
    if (pasos.length) setAbierta({ guia, pasos, sola });
    return pasos.length > 0;
  }, []);

  const declarar = useCallback((guia: ClaveGuia | null, lista: boolean) => {
    setPantalla({ guia, lista });
    if (!guia) setAbierta(null); // se cambió de pantalla con la guía abierta
  }, []);

  useEffect(() => {
    const { guia, lista } = pantalla;
    if (!usuario || !guia || !lista || !seAbreSola(leer(usuario), guia)) return;
    const reloj = setTimeout(() => mostrar(guia, true), ESPERA_MS);
    return () => clearTimeout(reloj);
  }, [usuario, pantalla, mostrar]);

  const valor = useMemo<Guias>(
    () => ({
      declarar,
      abrir: () => {
        // Sin guía, o sin nada que señalar todavía: la de inicio.
        if (!pantalla.guia || !pantalla.lista || !mostrar(pantalla.guia, false)) mostrar("resumen", false);
      },
      reiniciar: () => usuario && guardar(usuario, ESTADO_INICIAL),
    }),
    [declarar, mostrar, pantalla, usuario],
  );

  function cerrar(terminada: boolean) {
    if (!abierta) return;
    if (usuario) guardar(usuario, alCerrarla(leer(usuario), abierta.guia, abierta.sola && !terminada));
    setAbierta(null);
  }

  return (
    <Contexto value={valor}>
      {children}
      {abierta ? <Recorrido key={abierta.guia} pasos={abierta.pasos} sola={abierta.sola} alCerrar={cerrar} /> : null}
    </Contexto>
  );
}

/** Botón discreto de la barra noche. */
export function BotonGuia() {
  const { abrir } = useGuias();
  return (
    <button
      type="button"
      data-guia="ayuda"
      onClick={abrir}
      aria-label="Guía de esta pantalla"
      title="Guía de esta pantalla"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-noche-texto-2 hover:bg-white/5 hover:text-white"
    >
      <CircleQuestionMark size={17} aria-hidden />
    </button>
  );
}

const igual = (a: Caja | null, b: Caja | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.ancho === b.ancho && a.alto === b.alto);

function Recorrido({ pasos, sola, alCerrar: cerrar }: { pasos: Paso[]; sola: boolean; alCerrar: (terminada: boolean) => void }) {
  const [n, setN] = useState(0);
  const [hueco, setHueco] = useState<Caja | null>(null);
  const [lugar, setLugar] = useState<{ x: number; y: number } | null>(null);
  const tarjeta = useRef<HTMLDivElement>(null);
  const [alturaAntes] = useState(() => window.scrollY);
  const id = useId();
  const paso = pasos[n];
  const ultimo = n === pasos.length - 1;

  // Trae a la vista lo señalado y sigue su posición (desplazamiento, tamaño de la ventana, datos que llegan).
  useLayoutEffect(() => {
    const medir = () => {
      const e = paso.ancla ? buscar(paso.ancla) : null;
      const r = e?.getBoundingClientRect();
      const pantalla = { ancho: document.documentElement.clientWidth, alto: window.innerHeight };
      const nuevo = r ? recuadro({ x: r.x, y: r.y, ancho: r.width, alto: r.height }, pantalla) : null;
      setHueco((v) => (igual(v, nuevo) ? v : nuevo));
      const t = tarjeta.current;
      if (!t) return;
      const l = ubicarTarjeta(nuevo, { ancho: t.offsetWidth, alto: t.offsetHeight }, pantalla);
      setLugar((v) => (v && v.x === l.x && v.y === l.y ? v : l));
    };
    const e = paso.ancla ? buscar(paso.ancla) : null;
    e?.scrollIntoView({ block: "center", inline: "nearest" });
    // Lo más alto que la ventana se ve desde arriba, sin que lo tape la barra fija.
    const barra = (document.querySelector("header")?.offsetHeight ?? 64) + 12;
    const arriba = e?.getBoundingClientRect().top ?? barra;
    if (e && arriba < barra && !e.closest("header")) window.scrollBy(0, arriba - barra);
    medir();
    window.addEventListener("scroll", medir, true);
    window.addEventListener("resize", medir);
    const reloj = setInterval(medir, 250);
    return () => {
      window.removeEventListener("scroll", medir, true);
      window.removeEventListener("resize", medir);
      clearInterval(reloj);
    };
  }, [paso]);

  // El foco pasa a la tarjeta y vuelve a donde estaba al cerrar.
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    tarjeta.current?.focus({ preventScroll: true });
    return () => antes?.focus?.({ preventScroll: true });
  }, []);

  // Al cerrar, la pantalla vuelve a donde estaba.
  function alCerrar(terminada: boolean) {
    cerrar(terminada);
    window.scrollTo(0, alturaAntes);
  }
  const avanzar = () => (ultimo ? alCerrar(true) : setN(n + 1));

  function tecla(e: React.KeyboardEvent) {
    if (e.key === "Escape") return alCerrar(false);
    if (e.key === "ArrowRight") return avanzar();
    if (e.key === "ArrowLeft") return setN(Math.max(0, n - 1));
    if (e.key !== "Tab") return;
    // Con Tab se queda en los botones de la tarjeta.
    const botones = [...(tarjeta.current?.querySelectorAll("button") ?? [])];
    const i = botones.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    botones[(i + (e.shiftKey ? -1 : 1) + botones.length) % botones.length]?.focus();
  }

  return createPortal(
    <div className="fixed inset-0 z-[1200]" onKeyDown={tecla}>
      {hueco ? (
        <div
          aria-hidden
          className="absolute rounded-xl"
          style={{ left: hueco.x, top: hueco.y, width: hueco.ancho, height: hueco.alto, boxShadow: "0 0 0 2px #38bdf8, 0 0 0 200vmax rgba(11,15,25,0.62)" }}
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-[rgba(11,15,25,0.62)]" />
      )}
      <div
        ref={tarjeta}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}t`}
        aria-describedby={`${id}d`}
        tabIndex={-1}
        className="absolute flex w-[330px] max-w-[calc(100vw-24px)] flex-col gap-2 rounded-xl bg-tarjeta p-4 shadow-[0_16px_40px_rgba(0,0,0,0.35)] outline-none"
        style={lugar ? { left: lugar.x, top: lugar.y } : { visibility: "hidden" }}
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={`${id}t`} className="text-[15px] font-semibold text-tinta">
            {paso.titulo}
          </h2>
          {pasos.length > 1 ? (
            <span className="shrink-0 text-xs text-texto-3">
              {n + 1} de {pasos.length}
            </span>
          ) : null}
        </div>
        <p id={`${id}d`} aria-live="polite" className="text-[13px] leading-relaxed text-texto-2">
          {paso.texto}
        </p>
        <div className="mt-1 flex items-center gap-2">
          {!ultimo ? (
            <Boton variante="texto" onClick={() => alCerrar(false)} title={sola ? "Las guías no se vuelven a abrir solas" : undefined}>
              {sola ? "Omitir" : "Cerrar"}
            </Boton>
          ) : null}
          <span className="flex-1" />
          {n > 0 ? (
            <Boton variante="secundario" icono={ArrowLeft} onClick={() => setN(n - 1)}>
              Anterior
            </Boton>
          ) : null}
          <Boton iconoFin={ultimo ? Check : ArrowRight} onClick={avanzar}>
            {ultimo ? "Terminar" : "Siguiente"}
          </Boton>
        </div>
      </div>
    </div>,
    document.body,
  );
}
