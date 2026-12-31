import type { ReactNode } from "react";
import ActionButton from "./ActionButton";
import Mascot, { type MascotName, type MascotSize } from "./Mascot";

type Action = { label: string; onClick: () => void; icon?: ReactNode };

type EmptyStateProps = {
  mascot: MascotName;
  title: string;
  description?: ReactNode;
  action?: Action;
  secondaryAction?: Action;
  mascotSize?: MascotSize;
  /** Texto alternativo si la mascota comunica el estado (errores, sin conexión…). Sin él es decorativa. */
  mascotAlt?: string;
  className?: string;
};

/** Estado vacío / de error reutilizable: mascota + título + texto + CTA, directo sobre el papel. */
export default function EmptyState({ mascot, title, description, action, secondaryAction, mascotSize = "md", mascotAlt, className = "" }: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-start gap-5 py-6 text-left text-ink sm:flex-row sm:items-center sm:gap-10 sm:py-8 ${className}`}>
      <div className="shrink-0">
        {mascotAlt ? <Mascot name={mascot} size={mascotSize} mobileSize="sm" decorative={false} alt={mascotAlt} /> : <Mascot name={mascot} size={mascotSize} mobileSize="sm" />}
      </div>
      <div className="min-w-0">
        <p className="max-w-xl text-balance font-display !leading-[1.12] text-3xl sm:text-4xl">{title}</p>
        {description ? <div className="reading mt-3">{description}</div> : null}
        {action || secondaryAction ? (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {action ? <ActionButton onClick={action.onClick} icon={action.icon}>{action.label}</ActionButton> : null}
            {secondaryAction ? <ActionButton variant="secondary" onClick={secondaryAction.onClick} icon={secondaryAction.icon}>{secondaryAction.label}</ActionButton> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
