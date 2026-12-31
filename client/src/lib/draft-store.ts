/**
 * Lo que el usuario ha escrito y todavía no está a salvo en su destino.
 *
 * - Almacén principal: IndexedDB (cabe un álbum con fotos). Las fotos van aparte
 *   y se escriben una sola vez; el borrador solo lleva una marca por foto.
 * - Respaldo: localStorage. Se usa si IndexedDB falla y, además, al ocultarse o
 *   cerrarse la página, porque es síncrono e IndexedDB podría no llegar a tiempo.
 *
 * Entre dos copias de la misma edición manda la de `seq` mayor: nunca se comparan fechas del reloj.
 * Dos pestañas con el mismo álbum son dos ediciones distintas: cada una conserva su hueco y
 * ninguna escribe encima de lo que la otra no ha visto.
 */
import { sanitizeComposition, type ScrapbookComposition } from "./composition";
import { isInlineSrc } from "./composition-fingerprint";
import { getBrowserStorage, type StorageLike } from "./composition-storage";

export type DraftRecord = {
  owner: string;
  scrapbookId: string;
  /** Contador de cambios de este borrador. */
  seq: number;
  /** Quién y cuándo lo escribió por última vez (`<pestaña>:<seq>`). */
  rev: string;
  /** Versión de la copia que se recuperó al abrir: esta edición la continúa. */
  parent?: string;
  /** Hueco que ocupa si el principal lo tiene otra pestaña. */
  slot?: string;
  /** Versión del destino sobre la que se editó: null = no existía; UNKNOWN_BASE = no se sabe. */
  base: string | null;
  /** El usuario pulsó Guardar y no ha llegado: se reintenta solo. */
  queued: ScrapbookComposition | null;
  /** Cambios que nunca se han mandado guardar: se recuperan, pero no se suben solos. */
  draft: ScrapbookComposition | null;
  /** Huellas de lo que se intentó subir (por si llegó y se perdió la respuesta). */
  attempts: string[];
};

export const UNKNOWN_BASE = "desconocida";
export const DRAFT_KEY_PREFIX = "memento-mundi:scrapbook-draft:";
export const CACHE_KEY_PREFIX = "memento-mundi:scrapbook-cache:";
export const DRAFT_DB_NAME = "memento-mundi";
const PHOTO_MARK = "borrador-foto:";

const SLOT_MARK = "~";
const inSlot = (key: string, slot = "") => (slot ? key + SLOT_MARK + slot : key);
export const draftStorageKey = (owner: string, scrapbookId: string) => `${DRAFT_KEY_PREFIX}${owner}:${scrapbookId}`;
const recordKey = (owner: string, scrapbookId: string) => `${owner}|${scrapbookId}`;

const splitRev = (rev: string) => {
  const at = rev.lastIndexOf(":");
  return { tab: rev.slice(0, Math.max(at, 0)), seq: Number(rev.slice(at + 1)) || 0 };
};

/** true si la copia `rev` es una versión anterior de esta misma edición, así que se puede sustituir o borrar. */
export function continues({ rev: current, parent }: Pick<DraftRecord, "rev" | "parent">, rev: string) {
  const old = splitRev(rev);
  if (old.tab === splitRev(current).tab) return true;
  if (!parent) return false;
  const from = splitRev(parent);
  return rev === parent || (old.tab === from.tab && old.seq <= from.seq);
}

export type StoredPhotos = Record<string, string>;

/** Acceso mínimo a IndexedDB (inyectable en pruebas). */
export type DraftBackend = {
  /** Guarda el borrador y las fotos que aún no estén guardadas, todo o nada. false: ahí hay una versión que `accepts` no deja pisar. */
  write(key: string, record: DraftRecord, photos: StoredPhotos, accepts: (rev: string) => boolean): Promise<boolean>;
  read(key: string): Promise<{ record: DraftRecord; photos: StoredPhotos } | null>;
  list(): Promise<DraftRecord[]>;
  /** Borra el borrador solo si `matches` acepta su versión. */
  remove(key: string, matches?: (rev: string) => boolean): Promise<void>;
};

/* ------------------------------------------------------------------------- */
/* Fotos fuera del borrador                                                   */
/* ------------------------------------------------------------------------- */

function mapSources(record: DraftRecord, map: (assetId: string | undefined, src: string) => string | null): DraftRecord {
  const convert = (composition: ScrapbookComposition | null) =>
    composition && {
      ...composition,
      elements: composition.elements.map((element) => {
        if (!element.src) return element;
        const src = map(element.asset?.assetId, element.src);
        if (src === element.src) return element;
        if (src !== null) return { ...element, src };
        // La foto no llegó a guardarse: queda el hueco para volver a ponerla.
        const { src: _src, asset: _asset, ...rest } = element;
        return { ...rest, type: "frame" as const };
      }),
    };
  return { ...record, queued: convert(record.queued), draft: convert(record.draft) };
}

