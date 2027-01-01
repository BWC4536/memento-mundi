import { motion } from "framer-motion";
import { objectSrc, type ObjectId } from "./catalog";

export type Flight = { key: number; items: readonly ObjectId[]; from: { x: number; y: number; size: number }; to: { x: number; y: number; size: number } };

const SECONDS = 0.72;
const GAP = 0.07;

/** Los objetos del pack saltan de su foto y caen, uno tras otro, en el botón del kit. */
export default function KitFlight({ flights, onLand }: { flights: readonly Flight[]; onLand: (key: number) => void }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[75] overflow-hidden">
      {flights.flatMap(({ key, items, from, to }) => items.map((item, index) => {
        const spread = (index - (items.length - 1) / 2) * from.size * 0.5;
        const startX = from.x + spread - from.size / 2;
        const endScale = to.size / from.size;
        const x = to.x - from.size / 2;
        const y = to.y - from.size / 2;
        const startY = from.y - from.size / 2;
        const peak = Math.min(startY, y) - 70;
        const delay = index * GAP;
        return (
          <motion.img
            key={`${key}-${item}`}
            src={objectSrc(item)}
            alt=""
            width={from.size}
            height={from.size}
            className="absolute left-0 top-0 will-change-transform"
            style={{ width: from.size, height: from.size }}
            initial={{ x: startX, y: startY, scale: 0.6, rotate: 0, opacity: 0 }}
            animate={{ x, y: [startY, peak, y], scale: [0.6, 1, endScale], rotate: index % 2 ? 40 : -30, opacity: [0, 1, 1] }}
            transition={{
              delay, duration: SECONDS,
              x: { delay, duration: SECONDS, ease: [0.5, 0, 0.75, 0.6] },
              y: { delay, duration: SECONDS, times: [0, 0.38, 1], ease: ["easeOut", "easeIn"] },
              scale: { delay, duration: SECONDS, times: [0, 0.3, 1] },
              opacity: { delay, duration: SECONDS, times: [0, 0.12, 1] },
            }}
            onAnimationComplete={index === items.length - 1 ? () => onLand(key) : undefined}
          />
        );
      }))}
    </div>
  );
}
