import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useCalm } from "./useCalm";

const STEPS = [
  { id: "pega", title: "Pega", text: "Coloca tu pegatina en una postal, mochila o cuaderno de viaje.", alt: "Cuaderno de viaje con la pegatina de Memento en la tapa" },
  { id: "escanea", title: "Escanea", text: "Abre Memento Mundi y desbloquea el scrapbook de esa coordenada.", alt: "Móvil con Memento Mundi abierto junto a la pegatina" },
  { id: "vuelve", title: "Vuelve", text: "Añade fotos, invita a tu gente y revive el viaje cuando quieras.", alt: "El cuaderno rodeado de fotos de viajes" },
] as const;

/** Una viñeta. Su foto se descubre de izquierda a derecha con el desplazamiento, detrás de la anterior. */
function Panel({ step: { id, title, text, alt }, index }: { step: (typeof STEPS)[number]; index: number }) {
  const calm = useCalm();
  const inRow = useMediaQuery("(min-width: 640px)");
  const panel = useRef<HTMLLIElement>(null);
  const { scrollYProgress } = useScroll({ target: panel, offset: ["start 0.92", "start 0.35"] });
  // En fila van una tras otra; apiladas, cada una cuando le toca por su sitio.
  const start = inRow ? index * 0.27 : 0;
  const shown = useTransform(scrollYProgress, [start, start + 0.46], [0, 1], { clamp: true });
  const clipPath = useTransform(shown, (value) => `inset(0 ${((1 - value) * 100).toFixed(2)}% 0 0)`);
  const scale = useTransform(shown, [0, 1], [1.14, 1]);
  return (
    <li ref={panel} className="store-panel">
      <div className="store-panel-photo">
        <motion.div style={calm ? undefined : { clipPath }}>
          <motion.img style={calm ? undefined : { scale }} src={`/tienda/uso/${id}.webp`} alt={alt} width={1200} height={1200} loading="lazy" decoding="async" draggable={false} />
        </motion.div>
      </div>
      <div className="store-panel-text">
        <h3 className="![font-size:clamp(1.7rem,4.4vw+.9rem,3.6rem)] !leading-[1]">{title}</h3>
        <p>{text}</p>
      </div>
    </li>
  );
}

/** Pega, escanea, vuelve: una tira de tres viñetas, porque es una secuencia. */
export default function HowItWorks() {
  return (
    <section aria-labelledby="uso-title">
      <h2 id="uso-title" className="sr-only">Cómo funciona</h2>
      <ol className="store-strip">
        {STEPS.map((step, index) => <Panel key={step.id} step={step} index={index} />)}
      </ol>
    </section>
  );
}
