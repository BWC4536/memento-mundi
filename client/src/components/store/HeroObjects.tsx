import { useRef, type CSSProperties } from "react";
import { motion } from "framer-motion";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { OBJECTS, objectSrc, type ObjectId } from "./catalog";
import { useCalm } from "./useCalm";

/** Sitio de cada objeto, en centésimas del ancho de la portada: [x, y, ancho, grados]. */
type Spot = { id: ObjectId; wide: number[]; narrow: number[]; behind?: boolean };
const SPOTS: Spot[] = [
  { id: "cuadro", wide: [-14, 2, 56, -4], narrow: [-23, 58, 95, -4], behind: true },
  { id: "iman", wide: [38.5, 23.5, 33, 5], narrow: [43, 62, 70, 5], behind: true },
  { id: "bola", wide: [67, 3.5, 41, 6], narrow: [49, 94, 74, 6] },
  { id: "llavero", wide: [51, 27, 34, -6], narrow: [30, 127, 66, -4] },
  { id: "pegatina", wide: [13, 24, 39, -5], narrow: [-12, 106, 80, -6] },
];

type Props = { landed: boolean; onPick: (id: ObjectId) => void };

/** Los cinco objetos de la portada: caen al irse la intro, se pueden coger (ratón) y llevan al escenario. */
export default function HeroObjects({ landed, onPick }: Props) {
  const calm = useCalm();
  const finePointer = useMediaQuery("(hover: hover) and (pointer: fine)");
  const dragged = useRef(false);

  return (
    <>
      {SPOTS.map(({ id, wide, narrow, behind }, index) => (
        <div
          key={id}
          className="store-hero-spot"
          style={{ "--x": wide[0], "--y": wide[1], "--w": wide[2], "--nx": narrow[0], "--ny": narrow[1], "--nw": narrow[2], zIndex: behind ? 0 : 20 + index } as CSSProperties}
        >
          <motion.div
            initial={false}
            animate={landed ? { y: 0, rotate: wide[3], opacity: 1 } : { y: "-130%", rotate: wide[3] * -4, opacity: 0 }}
            transition={calm || !landed ? { duration: 0 } : { type: "spring", stiffness: 190, damping: 17, mass: 0.9, delay: 0.09 * index, opacity: { duration: 0.12, delay: 0.09 * index } }}
          >
            <motion.button
              type="button"
              aria-label={`Ver ${OBJECTS[id].the} de cerca`}
              className="store-hero-object"
              drag={finePointer && !calm}
              dragSnapToOrigin
              dragElastic={0.6}
              dragTransition={{ bounceStiffness: 220, bounceDamping: 16 }}
              whileHover={calm ? undefined : { rotate: 5, scale: 1.04 }}
              whileTap={calm ? undefined : { scale: 0.97 }}
              onPointerDown={() => { dragged.current = false; }}
              onDragStart={() => { dragged.current = true; }}
              // Soltar un objeto arrastrado también acaba en clic: ese no cuenta.
              onClick={() => { if (!dragged.current) onPick(id); dragged.current = false; }}
            >
              <img src={objectSrc(id)} alt="" width={1000} height={1000} fetchPriority="high" decoding="async" draggable={false} />
              {/* La foto lleva aire y sombra alrededor: solo se coge por el objeto. */}
              <span aria-hidden className="store-hero-grip" />
            </motion.button>
          </motion.div>
        </div>
      ))}
    </>
  );
}
