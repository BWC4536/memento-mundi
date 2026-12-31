import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Minus, Plus } from "lucide-react";
import { useLocation } from "wouter";
import AtlasMap, { type AtlasMapHandle, type AtlasPlace } from "@/components/AtlasMap";
import SiteFooter from "@/components/SiteFooter";
import Mascot from "@/components/ui/Mascot";
import PageTitle from "@/components/ui/PageTitle";
import CommentsSheet from "@/components/social/CommentsSheet";
import ComposerSheet from "@/components/social/ComposerSheet";
import FriendsSheet from "@/components/social/FriendsSheet";
import PlaceSheet from "@/components/social/PlaceSheet";
import PostSheet from "@/components/social/PostSheet";
import ProfileSheet from "@/components/social/ProfileSheet";
import SocialFeed from "@/components/social/SocialFeed";
import type { PostNavigation } from "@/components/social/PostCard";
import { useSharedScrapbookLibrary } from "@/contexts/ScrapbookLibraryContext";
import { useAppAuth } from "@/hooks/useAppAuth";
import { getSocialRepository, useSocialPlaces } from "@/hooks/useSocial";
import { scrapbooksToPlaces } from "@/lib/scrapbook-map";
import type { ConnectionKind, SocialPost } from "@/lib/social/types";

/** Fichas con URL propia (compartibles): /explore/lugar/:slug, /explore/u/:id, /explore/p/:id y /explore/amigos/:lista. */
type ExploreProps = { kind?: string; id?: string };

const PLACE_PIN = "place:";
const SCRAPBOOK_PIN = "sb:";
/** Marca las entradas del historial abiertas desde la propia página, para cerrar con "atrás". */
const IN_APP = { exploreSheet: true };
/** Lista de conexiones <-> segmento de la URL de "Buscar amigos". */
const FRIEND_SLUGS: Record<ConnectionKind, string> = { friends: "amigos", followers: "seguidores", following: "seguidos" };
const friendsTabFromSlug = (slug?: string): ConnectionKind => (Object.entries(FRIEND_SLUGS).find(([, value]) => value === slug)?.[0] as ConnectionKind | undefined) ?? "friends";

/** El mapa ocupa casi toda la página: en pantallas anchas empieza algo más cerca para que el mundo llegue a los dos bordes. */
const initialZoom = () => (typeof window !== "undefined" && window.innerWidth >= 1024 ? 2.5 : 2);

/** Letra de las chinchetas y de la atribución a tamaño legible, y un punto en vez de estrella. */
const MAP_TYPE = [
  "[&_.atlas-pin_button>span:last-child]:!rounded-md [&_.atlas-pin_button>span:last-child]:!bg-[#fffdf6] [&_.atlas-pin_button>span:last-child]:!px-2 [&_.atlas-pin_button>span:last-child]:!py-1",
  "[&_.atlas-pin_button>span:last-child]:![font:700_16px/1_'Cormorant_Garamond',Georgia,serif]",
  "[&_.atlas-pin_button>span:first-child>span]:h-2.5 [&_.atlas-pin_button>span:first-child>span]:w-2.5 [&_.atlas-pin_button>span:first-child>span]:rounded-full [&_.atlas-pin_button>span:first-child>span]:bg-ink [&_.atlas-pin_button>span:first-child>span]:![font-size:0]",
  "[&_.leaflet-control-attribution]:!text-[15px] [&_.leaflet-control-attribution]:!font-semibold",
].join(" ");

/** Papel del mapa: cuatro hojas plegadas en acordeón, con el borde en zigzag como al abrirlo sobre la mesa. */
function FoldedPaper() {
  const outline = "0,1.6 25,0 50,1.6 75,0 100,1.6 100,100 75,98.4 50,100 25,98.4 0,100";
  return (
    <>
      <svg aria-hidden className="absolute inset-0 h-full w-full translate-x-[5px] translate-y-[5px]" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points={outline} className="fill-ink stroke-ink" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>
      <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points={outline} className="fill-card stroke-ink" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>
    </>
  );
}

/** Sombra de los pliegues: por encima de todo el mapa y sin recibir toques. */
const CREASES = {
  background: [
    "linear-gradient(90deg, transparent 0 21%, rgba(11,33,48,.07) 25%, rgba(255,255,255,.4) 25% 25.15%, transparent 27%, transparent 48%, rgba(255,255,255,.28) 50%, rgba(11,33,48,.11) 50% 50.15%, transparent 54%, transparent 71%, rgba(11,33,48,.07) 75%, rgba(255,255,255,.4) 75% 75.15%, transparent 77%)",
    "linear-gradient(180deg, transparent 47%, rgba(255,255,255,.25) 50%, rgba(11,33,48,.08) 50% 50.25%, transparent 54%)",
  ].join(", "),
};