/** Cambia cada foto que `keep` acepte por una marca. Devuelve las fotos apartadas. */
function pack(record: DraftRecord, keep: (assetId: string) => boolean) {
  const photos: StoredPhotos = {};
  const light = mapSources(record, (assetId, src) => {
    if (!assetId || !isInlineSrc(src) || !keep(assetId)) return src;
    photos[assetId] = src;
    return PHOTO_MARK + assetId;
  });
  return { light, photos };
}

function unpack(record: DraftRecord, photos: StoredPhotos) {
  let missingPhotos = 0;
  const full = mapSources(record, (_assetId, src) => {
    if (!src.startsWith(PHOTO_MARK)) return src;
    const photo = photos[src.slice(PHOTO_MARK.length)];
    if (!photo) missingPhotos += 1;
    return photo ?? null;
  });
  return { record: full, missingPhotos };
}

function parseRecord(raw: unknown): DraftRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Partial<DraftRecord>;
  if (typeof data.owner !== "string" || typeof data.scrapbookId !== "string" || typeof data.seq !== "number") return null;
  const queued = data.queued ? sanitizeComposition(data.queued) : null;
  const draft = data.draft ? sanitizeComposition(data.draft) : null;
  if (!queued && !draft) return null;
  return {
    owner: data.owner,
    scrapbookId: data.scrapbookId,
    seq: data.seq,
    rev: typeof data.rev === "string" ? data.rev : "",
    ...(typeof data.parent === "string" ? { parent: data.parent } : {}),
    ...(typeof data.slot === "string" ? { slot: data.slot } : {}),
    base: typeof data.base === "string" ? data.base : null,
    queued,
    draft,
    attempts: Array.isArray(data.attempts) ? data.attempts.filter((item): item is string => typeof item === "string") : [],
  };
}

/* ------------------------------------------------------------------------- */
/* Almacén                                                                    */
/* ------------------------------------------------------------------------- */

type FullStorage = StorageLike & Partial<Pick<Storage, "length" | "key">>;

