import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Film, ImagePlus, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { describeSocialError, getSocialRepository } from "@/hooks/useSocial";
import { IMAGE_INPUT_ACCEPT, prepareImageForCanvas } from "@/lib/image-upload";
import { emitSocial } from "@/lib/social/sync";
import type { NewPostMedia, SocialPlace, SocialPostVisibility } from "@/lib/social/types";
import ActionButton from "@/components/ui/ActionButton";
import Sheet from "./Sheet";

export const MAX_POST_ITEMS = 10;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 90;
const CAPTION_LIMIT = 2200;
const VIDEO_ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm";

type Draft = { id: string; name: string; kind: "photo" | "video"; preview: string | null; status: "processing" | "ready" | "error"; error?: string; media?: NewPostMedia };

const isVideoFile = (file: File) => file.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(file.name);

function readVideoMetadata(file: File) {
  return new Promise<{ width: number; height: number; duration: number }>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      resolve({ width: video.videoWidth, height: video.videoHeight, duration: video.duration });
      URL.revokeObjectURL(url);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable"));
    };
    video.src = url;
  });
}

async function prepareFile(file: File): Promise<{ media: NewPostMedia; preview: string }> {
  if (isVideoFile(file)) {
    if (file.size > MAX_VIDEO_BYTES) throw new Error(`«${file.name}» pesa más de 50 MB.`);
    let meta;
    try {
      meta = await readVideoMetadata(file);
    } catch {
      throw new Error(`No se puede leer «${file.name}» en este navegador. Prueba con un MP4.`);
    }
    if (Number.isFinite(meta.duration) && meta.duration > MAX_VIDEO_SECONDS) throw new Error(`«${file.name}» dura más de ${MAX_VIDEO_SECONDS} segundos.`);
    const mimeType = file.type || (/\.mov$/i.test(file.name) ? "video/quicktime" : /\.webm$/i.test(file.name) ? "video/webm" : "video/mp4");
    return {
      media: { kind: "video", blob: file, mimeType, width: meta.width || null, height: meta.height || null, duration: Number.isFinite(meta.duration) ? Math.round(meta.duration * 10) / 10 : null },
      preview: URL.createObjectURL(file),
    };
  }
  // Fotos: se reducen y comprimen en el navegador (HEIC incluido) antes de subir.
  const prepared = await prepareImageForCanvas(file, { maxSide: 2048, quality: 0.86 });
  const blob = await (await fetch(prepared.src)).blob();
  return { media: { kind: "photo", blob, mimeType: prepared.mimeType, width: prepared.width, height: prepared.height, duration: null }, preview: prepared.src };
}

type Props = { places: SocialPlace[]; defaultPlaceId?: string | null; onClose: () => void; onPublished?: (postId: string) => void };

