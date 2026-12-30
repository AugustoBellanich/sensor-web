// El color de un dato según el modo. En la web es una variable de CSS: al cambiar de modo se repinta todo sin recargar,
// y lo que va dentro de `.tema-claro` (la hoja del informe, que se imprime) queda siempre en claro.
import { TONOS } from "@/tema/tonos";

type Claro = keyof typeof TONOS;
const variable = (claro: string) => `--t-${claro.slice(1)}`;

/** El color para usar en style, fill, stroke…: la variable si cambia con el modo, o el mismo color. */
export const tono = (claro: string): string => (claro in TONOS ? `var(${variable(claro)})` : claro);

/** El color como #rrggbb en el modo dado, para lo que no lee variables: el lienzo del mapa y las cuentas de contraste. */
export function hexTono(color: string, oscuro: boolean): string {
  const claro = color.startsWith("var(--t-") ? `#${color.slice(8, 14)}` : color;
  return oscuro && claro in TONOS ? TONOS[claro as Claro] : claro;
}

/** Las variables de los dos modos. Se agregan una vez, antes de dibujar (main.tsx). */
export function hojaDeTonos(): string {
  const de = (oscuro: boolean) => Object.entries(TONOS).map(([c, o]) => `${variable(c)}:${oscuro ? o : c}`).join(";");
  return `:root,.tema-claro{${de(false)}}:root[data-tema="oscuro"]{${de(true)}}`;
}
