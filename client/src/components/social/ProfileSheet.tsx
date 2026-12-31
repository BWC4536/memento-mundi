import { useEffect, useState } from "react";
import { Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { describeSocialError, getSocialRepository, useFeed } from "@/hooks/useSocial";
import { authorName, plural } from "@/lib/social/format";
import { profileUrl, shareLink } from "@/lib/social/share";
import { emitSocial, useSocialEvents } from "@/lib/social/sync";
import type { ConnectionKind, SocialPost, SocialProfile } from "@/lib/social/types";
import ActionButton from "@/components/ui/ActionButton";
import PostGrid from "./PostGrid";
import Sheet from "./Sheet";
import SocialAvatar from "./SocialAvatar";

type Props = {
  userId: string;
  meId: string | null;
  onClose: () => void;
  onOpenPost: (post: SocialPost) => void;
  onEditProfile: () => void;
  /** Solo en mi perfil: abre mis listas de seguidores / seguidos. */
  onOpenConnections?: (kind: ConnectionKind) => void;
};

export default function ProfileSheet({ userId, meId, onClose, onOpenPost, onEditProfile, onOpenConnections }: Props) {
  const repo = getSocialRepository();
  const [profile, setProfile] = useState<SocialProfile | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const feed = useFeed({ authorId: userId }, { pageSize: 18 });
  const isMe = userId === meId;

  useEffect(() => {
    if (!repo) return;
    let cancelled = false;
    setProfile(undefined);
    repo
      .profile(userId)
      .then((data) => !cancelled && setProfile(data))
      .catch((err) => !cancelled && setError(describeSocialError(err)));
    return () => {
      cancelled = true;
    };
  }, [repo, userId]);

  // Si sigo a esta persona desde un post (en otra lista), el botón y el contador se actualizan aquí también.
  useSocialEvents((event) => {
    if (event.type === "follow" && event.userId === userId) {
      setProfile((current) => (current && current.followed_by_me !== event.following ? { ...current, followed_by_me: event.following, follower_count: Math.max(0, current.follower_count + (event.following ? 1 : -1)) } : current));
    }
    if (event.type === "post-created" && event.post.author.id === userId) setProfile((current) => (current ? { ...current, post_count: current.post_count + 1 } : current));
    if (event.type === "post-deleted") setProfile((current) => (current && isMe ? { ...current, post_count: Math.max(0, current.post_count - 1) } : current));
  });

  const toggleFollow = async () => {
    if (!repo || !profile) return;
    const value = !profile.followed_by_me;
    emitSocial({ type: "follow", userId, following: value });
    try {
      await repo.setFollowing(userId, value);
    } catch (err) {
      emitSocial({ type: "follow", userId, following: !value });
      toast.error(describeSocialError(err));
    }
  };

  const name = profile ? authorName(profile) : "";

  return (
    <Sheet label={profile ? `Perfil de ${name}` : "Perfil"} onClose={onClose} width="xl">
      {profile === undefined && !error ? (
        <div className="flex min-h-[40dvh] items-center justify-center"><Loader2 className="animate-spin text-ink/70" size={26} aria-label="Cargando perfil" /></div>
      ) : !profile ? (
        <div className="flex min-h-[40dvh] flex-col items-center justify-center gap-2 text-center">
          <p className="text-balance font-display text-3xl !leading-[1.12]">{error ?? "Este perfil es privado o ya no existe."}</p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-5 pt-2 sm:flex-row sm:gap-8 sm:px-3 sm:pt-4">
            <SocialAvatar author={profile} size={112} className="shadow-hard-sm" />
            <div className="min-w-0 flex-1 sm:pr-12">
              <h2 className="break-words font-display !leading-[1.12] text-teal ![font-size:clamp(2rem,8vw,3rem)]">{profile.display_name || name}</h2>
              {profile.username ? <p className="mt-1 break-words text-lg text-ink/80">@{profile.username}{profile.follows_me && !isMe ? ", te sigue" : ""}</p> : profile.follows_me && !isMe ? <p className="mt-1 text-lg text-ink/80">Te sigue</p> : null}
              {profile.bio ? <p className="reading mt-3 whitespace-pre-line break-words">{profile.bio}</p> : null}
              {profile.website_url ? (
                <a href={profile.website_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 max-w-full items-center break-all text-lg font-bold underline decoration-2 underline-offset-4 focus-visible:!outline-ink">
                  {profile.website_url.replace(/^https?:\/\//, "")}
                </a>
              ) : null}
              <ul className="mt-2 flex flex-wrap gap-x-5 text-lg lining-nums">
                {([
                  [plural(profile.post_count, "publicación", "publicaciones"), null],
                  [plural(profile.follower_count, "seguidor", "seguidores"), "followers"],
                  [plural(profile.following_count, "seguido", "seguidos"), "following"],
                ] as const).map(([label, kind]) => (
                  <li key={kind ?? "posts"} className="flex min-h-11 items-center">
                    {isMe && kind && onOpenConnections ? (
                      <button type="button" onClick={() => onOpenConnections(kind)} className="min-h-11 font-bold underline decoration-2 underline-offset-4 focus-visible:!outline-ink">{label}</button>
                    ) : (
                      label
                    )}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-3">
                {isMe ? (
                  <>
                    <ActionButton onClick={onEditProfile}>Editar perfil</ActionButton>
                    {onOpenConnections ? <ActionButton variant="secondary" onClick={() => onOpenConnections("friends")}>Amigos</ActionButton> : null}
                  </>
                ) : (
                  <ActionButton variant={profile.followed_by_me ? "secondary" : "primary"} onClick={() => void toggleFollow()} aria-pressed={profile.followed_by_me}>
                    {profile.followed_by_me ? "Siguiendo" : profile.follows_me ? "Seguir también" : "Seguir"}
                  </ActionButton>
                )}
                <ActionButton
                  variant="secondary"
                  className="!px-3.5"
                  aria-label="Compartir perfil"
                  onClick={async () => {
                    const result = await shareLink(profileUrl(userId), `${name} en Memento Mundi`);
                    if (result === "copied") toast.success("Enlace copiado.");
                  }}
                >
                  <Share2 size={20} />
                </ActionButton>
              </div>
            </div>
          </div>

          <div className="mt-9 sm:px-3">
            <PostGrid
              posts={feed.posts}
              loading={feed.loading}
              done={feed.done}
              error={feed.error}
              onLoadMore={feed.loadMore}
              onOpen={onOpenPost}
              emptyTitle={isMe ? "Aún no has publicado nada" : "Aún no ha publicado nada"}
              emptyBody={isMe ? "Tus fotos y vídeos aparecerán aquí y en la chincheta de su lugar." : undefined}
            />
          </div>
        </>
      )}
    </Sheet>
  );
}
