import { Link, useLocation } from "wouter";

const PAGES = [
  { href: "/", label: "Inicio" },
  { href: "/store", label: "Tienda" },
  { href: "/explore", label: "Explorar" },
  { href: "/perfil", label: "Perfil" },
] as const;

const LEGAL = [
  { href: "/privacidad", label: "Privacidad" },
  { href: "/terminos", label: "Términos" },
  { href: "/cookies", label: "Cookies" },
] as const;

/**
 * Pie de página. Va al final del <main>, a todo el ancho; el margen inferior deja libre el hueco del dock flotante,
 * así que la página que lo monta no necesita su propio `pb-32`.
 */
export default function SiteFooter({ className = "" }: { className?: string }) {
  const [location] = useLocation();
  const link = ({ href, label }: { href: string; label: string }) => (
    <li key={href}>
      <Link
        href={href}
        aria-current={location === href ? "page" : undefined}
        className="flex min-h-11 min-w-11 items-center text-[1.0625rem] font-semibold decoration-2 underline-offset-4 hover:underline focus-visible:!outline-ink aria-[current=page]:underline"
      >
        {label}
      </Link>
    </li>
  );

  return (
    <footer className={`mx-auto w-full max-w-7xl px-4 pb-[calc(8rem+env(safe-area-inset-bottom))] text-ink sm:px-8 lg:px-12 ${className}`}>
      <div className="flex flex-col gap-6 border-t-2 border-ink pt-7 md:flex-row md:items-start md:justify-between">
        <Link href="/" aria-label="Memento Mundi, ir a inicio" className="flex min-h-11 w-fit items-center gap-2 focus-visible:!outline-ink">
          <img src="/MEMENTO_LOGO.svg" alt="" className="h-10 w-10 object-contain" draggable={false} />
          <img src="/MEMENTO_FRASE.svg" alt="" className="h-5 w-auto" draggable={false} />
          <img src="/Mundi_bola.svg" alt="" className="h-5 w-auto" draggable={false} />
        </Link>
        <nav aria-label="Pie de página" className="flex flex-col">
          <ul className="flex flex-wrap gap-x-6">{PAGES.map(link)}</ul>
          <ul className="flex flex-wrap gap-x-6">{LEGAL.map(link)}</ul>
        </nav>
      </div>
    </footer>
  );
}
