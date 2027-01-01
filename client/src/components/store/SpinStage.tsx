import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { animate, AnimatePresence, motion, useInView, useMotionValue, useMotionValueEvent, useTransform, type AnimationPlaybackControls } from "framer-motion";
import { MoveHorizontal, RotateCcw, RotateCw } from "lucide-react";
import { euros, OBJECTS, OBJECT_IDS, objectSrc, PACKS, packsWith, type ObjectId, type PackId } from "./catalog";
import { degreesOf, SPIN_FRAMES } from "./spin";
import SpinObject, { fetchStrip, loadStrip } from "./SpinObject";
import StageColor from "./StageColor";
import { useCalm } from "./useCalm";

type Props = { selected: ObjectId; onSelect: (id: ObjectId) => void; onShowPack: (id: PackId | null) => void };
type Grip = { id: number; x: number; from: number; pxPerFrame: number; moved: boolean; lastX: number; lastTime: number; speed: number };

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
const EASE_IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

/** Segundos en los que el impulso cae a un tercio. */
const GLIDE = 0.34;

/** El relevo: el plato se lleva un objeto por un lado y trae el otro por el contrario. */
const relay = {
  enter: (side: number) => ({ x: `${side * 46}%`, opacity: 0 }),
  rest: { x: "0%", opacity: 1, transition: { x: { type: "spring", duration: 0.6, bounce: 0.14 }, opacity: { duration: 0.16 } } },
  leave: (side: number) => ({ x: `${side * -40}%`, opacity: 0, transition: { duration: 0.2, ease: EASE_OUT } }),
} as const;

