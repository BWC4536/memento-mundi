import type { CSSProperties, ReactNode } from "react";

/** Ancho de cada mayúscula de Brasika en em, medido en el navegador. Lo que falte cuenta como 0.92. */
const ADVANCE: Record<string, number> = {
  A: 0.88, B: 0.79, C: 0.82, D: 0.86, E: 0.76, F: 0.75, G: 0.85, H: 0.86, I: 0.33, J: 0.34, K: 0.82, L: 0.67, M: 1.02,
  N: 0.86, O: 0.91, P: 0.77, Q: 0.91, R: 0.8, S: 0.75, T: 0.79, U: 0.8, V: 0.89, W: 1.21, X: 0.88, Y: 0.77, Z: 0.79,
  " ": 0.25, ".": 0.32, ",": 0.32, ":": 0.32, "!": 0.33, "¡": 0.33, "?": 0.61, "¿": 0.61, "-": 0.56,
};
/** A partir de este ancho (em) una línea ya no cabe entera en el móvil: se parte por palabras. */
const LONG_LINE = 10.5;

/** Ancho de un texto en Brasika mayúscula, en em sobre la propia letra. */
export function brasikaWidth(text: string) {
  const plain = text.toLocaleUpperCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return Array.from(plain).reduce((width, char) => width + (ADVANCE[char] ?? 0.92), 0);
}

/**
 * Cuerpo de letra que hace caber la línea más ancha en su columna (sin pasar del de la portada) y sangría de cada línea.
 * La más ancha manda y no se sangra; las demás se escalonan a su alrededor, como «VIVE EL Mundi».
 */
export function pageTitleLayout(lines: readonly string[]) {
  const widths = lines.map(brasikaWidth);
  const widest = Math.max(1, ...widths);
  const wraps = widest > LONG_LINE;
  const anchor = widths.indexOf(widest);
  const indents = widths.map((width, index) => (wraps || index === anchor ? 0 : Math.min((index - anchor) % 2 ? 0.9 : 0.35, widest - width + 0.45)));
  const needed = wraps
    ? Math.max(1, ...lines.flatMap((line) => line.split(/\s+/)).map(brasikaWidth))
    : Math.max(...widths.map((width, index) => width + indents[index]), widest);
  const cap = wraps ? "clamp(2.5rem, 9vw, 5rem)" : "clamp(3.25rem, 16vw, 8.25rem)";
  // El 1 % de más absorbe el redondeo.
  return { wraps, indents, fontSize: `max(1.5rem, min(calc(100cqw / ${(needed * 1.01).toFixed(2)}), ${cap}))` };
}

type Props = {
  /** Una entrada por línea; se escalonan. Con una sola línea larga (el título de un álbum) se parte por palabras. */
  lines: readonly string[];
  /** Entradilla bajo el título. */
  children?: ReactNode;
  /** Fotos u objeto a la derecha (debajo en móvil y tableta). */
  aside?: ReactNode;
  className?: string;
};

/** Título de página (h1) sobre papel: Brasika verde, enorme y a la izquierda. El margen exterior lo pone la página. */
export default function PageTitle({ lines, children, aside, className = "" }: Props) {
  const { wraps, indents, fontSize } = pageTitleLayout(lines);
  // La tilde de una mayúscula sobresale por arriba y la J por abajo: necesitan aire para no chocar con la línea vecina.
  const accented = /[áéíóúüñ]/i.test((wraps ? lines : lines.slice(1)).join(""));
  const descends = /j/i.test((wraps ? lines : lines.slice(0, -1)).join(""));
  const leading = accented ? "!leading-[1.2]" : descends ? "!leading-[1.12]" : wraps ? "!leading-[1.02]" : "!leading-[.97]";

  return (
    <header className={`grid items-center gap-x-10 gap-y-9 ${aside ? "lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]" : ""} ${className}`}>
      <div className="@container min-w-0">
        {/* El tamaño va con ! porque el CSS global de h1 lo fija con !important. */}
        <h1
          className={`font-display uppercase text-teal ${leading} ${wraps ? "text-balance" : ""} ![font-size:var(--page-title-size)]`}
          style={{ "--page-title-size": fontSize } as CSSProperties}
        >
          {lines.map((line, index) => (
            <span key={index} className={`block ${wraps ? "" : "whitespace-nowrap"}`} style={indents[index] ? { marginLeft: `${indents[index].toFixed(2)}em` } : undefined}>
              {line}{index < lines.length - 1 ? " " : ""}
            </span>
          ))}
        </h1>
        {children ? <div className="reading mt-6 sm:mt-8">{children}</div> : null}
      </div>
      {aside ? <div className="min-w-0">{aside}</div> : null}
    </header>
  );
}
