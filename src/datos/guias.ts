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
    { ancla: "favorito", titulo: "Favoritos", texto: "Marcá un campo con la estrella para verlo arriba de todos. Se recuerda en este navegador." },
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
    { ancla: "capas", titulo: "Capas de los lotes", texto: "Pinta cada lote según lo elegido: avisos, agua útil, riego, cultivo o cuaderno." },
    { ancla: "leyenda", titulo: "Leyenda", texto: "Qué significa cada color. En gris, los lotes sin dato o con el último dato de más de 24 horas." },
    { ancla: "tarjetas-lotes", titulo: "Lotes por atención", texto: "Cuántos hay en cada estado y, a la vista, los que tienen avisos. El botón muestra todos." },
    { ancla: "tabla", titulo: "Tabla", texto: "Los mismos datos en columnas, para ordenar y descargar como CSV." },
    { ancla: "nuevo-lote", titulo: "Nuevo lote", texto: "Se dibuja por esquinas, como círculo o desde un archivo KML, KMZ o GeoJSON." },
    { ancla: "sitios", titulo: "Sitios", texto: `${AYUDA.sitio} Se puede crear antes de tener el equipo.` },
    { ancla: "cargar-riego", titulo: "Cargar riego", texto: "Para los lotes elegidos o una unidad de riego." },
    { ancla: "pronostico", titulo: "Pronóstico de la zona", texto: "Siete días y avisos de helada, pulverización y lluvia. El gráfico de 72 h se abre solo si hay riesgo." },
    { ancla: "lluvia", titulo: "Lluvia del campo", texto: "Lo cargado en la campaña. Vale para todos los lotes a cielo abierto; en un lote se puede poner otro valor desde su ficha." },
    { ancla: "red", titulo: "Red del campo", texto: "Cuántos equipos están al día y cuáles piden atención." },
  ],
  lote: [
    { ancla: "hoy", titulo: "Hoy", texto: "Los avisos del lote, si le falta agua y cuándo fue el último riego o lluvia. Si falta un dato, dice cuál." },
    { ancla: "sitios", titulo: "Sitios del lote", texto: "Abrí un sitio para ver sus gráficos y descargar sus lecturas." },
    { ancla: "seguimiento", titulo: "Etapa y agua", texto: "Cuánta agua consumiría esta semana y, si cambia de etapa, en cuál está. Mejora si anotás la siembra o el estado fenológico." },
    { ancla: "cultivo", titulo: "Cultivo", texto: "Cultivo, variedad y marco de plantación. El marco se usa para pasar el riego por goteo a mm." },
    { ancla: "riego", titulo: "Riego del lote", texto: "Con el sistema cargado, las horas de riego se pasan a mm." },
    { ancla: "eventos", titulo: "Riegos y lluvias", texto: AYUDA.eventos },
    { ancla: "cuaderno", titulo: "Cuaderno", texto: "Registro con fecha: aplicaciones, fertilización, labores, cosecha, daños y observaciones." },
  ],
  sitio: [
    { ancla: "ahora", titulo: "Ahora", texto: "La última lectura y su nivel. El ⓘ explica cada índice." },
    { ancla: "periodo", titulo: "Período", texto: "Cambia las fechas de los gráficos, del resumen y de la descarga." },
    { ancla: "calibracion", titulo: "Calibración y suelo", texto: "La calibración pasa los mV de cada sonda a humedad. Sin ella, el gráfico muestra mV." },
    { ancla: "descarga", titulo: "Descarga", texto: "Todas las lecturas del período, sin promediar: planilla de cálculo o CSV." },
  ],
  dibujar: [
    { ancla: "forma", titulo: "Forma", texto: "Esquinas: un clic por esquina. Círculo: un clic en el centro y otro en el borde, para pivotes." },
    { ancla: "mapa", titulo: "Ajustar", texto: "Arrastrá una esquina, el centro o el borde para corregir el dibujo. La superficie se calcula sola." },
    { ancla: "importar", titulo: "Archivo o coordenadas", texto: "Si el lote ya está dibujado en Google Earth o QGIS, cargalo desde el archivo." },
  ],
} as const satisfies Record<string, readonly Paso[]>;

export type ClaveGuia = keyof typeof GUIAS;
