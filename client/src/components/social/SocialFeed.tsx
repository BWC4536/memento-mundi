import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import ActionButton from "@/components/ui/ActionButton";
import EmptyState from "@/components/ui/EmptyState";
import Print from "@/components/ui/Print";
import { describeSocialError, getSocialRepository, useFeed, useInfiniteScroll } from "@/hooks/useSocial";
import { authorName, plural } from "@/lib/social/format";
import { emitSocial, useSocialEvents } from "@/lib/social/sync";
import type { FeedScope, SocialPlace, SocialPostVisibility, SocialProfile, SocialSuggestion } from "@/lib/social/types";
import { PAISAJES } from "@/lib/paisajes";
import FeedWindow from "./FeedWindow";
import FollowButton from "./FollowButton";
import PostCard, { type PostNavigation } from "./PostCard";
import SocialAvatar from "./SocialAvatar";
import { tabClass } from "./tabs";

const DAY = 24 * 60 * 60 * 1000;

const TABS: Array<{ id: FeedScope; label: string }> = [
  { id: "all", label: "Para ti" },
  { id: "following", label: "Siguiendo" },
  { id: "saved", label: "Guardados" },
  // Con sitio, la etiqueta es el @usuario de quien mira.
  { id: "mine", label: "Tú" },
];

const VISIBILITY_FILTERS: Array<{ id: SocialPostVisibility | null; label: string }> = [
  { id: null, label: "Todo" },
  { id: "public", label: "Públicas" },
  { id: "private", label: "Privadas" },
];

const TEXT_LINK = "min-h-11 text-left text-[1.0625rem] font-bold underline decoration-2 underline-offset-4 hover:decoration-[3px] focus-visible:!outline-ink";

/** Fila de lugares: los que sigues primero, con una pegatina si hay algo nuevo de las últimas 24 h. */
function PlaceStories({ places, onOpenPlace, onCompose }: { places: SocialPlace[]; onOpenPlace: (slug: string) => void; onCompose: () => void }) {
  const ordered = useMemo(
    () =>
      [...places]
        .filter((place) => place.post_count > 0 || place.following)
        .sort((a, b) => Number(b.following) - Number(a.following) || Date.parse(b.latest_at ?? "0") - Date.parse(a.latest_at ?? "0")),
    [places],
  );
  const now = Date.now();
  return (
    <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-3 pt-3 [scrollbar-width:none] sm:-mx-2 sm:gap-6 sm:px-2 [&::-webkit-scrollbar]:hidden">
      <button type="button" onClick={onCompose} aria-label="Publicar una foto o un vídeo" className="group w-24 shrink-0 rounded-lg text-left focus-visible:!outline-ink sm:w-28">
        <span className="flex aspect-square w-full items-center justify-center rounded-xl border-2 border-dashed border-ink transition-colors group-hover:bg-orange">
          <Plus size={30} strokeWidth={1.8} aria-hidden />
        </span>
        <span className="mt-2.5 block text-[1.0625rem] font-bold leading-tight">Añade la tuya</span>
      </button>
      {ordered.map((place, index) => {
        const fresh = place.latest_at ? now - Date.parse(place.latest_at) < DAY : false;
        return (
          <button key={place.id} type="button" onClick={() => onOpenPlace(place.slug)} className="group w-24 shrink-0 rounded-lg text-left focus-visible:!outline-ink sm:w-28" aria-label={`Abrir ${place.name}${fresh ? ", con novedades" : ""}`}>
            <span className="relative block rounded-xl border-2 border-ink bg-white p-1 shadow-hard-sm" style={{ transform: `rotate(${[-1.5, 1.2, -0.8, 1.8][index % 4]}deg)` }}>
              <span className="block aspect-square overflow-hidden rounded-lg border-2 border-ink bg-[#d8e2dc]">
                {place.cover_url ? <img src={place.cover_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
              </span>
              {fresh ? <span className="absolute -right-2 -top-2.5 rounded-md border-2 border-ink bg-orange px-1.5 text-[15px] font-bold leading-snug">Nuevo</span> : null}
            </span>
            <span className="mt-2.5 block break-words text-[1.0625rem] font-bold leading-tight group-hover:underline">{place.name}</span>
          </button>
        );
      })}
    </div>
  );
}

function useSuggestions(enabled: boolean) {
  const [items, setItems] = useState<SocialSuggestion[]>([]);
  const [following, setFollowing] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const repo = getSocialRepository();
    if (!repo || !enabled) return;
    repo.suggestions(8).then(setItems).catch(() => undefined);
  }, [enabled]);
  useSocialEvents((event) => {
    if (event.type === "follow") setFollowing((current) => ({ ...current, [event.userId]: event.following }));
  });
  const toggle = async (userId: string) => {
    const repo = getSocialRepository();
    if (!repo) return;
    const value = !following[userId];
    emitSocial({ type: "follow", userId, following: value });
    try {
      await repo.setFollowing(userId, value);
    } catch (error) {
      emitSocial({ type: "follow", userId, following: !value });
      toast.error(describeSocialError(error));
    }
  };
  return { items, following, toggle };
}

