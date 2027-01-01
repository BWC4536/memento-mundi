import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const roll = {
  enter: (way: number) => ({ y: `${way * 70}%`, opacity: 0 }),
  rest: { y: "0%", opacity: 1 },
  leave: (way: number) => ({ y: `${way * -70}%`, opacity: 0 }),
};

/** Un número que rueda al cambiar: hacia arriba si sube, hacia abajo si baja. */
export default function RollingNumber({ value, unit = "" }: { value: number; unit?: string }) {
  const [step, setStep] = useState({ now: value, way: 1 });
  if (step.now !== value) setStep({ now: value, way: value > step.now ? 1 : -1 });
  return (
    <span className="store-roll">
      <span className="sr-only">{value}{unit}</span>
      <AnimatePresence initial={false} mode="popLayout" custom={step.way}>
        <motion.span key={value} aria-hidden custom={step.way} variants={roll} initial="enter" animate="rest" exit="leave" transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}>{value}{unit}</motion.span>
      </AnimatePresence>
    </span>
  );
}
