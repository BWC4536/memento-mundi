import type { ReactNode } from "react";
import PaisajePhoto from "@/components/home/PaisajePhoto";
import type { Paisaje } from "@/lib/paisajes";

type Source =
  | { photo: Paisaje; src?: never; alt?: never }
  /** Una imagen cualquiera (la portada de un álbum, una foto subida). `alt=""` si el texto de al lado ya la describe. */
  | { photo?: never; src: string; alt: string };

type Props = Source & {
  /** Texto en Brasika bajo la foto. Por defecto, la ciudad del Paisaje; `null` lo quita. */
  caption?: ReactNode;
  /** Segunda línea, en Cormorant. Por defecto, el lugar del Paisaje; `null` la quita. */
  note?: ReactNode;
  /** Giro fijo en grados. De 1 a 4, distinto en cada foto. */
  tilt?: number;
  /** Ancho / alto de la foto, sin contar el marco. */
  ratio?: number;
  /** Ancho que ocupará en pantalla, como en `<img sizes>`. */
  sizes?: string;
  priority?: boolean;
  /** El ancho se da aquí: `w-56`, `w-full`… */
  className?: string;
};

/** Foto revelada en papel, como las del carrusel de la portada: marco blanco, borde tinta y pie. */
export default function Print({ photo, src, alt, caption = photo?.city, note = photo?.place, tilt = 0, ratio = 4 / 5, sizes = "(min-width: 640px) 320px, 80vw", priority = false, className = "w-full" }: Props) {
  return (
    <figure className={`m-0 h-fit max-w-full rounded-[1.1rem] border-2 border-ink bg-white p-2 text-ink shadow-hard ${className}`} style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}>
      <div className="overflow-hidden rounded-[.7rem] border-2 border-ink bg-[#d8e2dc]" style={{ aspectRatio: ratio }}>
        {photo ? (
          <PaisajePhoto photo={photo} sizes={sizes} priority={priority} />
        ) : (
          <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} decoding="async" draggable={false} className="h-full w-full object-cover" />
        )}
      </div>
      {caption || note ? (
        <figcaption className="px-1 pb-1 pt-2.5">
          {caption ? <span className="block break-words font-brand text-xl leading-none">{caption}</span> : null}
          {note ? <span className="mt-1 block break-words text-base font-medium leading-tight text-ink/75">{note}</span> : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