/** Personas a las que seguir: en móvil entre las publicaciones, en escritorio en la columna lateral. */
function Suggestions({ suggestions, onOpenProfile }: { suggestions: ReturnType<typeof useSuggestions>; onOpenProfile: (id: string) => void }) {
  if (suggestions.items.length === 0) return null;
  return (
    <section aria-label="Gente a la que seguir">
      <h3 className="font-display !leading-[1.12] ![font-size:1.5rem]">Gente a la que seguir</h3>
      <ul className="mt-3 space-y-3">
        {suggestions.items.slice(0, 6).map((person) => (
          <li key={person.id} className="flex items-center gap-3">
            <button type="button" onClick={() => onOpenProfile(person.id)} aria-label={`Ver perfil de ${authorName(person)}`} className="shrink-0 rounded-full focus-visible:!outline-ink"><SocialAvatar author={person} size={48} /></button>
            <button type="button" onClick={() => onOpenProfile(person.id)} className="min-w-0 flex-1 text-left leading-tight focus-visible:!outline-ink">
              <span className="block truncate text-lg font-bold leading-tight hover:underline">{authorName(person)}</span>
              <span className="block truncate text-base text-ink/80 lining-nums">{plural(person.post_count, "publicación", "publicaciones")}</span>
            </button>
            <FollowButton name={authorName(person)} active={!!suggestions.following[person.id]} onClick={() => void suggestions.toggle(person.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function PostSkeleton() {
  return (
    <div className="@container" role="status" aria-label="Cargando publicaciones">
      <div className="grid gap-5 @2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @2xl:gap-9" aria-hidden>
        <div className="rounded-[1.1rem] border-2 border-ink/30 bg-white p-2 pb-14"><div className="aspect-[4/5] rounded-[.7rem] bg-[#d8e2dc]" /></div>
        <div className="flex h-fit items-center gap-3 @2xl:pt-3">
          <span className="h-12 w-12 rounded-full bg-[#d8e2dc]" />
          <span className="h-4 w-36 rounded bg-[#d8e2dc]" />
        </div>
      </div>
    </div>
  );
}

/** Lo que ve quien no ha entrado (o la app sin Supabase): unas fotos sobre la mesa, qué hay dentro y el botón para entrar. */
function LockedCommunity({ onLogin, canLogin }: { onLogin: () => void; canLogin: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)]">
      <div>
        <h2 id="comunidad-title" className="text-balance font-display !leading-[1.12] ![font-size:clamp(2.2rem,5.4vw,4rem)]">Mira lo que vieron otros</h2>
        <p className="reading mt-5">En cada chincheta hay fotos y vídeos de gente que estuvo allí. Entra con tu cuenta para verlos, comentar, guardar los que te gusten y añadir los tuyos.</p>
        {canLogin ? (
          <ActionButton className="mt-6" onClick={onLogin}>Entrar para ver las fotos</ActionButton>
        ) : (
          <p className="mt-5 text-lg font-bold">Ahora mismo no se puede entrar en la comunidad. Tus scrapbooks siguen en este dispositivo.</p>
        )}
      </div>
      <div className="flex items-start justify-center pb-6 sm:pb-10">
        <Print photo={PAISAJES.bled} note={null} tilt={-3.5} sizes="(min-width: 640px) 240px, 40vw" className="relative mt-8 w-[38%] max-w-60" />
        <Print photo={PAISAJES.alsacia} note={null} tilt={1.6} sizes="(min-width: 640px) 260px, 44vw" className="relative z-10 -ml-[5%] w-[41%] max-w-64" />
        <Print photo={PAISAJES.viena} note={null} tilt={3.4} sizes="(min-width: 640px) 220px, 36vw" className="relative z-20 -ml-[5%] mt-14 w-[34%] max-w-56" />
      </div>
    </div>
  );
}

function SetupMissing() {
  // Para quien mantiene la web: faltan las tablas en Supabase. Hay que ejecutar docs/supabase/006_social.sql
  // y después 007_social_seed.sql (datos de muestra) en el editor SQL.
  useEffect(() => {
    console.warn("[comunidad] Faltan las tablas en Supabase: ejecuta docs/supabase/006_social.sql y después 007_social_seed.sql.");
  }, []);
  return (
    <EmptyState
      mascot="22-cargando-reloj"
      title="La comunidad todavía no está abierta"
      description="Aún no se pueden ver ni publicar fotos aquí. El mapa y tus scrapbooks funcionan como siempre."
    />
  );
}

type Props = {
  meId: string | null;
  /** Hay Supabase y sesión: se puede usar la red social. */
  available: boolean;
  canLogin: boolean;
  onLogin: () => void;
  places: SocialPlace[];
  setupMissing: boolean;
  navigation: PostNavigation;
  onOpenPlace: (slug: string) => void;
  onCompose: () => void;
  onEditProfile: () => void;
  onFindFriends: () => void;
};

export default function SocialFeed({ meId, available, canLogin, onLogin, places, setupMissing, navigation, onOpenPlace, onCompose, onEditProfile, onFindFriends }: Props) {
  const [scope, setScope] = useState<FeedScope>("all");
  const [visibility, setVisibility] = useState<SocialPostVisibility | null>(null);
  // El filtro de privacidad solo existe en la pestaña propia.
  const feed = useFeed({ scope, visibility: scope === "mine" ? visibility ?? undefined : undefined }, { enabled: available });
  const suggestions = useSuggestions(available && !setupMissing && !feed.setupMissing);
  const sentinel = useRef<HTMLDivElement>(null);
  const [me, setMe] = useState<SocialProfile | null>(null);
  useInfiniteScroll(sentinel, feed.loadMore, available && !feed.done && !feed.loading && feed.posts.length > 0);

  useEffect(() => {
    const repo = getSocialRepository();
    if (!repo || !available || !meId) return;
    repo.profile(meId).then(setMe).catch(() => undefined);
  }, [available, meId]);

  const followedPlaces = places.filter((place) => place.following);
  const missing = setupMissing || feed.setupMissing;

  const empty = !feed.loading && !feed.error && feed.posts.length === 0;

  if (!available) {
    return (
      <section id="comunidad" className="mt-20 scroll-mt-24 sm:mt-28" aria-labelledby="comunidad-title">
        <LockedCommunity onLogin={onLogin} canLogin={canLogin} />
      </section>
    );
  }

  return (
    <section id="comunidad" className="mt-16 scroll-mt-24 sm:mt-24" aria-labelledby="comunidad-title">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <h2 id="comunidad-title" className="text-balance font-display !leading-[1.12] ![font-size:clamp(2.2rem,5.4vw,4rem)]">Fotos de quien estuvo allí</h2>
        {!missing ? (
          <div className="flex flex-wrap gap-3">
            <ActionButton onClick={onCompose}>Publicar</ActionButton>
            <ActionButton variant="secondary" onClick={onFindFriends}>Buscar amigos</ActionButton>
          </div>
        ) : null}
      </div>

      <div className="mt-6">
        {missing ? (
          <SetupMissing />
        ) : (
          <>
            <PlaceStories places={places} onOpenPlace={onOpenPlace} onCompose={onCompose} />

            {/* grid-cols explícito también en móvil: una columna "auto" se estira hasta el ancho natural de las fotos y desborda la pantalla. */}
            <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_260px] lg:gap-14 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="mx-auto w-full min-w-0 max-w-[540px] lg:max-w-none">
                <div role="tablist" aria-label="Qué ver" className="sticky top-0 z-20 -mx-1 mb-8 flex border-b-2 border-ink bg-cream px-1 pt-[calc(0.5rem+env(safe-area-inset-top))] sm:gap-1">
                  {TABS.map((tab) => (
                    <button key={tab.id} type="button" role="tab" aria-selected={scope === tab.id} onClick={() => setScope(tab.id)} className={`${tabClass(scope === tab.id)} md:!px-2.5 lg:!px-6 ${tab.id === "mine" ? "sm:!min-w-16 lg:flex-initial" : "!shrink-0 lg:flex-none"}`}>
                      {tab.id === "mine" && me?.username ? (
                        <><span className="sm:hidden">{tab.label}</span><span className="hidden sm:inline">@{me.username}</span></>
                      ) : (
                        tab.label
                      )}
                    </button>
                  ))}
                </div>

                {scope === "mine" ? (
                  <div className="mb-8">
                    <p className="text-lg leading-snug">Esta pestaña solo la ves tú: está todo lo que has subido, público y privado.</p>
                    <div role="group" aria-label="Filtrar por privacidad" className="mt-3 flex flex-wrap items-center gap-2">
                      {VISIBILITY_FILTERS.map((filter) => (
                        <button key={filter.label} type="button" aria-pressed={visibility === filter.id} onClick={() => setVisibility(filter.id)} className={`min-h-11 rounded-xl border-2 border-ink px-4 text-[1.0625rem] font-bold transition-colors focus-visible:!outline-ink ${visibility === filter.id ? "bg-ink text-cream" : "hover:bg-card"}`}>
                          {filter.label}
                        </button>
                      ))}
                      {!me?.username ? <button type="button" onClick={onEditProfile} className={`${TEXT_LINK} ml-2`}>Elige tu @usuario</button> : null}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-14 lg:space-y-20">
                  {feed.posts.map((post, index) => (
                    <Fragment key={post.id}>
                      {/* Solo se montan las publicaciones cercanas a la vista: lo ya visto se libera de memoria. */}
                      <FeedWindow initiallyVisible={index < 3}>
                        <PostCard post={post} meId={meId} {...navigation} />
                      </FeedWindow>
                      {index === 1 && scope === "all" ? (
                        <div className="md:hidden">
                          <Suggestions suggestions={suggestions} onOpenProfile={navigation.onOpenProfile} />
                        </div>
                      ) : null}
                    </Fragment>
                  ))}

                  {feed.loading ? <PostSkeleton /> : null}

                  {feed.error ? (
                    <div role="alert" className="rounded-xl bg-[#f2c5a0] p-5 text-lg leading-snug">
                      <p>{feed.error}</p>
                      <button type="button" onClick={feed.reload} className={TEXT_LINK}>Reintentar</button>
                    </div>
                  ) : null}

                  {empty ? (
                    scope === "following" ? (
                      <EmptyState mascot="33-invitar-amigos" title="Aún no sigues a nadie" description="Sigue a otras personas, o a un lugar desde su chincheta, y sus publicaciones saldrán aquí." action={{ label: "Buscar amigos", onClick: onFindFriends }} />
                    ) : scope === "mine" ? (
                      <EmptyState mascot="07-camara" title={visibility === "private" ? "No tienes nada privado" : visibility === "public" ? "No tienes nada público" : "Aún no has subido nada"} description="Al publicar puedes elegir «Solo yo» para guardar fotos que nadie más verá." action={{ label: "Publicar", onClick: onCompose }} />
                    ) : scope === "saved" ? (
                      <EmptyState mascot="16-favoritos-corazon" title="No has guardado nada" description="Toca el marcador de una publicación y la tendrás aquí. Solo tú ves lo que guardas." />
                    ) : (
                      <EmptyState mascot="07-camara" title="Todavía no hay fotos" description="Sube una de un viaje y elige el lugar: aparecerá aquí y en su chincheta del mapa." action={{ label: "Publicar", onClick: onCompose }} />
                    )
                  ) : null}
                  {empty && (scope === "following" || scope === "all") ? (
                    <div className="md:hidden"><Suggestions suggestions={suggestions} onOpenProfile={navigation.onOpenProfile} /></div>
                  ) : null}

                  {feed.done && feed.posts.length > 3 ? <p className="text-lg">No hay más publicaciones por ahora.</p> : null}
                  <div ref={sentinel} className="h-2" />
                </div>
              </div>

              <aside aria-label="Tu gente y tus lugares" className="hidden md:block">
                <div className="sticky top-6 space-y-10 pt-2">
                  {me ? (
                    <section className="flex items-center gap-3">
                      <button type="button" onClick={() => navigation.onOpenProfile(me.id)} aria-label="Ver tu perfil" className="shrink-0 rounded-full focus-visible:!outline-ink"><SocialAvatar author={me} size={56} /></button>
                      <div className="min-w-0 flex-1 leading-tight">
                        <button type="button" onClick={() => navigation.onOpenProfile(me.id)} className="block max-w-full truncate text-lg font-bold leading-tight hover:underline focus-visible:!outline-ink">{authorName(me)}</button>
                        <button type="button" onClick={onFindFriends} className="block min-h-11 text-left text-base text-ink/80 lining-nums hover:underline focus-visible:!outline-ink">{plural(me.follower_count, "seguidor", "seguidores")}, {plural(me.following_count, "seguido", "seguidos")}</button>
                        {!me.username ? <button type="button" onClick={onEditProfile} className={TEXT_LINK}>Elige tu @usuario</button> : null}
                      </div>
                    </section>
                  ) : null}
                  <Suggestions suggestions={suggestions} onOpenProfile={navigation.onOpenProfile} />
                  {followedPlaces.length ? (
                    <section>
                      <h3 className="font-display !leading-[1.12] ![font-size:1.5rem]">Lugares que sigues</h3>
                      <ul className="mt-1">
                        {followedPlaces.map((place) => (
                          <li key={place.id}><button type="button" onClick={() => onOpenPlace(place.slug)} className={TEXT_LINK}>{place.name}</button></li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                </div>
              </aside>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
