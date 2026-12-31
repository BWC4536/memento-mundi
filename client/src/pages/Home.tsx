import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, CloudOff, FilePlus2, Globe, Loader2, Lock, Pencil, Plus, RotateCcw, Search, Share2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ActionButton from "@/components/ui/ActionButton";
import BrandDialog from "@/components/ui/BrandDialog";
import { useLocation } from "wouter";
import { HOME_EVENT, SCAN_EVENT } from "@/components/NavigationDock";
import CharacterGuide from "@/components/CharacterGuide";
import Mascot from "@/components/ui/Mascot";
import QrScannerDialog from "@/components/QrScannerDialog";
import ScrapbookPhotoView from "@/components/ScrapbookPhotoView";
import ScrapbookCard, { scrapbookGridVariants } from "@/components/ScrapbookCard";
import { useAppAuth } from "@/hooks/useAppAuth";
import { useSharedScrapbookLibrary } from "@/contexts/ScrapbookLibraryContext";
import { useSyncState } from "@/hooks/useScrapbookLibrary";
import PendingCopyNote from "@/components/PendingCopyNote";
import { previewNote } from "@/lib/sync-messages";
import { getScrapbookComposition } from "@/lib/scrapbook-library";
import type { Scrapbook } from "@/lib/scrapbooks";
import EmptyState from "@/components/ui/EmptyState";
import Landing from "@/components/home/Landing";
import PaisajePhoto, { PhotoTag } from "@/components/home/PaisajePhoto";
import { RecuerdaMementoBlock, ViveMundiBlock } from "@/components/home/HomeShowcase";
import PhotoMosaic from "@/components/home/PhotoMosaic";
import { PAISAJES } from "@/lib/paisajes";

type Modal = "create" | "share" | "invite" | "scan" | null;

/** El editor vive en su propia ruta: /scrapbooks/:id. */
const editorPath = (id: string) => `/scrapbooks/${encodeURIComponent(id)}`;

/** Solo el propietario ve la opción de visibilidad: muestra la acción contraria al estado actual. */
type VisibilityAction = { isPublic: boolean; onToggle: () => void };