export default function ComposerSheet({ places, defaultPlaceId = null, onClose, onPublished }: Props) {
  const repo = getSocialRepository();
  const inputRef = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [caption, setCaption] = useState("");
  const [placeId, setPlaceId] = useState<string | null>(defaultPlaceId);
  const [placeQuery, setPlaceQuery] = useState("");
  const [visibility, setVisibility] = useState<SocialPostVisibility>("public");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const objectUrls = useRef<string[]>([]);

  useEffect(() => () => objectUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const selectedPlace = places.find((place) => place.id === placeId) ?? null;
  const filteredPlaces = useMemo(() => {
    const query = placeQuery.trim().toLowerCase();
    const list = query ? places.filter((place) => `${place.name} ${place.country}`.toLowerCase().includes(query)) : places;
    return list.filter((place) => place.id !== placeId).slice(0, 10);
  }, [placeId, placeQuery, places]);

  const ready = drafts.filter((draft) => draft.status === "ready" && draft.media);
  const processing = drafts.some((draft) => draft.status === "processing");
  const publishing = progress !== null;

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const room = MAX_POST_ITEMS - drafts.length;
    const picked = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) toast.message(`Máximo ${MAX_POST_ITEMS} fotos o vídeos por publicación.`);
    const created: Draft[] = picked.map((file, index) => ({ id: `${Date.now()}-${index}-${file.name}`, name: file.name, kind: isVideoFile(file) ? "video" : "photo", preview: null, status: "processing" }));
    setDrafts((current) => [...current, ...created]);
    picked.forEach((file, index) => {
      const id = created[index]!.id;
      prepareFile(file)
        .then(({ media, preview }) => {
          if (preview.startsWith("blob:")) objectUrls.current.push(preview);
          setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, status: "ready", media, preview } : draft)));
        })
        .catch((error: unknown) => {
          const message = error instanceof Error && error.message ? error.message : `No se pudo leer «${file.name}».`;
          setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, status: "error", error: message } : draft)));
          toast.error(message);
        });
    });
  };

  const publish = async () => {
    if (!repo || ready.length === 0 || processing || publishing) return;
    setProgress({ done: 0, total: ready.length });
    try {
      const post = await repo.createPost({ caption, placeId, visibility, media: ready.map((draft) => draft.media!) }, (done, total) => setProgress({ done, total }));
      if (post) {
        emitSocial({ type: "post-created", post });
        onPublished?.(post.id);
      }
      toast.success(visibility === "private" ? "Guardado solo para ti." : selectedPlace ? `Publicado en ${selectedPlace.name}.` : "¡Publicado!");
      onClose();
    } catch (error) {
      toast.error(describeSocialError(error));
      setProgress(null);
    }
  };

  return (
    <Sheet label="Nueva publicación" onClose={() => !publishing && onClose()} width="lg" layer="top" bodyClassName="scroll-pb-28">
      <h2 className="pr-14 pt-2 font-display !leading-[1.12] text-teal ![font-size:clamp(1.9rem,8vw,2.75rem)] sm:pt-0">Nueva publicación</h2>

      <input ref={inputRef} type="file" multiple accept={`${IMAGE_INPUT_ACCEPT},${VIDEO_ACCEPT}`} className="hidden" onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} />

      {drafts.length === 0 ? (
        <button type="button" onClick={() => inputRef.current?.click()} className="mt-5 flex w-full flex-col items-center justify-center gap-2 rounded-[1.1rem] border-2 border-dashed border-ink bg-card px-6 py-10 text-center transition-colors hover:bg-white focus-visible:!outline-ink">
          <ImagePlus size={34} strokeWidth={1.8} aria-hidden />
          <span className="font-display text-2xl !leading-[1.12]">Elige fotos o vídeos</span>
          <span className="max-w-sm text-lg leading-snug lining-nums">Hasta {MAX_POST_ITEMS} por publicación. Cada vídeo, de {MAX_VIDEO_SECONDS} segundos y 50 MB como mucho.</span>
        </button>
      ) : (
        <div className="mt-5 flex gap-2.5 overflow-x-auto pb-2 [scrollbar-width:thin]">
          <AnimatePresence initial={false}>
            {drafts.map((draft, index) => (
              <motion.div key={draft.id} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative h-44 w-36 shrink-0 overflow-hidden rounded-xl border-2 border-ink bg-[#d8e2dc]">
                {draft.status === "processing" ? (
                  <div className="flex h-full items-center justify-center"><Loader2 className="animate-spin text-ink/70" size={20} aria-label="Preparando" /></div>
                ) : draft.status === "error" ? (
                  <div className="flex h-full items-center justify-center bg-[#f2c5a0] overflow-y-auto p-2 pt-12 text-[15px] font-semibold leading-tight">{draft.error}</div>
                ) : draft.kind === "video" ? (
                  <video src={draft.preview ?? undefined} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  <img src={draft.preview ?? undefined} alt="" className="h-full w-full object-cover" />
                )}
                {index === 0 && draft.status === "ready" ? <span className="absolute bottom-1.5 left-1.5 rounded-md border-2 border-ink bg-orange px-2 py-0.5 text-[15px] font-bold leading-tight">Portada</span> : null}
                {draft.kind === "video" && draft.status === "ready" ? <Film size={28} className="absolute bottom-1.5 right-1.5 rounded-full bg-ink p-1.5 text-cream" aria-label="Vídeo" /> : null}
                <button type="button" disabled={publishing} onClick={() => setDrafts((current) => current.filter((item) => item.id !== draft.id))} aria-label={`Quitar ${draft.name}`} className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center focus-visible:!outline-ink">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-card hover:bg-orange"><X size={16} /></span>
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
          {drafts.length < MAX_POST_ITEMS ? (
            <button type="button" disabled={publishing} onClick={() => inputRef.current?.click()} className="flex h-44 w-36 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-ink text-[1.0625rem] font-bold hover:bg-card focus-visible:!outline-ink">
              <ImagePlus size={24} aria-hidden /> Añadir
            </button>
          ) : null}
        </div>
      )}

      <label className="mt-7 block">
        <span className="text-lg font-bold">Pie de foto</span>
        <textarea
          value={caption}
          onChange={(event) => setCaption(event.target.value.slice(0, CAPTION_LIMIT))}
          rows={3}
          placeholder="¿Qué pasó aquí? Puedes usar #etiquetas y @menciones"
          className="mt-1.5 w-full resize-none rounded-xl border-2 border-ink bg-white p-3 text-lg leading-snug placeholder:text-ink/70 outline-none focus:ring-4 focus:ring-orange"
        />
        <span className="block text-right text-base text-ink/75 lining-nums">{caption.length} de {CAPTION_LIMIT}</span>
      </label>

      <div className="mt-2">
        <h3 className="![font-size:1.125rem] !font-bold ![font-family:inherit]">Lugar</h3>
        <p className="text-[1.0625rem] leading-snug text-ink/80">La publicación saldrá en su chincheta del mapa.</p>
        {selectedPlace ? (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="text-xl font-bold">
              {selectedPlace.name}, {selectedPlace.country}
            </span>
            <button type="button" onClick={() => setPlaceId(null)} className="min-h-11 px-1 text-[1.0625rem] font-bold underline decoration-2 underline-offset-4 focus-visible:!outline-ink">Quitar</button>
          </div>
        ) : null}
        <div className="relative mt-2">
          <Search size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden />
          <input value={placeQuery} onChange={(event) => setPlaceQuery(event.target.value)} placeholder="Busca una ciudad o un país" aria-label="Buscar lugar" className="min-h-12 w-full rounded-xl border-2 border-ink bg-white pl-11 pr-4 text-lg placeholder:text-ink/70 outline-none focus:ring-4 focus:ring-orange" />
        </div>
        <div className="mt-1 flex flex-wrap gap-x-5">
          {filteredPlaces.map((place) => (
            <button key={place.id} type="button" onClick={() => { setPlaceId(place.id); setPlaceQuery(""); }} className="min-h-11 min-w-11 text-left text-lg font-bold underline decoration-2 underline-offset-4 hover:decoration-[3px] focus-visible:!outline-ink">
              {place.name}
            </button>
          ))}
          {filteredPlaces.length === 0 ? <span className="py-2 text-lg">No hay lugares con ese nombre todavía.</span> : null}
        </div>
      </div>

      <div className="mt-6">
        <h3 className="![font-size:1.125rem] !font-bold ![font-family:inherit]">Quién lo ve</h3>
        <div role="radiogroup" aria-label="Quién lo ve" className="mt-2 grid gap-2.5 sm:grid-cols-2">
          {([
            ["public", "Todo el mundo", "Sale en la comunidad, en el mapa y en tu perfil."],
            ["private", "Solo yo", "Se queda en tu pestaña; nadie más la ve."],
          ] as const).map(([value, label, hint]) => (
            <button key={value} type="button" role="radio" aria-checked={visibility === value} disabled={publishing} onClick={() => setVisibility(value)} className={`flex items-start gap-3 rounded-xl border-2 border-ink p-3.5 text-left transition-colors focus-visible:!outline-ink ${visibility === value ? "bg-orange" : "bg-card hover:bg-white"}`}>
              <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white">{visibility === value ? <span className="h-2.5 w-2.5 rounded-full bg-ink" /> : null}</span>
              <span className="leading-tight">
                <span className="block text-lg font-bold leading-tight">{label}</span>
                <span className="mt-0.5 block text-base leading-snug">{hint}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className="mt-5 text-[1.0625rem] leading-snug">
        Los vídeos solo se publican en la comunidad y en el mapa; los scrapbooks se quedan con las fotos.
      </p>

      <div className="sticky -bottom-4 -mx-4 -mb-4 mt-6 border-t-2 border-ink bg-cream px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6">
        <ActionButton
          disabled={ready.length === 0 || processing || publishing}
          onClick={() => void publish()}
          className="w-full"
        >
          {publishing ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Subiendo {Math.min(progress!.done + 1, progress!.total)} de {progress!.total}…
            </>
          ) : processing ? (
            "Preparando archivos…"
          ) : (
            `${visibility === "private" ? "Guardar solo para mí" : "Publicar"}${ready.length > 1 ? ` ${ready.length} archivos` : ""}`
          )}
        </ActionButton>
      </div>
    </Sheet>
  );
}
