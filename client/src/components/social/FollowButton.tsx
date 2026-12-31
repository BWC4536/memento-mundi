type Props = {
  active: boolean;
  onClick: () => void;
  /** Nombre de la persona, para el lector de pantalla. */
  name: string;
  /** Ya me sigue: seguirla nos hace amigos. */
  back?: boolean;
  className?: string;
};

export default function FollowButton({ active, onClick, name, back = false, className = "" }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${active ? "Siguiendo" : back ? "Seguir también" : "Seguir"} a ${name}`}
      className={`min-h-11 max-w-[6.25rem] shrink-0 rounded-xl border-2 border-ink px-3 text-base font-bold leading-tight sm:max-w-none transition-colors focus-visible:!outline-ink ${active ? "bg-transparent hover:bg-card" : "bg-orange hover:bg-card"} ${className}`}
    >
      {active ? "Siguiendo" : back ? "Seguir también" : "Seguir"}
    </button>
  );
}
