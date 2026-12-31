import { useRef } from "react";
import { Copy, Heart, Loader2, Lock, MessageCircle, Play } from "lucide-react";
import { useInfiniteScroll } from "@/hooks/useSocial";
import { compactCount } from "@/lib/social/format";
import type { SocialPost } from "@/lib/social/types";

type Props = {
  posts: SocialPost[];
  loading: boolean;
  done: boolean;
  error?: string | null;
  onLoadMore: () => void;
  onOpen: (post: SocialPost) => void;
  emptyTitle: string;
  emptyBody?: string;
};

/** Cuadrícula 3×N tipo perfil, con scroll infinito. */
export default function PostGrid({ posts, loading, done, error, onLoadMore, onOpen, emptyTitle, emptyBody }: Props) {
  const sentinel = useRef<HTMLDivElement>(null);
  useInfiniteScroll(sentinel, onLoadMore, !done && !loading && posts.length > 0);

  if (!loading && !error && posts.length === 0) {
    return (
      <div className="py-6">
        <p className="text-balance font-display text-2xl !leading-[1.12]">{emptyTitle}</p>
        {emptyBody ? <p className="reading mt-2">{emptyBody}</p> : null}
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {posts.map((post) => {
          const first = post.media[0];
          const poster = post.media.find((item) => item.kind === "photo") ?? first;
          return (
            <button key={post.id} type="button" onClick={() => onOpen(post)} className="group relative aspect-square overflow-hidden rounded-[.7rem] border-2 border-ink bg-[#d8e2dc] [contain-intrinsic-size:auto_220px] [content-visibility:auto] focus-visible:!outline-ink" aria-label={post.caption ? post.caption.slice(0, 80) : "Abrir publicación"}>
              {poster?.kind === "video" ? (
                <video src={`${poster.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
              ) : poster ? (
                <img src={poster.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              ) : null}
              {post.media.length > 1 ? <Copy size={16} className="absolute right-1.5 top-1.5 h-7 w-7 rounded-full bg-ink p-1.5 text-cream" aria-hidden /> : first?.kind === "video" ? <Play size={16} className="absolute right-1.5 top-1.5 h-7 w-7 rounded-full bg-ink p-1.5 text-cream" aria-hidden /> : null}
              {post.visibility === "private" ? <Lock size={14} className="absolute left-1.5 top-1.5 h-7 w-7 rounded-full bg-ink p-1.5 text-cream" aria-label="Privada" /> : null}
              <span className="absolute inset-0 hidden items-center justify-center flex-wrap gap-x-4 bg-ink/70 text-[1.0625rem] font-bold text-cream lining-nums group-hover:flex group-focus-visible:flex">
                <span className="flex items-center gap-1"><Heart size={16} className="fill-cream" /> {compactCount(post.like_count)}</span>
                <span className="flex items-center gap-1"><MessageCircle size={16} className="fill-cream" /> {compactCount(post.comment_count)}</span>
              </span>
            </button>
          );
        })}
        {loading ? Array.from({ length: posts.length ? 3 : 9 }, (_, index) => <div key={`s-${index}`} className="aspect-square rounded-[.7rem] border-2 border-ink/25 bg-[#d8e2dc]" />) : null}
      </div>
      {error ? <p className="mt-4 rounded-xl bg-[#f2c5a0] p-4 text-[1.0625rem] font-semibold">{error}</p> : null}
      <div ref={sentinel} className="h-4" />
      {loading && posts.length > 0 ? <Loader2 className="mx-auto my-4 animate-spin text-ink/70" size={20} aria-label="Cargando más" /> : null}
    </div>
  );
}
