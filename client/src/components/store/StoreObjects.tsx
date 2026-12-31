import { useId, type ReactNode } from "react";
import type { ProductKind } from "./packs";

/**
 * Los cinco objetos de la tienda, dibujados con el trazo y los colores planos de la mascota.
 * Cada uno ocupa una caja de 200 × 200. `w` es el grosor del contorno en esas unidades.
 */
const INK = "#0B2130";
const TEAL = "#5BB5AD";
const MINT = "#C5E8E0";
const DEEP = "#0A7186";
const CORAL = "#F58A78";
const ORANGE = "#FA9223";
const CREAM = "#F6EDD6";
const WHITE = "#FFFFFF";

type DrawProps = { w: number };

/** La mascota pegada en su papel, con el QR y las ondas del NFC debajo. */
function Sticker({ w }: DrawProps) {
  return (
    <>
      <rect x="22" y="8" width="156" height="184" rx="18" fill={TEAL} />
      <path d="M108 20 C66 20 38 50 38 86 C38 121 66 146 100 146 C136 146 162 120 162 84 C162 78 161 73 159 68 L118 23 Q115 20 108 20 Z" fill={WHITE} />
      <path d="M116 22 C116 46 130 66 160 69 Z" fill={CREAM} />
      <g fill={INK} stroke="none">
        <ellipse cx="78" cy="78" rx="5.5" ry="10" />
        <ellipse cx="108" cy="78" rx="5.5" ry="10" />
      </g>
      <rect x="122" y="140" width="44" height="44" rx="5" fill={WHITE} strokeWidth={w * 0.75} />
      <g fill={INK} stroke="none">
        <path d="M128 146h13v13h-13zM147 146h13v13h-13zM128 165h13v13h-13zM147 165h5v5h-5zM155 171h5v7h-5zM147 173h5v5h-5z" />
      </g>
      <g fill={WHITE} stroke="none"><path d="M132 150h5v5h-5zM151 150h5v5h-5zM132 169h5v5h-5z" /></g>
      <g fill="none" strokeWidth={w * 0.85}>
        <path d="M42 162 Q49 170 42 178" />
        <path d="M55 156 Q67 170 55 184" />
      </g>
    </>
  );
}

/** Llavero de hotel antiguo: anilla y rombo con la chincheta del destino. */
function Keyring({ w }: DrawProps) {
  return (
    <>
      <circle cx="78" cy="38" r="26" fill="none" strokeWidth={w * 2.6} />
      <circle cx="78" cy="38" r="26" fill="none" stroke={WHITE} strokeWidth={w * 0.8} />
      <g transform="rotate(-10 100 70)">
        <path d="M89 72 Q92 64 100 64 Q108 64 112 71 L158 120 Q165 128 158 136 L109 187 Q100 195 91 187 L42 136 Q35 128 42 120 Z" fill={ORANGE} />
        <circle cx="100" cy="80" r="6" fill={WHITE} strokeWidth={w * 0.75} />
        <path d="M100 168 C82 148 75 138 75 126 A25 25 0 0 1 125 126 C125 138 118 148 100 168 Z" fill={WHITE} />
        <circle cx="100" cy="126" r="8.5" fill={DEEP} strokeWidth={w * 0.75} />
      </g>
      <path d="M86 61 Q86 76 99 80" fill="none" strokeWidth={w * 1.1} />
    </>
  );
}

/** Tres casitas con imán detrás, sujetando una nota. */
function Magnet({ w }: DrawProps) {
  const thin = w * 0.75;
  return (
    <>
      <g transform="rotate(5 100 130)">
        <path d="M44 66 H156 V166 L134 188 H44 Z" fill={WHITE} />
        <path d="M156 166 H134 V188 Z" fill={CREAM} />
        <path d="M62 136 q8 -9 16 0 t16 0 t16 0 t16 0 M62 158 q8 -9 16 0 t16 0" fill="none" strokeWidth={thin} />
      </g>
      <path d="M30 104 V58 L54 32 L78 58 V104 Z" fill={CORAL} />
      <path d="M122 104 V54 L146 28 L170 54 V104 Z" fill={ORANGE} />
      <path d="M76 104 V38 L100 10 L124 38 V104 Z" fill={TEAL} />
      <g fill={WHITE} strokeWidth={thin}>
        <path d="M91 44 H109 V60 H91 Z M46 66 H62 V80 H46 Z M138 62 H154 V76 H138 Z" />
        <path d="M91 104 V84 A9 9 0 0 1 109 84 V104 Z" fill={CREAM} />
      </g>
      <rect x="22" y="100" width="156" height="18" rx="8" fill={CREAM} />
    </>
  );
}

