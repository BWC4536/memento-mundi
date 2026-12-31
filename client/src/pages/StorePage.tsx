import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useAppAuth } from "@/hooks/useAppAuth";
import SiteFooter from "@/components/SiteFooter";
import StickerScrollHero from "@/components/StickerScrollHero";
import ActionButton from "@/components/ui/ActionButton";
import PageTitle from "@/components/ui/PageTitle";
import HowItWorks from "@/components/store/HowItWorks";
import KitPanel from "@/components/store/KitPanel";
import { CityPiece, CompletePack, PackCounter } from "@/components/store/Packs";
import { CounterScene } from "@/components/store/StoreObjects";
import { addToKit, kitCount, packCountLabel, removeFromKit, type Kit } from "@/components/store/kit";
import type { PackId } from "@/components/store/packs";

export default function StorePage() {
  const { isAuthenticated, openLogin } = useAppAuth();
  const [, setLocation] = useLocation();
  const [kit, setKit] = useState<Kit>([]);
  const [showKit, setShowKit] = useState(false);
  const [latest, setLatest] = useState<PackId | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const kitButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.title = "Tienda · Memento Mundi";
  }, []);

  const add = (id: PackId) => { setLatest(id); setKit((current) => addToKit(current, id)); };
  const openKit = () => {
    if (!showKit) openerRef.current = document.activeElement as HTMLElement | null;
    setShowKit(true);
  };
  const closeKit = () => {
    setShowKit(false);
    // «Ver kit» se quita mientras el panel está abierto y no vuelve si se vació: entonces, al título de los packs.
    window.requestAnimationFrame(() => {
      const opener = openerRef.current;
      const target = opener?.isConnected && opener !== document.body ? opener : kitButtonRef.current ?? document.getElementById("packs-title");
      target?.focus({ preventScroll: true });
    });
  };
  const addFromCounter = (id: PackId) => { openKit(); add(id); };
  const handleContinue = () => (isAuthenticated ? setLocation("/") : openLogin());

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#EAE7DA]">
      {/* Intro a pantalla completa: bloquea el scroll, la animación sigue al gesto y se funde al terminar */}
      <StickerScrollHero />

      <div className="mx-auto max-w-7xl px-4 pt-24 sm:px-8 sm:pt-28 lg:px-12">
        <PageTitle lines={["Objetos", "para", "volver"]} className="lg:!grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]" aside={<CounterScene className="mx-auto max-w-[34rem]" />}>
          <p>Memento empieza en una pegatina: la pegas donde quieras y, al acercar el móvil, se abre el scrapbook de tu viaje.</p>
          <ActionButton href="#packs">Ver los packs</ActionButton>
        </PageTitle>
      </div>

      <HowItWorks />

      <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-12">
        <PackCounter onAdd={addFromCounter} />
        <CityPiece onAdd={addFromCounter} />
        <CompletePack onAdd={addFromCounter} />
      </div>

      <SiteFooter />

      {showKit ? (
        <KitPanel kit={kit} latest={latest} onAdd={add} onRemove={(id) => { setLatest(null); setKit((current) => removeFromKit(current, id)); }} onClose={closeKit} onContinue={handleContinue} isAuthenticated={isAuthenticated} />
      ) : kit.length ? (
        <button
          ref={kitButtonRef}
          type="button"
          onClick={openKit}
          className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] right-3 z-50 min-h-12 rounded-2xl border-2 border-ink bg-orange px-5 text-[1.0625rem] font-bold lining-nums shadow-hard-sm transition-transform hover:-translate-y-0.5 focus-visible:!outline-ink sm:bottom-7 sm:right-8"
        >
          Ver kit ({packCountLabel(kitCount(kit))})
        </button>
      ) : null}
    </main>
  );
}
