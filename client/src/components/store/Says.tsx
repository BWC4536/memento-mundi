import type { ReactNode } from "react";

/** Miriam o Arturo con su bocadillo, a tamaño de lectura. */
export default function Says({ character, children, className = "" }: { character: "miriam" | "arturo"; children: ReactNode; className?: string }) {
  const name = character === "miriam" ? "Miriam" : "Arturo";
  return (
    <figure className={`flex items-end gap-4 ${className}`}>
      <blockquote className="store-bubble">{children}</blockquote>
      <figcaption className="shrink-0">
        <img src={`/${character}_recorte.png`} alt={name} width={210} height={400} loading="lazy" decoding="async" draggable={false} className="h-32 w-auto select-none sm:h-36" />
      </figcaption>
    </figure>
  );
}
