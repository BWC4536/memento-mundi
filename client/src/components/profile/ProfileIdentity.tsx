import type { CSSProperties, ReactNode } from "react";
import ActionButton from "@/components/ui/ActionButton";
import { brasikaWidth } from "@/components/ui/PageTitle";
import { instagramUrl, tiktokUrl, type LinkedSticker, type Profile } from "@/lib/profile";
import { Avatar } from "./ProfileUi";

const memberSince = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-ES", { month: "long", year: "numeric" }) : null);
const stampDate = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
const websiteLabel = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

/** Cada sello cae de una manera: giro y forma fijos según su posición. */
const STAMPS = ["-rotate-6 rounded-full", "rotate-3 rounded-2xl", "-rotate-2 rounded-[50%]", "rotate-6 rounded-full", "-rotate-3 rounded-2xl", "rotate-2 rounded-[50%]"];

/** Pasaporte abierto: dos páginas de papel y un pliegue (en móvil, una encima de la otra). */
export function Passport({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className="rounded-[1.4rem] border-2 border-ink bg-teal p-2 shadow-hard sm:p-3">
      <div className="grid overflow-hidden rounded-xl border-2 border-ink bg-[#FFFDF6] md:grid-cols-2">
        <div className="min-w-0 p-5 sm:p-8 md:bg-[linear-gradient(90deg,transparent_88%,rgba(11,33,48,.1))] lg:p-10">{left}</div>
        <div className="min-w-0 border-t-2 border-ink/40 p-5 shadow-[inset_0_14px_14px_-14px_rgba(11,33,48,.35)] sm:p-8 md:border-l-2 md:border-t-0 md:shadow-[inset_14px_0_14px_-14px_rgba(11,33,48,.35)] lg:p-10">{right}</div>
      </div>
    </div>
  );
}

