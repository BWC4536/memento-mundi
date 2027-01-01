import { useEffect, useRef, type CSSProperties } from "react";
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from "framer-motion";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { OBJECTS, objectSrc, type ObjectId } from "./catalog";
import { useCalm } from "./useCalm";

/**
 * Cada objeto de la portada. `wide` y `narrow`: [x, y, ancho, grados], en centésimas del ancho de la portada.
 * `delay` (s) y `hop` (%): cuándo cae y cuánto rebota; lo pesado primero y sin apenas rebote.
 * `depth` (px): cuánto se aparta cuando el ratón cruza la portada; más cerca, más.
 */
type Spot = { id: ObjectId; wide: number[]; narrow: number[]; behind?: boolean; delay: number; hop: number; depth: number };
const SPOTS: Spot[] = [
  { id: "cuadro", wide: [-14, 2, 56, -4], narrow: [-23, 58, 95, -4], behind: true, delay: 0, hop: 1.5, depth: 5 },
  { id: "iman", wide: [38.5, 23.5, 33, 5], narrow: [43, 62, 70, 5], behind: true, delay: 0.17, hop: 3, depth: 9 },
  { id: "bola", wide: [67, 3.5, 41, 6], narrow: [49, 94, 74, 6], delay: 0.3, hop: 9, depth: 20 },
  { id: "llavero", wide: [51, 27, 34, -6], narrow: [30, 127, 66, -4], delay: 0.39, hop: 4, depth: 24 },
  { id: "pegatina", wide: [13, 24, 39, -5], narrow: [-12, 106, 80, -6], delay: 0.46, hop: 2.5, depth: 14 },
];

type Props = { landed: boolean; onPick: (id: ObjectId) => void };

/** Los cinco objetos de la portada: caen al irse la intro, se pueden coger (ratón) y llevan al escenario. */
export default function HeroObjects({ landed, onPick }: Props) {
  const calm = useCalm();
  const finePointer = useMediaQuery("(hover: hover) and (pointer: fine)");
  const alive = finePointer && !calm;
  const marker = useRef<HTMLSpanElement>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const x = useSpring(pointerX, { stiffness: 90, damping: 18 });
  const y = useSpring(pointerY, { stiffness: 90, damping: 18 });

  useEffect(() => {
    const hero = marker.current?.parentElement;
    if (!hero || !alive) return;
    const follow = (event: PointerEvent) => {
      pointerX.set(event.clientX / window.innerWidth - 0.5);
      pointerY.set(event.clientY / window.innerHeight - 0.5);
    };
    const rest = () => { pointerX.set(0); pointerY.set(0); };
    hero.addEventListener("pointermove", follow);
    hero.addEventListener("pointerleave", rest);
    return () => {
      hero.removeEventListener("pointermove", follow);
      hero.removeEventListener("pointerleave", rest);
      rest();
    };
  }, [alive, pointerX, pointerY]);

  return (
    <>
      <span ref={marker} hidden />
      {SPOTS.map((spot, index) => (
        <HeroObject key={spot.id} spot={spot} index={index} state={calm ? "still" : landed ? "falling" : "waiting"} alive={alive} x={x} y={y} onPick={onPick} />
      ))}
    </>
  );
}

type ObjectProps = { spot: Spot; index: number; state: "still" | "falling" | "waiting"; alive: boolean; x: MotionValue<number>; y: MotionValue<number>; onPick: (id: ObjectId) => void };

function HeroObject({ spot: { id, wide, narrow, behind, delay, hop, depth }, index, state, alive, x, y, onPick }: ObjectProps) {
  const dragged = useRef(false);
  const shiftX = useTransform(x, (value) => value * -2 * depth);
  const shiftY = useTransform(y, (value) => value * -1.4 * depth);
  return (
    <motion.div
      className="store-hero-spot"
      style={{ x: shiftX, y: shiftY, zIndex: behind ? 0 : 20 + index, "--x": wide[0], "--y": wide[1], "--w": wide[2], "--nx": narrow[0], "--ny": narrow[1], "--nw": narrow[2] } as CSSProperties}
    >
      <div className="store-hero-fall" data-state={state} style={{ "--turn": `${wide[3]}deg`, "--hop": `${-hop}%`, "--delay": `${delay}s` } as CSSProperties}>
        <motion.button
          type="button"
          aria-label={`Ver ${OBJECTS[id].the} de cerca`}
          className="store-hero-object"
          drag={alive}
          dragSnapToOrigin
          dragElastic={0.6}
          dragTransition={{ bounceStiffness: 260, bounceDamping: 18 }}
          whileHover={alive ? { rotate: -wide[3], scale: 1.05 } : undefined}
          whileTap={alive ? { scale: 1.02 } : undefined}
          transition={{ type: "spring", duration: 0.45, bounce: 0.3 }}
          onPointerDown={() => { dragged.current = false; }}
          onDragStart={() => { dragged.current = true; }}
          // Soltar un objeto arrastrado también acaba en clic: ese no cuenta.
          onClick={() => { if (!dragged.current) onPick(id); dragged.current = false; }}
        >
          <img src={objectSrc(id)} alt="" width={1000} height={1000} fetchPriority="high" decoding="async" draggable={false} />
          {/* La foto lleva aire y sombra alrededor: solo se coge por el objeto. */}
          <span aria-hidden className="store-hero-grip" />
        </motion.button>
      </div>
    </motion.div>
  );
}
