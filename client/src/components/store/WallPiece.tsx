import { useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import PaisajePhoto from "@/components/home/PaisajePhoto";
import { PAISAJES, paisajeSrc } from "@/lib/paisajes";
import { PACKS } from "./catalog";
import AddButton from "./AddButton";
import type { AddPack } from "./Packs";
import Says from "./Says";


/** Hueco del cuadro dentro de `pared.webp`, en porcentaje (copia de /tienda/pared.json; una prueba vigila que coincidan). */
export const WALL_OPENING = { x: 50.9, y: 20.721, w: 17.485, h: 37.302 };

const CITIES = [PAISAJES.pragaPuente, PAISAJES.rialto, PAISAJES.budapest, PAISAJES.viena, PAISAJES.londres, PAISAJES.bratislavaIglesia] as const;

/** Las fotos pasan por el hueco como en un visor: la nueva empuja a la anterior, en el sentido de la lista. */
const slide = {
  enter: (way: number) => ({ y: `${way * 101}%` }),
  rest: { y: "0%" },
  leave: (way: number) => ({ y: `${way * -101}%` }),
};

/** «La pieza que fue»: se toca una ciudad y su foto entra en el cuadro. */
export default function WallPiece({ onAdd }: { onAdd: AddPack }) {
  const [city, setCity] = useState({ now: 0, way: 1 });
  const opening = useRef<HTMLDivElement>(null);
  const photo = CITIES[city.now];
  const pick = (index: number) => setCity((current) => (current.now === index ? current : { now: index, way: index > current.now ? 1 : -1 }));

  return (
    <section aria-labelledby="pared-title" className="store-wall">
      <div className="store-wall-room">
        <div className="store-wall-scene" style={{ "--ox": WALL_OPENING.x, "--oy": WALL_OPENING.y, "--ow": WALL_OPENING.w, "--oh": WALL_OPENING.h } as CSSProperties}>
          <img src="/tienda/pared.webp" alt="Cuadro colgado en la pared, sobre una mesa con un jarrón y una bola de Navidad" width={2000} height={1250} loading="lazy" decoding="async" draggable={false} className="store-wall-photo" />
          <div ref={opening} className="store-wall-opening">
            <AnimatePresence initial={false} custom={city.way}>
              {/* De fondo, la versión pequeña (la misma de la miniatura): si la grande tarda, no entra un hueco vacío. */}
              <motion.div key={photo.slug} className="store-wall-print" custom={city.way} variants={slide} initial="enter" animate="rest" exit="leave" transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }} style={{ backgroundImage: `url(${paisajeSrc(photo)})`, backgroundPosition: photo.focus }}>
                <PaisajePhoto photo={photo} sizes="(min-width: 768px) 20vw, 50vw" />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        <div className="store-wall-cities" role="group" aria-label="Ciudad del cuadro">
          {CITIES.map((item, index) => (
            <button key={item.slug} type="button" aria-pressed={index === city.now} className="store-city" onClick={() => pick(index)}>
              <PaisajePhoto photo={item} sizes="56px" decorative />
              <span>{item.city}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[1.35fr_1fr] lg:gap-16 lg:px-12">
        <h2 id="pared-title" className="![font-size:clamp(2.7rem,6.2vw,5.6rem)] !leading-[1] text-balance">Una ciudad también puede vivir en tu pared.</h2>
        <div>
          <p className="text-[1.2rem] font-semibold leading-snug">El cuadro convierte la pieza de la ciudad que visitaste en un objeto tangible con historia.</p>
          <Says character="arturo" className="mt-7">El cuadro con la pieza de la ciudad que fue es mi rincón favorito de casa.</Says>
          <div className="mt-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <p className="store-price">{PACKS.wall.price}<small> €</small><span>{PACKS.wall.name}</span></p>
            <AddButton name={PACKS.wall.name} onAdd={(event) => onAdd("wall", opening.current, event)} />
          </div>
        </div>
      </div>
    </section>
  );
}
