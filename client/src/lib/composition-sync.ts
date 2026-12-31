/**
 * Motor de guardado de los álbumes: nada de lo que el usuario escribe se da por
 * guardado hasta que lo está, y nada pendiente se borra hasta que llega.
 *
 * Por cada álbum recuerda la versión del destino sobre la que se edita (`base`),
 * lo que el usuario mandó guardar y no ha llegado (`queued`) y lo que ha escrito
 * después sin pulsar Guardar (`draft`). Todo queda copiado en el dispositivo
 * (draft-store.ts). Solo `queued` se reintenta solo: un álbum puede ser público,
 * así que un borrador no se sube sin que el usuario lo pida.
 */
import { createEmptyComposition, ensureUuidIds, type ScrapbookComposition } from "./composition";
import { compositionFingerprint, ensureAssetIds } from "./composition-fingerprint";
import { continues, UNKNOWN_BASE, type DraftRecord, type DraftStore } from "./draft-store";
import { SupabaseError } from "./supabase/client";
import { ConflictError, type SaveOptions } from "./supabase/scrapbook-repository";

/** Dónde se guarda de verdad: Supabase o, sin él, este navegador. */
export type CompositionTarget = {
  loadComposition(id: string): Promise<ScrapbookComposition | null>;
  saveComposition(id: string, composition: ScrapbookComposition, options: SaveOptions): Promise<ScrapbookComposition>;
  /** Renueva las URLs de las fotos (las firmadas caducan). */
  resolveMedia?(composition: ScrapbookComposition): Promise<ScrapbookComposition>;
};

export type SyncPhase =
  /** Nada pendiente. */
  | "guardado"
  /** Hay cambios que el usuario no ha mandado guardar. */
  | "sin-guardar"
  | "guardando"
  /** El usuario pulsó Guardar y no ha llegado: se reintenta solo. */
  | "pendiente"
  /** No se arregla reintentando: hace falta el usuario. */
  | "error"
  | "conflicto";

export type SyncState = {
  phase: SyncPhase;
  /** Hay cambios posteriores al último «Guardar». */
  unsaved: boolean;
  /** Lo pendiente está copiado de verdad en este dispositivo. */
  copied: boolean;
  /** Hay copia en este dispositivo (mientras se escribe puede ir unas décimas por detrás). */
  hasCopy: boolean;
  /** La última copia en el dispositivo falló: lo escrito solo está en memoria. */
  copyFailed: boolean;
  message: string | null;
  needsLogin: boolean;
  /** Lo pendiente viene de una visita anterior. */
  recovered: boolean;
  missingPhotos: number;
  /** Último guardado confirmado: lo que se mandó y cómo quedó (fotos ya subidas). */
  confirmed: { source: ScrapbookComposition; stored: ScrapbookComposition } | null;
  conflict: SyncConflict | null;
};

/** `oldCopy`: copia de una versión anterior de la app; no se sabe si la nube es más nueva o más vieja. */
export type SyncConflict = { local: ScrapbookComposition; remote: ScrapbookComposition; oldCopy: boolean };

export type SyncEvent = { type: "subido" | "bloqueado"; id: string; state: SyncState };

export type SyncOptions = {
  owner: string;
  target: CompositionTarget;
  drafts: DraftStore;
  /** Con qué se empieza un álbum que aún no se ha guardado nunca. */
  initial?: (id: string) => ScrapbookComposition;
  /** Copia de solo lectura para abrir un álbum sin red. */
  cache?: { get(id: string): ScrapbookComposition | null; set(id: string, composition: ScrapbookComposition): void };
  /** Copias de versiones anteriores de la app, sin dueño ni base conocidos. */
  legacy?: { get(id: string): ScrapbookComposition | null; remove(id: string): void };
  /** Un solo guardado a la vez por álbum, también entre pestañas. */
  lock?: <T>(name: string, run: () => Promise<T>) => Promise<T>;
  draftDelayMs?: number;
  retryDelayMs?: number;
  now?: () => number;
  tabId?: string;
};

type Block = { kind: "sesion" | "permiso" | "conflicto" | "otro"; message: string };

