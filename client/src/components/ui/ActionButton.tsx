import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "wouter";

/** Se llama ActionButton porque ui/button.tsx (shadcn) ya existe y chocaría en sistemas que no distinguen mayúsculas. */
const VARIANTS = {
  primary: "rounded-2xl border-2 border-ink bg-orange px-6 py-3 shadow-hard-sm hover:-translate-y-0.5 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none",
  secondary: "rounded-2xl border-2 border-ink bg-card px-6 py-3 hover:bg-white active:translate-y-0.5 active:bg-[#e7d8c2]",
  quiet: "rounded-md px-1 py-2 underline decoration-2 underline-offset-4 hover:decoration-[3px] active:text-teal",
} as const;

const DISABLED = {
  primary: "rounded-2xl border-2 border-ink/50 bg-transparent px-6 py-3",
  secondary: "rounded-2xl border-2 border-ink/50 bg-transparent px-6 py-3",
  quiet: "rounded-md px-1 py-2",
} as const;

export type ActionButtonVariant = keyof typeof VARIANTS;

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  variant?: ActionButtonVariant;
  /** Con `href` es un enlace: de la app (wouter) o, si empieza por http, mailto, tel o #, uno normal. */
  href?: string;
  onClick?: () => void;
  /** Delante del texto y solo si aporta algo que el texto no dice. */
  icon?: ReactNode;
  children: ReactNode;
};

/** Botón de la marca: 44 px de alto mínimo, letra de 17 px. Los atributos sueltos (aria-*, type, form…) llegan al botón. */
export default function ActionButton({ variant = "primary", href, onClick, icon, children, disabled = false, className = "", type = "button", ...rest }: Props) {
  const classes = `inline-flex min-h-11 min-w-11 max-w-full items-center justify-center gap-2.5 text-center text-[1.0625rem] font-bold leading-tight transition-transform focus-visible:!outline-ink ${
    disabled ? `cursor-not-allowed text-ink/65 ${DISABLED[variant]}` : `text-ink ${VARIANTS[variant]}`
  } ${className}`;
  const content = (
    <>
      {icon ? <span aria-hidden className="shrink-0">{icon}</span> : null}
      {children}
    </>
  );

  if (href && !disabled) {
    const label = { "aria-label": rest["aria-label"], "aria-describedby": rest["aria-describedby"], id: rest.id, title: rest.title };
    if (/^(https?:|mailto:|tel:|#)/.test(href)) return <a href={href} onClick={onClick} className={classes} {...label}>{content}</a>;
    return <Link href={href} onClick={onClick} className={classes} {...label}>{content}</Link>;
  }

  return (
    <button {...rest} type={type} disabled={disabled} onClick={onClick} className={classes}>
      {content}
    </button>
  );
}
