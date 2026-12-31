import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { useImmersiveMode } from "@/lib/immersive";

type Props = {
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** Ancho máximo en escritorio. */
  width?: "md" | "lg" | "xl";
  /** Capa: las hojas encima de otras (comentarios, publicar) usan "top". */
  layer?: "base" | "top";
  /** Contenedor con scroll (para el scroll infinito de dentro). */
  scrollRef?: RefObject<HTMLDivElement | null>;
  /** Sin padding: la cabecera de un lugar ocupa todo el ancho. */
  bleed?: boolean;
  hideClose?: boolean;
  /** Clases del contenedor con scroll (p. ej. el hueco para una barra fija abajo). */
  bodyClassName?: string;
};

/** Hojas abiertas, de abajo arriba: Escape solo cierra la de encima (los comentarios antes que la publicación). */
const openSheets: symbol[] = [];
const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]):not([type=file]), textarea:not([disabled]), video[controls]";

const WIDTHS = { md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-3xl" };

/** Hoja inferior en móvil y ventana centrada en escritorio. Oculta el dock y bloquea el scroll de la página. */
export default function Sheet({ label, onClose, children, width = "lg", layer = "base", scrollRef, bleed = false, hideClose = false, bodyClassName = "" }: Props) {
  useImmersiveMode(true);

  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const token = Symbol("sheet");
    const previous = document.activeElement as HTMLElement | null;
    openSheets.push(token);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && openSheets[openSheets.length - 1] === token) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    // Una hoja puede enfocar su propio campo (el buscador de amigos): en ese caso no se lo quitamos.
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      openSheets.splice(openSheets.indexOf(token), 1);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  /** El tabulador da la vuelta dentro de la hoja en vez de irse a la página de detrás. */
  const keepFocus = (event: ReactKeyboardEvent) => {
    if (event.key !== "Tab" || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.offsetParent !== null);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panelRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className={`fixed inset-0 flex items-end justify-center bg-ink/55 sm:items-center sm:p-6 ${layer === "top" ? "z-[60]" : "z-50"}`}
      onClick={onClose}
    >
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        onKeyDown={keepFocus}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        initial={{ y: "18%", opacity: 0.6 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "14%", opacity: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
        onClick={(event) => event.stopPropagation()}
        className={`relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[1.1rem] border-2 border-b-0 border-ink bg-cream text-ink shadow-hard outline-none sm:max-h-[90dvh] sm:rounded-[1.1rem] sm:border-b-2 ${WIDTHS[width]}`}
      >
        <div className="pointer-events-none absolute left-1/2 top-2 z-20 h-1.5 w-12 -translate-x-1/2 rounded-full bg-ink/40 sm:hidden" aria-hidden />
        {hideClose ? null : (
          <button type="button" onClick={onClose} aria-label="Cerrar" className="absolute right-3 top-3 z-30 flex h-11 w-11 items-center justify-center rounded-full border-2 border-ink bg-card transition-colors hover:bg-orange focus-visible:!outline-ink">
            <X size={20} />
          </button>
        )}
        <div ref={scrollRef} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${bleed ? "" : "p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6 sm:p-6"} ${bodyClassName}`}>
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}