export default function ExplorePage({ kind, id }: ExploreProps) {
  const [, setLocation] = useLocation();
  const auth = useAppAuth();
  const library = useSharedScrapbookLibrary();
  const mapRef = useRef<AtlasMapHandle>(null);
  const [zoom, setZoom] = useState(2);
  // Si las teselas de OpenStreetMap no se descargan (sin red), lo decimos en vez de dejar el mapa gris.
  const [tilesError, setTilesError] = useState(false);
  const [commentsFor, setCommentsFor] = useState<SocialPost | null>(null);
  const [composer, setComposer] = useState<{ placeId: string | null } | null>(null);

  const meId = auth.user?.id ?? null;
  const available = !!getSocialRepository() && auth.provider === "supabase" && auth.isAuthenticated;
  const social = useSocialPlaces(available);

  // Sin sesión, la biblioteca solo trae los de muestra: no son «tus» scrapbooks.
  const myScrapbooks = auth.isAuthenticated ? library.scrapbooks : undefined;

  useEffect(() => {
    document.title = "Explorar · Memento Mundi";
  }, []);

  // Chinchetas: los lugares de la comunidad + mis scrapbooks con ubicación que aún no pertenecen a ningún lugar.
  const pins = useMemo<AtlasPlace[]>(() => {
    const linked = new Set(social.places.flatMap((place) => place.my_scrapbook_ids ?? []));
    const placePins = social.places.map((place) => ({
      id: `${PLACE_PIN}${place.slug}`,
      city: place.name,
      lat: place.lat,
      lng: place.lng,
      color: place.following ? "#FA9223" : place.my_scrapbook_ids?.length ? "#F6D27A" : "#F2C5A0",
    }));
    const scrapbookPins = scrapbooksToPlaces((myScrapbooks ?? []).filter((book) => !linked.has(book.id))).map((place) => ({ ...place, id: `${SCRAPBOOK_PIN}${place.id}` }));
    return [...placePins, ...scrapbookPins];
  }, [myScrapbooks, social.places]);
  // Mis scrapbooks no salen en la fila de lugares de la comunidad: estos nombres llevan el mapa hasta ellos.
  const scrapbookPins = pins.filter((pin) => pin.id.startsWith(SCRAPBOOK_PIN));

  const open = useCallback((path: string) => setLocation(path, { state: IN_APP }), [setLocation]);
  const closeSheet = useCallback(() => {
    const state = window.history.state as { exploreSheet?: boolean } | null;
    if (state?.exploreSheet) window.history.back();
    else setLocation("/explore", { replace: true });
  }, [setLocation]);

  const openPlace = useCallback(
    (slug: string) => {
      const place = social.places.find((item) => item.slug === slug);
      if (place) mapRef.current?.flyToPlace(`${PLACE_PIN}${slug}`, 6);
      open(`/explore/lugar/${encodeURIComponent(slug)}`);
    },
    [open, social.places],
  );

  const navigation: PostNavigation = useMemo(
    () => ({
      onOpenPlace: openPlace,
      onOpenProfile: (userId: string) => open(`/explore/u/${encodeURIComponent(userId)}`),
      onOpenComments: (post: SocialPost) => setCommentsFor(post),
    }),
    [open, openPlace],
  );
  const openFriends = useCallback((tab: ConnectionKind = "friends") => open(`/explore/amigos/${FRIEND_SLUGS[tab]}`), [open]);
  const openPost = (post: SocialPost) => open(`/explore/p/${encodeURIComponent(post.id)}`);
  const openScrapbook = (scrapbookId: string) => setLocation(`/?scrapbook=${encodeURIComponent(scrapbookId)}`);

  const selectedPin = kind === "lugar" && id ? `${PLACE_PIN}${id}` : null;

  return (
    <main className="min-h-screen overflow-x-hidden">
      <div className="mx-auto max-w-7xl px-4 pb-20 pt-24 sm:px-8 sm:pt-28 lg:px-12">
        <PageTitle
          lines={["El mapa"]}
          className="!gap-y-3"
          aside={<p className="reading">{auth.isAuthenticated ? "Toca una chincheta y verás las fotos y los vídeos que ha dejado allí la gente." : "Al entrar con tu cuenta aparecen las chinchetas, con las fotos y los vídeos de cada sitio."}</p>}
        />

        <section aria-label="Mapa" className="mt-6 sm:mt-7">
          <div className="relative p-3 sm:p-5">
            <FoldedPaper />
            <div className="relative overflow-hidden border-2 border-ink bg-[#cbd8d2]">
              <AtlasMap
                ref={mapRef}
                places={pins}
                selectedId={selectedPin}
                initialZoom={initialZoom()}
                onSelect={(pinId) => {
                  if (pinId.startsWith(PLACE_PIN)) openPlace(pinId.slice(PLACE_PIN.length));
                  else if (pinId.startsWith(SCRAPBOOK_PIN)) openScrapbook(pinId.slice(SCRAPBOOK_PIN.length));
                }}
                onZoomChange={setZoom}
                onTilesError={() => setTilesError(true)}
                className={`relative z-0 h-[58svh] min-h-[340px] w-full touch-none sm:h-[60svh] sm:min-h-[460px] ${MAP_TYPE}`}
              />
              <div aria-hidden className="pointer-events-none absolute inset-0 z-10" style={CREASES} />
              <div className="absolute right-3 top-3 z-20 flex flex-col overflow-hidden rounded-xl border-2 border-ink bg-card sm:right-4 sm:top-4">
                <button type="button" onClick={() => mapRef.current?.zoomBy(1)} className="flex h-12 w-12 items-center justify-center border-b-2 border-ink transition-colors hover:bg-orange focus-visible:!outline-ink focus-visible:!outline-offset-[-6px]" aria-label="Acercar mapa"><Plus size={22} /></button>
                <button type="button" onClick={() => mapRef.current?.zoomBy(-1)} className="flex h-12 w-12 items-center justify-center transition-colors hover:bg-orange focus-visible:!outline-ink focus-visible:!outline-offset-[-6px]" aria-label="Alejar mapa"><Minus size={22} /></button>
              </div>
              {/* La mascota sujeta la instrucción; al salir las chinchetas las dos se apartan. */}
              {tilesError || (zoom < 4 && pins.length > 0) ? (
                <div className="pointer-events-none absolute left-3 top-3 z-20 flex max-w-[calc(100%-5.75rem)] items-center sm:left-4 sm:top-4 sm:max-w-md">
                  <Mascot name="10-mapa-explorar" size="sm" tilt={-4} className="-ml-3 -mr-1 max-[379px]:hidden !w-[4.5rem] shrink-0 sm:!w-28" priority />
                  <p role="status" className="rounded-xl border-2 border-ink bg-card px-3.5 py-2.5 text-[1.0625rem] font-semibold leading-snug">
                    {tilesError ? (available ? "No se ha podido descargar el mapa. Revisa tu conexión; los lugares también están aquí debajo." : "No se ha podido descargar el mapa. Revisa tu conexión y recarga la página.") : "Amplía el mapa para ver las chinchetas."}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
          {scrapbookPins.length ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-5 text-lg">
              <p>Tus scrapbooks en el mapa:</p>
              {scrapbookPins.map((pin) => (
                <button key={pin.id} type="button" onClick={() => mapRef.current?.flyToPlace(pin.id, 6)} aria-label={`Llevar el mapa a ${pin.city}`} className="min-h-11 text-left font-bold underline decoration-2 underline-offset-4 hover:decoration-[3px] focus-visible:!outline-ink">{pin.city}</button>
              ))}
            </div>
          ) : null}
        </section>

        <SocialFeed
          meId={meId}
          available={available}
          canLogin={auth.provider === "supabase" && !!getSocialRepository()}
          onLogin={auth.openLogin}
          places={social.places}
          setupMissing={social.setupMissing}
          navigation={navigation}
          onOpenPlace={openPlace}
          onCompose={() => setComposer({ placeId: null })}
          onEditProfile={() => setLocation("/perfil")}
          onFindFriends={openFriends}
        />
      </div>
      <SiteFooter />

      {available ? (
        <>
          <AnimatePresence>
            {kind === "lugar" && id ? (
              <PlaceSheet
                key={`lugar-${id}`}
                slug={id}
                places={social.places}
                placesLoading={social.loading}
                scrapbooks={library.scrapbooks}
                onClose={closeSheet}
                onOpenPost={openPost}
                onOpenScrapbook={openScrapbook}
                onCompose={(placeId) => setComposer({ placeId })}
              />
            ) : kind === "u" && id ? (
              <ProfileSheet key={`u-${id}`} userId={id} meId={meId} onClose={closeSheet} onOpenPost={openPost} onEditProfile={() => setLocation("/perfil")} onOpenConnections={openFriends} />
            ) : kind === "amigos" ? (
              <FriendsSheet key="amigos" meId={meId} initialTab={friendsTabFromSlug(id)} onClose={closeSheet} onOpenProfile={navigation.onOpenProfile} />
            ) : kind === "p" && id ? (
              <PostSheet key={`p-${id}`} postId={id} meId={meId} onClose={closeSheet} {...navigation} />
            ) : null}
          </AnimatePresence>
          <AnimatePresence>
            {commentsFor ? <CommentsSheet key={commentsFor.id} post={commentsFor} meId={meId} onClose={() => setCommentsFor(null)} onOpenProfile={(userId) => { setCommentsFor(null); navigation.onOpenProfile(userId); }} /> : null}
          </AnimatePresence>
          <AnimatePresence>
            {composer ? <ComposerSheet places={social.places} defaultPlaceId={composer.placeId} onClose={() => setComposer(null)} /> : null}
          </AnimatePresence>
        </>
      ) : null}
    </main>
  );
}