/** Bola de Navidad con una franja de abetos. */
function Ornament({ w }: DrawProps) {
  return (
    <>
      <path d="M100 26 V14 A9 9 0 1 1 109 6" fill="none" strokeWidth={w * 0.85} />
      <circle cx="100" cy="118" r="74" fill={CORAL} />
      <path d="M28 100 Q100 128 172 100 A74 74 0 0 1 169 145 Q100 176 31 145 A74 74 0 0 1 28 100 Z" fill={WHITE} />
      <g fill={TEAL} strokeWidth={w * 0.75}>
        <path d="M100 119 L114 149 H86 Z M64 114 L77 143 L51 140 Z M136 114 L149 140 L123 143 Z" />
      </g>
      <path d="M50 82 Q60 62 80 58" fill="none" stroke={WHITE} strokeWidth={w * 1.2} />
      <rect x="80" y="26" width="40" height="22" rx="6" fill={ORANGE} />
    </>
  );
}

/** Cuadro con una pieza de ciudad: un puente sobre el canal. */
function Wall({ w }: DrawProps) {
  const clip = `pieza-${useId().replace(/\W/g, "")}`;
  // Sin entrante abajo, para que el arco del puente se vea entero.
  const piece = "M46 80 H82 C74 66 84 60 94 60 C104 60 114 66 106 80 H138 V104 C152 96 161 104 161 114 C161 124 152 132 138 124 V166 H46 V130 C60 138 68 130 68 120 C68 110 60 102 46 110 Z";
  const thin = w * 0.75;
  return (
    <>
      <path d="M50 42 L100 12 L150 42" fill="none" strokeWidth={thin} />
      <circle cx="100" cy="11" r="5" fill={ORANGE} strokeWidth={thin} />
      <rect x="10" y="38" width="180" height="154" rx="8" fill={DEEP} />
      <rect x="25" y="52" width="150" height="126" rx="3" fill={WHITE} strokeWidth={thin} />
      <clipPath id={clip}><path d={piece} /></clipPath>
      <g clipPath={`url(#${clip})`} strokeWidth={thin}>
        <rect x="40" y="50" width="130" height="120" fill={ORANGE} stroke="none" />
        <rect x="40" y="146" width="130" height="30" fill={TEAL} />
        <path d="M30 128 C60 116 72 101 94 101 C116 101 128 116 170 128 V152 H122 A28 27 0 0 0 66 152 H30 Z" fill={CREAM} />
        <path d="M80 156 h12 M98 162 h12" fill="none" stroke={WHITE} />
      </g>
      <path d={piece} fill="none" />
    </>
  );
}

const DRAWINGS: Record<ProductKind, (props: DrawProps) => ReactNode> = { sticker: Sticker, keyring: Keyring, magnet: Magnet, ornament: Ornament, wall: Wall };
const OUTLINE = { stroke: INK, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Un objeto suelto. Es decorativo: el texto de al lado siempre lo nombra. El tamaño se da con `className`. */
export default function StoreObject({ kind, className = "w-24", weight = 7 }: { kind: ProductKind; className?: string; weight?: number }) {
  const Drawing = DRAWINGS[kind];
  return (
    <svg viewBox="-4 -4 208 208" aria-hidden="true" data-object={kind} className={`block h-auto shrink-0 overflow-visible ${className}`} {...OUTLINE} strokeWidth={weight}>
      <Drawing w={weight} />
    </svg>
  );
}

/** Coloca un objeto dentro de la escena con el contorno siempre del mismo grosor, se escale lo que se escale. */
function Placed({ kind, x, y, scale, tilt = 0 }: { kind: ProductKind; x: number; y: number; scale: number; tilt?: number }) {
  const Drawing = DRAWINGS[kind];
  const w = 7 / scale;
  return <g transform={`translate(${x} ${y}) rotate(${tilt} ${100 * scale} ${100 * scale}) scale(${scale})`} strokeWidth={w}><Drawing w={w} /></g>;
}

/** El mostrador: el cuadro en la pared, dos objetos colgados de la barra y la pegatina delante. */
export function CounterScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 -10 560 580" role="img" aria-label="Dibujo de un mostrador con los cinco objetos de Memento: pegatina, llavero, imán, bola de Navidad y cuadro de ciudad" className={`block h-auto w-full ${className}`} {...OUTLINE} strokeWidth={7}>
      <path d="M232 14 H552" fill="none" strokeWidth={10} />
      <Placed kind="wall" x={4} y={22} scale={1.08} tilt={-2} />
      <Placed kind="keyring" x={236} y={-5} scale={0.86} />
      <Placed kind="ornament" x={412} y={14} scale={0.74} />
      <rect x="24" y="470" width="512" height="94" fill="#0A7186" />
      <path d="M126 470 V564 M228 470 V564 M332 470 V564 M434 470 V564" fill="none" strokeWidth={4} />
      <Placed kind="sticker" x={254} y={184} scale={1.35} tilt={5} />
      <Placed kind="magnet" x={34} y={250} scale={1.05} tilt={-4} />
      <rect x="5" y="444" width="550" height="32" rx="10" fill="#FFFDF6" />
    </svg>
  );
}
