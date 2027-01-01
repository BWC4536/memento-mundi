import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { animate, AnimatePresence, motion, useInView, useMotionValue, useMotionValueEvent, useTransform } from "framer-motion";
import { RotateCcw, RotateCw } from "lucide-react";
import { euros, OBJECTS, OBJECT_IDS, objectSrc, PACKS, packsWith, type ObjectId, type PackId } from "./catalog";
import { degreesOf, PX_PER_FRAME, SPIN_FRAMES } from "./spin";
import SpinObject, { loadStrip } from "./SpinObject";
import { useCalm } from "./useCalm";

type Props = { selected: ObjectId; onSelect: (id: ObjectId) => void; onShowPack: (id: PackId | null) => void };

/** «Cógelo y gíralo»: un objeto sobre un plato que gira con el dedo, el ratón, las flechas o los botones. */
export default function SpinStage({ selected, onSelect, onShowPack }: Props) {
  const calm = useCalm();
  const sectionRef = useRef<HTMLElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const near = useInView(sectionRef, { once: true, margin: "600px 0px" });
  const seen = useInView(sectionRef, { once: true, amount: 0.45 });
  const turn = useMotionValue(0);
  const plate = useTransform(turn, (value) => -value * (360 / SPIN_FRAMES));
  const drag = useRef<{ id: number; x: number; from: number; moved: boolean; lastX: number; lastTime: number; speed: number } | null>(null);
  const object = OBJECTS[selected];
  const inPacks = packsWith(selected);

  // El color anterior se queda debajo mientras el nuevo lo cubre en círculo.
  const [colors, setColors] = useState({ under: object.color, over: object.color });
  if (colors.over !== object.color) setColors({ under: colors.over, over: object.color });

  // Cada objeto llega girando y se para de frente.
  useEffect(() => {
    if (calm || !seen) { turn.set(0); return; }
    turn.set(-SPIN_FRAMES * 0.6);
    const arrival = animate(turn, 0, { duration: 1.1, ease: [0.22, 1, 0.36, 1] });
    return () => arrival.stop();
  }, [selected, seen, calm, turn]);

  useMotionValueEvent(turn, "change", (value) => {
    const degrees = degreesOf(value);
    handleRef.current?.setAttribute("aria-valuenow", String(degrees));
    handleRef.current?.setAttribute("aria-valuetext", `${degrees} grados`);
  });

  const turnBy = (frames: number) => {
    const target = Math.round(turn.get()) + frames;
    if (calm) { turn.stop(); turn.set(target); } else animate(turn, target, { type: "spring", stiffness: 170, damping: 24 });
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || drag.current) return;
    turn.stop();
    drag.current = { id: event.pointerId, x: event.clientX, from: turn.get(), moved: false, lastX: event.clientX, lastTime: event.timeStamp, speed: 0 };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const grip = drag.current;
    if (!grip || grip.id !== event.pointerId) return;
    if (!grip.moved && Math.abs(event.clientX - grip.x) > 4) {
      grip.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (!grip.moved) return;
    const elapsed = event.timeStamp - grip.lastTime;
    if (elapsed > 0) {
      grip.speed = 0.6 * ((event.clientX - grip.lastX) / elapsed) + 0.4 * grip.speed;
      grip.lastX = event.clientX;
      grip.lastTime = event.timeStamp;
    }
    turn.set(grip.from + (event.clientX - grip.x) / PX_PER_FRAME);
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const grip = drag.current;
    if (!grip || grip.id !== event.pointerId) return;
    drag.current = null;
    // Sigue un poco con el impulso, salvo que se haya parado antes de soltar.
    const velocity = event.timeStamp - grip.lastTime < 80 ? (grip.speed * 1000) / PX_PER_FRAME : 0;
    if (!calm && grip.moved && Math.abs(velocity) > 4) animate(turn, turn.get(), { type: "inertia", velocity, power: 0.35, timeConstant: 320, modifyTarget: Math.round });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const steps: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 };
    if (event.key in steps) { event.preventDefault(); turnBy(steps[event.key]); }
    if (event.key === "Home") { event.preventDefault(); turnBy(-Math.round(turn.get()) % SPIN_FRAMES); }
  };

  return (
    <section ref={sectionRef} id="objetos" aria-labelledby="objetos-title" className="store-stage scroll-mt-6" style={{ backgroundColor: colors.under }}>
      <motion.span
        key={colors.over}
        aria-hidden
        className="store-stage-color"
        style={{ backgroundColor: colors.over }}
        initial={{ scale: calm ? 1 : 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: calm ? 0 : 0.6, ease: [0.22, 1, 0.36, 1] }}
      />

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
          <AnimatePresence initial={false}>
            <motion.div
              key={selected}
              className="absolute inset-0"
              initial={calm ? false : { y: "-34%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ opacity: 0, scale: 0.9, transition: { duration: calm ? 0 : 0.14 } }}
              transition={calm ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 21, opacity: { duration: 0.12 } }}
            >
              <SpinObject id={selected} turn={turn} load={near} />
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="store-stage-turns">
          <button type="button" className="store-round" aria-label="Girar a la izquierda" onClick={() => turnBy(-3)}><RotateCcw size={20} aria-hidden /></button>
          <button type="button" className="store-round" aria-label="Girar a la derecha" onClick={() => turnBy(3)}><RotateCw size={20} aria-hidden /></button>
        </div>
      </div>

      <div className="store-stage-info" aria-live="polite">
        <h3 className="![font-size:clamp(1.65rem,2.5vw,2.1rem)] !leading-[1.06]">{object.name}</h3>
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
            aria-label={OBJECTS[id].name}
            aria-pressed={id === selected}
            className="store-pick"
            onClick={() => onSelect(id)}
            onPointerEnter={() => { if (near) loadStrip(id).catch(() => undefined); }}
            onFocus={() => { if (near) loadStrip(id).catch(() => undefined); }}
          >
            {id === selected && <motion.span layoutId="store-pick" aria-hidden className="store-pick-mark" transition={calm ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} />}
            <img src={objectSrc(id)} alt="" width={1000} height={1000} loading="lazy" decoding="async" draggable={false} />
          </button>
        ))}
      </div>
    </section>
  );
}
