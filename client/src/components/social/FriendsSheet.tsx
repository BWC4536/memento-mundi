import { useEffect, useRef, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { describeSocialError, getSocialRepository, usePeopleSearch } from "@/hooks/useSocial";
import { authorName, plural } from "@/lib/social/format";
import { profileUrl, shareLink } from "@/lib/social/share";
import { emitSocial } from "@/lib/social/sync";
import type { ConnectionKind, SocialUser } from "@/lib/social/types";
import ActionButton from "@/components/ui/ActionButton";
import FollowButton from "./FollowButton";
import Sheet from "./Sheet";
import SocialAvatar from "./SocialAvatar";
import { tabClass } from "./tabs";

export const CONNECTION_TABS: Array<{ id: ConnectionKind; label: string; empty: string }> = [
  { id: "friends", label: "Amigos", empty: "Cuando tú y otra persona os sigáis, aparecerá aquí." },
  { id: "followers", label: "Te siguen", empty: "Comparte tu perfil para que te encuentren." },
  { id: "following", label: "Sigues", empty: "Busca arriba por @usuario o por nombre." },
];

/** Seguir / dejar de seguir con actualización optimista (todas las listas se enteran por evento). */
async function toggleFollow(user: SocialUser) {
  const repo = getSocialRepository();
  if (!repo) return;
  const value = !user.followed_by_me;
  emitSocial({ type: "follow", userId: user.id, following: value });
  try {
    await repo.setFollowing(user.id, value);
  } catch (error) {
    emitSocial({ type: "follow", userId: user.id, following: !value });
    toast.error(describeSocialError(error));
  }
}

function relation(user: SocialUser) {
  if (user.followed_by_me && user.follows_me) return "Amigos";
  if (user.follows_me) return "Te sigue";
  return null;
}

function PersonRow({ user, onOpen }: { user: SocialUser; onOpen: (id: string) => void }) {
  const tag = relation(user);
  const name = authorName(user);
  return (
    <li className="flex items-center gap-3 py-3">
      <button type="button" onClick={() => onOpen(user.id)} aria-label={`Ver perfil de ${name}`} className="shrink-0 rounded-full focus-visible:!outline-ink">
        <SocialAvatar author={user} size={46} />
      </button>
      <button type="button" onClick={() => onOpen(user.id)} className="min-w-0 flex-1 text-left leading-tight">
        <span className="block truncate text-lg font-bold hover:underline">{name}</span>
        {user.display_name && user.username ? <span className="block truncate text-base text-ink/80">{user.display_name}</span> : null}
        <span className="block truncate text-base text-ink/75 lining-nums">{tag ?? plural(user.post_count, "publicación", "publicaciones")}</span>
      </button>
      <FollowButton active={user.followed_by_me} back={user.follows_me} name={name} onClick={() => void toggleFollow(user)} />
    </li>
  );
}

type Props = {
  meId: string | null;
  initialTab?: ConnectionKind;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
};

/** Buscar amigos por @usuario o nombre, y ver tus amigos, quién te sigue y a quién sigues. */
export default function FriendsSheet({ meId, initialTab = "friends", onClose, onOpenProfile }: Props) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<ConnectionKind>(initialTab);
  const inputRef = useRef<HTMLInputElement>(null);
  const people = usePeopleSearch(query, tab);

  // En escritorio el cursor va directo al buscador; en móvil no, para no tapar la lista con el teclado.
  useEffect(() => {
    if (window.matchMedia("(min-width: 640px)").matches) inputRef.current?.focus();
  }, []);

  const invite = async () => {
    if (!meId) return;
    const result = await shareLink(profileUrl(meId), "Sígueme en Memento Mundi", "Mis viajes, fotos y lugares en Memento Mundi.");
    if (result === "copied") toast.success("Enlace de tu perfil copiado.");
    else if (result === "failed") toast.error("No se pudo compartir.");
  };

  const current = CONNECTION_TABS.find((item) => item.id === tab)!;

  return (
    <Sheet label="Buscar amigos" onClose={onClose} width="md" bleed>
      <div className="flex min-h-[70dvh] flex-col sm:min-h-[560px]">
        <div className="sticky top-0 z-10 border-b-2 border-ink bg-cream px-4 pt-6 sm:px-6">
          <h2 className="pr-14 font-display text-teal ![font-size:1.9rem]">Buscar amigos</h2>
          <div className="relative mb-4 mt-4">
            <Search size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden />
            <input
              ref={inputRef}
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={query}
              onChange={(event) => setQuery(event.target.value.slice(0, 60))}
              placeholder="@usuario o nombre"
              aria-label="Buscar personas por @usuario o nombre"
              className="min-h-12 w-full rounded-xl border-2 border-ink bg-white pl-11 pr-12 text-lg placeholder:text-ink/70 outline-none focus:ring-4 focus:ring-orange [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button type="button" onClick={() => { setQuery(""); inputRef.current?.focus(); }} aria-label="Borrar búsqueda" className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg hover:bg-orange focus-visible:!outline-ink">
                <X size={18} />
              </button>
            ) : null}
          </div>
          {!people.searching ? (
            <div role="tablist" aria-label="Tus conexiones" className="-mb-0.5 flex gap-1">
              {CONNECTION_TABS.map((item) => {
                const active = item.id === tab;
                return (
                  <button key={item.id} type="button" role="tab" aria-selected={active} onClick={() => setTab(item.id)} className={tabClass(active)}>
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="flex-1 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6" aria-live="polite" aria-busy={people.loading}>
          {people.error ? <p className="mt-4 rounded-xl bg-[#f2c5a0] p-4 text-[1.0625rem] font-semibold">{people.error}</p> : null}

          {people.loading && people.users.length === 0 ? (
            <div className="flex justify-center py-10"><Loader2 className="animate-spin text-ink/70" size={22} aria-label="Buscando" /></div>
          ) : null}

          {!people.loading && !people.error && people.users.length === 0 ? (
            <div className="py-8">
              <p className="break-words font-display text-2xl !leading-[1.12]">{people.searching ? `Nadie se llama «${query.trim()}»` : tab === "friends" ? "Aún no tienes amigos aquí" : tab === "followers" ? "Aún no te sigue nadie" : "Aún no sigues a nadie"}</p>
              <p className="reading mt-2">{people.searching ? "Prueba con otra parte del nombre o del @usuario. Las cuentas privadas no aparecen." : current.empty}</p>
            </div>
          ) : null}

          {people.users.length ? (
            <ul className={`divide-y divide-ink/25 transition-opacity ${people.loading ? "opacity-60" : ""}`}>
              {people.users.map((user) => (
                <PersonRow key={user.id} user={user} onOpen={onOpenProfile} />
              ))}
            </ul>
          ) : null}

          <div className="mt-4 border-t-2 border-ink pt-5">
            <p className="text-lg leading-snug">¿No están aquí todavía? Mándales el enlace de tu perfil para que te sigan.</p>
            <ActionButton variant="secondary" className="mt-3" onClick={() => void invite()}>Invitar a tus amigos</ActionButton>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
