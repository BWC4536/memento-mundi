import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { navigate } from "wouter/use-browser-location";
import { sanitizeComposition, type ScrapbookComposition } from "@/lib/composition";
import { getBrowserStorage, loadCompositionLocally, removeCompositionLocally } from "@/lib/composition-storage";
import { createCompositionSync, type CompositionSync } from "@/lib/composition-sync";
import { CACHE_KEY_PREFIX, createDraftStore } from "@/lib/draft-store";
import { createLocalTarget, LOCAL_SAVED_OWNER } from "@/lib/local-target";
import {
  applyCompositionToScrapbooks,
  createScrapbookDraft,
  forgetScrapbook,
  getScrapbookComposition,
  hydrateScrapbooks,
  saveCustomScrapbooks,
} from "@/lib/scrapbook-library";
import type { Scrapbook } from "@/lib/scrapbooks";
import { authStore, supabaseClient } from "@/lib/supabase/auth";
import { SupabaseError } from "@/lib/supabase/client";
import { createScrapbookRepository } from "@/lib/supabase/scrapbook-repository";
import type { AppUser } from "@/hooks/useAppAuth";

export type CompositionStatus = "ready" | "loading" | "error";

const describe = (error: unknown) => (error instanceof SupabaseError ? error.message : "No se pudo conectar con el servidor.");

/** Un almacén y un motor por persona para toda la visita: si no hay copia posible, lo escrito sigue al menos en memoria. */
const drafts = createDraftStore();
const engines = new Map<string, CompositionSync>();
/** Álbum abierto en el editor: sus avisos se ven allí, no como mensaje suelto. */
let editingId: string | null = null;
export const setEditingScrapbook = (id: string | null) => {
  editingId = id;
};

