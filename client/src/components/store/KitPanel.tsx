import { useEffect, useRef } from "react";
import { Minus, Plus, X } from "lucide-react";
import ActionButton from "@/components/ui/ActionButton";
import { kitCount, kitTotal, packCountLabel, type Kit } from "./kit";
import { euros, PACKS, type PackId } from "./packs";
import StoreObject from "./StoreObjects";

type Props = {
  kit: Kit;
  /** El último pack añadido desde el mostrador: su línea se deja a la vista. */
  latest: PackId | null;
  onAdd: (id: PackId) => void;
  onRemove: (id: PackId) => void;
  onClose: () => void;
  onContinue: () => void;
  isAuthenticated: boolean;
};

const ROUND = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card hover:bg-white active:bg-[#e7d8c2] focus-visible:!outline-ink";

/** El kit, por encima del dock y sin bloquear la página. Recibe el foco al abrirse; Escape lo cierra. */
export default function KitPanel({ kit, latest, onAdd, onRemove, onClose, onContinue, isAuthenticated }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const count = kitCount(kit);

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

  useEffect(() => {
    const list = listRef.current;
    const line = list?.querySelector<HTMLElement>(`[data-pack="${latest}"]`);
    if (!list || !line) return;
    const box = list.getBoundingClientRect();
    const target = line.getBoundingClientRect();
    if (target.bottom > box.bottom) list.scrollTop += target.bottom - box.bottom;
    else if (target.top < box.top) list.scrollTop -= box.top - target.top;
  }, [latest, count]);

  const remove = (id: PackId, isLast: boolean) => {
    onRemove(id);
    // El botón pulsado desaparece con su línea: el foco se queda en el panel.
    if (isLast) panelRef.current?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-labelledby="kit-title"
      tabIndex={-1}
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-3 z-50 flex max-h-[min(34rem,calc(100dvh-7.5rem))] w-[calc(100%-1.5rem)] max-w-[26rem] flex-col rounded-[1.5rem] border-2 border-ink bg-card p-4 shadow-hard outline-none sm:bottom-28 sm:right-8 sm:p-5"
    >
      <div className="flex items-center justify-between gap-4">
        <h2 id="kit-title" className="![font-size:1.75rem]">Tu kit</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar kit" className={ROUND}><X size={18} aria-hidden /></button>
      </div>
      <p className="sr-only" role="status">{kit.length ? `${packCountLabel(count)} en el kit, ${euros(kitTotal(kit))}` : "El kit está vacío"}</p>

      {kit.length ? (
        <>
          <ul ref={listRef} className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {kit.map(({ id, quantity }) => {
              const pack = PACKS[id];
              return (
                <li key={id} data-pack={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-ink/25 py-3 last:border-b-0">
                  <div className="min-w-0">
                    <p className="text-[1.125rem] font-bold leading-tight">{pack.name}</p>
                    <div className="mt-1.5 flex gap-1">{pack.items.map((kind) => <StoreObject key={kind} kind={kind} weight={9} className="w-7" />)}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="text-[1.125rem] font-bold lining-nums leading-tight">{euros(pack.price * quantity)}</span>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => remove(id, quantity === 1)} aria-label={quantity === 1 ? `Quitar ${pack.name} del kit` : `Quitar un ${pack.name}`} className={ROUND}><Minus size={17} aria-hidden /></button>
                      <span className="min-w-8 text-center text-[1.125rem] font-bold lining-nums" aria-label={`Cantidad: ${quantity}`}>{quantity}</span>
                      <button type="button" onClick={() => onAdd(id)} aria-label={`Añadir otro ${pack.name}`} className={ROUND}><Plus size={17} aria-hidden /></button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 border-t-2 border-ink pt-3">
            <p className="flex items-baseline justify-between gap-3 text-[1.125rem] font-bold">
              <span>Total orientativo</span>
              <span className="font-brand text-3xl leading-none">{euros(kitTotal(kit))}</span>
            </p>
            <p className="mt-1 text-base font-medium leading-snug">Envío incluido. Todavía no se puede pagar desde la web.</p>
            <ActionButton onClick={onContinue} className="mt-3 w-full">{isAuthenticated ? "Ir a mis scrapbooks" : "Entrar en mi cuenta"}</ActionButton>
          </div>
        </>
      ) : (
        <p className="mt-2 text-[1.125rem] font-medium leading-snug">Está vacío. Añade un pack y aparecerá aquí.</p>
      )}
    </div>
  );
}
