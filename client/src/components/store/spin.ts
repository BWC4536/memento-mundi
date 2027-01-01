/** Giro de un objeto: 24 fotos en redondo, guardadas en una tira de 6 columnas por 4 filas. */
export const SPIN_FRAMES = 24;
export const SPIN_COLUMNS = 6;
export const SPIN_ROWS = 4;
/** Foto que toca para un giro acumulado (puede ser negativo o de varias vueltas). */
export const frameOf = (turn: number) => ((Math.round(turn) % SPIN_FRAMES) + SPIN_FRAMES) % SPIN_FRAMES;
export const degreesOf = (turn: number) => frameOf(turn) * (360 / SPIN_FRAMES);
