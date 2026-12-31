/** Almacenes en memoria para las pruebas. */
import { createMemoryStorage } from "./composition-storage";
import type { DraftBackend, DraftRecord, StoredPhotos } from "./draft-store";

/** IndexedDB en memoria. `broken` simula que falla. */
export function memoryBackend() {
  const records = new Map<string, DraftRecord>();
  const photos = new Map<string, StoredPhotos>();
  const backend: DraftBackend & { records: typeof records; photos: typeof photos; broken: boolean; photoWrites: number } = {
    records,
    photos,
    broken: false,
    photoWrites: 0,
    async write(key, record, sources, accepts) {
      if (backend.broken) throw new Error("sin IndexedDB");
      const previous = records.get(key);
      if (previous && !accepts(previous.rev)) return false;
      records.set(key, structuredClone(record));
      const present = photos.get(key) ?? {};
      for (const [id, src] of Object.entries(sources)) {
        if (present[id]) continue;
        present[id] = src;
        backend.photoWrites += 1;
      }
      photos.set(key, present);
      return true;
    },
    async read(key) {
      if (backend.broken) throw new Error("sin IndexedDB");
      const record = records.get(key);
      return record ? { record: structuredClone(record), photos: { ...photos.get(key) } } : null;
    },
    async list() {
      if (backend.broken) throw new Error("sin IndexedDB");
      return Array.from(records.values());
    },
    async remove(key, matches) {
      if (backend.broken) throw new Error("sin IndexedDB");
      const record = records.get(key);
      if (record && matches && !matches(record.rev)) return;
      records.delete(key);
      photos.delete(key);
    },
  };
  return backend;
}

/** localStorage en memoria con length/key, para listar. */
export function listableStorage(quota = Infinity) {
  const storage = createMemoryStorage({}, quota);
  return Object.defineProperties(storage, {
    length: { get: () => storage.data.size },
    key: { value: (index: number) => Array.from(storage.data.keys())[index] ?? null },
  }) as typeof storage & { length: number; key: (index: number) => string | null };
}
