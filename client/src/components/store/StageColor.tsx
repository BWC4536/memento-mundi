import { useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useCalm } from "./useCalm";

type Layer = { key: number; color: string; x: number; y: number; reach: number };

/** El color del escenario: cada uno se extiende en círculo desde la miniatura pulsada y cubre al anterior. */
export default function StageColor({ color, from }: { color: string; from: string }) {
  const calm = useCalm();
  const box = useRef<HTMLDivElement>(null);
  const [layers, setLayers] = useState<readonly Layer[]>([{ key: 0, color, x: 0, y: 0, reach: 0 }]);
  const top = layers[layers.length - 1];

  useLayoutEffect(() => {
    if (top.color === color || !box.current) return;
    const area = box.current.getBoundingClientRect();
    const spot = box.current.parentElement?.querySelector(from)?.getBoundingClientRect();
    const x = spot ? spot.left + spot.width / 2 - area.left : area.width / 2;
    const y = spot ? spot.top + spot.height / 2 - area.top : area.height / 2;
    const reach = Math.hypot(Math.max(x, area.width - x), Math.max(y, area.height - y)) + 8;
    setLayers((current) => [...current, { key: top.key + 1, color, x, y, reach }]);
  }, [color, from, top]);

  return (
    <div ref={box} aria-hidden className="store-stage-colors">
      {layers.map(({ key, color: paint, x, y, reach }) => (
        <motion.span
          key={key}
          style={{ backgroundColor: paint }}
          initial={key && !calm ? { clipPath: `circle(0px at ${x}px ${y}px)` } : false}
          animate={key ? { clipPath: `circle(${reach}px at ${x}px ${y}px)` } : undefined}
          transition={{ duration: 0.65, ease: [0.32, 0.72, 0, 1] }}
          // Ya lo tapa todo: los de debajo sobran.
          onAnimationComplete={key ? () => setLayers((current) => current.filter((layer) => layer.key >= key)) : undefined}
        />
      ))}
    </div>
  );
}
