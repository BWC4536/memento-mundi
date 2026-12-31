import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addElement, createEmptyComposition, createPhotoElement, createTextElement, prepareCompositionForSave, removeElement, replacePhoto, updateText, type ScrapbookComposition } from "./composition";
import { compositionFingerprint } from "./composition-fingerprint";
import { createCompositionSync, type SyncOptions } from "./composition-sync";
import { createDraftStore } from "./draft-store";
import { listableStorage, memoryBackend } from "./draft-store.fixtures";
import { createLocalTarget } from "./local-target";
import { createSupabaseClient } from "./supabase/client";
import { createScrapbookRepository } from "./supabase/scrapbook-repository";

const ALBUM = "aaaaaaaa-0000-4000-8000-000000000001";
const PHOTO = "data:image/webp;base64,AAAA";

type Row = Record<string, any>;
type Fault = "red" | "sin-respuesta" | number;

/** Supabase simulado con estado: disparador de updated_at, filtros eq/in y upsert como los usa la app. */
function fakeCloud() {
  const db = { pages: [] as Row[], elements: [] as Row[], assets: [] as Row[], files: new Map<string, number>() };
  let clock = 0;
  const faults: Array<{ when: (method: string, path: string) => boolean; fault: Fault; times: number }> = [];
  const log: string[] = [];
  let gate: { when: (method: string, path: string) => boolean; wait: Promise<void> } | null = null;
  const tick = () => `2026-12-30T10:00:${String((clock += 1)).padStart(2, "0")}.123456+00:00`;
  const table = (name: string) => (name === "scrapbook_pages" ? db.pages : name === "scrapbook_elements" ? db.elements : name === "scrapbook_assets" ? db.assets : []);

  function handle(method: string, url: URL, body: any, headers: Record<string, string>): { status: number; body?: unknown } {
    const path = url.pathname;
    if (path.startsWith("/storage/v1/object/sign/")) return { status: 200, body: body.paths.map((item: string) => ({ path: item, signedURL: `/firmada/${item}?t=${clock}`, error: null })) };
    if (path.startsWith("/storage/v1/object/")) {
      db.files.set(path, (db.files.get(path) ?? 0) + 1);
      return { status: 200, body: {} };
    }
    const name = path.split("/").pop()!;
    const rows = table(name);
    const matches = (row: Row) =>
      Array.from(url.searchParams).every(([key, value]) => {
        if (value.startsWith("eq.")) return String(row[key]) === value.slice(3);
        if (value.startsWith("in.(")) return value.slice(4, -1).split(",").includes(String(row[key]));
        return true;
      });
    if (method === "GET") return { status: 200, body: rows.filter(matches) };
    if (method === "PATCH") {
      const found = rows.filter(matches);
      found.forEach((row) => Object.assign(row, body, { updated_at: tick() }));
      return { status: 200, body: found };
    }
    if (method === "DELETE") {
      rows.filter(matches).forEach((row) => rows.splice(rows.indexOf(row), 1));
      return { status: 204 };
    }
    for (const row of Array.isArray(body) ? body : [body]) {
      const existing = rows.find((item) => item.id === row.id);
      if (!existing) rows.push(structuredClone({ updated_at: tick(), ...row }));
      else if (headers.Prefer?.includes("merge-duplicates")) Object.assign(existing, structuredClone(row), { updated_at: tick() });
      else if (!headers.Prefer?.includes("ignore-duplicates")) return { status: 409, body: { code: "23505", message: "duplicate key" } };
    }
    return { status: 201, body: Array.isArray(body) ? body : [body] };
  }

  const fetchImpl = async (input: string, init: RequestInit = {}) => {
    const url = new URL(input);
    const method = init.method ?? "GET";
    log.push(`${method} ${url.pathname}`);
    if (gate?.when(method, url.pathname)) await gate.wait;
    const failing = faults.find((item) => item.times > 0 && item.when(method, url.pathname));
    if (failing) failing.times -= 1;
    if (failing?.fault === "red") throw new TypeError("Failed to fetch");
    if (typeof failing?.fault === "number") return new Response(JSON.stringify({ message: `Error ${failing.fault}` }), { status: failing.fault });
    const result = handle(method, url, typeof init.body === "string" ? JSON.parse(init.body) : null, (init.headers ?? {}) as Record<string, string>);
    if (failing?.fault === "sin-respuesta") throw new TypeError("Failed to fetch");
    return new Response(result.body === undefined ? null : JSON.stringify(result.body), { status: result.status });
  };

  return {
    db,
    log,
    fetchImpl,
    fail: (fault: Fault, when: (method: string, path: string) => boolean = () => true, times = Infinity) => faults.push({ when, fault, times }),
    heal: () => faults.splice(0),
    /** Retiene las peticiones que cumplan la condición hasta llamar a la función devuelta. */
    hold(when: (method: string, path: string) => boolean) {
      let release = () => {};
      gate = { when, wait: new Promise((resolve) => (release = resolve)) };
      return () => {
        gate = null;
        release();
      };
    },
    texts: () => db.elements.filter((row) => row.element_type === "text").map((row) => row.content).sort(),
  };
}

