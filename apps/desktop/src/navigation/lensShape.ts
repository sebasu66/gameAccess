/**
 * La silueta de la lupa, dibujada por Seba (2026-11-19) sobre lo que generaba la app y devuelta en
 * `examples/lupa-generada.svg`. Acá va tal cual: **no se vuelve a dibujar por cuentas**, se usa como plantilla y se
 * lleva a su lugar con una sola transformación.
 *
 * Dos piezas:
 *  - `LENS_GOO`: la gota entera. Es UNA sola forma —la píldora de la fila y el bulbo son lo mismo—, así que no hay
 *    costura ni borde por dentro, que era el problema de la versión anterior. Se pinta con el degradé que se va
 *    hacia la derecha (`LENS_FADE`), de modo que esa mitad deja ver lo que hay detrás.
 *  - `LENS_RAIL`: el riel por donde se acomodan los subítems. Se extiende **más allá** de la lupa a propósito: los
 *    que caen afuera no se ven, y el desplazamiento los trae al centro.
 *
 * Todo está en las coordenadas del dibujo. `LENS_EYE` es el ojo de ese dibujo —el centro del arco que rodea al icono
 * de la fila— y es lo que se hace coincidir con el ojo de verdad al colocarlo.
 */

/** El ojo del dibujo: centro y radio del arco que rodea al icono de la fila elegida. */
export const LENS_EYE = { x: 73, y: 229.72, r: 42.292294 };

/**
 * El relleno de la gota: el color que puso Seba, pero el degradé corrido a la derecha.
 *
 * Tal como él lo dibujó, el relleno ya es transparente en x 518, y la columna del menú termina ahí nomás: todo lo
 * que asoma sobre el contenido cae en la cola y el cuerpo no se ve («¿dónde carajo está la lupa?», 2026-11-19).
 * Con el degradé acá, el bulbo llega macizo desde el mango y se abre **justo sobre los subítems**: la lista arranca
 * donde el relleno deja de ser macizo y para la mitad de cada palabra ya no hay fondo (Seba, 2026-11-20). Esos dos
 * números son además los que colocan la lista, así que moverlos mueve las dos cosas juntas. El color sale
 * del sabor (`--ga-lens-body`): el #1a1a1a del dibujo es el mismo oscuro que el fondo de la app y el cuerpo
 * desaparecía, aunque estuviera dibujado.
 */
export const LENS_FILL = { opaqueUntil: 470, goneAt: 532 };

/** Por dónde se va el relleno hacia la derecha, en coordenadas del dibujo. */
export const LENS_FADE = { x1: 518.71075, y1: 228.06612, x2: 663.37189, y2: 228.33058 };

export const LENS_GOO = "m 644.31027,92.819037 c -0.88573,0.04415 -47.0248,3.435898 -48.89473,3.789753 -13.41178,2.537972 -48.69027,12.05458 -56.37182,14.38562 -63.75029,19.34555 -113.96587,84.60458 -227.92883,89.21927 -70.88884,2.87049 -120.38015,-0.26446 -120.38015,-0.26446 -71.89693,0 -80.35626,-8.44922 -114.190105,-8.44922 -23.357415,0 -42.292294,17.11112 -42.292294,38.21875 0,21.10763 18.934879,38.21875 42.292294,38.21875 33.833845,0 42.294975,-8.90963 114.190105,-8.44922 0,0 78.8969,-1.73612 123.89196,0.79339 125.36127,7.04751 167.60017,55.28831 226.05595,72.96958 10.30153,3.11593 37.43586,9.01256 52.2109,10.96241 3.07827,0.40624 50.84321,1.96347 52.58454,1.96624";

export const LENS_RAIL = "m 659.04137,373.93387 c -0.93066,-0.48212 -22.86575,-8.05256 -43.30468,-18.33659 -21.85296,-10.9955 -42.29845,-24.75232 -43.2386,-25.34492 -65.17583,-41.0818 -62.05911,-164.48213 -0.98243,-216.71043 1.11157,-0.95053 18.81887,-14.077393 40.43954,-25.065943 23.50927,-11.948413 51.18605,-21.694129 52.60776,-22.412092";