type Session = {
  id: string;
  hydrated: Promise<void> | null;
  /** En el dispositivo queda otra copia que esta visita aún no ha enseñado. */
  unread: boolean;
  base: string | null;
  queued: ScrapbookComposition | null;
  draft: ScrapbookComposition | null;
  /** Lo último que consta en el destino. */
  saved: ScrapbookComposition | null;
  confirmed: SyncState["confirmed"];
  attempts: string[];
  seq: number;
  /** Hasta qué cambio hay copia en el dispositivo. */
  copiedSeq: number;
  copyFailed: boolean;
  readRev: string | null;
  writing: Promise<void>;
  draftTimer: ReturnType<typeof setTimeout> | null;
  retryTimer: ReturnType<typeof setTimeout> | null;
  uploading: Promise<void> | null;
  opening: Promise<OpenedComposition> | null;
  loadedAt: number | null;
  failures: number;
  block: Block | null;
  transientMessage: string | null;
  remote: ScrapbookComposition | null;
  recovered: boolean;
  missingPhotos: number;
  removed: boolean;
};

/** `recovered`: lo que se abre estaba pendiente. `conflict`: hay que preguntar antes de editar. */
export type OpenedComposition = { composition: ScrapbookComposition; recovered: boolean; conflict: SyncState["conflict"] };
export type SaveOutcome = { persisted: boolean; copied: boolean; message?: string };

const RETRY_MAX_MS = 5 * 60_000;
/** Lo recién cargado (p. ej. en la vista previa) vale para abrir el editor sin volver a pedirlo. */
const FRESH_MS = 30_000;

const isTransient = (error: unknown) => !(error instanceof SupabaseError) || error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500;

function blockFor(error: SupabaseError): Block {
  if (error instanceof ConflictError) return { kind: "conflicto", message: "Este álbum también ha cambiado en otro dispositivo. Elige qué versión conservar." };
  if (error.status === 401) return { kind: "sesion", message: "Tu sesión ha caducado. Vuelve a entrar para subir los cambios." };
  if (error.status === 403) return { kind: "permiso", message: "No tienes permiso para guardar en este álbum. Pide acceso a su propietario." };
  return { kind: "otro", message: error.message };
}

export const SAVED_STATE: SyncState = { phase: "guardado", unsaved: false, copied: true, hasCopy: false, copyFailed: false, message: null, needsLogin: false, recovered: false, missingPhotos: 0, confirmed: null, conflict: null };

