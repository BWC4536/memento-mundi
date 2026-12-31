import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "wouter";
import ActionButton from "@/components/ui/ActionButton";
import type { ProfileController } from "@/hooks/useProfile";
import { rewardLabel, STATUS_LABELS, validateProofUrl, type UgcClaim, type UgcPlatform } from "@/lib/profile";
import { Field, Section } from "./ProfileUi";

const PLATFORMS: Array<{ id: UgcPlatform; label: string }> = [
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
];

const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "");
const formatDate = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });

const STEPS = [
  { title: "Publica", text: "Sube a tu cuenta pública un post o vídeo con tu scrapbook o tu pegatina." },
  { title: "Envía el enlace", text: "Pégalo aquí. Lo revisamos a mano." },
  { title: "Recibe tu imán", text: "Si se aprueba, te lo enviamos y sumas puntos." },
];

/** Recompensas por contenido generado por el usuario (UGC). */
export default function RewardsSection({ points, claims, controller }: { points: number; claims: UgcClaim[]; controller: ProfileController }) {
  const [platform, setPlatform] = useState<UgcPlatform>("instagram");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);

  const submit = async () => {
    const checked = validateProofUrl(url, platform);
    if (!checked.ok) {
      setError(checked.message);
      return;
    }
    if (claims.some((claim) => claim.proofUrl === checked.url)) {
      setError("Ya enviaste este enlace.");
      return;
    }
    setSending(true);
    const result = await controller.submitClaim(platform, checked.url);
    setSending(false);
    if (result.ok) {
      setUrl("");
      setError(undefined);
      toast.success("Recibido. El estado aparece aquí, en Tus solicitudes.");
    } else setError(result.message);
  };

  return (
    <Section id="recompensas" title="Recompensas" description="Enséñanos tus viajes en redes y te regalamos un imán por cada publicación aprobada.">
      <ol className="reading list-decimal pl-5">
        {STEPS.map((step) => (
          <li key={step.title}>
            <strong>{step.title}.</strong> {step.text}
          </li>
        ))}
      </ol>
      <p className="reading mt-4">
        Tienes <strong>{points === 1 ? "1 punto" : `${points} puntos`}</strong>. Se suman con cada publicación aprobada.
      </p>

      <form
        noValidate
        className="mt-8 max-w-2xl"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div role="radiogroup" aria-label="Red social" className="flex flex-wrap gap-3">
          {PLATFORMS.map((item) => {
            const active = platform === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setPlatform(item.id);
                  setError(undefined);
                }}
                className={`min-h-11 rounded-2xl border-2 border-ink px-5 text-[1.0625rem] font-bold focus-visible:!outline-ink ${active ? "bg-ink text-cream" : "bg-[#FFFDF6]"}`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <div className="mt-5 flex flex-col items-start gap-4 sm:flex-row">
          <div className="w-full min-w-0 flex-1">
            <Field
              id="ugc-url"
              label="Enlace de la publicación"
              type="url"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={url}
              onChange={(value) => {
                setUrl(value);
                setError(undefined);
              }}
              error={error}
              placeholder={platform === "instagram" ? "instagram.com/p/…" : "tiktok.com/@usuario/video/…"}
            />
          </div>
          <ActionButton type="submit" disabled={sending} className="shrink-0 sm:mt-8" icon={sending ? <Loader2 size={16} className="animate-spin" /> : undefined}>
            Enviar
          </ActionButton>
        </div>
        <p className="mt-3 text-base font-medium text-ink/75">
          Una recompensa por publicación. Consulta las{" "}
          <Link href="/terminos" className="font-bold text-ink underline underline-offset-2">
            condiciones
          </Link>
          .
        </p>
      </form>

      <div className="mt-9">
        <h3 className="![font-size:1.6rem]">Tus solicitudes</h3>
        {claims.length === 0 ? (
          <p className="mt-2 text-[1.0625rem] font-medium text-ink/75">Aún no has enviado ninguna publicación.</p>
        ) : (
          <ul className="mt-2 max-w-2xl divide-y divide-ink/30">
            {claims.map((claim) => (
              <li key={claim.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <div className="min-w-0">
                  <a href={claim.proofUrl} target="_blank" rel="noreferrer" className="flex min-h-11 min-w-0 items-center text-[1.0625rem] font-bold underline underline-offset-4 focus-visible:!outline-ink">
                    <span className="truncate">{shortUrl(claim.proofUrl)}</span>
                  </a>
                  <p className="text-base font-medium text-ink/75">
                    Enviada el {formatDate(claim.createdAt)}. {rewardLabel(claim.reward)}.
                  </p>
                </div>
                <p className={`shrink-0 text-[1.0625rem] font-bold ${claim.status === "rejected" ? "text-[#9a3a1f]" : claim.status === "approved" ? "text-teal" : ""}`}>{STATUS_LABELS[claim.status]}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}
