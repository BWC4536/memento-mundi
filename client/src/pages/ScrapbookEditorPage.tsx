import { useCallback, useEffect, useState } from "react";
import { Loader2, LogIn, RotateCcw } from "lucide-react";
import { useLocation } from "wouter";
import InfiniteCanvasEditor from "@/components/InfiniteCanvasEditor";
import Mascot, { type MascotName } from "@/components/ui/Mascot";
import { useAppAuth } from "@/hooks/useAppAuth";
import PendingCopyNote from "@/components/PendingCopyNote";
import { ConflictDialog } from "@/components/editor/SaveDialogs";
import { useSharedScrapbookLibrary } from "@/contexts/ScrapbookLibraryContext";
import { setEditingScrapbook, useSyncState } from "@/hooks/useScrapbookLibrary";
import type { CompositionSync, OpenedComposition } from "@/lib/composition-sync";
import { toast } from "sonner";

/** Pantalla de estado (cargando, error, sin sesión) con la misma estética que Home. */
function StatusScreen({ mascot, title, children, busy = false }: { mascot: MascotName; title: string; children?: React.ReactNode; busy?: boolean }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream px-6 text-center" aria-busy={busy}>
      <Mascot name={mascot} size="md" mobileSize="sm" decorative={false} alt={title} />
      <h1 className="max-w-xl font-display ![font-size:clamp(1.75rem,5vw,2.5rem)] !leading-[1.1]">{title}</h1>
      {children}
    </main>
  );
}

/**
 * Editor de un scrapbook en su propia ruta: `/scrapbooks/:id`.
 * Carga el scrapbook y su cuaderno (Supabase o local), y al cerrar vuelve a su vista previa.
 */
export default function ScrapbookEditorPage({ id }: { id: string }) {
  const auth = useAppAuth();
  const [, setLocation] = useLocation();
  const library = useSharedScrapbookLibrary();
  const scrapbook = library.scrapbooks.find((book) => book.id === id) ?? null;
  const { sync, publish } = library;
  const syncState = useSyncState(sync, id);
  // Hasta saber quién es no se abre nada: sus borradores están a su nombre.
  const found = !!scrapbook && !auth.loading;
  const title = scrapbook?.title;
  useEffect(() => {
    document.title = `${title ?? "Scrapbook"} · Memento Mundi`;
  }, [title]);
  const [result, setResult] = useState<{ sync: CompositionSync; id: string; opened: OpenedComposition | "error" } | null>(null);
  // Lo abierto con otra identidad o de otro álbum no vale ni un instante.
  const opened = result && result.sync === sync && result.id === id ? result.opened : null;
  const [attempt, setAttempt] = useState(0);

  // Cada vez que se abre el editor se mira lo pendiente en este dispositivo y la versión de la nube.
  useEffect(() => {
    if (!found) return;
    let ignore = false;
    setResult(null);
    sync.open(id).then(
      (opened) => !ignore && setResult({ sync, id, opened }),
      () => !ignore && setResult({ sync, id, opened: "error" }),
    );
    return () => {
      ignore = true;
    };
  }, [attempt, found, id, sync]);

  // Salir por cualquier camino (X, botón atrás, cambio de ruta o de sesión) deja lo pendiente copiado y lo dice.
  useEffect(() => {
    if (!found) return;
    setEditingScrapbook(id);
    return () => {
      setEditingScrapbook(null);
      sync.flushSync();
      publish(id);
      const { phase, copied, unsaved } = sync.getState(id);
      if (phase === "guardado") return;
      if (!copied) toast.warning("Tus cambios no están guardados y no caben en este dispositivo. No cierres la app: vuelve al álbum y guárdalos.", { duration: 12_000 });
      else if (unsaved) toast.info("Tus cambios siguen en este dispositivo, sin guardar. Abre el álbum para continuar.");
      else if (phase !== "guardando") toast.info("Tus cambios siguen en este dispositivo, pendientes de subir.");
    };
  }, [found, id, publish, sync]);

  const backToPreview = () => setLocation(`/?scrapbook=${encodeURIComponent(id)}`);
  const resolveConflict = useCallback(
    async (keep: "dispositivo" | "nube") => {
      const composition = await sync.resolveConflict(id, keep);
      setResult({ sync, id, opened: { composition, recovered: false, conflict: null } });
    },
    [id, sync],
  );

  if (auth.loading || library.loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-cream" aria-busy="true">
        <Loader2 className="animate-spin text-ink/50" size={28} aria-label="Cargando" />
      </main>
    );
  }

  if (!auth.isAuthenticated) {
    return (
      <StatusScreen mascot="12-scrapbook-album" title="Entra para abrir tu cuaderno">
        <button type="button" onClick={auth.openLogin} className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-ink bg-orange px-4 text-base font-bold shadow-hard-sm">
          <LogIn size={16} /> Entrar
        </button>
      </StatusScreen>
    );
  }

  if (!scrapbook && library.error) {
    return (
      <StatusScreen mascot="24-offline-sin-wifi" title="No se pudieron cargar tus scrapbooks">
        <p className="reading !max-w-sm">{library.error}</p>
        <PendingCopyNote sync={sync} id={id} />
        <button type="button" onClick={() => void library.reload()} className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-ink bg-orange px-4 text-base font-bold shadow-hard-sm">
          <RotateCcw size={16} /> Reintentar
        </button>
      </StatusScreen>
    );
  }

  if (!scrapbook) {
    return (
      <StatusScreen mascot="17-buscar" title="No encontramos este scrapbook">
        <p className="reading !max-w-sm">Puede que se haya borrado o que no tengas acceso.</p>
        <button type="button" onClick={() => setLocation("/")} className="min-h-11 rounded-xl border-2 border-ink bg-white/70 px-4 text-base font-bold">
          Ver mis scrapbooks
        </button>
      </StatusScreen>
    );
  }

  if (!opened || opened === "error") {
    return opened === "error" ? (
      <StatusScreen mascot="24-offline-sin-wifi" title={`No se pudo abrir “${scrapbook.title}”.`}>
        <div className="flex gap-2">
          <button type="button" onClick={() => setAttempt((value) => value + 1)} className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-ink bg-orange px-4 text-base font-bold shadow-hard-sm">
            <RotateCcw size={16} /> Reintentar
          </button>
          <button type="button" onClick={backToPreview} className="min-h-11 rounded-xl border-2 border-ink bg-white/70 px-4 text-base font-bold">
            Volver
          </button>
        </div>
      </StatusScreen>
    ) : (
      <StatusScreen mascot="22-cargando-reloj" title={`Abriendo “${scrapbook.title}”…`} busy />
    );
  }

  if (opened.conflict) {
    return (
      <>
        <StatusScreen mascot="12-scrapbook-album" title={scrapbook.title} />
        <ConflictDialog conflict={opened.conflict} onKeep={(keep) => void resolveConflict(keep)} onLater={backToPreview} />
      </>
    );
  }

  return (
    <InfiniteCanvasEditor
      key={scrapbook.id}
      scrapbook={scrapbook}
      // Si el editor se vuelve a montar (recarga de la lista, sesión renovada), sigue por lo último escrito.
      initialComposition={sync.current(id) ?? opened.composition}
      mode={library.mode}
      sync={syncState}
      onChange={(next) => sync.stage(id, next)}
      onSave={(next) => sync.save(id, next)}
      onRetry={() => sync.retry(id)}
      onDiscard={() => sync.discard(id)}
      onResolveConflict={(keep) => sync.resolveConflict(id, keep)}
      onLogin={auth.openLogin}
      onClose={backToPreview}
    />
  );
}
