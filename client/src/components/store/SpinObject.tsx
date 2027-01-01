import { useEffect, useRef, useState } from "react";
import { useIsPresent, useMotionValueEvent, type MotionValue } from "framer-motion";
import { objectSrc, spinSrc, type ObjectId } from "./catalog";
import { frameOf, framePosition, SPIN_COLUMNS, SPIN_ROWS } from "./spin";

/** Descarga y decodifica una tira de giro (una sola vez por objeto). */
const strips = new Map<ObjectId, Promise<void>>();
export function loadStrip(id: ObjectId) {
  const known = strips.get(id);
  if (known) return known;
  const image = new Image();
  image.src = spinSrc(id);
  const loading = image.decode();
  strips.set(id, loading);
  // Si falla (sin conexión), se podrá volver a intentar; mientras, se queda la foto fija.
  loading.catch(() => strips.delete(id));
  return loading;
}

/** Una foto del objeto, la que toca según el giro. Cambia la foto sin volver a pintar React. */
export default function SpinObject({ id, turn, load }: { id: ObjectId; turn: MotionValue<number>; load: boolean }) {
  const sheet = useRef<HTMLDivElement>(null);
  const present = useIsPresent();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!load) return;
    let ignore = false;
    loadStrip(id).then(() => { if (!ignore) setReady(true); }, () => undefined);
    return () => { ignore = true; };
  }, [id, load]);

  useMotionValueEvent(turn, "change", (value) => {
    if (present && sheet.current) sheet.current.style.backgroundPosition = framePosition(frameOf(value));
  });

  return (
    <div className="pointer-events-none relative aspect-square w-full select-none">
      {ready ? (
        <div
          ref={sheet}
          className="absolute inset-0"
          style={{ backgroundImage: `url(${spinSrc(id)})`, backgroundSize: `${SPIN_COLUMNS * 100}% ${SPIN_ROWS * 100}%`, backgroundPosition: framePosition(frameOf(turn.get())) }}
        />
      ) : (
        <img src={objectSrc(id)} alt="" width={1000} height={1000} loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full" />
      )}
    </div>
  );
}
