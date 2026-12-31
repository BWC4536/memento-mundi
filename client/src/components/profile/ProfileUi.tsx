import type { InputHTMLAttributes, ReactNode, Ref } from "react";
import { Link } from "wouter";
import ActionButton from "@/components/ui/ActionButton";
import { initialsOf } from "@/lib/profile";

type Collapsible = { open: boolean; onToggle: () => void };

/** Sección directa sobre el papel: una línea arriba y un título que dice lo que hay. Con `collapsible`, se pliega. */
export function Section({ id, title, description, action, collapsible, children }: { id: string; title: string; description?: ReactNode; action?: ReactNode; collapsible?: Collapsible; children: ReactNode }) {
  const bodyId = `${id}-body`;
  const toggle = collapsible ? (
    <ActionButton variant="secondary" onClick={collapsible.onToggle} aria-expanded={collapsible.open} aria-controls={bodyId}>
      {collapsible.open ? "Cerrar" : "Editar"}
    </ActionButton>
  ) : null;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 border-t-2 border-ink pb-12 pt-7 sm:pb-16 sm:pt-9 lg:scroll-mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="![font-size:2.1rem] sm:![font-size:2.6rem]">
          {title}
        </h2>
        {toggle ?? action}
      </div>
      {description ? <p className="reading mt-3">{description}</p> : null}
      <div id={bodyId} hidden={collapsible ? !collapsible.open : false} className="mt-6">
        {children}
      </div>
    </section>
  );
}

type FieldProps = {
  label: string;
  error?: string;
  hint?: ReactNode;
  prefix?: ReactNode;
  counter?: { value: number; max: number };
  multiline?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  value: string;
  onChange: (value: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "prefix">;

export function Field({ label, error, hint, prefix, counter, multiline = false, inputRef, value, onChange, id, ...input }: FieldProps) {
  const fieldId = id ?? `field-${label.toLowerCase().replace(/\W+/g, "-")}`;
  const describedBy = [error ? `${fieldId}-error` : null, hint ? `${fieldId}-hint` : null].filter(Boolean).join(" ") || undefined;
  const base = "w-full min-w-0 bg-transparent text-[1.125rem] font-bold outline-none placeholder:font-medium placeholder:text-ink/60";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={fieldId} className="text-[1.0625rem] font-bold">
          {label}
        </label>
        {counter ? (
          <span className={`text-[0.9375rem] font-semibold tabular-nums ${counter.value > counter.max ? "text-[#b44728]" : "text-ink/70"}`} aria-live="polite">
            {counter.value}/{counter.max}
          </span>
        ) : null}
      </div>
      <div className={`mt-2 flex items-start gap-1 rounded-xl border-2 bg-[#FFFDF6] px-4 py-3 focus-within:ring-4 focus-within:ring-ink/40 ${error ? "border-[#b44728]" : "border-ink"}`}>
        {prefix ? <span className="shrink-0 text-[1.125rem] font-bold text-ink/70">{prefix}</span> : null}
        {multiline ? (
          <textarea id={fieldId} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error} aria-describedby={describedBy} placeholder={input.placeholder} rows={3} className={`${base} min-h-20 resize-y font-medium`} />
        ) : (
          <input ref={inputRef} id={fieldId} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error} aria-describedby={describedBy} className={base} {...input} />
        )}
      </div>
      {error ? (
        <p id={`${fieldId}-error`} className="mt-1.5 text-base font-bold text-[#9a3a1f]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${fieldId}-hint`} className="mt-1.5 text-base font-medium text-ink/75">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Foto de carné: marco blanco y borde tinta; sin foto, las iniciales. `size` es el ancho. */
export function Avatar({ name, url, size = 96, className = "" }: { name: string; url: string | null; size?: number; className?: string }) {
  return (
    <span className={`block shrink-0 rounded-lg border-2 border-ink bg-white p-1.5 ${className}`} style={{ width: size }}>
      <span className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded bg-[#f2c5a0] font-display text-ink" style={{ fontSize: size * 0.34 }}>
        {url ? <img src={url} alt="" className="h-full w-full object-cover" draggable={false} /> : <span aria-hidden>{initialsOf(name)}</span>}
      </span>
    </span>
  );
}

/** Fila de acción (cuenta, legal…): el título subrayado dice que se pulsa. */
export function ActionRow({ title, description, onClick, href, tone = "default" }: { title: string; description?: string; onClick?: () => void; href?: string; tone?: "default" | "danger" }) {
  const content = (
    <>
      <span className={`block text-[1.1875rem] font-bold leading-tight underline decoration-2 underline-offset-4 ${tone === "danger" ? "text-[#9a3a1f]" : ""}`}>{title}</span>
      {description ? <span className="mt-1.5 block text-base font-medium leading-snug text-ink/75">{description}</span> : null}
    </>
  );
  const className = "block w-full min-h-11 rounded-md py-3.5 text-left transition-colors hover:bg-[#FFFDF6] focus-visible:!outline-ink";
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}