/** Copia de lectura por persona de lo último que hay en la nube. */
const cloudCache = (owner: string) => ({
  get(id: string) {
    try {
      const raw = getBrowserStorage()?.getItem(`${CACHE_KEY_PREFIX}${owner}:${id}`);
      return raw ? sanitizeComposition(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  },
  set(id: string, composition: ScrapbookComposition) {
    try {
      getBrowserStorage()?.setItem(`${CACHE_KEY_PREFIX}${owner}:${id}`, JSON.stringify(composition));
    } catch {
      /* sin espacio: es solo una comodidad, está en la nube */
    }
  },
});

/** Entre pestañas, un solo guardado a la vez por álbum (donde el navegador lo permita). */
const lock = <T,>(name: string, run: () => Promise<T>): Promise<T> => (typeof navigator !== "undefined" && navigator.locks ? (navigator.locks.request(name, run) as Promise<T>) : run());

/**
 * Fuente de verdad de los scrapbooks de Home.
 * - "cloud": usuario con sesión de Supabase. Lee y guarda en Supabase.
 * - "local": sin Supabase. Scrapbooks de demo y guardado en el navegador.
 *
 * Lo que se escribe en el editor lo gestiona `composition-sync`: copia en el dispositivo,
 * cola de subida, reintentos y conflictos.
 */
export function useScrapbookLibrary(user: AppUser | null, provider: "supabase" | "manus") {
  const mode: "cloud" | "local" = provider === "supabase" && user && supabaseClient && authStore ? "cloud" : "local";
  const userId = user?.id ?? null;
  const repository = useMemo(() => {
    if (mode !== "cloud" || !userId || !supabaseClient || !authStore) return null;
    // Si cambia la sesión, lo que quede en marcha no puede salir con el token de otra persona.
    const isCurrent = () => authStore!.getSession()?.user.id === userId;
    return createScrapbookRepository({
      client: supabaseClient,
      getAccessToken: async () => {
        const token = isCurrent() ? await authStore!.getAccessToken() : null;
        return isCurrent() ? token : null;
      },
      getUserId: () => (isCurrent() ? userId : null),
    });
  }, [mode, userId]);

  const [scrapbooks, setScrapbooks] = useState<Scrapbook[]>(() => (mode === "local" ? hydrateScrapbooks() : []));
  const [loading, setLoading] = useState(mode === "cloud");
  const [error, setError] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, CompositionStatus>>({});
  const requested = useRef(new Set<string>());
  const books = useRef(scrapbooks);
  books.current = scrapbooks;

  const sync = useMemo(() => {
    const owner = userId ?? "local";
    const key = `${mode}:${owner}`;
    let engine = engines.get(key);
    if (!engine) {
      engine = createCompositionSync({
        owner,
        drafts,
        lock,
        target: repository ?? createLocalTarget(drafts),
        initial: (id) => {
          const book = books.current.find((item) => item.id === id);
          return getScrapbookComposition({ ...(book ?? ({ id, createdAt: new Date().toISOString(), source: "cloud" } as Scrapbook)), composition: undefined });
        },
        ...(repository ? { cache: cloudCache(owner), legacy: { get: (id: string) => loadCompositionLocally(id), remove: (id: string) => removeCompositionLocally(id) } } : {}),
      });
      engines.set(key, engine);
    }
    return engine;
  }, [mode, repository, userId]);

  const currentSync = useRef(sync);
  currentSync.current = sync;

  const failed = useRef(false);
  failed.current = error !== null;

  const reload = useCallback(async () => {
    if (!repository) {
      setScrapbooks(hydrateScrapbooks());
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setScrapbooks(await repository.listScrapbooks());
    } catch (err) {
      setError(describe(err));
    } finally {
      setLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    requested.current.clear();
    setStatuses({});
    // La biblioteca de una persona no puede quedarse a la vista de otra si la carga falla.
    if (repository) setScrapbooks([]);
    void reload();
  }, [reload, repository, userId]);

  useEffect(() => {
    if (mode === "local") saveCustomScrapbooks(scrapbooks);
  }, [mode, scrapbooks]);

  /** Lleva a la vista previa lo que se vería al abrir el álbum (incluido lo pendiente). */
  const publish = useCallback(
    (id: string) => {
      const composition = sync.current(id) ?? undefined;
      // Si no se sabe qué hay (descartado sin red), la vista previa lo vuelve a pedir.
      if (!composition) requested.current.delete(id);
      setScrapbooks((items) => items.map((book) => (book.id === id && book.composition !== composition ? { ...book, composition } : book)));
    },
    [sync],
  );

  // Copias al ocultar o cerrar, reintentos al volver y avisos de lo que se sube fuera del editor.
  useEffect(() => {
    sync.start();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") sync.flushSync();
      else void sync.flushQueue();
    };
    const onOnline = () => {
      void sync.flushQueue();
      if (failed.current) void reload();
    };
    const onHide = () => sync.flushSync();
    const offEvents = sync.onEvent(({ type, id, state }) => {
      if (type === "subido" && state.confirmed) setScrapbooks((items) => applyCompositionToScrapbooks(items, id, state.confirmed!.stored));
      if (editingId === id) return;
      const book = books.current.find((item) => item.id === id);
      const name = book ? `“${book.title}”` : "Un álbum";
      if (type === "subido") toast.success(`${name}: los cambios pendientes ya están guardados.`, { id: `sync-${id}` });
      else
        toast.warning(`${name} tiene cambios sin subir. ${state.message ?? ""}`, {
          id: `sync-${id}`,
          duration: 12_000,
          ...(book ? { action: { label: "Abrir", onClick: () => navigate(`/scrapbooks/${encodeURIComponent(id)}`) } } : {}),
        });
    });
    // Al volver a entrar, lo que esperaba por la sesión caducada se intenta de nuevo.
    let token = authStore?.getSession()?.accessToken;
    const offAuth = authStore?.subscribe(() => {
      const next = authStore!.getSession();
      if (!next || next.accessToken === token || next.user.id !== userId) return;
      token = next.accessToken;
      sync.sessionRenewed();
    });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", onHide);
    return () => {
      offEvents();
      offAuth?.();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onHide);
      sync.stop();
    };
  }, [reload, sync, userId]);

  // El aviso del navegador al salir solo existe mientras haya algo sin copia en ninguna parte.
  useEffect(() => {
    let listening = false;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      sync.flushSync();
      if (sync.hasUnsafeChanges()) event.preventDefault();
    };
    const update = () => {
      const unsafe = sync.hasUnsafeChanges();
      if (unsafe === listening) return;
      listening = unsafe;
      if (unsafe) window.addEventListener("beforeunload", onBeforeUnload);
      else window.removeEventListener("beforeunload", onBeforeUnload);
    };
    update();
    const off = sync.subscribe(update);
    return () => {
      off();
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [sync]);

  /** Carga la composición de un scrapbook para la vista previa la primera vez que se abre. */
  const ensureComposition = useCallback(
    async (id: string) => {
      if (requested.current.has(id)) return;
      requested.current.add(id);
      setStatuses((current) => ({ ...current, [id]: "loading" }));
      try {
        const { composition, conflict } = await sync.open(id);
        // Mientras se abría se ha sabido quién es (o ha cambiado): esto ya no es suyo.
        if (currentSync.current !== sync) return;
        const visible = conflict?.remote ?? composition;
        // En local, un álbum sin guardar nunca conserva su composición inicial (portada y título).
        if (mode === "cloud" || sync.getState(id).phase !== "guardado" || books.current.some((book) => book.id === id && book.composition)) {
          setScrapbooks((items) => items.map((book) => (book.id === id ? { ...book, composition: visible } : book)));
        }
        setStatuses((current) => ({ ...current, [id]: "ready" }));
      } catch {
        requested.current.delete(id);
        setStatuses((current) => ({ ...current, [id]: "error" }));
      }
    },
    [mode, sync],
  );

  const compositionStatus = useCallback((id: string): CompositionStatus => (mode === "local" ? "ready" : statuses[id] ?? "loading"), [mode, statuses]);

  const createScrapbook = useCallback(
    async (title: string, description: string) => {
      if (!repository) {
        const created = createScrapbookDraft(title, description);
        setScrapbooks((items) => [created, ...items]);
        return created;
      }
      const created = await repository.createScrapbook({ title, description });
      setScrapbooks((items) => [created, ...items]);
      return created;
    },
    [repository],
  );

  const deleteScrapbook = useCallback(
    async (id: string) => {
      if (repository) await repository.deleteScrapbook(id);
      await sync.forget(id);
      forgetScrapbook(id);
      getBrowserStorage()?.removeItem(`${CACHE_KEY_PREFIX}${sync.owner}:${id}`);
      setScrapbooks((items) => items.filter((item) => item.id !== id));
    },
    [repository, sync],
  );

  /** Al eliminar la cuenta: borra los borradores de esta persona en el dispositivo. */
  const clearDrafts = useCallback(async () => {
    await sync.forgetAll();
    if (mode === "local") await drafts.removeOwner(LOCAL_SAVED_OWNER);
    engines.delete(`${mode}:${sync.owner}`);
  }, [mode, sync]);

  /** Público ↔ privado desde el menú de la tarjeta. Sin Supabase solo cambia en este navegador. */
  const setScrapbookVisibility = useCallback(
    async (id: string, isPublic: boolean) => {
      const next = repository ? await repository.setScrapbookVisibility(id, isPublic) : isPublic;
      setScrapbooks((items) => items.map((item) => (item.id === id ? { ...item, isPublic: next } : item)));
      return next;
    },
    [repository],
  );

  return { mode, sync, publish, scrapbooks, loading, error, reload, ensureComposition, compositionStatus, createScrapbook, deleteScrapbook, clearDrafts, setScrapbookVisibility };
}

/** Estado de guardado de un álbum, siempre al día. */
export function useSyncState(sync: CompositionSync, id: string | null) {
  return useSyncExternalStore(sync.subscribe, () => sync.getState(id ?? ""));
}
