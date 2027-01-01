/** Giro de un objeto: 24 fotos en redondo, guardadas en una tira de 6 columnas por 4 filas. */
export const SPIN_FRAMES = 24;
export const SPIN_COLUMNS = 6;
export const SPIN_ROWS = 4;
/** Píxeles de arrastre por foto: cruzar el escenario da algo más de una vuelta. */
export const PX_PER_FRAME = 16;

/** Foto que toca para un giro acumulado (puede ser negativo o de varias vueltas). */
export const frameOf = (turn: number) => ((Math.round(turn) % SPIN_FRAMES) + SPIN_FRAMES) % SPIN_FRAMES;
export const degreesOf = (turn: number) => frameOf(turn) * (360 / SPIN_FRAMES);
/** `background-position` de una foto dentro de la tira. */
export const framePosition = (frame: number) =>
  `${((frame % SPIN_COLUMNS) * 100) / (SPIN_COLUMNS - 1)}% ${(Math.floor(frame / SPIN_COLUMNS) * 100) / (SPIN_ROWS - 1)}%`;
