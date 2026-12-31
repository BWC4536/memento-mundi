import { useEffect, useRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Cloud, CloudOff, Loader2, LogIn, RotateCcw, Save, Smartphone } from "lucide-react";
import { getContentBounds, type ScrapbookComposition } from "@/lib/composition";
import type { SyncConflict, SyncState } from "@/lib/composition-sync";
import { summarizeVersion, type SyncNotice } from "@/lib/sync-messages";
import CompositionCanvas from "@/components/scrapbook/CompositionCanvas";

/**
 * Franja de estado bajo la cabecera del editor. Ocupa su propio sitio (no flota),
 * así que nunca tapa el lienzo ni los controles. En escritorio solo aparece si hay
 * algo que explicar: el estado corto ya está en la cabecera.
 */
export function SaveStatusBar({ notice, onAction }: { notice: SyncNotice; onAction: (action: NonNullable<SyncNotice["action"]>) => void }) {
  const { detail, short, tone, action } = notice;
  const warn = tone === "warn";
  const labels = { reintentar: "Reintentar", entrar: "Entrar", elegir: "Elegir" };
  return (
    <div data-testid="save-status" className={`flex shrink-0 items-center gap-2 px-3 text-[14px] font-bold leading-snug sm:px-4 ${detail ? "py-1.5" : "min-h-7 md:hidden"} ${warn ? "bg-[#f2c5a0] text-ink" : "bg-ink text-cream"}`}>
      {warn ? <CloudOff size={16} className="shrink-0" aria-hidden="true" /> : null}
      <p role="status" aria-live="polite" className={`min-w-0 flex-1 ${detail ? "" : tone === "pending" ? "text-orange" : "text-cream/65"}`}>
        {detail ?? short}
      </p>
      {action ? (
        <button type="button" onClick={() => onAction(action)} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-ink bg-orange px-3 text-[15px] font-black text-ink">
          {action === "entrar" ? <LogIn size={15} /> : action === "reintentar" ? <RotateCcw size={15} /> : null} {labels[action]}
        </button>
      ) : null}
    </div>
  );
}

function DialogShell({ labelledBy, onDismiss, wide = false, children }: { labelledBy: string; onDismiss: () => void; wide?: boolean; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  // El foco entra en el diálogo, no sale con el tabulador y vuelve a donde estaba al cerrar.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        dismiss.current();
      }
      if (event.key !== "Tab" || !panel.current) return;
      const buttons = Array.from(panel.current.querySelectorAll<HTMLElement>("button:not(:disabled)"));
      const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
      if (document.activeElement === edge || !panel.current.contains(document.activeElement) || (event.shiftKey && document.activeElement === panel.current)) {
        event.preventDefault();
        (event.shiftKey ? buttons[buttons.length - 1] : buttons[0])?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      before?.focus?.();
    };
  }, []);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[95] flex items-end justify-center bg-ink/70 p-4 backdrop-blur-sm sm:items-center">
      <motion.div
        ref={panel}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        initial={{ y: 16 }}
        animate={{ y: 0 }}
        exit={{ y: 16 }}
        className={`max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-[1.6rem] border-2 border-ink bg-cream p-5 text-ink shadow-hard outline-none ${wide ? "max-w-xl" : "max-w-sm"}`}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

const primary = "flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-orange px-3 text-base font-bold shadow-hard-sm disabled:opacity-60";
const secondary = "min-h-12 rounded-xl border-2 border-ink bg-white px-3 text-base font-bold";

