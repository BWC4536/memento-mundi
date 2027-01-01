import { useRef, type CSSProperties, type MouseEvent } from "react";
import { euros, objectSrc, PACKS, packAnchor, packSrc, type PackId } from "./catalog";
import Says from "./Says";

/** Añade un pack; `origin` es de dónde salen volando los objetos. */
export type AddPack = (id: PackId, origin: HTMLElement | null, event: MouseEvent<HTMLButtonElement>) => void;

type Shape = "row" | "tall" | "wide";
const SHELF: { id: PackId; shape: Shape; area: string }[] = [
  { id: "sticker", shape: "row", area: "a" },
  { id: "duo", shape: "row", area: "b" },
  { id: "wall", shape: "tall", area: "c" },
  { id: "home", shape: "tall", area: "d" },
  { id: "festive", shape: "tall", area: "e" },
  { id: "mundi", shape: "wide", area: "f" },
];

function PackCard({ id, shape, area, onAdd }: { id: PackId; shape: Shape; area: string; onAdd: AddPack }) {
  const pack = PACKS[id];
  const photo = useRef<HTMLDivElement>(null);
  return (
    <article id={packAnchor(id)} tabIndex={-1} aria-labelledby={`${packAnchor(id)}-name`} className={`store-pack store-pack-${shape}`} style={{ gridArea: area, "--pack": pack.color } as CSSProperties}>
      <div ref={photo} className="store-pack-photo">
        <picture>
          {shape === "wide" && <source media="(min-width: 768px)" srcSet={packSrc(id, true)} width={2000} height={1000} />}
          <img src={packSrc(id)} alt={pack.alt} width={1400} height={1120} loading="lazy" decoding="async" draggable={false} />
        </picture>
      </div>
      <div className="store-pack-body">
        <div className="store-pack-text">
          <h3 id={`${packAnchor(id)}-name`} className="store-pack-name">{pack.name}</h3>
          <p className="store-pack-desc">{pack.description}</p>
        </div>
        {/* En los dos grandes, lo que traen: saltan al pasar por el pack. La descripción ya lo dice con palabras. */}
        {pack.items.length > 2 && <div aria-hidden className="store-pack-items">
          {pack.items.map((item, index) => <img key={item} src={objectSrc(item)} alt="" width={1000} height={1000} loading="lazy" decoding="async" draggable={false} style={{ "--i": index } as CSSProperties} />)}
        </div>}
        <div className="store-pack-buy">
          <p className="store-price">{euros(pack.price)}<span>envío incluido</span></p>
          <button type="button" className="store-button" aria-label={`Añadir ${pack.name} al kit`} onClick={(event) => onAdd(id, photo.current, event)}>Añadir al kit</button>
        </div>
      </div>
    </article>
  );
}

export default function Packs({ onAdd }: { onAdd: AddPack }) {
  return (
    <section id="packs" aria-labelledby="packs-title" className="scroll-mt-8">
      <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 id="packs-title" tabIndex={-1} className="outline-none ![font-size:clamp(2.6rem,7vw,6rem)] !leading-[.98] sm:whitespace-nowrap">Elige cómo<br /><span className="text-orange">quieres volver.</span></h2>
          <p className="mt-5 max-w-[34rem] text-[1.2rem] font-semibold leading-snug">Todos los packs incluyen al menos una pegatina NFC + QR.</p>
        </div>
        <Says character="miriam" className="lg:max-w-[25rem]">Nosotros siempre llevamos el Pack Pegatinas en la mochila para cuando encontramos un rincón especial.</Says>
      </div>
      <div className="store-shelf">
        {SHELF.map((slot) => <PackCard key={slot.id} {...slot} onAdd={onAdd} />)}
      </div>
      <p className="mt-6 text-base font-medium">Imágenes de muestra: el producto final puede variar.</p>
    </section>
  );
}