function QuickMenu({ onClose, onShare, onInvite, onEdit, onDelete, visibility }: { onClose: () => void; onShare: () => void; onInvite: () => void; onEdit: () => void; onDelete: () => void; visibility?: VisibilityAction }) {
  return <motion.div initial={{ opacity: 0, scale: .95, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} className="absolute right-3 top-12 z-30 w-52 rounded-2xl border-2 border-ink bg-cream p-2 shadow-hard" onClick={(event) => event.stopPropagation()}><button type="button" onClick={() => { onShare(); onClose(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-black hover:bg-orange"><Share2 size={16} /> Compartir scrapbook</button><button type="button" onClick={() => { onInvite(); onClose(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-black hover:bg-orange"><Plus size={17} /> Añadir gente</button><button type="button" onClick={() => { onEdit(); onClose(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-black hover:bg-orange"><Pencil size={16} /> Editar scrapbook</button>{visibility ? <button type="button" onClick={() => { visibility.onToggle(); onClose(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-black hover:bg-orange">{visibility.isPublic ? <><Lock size={16} /> Poner privado</> : <><Globe size={16} /> Poner público</>}</button> : null}<div className="my-1 border-t-2 border-ink/10" /><button type="button" onClick={() => { onDelete(); onClose(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-black text-[#b44728] hover:bg-[#f2c5a0]"><Trash2 size={16} /> Borrar scrapbook</button></motion.div>;
}

export default function Home() {
  const auth = useAppAuth();
  const { user, isAuthenticated } = auth;
  const [, setLocation] = useLocation();
  // Estado compartido: los scrapbooks (con su composición) viven aquí (Supabase o local), no en el editor.
  const library = useSharedScrapbookLibrary();
  const { scrapbooks } = library;
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Scrapbook | null>(null);
  // Guardamos el id, no una copia: así la vista previa siempre lee la composición actualizada.
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("scrapbook") ?? (params.has("preview") ? "algarve-2026" : null);
  });
  const [menu, setMenu] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [activeTab, setActiveTab] = useState("Todos");
  const [search, setSearch] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");

  // Los filtros salen de los países que hay de verdad; con menos de dos no hay nada que filtrar.
  const countries = Array.from(new Set(scrapbooks.map((book) => book.country.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, "es"));
  const filters = countries.length > 1 ? countries : [];
  if (activeTab !== "Todos" && !filters.includes(activeTab)) setActiveTab("Todos");
  const nameField = useRef<HTMLInputElement>(null);
  // Al cerrar un diálogo abierto desde el menú de una tarjeta, el foco vuelve al botón de ese menú.
  const menuTrigger = useRef<HTMLElement | null>(null);
  const fromMenu = (open: () => void) => () => {
    menuTrigger.current?.focus();
    open();
  };
  useEffect(() => {
    if (modal !== "create") return;
    // Después de que el diálogo se enfoque a sí mismo (y recuerde a dónde volver).
    const timer = window.setTimeout(() => nameField.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [modal]);

  const filtered = useMemo(() => scrapbooks.filter((book) => `${book.title} ${book.location}`.toLowerCase().includes(search.toLowerCase()) && (activeTab === "Todos" || book.country.trim() === activeTab)), [activeTab, search, scrapbooks]);
  const selected = scrapbooks.find((book) => book.id === selectedId) ?? null;
  const setSelected = (book: Scrapbook | null) => setSelectedId(book?.id ?? null);
  const compositionStatus = selected ? library.compositionStatus(selected.id) : "ready";
  const selectedComposition = useMemo(() => (selected && (selected.composition || compositionStatus === "ready") ? getScrapbookComposition(selected) : null), [selected, compositionStatus]);
  const { ensureComposition } = library;
  const syncState = useSyncState(library.sync, selectedId);

  useEffect(() => {
    if (selectedId) void ensureComposition(selectedId);
  }, [ensureComposition, selectedId]);

  const isOwner = (book: Scrapbook) => book.source !== "cloud" || book.ownerId === user?.id;
  const toggleVisibility = async (book: Scrapbook) => {
    const makePublic = book.isPublic === false;
    try {
      await library.setScrapbookVisibility(book.id, makePublic);
      toast.success(makePublic ? `“${book.title}” ahora es público.` : `“${book.title}” ahora es privado.`);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "No se pudo cambiar la visibilidad. Inténtalo de nuevo.");
    }
  };

  const deleteScrapbook = async (id: string) => {
    try {
      await library.deleteScrapbook(id);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "No se pudo borrar el scrapbook. Inténtalo de nuevo.");
    }
  };

  // El dock global (App) abre el escáner aquí: por evento si ya estamos en "/", o con ?scan=1 si venimos de otra ruta.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("scan") === "1") {
      setModal("scan");
      params.delete("scan");
      const query = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    }
    const openScan = () => setModal("scan");
    const goHome = () => { setSelected(null); setModal(null); window.scrollTo({ top: 0, behavior: "smooth" }); };
    window.addEventListener(SCAN_EVENT, openScan);
    window.addEventListener(HOME_EVENT, goHome);
    return () => {
      window.removeEventListener(SCAN_EVENT, openScan);
      window.removeEventListener(HOME_EVENT, goHome);
    };
  }, []);

  const addScrapbook = async () => {
    if (!newTitle.trim() || creating) return;
    setCreating(true);
    try {
      const created = await library.createScrapbook(newTitle, newDescription);
      setNewTitle("");
      setNewDescription("");
      setModal(null);
      setSelected(created);
    } catch {
      toast.error("No se pudo crear el scrapbook. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setCreating(false);
    }
  };

  // El álbum abierto pone su nombre; la lista y la portada, el de index.html.
  const openTitle = isAuthenticated ? selected?.title : undefined;
  useEffect(() => {
    document.title = openTitle ? `${openTitle} · Memento Mundi` : "Memento Mundi — Viaja. Guarda. Vuelve.";
  }, [openTitle]);

  // El menú de la tarjeta se cierra con Escape y devuelve el foco a su botón.
  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(null);
      menuTrigger.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menu]);

  if (auth.loading) return (
    <main className="flex min-h-screen items-center justify-center bg-[#EAE7DA]" aria-busy="true">
      <Loader2 className="animate-spin text-ink/50" size={28} aria-label="Cargando" />
    </main>
  );

  if (!isAuthenticated) return (
    <>
      <Landing onStore={() => setLocation("/store")} onLogin={() => auth.openLogin()} />
      {modal === "scan" && <QrScannerDialog onClose={() => setModal(null)} onDetected={() => { setModal(null); auth.openLogin(); }} />}
    </>
  );

  if (selected && !selectedComposition) return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream px-6 text-center" aria-busy={compositionStatus === "loading"}>
      {compositionStatus === "error" ? (
        <>
          <Mascot name="24-offline-sin-wifi" size="md" mobileSize="sm" decorative={false} alt="Sin conexión con el servidor" />
          <h1 className="max-w-xl font-display ![font-size:clamp(1.75rem,5vw,2.5rem)] !leading-[1.2]">No se pudo abrir “{selected.title}”.</h1>
          <p className="reading !max-w-sm">Revisa tu conexión e inténtalo de nuevo.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <ActionButton onClick={() => void ensureComposition(selected.id)}>Reintentar</ActionButton>
            <ActionButton variant="secondary" onClick={() => setSelected(null)}>Volver</ActionButton>
          </div>
        </>
      ) : (
        <>
          <Mascot name="22-cargando-reloj" size="md" mobileSize="sm" decorative={false} alt="Cargando" />
          <h1 className="max-w-xl font-display ![font-size:clamp(1.75rem,5vw,2.5rem)] !leading-[1.2]">Abriendo “{selected.title}”…</h1>
        </>
      )}
    </main>
  );

  if (selected && selectedComposition) return (
    <>
      <ScrapbookPhotoView
        key={selected.id}
        scrapbook={selected}
        composition={selectedComposition}
        note={previewNote(syncState)}
        initialFullscreen={new URLSearchParams(window.location.search).has("fullscreen")}
        onBack={() => { setSelected(null); setModal(null); }}
        onEdit={() => setLocation(editorPath(selected.id))}
        onScan={() => setModal("scan")}
      />
      {modal === "scan" && <QrScannerDialog onClose={() => setModal(null)} onDetected={() => setLocation(editorPath(selected.id))} />}
    </>
  );

  return <main className="min-h-screen overflow-x-hidden pb-32 bg-[#EAE7DA]"><div className="mx-auto max-w-7xl px-4 pb-10 pt-24 sm:px-8 sm:pt-28 lg:px-12"><section className="relative isolate overflow-hidden rounded-[2rem] border-2 border-ink bg-ink text-cream shadow-hard"><div className="absolute inset-0 -z-10"><PaisajePhoto photo={PAISAJES.budapest} sizes="(min-width: 1280px) 1200px, 100vw" priority /><div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/10 lg:bg-gradient-to-r lg:from-ink/90 lg:via-ink/50 lg:to-transparent" /></div><div className="absolute right-4 top-4 hidden sm:block"><PhotoTag photo={PAISAJES.budapest} /></div><div className="flex min-h-[360px] flex-col justify-end gap-8 p-6 sm:min-h-[400px] sm:p-10 xl:flex-row xl:items-end xl:justify-between lg:p-12"><div className="min-w-0"><motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-2 rounded-full border-2 border-cream/80 bg-ink/40 px-3 py-1.5 text-[10px] font-black uppercase tracking-[.16em] backdrop-blur-sm"><Sparkles size={13} className="text-orange" fill="currentColor" /> Tu colección personal</motion.p><motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .06 }} className="mt-5 font-display ![font-size:clamp(2.75rem,11vw,5.25rem)] leading-[.88] tracking-[-.04em]">Tus<br /><span className="whitespace-nowrap text-orange">scrapbooks.</span></motion.h1><p className="mt-5 max-w-md text-sm font-medium leading-relaxed text-cream/80 sm:text-base">Tus viajes, tus fotos y tu gente. Ábrelos cuando quieras volver.</p><button type="button" onClick={() => setModal("create")} className="mt-7 flex w-fit items-center gap-3 rounded-2xl border-2 border-cream bg-orange px-5 py-3.5 text-sm font-black text-ink shadow-[4px_4px_0_#EAE7DA] transition-transform hover:-translate-y-1 active:scale-[.97]"><FilePlus2 size={19} /> Nuevo scrapbook <ArrowUpRight size={18} /></button></div><div className="hidden shrink-0 text-ink xl:block"><CharacterGuide character="arturo" speech="¡Qué recuerdos! Todos tus destinos, guardados aquí." /></div></div></section><section className="mt-10 flex flex-col justify-between gap-3 border-b-2 border-ink/15 pb-4 sm:mt-14 sm:flex-row sm:items-center sm:gap-4"><div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"><button type="button" onClick={() => setActiveTab("Todos")} className={`shrink-0 rounded-full border-2 border-ink px-4 py-2 text-xs font-black ${activeTab === "Todos" ? "bg-ink text-cream" : "bg-white/50"}`}>Todos · {scrapbooks.length}</button>{filters.map((country) => <button key={country} type="button" onClick={() => setActiveTab(country)} className={`shrink-0 rounded-full border-2 border-ink px-4 py-2 text-xs font-black ${activeTab === country ? "bg-orange" : "bg-white/50"}`}>{country}</button>)}</div><label className="flex w-full items-center gap-2 rounded-full border-2 border-ink bg-white/50 px-3 py-2 text-xs font-bold text-ink/60 sm:w-auto"><Search size={15} className="shrink-0" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar recuerdos" aria-label="Buscar scrapbooks" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink/45 sm:w-40 sm:flex-none" /></label></section><motion.section layout variants={scrapbookGridVariants} initial="hidden" animate="show" className="mt-7 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 sm:gap-5 lg:grid-cols-3 2xl:grid-cols-4"><AnimatePresence mode="popLayout">{filtered.map((book) => <ScrapbookCard key={book.id} book={book} menuOpen={menu === book.id} onOpen={() => setSelected(book)} onToggleMenu={() => { menuTrigger.current = document.activeElement as HTMLElement | null; setMenu(menu === book.id ? null : book.id); }} menu={menu === book.id ? <QuickMenu onClose={() => setMenu(null)} onShare={fromMenu(() => setModal("share"))} onInvite={fromMenu(() => setModal("invite"))} onEdit={() => setLocation(editorPath(book.id))} onDelete={fromMenu(() => setConfirmDelete(book))} visibility={isOwner(book) ? { isPublic: book.isPublic !== false, onToggle: () => void toggleVisibility(book) } : undefined} /> : null} />)}</AnimatePresence></motion.section>{library.error ? <div role="alert" className="mt-7 flex flex-col items-start justify-between gap-3 rounded-[1.5rem] border-2 border-ink bg-[#f2c5a0] p-5 sm:flex-row sm:items-center"><Mascot name="24-offline-sin-wifi" size="sm" decorative={false} alt="Sin conexión con el servidor" /><div className="grid gap-1.5"><p className="flex items-center gap-2 text-sm font-black"><CloudOff size={18} className="shrink-0" /> No se pudieron cargar tus scrapbooks: {library.error}</p><PendingCopyNote sync={library.sync} /></div><button type="button" onClick={() => void library.reload()} className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-ink bg-cream px-4 text-sm font-black"><RotateCcw size={15} /> Reintentar</button></div> : null}{library.loading ? <div className="mt-10 flex items-center justify-center gap-3 text-sm font-black uppercase tracking-[.16em] text-ink/60" aria-busy="true"><Loader2 className="animate-spin" size={20} /> Cargando tus scrapbooks…</div> : null}{!library.loading && filtered.length === 0 && <EmptyState className="mt-10" mascot={search.trim() ? "17-buscar" : "23-vacio-sin-nada"} title="Todavía no hay páginas aquí." description="Prueba otra búsqueda o empieza un scrapbook nuevo." action={{ label: "Nuevo scrapbook", onClick: () => setModal("create"), icon: <FilePlus2 size={17} /> }} />}<div className="-mx-4 mt-20 space-y-20 sm:-mx-8 sm:mt-28 sm:space-y-28 lg:-mx-12"><ViveMundiBlock as="h2" /><RecuerdaMementoBlock /><section className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-12"><PhotoMosaic set="c" /></section></div><section className="mt-16 grid overflow-hidden rounded-[2rem] border-2 border-ink bg-ink text-cream shadow-hard md:grid-cols-[1fr_.85fr]"><div className="order-2 flex flex-col justify-center gap-5 p-6 sm:p-8 md:order-1 lg:p-10"><Mascot name="07-camara" size="sm" className="shrink-0" /><div><p className="text-[10px] font-black uppercase tracking-[.2em] text-orange">Tu siguiente recuerdo</p><h2 className="mt-2 font-display ![font-size:clamp(2rem,5vw,3rem)] leading-[.95] tracking-[-.02em]">Una foto puede abrir otra página.</h2></div><button type="button" onClick={() => setModal("create")} className="flex w-fit items-center gap-2 rounded-xl border-2 border-cream bg-orange px-4 py-3 text-sm font-black text-ink shadow-[3px_3px_0_#EAE7DA] transition-transform hover:-translate-y-0.5"><Plus size={17} /> Crear scrapbook</button></div><div className="relative order-1 aspect-[16/10] border-b-2 border-ink md:order-2 md:aspect-auto md:min-h-[300px] md:border-b-0 md:border-l-2"><PaisajePhoto photo={PAISAJES.rialto} sizes="(min-width: 768px) 45vw, 100vw" /><PhotoTag photo={PAISAJES.rialto} className="absolute bottom-4 left-4" /></div></section></div>
    <BrandDialog open={modal === "create"} onClose={() => setModal(null)} title="¿Cómo se llama este viaje?" media={<Mascot name="25-maleta-viaje" size="sm" />}>
      <form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); void addScrapbook(); }}>
        <label className="block text-base font-bold">Título<input ref={nameField} value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="Ej. Verano sin mapa" className="mt-1 w-full rounded-xl border-2 border-ink bg-card px-4 py-3 text-lg font-semibold outline-none focus:ring-4 focus:ring-orange/40" /></label>
        <label className="block text-base font-bold">Descripción (opcional)<textarea value={newDescription} onChange={(event) => setNewDescription(event.target.value)} placeholder="Algo que quieras recordar del viaje" className="mt-1 min-h-24 w-full resize-none rounded-xl border-2 border-ink bg-card px-4 py-3 text-lg font-medium outline-none focus:ring-4 focus:ring-orange/40" /></label>
        <ActionButton type="submit" disabled={creating} className="w-full">{creating ? "Creando…" : "Crear scrapbook"}</ActionButton>
      </form>
    </BrandDialog>
    <BrandDialog open={modal === "share" || modal === "invite"} onClose={() => setModal(null)} title={modal === "invite" ? "Aún no se puede invitar" : "Aún no se puede compartir"} media={<Mascot name={modal === "invite" ? "33-invitar-amigos" : "14-compartir"} size="sm" />}>
      <p className="mt-3 text-[1.0625rem] font-semibold leading-snug">{modal === "invite" ? "Aún no se puede añadir gente a un scrapbook desde aquí. No se ha enviado ninguna invitación." : "Aún no se puede crear un enlace a un scrapbook desde aquí. No se ha copiado ni enviado nada."}</p>
      <ActionButton variant="secondary" onClick={() => setModal(null)} className="mt-5 w-full">Entendido</ActionButton>
    </BrandDialog>
    {modal === "scan" && <QrScannerDialog onClose={() => setModal(null)} onDetected={() => { setModal(null); if (scrapbooks[0]) setLocation(editorPath(scrapbooks[0].id)); }} />}
    <BrandDialog open={confirmDelete !== null} onClose={() => setConfirmDelete(null)} title={`¿Borrar “${confirmDelete?.title ?? ""}”?`} media={<Mascot name="35-borrar-papelera" size="sm" />}>
      <p className="mt-3 text-[1.0625rem] font-semibold leading-snug">Se borrará el scrapbook con todas sus páginas y fotos. Esta acción no se puede deshacer.</p>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <ActionButton variant="secondary" onClick={() => { const book = confirmDelete; setConfirmDelete(null); if (book) void deleteScrapbook(book.id); }} icon={<Trash2 size={16} />} className="!bg-[#f2c5a0]">Borrar scrapbook</ActionButton>
        <ActionButton variant="secondary" onClick={() => setConfirmDelete(null)}>Cancelar</ActionButton>
      </div>
    </BrandDialog>
  </main>;
}