/** Cerrar con algo pendiente: guardar, descartar o seguir. Salir dejando la copia solo se ofrece si la copia existe. */
export function CloseDialog({ state, onSaveAndClose, onLeavePending, onDiscard, onStay }: { state: SyncState; onSaveAndClose: () => void; onLeavePending: () => void; onDiscard: () => void; onStay: () => void }) {
  const saving = state.phase === "guardando";
  const waiting = !state.unsaved && (state.phase === "pendiente" || state.phase === "error" || state.phase === "conflicto" || saving);
  // Se está subiendo lo anterior y además hay algo nuevo sin guardar: se puede salir si lo nuevo está copiado.
  const newer = saving && state.unsaved;
  const canLeave = (waiting || newer) && state.copied;
  const title = saving ? "Se está guardando" : waiting ? "Aún no está en la nube" : "¿Cerrar sin guardar?";
  const reason = newer ? "Además tienes cambios nuevos sin guardar." : saving ? "Puedes esperar o cerrar." : waiting ? state.message : "Tienes cambios sin guardar en este scrapbook.";
  const copy = canLeave
    ? newer
      ? "Si cierras, lo nuevo se queda en este dispositivo para seguir después."
      : state.phase === "error" || state.phase === "conflicto"
      ? "Hay una copia en este dispositivo: puedes cerrar y resolverlo después."
      : "Hay una copia en este dispositivo: si cierras, se subirá sola cuando se pueda."
    : state.copyFailed
      ? "En este dispositivo no hay copia: si cierras la app se perderá."
      : null;
  return (
    <DialogShell labelledBy="close-title" onDismiss={onStay}>
      <h2 id="close-title" className="!text-3xl">{title}</h2>
      <p className="mt-2 text-base font-semibold leading-snug text-ink/80">{[reason, copy].filter(Boolean).join(" ")}</p>
      <div className="mt-5 grid gap-2">
        <button type="button" disabled={saving} onClick={onSaveAndClose} className={primary}>
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {saving ? "Guardando…" : waiting ? "Reintentar y cerrar" : "Guardar y cerrar"}
        </button>
        {canLeave ? (
          <button type="button" onClick={onLeavePending} className={secondary}>
            {state.phase === "error" || state.phase === "conflicto" ? "Cerrar y dejarlo pendiente" : newer ? "Cerrar y seguir después" : "Cerrar y subir después"}
          </button>
        ) : null}
        {saving ? null : (
          <button type="button" onClick={onDiscard} className={secondary}>
            Descartar cambios
          </button>
        )}
        <button type="button" onClick={onStay} className="min-h-11 text-base font-bold underline">
          Seguir editando
        </button>
      </div>
    </DialogShell>
  );
}

function VersionCard({ icon, title, composition, other, action, onChoose, main }: { icon: ReactNode; title: string; composition: ScrapbookComposition; other: ScrapbookComposition; action: string; onChoose: () => void; main?: boolean }) {
  const { counts, onlyHere } = summarizeVersion(composition, other);
  const { width, height } = getContentBounds(composition);
  return (
    <section aria-label={title} className="flex flex-col gap-2 rounded-2xl border-2 border-ink bg-white/60 p-3">
      <h3 className="flex items-center gap-1.5 !text-xl [&>svg]:shrink-0">
        {icon} {title}
      </h3>
      <div className="flex h-24 items-center justify-center overflow-hidden rounded-xl border-2 border-ink/20 bg-[#D8E2DC] [container-type:size] sm:h-32" aria-hidden="true">
        <CompositionCanvas composition={composition} label="" className="shrink-0" style={{ width: `min(100cqw, ${(100 * width) / height}cqh)` }} />
      </div>
      <p className="text-[14px] font-bold text-ink/80">{counts}</p>
      {onlyHere.length ? <p className="text-[14px] font-semibold text-ink/80 [overflow-wrap:anywhere]">Solo aquí: {onlyHere.map((text) => `«${text}»`).join(", ")}</p> : null}
      <button type="button" onClick={onChoose} className={`mt-auto ${main ? primary : secondary}`}>
        {action}
      </button>
    </section>
  );
}

/** Dos versiones distintas: se enseñan las dos y no se borra ninguna hasta que el usuario decide. */
export function ConflictDialog({ conflict, onKeep, onLater }: { conflict: SyncConflict; onKeep: (keep: "dispositivo" | "nube") => void; onLater: () => void }) {
  const { local, remote, oldCopy } = conflict;
  return (
    <DialogShell labelledBy="conflict-title" onDismiss={onLater} wide>
      <h2 id="conflict-title" className="!text-3xl">Hay dos versiones</h2>
      <p className="mt-2 text-base font-semibold leading-snug text-ink/80">
        {oldCopy ? "Este dispositivo conserva una copia antigua distinta de lo que hay en la nube." : "Este álbum cambió en otro sitio mientras aquí tenías cambios sin subir."} Elige cuál conservar: la otra se sustituirá.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <VersionCard icon={<Smartphone size={16} />} title="En este dispositivo" composition={local} other={remote} action="Conservar esta" onChoose={() => onKeep("dispositivo")} main />
        <VersionCard icon={<Cloud size={16} />} title="En la nube" composition={remote} other={local} action="Conservar la de la nube" onChoose={() => onKeep("nube")} />
      </div>
      <button type="button" onClick={onLater} className="mt-3 min-h-11 w-full text-base font-bold underline">
        Decidir más tarde
      </button>
    </DialogShell>
  );
}