function device(cloud: ReturnType<typeof fakeCloud>, options: Partial<SyncOptions> = {}, stores = { backend: memoryBackend(), storage: listableStorage() }) {
  const repository = createScrapbookRepository({
    client: createSupabaseClient({ url: "https://demo.supabase.co", publishableKey: "clave" }, cloud.fetchImpl),
    getAccessToken: async () => "token",
    getUserId: () => "ana",
    toBlob: async () => new Blob(["x"], { type: "image/webp" }),
  });
  let tab = 0;
  const visit = (extra: Partial<SyncOptions> = {}) => createCompositionSync({ owner: "ana", target: repository, drafts: createDraftStore(stores), tabId: `t${(tab += 1)}`, now: () => Date.now(), ...options, ...extra });
  return { ...stores, repository, visit, sync: visit() };
}

const note = (composition: ScrapbookComposition, content: string) => addElement(composition, createTextElement(composition, { content }));
const contents = (composition: ScrapbookComposition) => composition.elements.filter((element) => element.type === "text").map((element) => element.content).sort();
const settle = () => vi.advanceTimersByTimeAsync(500);

/** Álbum con una nota ya en la nube, abierto en este dispositivo. */
async function started(cloud = fakeCloud(), options: Partial<SyncOptions> = {}) {
  const here = device(cloud, options);
  const { composition } = await here.sync.open(ALBUM);
  const first = prepareCompositionForSave(note(composition, "primera"));
  expect(await here.sync.save(ALBUM, first)).toMatchObject({ persisted: true });
  return { cloud, here, first: here.sync.current(ALBUM)! };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("guardar y reabrir", () => {
  it("con la red cortada queda en cola, se recupera al reabrir y se sube sola al volver", async () => {
    const { cloud, here, first } = await started();
    cloud.fail("red");
    const result = await here.sync.save(ALBUM, prepareCompositionForSave(note(first, "sin red")));
    expect(result).toMatchObject({ persisted: false, copied: true });
    expect(here.sync.getState(ALBUM)).toMatchObject({ phase: "pendiente", unsaved: false, copied: true });

    const next = here.visit();
    const opened = await next.open(ALBUM);
    expect(contents(opened.composition)).toEqual(["primera", "sin red"]);
    expect(opened).toMatchObject({ recovered: true, conflict: null });

    cloud.heal();
    next.start();
    await settle();
    expect(cloud.texts()).toEqual(["primera", "sin red"]);
    expect(next.getState(ALBUM).phase).toBe("guardado");
    expect(here.backend.records.size).toBe(0);
  });

  it("reintenta con espera creciente, sin que nadie toque nada", async () => {
    const { cloud, here, first } = await started();
    here.sync.start();
    await settle();
    cloud.fail("red", undefined, 3);
    await here.sync.save(ALBUM, prepareCompositionForSave(note(first, "espera")));
    await vi.advanceTimersByTimeAsync(3000);
    expect(cloud.texts()).toEqual(["primera"]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(cloud.texts()).toEqual(["espera", "primera"]);
    expect(here.sync.getState(ALBUM).phase).toBe("guardado");
  });

  it("lo que nunca se mandó guardar se recupera, pero no se sube solo", async () => {
    const { cloud, here, first } = await started();
    here.sync.stage(ALBUM, note(first, "a medias"));
    here.sync.flushSync();
    const next = here.visit();
    next.start();
    await settle();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(cloud.texts()).toEqual(["primera"]);
    expect(contents((await next.open(ALBUM)).composition)).toEqual(["a medias", "primera"]);
    expect(next.getState(ALBUM)).toMatchObject({ phase: "sin-guardar", recovered: true });
  });

  it("descartar quita lo pendiente también del dispositivo", async () => {
    const { here, first } = await started();
    here.sync.stage(ALBUM, note(first, "fuera"));
    await settle();
    expect(here.backend.records.size).toBe(1);
    expect(contents((await here.sync.discard(ALBUM))!)).toEqual(["primera"]);
    expect(here.backend.records.size).toBe(0);
    expect(here.sync.getState(ALBUM).phase).toBe("guardado");
  });

  it("seguir escribiendo durante un guardado lento no se da por guardado", async () => {
    const { cloud, here, first } = await started();
    const release = cloud.hold((method, path) => method === "POST" && path.endsWith("scrapbook_elements"));
    const sent = prepareCompositionForSave(note(first, "enviada"));
    const saving = here.sync.save(ALBUM, sent);
    await settle();
    here.sync.stage(ALBUM, note(sent, "tecleada mientras"));
    await settle();
    expect(here.sync.getState(ALBUM)).toMatchObject({ phase: "guardando", unsaved: true });
    release();
    expect(await saving).toMatchObject({ persisted: true });
    expect(cloud.texts()).toEqual(["enviada", "primera"]);
    expect(here.sync.getState(ALBUM)).toMatchObject({ phase: "sin-guardar", copied: true });
    const next = here.visit();
    expect((await next.open(ALBUM)).conflict).toBeNull();
    expect(contents(next.current(ALBUM)!)).toEqual(["enviada", "primera", "tecleada mientras"]);
  });

  it("pulsar Guardar otra vez durante la subida acaba subiendo lo último, de uno en uno", async () => {
    const { cloud, here, first } = await started();
    const release = cloud.hold((method, path) => method === "POST" && path.endsWith("scrapbook_elements"));
    const one = prepareCompositionForSave(note(first, "uno"));
    const a = here.sync.save(ALBUM, one);
    await settle();
    const b = here.sync.save(ALBUM, prepareCompositionForSave(note(one, "dos")));
    await settle();
    expect(cloud.log.filter((line) => line === "POST /rest/v1/scrapbook_elements")).toHaveLength(2);
    release();
    await Promise.all([a, b]);
    expect(cloud.texts()).toEqual(["dos", "primera", "uno"]);
    expect(here.sync.getState(ALBUM).phase).toBe("guardado");
  });
});

describe("guardado a medias", () => {
  const stages: Array<[string, (method: string, path: string) => boolean, Fault]> = [
    ["antes de los elementos", (method, path) => method === "POST" && path.endsWith("scrapbook_elements"), "red"],
    ["con los elementos escritos pero sin respuesta", (method, path) => method === "POST" && path.endsWith("scrapbook_elements"), "sin-respuesta"],
    ["al borrar los quitados", (method, path) => method === "DELETE" && path.endsWith("scrapbook_elements"), "red"],
    ["al marcar la página", (method, path) => method === "PATCH" && path.endsWith("scrapbook_pages"), "red"],
    ["guardado completo con la respuesta perdida", (method, path) => method === "PATCH" && path.endsWith("scrapbook_pages"), "sin-respuesta"],
  ];
  it.each(stages)("corte %s: al reabrir está todo y no parece un conflicto", async (_name, when, fault) => {
    const { cloud, here, first } = await started();
    cloud.fail(fault, when, 1);
    const edited = prepareCompositionForSave(removeElement(note(note(first, "segunda"), "tercera"), first.elements[0].id));
    expect(await here.sync.save(ALBUM, edited)).toMatchObject({ persisted: false, copied: true });
    const next = here.visit();
    const opened = await next.open(ALBUM);
    expect(opened.conflict).toBeNull();
    expect(contents(opened.composition)).toEqual(["segunda", "tercera"]);
    next.start();
    await settle();
    expect(cloud.texts()).toEqual(["segunda", "tercera"]);
    expect(next.getState(ALBUM).phase).toBe("guardado");
  });

  it.each(stages.filter(([name]) => name !== "al borrar los quitados"))("primer guardado de un álbum, corte %s", async (_name, when, fault) => {
    const cloud = fakeCloud();
    const here = device(cloud);
    const { composition } = await here.sync.open(ALBUM);
    cloud.fail(fault, when, 1);
    await here.sync.save(ALBUM, prepareCompositionForSave(note(composition, "nueva")));
    const next = here.visit();
    const opened = await next.open(ALBUM);
    expect(opened.conflict).toBeNull();
    expect(contents(opened.composition)).toEqual(["nueva"]);
    next.start();
    await settle();
    expect(cloud.texts()).toEqual(["nueva"]);
    expect(cloud.db.pages).toHaveLength(1);
  });

  it("respuesta perdida y el usuario sigue escribiendo: lo nuevo se sube encima de lo propio", async () => {
    const { cloud, here, first } = await started();
    cloud.fail("sin-respuesta", (method, path) => method === "PATCH" && path.endsWith("scrapbook_pages"), 1);
    const lost = prepareCompositionForSave(note(first, "llegó"));
    await here.sync.save(ALBUM, lost);
    expect(await here.sync.save(ALBUM, prepareCompositionForSave(note(lost, "después")))).toMatchObject({ persisted: true });
    expect(cloud.texts()).toEqual(["después", "llegó", "primera"]);
  });
});

describe("otro dispositivo", () => {
  async function conflicted() {
    const { cloud, here, first } = await started();
    const other = device(cloud);
    const theirs = (await other.sync.open(ALBUM)).composition;
    await other.sync.save(ALBUM, prepareCompositionForSave(note(theirs, "de la tablet")));
    return { cloud, here, first };
  }

  it("guardar no pisa nada: pregunta y la nube queda intacta", async () => {
    const { cloud, here, first } = await conflicted();
    expect(await here.sync.save(ALBUM, prepareCompositionForSave(note(first, "del móvil")))).toMatchObject({ persisted: false, copied: true });
    expect(cloud.texts()).toEqual(["de la tablet", "primera"]);
    const { phase, conflict } = here.sync.getState(ALBUM);
    expect(phase).toBe("conflicto");
    expect(contents(conflict!.local)).toEqual(["del móvil", "primera"]);
    expect(contents(conflict!.remote)).toEqual(["de la tablet", "primera"]);
    // Sigue ahí al reabrir, aunque se deje para más tarde, y no se reintenta en bucle.
    const next = here.visit();
    next.start();
    await vi.advanceTimersByTimeAsync(600_000);
    expect((await next.open(ALBUM)).conflict).not.toBeNull();
    expect(cloud.texts()).toEqual(["de la tablet", "primera"]);
  });

  it("conservar lo del dispositivo lo sube; conservar la nube descarta la copia", async () => {
    const mine = await conflicted();
    await mine.here.sync.save(ALBUM, prepareCompositionForSave(note(mine.first, "del móvil")));
    await mine.here.sync.resolveConflict(ALBUM, "dispositivo");
    await settle();
    expect(mine.cloud.texts()).toEqual(["del móvil", "primera"]);

    const theirs = await conflicted();
    await theirs.here.sync.save(ALBUM, prepareCompositionForSave(note(theirs.first, "del móvil")));
    const chosen = await theirs.here.sync.resolveConflict(ALBUM, "nube");
    expect(contents(chosen)).toEqual(["de la tablet", "primera"]);
    expect(theirs.cloud.texts()).toEqual(["de la tablet", "primera"]);
    expect(theirs.here.backend.records.size).toBe(0);
  });

  it("un borrador nunca enviado también pregunta, y elegirlo no lo publica", async () => {
    const { cloud, here, first } = await conflicted();
    here.sync.stage(ALBUM, note(first, "borrador"));
    here.sync.flushSync();
    const next = here.visit();
    expect((await next.open(ALBUM)).conflict).not.toBeNull();
    await next.resolveConflict(ALBUM, "dispositivo");
    await settle();
    expect(next.getState(ALBUM).phase).toBe("sin-guardar");
    expect(cloud.texts()).toEqual(["de la tablet", "primera"]);
  });

  it("el reloj del móvil adelantado un año no decide nada", async () => {
    const { cloud, here, first } = await conflicted();
    vi.setSystemTime(Date.now() + 365 * 86_400_000);
    here.sync.stage(ALBUM, { ...note(first, "del futuro"), updatedAt: "2030-01-01T00:00:00.000Z" });
    here.sync.flushSync();
    expect((await here.visit().open(ALBUM)).conflict).not.toBeNull();
    expect(cloud.texts()).toEqual(["de la tablet", "primera"]);
  });

  it("si cambia justo antes de marcar la página, no se da por guardado", async () => {
    const { cloud, here, first } = await started();
    const release = cloud.hold((method, path) => method === "PATCH" && path.endsWith("scrapbook_pages"));
    const saving = here.sync.save(ALBUM, prepareCompositionForSave(note(first, "del móvil")));
    await settle();
    cloud.db.pages[0].updated_at = "2026-12-30T12:00:00+00:00";
    release();
    expect(await saving).toMatchObject({ persisted: false, copied: true });
    expect(here.sync.getState(ALBUM).phase).toBe("conflicto");
  });
});

describe("errores", () => {
  it.each([
    [401, "sesión", true],
    [403, "permiso", false],
  ])("un %i se explica y no se reintenta en bucle", async (status, word, needsLogin) => {
    const { cloud, here, first } = await started();
    here.sync.start();
    await settle();
    cloud.fail(status as number, (method) => method === "POST");
    await here.sync.save(ALBUM, prepareCompositionForSave(note(first, "no pasa")));
    const requests = cloud.log.length;
    await vi.advanceTimersByTimeAsync(3_600_000);
    await here.sync.flushQueue();
    expect(cloud.log).toHaveLength(requests);
    expect(here.sync.getState(ALBUM)).toMatchObject({ phase: "error", copied: true, needsLogin });
    expect(here.sync.getState(ALBUM).message).toContain(word);
    cloud.heal();
    if (needsLogin) here.sync.sessionRenewed();
    else await here.sync.retry(ALBUM);
    await settle();
    expect(cloud.texts()).toEqual(["no pasa", "primera"]);
  });

  it("si no cabe en ningún sitio lo dice, lo mantiene en memoria y avisa al salir", async () => {
    const { cloud, here, first } = await started();
    here.backend.broken = true;
    here.storage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    cloud.fail("red");
    const result = await here.sync.save(ALBUM, prepareCompositionForSave(note(first, "solo en memoria")));
    expect(result).toMatchObject({ persisted: false, copied: false });
    expect(here.sync.getState(ALBUM)).toMatchObject({ phase: "pendiente", copied: false, copyFailed: true });
    here.sync.flushSync();
    expect(here.sync.hasUnsafeChanges()).toBe(true);
    // Salir y volver a entrar en el álbum sin cerrar la app.
    expect(contents((await here.sync.open(ALBUM)).composition)).toEqual(["primera", "solo en memoria"]);
    cloud.heal();
    await here.sync.retry(ALBUM);
    expect(cloud.texts()).toEqual(["primera", "solo en memoria"]);
    expect(here.sync.hasUnsafeChanges()).toBe(false);
  });
});

describe("fotos", () => {
  const withPhoto = (composition: ScrapbookComposition, assetId: string) => {
    const photo = createPhotoElement(composition, { src: PHOTO, naturalWidth: 10, naturalHeight: 10, asset: { assetId, inline: true, width: 10, height: 10 } });
    return { photo, composition: addElement(composition, photo) };
  };
  const A = "bbbbbbbb-0000-4000-8000-00000000000a";
  const B = "bbbbbbbb-0000-4000-8000-00000000000b";

  it("tres intentos, incluso tras reabrir la app, dejan un archivo y una fila", async () => {
    const { cloud, here, first } = await started();
    const cut = (method: string, path: string) => method === "POST" && path.endsWith("scrapbook_elements");
    cloud.fail("red", cut);
    await here.sync.save(ALBUM, prepareCompositionForSave(withPhoto(first, A).composition));
    await here.sync.retry(ALBUM);
    const next = here.visit();
    await next.open(ALBUM);
    await next.retry(ALBUM);
    expect(Array.from(cloud.db.files.values())).toEqual([1]);
    cloud.heal();
    await next.retry(ALBUM);
    expect(cloud.db.files.size).toBe(1);
    expect(cloud.db.assets).toHaveLength(1);
    const row = cloud.db.elements.find((item) => item.element_type === "photo")!;
    expect(row.src).toBe(`storage://scrapbook-media/${ALBUM}/ana/${A}.webp`);
  });

  it("si se pierde la respuesta de la subida, se repite en el mismo archivo", async () => {
    const { cloud, here, first } = await started();
    cloud.fail("sin-respuesta", (method, path) => method === "POST" && path.includes("/object/scrapbook-media/"), 1);
    await here.sync.save(ALBUM, prepareCompositionForSave(withPhoto(first, A).composition));
    await here.sync.retry(ALBUM);
    expect(cloud.db.files.size).toBe(1);
    expect(cloud.db.assets).toHaveLength(1);
  });

  it("cambiar la foto de un elemento usa un archivo nuevo; duplicarla no", async () => {
    const { cloud, here, first } = await started();
    const { photo, composition } = withPhoto(first, A);
    await here.sync.save(ALBUM, prepareCompositionForSave(composition));
    const replaced = replacePhoto(here.sync.current(ALBUM)!, photo.id, { src: PHOTO, asset: { assetId: B, inline: true } });
    const copy = { ...replaced.elements.find((element) => element.id === photo.id)!, id: "cccccccc-0000-4000-8000-000000000001" };
    await here.sync.save(ALBUM, prepareCompositionForSave(addElement(replaced, copy)));
    expect(Array.from(cloud.db.files.keys()).map((path) => path.split("/").pop())).toEqual([`${A}.webp`, `${B}.webp`]);
    expect(cloud.db.elements.filter((row) => String(row.src).endsWith(`${B}.webp`))).toHaveLength(2);
  });
});

describe("copias antiguas", () => {
  const legacyWith = (composition: ScrapbookComposition) => {
    const items = new Map([[ALBUM, composition]]);
    return { items, legacy: { get: (id: string) => items.get(id) ?? null, remove: (id: string) => void items.delete(id) } };
  };

  it("si difiere de la nube pregunta; si es igual se retira sin molestar", async () => {
    const { cloud, first } = await started();
    const different = legacyWith({ ...note(first, "copia vieja"), updatedAt: "2040-01-01T00:00:00.000Z" });
    const here = device(cloud, { legacy: different.legacy });
    const opened = await here.sync.open(ALBUM);
    expect(opened.conflict).toMatchObject({ oldCopy: true });
    expect(contents(opened.conflict!.local)).toEqual(["copia vieja", "primera"]);
    expect(different.items.size).toBe(0);
    expect(here.backend.records.size).toBe(1);
    expect(cloud.texts()).toEqual(["primera"]);

    const same = legacyWith({ ...first, updatedAt: "2020-01-01T00:00:00.000Z" });
    const other = device(cloud, { legacy: same.legacy });
    expect(await other.sync.open(ALBUM)).toMatchObject({ conflict: null, recovered: false });
    expect(other.backend.records.size).toBe(0);
  });

  it("si no se puede migrar, la copia antigua no se borra", async () => {
    const { cloud, first } = await started();
    const old = legacyWith(note(first, "copia vieja"));
    const here = device(cloud, { legacy: old.legacy });
    here.backend.broken = true;
    here.storage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    await here.sync.open(ALBUM);
    expect(old.items.size).toBe(1);
  });
});

describe("personas, borrados y modo local", () => {
  it("otra persona del mismo navegador no ve el borrador, y su dueña lo recupera", async () => {
    const { here, first } = await started();
    here.sync.stage(ALBUM, note(first, "privado de ana"));
    here.sync.stop();
    const luis = here.visit({ owner: "luis" });
    expect(contents((await luis.open(ALBUM)).composition)).toEqual(["primera"]);
    expect(contents((await here.visit().open(ALBUM)).composition)).toEqual(["primera", "privado de ana"]);
  });

  it("borrar el álbum o la cuenta elimina los borradores y no reaparecen", async () => {
    const { here, first } = await started();
    here.sync.stage(ALBUM, note(first, "x"));
    await settle();
    await here.sync.forget(ALBUM);
    here.sync.flushSync();
    await settle();
    expect(here.backend.records.size + here.storage.data.size).toBe(0);

    const again = here.visit();
    again.stage(ALBUM, note(first, "y"));
    await settle();
    await again.forgetAll();
    again.stop();
    await settle();
    expect(here.backend.records.size + here.storage.data.size).toBe(0);
  });

  it("sin Supabase solo dice guardado si ha quedado en el navegador", async () => {
    const backend = memoryBackend();
    const storage = listableStorage(200);
    const local = () => {
      const drafts = createDraftStore({ backend, storage });
      return createCompositionSync({ owner: "local", drafts, target: createLocalTarget(drafts, storage), now: () => Date.now() });
    };
    // No cabe en localStorage: va a IndexedDB.
    const sync = local();
    const { composition } = await sync.open("new-1");
    expect(await sync.save("new-1", prepareCompositionForSave(note(composition, "local")))).toMatchObject({ persisted: true });
    expect(contents((await local().open("new-1")).composition)).toEqual(["local"]);
    // Tampoco cabe ahí: no está guardado y se dice.
    backend.broken = true;
    const full = local();
    const opened = await full.open("new-2");
    expect(await full.save("new-2", prepareCompositionForSave(note(opened.composition, "nada")))).toMatchObject({ persisted: false, copied: false });
    expect(full.getState("new-2")).toMatchObject({ phase: "error", copyFailed: true });
  });
});

describe("huella", () => {
  it("ignora fecha, zoom y firma de las fotos, y detecta cambios de verdad", () => {
    const base = note(createEmptyComposition(), "hola");
    const same = { ...base, updatedAt: "2030-01-01T00:00:00.000Z", pageId: "p", canvas: { ...base.canvas, zoom: 2 } };
    expect(compositionFingerprint(same)).toBe(compositionFingerprint(base));
    expect(compositionFingerprint(updateText(base, base.elements[0].id, "hola!"))).not.toBe(compositionFingerprint(base));
  });
});

describe("dos pestañas y copias incompletas", () => {
  it("dos pestañas escriben sin guardar y se cierran: vuelven las dos ediciones, una por visita", async () => {
    const { here } = await started();
    const [a, b] = [here.visit(), here.visit()];
    const fromA = (await a.open(ALBUM)).composition;
    const fromB = (await b.open(ALBUM)).composition;
    a.stage(ALBUM, note(fromA, "en la pestaña a"));
    b.stage(ALBUM, note(fromB, "en la pestaña b"));
    await settle();
    const seen: string[] = [];
    for (let visit = 0; visit < 2; visit += 1) {
      const next = here.visit();
      const { composition, recovered } = await next.open(ALBUM);
      expect(recovered).toBe(true);
      seen.push(...contents(composition));
      await next.discard(ALBUM);
    }
    expect(seen).toEqual(expect.arrayContaining(["en la pestaña a", "en la pestaña b"]));
    expect((await here.visit().open(ALBUM)).recovered).toBe(false);
  });

  it("si a lo pendiente le falta una foto no se sube solo", async () => {
    const { cloud, here, first } = await started();
    cloud.fail("red");
    const photo = createPhotoElement(first, { src: PHOTO, naturalWidth: 10, naturalHeight: 10, asset: { inline: true, width: 10, height: 10 } });
    await here.sync.save(ALBUM, addElement(first, photo));
    here.backend.photos.clear();
    cloud.heal();
    const next = here.visit();
    next.start();
    await settle();
    await next.open(ALBUM);
    await settle();
    expect(next.getState(ALBUM)).toMatchObject({ phase: "sin-guardar", missingPhotos: 1 });
    expect(cloud.db.elements).toHaveLength(1);
    next.stop();
  });

  it("tras quedarse con la nube, volver a lo subido antes desde aquí cuenta como cambio", async () => {
    const { cloud, here, first } = await started();
    const mine = prepareCompositionForSave(note(first, "mía"));
    await here.sync.save(ALBUM, mine);
    const other = device(cloud);
    await other.sync.save(ALBUM, prepareCompositionForSave(note((await other.sync.open(ALBUM)).composition, "de otro")));
    await here.sync.save(ALBUM, note(mine, "choca"));
    await here.sync.resolveConflict(ALBUM, "nube");
    here.sync.stage(ALBUM, mine);
    expect(here.sync.getState(ALBUM).phase).toBe("sin-guardar");
  });

  it("un invitado no puede borrar el álbum, y se le dice en vez de darlo por borrado", async () => {
    const { here } = await started();
    await expect(here.repository.deleteScrapbook(ALBUM)).rejects.toMatchObject({ status: 403 });
  });
});

describe("cambios de sesión e identidad", () => {
  it("escribir antes de leer lo guardado no lo pisa ni lo esconde", async () => {
    const { here, first } = await started();
    here.sync.stage(ALBUM, note(first, "guardada ayer"));
    await settle();
    const next = here.visit();
    next.stage(ALBUM, note(first, "a destiempo"));
    await settle();
    expect(contents((await next.open(ALBUM)).composition)).toContain("a destiempo");
    await next.discard(ALBUM);
    const { composition, recovered } = await next.open(ALBUM);
    expect(recovered).toBe(true);
    expect(contents(composition)).toContain("guardada ayer");
  });

  it("lo bloqueado por la sesión caducada se sube solo al volver a entrar", async () => {
    const { cloud, here, first } = await started();
    here.sync.start();
    cloud.fail(401);
    expect(await here.sync.save(ALBUM, note(first, "en cola"))).toMatchObject({ persisted: false });
    expect(here.sync.getState(ALBUM).needsLogin).toBe(true);
    here.sync.stop();
    cloud.heal();
    here.sync.start();
    await settle();
    expect(cloud.texts()).toContain("en cola");
    expect(here.sync.getState(ALBUM).phase).toBe("guardado");
    here.sync.stop();
  });

  it("un 401 de la sesión anterior que llega después de entrar no bloquea la nueva", async () => {
    const { cloud, here, first } = await started();
    here.sync.start();
    cloud.fail(401, () => true, 1);
    const release = cloud.hold((_method, path) => path.endsWith("scrapbook_pages"));
    const saving = here.sync.save(ALBUM, note(first, "a caballo"));
    await vi.advanceTimersByTimeAsync(50);
    here.sync.stop();
    here.sync.start();
    release();
    await saving;
    expect(cloud.texts()).toContain("a caballo");
    here.sync.stop();
  });
});
