import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "wouter";
import ActionButton from "@/components/ui/ActionButton";
import BrandDialog from "@/components/ui/BrandDialog";
import BrandSwitch from "@/components/ui/BrandSwitch";
import {
  closeCookiePreferences,
  consent,
  COOKIE_CATEGORIES,
  openCookiePreferences,
  useCookieConsent,
  useCookiePreferencesOpen,
  type ConsentChoice,
} from "@/lib/cookie-consent";
import { useIsImmersive } from "@/lib/immersive";

const formatDate = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

function focusContent() {
  const main = document.querySelector("main");
  main?.setAttribute("tabindex", "-1");
  main?.focus({ preventScroll: true });
}

/** Aviso de cookies (primera visita) y panel de preferencias (se abre desde cualquier sitio). */
export default function CookieConsent() {
  const decision = useCookieConsent();
  const open = useCookiePreferencesOpen();
  const immersive = useIsImmersive();
  const [choice, setChoice] = useState<ConsentChoice>({ analytics: false, marketing: false });

  // Al abrir el panel partimos de la decisión guardada.
  useEffect(() => {
    if (open) setChoice({ analytics: decision?.analytics ?? false, marketing: decision?.marketing ?? false });
  }, [open, decision]);

  // «Configurar» desaparece con el aviso: al cerrar el panel se devuelve el foco al botón nuevo.
  const banner = useRef<HTMLElement>(null);
  const fromBanner = useRef(false);
  useEffect(() => {
    if (open || !fromBanner.current) return;
    fromBanner.current = false;
    // Si ya se ha elegido, el aviso no vuelve: el foco pasa al contenido.
    const timer = window.setTimeout(() => (consent.store.get() ? focusContent() : banner.current?.querySelector<HTMLButtonElement>("[data-configurar]")?.focus()), 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  /** Rechazar o Aceptar con teclado: el botón se va con el aviso y el foco no puede quedarse en la nada. */
  const decide = (action: () => void) => (event: { currentTarget: Element }) => {
    const hadKeyboardFocus = event.currentTarget.matches(":focus-visible");
    action();
    if (hadKeyboardFocus) focusContent();
  };

  const save = (next: ConsentChoice) => {
    consent.decide(next);
    closeCookiePreferences();
  };

  const showBanner = !decision && !open && !immersive;

  // Mientras el aviso está a la vista, la página reserva su hueco: se puede bajar por encima de él y lo enfocado no queda detrás.
  useEffect(() => {
    const element = banner.current;
    if (!showBanner || !element) return;
    const root = document.documentElement;
    const reserve = () => root.style.setProperty("--cookie-space", `${Math.ceil(element.offsetHeight + parseFloat(getComputedStyle(element).bottom || "0"))}px`);
    reserve();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reserve) : null;
    observer?.observe(element);
    window.addEventListener("resize", reserve);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", reserve);
      root.style.removeProperty("--cookie-space");
    };
  }, [showBanner]);

  return (
    <>
      <AnimatePresence>
        {showBanner ? (
          <motion.section
            key="cookie-banner"
            ref={banner}
            role="region"
            aria-label="Aviso de cookies"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            className="fixed inset-x-3 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.25rem)] z-[85] mx-auto max-w-xl rounded-[1.5rem] border-2 border-ink bg-cream p-4 text-ink shadow-hard sm:bottom-28 sm:p-5"
          >
            <p className="text-[1.0625rem] font-semibold leading-snug">
              <strong className="font-bold">Solo usamos lo necesario.</strong> Guardamos tu sesión y tus borradores en este navegador. No usamos analítica ni publicidad; si algún día lo hacemos, será solo con tu permiso.{" "}
              <Link href="/cookies" className="font-bold underline underline-offset-2">
                Política de cookies
              </Link>
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-end">
              <button type="button" data-configurar onClick={() => { fromBanner.current = true; openCookiePreferences(); }} className="col-span-2 min-h-11 rounded-md px-1 text-[1.0625rem] font-bold underline decoration-2 underline-offset-4 focus-visible:!outline-ink sm:col-span-1 sm:mr-auto">
                Configurar
              </button>
              <ActionButton variant="secondary" onClick={consent.rejectAll} className="!px-4">
                Rechazar
              </ActionButton>
              <ActionButton variant="secondary" onClick={consent.acceptAll} className="!px-4">
                Aceptar
              </ActionButton>
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>

      <BrandDialog
        open={open}
        onClose={closeCookiePreferences}
        size="lg"
        title="Preferencias de cookies"
        description={
          <p className="text-[1.0625rem] text-ink">
            Elige qué permites. Puedes cambiarlo cuando quieras desde Perfil › Legal.{" "}
            <Link href="/cookies" onClick={closeCookiePreferences} className="font-bold underline underline-offset-2">
              Ver política
            </Link>
          </p>
        }
      >
        <div className="mt-4 divide-y-2 divide-ink/10 border-y-2 border-ink/10">
          {COOKIE_CATEGORIES.map((category) =>
            category.required ? (
              <BrandSwitch key={category.id} checked locked onChange={() => undefined} label={category.title} description={category.description} />
            ) : (
              <BrandSwitch
                key={category.id}
                checked={choice[category.id as keyof ConsentChoice]}
                onChange={(value) => setChoice((current) => ({ ...current, [category.id]: value }))}
                label={category.title}
                description={category.description}
              />
            ),
          )}
        </div>
        {decision ? <p className="mt-3 text-[0.9375rem] font-semibold text-ink/75">Última elección: {formatDate(decision.decidedAt)}.</p> : null}
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <ActionButton variant="secondary" onClick={() => save({ analytics: false, marketing: false })} className="!px-3">
            Rechazar todas
          </ActionButton>
          <ActionButton variant="secondary" onClick={() => save({ analytics: true, marketing: true })} className="!px-3">
            Aceptar todas
          </ActionButton>
          <ActionButton onClick={() => save(choice)} className="!px-3">
            Guardar elección
          </ActionButton>
        </div>
      </BrandDialog>
    </>
  );
}
