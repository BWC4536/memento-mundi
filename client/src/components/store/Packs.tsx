import type { CSSProperties } from "react";
import ActionButton from "@/components/ui/ActionButton";
import CharacterGuide from "@/components/CharacterGuide";
import Print from "@/components/ui/Print";
import { PAISAJES } from "@/lib/paisajes";
import { euros, PACKS, PRODUCTS, type Pack, type PackId } from "./packs";
import StoreObject from "./StoreObjects";

type AddProps = { onAdd: (id: PackId) => void };

function AddButton({ pack, onAdd, variant = "primary", className }: AddProps & { pack: Pack; variant?: "primary" | "secondary"; className?: string }) {
  return (
    <ActionButton variant={variant} onClick={() => onAdd(pack.id)} aria-label={`Añadir al kit: ${pack.name}`} className={className}>
      Añadir al kit
    </ActionButton>
  );
}

function Price({ pack, className = "" }: { pack: Pack; className?: string }) {
  return (
    <p className={`shrink-0 ${className}`}>
      <span className="block whitespace-nowrap font-brand text-[2.5rem] leading-none">{euros(pack.price)}</span>
      <span className="mt-1 block whitespace-nowrap text-[1.0625rem] font-semibold leading-tight">envío incluido</span>
    </p>
  );
}

/** La entrada: la pegatina colgada en su cartón, con el agujero del expositor. */
function StickerPack({ onAdd }: AddProps) {
  const pack = PACKS.sticker;
  return (
    <article className="relative flex flex-col rounded-[1.7rem] border-2 border-ink bg-card p-5 shadow-hard sm:p-7 md:max-xl:flex-row md:max-xl:items-center md:max-xl:gap-10">
      <span aria-hidden className="mx-auto md:max-xl:absolute md:max-xl:left-1/2 md:max-xl:-translate-x-1/2 md:max-xl:top-6 h-5 w-20 rounded-full border-2 border-ink bg-cream" />
      <div className="flex flex-1 items-center justify-center py-7">
        <StoreObject kind="sticker" weight={5} className="w-52 rotate-[-4deg] sm:w-64" />
      </div>
      <div className="md:max-xl:flex-1">
        <h3 className="![font-size:clamp(2rem,4vw,2.9rem)]">{pack.name}</h3>
        <p className="mt-2 max-w-md text-[1.1875rem] font-medium leading-snug">{pack.description}</p>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <Price pack={pack} />
          <AddButton pack={pack} onAdd={onAdd} />
        </div>
      </div>
    </article>
  );
}

const CUT = "polygon(2rem 0, 100% 0, 100% 100%, 2rem 100%, 0 calc(100% - 2rem), 0 2rem)";

/** Etiqueta de equipaje: el borde es una silueta tinta con otra dos píxeles más pequeña encima. */
function LuggageTag({ pack, tone, onAdd }: AddProps & { pack: Pack; tone: string }) {
  const cut = { clipPath: CUT } as CSSProperties;
  return (
    <li className="relative drop-shadow-[4px_4px_0_#0b2130]">
      <div className="h-full bg-ink p-0.5" style={cut}>
        <article className="grid h-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-4 py-5 pl-14 pr-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-6 sm:pl-16 sm:pr-6" style={{ ...cut, background: tone }}>
          <div className="col-span-2 flex sm:col-span-1">
            {pack.items.map((kind) => <StoreObject key={kind} kind={kind} className="w-[5.5rem] even:-ml-2 even:rotate-6 sm:w-24" />)}
          </div>
          <div className="col-span-2 min-w-0 self-center sm:col-span-1">
            <h3 className="![font-size:clamp(1.6rem,2.4vw,2rem)]">{pack.name}</h3>
            <p className="mt-1.5 text-[1.125rem] font-medium leading-snug">{pack.description}</p>
          </div>
          <div className="col-span-2 flex flex-wrap items-end justify-between gap-3 sm:col-span-1 sm:flex-col sm:items-end sm:text-right">
            <Price pack={pack} />
            <AddButton pack={pack} onAdd={onAdd} variant="secondary" className="!px-4" />
          </div>
        </article>
      </div>
      <span aria-hidden className="absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border-2 border-ink bg-cream sm:left-5" />
    </li>
  );
}

