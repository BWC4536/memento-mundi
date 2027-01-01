import { useEffect, useLayoutEffect, useRef, type Ref } from "react";
import { AnimatePresence, motion, useAnimate } from "framer-motion";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import Mascot from "@/components/ui/Mascot";
import { euros, PACKS, packSrc, type PackId } from "./catalog";
import { kitCount, kitTotal, packCountLabel, type Kit } from "./kit";
import RollingNumber from "./RollingNumber";
import { useCalm } from "./useCalm";

/** Botón flotante del kit: asoma con el primer pack y da un salto cuando le caen los objetos. */
export function KitButton({ ref, count, shown, total, open, onToggle }: { ref: Ref<HTMLButtonElement>; count: number; shown: boolean; total: number; open: boolean; onToggle: () => void }) {
  const calm = useCalm();
  const [bump, animateBump] = useAnimate<HTMLDivElement>();
  const before = useRef(count);
  useEffect(() => {
    if (count > before.current && !calm) animateBump(bump.current, { scale: [1, 0.93, 1.1, 1], rotate: [0, 0, -3, 0] }, { duration: 0.42, times: [0, 0.22, 0.55, 1], ease: "easeOut" });
    before.current = count;
  }, [count, calm, bump, animateBump]);
  return (
    <div className="store-kit-button">
      <div ref={bump}>
        <button ref={ref} type="button" aria-expanded={open} aria-controls="store-kit" aria-hidden={!shown || undefined} tabIndex={shown ? 0 : -1} data-empty={!shown || undefined} onClick={onToggle}>
          <ShoppingBag size={21} strokeWidth={2.4} aria-hidden />
          <span className="store-kit-label">Tu kit</span>
          <b><RollingNumber value={count} /></b>
          <span className="sr-only">, {euros(total)}</span>
        </button>
      </div>
    </div>
  );
}

type Props = {
  kit: Kit;
  onAdd: (id: PackId) => void;
  onRemove: (id: PackId) => void;
  onClose: () => void;
  onContinue: () => void;
  onSeePacks: () => void;
  isAuthenticated: boolean;
};

/** El kit, por encima del dock y sin bloquear la página. Recibe el foco al abrirse; Escape lo cierra. */
export default function KitPanel({ kit, onAdd, onRemove, onClose, onContinue, onSeePacks, isAuthenticated }: Props) {
  const calm = useCalm();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      // Si hay un diálogo encima (el de entrar), ese Escape es suyo.
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      onCloseRef.current();
    };
    // En captura, para mirar si hay un diálogo encima antes de que él mismo se cierre.
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  // El panel crece con el kit pero no encoge: así, al quitar una línea, nada se mueve bajo el dedo.
  const tallest = useRef(0);
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || panel.offsetHeight <= tallest.current) return;
    tallest.current = panel.offsetHeight;
    panel.style.setProperty("--tallest", `${tallest.current}px`);
  }, [kit]);

  const remove = (id: PackId, isLast: boolean) => {
    onRemove(id);
    // El botón pulsado desaparece con su línea: el foco se queda en el panel.
    if (isLast) panelRef.current?.focus({ preventScroll: true });
  };

  return (
    <motion.div
      ref={panelRef}
      id="store-kit"
      role="dialog"
      aria-labelledby="kit-title"
      tabIndex={-1}
      className="store-kit"
      initial={calm ? false : { opacity: 0, scale: 0.92, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 8, transition: { duration: calm ? 0 : 0.14 } }}
      transition={calm ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 32 }}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 id="kit-title" className="![font-size:2rem] !leading-[1.1]">Tu kit</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar kit" className="store-round"><X size={19} aria-hidden /></button>
      </div>

      {kit.length ? (
        <>
          <ul className="store-kit-list">
            <AnimatePresence initial={false} mode="popLayout">
              {kit.map(({ id, quantity }) => {
                const pack = PACKS[id];
                return (
                  <motion.li key={id} layout="position" initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 28, transition: { duration: 0.16 } }} transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}>
                    <img src={packSrc(id)} alt="" width={1400} height={1120} decoding="async" draggable={false} />
                    <p className="store-kit-name">{pack.name}</p>
                    <p className="store-kit-price"><RollingNumber value={pack.price * quantity} unit=" €" /></p>
                    <div className="store-kit-quantity">
                      <button type="button" onClick={() => remove(id, quantity === 1)} aria-label={quantity === 1 ? `Quitar ${pack.name} del kit` : `Quitar un ${pack.name}`} className="store-round">{quantity === 1 ? <Trash2 size={18} aria-hidden /> : <Minus size={18} aria-hidden />}</button>
                      <span className="store-kit-count"><span className="sr-only">Cantidad: </span><RollingNumber value={quantity} /></span>
                      <button type="button" onClick={() => onAdd(id)} aria-label={`Añadir otro ${pack.name}`} className="store-round"><Plus size={18} aria-hidden /></button>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          <div className="border-t-2 border-ink pt-3">
            <p className="flex items-baseline justify-between gap-3 text-[1.2rem] font-bold">
              <span>Total orientativo</span>
              <span className="font-brand text-[2.1rem] leading-none [word-spacing:-.12em]" data-kit-total={kitTotal(kit)}><RollingNumber value={kitTotal(kit)} unit=" €" /></span>
            </p>
            <p className="mt-1 text-[1.0625rem] font-medium leading-snug">Envío incluido. Todavía no se puede pagar desde la web.</p>
            <button type="button" onClick={onContinue} className="store-button mt-4 w-full">{isAuthenticated ? "Ir a mis scrapbooks" : "Entrar en Memento Mundi"}</button>
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-4 pt-2">
          <p className="text-[1.2rem] font-medium leading-snug">Está vacío. Añade un pack y aparecerá aquí.</p>
          <Mascot name="09-carrito" size="sm" className="self-center" />
          <button type="button" onClick={onSeePacks} className="store-button w-full">Ver los packs</button>
        </div>
      )}
      <p className="sr-only" role="status">{kit.length ? `${packCountLabel(kitCount(kit))} en el kit, ${euros(kitTotal(kit))}` : "El kit está vacío"}</p>
    </motion.div>
  );
}
