import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import ActionButton from "@/components/ui/ActionButton";
import BrandDialog from "@/components/ui/BrandDialog";
import BrandSwitch from "@/components/ui/BrandSwitch";
import Mascot from "@/components/ui/Mascot";
import { setAppPreference, useAppPreferences } from "@/lib/app-preferences";
import { openCookiePreferences, useCookieConsent } from "@/lib/cookie-consent";
import { LEGAL_LIST } from "@/lib/legal";
import type { UserSettings } from "@/lib/profile";
import { ActionRow, Section } from "./ProfileUi";

/** BrandSwitch es común: aquí se sube la letra de la descripción y se amplía la zona de toque del interruptor. */
const SWITCHES = "max-w-2xl divide-y divide-ink/30 [&_p+p]:!text-base [&_p+p]:!text-ink/75 [&_[role=switch]]:before:absolute [&_[role=switch]]:before:-inset-2 [&_[role=switch]]:before:content-['']";

/* ------------------------------------------------------------------ */
/* Privacidad                                                          */
/* ------------------------------------------------------------------ */

export function PrivacySection({
  isPrivate,
  settings,
  features,
  onPrivateChange,
  onSettingsChange,
}: {
  isPrivate: boolean;
  settings: UserSettings;
  features: { privacy: boolean; settings: boolean };
  onPrivateChange: (value: boolean) => Promise<boolean>;
  onSettingsChange: (settings: UserSettings) => Promise<boolean>;
}) {
  const [busy, setBusy] = useState<"private" | "marketing" | null>(null);
  const unavailable = "Aún no disponible.";

  return (
    <Section id="privacidad" title="Privacidad" description="Controla quién ve tu perfil y qué te enviamos.">
      <div className={SWITCHES}>
        <BrandSwitch
          checked={isPrivate}
          disabled={!features.privacy || busy === "private"}
          onChange={async (value) => {
            setBusy("private");
            if (await onPrivateChange(value)) toast.success(value ? "Tu perfil ahora es privado." : "Tu perfil ahora es público.");
            setBusy(null);
          }}
          label="Perfil privado"
          description={features.privacy ? "Solo tú verás tu nombre, foto, biografía y redes. Tus scrapbooks mantienen su propia visibilidad." : unavailable}
        />
        <BrandSwitch
          checked={settings.marketingOptIn}
          disabled={!features.settings || busy === "marketing"}
          onChange={async (value) => {
            setBusy("marketing");
            const ok = await onSettingsChange({ marketingOptIn: value, marketingOptInAt: value ? new Date().toISOString() : null });
            if (ok) toast.success(value ? "Te escribiremos de vez en cuando." : "No te enviaremos novedades.");
            setBusy(null);
          }}
          label="Novedades por email"
          description={features.settings ? "Nuevos packs, funciones e ideas de viaje. Puedes darte de baja cuando quieras." : unavailable}
        />
      </div>
      <div className="max-w-2xl border-t border-ink/30">
        <ActionRow title="Cookies" description="Revisa o cambia tu elección." onClick={openCookiePreferences} />
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Cuenta y sesión                                                     */
/* ------------------------------------------------------------------ */

export function AccountSection({
  email,
  canSignOutEverywhere,
  onSignOut,
  onSignOutEverywhere,
  onExport,
  onDelete,
}: {
  email: string | null;
  canSignOutEverywhere: boolean;
  onSignOut: () => Promise<void>;
  onSignOutEverywhere: () => Promise<void>;
  onExport: () => void;
  onDelete: () => Promise<boolean>;
}) {
  const [dialog, setDialog] = useState<"everywhere" | "delete" | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const confirmed = confirmText.trim().toUpperCase() === "ELIMINAR";

  const close = () => {
    if (busy) return;
    setDialog(null);
    setConfirmText("");
  };

  return (
    <Section id="cuenta" title="Cuenta">
      <p className="reading break-words">
        Entras con <strong>{email ?? "Sin email"}</strong>. Te enviamos un código a ese correo, así que no hay contraseña que recordar.
      </p>

      <div className="mt-4 max-w-2xl divide-y divide-ink/30">
        <ActionRow title="Cerrar sesión" description="Solo en este dispositivo." onClick={() => void onSignOut()} />
        {canSignOutEverywhere ? <ActionRow title="Cerrar sesión en todos los dispositivos" description="Útil si has perdido un móvil o usaste un ordenador ajeno." onClick={() => setDialog("everywhere")} /> : null}
        <ActionRow title="Descargar mis datos" description="Un archivo JSON con tu perfil, scrapbooks, pegatinas y solicitudes." onClick={onExport} />
        <ActionRow tone="danger" title="Eliminar cuenta" description="Borra tu perfil, tus scrapbooks y tus fotos para siempre." onClick={() => setDialog("delete")} />
      </div>

      <BrandDialog open={dialog === "everywhere"} onClose={close} title="¿Cerrar todas las sesiones?" description="Tendrás que volver a entrar con un código en cada dispositivo, también en este." media={<Mascot name="02-adios-logout" size="sm" />}>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <ActionButton variant="secondary" onClick={close}>
            Cancelar
          </ActionButton>
          <ActionButton
            disabled={busy}
            icon={busy ? <Loader2 size={16} className="animate-spin" /> : undefined}
            onClick={async () => {
              setBusy(true);
              await onSignOutEverywhere();
              setBusy(false);
              setDialog(null);
            }}
          >
            Cerrar todas
          </ActionButton>
        </div>
      </BrandDialog>

      <BrandDialog
        open={dialog === "delete"}
        onClose={close}
        title="¿Eliminar tu cuenta?"
        media={<Mascot name="35-borrar-papelera" size="sm" />}
        description="Se borrarán tu perfil, tus scrapbooks, tus fotos, tus pegatinas vinculadas y tus solicitudes de recompensa. No se puede deshacer."
      >
        <ActionButton variant="quiet" onClick={onExport} className="mt-4">
          Descargar antes una copia
        </ActionButton>
        <label className="mt-4 block text-[1.0625rem] font-bold">
          Escribe ELIMINAR para confirmar
          <input
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className="mt-2 w-full rounded-xl border-2 border-ink bg-[#FFFDF6] px-4 py-3 text-[1.125rem] font-bold tracking-[.1em] outline-none focus:ring-4 focus:ring-ink/40"
          />
        </label>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <ActionButton variant="secondary" onClick={close}>
            Cancelar
          </ActionButton>
          <button
            type="button"
            disabled={!confirmed || busy}
            onClick={async () => {
              setBusy(true);
              const ok = await onDelete();
              setBusy(false);
              if (ok) {
                setDialog(null);
                setConfirmText("");
              }
            }}
            className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-[#9a3a1f] px-4 text-[1.0625rem] font-bold text-white focus-visible:!outline-ink disabled:opacity-50"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : null} Eliminar para siempre
          </button>
        </div>
      </BrandDialog>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Preferencias de la app                                              */
/* ------------------------------------------------------------------ */

export function AppSection() {
  const preferences = useAppPreferences();
  return (
    <Section id="app" title="Preferencias" description="Se guardan en este dispositivo.">
      <div className={SWITCHES}>
        <BrandSwitch checked={preferences.reduceMotion} onChange={(value) => setAppPreference("reduceMotion", value)} label="Reducir animaciones" description="Quita transiciones y efectos de movimiento." />
      </div>
      <p className="reading max-w-2xl border-t border-ink/30 pt-4">Por ahora, la app solo está en español.</p>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Legal                                                               */
/* ------------------------------------------------------------------ */

export function LegalSection() {
  const decision = useCookieConsent();
  const cookieSummary = !decision ? "Aún no has elegido." : decision.analytics || decision.marketing ? "Has aceptado cookies opcionales." : "Solo las necesarias.";
  return (
    <Section id="legal" title="Legal" description="Cómo tratamos tus datos y las reglas del juego.">
      <div className="max-w-2xl divide-y divide-ink/30">
        {LEGAL_LIST.map((doc) => (
          <ActionRow key={doc.slug} title={doc.title} description={doc.summary} href={doc.path} />
        ))}
        <ActionRow title="Configurar cookies" description={cookieSummary} onClick={openCookiePreferences} />
      </div>
    </Section>
  );
}
