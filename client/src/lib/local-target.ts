/**
 * Destino de guardado cuando no hay Supabase: este navegador.
 * Usa localStorage como siempre; si no cabe (muchas fotos), IndexedDB. Solo
 * termina bien si la composición ha quedado escrita en uno de los dos.
 */
import { compositionFingerprint } from "./composition-fingerprint";
import { getBrowserStorage, loadCompositionLocally, removeCompositionLocally, saveCompositionLocally, type StorageLike } from "./composition-storage";
import type { CompositionTarget } from "./composition-sync";
import type { DraftStore } from "./draft-store";
import { SupabaseError } from "./supabase/client";
import { ConflictError } from "./supabase/scrapbook-repository";

/** Propietario reservado: composiciones guardadas (no borradores) que no caben en localStorage. */
export const LOCAL_SAVED_OWNER = "guardado-local";

export function createLocalTarget(drafts: DraftStore, storage: StorageLike | null = getBrowserStorage()): CompositionTarget {
  const loadComposition = async (id: string) => {
    const large = await drafts.get(LOCAL_SAVED_OWNER, id);
    return large?.record.draft ?? loadCompositionLocally(id, storage);
  };
  return {
    loadComposition,
    async saveComposition(id, composition, { base, attempts = [] }) {
      const current = await loadComposition(id);
      if (current && base !== undefined && current.updatedAt !== base && !attempts.includes(compositionFingerprint(current))) throw new ConflictError(current);
      if (saveCompositionLocally(id, composition, storage).ok) {
        await drafts.remove(LOCAL_SAVED_OWNER, id);
        return composition;
      }
      const written = await drafts.put({ owner: LOCAL_SAVED_OWNER, scrapbookId: id, seq: 1, rev: "", base: null, queued: null, draft: composition, attempts: [] });
      if (!written) throw new SupabaseError("No queda espacio en este navegador para guardar el álbum. Libera espacio o quita alguna foto.", 413, "quota");
      removeCompositionLocally(id, storage);
      return composition;
    },
  };
}
