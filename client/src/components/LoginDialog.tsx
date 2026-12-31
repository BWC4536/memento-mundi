import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { closeLoginDialog, openLoginDialog, useLoginDialogOpen } from "@/hooks/useAppAuth";
import { authStore, consumeAuthLinkError, friendlyAuthError, useSupabaseSession } from "@/lib/supabase/auth";
import ActionButton from "@/components/ui/ActionButton";
import BrandDialog from "@/components/ui/BrandDialog";
import Mascot from "@/components/ui/Mascot";

const RESEND_SECONDS = 60;

/** Inicio de sesión con Supabase: email → código de 6 dígitos (o enlace mágico del email). */
export default function LoginDialog() {
  const open = useLoginDialogOpen();
  const { session, ready } = useSupabaseSession();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Si el enlace mágico trae un error, abrimos el diálogo para explicarlo.
  useEffect(() => {
    if (!ready) return;
    const linkError = consumeAuthLinkError();
    if (linkError) {
      setError(linkError);
      openLoginDialog();
    }
  }, [ready]);

  // Solo cuenta una sesión nueva: con la caducada (el servidor la rechaza, pero aún consta aquí) hay que dejar entrar otra vez.
  const tokenAtOpen = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!open) {
      tokenAtOpen.current = undefined;
      return;
    }
    if (tokenAtOpen.current === undefined) tokenAtOpen.current = session?.accessToken ?? null;
    if (session && session.accessToken !== tokenAtOpen.current) {
      closeLoginDialog();
      toast.success("Sesión iniciada. ¡Bienvenido a tu atlas!");
    }
  }, [open, session]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 50);
  }, [open, step]);

  const store = authStore;
  if (!store) return null;

  const sendCode = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Escribe un email válido.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await store.requestEmailCode(email, window.location.origin + window.location.pathname);
      setStep("code");
      setCode("");
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (code.replace(/\D/g, "").length < 6) {
      setError("El código tiene 6 dígitos.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await store.verifyEmailCode(email, code.replace(/\D/g, ""));
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    closeLoginDialog();
    setError(null);
  };

  const field = "mt-1 w-full rounded-xl border-2 border-ink bg-card px-4 py-3 outline-none focus:ring-4 focus:ring-orange/40";

  // BrandDialog cierra con Escape, retiene el foco y lo devuelve al botón que abrió.
  return (
    <BrandDialog
      open={open}
      onClose={close}
      zIndex={100}
      title={step === "email" ? "Entra en tu atlas" : "Revisa tu correo"}
      media={<Mascot key={step} name={step === "email" ? "18-candado-privacidad" : "19-email"} size="sm" />}
      description={
        <p className="text-[1.0625rem] leading-snug text-ink">
          {step === "email" ? (
            "Te mandamos un código para entrar sin contraseña. Si es tu primera vez, creamos tu cuenta."
          ) : (
            <>
              Hemos enviado un código a <strong className="[overflow-wrap:anywhere]">{email.trim()}</strong>. Escribe aquí los 6 dígitos. Si el correo solo trae un enlace, ábrelo en este mismo navegador.
            </>
          )}
        </p>
      }
    >
      <form
        className="mt-5 space-y-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void (step === "email" ? sendCode() : verify());
        }}
      >
        {step === "email" ? (
          <label className="block text-base font-bold">
            Email
            <input
              ref={inputRef}
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="tu@email.com"
              className={`${field} text-lg font-semibold`}
            />
          </label>
        ) : (
          <label className="block text-base font-bold">
            Código
            <input
              ref={inputRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              maxLength={10}
              onChange={(event) => setCode(event.target.value.replace(/[^\d ]/g, ""))}
              placeholder="123456"
              className={`${field} text-center font-mono text-2xl tracking-[0.4em]`}
            />
          </label>
        )}
        {error ? (
          <p role="alert" className="rounded-xl border-2 border-[#b44728] bg-[#f2c5a0]/60 px-3 py-2 text-base font-bold text-[#7a2c16]">
            {error}
          </p>
        ) : null}
        <ActionButton type="submit" disabled={busy} icon={busy ? <Loader2 size={17} className="animate-spin" /> : undefined} className="w-full">
          {step === "email" ? "Enviar código" : "Entrar"}
        </ActionButton>
      </form>

      {step === "code" ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4">
          <ActionButton variant="quiet" onClick={() => { setStep("email"); setError(null); }}>
            Cambiar email
          </ActionButton>
          <ActionButton variant="quiet" disabled={cooldown > 0 || busy} onClick={() => void sendCode()}>
            {cooldown > 0 ? `Reenviar en ${cooldown} s` : "Reenviar código"}
          </ActionButton>
        </div>
      ) : null}
    </BrandDialog>
  );
}
