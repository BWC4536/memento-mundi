import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, Ellipsis, Heart, Lock, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { describeSocialError, getSocialRepository } from "@/hooks/useSocial";
import { authorName, compactCount, plural, timeAgoShort, tokenizeCaption } from "@/lib/social/format";
import { postUrl, shareLink } from "@/lib/social/share";
import { emitSocial } from "@/lib/social/sync";
import type { SocialPost } from "@/lib/social/types";
import FollowButton from "./FollowButton";
import MediaCarousel from "./MediaCarousel";
import SocialAvatar from "./SocialAvatar";

export type PostNavigation = {
  onOpenPlace: (slug: string) => void;
  onOpenProfile: (userId: string) => void;
  onOpenComments: (post: SocialPost) => void;
};

const timeLabel = (iso: string) => {
  const value = timeAgoShort(iso);
  return value === "ahora" || /\d{4}$/.test(value) ? value : `hace ${value}`;
};

export function Caption({ text, onTag }: { text: string; onTag?: (tag: string) => void }) {
  return (
    <>
      {tokenizeCaption(text).map((part, index) =>
        part.tag && onTag ? (
          <button key={index} type="button" onClick={() => onTag(part.text)} className="font-bold text-teal hover:underline focus-visible:!outline-ink">
            {part.text}
          </button>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

/** Acciones con actualización optimista: se pintan al instante y se deshacen si el servidor falla. */
export function usePostActions(post: SocialPost) {
  const repo = getSocialRepository();

  const like = async (value = !post.liked) => {
    if (!repo || value === post.liked) return;
    emitSocial({ type: "post-patch", id: post.id, patch: { liked: value, like_count: Math.max(0, post.like_count + (value ? 1 : -1)) } });
    try {
      await repo.setLiked(post.id, value);
    } catch (error) {
      emitSocial({ type: "post-patch", id: post.id, patch: { liked: post.liked, like_count: post.like_count } });
      toast.error(describeSocialError(error));
    }
  };

  const save = async () => {
    if (!repo) return;
    const value = !post.saved;
    emitSocial({ type: "post-patch", id: post.id, patch: { saved: value } });
    try {
      await repo.setSaved(post.id, value);
      toast.success(value ? "Guardado en tu colección." : "Quitado de guardados.");
    } catch (error) {
      emitSocial({ type: "post-patch", id: post.id, patch: { saved: post.saved } });
      toast.error(describeSocialError(error));
    }
  };

  const follow = async (value = !post.following_author) => {
    if (!repo) return;
    emitSocial({ type: "follow", userId: post.author.id, following: value });
    try {
      await repo.setFollowing(post.author.id, value);
    } catch (error) {
      emitSocial({ type: "follow", userId: post.author.id, following: !value });
      toast.error(describeSocialError(error));
    }
  };

  const share = async () => {
    const result = await shareLink(postUrl(post.id), `${authorName(post.author)} en Memento Mundi`, post.caption ?? undefined);
    if (result === "copied") toast.success("Enlace copiado.");
    else if (result === "failed") toast.error("No se pudo compartir.");
  };

  const setVisibility = async (value: "public" | "private") => {
    const previous = post.visibility ?? "public";
    if (!repo || value === previous) return;
    emitSocial({ type: "post-patch", id: post.id, patch: { visibility: value } });
    try {
      // Los archivos cambian de bucket: hay que quedarse con sus URLs nuevas (pública o firmada).
      const updated = await repo.setVisibility(post.id, value);
      if (updated) emitSocial({ type: "post-patch", id: post.id, patch: { media: updated.media, visibility: updated.visibility ?? value } });
      toast.success(value === "private" ? "Ahora solo la ves tú." : "Ahora es pública.");
    } catch (error) {
      emitSocial({ type: "post-patch", id: post.id, patch: { visibility: previous } });
      toast.error(describeSocialError(error));
    }
  };

  const remove = async () => {
    if (!repo) return;
    try {
      await repo.deletePost(post.id);
      emitSocial({ type: "post-deleted", id: post.id });
      toast.success("Publicación eliminada.");
    } catch (error) {
      toast.error(describeSocialError(error));
    }
  };

  return { like, save, follow, share, setVisibility, remove };
}

function PostMenu({ post, mine, onClose, onRemove, onToggleVisibility, onOpenPlace }: { post: SocialPost; mine: boolean; onClose: () => void; onRemove: () => void; onToggleVisibility: () => void; onOpenPlace: (slug: string) => void }) {
  const [confirming, setConfirming] = useState(false);
  const item = "flex min-h-11 w-full items-center rounded-lg px-3 py-2 text-left text-[1.0625rem] font-bold leading-tight hover:bg-orange focus-visible:!outline-ink";
  return (
    <motion.div initial={{ opacity: 0, scale: 0.95, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} className="absolute right-0 top-12 z-30 w-64 max-w-[calc(100vw-3rem)] rounded-xl border-2 border-ink bg-card p-1.5 shadow-hard-sm">
      <button
        type="button"
        className={item}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(postUrl(post.id));
            toast.success("Enlace copiado.");
          } catch {
            toast.error("No se pudo copiar el enlace.");
          }
          onClose();
        }}
      >
        Copiar enlace
      </button>
      {post.place ? (
        <button type="button" className={item} onClick={() => { onOpenPlace(post.place!.slug); onClose(); }}>
          Ver {post.place.name} en el mapa
        </button>
      ) : null}
      {mine ? (
        <>
          <div className="my-1 border-t-2 border-ink/25" />
          <button type="button" className={item} onClick={() => { onToggleVisibility(); onClose(); }}>
            {post.visibility === "private" ? "Hacer pública" : "Hacer privada (solo yo)"}
          </button>
          <button type="button" className={`${item} text-[#a03a1e]`} onClick={() => (confirming ? (onRemove(), onClose()) : setConfirming(true))}>
            {confirming ? "Toca otra vez para borrar" : "Eliminar publicación"}
          </button>
        </>
      ) : null}
    </motion.div>
  );
}

type Props = PostNavigation & { post: SocialPost; meId: string | null; priority?: boolean };

const ICON_BUTTON = "flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-1.5 text-[1.0625rem] font-bold lining-nums transition-colors hover:bg-card focus-visible:!outline-ink";

/** Giro fijo de cada foto: sale del id, así no cambia al volver a montarse. */
const tiltOf = (id: string) => [-1, 0.8, -0.6, 1.1][Array.from(id).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 4];

/** Una publicación: la foto en papel y, al lado (o debajo si no cabe), lo que se escribe sobre la mesa. */
export default function PostCard({ post, meId, onOpenPlace, onOpenProfile, onOpenComments }: Props) {
  const actions = usePostActions(post);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  // Al seguir desde aquí, el botón se queda como «Siguiendo» para no llevarse el foco consigo.
  const [followedHere, setFollowedHere] = useState(false);
  const closeMenu = () => {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  };
  const mine = post.author.id === meId;
  const name = authorName(post.author);
  const caption = post.caption ?? "";
  const longCaption = caption.length > 140 || caption.includes("\n");

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    // En document y no en window: así Escape cierra el menú sin cerrar además la hoja que haya debajo.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      closeMenu();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <article className="@container relative w-full min-w-0" aria-label={`Publicación de ${name}`}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 @2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @2xl:gap-9">
        <div className="h-fit rounded-[1.1rem] border-2 border-ink bg-white p-2 shadow-hard" style={{ transform: `rotate(${tiltOf(post.id)}deg)` }}>
          <div className="overflow-hidden rounded-[.7rem] border-2 border-ink">
            <MediaCarousel media={post.media} alt={caption ? caption.slice(0, 120) : `Publicación de ${name}`} onDoubleTap={() => void actions.like(true)} />
          </div>
          {post.place ? (
            <button type="button" onClick={() => onOpenPlace(post.place!.slug)} aria-label={`Ver ${post.place.name}, ${post.place.country}, en el mapa`} className="group flex min-h-11 w-full flex-wrap items-baseline gap-x-2.5 rounded-lg px-1 pb-0.5 pt-2.5 text-left focus-visible:!outline-ink">
              <span className="min-w-0 break-words font-brand text-2xl leading-none decoration-2 underline-offset-4 group-hover:underline">{post.place.name}</span>
              <span className="text-[1.0625rem] font-medium leading-tight text-ink/80">{post.place.country}</span>
            </button>
          ) : null}
        </div>

        <div className="min-w-0 px-1 @2xl:self-center @2xl:px-0">
          <header className="flex items-center gap-3">
            <button type="button" onClick={() => onOpenProfile(post.author.id)} aria-label={`Ver perfil de ${name}`} className="shrink-0 rounded-full focus-visible:!outline-ink">
              <SocialAvatar author={post.author} size={48} />
            </button>
            <div className="min-w-0 flex-1 leading-tight">
              <button type="button" onClick={() => onOpenProfile(post.author.id)} className="block max-w-full truncate text-lg font-bold leading-tight hover:underline focus-visible:!outline-ink">
                {name}
              </button>
              <p className="text-base text-ink/80 lining-nums"><time dateTime={post.created_at}>{timeLabel(post.created_at)}</time></p>
            </div>
            {!mine && (!post.following_author || followedHere) ? <FollowButton active={post.following_author} name={name} onClick={() => { setFollowedHere(true); void actions.follow(); }} /> : null}
            <div ref={menuRef} className="relative shrink-0">
              <button ref={menuButtonRef} type="button" onClick={() => setMenuOpen((open) => !open)} aria-label="Más opciones" aria-expanded={menuOpen} className="flex h-11 w-9 items-center justify-center rounded-lg transition-colors hover:bg-card focus-visible:!outline-ink">
                <Ellipsis size={22} />
              </button>
              <AnimatePresence>{menuOpen ? <PostMenu post={post} mine={mine} onClose={closeMenu} onRemove={() => void actions.remove()} onToggleVisibility={() => void actions.setVisibility(post.visibility === "private" ? "public" : "private")} onOpenPlace={onOpenPlace} /> : null}</AnimatePresence>
            </div>
          </header>

          {post.visibility === "private" ? (
            <p className="mt-3 flex items-center gap-2 text-base font-semibold">
              <Lock size={17} className="shrink-0" aria-hidden /> Privada: solo la ves tú
            </p>
          ) : null}

          {caption ? <p className={`mt-4 whitespace-pre-line break-words text-xl leading-snug lining-nums ${!expanded && longCaption ? "line-clamp-3" : ""}`}><Caption text={caption} /></p> : null}
          {!expanded && longCaption ? (
            <button type="button" onClick={() => setExpanded(true)} className="min-h-11 text-[1.0625rem] font-bold underline decoration-2 underline-offset-4 focus-visible:!outline-ink">
              Leer entero
            </button>
          ) : null}

          <div className="-ml-1.5 mt-3 flex items-center gap-1">
            <button type="button" onClick={() => void actions.like()} aria-pressed={post.liked} aria-label={`${post.liked ? "Quitar me gusta" : "Me gusta"}, ${post.like_count}`} className={ICON_BUTTON}>
              <motion.span key={String(post.liked)} initial={post.liked ? { scale: 0.5 } : false} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}>
                <Heart size={26} strokeWidth={2} className={post.liked ? "fill-[#e0452b]" : ""} />
              </motion.span>
              {post.like_count > 0 ? compactCount(post.like_count) : null}
            </button>
            <button type="button" onClick={() => onOpenComments(post)} aria-label={`Comentar, ${plural(post.comment_count, "comentario", "comentarios")}`} className={ICON_BUTTON}>
              <MessageCircle size={25} strokeWidth={2} className="-scale-x-100" />
              {post.comment_count > 0 ? compactCount(post.comment_count) : null}
            </button>
            <button type="button" onClick={() => void actions.share()} aria-label="Compartir" className={ICON_BUTTON}>
              <Send size={24} strokeWidth={2} />
            </button>
            <button type="button" onClick={() => void actions.save()} aria-pressed={post.saved} aria-label={post.saved ? "Quitar de guardados" : "Guardar"} className={`${ICON_BUTTON} ml-auto`}>
              <Bookmark size={25} strokeWidth={2} className={post.saved ? "fill-ink" : ""} />
            </button>
          </div>

          <div className="mt-2 border-t border-ink/30 pt-3">
            {post.preview_comments.map((comment) => (
              <p key={comment.id} className="mb-1 line-clamp-2 break-words text-lg leading-snug">
                <button type="button" onClick={() => comment.author && onOpenProfile(comment.author.id)} className="mr-1.5 font-bold hover:underline focus-visible:!outline-ink">
                  {authorName(comment.author)}
                </button>
                {comment.body}
              </p>
            ))}
            <button type="button" onClick={() => onOpenComments(post)} className="min-h-11 text-left text-[1.0625rem] font-bold underline decoration-2 underline-offset-4 focus-visible:!outline-ink">
              {post.comment_count > post.preview_comments.length ? `Ver los ${post.comment_count} comentarios` : post.comment_count > 0 ? "Responder" : "Escribir un comentario"}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