export function PackCounter({ onAdd }: AddProps) {
  return (
    <section id="packs" aria-labelledby="packs-title" className="scroll-mt-8 pt-20 sm:pt-28">
      <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
        <div>
          <h2 id="packs-title" tabIndex={-1} className="text-balance outline-none ![font-size:clamp(2.6rem,7vw,5rem)]">Elige tu pack</h2>
          <p className="reading mt-4 max-w-lg">Todos llevan una pegatina NFC + QR: cada pack abre un scrapbook. A partir de ahí, elige qué quieres tener en casa.</p>
        </div>
        <CharacterGuide readable character="miriam" speech="Nosotros siempre llevamos el Pack Pegatinas en la mochila, para cuando encontramos un rincón especial." />
      </div>
      <div className="mt-10 grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] xl:gap-8">
        <StickerPack onAdd={onAdd} />
        <ul className="grid gap-5">
          <LuggageTag pack={PACKS.duo} tone="#e7d8c2" onAdd={onAdd} />
          <LuggageTag pack={PACKS.home} tone="#d8e2dc" onAdd={onAdd} />
          <LuggageTag pack={PACKS.festive} tone="#f2c5a0" onAdd={onAdd} />
        </ul>
      </div>
    </section>
  );
}

/** El cuadro, aparte: la foto del sitio y, encima, la pieza que se queda en la pared. */
export function CityPiece({ onAdd }: AddProps) {
  const pack = PACKS.wall;
  return (
    <section aria-labelledby="piece-title" className="grid items-center gap-x-16 gap-y-12 pt-24 sm:pt-36 lg:grid-cols-2">
      <div className="relative mx-auto w-full max-w-[34rem] pb-24 pr-6 sm:pb-28">
        <Print photo={PAISAJES.rialto} tilt={-3} ratio={4 / 3} className="w-[78%]" sizes="(min-width: 640px) 420px, 75vw" />
        <StoreObject kind="wall" weight={5} className="absolute bottom-0 right-0 w-[58%] rotate-2" />
      </div>
      <div>
        <h2 id="piece-title" className="text-balance ![font-size:clamp(2.4rem,6vw,4.25rem)] !leading-[1.04]">La pieza que fue</h2>
        <div className="reading mt-5">
          <p>Una ciudad también puede vivir en tu pared. El cuadro lleva una pieza de la que visitaste: Lisboa, Kioto, el Algarve o tu próxima parada.</p>
        </div>
        <h3 className="mt-8 ![font-size:clamp(1.6rem,2.4vw,2rem)]">{pack.name}</h3>
        <ul className="mt-4 grid max-w-md grid-cols-3 gap-3">
          {pack.items.map((kind) => (
            <li key={kind} className="text-[1.125rem] font-semibold leading-tight">
              <StoreObject kind={kind} className="mb-2 w-20" />{PRODUCTS[kind]}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4">
          <Price pack={pack} />
          <AddButton pack={pack} onAdd={onAdd} variant="secondary" />
        </div>
      </div>
    </section>
  );
}

/** El bloque naranja de la página: los cinco objetos en fila. */
export function CompletePack({ onAdd }: AddProps) {
  const pack = PACKS.mundi;
  return (
    <article className="my-24 rounded-[2rem] border-2 border-ink bg-orange px-5 pb-7 pt-9 shadow-hard sm:my-32 sm:px-10 sm:pb-10 sm:pt-12">
      <ul className="flex flex-wrap justify-center gap-x-2 gap-y-6 sm:flex-nowrap sm:justify-between sm:gap-4">
        {pack.items.map((kind) => (
          <li key={kind} className="flex w-[30%] flex-col items-center gap-3 text-center text-[1.0625rem] font-bold leading-tight sm:w-1/5 sm:text-[1.1875rem]">
            <StoreObject kind={kind} className="w-full max-w-44 odd:-rotate-2" weight={6} />
            {PRODUCTS[kind]}
          </li>
        ))}
      </ul>
      <div className="mt-9 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="![font-size:clamp(2.2rem,6vw,4.25rem)] !leading-[1.04]">{pack.name}</h2>
          <p className="reading mt-2">{pack.description}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <Price pack={pack} />
          <AddButton pack={pack} onAdd={onAdd} variant="secondary" />
        </div>
      </div>
    </article>
  );
}