/** «Cógelo y gíralo»: un objeto sobre un plato que gira con el dedo, el ratón, las flechas o los botones. */
export default function SpinStage({ selected, onSelect, onShowPack }: Props) {
  const calm = useCalm();
  const sectionRef = useRef<HTMLElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const near = useInView(sectionRef, { once: true, margin: "600px 0px" });
  const seen = useInView(handleRef, { once: true, amount: 0.7 });
  const turn = useMotionValue(0);
  const plate = useTransform(turn, (value) => -value * (360 / SPIN_FRAMES));
  const lift = useMotionValue(1);
  const grip = useRef<Grip | null>(null);
  const object = OBJECTS[selected];
  const inPacks = packsWith(selected);

  // Qué objeto hay en el plato: el elegido, en cuanto su tira está lista (o si tarda demasiado).
  const [stage, setStage] = useState({ id: selected, side: 1 });
  useEffect(() => {
    if (stage.id === selected) return;
    let ignore = false;
    const swap = () => { if (!ignore) setStage({ id: selected, side: OBJECT_IDS.indexOf(selected) > OBJECT_IDS.indexOf(stage.id) ? 1 : -1 }); };
    if (!near) { swap(); return; }
    const patience = window.setTimeout(swap, 600);
    loadStrip(selected).then(swap, swap);
    return () => { ignore = true; window.clearTimeout(patience); };
  }, [selected, stage.id, near]);

  // Con el escenario cerca se baja la tira del objeto elegido y luego, de una en una, las demás.
  useEffect(() => {
    if (!near) return;
    let ignore = false;
    const thrifty = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    (async () => {
      await loadStrip(selected).catch(() => undefined);
      for (const id of OBJECT_IDS) { if (ignore || thrifty) return; await fetchStrip(id).catch(() => undefined); }
    })();
    return () => { ignore = true; };
    // Solo al acercarse: los cambios de objeto ya piden la suya.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near]);

  // La pista: «Arrástralo», una sola vez, hasta que la persona lo toca.
  const [hint, setHint] = useState<"pending" | "shown" | "done">("pending");
  const endHint = () => setHint("done");
  const hintX = useTransform(turn, (value) => { const rest = value - Math.round(value / SPIN_FRAMES) * SPIN_FRAMES; return Math.max(-44, Math.min(44, rest * 16)); });
  const motionRef = useRef<AnimationPlaybackControls | null>(null);

  // Cada objeto llega con el giro del plato y se para de frente.
  const firstStage = useRef(stage);
  useLayoutEffect(() => {
    if (stage === firstStage.current) return;
    turn.stop();
    turn.set(calm ? 0 : stage.side * 9);
    if (calm) return;
    const arrival = animate(turn, 0, { duration: 0.95, ease: EASE_OUT });
    return () => arrival.stop();
  }, [stage, calm, turn]);

  // La primera vez que se ve: una vuelta entera y un vaivén que enseña el gesto.
  useEffect(() => {
    if (!seen || hint !== "pending") return;
    if (calm) { setHint("shown"); return; }
    let ignore = false;
    loadStrip(selected).catch(() => undefined).then(async () => {
      if (ignore) return;
      const play = (to: number | number[], duration: number) => { motionRef.current = animate(turn, to, { duration, ease: EASE_IN_OUT }); return motionRef.current; };
      await play(SPIN_FRAMES, 1.6);
      if (ignore) return;
      turn.set(0);
      setHint("shown");
    });
    return () => { ignore = true; motionRef.current?.stop(); };
  }, [seen, hint, calm, selected, turn]);
  useEffect(() => {
    if (hint !== "shown" || calm) return;
    const sway = animate(turn, [0, 2.6, -2.6, 0], { delay: 0.35, duration: 1.7, ease: "easeInOut" });
    const bye = window.setTimeout(endHint, 3600);
    return () => { sway.stop(); window.clearTimeout(bye); };
  }, [hint, calm, turn]);

  useMotionValueEvent(turn, "change", (value) => {
    const degrees = degreesOf(value);
    handleRef.current?.setAttribute("aria-valuenow", String(degrees));
    handleRef.current?.setAttribute("aria-valuetext", `${degrees} grados`);
  });

  const turnBy = (frames: number) => {
    endHint();
    const target = Math.round(turn.get()) + frames;
    turn.stop();
    if (calm) turn.set(target); else animate(turn, target, { type: "spring", duration: 0.5, bounce: 0.1 });
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || grip.current) return;
    endHint();
    motionRef.current?.stop();
    turn.stop();
    // Cruzar el escenario de lado a lado es una vuelta completa, en cualquier pantalla.
    const pxPerFrame = event.currentTarget.getBoundingClientRect().width / SPIN_FRAMES;
    grip.current = { id: event.pointerId, x: event.clientX, from: turn.get(), pxPerFrame, moved: false, lastX: event.clientX, lastTime: event.timeStamp, speed: 0 };
    if (!calm) animate(lift, 1.035, { type: "spring", duration: 0.3, bounce: 0.2 });
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const held = grip.current;
    if (!held || held.id !== event.pointerId) return;
    if (!held.moved) {
      if (Math.abs(event.clientX - held.x) < 4) return;
      // El recorrido empieza aquí: los píxeles que tardó en decidirse no cuentan y no hay salto.
      Object.assign(held, { moved: true, x: event.clientX, from: turn.get(), lastX: event.clientX, lastTime: event.timeStamp });
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    const elapsed = event.timeStamp - held.lastTime;
    if (elapsed > 0) Object.assign(held, { speed: (event.clientX - held.lastX) / Math.max(elapsed, 8), lastX: event.clientX, lastTime: event.timeStamp });
    turn.set(held.from + (event.clientX - held.x) / held.pxPerFrame);
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const held = grip.current;
    if (!held || held.id !== event.pointerId) return;
    grip.current = null;
    if (!calm) animate(lift, 1, { type: "spring", duration: 0.45, bounce: 0.25 });
    if (!held.moved) return;
    // Sigue con el impulso del dedo; si se paró antes de soltar o el navegador cortó el gesto, se queda donde está.
    const rested = event.type === "pointercancel" || event.timeStamp - held.lastTime > 50;
    const velocity = rested ? 0 : Math.max(-110, Math.min(110, (held.speed * 1000) / held.pxPerFrame));
    if (calm || Math.abs(velocity) < 3) { turn.set(Math.round(turn.get())); return; }
    // Frenado natural: arranca a la velocidad del dedo y acaba justo en una foto (a mano: la inercia de la librería no arranca si parte de su propio valor).
    animate(turn, Math.round(turn.get() + velocity * GLIDE), { duration: GLIDE * 6, ease: (progress) => (1 - Math.exp(-6 * progress)) / (1 - Math.exp(-6)) });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 };
    if (event.key in steps) { event.preventDefault(); turnBy(steps[event.key]); }
    if (event.key === "Home") { event.preventDefault(); turnBy(-Math.round(turn.get()) % SPIN_FRAMES); }
  };

  return (
    <section ref={sectionRef} id="objetos" aria-labelledby="objetos-title" className="store-stage scroll-mt-6">
      <StageColor color={object.color} from={`[data-pick="${selected}"]`} />

      <h2 id="objetos-title" className="store-stage-title ![font-size:clamp(3rem,8vw,7rem)] !leading-[.98]">Cógelo<br />y gíralo.</h2>

      <div className="store-stage-plate">
        <div aria-hidden className="store-plate">
          <div className="store-plate-top">
            <motion.svg viewBox="0 0 200 200" style={{ rotate: plate }}>
              {Array.from({ length: SPIN_FRAMES }, (_, tick) => (
                <line key={tick} x1="100" y1={tick % 6 ? 9 : 5} x2="100" y2={tick % 6 ? 17 : 23} transform={`rotate(${tick * 15} 100 100)`} stroke="currentColor" strokeWidth={tick % 6 ? 1.2 : 2.6} />
              ))}
            </motion.svg>
          </div>
        </div>
        <div
          ref={handleRef}
          role="slider"
          tabIndex={0}
          aria-label={`Girar ${object.the}`}
          aria-valuemin={0}
          aria-valuemax={345}
          aria-valuenow={0}
          aria-valuetext="0 grados"
          className="store-stage-handle"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onKeyDown={onKeyDown}
        >
          <motion.div className="store-stage-lift" style={{ scale: lift }}>
            <AnimatePresence initial={false} custom={stage.side}>
              <motion.div key={stage.id} className="absolute inset-0" custom={stage.side} variants={relay} initial="enter" animate="rest" exit="leave">
                <SpinObject id={stage.id} turn={turn} load={near} />
              </motion.div>
            </AnimatePresence>
          </motion.div>
          <AnimatePresence>
            {hint === "shown" && (
              <motion.div aria-hidden className="store-hint" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }} transition={{ duration: 0.22, ease: EASE_OUT }}>
                <motion.span style={calm ? undefined : { x: hintX }}><MoveHorizontal size={20} strokeWidth={2.4} />Arrástralo</motion.span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="store-stage-turns">
          <button type="button" className="store-round" aria-label="Girar a la izquierda" onClick={() => turnBy(-3)}><RotateCcw size={20} aria-hidden /></button>
          <button type="button" className="store-round" aria-label="Girar a la derecha" onClick={() => turnBy(3)}><RotateCw size={20} aria-hidden /></button>
        </div>
      </div>

      <div className="store-stage-info" aria-live="polite">
        <h3 className="![font-size:clamp(1.35rem,6vw,1.65rem)] sm:![font-size:clamp(1.65rem,2.5vw,2.1rem)] !leading-[1.06]">{object.name}</h3>
        <p className="store-stage-line">{object.line}</p>
        <ul className="store-stage-packs" aria-label="Packs que lo traen">
          {inPacks.length === 6 ? (
            <li><button type="button" className="store-chip" onClick={() => onShowPack(null)}>En los seis packs</button></li>
          ) : inPacks.map((id) => (
            <li key={id}><button type="button" className="store-chip" onClick={() => onShowPack(id)}>{PACKS[id].name.replace("Pack ", "")}, {euros(PACKS[id].price)}</button></li>
          ))}
        </ul>
      </div>

      <div className="store-stage-picker" role="group" aria-label="Elige un objeto">
        {OBJECT_IDS.map((id) => (
          <button
            key={id}
            type="button"
            data-pick={id}
            aria-label={OBJECTS[id].name}
            aria-pressed={id === selected}
            className="store-pick"
            onClick={() => { endHint(); onSelect(id); }}
            onPointerEnter={() => { if (near) loadStrip(id).catch(() => undefined); }}
            onFocus={() => { if (near) loadStrip(id).catch(() => undefined); }}
          >
            {id === selected && <motion.span layoutId="store-pick" aria-hidden className="store-pick-mark" transition={calm ? { duration: 0 } : { type: "spring", duration: 0.4, bounce: 0.18 }} />}
            <img src={objectSrc(id)} alt="" width={1000} height={1000} loading="lazy" decoding="async" draggable={false} />
          </button>
        ))}
      </div>
    </section>
  );
}