/** La página de los datos: cómo te ven los demás. */
function Holder({ profile, onEdit }: { profile: Profile; onEdit: () => void }) {
  const since = memberSince(profile.createdAt);
  const socials = [
    profile.instagram ? { href: instagramUrl(profile.instagram), label: `@${profile.instagram}`, name: "Instagram" } : null,
    profile.tiktok ? { href: tiktokUrl(profile.tiktok), label: `@${profile.tiktok}`, name: "TikTok" } : null,
    profile.website ? { href: profile.website, label: websiteLabel(profile.website), name: "Web" } : null,
  ].flatMap((item) => (item ? [item] : []));
  // La palabra más ancha del nombre manda en el cuerpo de letra, para no partirla.
  const words = profile.displayName.trim().split(/\s+/);
  const widest = Math.max(1, ...words.map(brasikaWidth));
  // Mismo criterio que PageTitle: la tilde sube y la J (o la Q) baja. Si pueden encontrarse de una línea a otra, hace falta aún más aire.
  const accent = /[áéíóúüñ]/i;
  const descender = /[jq]/i;
  const collides = descender.test(words.slice(0, -1).join("")) && accent.test(words.slice(1).join(""));
  const leading = collides ? "!leading-[1.45]" : accent.test(profile.displayName) || descender.test(profile.displayName) ? "!leading-[1.2]" : "!leading-[1.08]";

  return (
    <>
      <div className="flex flex-wrap items-end gap-4 sm:gap-6">
        <Avatar name={profile.displayName} url={profile.avatarUrl} size={144} className="-rotate-2 !w-28 sm:!w-36" />
        <div className="min-w-[9rem] flex-1 pb-1 text-[1.0625rem] leading-snug">
          <p className="break-words font-bold">{profile.username ? `@${profile.username}` : "Sin nombre de usuario"}</p>
          {since ? <p className="mt-1 font-medium text-ink/75">En Memento desde {since}</p> : null}
        </div>
      </div>

      <div className="@container mt-6">
        <h1
          className={`break-words font-display uppercase ${leading} text-teal ![font-size:var(--name-size)]`}
          style={{ "--name-size": `max(1.6rem, min(calc(100cqw / ${(widest * 1.02).toFixed(2)}), 4.25rem))` } as CSSProperties}
        >
          {profile.displayName}
        </h1>
      </div>

      <p className="reading mt-4 whitespace-pre-line break-words">{profile.bio || "Añade una biografía para que tus compañeros de viaje te reconozcan."}</p>

      {socials.length > 0 ? (
        <ul className="mt-3">
          {socials.map((social) => (
            <li key={social.name} className="min-w-0">
              <a href={social.href} target="_blank" rel="noreferrer" className="flex min-h-11 w-fit max-w-full items-center gap-2 text-[1.0625rem] focus-visible:!outline-ink">
                <span className="shrink-0 font-medium text-ink/75">{social.name}</span>
                <span className="truncate font-bold underline decoration-2 underline-offset-4">{social.label}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {profile.isPrivate ? <p className="mt-3 text-[1.0625rem] font-bold">Perfil privado: solo tú ves estos datos.</p> : null}

      <ActionButton onClick={onEdit} className="mt-6">
        Editar perfil
      </ActionButton>
    </>
  );
}

/** La página de los sellos: las pegatinas vinculadas y lo que llevas acumulado. */
function Stamps({ stickers, scrapbooks, points, onScan }: { stickers: LinkedSticker[]; scrapbooks: number; points: number; onScan: () => void }) {
  const shown = stickers.slice(0, 6);
  // Con uno o dos sellos, van grandes para que la página no quede vacía.
  const big = stickers.length <= 2;
  return (
    <div className="flex h-full flex-col">
      <h2 className="![font-size:1.75rem]">Tus sellos</h2>
      {stickers.length === 0 ? (
        <div className="flex flex-1 flex-col items-start justify-center py-6">
          <p className="reading">Todavía no tienes ninguno. Escanea la pegatina de tu pack y su sello aparecerá en esta página.</p>
          <ActionButton variant="secondary" onClick={onScan} className="mt-5">
            Escanear pegatina
          </ActionButton>
        </div>
      ) : (
        <div className="flex-1 py-6">
          <ul className={`flex h-full flex-wrap content-center items-center gap-x-6 gap-y-6 px-1 ${big ? "justify-center" : ""}`}>
            {shown.map((sticker, index) => (
              <li key={sticker.id} className={`flex ${big ? "h-48 w-48" : "h-36 w-36"} flex-col items-center justify-center border-[3px] border-teal p-3 text-center text-teal outline outline-1 outline-offset-4 outline-teal ${STAMPS[index % STAMPS.length]}`}>
                <span className={`line-clamp-2 max-w-full break-words font-display !leading-[1.15] ${big ? "text-3xl" : "text-xl"}`}>{sticker.title}</span>
                <span className="mt-1 text-[0.9375rem] font-bold leading-tight">{sticker.unlockedAt ? stampDate(sticker.unlockedAt) : "Sin activar"}</span>
              </li>
            ))}
          </ul>
          {stickers.length > shown.length ? (
            <p className="mt-5 text-[1.0625rem] font-medium">
              Y {stickers.length - shown.length} más en <a href="#pegatinas" className="font-bold underline underline-offset-4">Pegatinas</a>.
            </p>
          ) : null}
        </div>
      )}
      <p className="reading border-t-2 border-dashed border-ink/30 pt-4">
        Llevas <strong>{count(scrapbooks, "scrapbook", "scrapbooks")}</strong>, <strong>{count(stickers.length, "pegatina", "pegatinas")}</strong> y <strong>{count(points, "punto", "puntos")}</strong>.
      </p>
    </div>
  );
}

export default function ProfileIdentity({ profile, stickers, scrapbooks, onEdit, onScan }: { profile: Profile; stickers: LinkedSticker[]; scrapbooks: number; onEdit: () => void; onScan: () => void }) {
  return (
    <section aria-label="Tu perfil">
      <Passport left={<Holder profile={profile} onEdit={onEdit} />} right={<Stamps stickers={stickers} scrapbooks={scrapbooks} points={profile.ugcPoints} onScan={onScan} />} />
    </section>
  );
}
