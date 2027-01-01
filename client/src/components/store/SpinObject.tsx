import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useIsPresent, useMotionValueEvent, type MotionValue } from "framer-motion";
import { objectSrc, spinSrc, type ObjectId } from "./catalog";
import { frameOf, SPIN_COLUMNS, SPIN_ROWS } from "./spin";

/** Tiras de giro: el archivo se baja una vez; decodificadas (unos 26 MB cada una) solo quedan las últimas. */
const KEEP = 3;
const files = new Map<ObjectId, Promise<Blob>>();
const decoding = new Map<ObjectId, Promise<void>>();
const strips = new Map<ObjectId, ImageBitmap>();

export function fetchStrip(id: ObjectId) {
  const known = files.get(id);
  if (known) return known;
  const file = fetch(spinSrc(id)).then((response) => { if (!response.ok) throw new Error(`Tira de giro: ${response.status}`); return response.blob(); });
  files.set(id, file);
  // Si falla (sin conexión), se podrá volver a intentar; mientras, se queda la foto fija.
  file.catch(() => files.delete(id));
  return file;
}

/** Deja la tira lista para pintar. Se decodifica fuera del hilo principal: no corta la animación en curso. */
export function loadStrip(id: ObjectId): Promise<void> {
  const ready = strips.get(id);
  if (ready) { strips.delete(id); strips.set(id, ready); return Promise.resolve(); }
  const known = decoding.get(id);
  if (known) return known;
  const task = fetchStrip(id).then((file) => createImageBitmap(file)).then((bitmap) => {
    strips.set(id, bitmap);
    Array.from(strips).slice(0, -KEEP).forEach(([old, spare]) => { strips.delete(old); spare.close(); });
  }).finally(() => decoding.delete(id));
  decoding.set(id, task);
  return task;
}

/**
 * Una foto del objeto, la que toca según el giro. Se pinta en un lienzo con la tira ya decodificada:
 * no parpadea al cambiar de foto ni vuelve a pintar React.
 */
export default function SpinObject({ id, turn, load }: { id: ObjectId; turn: MotionValue<number>; load: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(-1);
  const present = useIsPresent();
  const [ready, setReady] = useState(() => strips.has(id));
  // Si la tira llega tarde, la foto fija se funde con ella en vez de saltar.
  const [late] = useState(!ready);

  useEffect(() => {
    if (!load || ready) return;
    let ignore = false;
    loadStrip(id).then(() => { if (!ignore) setReady(true); }, () => undefined);
    return () => { ignore = true; };
  }, [id, load, ready]);

  const draw = (value: number) => {
    const frame = frameOf(value);
    if (frame === drawn.current) return;
    const strip = strips.get(id);
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    // Se soltó para ahorrar memoria mientras seguía en pantalla: se pide otra vez y se queda la última foto.
    if (!strip) { void loadStrip(id).catch(() => undefined); return; }
    const { width, height } = context.canvas;
    const cellWidth = strip.width / SPIN_COLUMNS;
    const cellHeight = strip.height / SPIN_ROWS;
    context.clearRect(0, 0, width, height);
    context.drawImage(strip, (frame % SPIN_COLUMNS) * cellWidth, Math.floor(frame / SPIN_COLUMNS) * cellHeight, cellWidth, cellHeight, 0, 0, width, height);
    drawn.current = frame;
  };
  useLayoutEffect(() => { if (ready) draw(turn.get()); });
  useMotionValueEvent(turn, "change", (value) => { if (present) draw(value); });

  return (
    <div className="store-spin" data-ready={ready || undefined}>
      <canvas ref={canvas} width={520} height={520} />
      {late && <img src={objectSrc(id)} alt="" width={1000} height={1000} loading="lazy" decoding="async" draggable={false} />}
    </div>
  );
}
