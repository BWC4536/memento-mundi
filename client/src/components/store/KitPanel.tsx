import { useEffect, useRef, type Ref } from "react";
import { AnimatePresence, motion, useAnimate } from "framer-motion";
import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import { euros, PACKS, packSrc, type PackId } from "./catalog";
import { kitCount, kitTotal, packCountLabel, type Kit } from "./kit";
import { useCalm } from "./useCalm";

/** Botón flotante del kit: aparece con el primer pack y da un salto cuando le llega otro. */
export function KitButton({ ref, count, total, open, onToggle }: { ref: Ref<HTMLButtonElement>; count: number; total: number; open: boolean; onToggle: () => void }) {
  const calm = useCalm();
  const [bump, animateBump] = useAnimate<HTMLDivElement>();
  const before = useRef(count);
  useEffect(() => {
    if (count > before.current && !calm) animateBump(bump.current, { scale: [1.14, 1], rotate: [-3, 0] }, { type: "spring", stiffness: 480, damping: 14 });
    before.current = count;
  }, [count, calm, bump, animateBump]);
  return (
    <div className="store-kit-button">
      <div ref={bump}>
        <button ref={ref} type="button" aria-expanded={open} aria-controls="store-kit" aria-hidden={!count || undefined} tabIndex={count ? 0 : -1} data-empty={!count || undefined} onClick={onToggle}>
          <ShoppingBag size={21} strokeWidth={2.4} aria-hidden />
          <span>Tu kit</span>
          <b aria-label={packCountLabel(count)}>{count}</b>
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
  isAuthenticated: boolean;
};

/** El kit, por encima del dock y sin bloquear la página. Recibe el foco al abrirse; Escape lo cierra. */
export default function KitPanel({ kit, onAdd, onRemove, onClose, onContinue, isAuthenticated }: Props) {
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
            <AnimatePresence initial={false}>
              {kit.map(({ id, quantity }) => {
                const pack = PACKS[id];
                return (
                  <motion.li key={id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={{ duration: calm ? 0 : 0.22 }}>
                    <img src={packSrc(id)} alt="" width={1400} height={1120} decoding="async" draggable={false} />
                    <p className="store-kit-name">{pack.name}</p>
                    <p className="store-kit-price">{euros(pack.price * quantity)}</p>
                    <div className="store-kit-quantity">
                      <button type="button" onClick={() => remove(id, quantity === 1)} aria-label={quantity === 1 ? `Quitar ${pack.name} del kit` : `Quitar un ${pack.name}`} className="store-round"><Minus size={18} aria-hidden /></button>
                      <span aria-label={`Cantidad: ${quantity}`}>{quantity}</span>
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
              <span className="font-brand text-[2.1rem] leading-none" data-kit-total>{euros(kitTotal(kit))}</span>
            </p>
            <p className="mt-1 text-[1.0625rem] font-medium leading-snug">Envío incluido. Todavía no se puede pagar desde la web.</p>
            <button type="button" onClick={onContinue} className="store-button mt-4 w-full">{isAuthenticated ? "Ir a mis scrapbooks" : "Entrar para comprar"}</button>
          </div>
        </>
      ) : (
        <p className="mt-2 pb-2 text-[1.2rem] font-medium leading-snug">Está vacío. Añade un pack y aparecerá aquí.</p>
      )}
      <p className="sr-only" role="status">{kit.length ? `${packCountLabel(kitCount(kit))} en el kit, ${euros(kitTotal(kit))}` : "El kit está vacío"}</p>
    </motion.div>
  );
}