function storageKeys(storage: FullStorage, prefix: string) {
  const keys: string[] = [];
  for (let index = 0; index < (storage.length ?? 0); index += 1) {
    const key = storage.key?.(index);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  return keys;
}

export function createDraftStore({ backend = createIndexedDbBackend(), storage = getBrowserStorage() }: { backend?: DraftBackend | null; storage?: FullStorage | null } = {}) {
  /** Fotos que ya constan en IndexedDB, por borrador: la copia de cierre no necesita repetirlas. */
  const storedPhotos = new Map<string, Set<string>>();
  /** Hueco de IndexedDB en el que escribe esta pestaña, por borrador. */
  const slots = new Map<string, string>();

  const readLocal = (key: string) => {
    try {
      const raw = storage?.getItem(key);
      return raw ? parseRecord(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  };

  const removeLocal = (key: string) => {
    try {
      storage?.removeItem(key);
    } catch {
      /* sin almacenamiento: nada que borrar */
    }
  };

  /** Copias de un álbum en localStorage: la principal y las de otras pestañas. */
  const localCopies = (owner: string, scrapbookId: string) => {
    const main = draftStorageKey(owner, scrapbookId);
    const others = storage ? storageKeys(storage, main + SLOT_MARK) : [];
    return [main, ...others].flatMap((key) => {
      const record = readLocal(key);
      return record && record.owner === owner ? [{ key, record }] : [];
    });
  };

  /** Quita las versiones anteriores de esta misma edición que hayan quedado en localStorage. */
  const dropOlderLocal = (record: DraftRecord, except?: string) =>
    localCopies(record.owner, record.scrapbookId).forEach((copy) => {
      if (copy.key !== except && copy.record.seq <= record.seq && continues(record, copy.record.rev)) removeLocal(copy.key);
    });

  /** Si no cabe, sacrifica las copias de lectura (están en la nube) antes de rendirse. */
  function writeLocal(record: DraftRecord) {
    if (!storage) return false;
    const main = draftStorageKey(record.owner, record.scrapbookId);
    const present = readLocal(main);
    const key = !present || continues(record, present.rev) ? main : inSlot(main, splitRev(record.rev).tab);
    const payload = JSON.stringify(record);
    for (const retry of [false, true]) {
      try {
        if (retry) storageKeys(storage, CACHE_KEY_PREFIX).forEach((item) => storage.removeItem(item));
        storage.setItem(key, payload);
        dropOlderLocal(record, key);
        return true;
      } catch {
        /* sin espacio o bloqueado */
      }
    }
    return false;
  }

  /** Guarda el borrador. true solo si de verdad ha quedado escrito. */
  async function put(record: DraftRecord): Promise<boolean> {
    const key = recordKey(record.owner, record.scrapbookId);
    if (backend) {
      try {
        const { light, photos } = pack(record, () => true);
        // Si en el hueco hay algo de otra pestaña que esta no ha visto, se usa uno propio.
        for (const slot of [slots.get(key) ?? "", splitRev(record.rev).tab]) {
          if (!(await backend.write(inSlot(key, slot), { ...light, slot }, photos, (rev) => continues(record, rev)))) continue;
          if (slots.get(key) !== slot) storedPhotos.delete(key);
          slots.set(key, slot);
          storedPhotos.set(key, new Set([...Array.from(storedPhotos.get(key) ?? []), ...Object.keys(photos)]));
          dropOlderLocal(record);
          return true;
        }
      } catch {
        storedPhotos.delete(key);
      }
    }
    return writeLocal(record);
  }

  /** Copia inmediata para cuando la página se oculta o se cierra. */
  function putSync(record: DraftRecord): boolean {
    const known = storedPhotos.get(recordKey(record.owner, record.scrapbookId));
    return writeLocal(pack(record, (id) => known?.has(id) ?? false).light);
  }

  /** Copias de un álbum en IndexedDB, cada una con sus fotos. */
  async function storedCopies(owner: string, scrapbookId: string) {
    if (!backend) return [];
    const load = async () => {
      const mine = (await backend.list()).filter((record) => record.owner === owner && record.scrapbookId === scrapbookId);
      return Promise.all(mine.map((record) => backend.read(inSlot(recordKey(owner, scrapbookId), record.slot))));
    };
    // Un fallo suelto no puede hacer creer que faltan las fotos: se prueba otra vez.
    const found = await load().catch(() => load().catch(() => []));
    return found.flatMap((item) => {
      const record = item && parseRecord(item.record);
      return record ? [{ record, photos: item.photos }] : [];
    });
  }

  /** Lo pendiente de un álbum. Si dos pestañas dejaron ediciones distintas, da una; la otra sigue guardada para la próxima visita. */
  async function get(owner: string, scrapbookId: string): Promise<{ record: DraftRecord; missingPhotos: number } | null> {
    const key = recordKey(owner, scrapbookId);
    // Primero la copia síncrona: solo desaparece cuando la de IndexedDB ya está escrita, así nunca faltan las dos.
    const local = localCopies(owner, scrapbookId).map((copy) => copy.record);
    const stored = await storedCopies(owner, scrapbookId);
    const photos: StoredPhotos = Object.assign({}, ...stored.map((item) => item.photos));
    const candidates = [...stored.map((item) => item.record), ...local];
    if (candidates.length === 0) return null;
    const best = candidates.reduce((winner, item) => (item.seq > winner.seq ? item : winner));
    // Se sigue escribiendo donde ya estaba esta edición, que además conserva allí sus fotos.
    const home = stored.find((item) => item.record === best || continues(best, item.record.rev));
    if (home) {
      slots.set(key, home.record.slot ?? "");
      storedPhotos.set(key, new Set(Object.keys(home.photos)));
    }
    return unpack(best, photos);
  }

  /** Álbumes de este usuario con algo pendiente. */
  async function list(owner: string): Promise<string[]> {
    const stored = backend ? await backend.list().catch(() => []) : [];
    const ids = new Set(stored.filter((record) => record.owner === owner).map((record) => record.scrapbookId));
    const prefix = draftStorageKey(owner, "");
    if (storage) storageKeys(storage, prefix).forEach((key) => ids.add(key.slice(prefix.length).split(SLOT_MARK)[0]));
    return Array.from(ids);
  }

  async function remove(owner: string, scrapbookId: string, matches?: (rev: string) => boolean) {
    const key = recordKey(owner, scrapbookId);
    localCopies(owner, scrapbookId).forEach((copy) => {
      if (!matches || matches(copy.record.rev)) removeLocal(copy.key);
    });
    if (!matches) removeLocal(draftStorageKey(owner, scrapbookId));
    storedPhotos.delete(key);
    slots.delete(key);
    if (!backend) return;
    const stored = await backend.list().catch(() => []);
    const mine = stored.filter((record) => record.owner === owner && record.scrapbookId === scrapbookId);
    await Promise.all(mine.map((record) => backend.remove(inSlot(key, record.slot), matches).catch(() => undefined)));
  }

  /** Borra los borradores que cumplan la condición (álbum o cuenta eliminados). */
  async function removeWhere(accept: (owner: string, scrapbookId: string) => boolean) {
    const stored = backend ? await backend.list().catch(() => []) : [];
    const pairs = stored.map((record) => [record.owner, record.scrapbookId] as const);
    if (storage) {
      storageKeys(storage, DRAFT_KEY_PREFIX).forEach((key) => {
        const [owner, ...rest] = key.slice(DRAFT_KEY_PREFIX.length).split(":");
        pairs.push([owner, rest.join(":").split(SLOT_MARK)[0]]);
      });
    }
    await Promise.all(pairs.filter(([owner, id]) => accept(owner, id)).map(([owner, id]) => remove(owner, id)));
  }

  return {
    put,
    putSync,
    get,
    list,
    remove,
    removeAlbum: (scrapbookId: string) => removeWhere((_owner, id) => id === scrapbookId),
    removeOwner: (target: string) => removeWhere((owner) => owner === target),
  };
}

export type DraftStore = ReturnType<typeof createDraftStore>;

/* ------------------------------------------------------------------------- */
/* IndexedDB                                                                  */
/* ------------------------------------------------------------------------- */

const DRAFTS = "borradores";
const PHOTOS = "fotos";
/** Safari a veces deja la apertura colgada: pasado este tiempo usamos localStorage. */
const OPEN_TIMEOUT_MS = 3000;

const done = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? new Error("Transacción cancelada"));
  });

