import { Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { describeSocialError, getSocialRepository, useFeed } from "@/hooks/useSocial";
import { plural } from "@/lib/social/format";
import { placeUrl, shareLink } from "@/lib/social/share";
import { emitSocial } from "@/lib/social/sync";
import type { SocialPlace, SocialPost } from "@/lib/social/types";
import type { Scrapbook } from "@/lib/scrapbooks";
import ActionButton from "@/components/ui/ActionButton";
import Print from "@/components/ui/Print";
import PostGrid from "./PostGrid";
import Sheet from "./Sheet";

type Props = {
  slug: string;
  places: SocialPlace[];
  placesLoading: boolean;
  /** Mis scrapbooks, para enlazar los de este lugar. */
  scrapbooks: Scrapbook[];
  onClose: () => void;
  onOpenPost: (post: SocialPost) => void;
  onOpenScrapbook: (id: string) => void;
  onCompose: (placeId: string) => void;
};

/**
 * Ficha de un lugar: su portada propia (no la de un scrapbook), seguir el lugar y, deslizando hacia abajo,
 * todas las fotos y vídeos que la gente ha publicado allí.
 */
export default function PlaceSheet({ slug, places, placesLoading, scrapbooks, onClose, onOpenPost, onOpenScrapbook, onCompose }: Props) {
  const place = places.find((item) => item.slug === slug) ?? null;
  const feed = useFeed({ placeId: place?.id }, { enabled: !!place, pageSize: 18 });
  const mine = place ? scrapbooks.filter((book) => place.my_scrapbook_ids?.includes(book.id)) : [];

  const toggleFollow = async () => {
    const repo = getSocialRepository();
    if (!repo || !place) return;
    const value = !place.following;
    emitSocial({ type: "place-follow", placeId: place.id, following: value });
    try {
      await repo.setFollowingPlace(place.id, value);
      if (value) toast.success(`Verás más de ${place.name} en «Siguiendo».`);
    } catch (error) {
      emitSocial({ type: "place-follow", placeId: place.id, following: !value });
      toast.error(describeSocialError(error));
    }
  };

  const share = async () => {
    if (!place) return;
    const result = await shareLink(placeUrl(place.slug), `${place.name} en Memento Mundi`);
    if (result === "copied") toast.success("Enlace copiado.");
  };

  return (
    <Sheet label={place ? `Lugar: ${place.name}` : "Lugar"} onClose={onClose} width="xl">
      {!place ? (
        <div className="flex min-h-[50dvh] flex-col items-center justify-center p-4 text-center">
          {placesLoading ? <Loader2 className="animate-spin text-ink/70" size={26} aria-label="Cargando" /> : <p className="text-balance font-display text-3xl !leading-[1.12]">Este lugar no está en el mapa</p>}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-6 pt-9 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-9 sm:px-3 sm:pt-4">
            {place.cover_url ? (
              <>
                <Print src={place.cover_url} alt={`Portada de ${place.name}`} ratio={3 / 2} tilt={-1.4} className="mx-auto w-[94%] sm:hidden" priority />
                <Print src={place.cover_url} alt={`Portada de ${place.name}`} tilt={-2.5} className="hidden w-full sm:block" priority />
              </>
            ) : null}
            <div className={`min-w-0 ${place.cover_url ? "" : "pr-14 sm:col-span-2"}`}>
              <h2 className="break-words font-display !leading-[1.12] text-teal ![font-size:clamp(2.4rem,11vw,4.25rem)]">{place.name}</h2>
              {place.kind !== "country" && place.country ? <p className="mt-1 text-xl">{place.country}</p> : null}
              <p className="mt-2 text-lg text-ink/80 lining-nums">
                {plural(place.post_count, "publicación", "publicaciones")} y {plural(place.follower_count, "seguidor", "seguidores")}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <ActionButton onClick={() => onCompose(place.id)}>Publicar aquí</ActionButton>
                <ActionButton variant="secondary" onClick={() => void toggleFollow()} aria-pressed={place.following}>{place.following ? "Siguiendo" : "Seguir lugar"}</ActionButton>
                <ActionButton variant="secondary" className="!px-3.5" onClick={() => void share()} aria-label={`Compartir ${place.name}`}><Share2 size={20} /></ActionButton>
              </div>
            </div>
          </div>

          {mine.length ? (
            <div className="mt-9 sm:px-3">
              <h3 className="font-display ![font-size:1.5rem]">Tus scrapbooks de aquí</h3>
              <ul className="mt-2">
                {mine.map((book) => (
                  <li key={book.id}>
                    <button type="button" onClick={() => onOpenScrapbook(book.id)} className="group flex min-h-14 w-full items-center gap-3 rounded-lg text-left text-lg font-bold focus-visible:!outline-ink">
                      <img src={book.cover} alt="" className="h-12 w-10 shrink-0 rounded-md border-2 border-ink object-cover" />
                      <span className="min-w-0 break-words group-hover:underline">{book.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mt-9 sm:px-3">
            {feed.posts.length || feed.loading ? <h3 className="mb-4 font-display !leading-[1.12] ![font-size:1.5rem]">Lo que ha visto la gente</h3> : null}
            <PostGrid
              posts={feed.posts}
              loading={feed.loading}
              done={feed.done}
              error={feed.error}
              onLoadMore={feed.loadMore}
              onOpen={onOpenPost}
              emptyTitle={`Nadie ha publicado en ${place.name} todavía`}
              emptyBody="Si has estado, deja aquí la primera foto o el primer vídeo."
            />
          </div>
        </>
      )}
    </Sheet>
  );
}
