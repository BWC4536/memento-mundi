import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import StickerScrollHero from "@/components/StickerScrollHero";
import { euros, PACKS, packAnchor, type ObjectId, type PackId } from "@/components/store/catalog";
import HeroObjects from "@/components/store/HeroObjects";
import HowItWorks from "@/components/store/HowItWorks";
import { addToKit, kitCount, kitTotal, loadKit, packCountLabel, removeFromKit, saveKit, type Kit } from "@/components/store/kit";
import KitFlight, { type Flight } from "@/components/store/KitFlight";
import KitPanel, { KitButton } from "@/components/store/KitPanel";
import Packs from "@/components/store/Packs";
import SpinStage from "@/components/store/SpinStage";
import { useCalm } from "@/components/store/useCalm";
import WallPiece from "@/components/store/WallPiece";
import { useAppAuth } from "@/hooks/useAppAuth";
import "@/components/store/store.css";

const INNER = "mx-auto max-w-7xl px-4 sm:px-8 lg:px-12";

export default function StorePage() {
  const { isAuthenticated, openLogin } = useAppAuth();
  const [, setLocation] = useLocation();
  const calm = useCalm();
  // Con «reducir movimiento» del sistema la intro no sale (ni avisa): los objetos ya están en su sitio.
  const [landed, setLanded] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [object, setObject] = useState<ObjectId>("pegatina");
  const [kit, setKit] = useState<Kit>(loadKit);
  const [open, setOpen] = useState(false);
  const [flights, setFlights] = useState<readonly Flight[]>([]);
  const [notice, setNotice] = useState("");
  const flightKey = useRef(0);
  const kitButton = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  // Los objetos empiezan a caer mientras la intro se funde, para que el golpe se vea al abrirse la página.
  // La intro solo avisa al final del todo (cuando además se para la rueda); su capa dice antes que se va.
  const intro = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layer = intro.current?.firstElementChild;
    if (!layer) return;
    let timer = 0;
    const observer = new MutationObserver(() => {
      if (!layer.classList.contains("opacity-0")) return;
      observer.disconnect();
      timer = window.setTimeout(() => setLanded(true), 120);
    });
    observer.observe(layer, { attributeFilter: ["class"] });
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, []);
  useEffect(() => saveKit(kit), [kit]);
  const onIntroEnd = useCallback(() => setLanded(true), []);
  const land = useCallback((key: number) => setFlights((current) => current.filter((flight) => flight.key !== key)), []);

  const goTo = (id: string, block: ScrollLogicalPosition = "start") => document.getElementById(id)?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block });
  const showPack = (id: PackId | null) => {
    const target = document.getElementById(id ? packAnchor(id) : "packs-title");
    target?.focus({ preventScroll: true });
    goTo(id ? packAnchor(id) : "packs", id ? "center" : "start");
  };
  const pickFromHero = (id: ObjectId) => { setObject(id); goTo("objetos", "center"); };

  const add = (id: PackId, origin: HTMLElement | null, event: MouseEvent<HTMLButtonElement>) => {
    const next = addToKit(kit, id);
    setKit(next);
    setNotice(`${PACKS[id].name} añadido. ${packCountLabel(kitCount(next))} en el kit, ${euros(kitTotal(next))}`);
    // Con teclado el kit se abre: el botón flotante quedaría muy lejos.
    if (event.detail === 0) { returnTo.current = event.currentTarget; setOpen(true); return; }
    if (calm || !origin || !kitButton.current) return;
    const from = origin.getBoundingClientRect();
    const to = kitButton.current.getBoundingClientRect();
    flightKey.current += 1;
    setFlights((current) => [...current, {
      key: flightKey.current,
      items: PACKS[id].items,
      from: { x: from.left + from.width / 2, y: from.top + from.height / 2, size: Math.min(220, from.height * 0.55) },
      to: { x: to.left + to.width / 2, y: to.top + to.height / 2, size: 56 },
    }]);
  };
  const toggle = () => {
    if (open) return close();
    returnTo.current = kitButton.current;
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    const target = returnTo.current;
    returnTo.current = null;
    // Si el kit se ha quedado vacío, su botón ya no está: el foco va a los packs.
    if (target === kitButton.current && !kit.length) document.getElementById("packs-title")?.focus({ preventScroll: true });
    else target?.focus({ preventScroll: true });
  };

  // Lo que aún va por el aire no cuenta hasta que llega.
  const arrived = Math.max(0, kitCount(kit) - flights.length);

  return (
    <main className="store relative min-h-screen overflow-x-clip bg-cream pb-32">
      <div ref={intro}><StickerScrollHero onFinished={onIntroEnd} /></div>

      <section aria-labelledby="store-title" className={`${INNER} pt-20 sm:pt-24`}>
        <div className="store-hero" data-landed={(landed && !calm) || undefined}>
          <h1 id="store-title" className="store-hero-title"><span>Objetos para </span><span>volver.</span></h1>
          <div className="store-hero-text">
            <p>Pegatinas, llaveros e imanes para que cada viaje tenga su punto de partida.</p>
            <button type="button" className="store-button" onClick={() => showPack(null)}>Ver los packs</button>
          </div>
          <HeroObjects landed={landed} onPick={pickFromHero} />
        </div>
      </section>

      <div className={`${INNER} pt-10 sm:pt-12`}><SpinStage selected={object} onSelect={setObject} onShowPack={showPack} /></div>
      <div className={`${INNER} pt-24 sm:pt-36`}><Packs onAdd={add} /></div>
      <div className={`${INNER} pt-24 sm:pt-36`}><HowItWorks /></div>
      <div className="pt-24 sm:pt-36"><WallPiece onAdd={add} /></div>

      <footer className={`${INNER} pt-20`}>
        <p className="border-t-2 border-ink pt-5 text-[1.0625rem] font-semibold">Memento Mundi. Objetos para recordar mejor.</p>
      </footer>

      <KitButton ref={kitButton} count={arrived} shown={kit.length > 0} total={kitTotal(kit)} open={open} onToggle={toggle} />
      <AnimatePresence>
        {open && (
          <KitPanel
            kit={kit}
            onAdd={(id) => setKit((current) => addToKit(current, id))}
            onRemove={(id) => setKit((current) => removeFromKit(current, id))}
            onClose={close}
            onContinue={() => (isAuthenticated ? setLocation("/") : openLogin())}
            onSeePacks={() => { setOpen(false); showPack(null); }}
            isAuthenticated={isAuthenticated}
          />
        )}
      </AnimatePresence>
      <KitFlight flights={flights} onLand={land} />
      <p className="sr-only" role="status">{open ? "" : notice}</p>
    </main>
  );
}
