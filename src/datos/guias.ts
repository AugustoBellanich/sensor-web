// Textos de las guías de la web (criterios de docs/estilo.md: título de 1 a 3 palabras, hasta 2 oraciones,
// términos del glosario). Los de la app están en sensor-app/src/datos/guias.ts: las pantallas son otras.
// El ancla es el data-guia del elemento; si no está en la pantalla (por permisos o sin datos), el paso se saltea.
import type { Paso } from "@/datos/guia";
import { AYUDA } from "@/datos/textos";

export const GUIAS = {
  resumen: [
    {
      titulo: "Campos, lotes y sitios",
      texto: "Un campo tiene lotes, y cada lote, sitios. En cada sitio va un equipo, que mide y sube sus datos.",
    },
    { ancla: "secciones", titulo: "Secciones", texto: "Inicio: los campos. Mapa: todos los sitios. Equipos: el estado de cada uno. Alertas: avisos que armás vos." },
    { ancla: "campo-inicio", titulo: "Resumen del campo", texto: "Aire y suelo de ahora con sus últimas 24 h, y el pronóstico. Abrilo para ver lotes, riegos y cuaderno." },
    { ancla: "avisos-inicio", titulo: "Avisos", texto: "El problema más grave del campo y qué hacer. Los campos con avisos van primero." },
    { ancla: "nuevo-campo", titulo: "Nuevo campo", texto: "Primero se crea el campo con su nombre y ubicación. Después, sus lotes y sitios." },
    { ancla: "ayuda", titulo: "Ayuda", texto: "Repite la guía de la pantalla abierta. El ⓘ al lado de un dato explica qué significa." },
  ],
  equipos: [
    { ancla: "vincular", titulo: "Vincular equipo", texto: "Suma un equipo a tu cuenta con el id y el código de su etiqueta." },
    { ancla: "lista-equipos", titulo: "Lista de equipos", texto: "Agrupada por campo, con el valor de ahora, el último dato y el estado. Elegí uno para ver su resumen." },
  ],
  campos: [
    { ancla: "nuevo-campo", titulo: "Nuevo campo", texto: "Primero se crea el campo con su nombre y ubicación. Después, sus lotes y sitios." },
  ],
  mapa: [
    { ancla: "mapa", titulo: "Sitios", texto: "Cada marca es un sitio. Elegí una para ver sus valores y abrir sus datos." },
    { ancla: "filtro-mapa", titulo: "Tipo de equipo", texto: "Muestra todos los sitios o solo los de un tipo: suelo, clima o receptores." },
    { ancla: "dato-mapa", titulo: "Dato en el mapa", texto: "Elegí qué valor se ve al lado de cada sitio. Solo aparecen lecturas de las últimas 2 horas." },
  ],
  campo: [
    { ancla: "mapa", titulo: "Mapa del campo", texto: "Perímetro, lotes y sitios. Elegí un lote o un sitio para abrirlo." },
    { ancla: "capas", titulo: "Capas de los lotes", texto: "Pinta cada lote según lo elegido: avisos, agua útil, riego, cultivo o cuaderno. En gris, sin datos de las últimas 24 horas." },
    { ancla: "tarjetas-lotes", titulo: "Lotes por atención", texto: "Cuántos hay en cada estado y, a la vista, los que tienen avisos. En Tabla se ordenan y se descargan como CSV." },
    { ancla: "nuevo-lote", titulo: "Nuevo lote", texto: "Se dibuja por esquinas, como círculo o desde un archivo KML, KMZ o GeoJSON." },
    { ancla: "sitios", titulo: "Sitios", texto: `${AYUDA.sitio} Se puede crear antes de tener el equipo.` },
    { ancla: "lluvia", titulo: "Lluvia del campo", texto: "Lo cargado en la campaña. Vale para todos los lotes a cielo abierto; en un lote se puede poner otro valor desde su ficha." },
  ],
  lote: [
    { ancla: "hoy", titulo: "Hoy", texto: "Los avisos del lote, si le falta agua y cuándo fue el último riego o lluvia. Si falta un dato, dice cuál." },
    { ancla: "seguimiento", titulo: "Ciclo y agua", texto: "Cuánta agua consumiría esta semana y, si cambia de etapa, en cuál está. Mejora si anotás la siembra o el estado fenológico." },
    { ancla: "cultivo", titulo: "Cultivo", texto: "El marco de plantación y el sistema de riego se usan para pasar las horas de riego a mm." },
    { ancla: "eventos", titulo: "Riegos y lluvias", texto: AYUDA.eventos },
    { ancla: "cuaderno", titulo: "Cuaderno", texto: "Registro con fecha: aplicaciones, fertilización, labores, cosecha, daños y observaciones." },
    { ancla: "informe", titulo: "Informe", texto: "Lo medido y lo cargado en un día, una semana, un mes o la campaña, para guardar en PDF o imprimir." },
  ],
  sitio: [
    { ancla: "ahora", titulo: "Ahora", texto: "La última lectura y su nivel. El ⓘ explica cada índice." },
    { ancla: "periodo", titulo: "Período", texto: "Cambia las fechas de los gráficos, del resumen y de la descarga." },
    { ancla: "calibracion", titulo: "Calibración y suelo", texto: "La calibración pasa los mV de cada sonda a humedad. Sin ella, el gráfico muestra mV." },
    { ancla: "descarga", titulo: "Descarga", texto: "Todas las lecturas del período, sin promediar: planilla de cálculo o CSV." },
    { ancla: "avisarme", titulo: "Avisarme", texto: "Arma una alerta para este sitio. El aviso llega a la app del teléfono." },
    { ancla: "gestion", titulo: "Sitio", texto: "Cambia el nombre y la ubicación del sitio, y ubica, cambia o quita su equipo." },
  ],
  equipo: [
    { ancla: "estado-equipo", titulo: "Estado", texto: "Si transmite a tiempo y qué revisar cuando algo falla." },
    { ancla: "accesos-equipo", titulo: "Quién tiene acceso", texto: "Suma personas con su correo, como editoras o solo para ver. A quien no tiene cuenta se le deja una invitación." },
  ],
  calibracion: [
    { ancla: "sonda", titulo: "Sonda", texto: "Cada sonda se calibra por separado, con el suelo de su profundidad." },
    { ancla: "curva", titulo: "Curva del sensor", texto: "Pasa los mV a humedad con los puntos cargados. Fuera del rango validado, el valor tiene más error." },
    { ancla: "punto", titulo: "Agregar un punto", texto: "Una muestra de suelo con su humedad medida y el mV de esa hora. Desde 3 puntos se estima el error." },
    { ancla: "niveles", titulo: "Niveles del suelo", texto: "PMP y CC definen el agua útil. Se cargan o se estiman por textura." },
  ],
  alertas: [
    { ancla: "nueva-alerta", titulo: "Nueva alerta", texto: "Elegís qué vigilar, dónde y desde qué valor. Antes de guardar, dice cuántas veces habría avisado en los últimos 30 días." },
    { ancla: "mis-alertas", titulo: "Mis alertas", texto: "El interruptor pausa una alerta sin borrarla. Los avisos llegan a la app, con las notificaciones permitidas." },
    { ancla: "registro", titulo: "Registro", texto: "Los avisos que ya salieron. Quedan aunque borres la alerta." },
  ],
  dibujar: [
    { ancla: "forma", titulo: "Forma", texto: "Esquinas: un clic por esquina. Círculo: un clic en el centro y otro en el borde, para pivotes." },
    { ancla: "mapa", titulo: "Ajustar", texto: "Arrastrá una esquina, el centro o el borde para corregir el dibujo. La superficie se calcula sola." },
    { ancla: "importar", titulo: "Archivo o coordenadas", texto: "Si el lote ya está dibujado en Google Earth o QGIS, cargalo desde el archivo." },
  ],
} as const satisfies Record<string, readonly Paso[]>;

export type ClaveGuia = keyof typeof GUIAS;