export function createCompositionSync({
  owner,
  target,
  drafts,
  initial = () => createEmptyComposition(),
  cache,
  legacy,
  lock = (_name, run) => run(),
  draftDelayMs = 400,
  retryDelayMs = 5000,
  now = () => performance.now(),
  tabId = Math.random().toString(36).slice(2),
}: SyncOptions) {
  const sessions = new Map<string, Session>();
  const states = new Map<string, SyncState>();
  const listeners = new Set<() => void>();
  const eventListeners = new Set<(event: SyncEvent) => void>();
  let active = false;
  /** Cuántas veces ha empezado una sesión: un 401 de la anterior no bloquea la nueva. */
  let logins = 0;

  const session = (id: string): Session => {
    let current = sessions.get(id);
    if (!current) {
      current = {
        id, hydrated: null, unread: false, base: null, queued: null, draft: null, saved: null, confirmed: null, attempts: [], seq: 0, copiedSeq: 0, copyFailed: false, readRev: null,
        writing: Promise.resolve(), draftTimer: null, retryTimer: null, uploading: null, opening: null, loadedAt: null, failures: 0, block: null, transientMessage: null,
        remote: null, recovered: false, missingPhotos: 0, removed: false,
      };
      sessions.set(id, current);
    }
    return current;
  };

  const pendingOf = (s: Session) => s.draft ?? s.queued;
  const isCopied = (s: Session) => !pendingOf(s) || s.copiedSeq >= s.seq;

  function stateOf(s: Session): SyncState {
    const pending = pendingOf(s);
    const phase: SyncPhase = s.uploading && s.queued ? "guardando" : s.block?.kind === "conflicto" ? "conflicto" : s.block ? "error" : s.queued ? "pendiente" : s.draft ? "sin-guardar" : "guardado";
    return {
      phase,
      unsaved: s.draft !== null,
      copied: isCopied(s),
      hasCopy: pending !== null && s.copiedSeq > 0 && !s.copyFailed,
      copyFailed: pending !== null && s.copyFailed,
      message: s.block?.message ?? s.transientMessage,
      needsLogin: s.block?.kind === "sesion",
      recovered: s.recovered && pending !== null,
      missingPhotos: s.missingPhotos,
      confirmed: s.confirmed,
      conflict: s.block?.kind === "conflicto" && s.remote && pending ? { local: pending, remote: s.remote, oldCopy: s.base === UNKNOWN_BASE } : null,
    };
  }

  function emit(s: Session) {
    const next = stateOf(s);
    const previous = states.get(s.id);
    const sameConflict = next.conflict?.local === previous?.conflict?.local && next.conflict?.remote === previous?.conflict?.remote;
    if (previous && sameConflict && (Object.keys(next) as Array<keyof SyncState>).every((key) => key === "conflict" || next[key] === previous[key])) return;
    states.set(s.id, next);
    listeners.forEach((listener) => listener());
  }

  const announce = (type: SyncEvent["type"], s: Session) => eventListeners.forEach((listener) => listener({ type, id: s.id, state: stateOf(s) }));

  /* --------------------------- copia en el dispositivo --------------------------- */

  const recordOf = (s: Session): DraftRecord => ({ owner, scrapbookId: s.id, seq: s.seq, rev: `${tabId}:${s.seq}`, ...(s.readRev ? { parent: s.readRev } : {}), base: s.base, queued: s.queued, draft: s.draft, attempts: s.attempts });

  /** Escribe (o borra, si ya no hay nada pendiente) la copia. Las escrituras de un álbum van en fila. */
  function writeCopy(s: Session): Promise<void> {
    if (s.draftTimer) clearTimeout(s.draftTimer);
    s.draftTimer = null;
    s.writing = s.writing.then(async () => {
      if (s.removed) return;
      const seq = s.seq;
      if (!pendingOf(s)) {
        const mine = recordOf(s);
        // Si otra pestaña ha dejado aquí algo suyo, no es nuestro para borrarlo.
        await drafts.remove(owner, s.id, (rev) => continues(mine, rev));
        if (!pendingOf(s)) s.copiedSeq = 0;
        s.copyFailed = false;
      } else {
        const ok = await drafts.put(recordOf(s));
        if (ok) s.copiedSeq = Math.max(s.copiedSeq, seq);
        if (s.seq === seq || ok) s.copyFailed = !ok;
      }
      emit(s);
    });
    return s.writing;
  }

  function touch(s: Session) {
    s.seq += 1;
    emit(s);
  }

  /** Última oportunidad antes de que la página desaparezca: copia síncrona de lo que falte. */
  function flushSync() {
    sessions.forEach((s) => {
      if (s.removed || isCopied(s)) return;
      if (drafts.putSync(recordOf(s))) {
        s.copiedSeq = s.seq;
        s.copyFailed = false;
      }
      void writeCopy(s);
      emit(s);
    });
  }

  const hasUnsafeChanges = () => Array.from(sessions.values()).some((s) => !s.removed && !isCopied(s));

  /** Trae lo pendiente del dispositivo (una vez por visita). */
  function hydrate(s: Session): Promise<void> {
    s.hydrated ??= (async () => {
      const found = await drafts.get(owner, s.id);
      if (pendingOf(s)) {
        // Ya hay algo escrito aquí. La copia guardada no se pisa (tiene su hueco): se enseña al volver a abrir.
        s.unread = found !== null;
        return;
      }
      if (found) {
        const { record } = found;
        const prepare = (composition: ScrapbookComposition | null) => composition && ensureAssetIds(composition);
        // Si falta una foto, no se sube nada solo: el usuario tiene que ver el hueco y decidir.
        const incomplete = found.missingPhotos > 0;
        Object.assign(s, { base: record.base, queued: incomplete ? null : prepare(record.queued), draft: prepare(record.draft ?? (incomplete ? record.queued : null)), attempts: record.attempts, seq: record.seq, copiedSeq: record.seq, readRev: record.rev, recovered: true, missingPhotos: found.missingPhotos });
        emit(s);
        return;
      }
      const old = legacy?.get(s.id);
      if (old) {
        Object.assign(s, { base: UNKNOWN_BASE, draft: ensureAssetIds(ensureUuidIds(old)), recovered: true });
        touch(s);
        await writeCopy(s);
        if (isCopied(s)) legacy?.remove(s.id);
      }
    })();
    return s.hydrated;
  }

  /* --------------------------------- abrir --------------------------------- */

  const setSaved = (s: Session, composition: ScrapbookComposition | null) => {
    s.saved = composition ?? initial(s.id);
    s.base = composition?.updatedAt ?? null;
    s.loadedAt = now();
    if (composition) cache?.set(s.id, composition);
  };

  const opened = (s: Session): OpenedComposition => ({ composition: pendingOf(s) ?? s.saved!, recovered: pendingOf(s) !== null, conflict: stateOf(s).conflict });

  const clearPending = (s: Session) => Object.assign(s, { queued: null, draft: null, attempts: [], block: null, transientMessage: null, recovered: false, missingPhotos: 0, failures: 0 });

  /** Abre un álbum. Lo pendiente siempre gana a la nube, salvo que la nube haya cambiado: entonces se pregunta. */
  function open(id: string): Promise<OpenedComposition> {
    const s = session(id);
    s.opening ??= openSession(s).finally(() => {
      s.opening = null;
    });
    return s.opening;
  }

  async function openSession(s: Session): Promise<OpenedComposition> {
    if (s.unread && !pendingOf(s)) Object.assign(s, { unread: false, hydrated: null, readRev: null });
    await hydrate(s);
    if (s.uploading && pendingOf(s)) return opened(s);
    if (s.saved && s.loadedAt !== null && now() - s.loadedAt < FRESH_MS && !s.block) return opened(s);

    let remote: ScrapbookComposition | null;
    try {
      remote = await target.loadComposition(s.id);
    } catch (error) {
      if (pendingOf(s)) return opened(s);
      const cached = s.saved ?? cache?.get(s.id) ?? null;
      if (!cached) throw error;
      s.saved = cached;
      s.base = s.loadedAt === null ? cached.updatedAt : s.base;
      return opened(s);
    }
    // Mientras se cargaba pudo terminar un guardado: lo pendiente en curso se resuelve al subir.
    if (s.uploading) return opened(s);

    const pending = pendingOf(s);
    if (!pending) {
      setSaved(s, remote);
      return opened(s);
    }
    await refreshPhotos(s);
    // La nube no tiene nada, o solo una página a medio crear: no hay nada que pisar.
    const empty = !remote || Date.parse(remote.updatedAt) === 0;
    const known = remote?.updatedAt ?? null;
    if (remote && !empty && known !== s.base) {
      const print = compositionFingerprint(remote);
      if (print === compositionFingerprint(pending)) {
        // Llegó y se perdió la respuesta: ya está guardado.
        clearPending(s);
        setSaved(s, remote);
        touch(s);
        await writeCopy(s);
        return opened(s);
      }
      if (!s.attempts.includes(print)) {
        s.remote = remote;
        s.block = blockFor(new ConflictError(remote));
        emit(s);
        return opened(s);
      }
      if (s.draft && s.queued && print === compositionFingerprint(s.queued)) s.queued = null;
    }
    if (s.block?.kind === "conflicto") s.block = null;
    const baseChanged = s.base !== known;
    s.saved = remote ?? initial(s.id);
    s.base = known;
    s.loadedAt = now();
    if (baseChanged) {
      touch(s);
      void writeCopy(s);
    }
    emit(s);
    if (s.queued) void push(s);
    return opened(s);
  }

  /** Las URLs firmadas del borrador pueden haber caducado. Sin red se quedan como están. */
  async function refreshPhotos(s: Session) {
    if (!target.resolveMedia) return;
    const { queued, draft } = s;
    const resolve = (composition: ScrapbookComposition | null) => (composition ? target.resolveMedia!(composition).catch(() => composition) : null);
    const [freshQueued, freshDraft] = await Promise.all([resolve(queued), resolve(draft)]);
    if (s.queued === queued && s.draft === draft && !s.uploading) Object.assign(s, { queued: freshQueued, draft: freshDraft });
  }

  /* --------------------------------- editar --------------------------------- */

  /** El editor avisa de cada cambio. Se copia en el dispositivo tras un retardo corto. */
  function stage(id: string, composition: ScrapbookComposition) {
    const s = session(id);
    if (s.removed || composition === (pendingOf(s) ?? s.saved)) return;
    const settled = s.queued ? composition === s.queued : composition === s.saved || composition === s.confirmed?.source;
    if (settled && !s.draft) return;
    s.draft = settled ? null : composition;
    s.recovered = false;
    s.missingPhotos = 0;
    touch(s);
    s.draftTimer ??= setTimeout(() => void writeCopy(s), draftDelayMs);
  }

  /** «Guardar»: queda en cola (copiado en el dispositivo) y se intenta subir ya. */
  async function save(id: string, composition: ScrapbookComposition): Promise<SaveOutcome> {
    const s = session(id);
    Object.assign(s, { queued: composition, draft: null, recovered: false, missingPhotos: 0, failures: 0 });
    // Un conflicto sin resolver sigue siéndolo; el resto de bloqueos se vuelve a intentar.
    if (s.block?.kind !== "conflicto") s.block = null;
    touch(s);
    // La copia no espera a la red: si ya había una subida en marcha, esta aguarda su turno.
    void writeCopy(s);
    await push(s, true);
    await s.writing;
    return outcome(s);
  }

  const outcome = (s: Session): SaveOutcome => ({ persisted: s.queued === null, copied: isCopied(s), message: stateOf(s).message ?? undefined });

  async function retry(id: string): Promise<SaveOutcome> {
    const s = session(id);
    await hydrate(s);
    if (s.block?.kind !== "conflicto") s.block = null;
    s.failures = 0;
    await push(s, true);
    return outcome(s);
  }

  function push(s: Session, foreground = false): Promise<void> {
    if (s.uploading) return s.uploading;
    if (!s.queued || s.block || s.removed) return Promise.resolve();
    if (s.retryTimer) clearTimeout(s.retryTimer);
    s.retryTimer = null;
    s.uploading = upload(s, foreground).finally(() => {
      s.uploading = null;
      emit(s);
    });
    emit(s);
    return s.uploading;
  }

  async function upload(s: Session, foreground: boolean) {
    // Si el usuario pulsa Guardar otra vez mientras se sube, la vuelta siguiente sube lo nuevo.
    while (s.queued && !s.block && !s.removed) {
      const source = s.queued;
      const composition = ensureAssetIds(ensureUuidIds(source));
      const print = compositionFingerprint(composition);
      if (!s.attempts.includes(print)) {
        s.attempts = [...s.attempts, print].slice(-8);
        s.seq += 1;
      }
      // Antes de enviar nada: ids de foto e intento quedan escritos por si se corta.
      if (composition !== source) s.queued = composition;
      const sent = s.queued;
      await writeCopy(s);
      const login = logins;
      try {
        const stored = await lock(`memento-mundi:guardar:${owner}:${s.id}`, () => target.saveComposition(s.id, sent, { base: s.base, attempts: s.attempts }));
        if (s.removed) return;
        s.confirmed = { source: sent === composition ? source : sent, stored };
        s.attempts = [];
        s.failures = 0;
        s.transientMessage = null;
        setSaved(s, stored);
        // Solo se da por guardada ESTA versión: lo escrito mientras tanto sigue pendiente.
        if (s.queued === sent) s.queued = null;
        if (!pendingOf(s)) Object.assign(s, { recovered: false, missingPhotos: 0 });
        touch(s);
        await writeCopy(s);
        if (!s.queued) announce("subido", s);
      } catch (error) {
        if (s.removed) return;
        if (error instanceof SupabaseError && error.status === 401 && login !== logins) continue;
        if (isTransient(error)) {
          s.failures += 1;
          s.transientMessage = error instanceof SupabaseError && error.status === 0 ? "No hay conexión." : "El servidor no responde bien ahora mismo.";
          scheduleRetry(s);
        } else {
          if (error instanceof ConflictError) s.remote = error.remote;
          s.block = blockFor(error as SupabaseError);
          if (!foreground) announce("bloqueado", s);
        }
        return;
      }
    }
  }

  function scheduleRetry(s: Session) {
    if (!active) return;
    const delay = Math.min(RETRY_MAX_MS, retryDelayMs * 2 ** (s.failures - 1));
    if (s.retryTimer) clearTimeout(s.retryTimer);
    s.retryTimer = setTimeout(() => void push(s), delay * (0.8 + Math.random() * 0.4));
  }

  /** Sube lo que esté en cola: al arrancar, al volver la red y al volver a la app. Lo bloqueado espera al usuario. */
  async function flushQueue() {
    const ids = new Set([...(await drafts.list(owner)), ...Array.from(sessions.keys())]);
    await Promise.all(
      Array.from(ids).map(async (id) => {
        const s = session(id);
        await hydrate(s);
        if (active) await push(s);
      }),
    );
  }

  /** Hay token nuevo: lo que esperaba por la sesión vuelve a la cola. */
  function sessionRenewed() {
    logins += 1;
    sessions.forEach((s) => {
      if (s.block?.kind !== "sesion") return;
      s.block = null;
      emit(s);
    });
    void flushQueue();
  }

  /* ------------------------------- decisiones ------------------------------- */

  /** Conflicto: el usuario elige. Hasta aquí ninguna de las dos versiones se ha tocado. */
  async function resolveConflict(id: string, keep: "dispositivo" | "nube"): Promise<ScrapbookComposition> {
    const s = session(id);
    const { remote } = s;
    if (s.block?.kind !== "conflicto" || !remote) return opened(s).composition;
    if (keep === "nube") clearPending(s);
    s.block = null;
    // Lo último que se subió desde aquí ya no es lo que hay en la nube: deshacer hasta ello vuelve a ser un cambio.
    s.confirmed = null;
    s.remote = null;
    // Conservar lo de aquí: pasa a editarse sobre la versión que el usuario acaba de ver.
    setSaved(s, remote);
    touch(s);
    await writeCopy(s);
    void push(s, true);
    return opened(s).composition;
  }

  /** Descarte expreso. Con cambios sin guardar quita solo esos; si no, lo que esperaba para subirse. */
  async function discard(id: string): Promise<ScrapbookComposition | null> {
    const s = session(id);
    if (s.draft) s.draft = null;
    else clearPending(s);
    if (!s.queued) {
      clearPending(s);
      // Un intento cortado pudo dejar algo en la nube: la próxima vez se vuelve a leer.
      s.loadedAt = null;
    }
    touch(s);
    await writeCopy(s);
    return pendingOf(s) ?? s.saved;
  }

  /** El álbum se ha borrado: también sus copias. */
  async function forget(id: string) {
    const s = session(id);
    s.removed = true;
    if (s.draftTimer) clearTimeout(s.draftTimer);
    if (s.retryTimer) clearTimeout(s.retryTimer);
    await s.writing;
    await drafts.removeAlbum(id);
    legacy?.remove(id);
    states.delete(id);
  }

  /** La cuenta se ha borrado: fuera todos sus borradores. */
  async function forgetAll() {
    const all = Array.from(sessions.values());
    all.forEach((s) => {
      s.removed = true;
      if (s.draftTimer) clearTimeout(s.draftTimer);
      if (s.retryTimer) clearTimeout(s.retryTimer);
    });
    await Promise.all(all.map((s) => s.writing));
    await drafts.removeOwner(owner);
  }

  return {
    owner,
    open,
    stage,
    save,
    retry,
    discard,
    resolveConflict,
    forget,
    forgetAll,
    flushQueue,
    sessionRenewed,
    flushSync,
    hasUnsafeChanges,
    getState: (id: string) => states.get(id) ?? SAVED_STATE,
    /** Lo que se vería al abrirlo ahora (para la vista previa). */
    current: (id: string) => {
      const s = sessions.get(id);
      return s ? pendingOf(s) ?? s.saved : null;
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onEvent: (listener: (event: SyncEvent) => void) => {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },
    /** Álbumes con algo pendiente copiado de verdad en este dispositivo. */
    pendingIds: () => drafts.list(owner),
    /** Al arrancar y cada vez que esta persona vuelve a entrar: lo que esperaba por la sesión sigue su camino. */
    start: () => {
      active = true;
      sessionRenewed();
    },
    /** Al cambiar de usuario: se copia lo que falte y se deja de reintentar. */
    stop: () => {
      active = false;
      flushSync();
      sessions.forEach((s) => {
        if (s.retryTimer) clearTimeout(s.retryTimer);
        s.retryTimer = null;
      });
    },
  };
}

export type CompositionSync = ReturnType<typeof createCompositionSync>;