const result = <T,>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const photoRange = (key: string) => IDBKeyRange.bound(`${key}|`, `${key}|\uffff`);

export function createIndexedDbBackend(): DraftBackend | null {
  const factory = (() => {
    try {
      return typeof indexedDB === "undefined" ? null : indexedDB;
    } catch {
      return null;
    }
  })();
  if (!factory) return null;
  let opening: Promise<IDBDatabase> | null = null;
  let stuck = false;

  const open = () => {
    // Si ya se quedó colgada una vez, no hacemos esperar a cada guardado.
    if (stuck) return Promise.reject(new Error("IndexedDB no responde"));
    if (!opening) {
      const attempt = new Promise<IDBDatabase>((resolve, reject) => {
        const timer = setTimeout(() => {
          stuck = true;
          reject(new Error("IndexedDB no responde"));
        }, OPEN_TIMEOUT_MS);
        const request = factory.open(DRAFT_DB_NAME, 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore(DRAFTS);
          request.result.createObjectStore(PHOTOS);
        };
        request.onsuccess = () => {
          clearTimeout(timer);
          stuck = false;
          const db = request.result;
          const forget = () => {
            if (opening === attempt) opening = null;
          };
          db.onclose = forget;
          db.onversionchange = () => {
            db.close();
            forget();
          };
          resolve(db);
        };
        request.onerror = () => {
          clearTimeout(timer);
          reject(request.error);
        };
      });
      opening = attempt;
      attempt.catch(() => {
        if (opening === attempt) opening = null;
      });
    }
    return opening;
  };

  return {
    async write(key, record, photos, accepts) {
      const transaction = (await open()).transaction([DRAFTS, PHOTOS], "readwrite");
      const finished = done(transaction);
      let written = false;
      const current = transaction.objectStore(DRAFTS).get(key);
      current.onsuccess = () => {
        const previous = current.result as DraftRecord | undefined;
        if (previous && !accepts(previous.rev)) return;
        written = true;
        transaction.objectStore(DRAFTS).put(record, key);
        const store = transaction.objectStore(PHOTOS);
        const names = store.getAllKeys(photoRange(key));
        names.onsuccess = () => {
          const present = new Set(names.result);
          for (const [id, src] of Object.entries(photos)) if (!present.has(`${key}|${id}`)) store.put(src, `${key}|${id}`);
        };
      };
      await finished;
      return written;
    },
    async read(key) {
      const transaction = (await open()).transaction([DRAFTS, PHOTOS], "readonly");
      const store = transaction.objectStore(PHOTOS);
      const [record, names, sources] = await Promise.all([
        result(transaction.objectStore(DRAFTS).get(key)) as Promise<DraftRecord | undefined>,
        result(store.getAllKeys(photoRange(key))),
        result(store.getAll(photoRange(key))) as Promise<string[]>,
      ]);
      if (!record) return null;
      return { record, photos: Object.fromEntries(names.map((name, index) => [String(name).slice(key.length + 1), sources[index]])) };
    },
    async list() {
      const transaction = (await open()).transaction(DRAFTS, "readonly");
      return result(transaction.objectStore(DRAFTS).getAll()) as Promise<DraftRecord[]>;
    },
    async remove(key, matches) {
      const transaction = (await open()).transaction([DRAFTS, PHOTOS], "readwrite");
      const finished = done(transaction);
      const request = transaction.objectStore(DRAFTS).get(key);
      request.onsuccess = () => {
        const record = request.result as DraftRecord | undefined;
        if (record && matches && !matches(record.rev)) return;
        transaction.objectStore(DRAFTS).delete(key);
        transaction.objectStore(PHOTOS).delete(photoRange(key));
      };
      await finished;
    },
  };
}
