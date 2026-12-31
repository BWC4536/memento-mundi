import { describe, expect, it } from "vitest";
import { addElement, createEmptyComposition, createPhotoElement, createTextElement, type ScrapbookComposition } from "./composition";
import { CACHE_KEY_PREFIX, continues, createDraftStore, draftStorageKey, type DraftRecord } from "./draft-store";
import { listableStorage, memoryBackend } from "./draft-store.fixtures";

const PHOTO = `data:image/webp;base64,${"A".repeat(4000)}`;

const withPhoto = (text: string): ScrapbookComposition => {
  let composition = createEmptyComposition();
  composition = addElement(composition, createPhotoElement(composition, { src: PHOTO, naturalWidth: 10, naturalHeight: 10, asset: { assetId: "foto-1", inline: true, width: 10, height: 10 } }));
  return addElement(composition, createTextElement(composition, { content: text }));
};
const record = (seq: number, draft: ScrapbookComposition, owner = "ana"): DraftRecord => ({ owner, scrapbookId: "sb", seq, rev: `t:${seq}`, base: "v1", queued: null, draft, attempts: [] });
const text = (found: { record: DraftRecord } | null) => found?.record.draft?.elements.find((element) => element.type === "text")?.content;
const photo = (found: { record: DraftRecord } | null) => found?.record.draft?.elements.find((element) => element.asset?.assetId === "foto-1");

describe("borradores en el dispositivo", () => {
  it("guarda las fotos aparte y una sola vez, y las devuelve completas", async () => {
    const backend = memoryBackend();
    const store = createDraftStore({ backend, storage: listableStorage() });
    const composition = withPhoto("uno");
    expect(await store.put(record(1, composition))).toBe(true);
    expect(await store.put(record(2, { ...composition }))).toBe(true);
    expect(backend.photoWrites).toBe(1);
    expect(JSON.stringify(Array.from(backend.records.values()))).not.toContain("data:image");
    const found = await store.get("ana", "sb");
    expect(photo(found)?.src).toBe(PHOTO);
    expect(found?.missingPhotos).toBe(0);
  });

  it("al cerrar deja una copia ligera síncrona que gana por ser posterior", async () => {
    const backend = memoryBackend();
    // Solo cabe una copia sin la foto dentro.
    const storage = listableStorage(3000);
    const store = createDraftStore({ backend, storage });
    const composition = withPhoto("uno");
    await store.put(record(1, composition));
    const later = { ...composition, elements: composition.elements.map((element) => (element.type === "text" ? { ...element, content: "última letra" } : element)) };
    expect(store.putSync(record(2, later))).toBe(true);
    const reopened = createDraftStore({ backend, storage });
    const found = await reopened.get("ana", "sb");
    expect(text(found)).toBe("última letra");
    expect(photo(found)?.src).toBe(PHOTO);
    // Una vez en IndexedDB, la copia de cierre sobra.
    await store.put(record(3, later));
    expect(storage.data.size).toBe(0);
  });

  it("sin IndexedDB usa localStorage, y solo dice que hay copia si la hay", async () => {
    const backend = memoryBackend();
    backend.broken = true;
    const storage = listableStorage();
    expect(await createDraftStore({ backend, storage }).put(record(1, withPhoto("uno")))).toBe(true);
    expect(photo(await createDraftStore({ backend, storage }).get("ana", "sb"))?.src).toBe(PHOTO);
    const full = createDraftStore({ backend, storage: listableStorage(100) });
    expect(await full.put(record(1, withPhoto("uno")))).toBe(false);
    expect(full.putSync(record(1, withPhoto("uno")))).toBe(false);
  });

  it("si falta espacio, sacrifica antes las copias de lectura", () => {
    const storage = listableStorage(3000);
    storage.setItem(`${CACHE_KEY_PREFIX}ana:otro`, "x".repeat(2900));
    const composition = createEmptyComposition();
    expect(createDraftStore({ backend: null, storage }).putSync(record(1, addElement(composition, createTextElement(composition, { content: "nota" }))))).toBe(true);
    expect(Array.from(storage.data.keys())).toEqual([draftStorageKey("ana", "sb")]);
  });

  it("una foto que no llegó a copiarse deja su hueco y no tira el resto", async () => {
    const storage = listableStorage();
    const light = record(2, withPhoto("texto"));
    light.draft!.elements[0].src = "borrador-foto:foto-1";
    storage.setItem(draftStorageKey("ana", "sb"), JSON.stringify(light));
    const found = await createDraftStore({ backend: memoryBackend(), storage }).get("ana", "sb");
    expect(found?.missingPhotos).toBe(1);
    expect(text(found)).toBe("texto");
    expect(found?.record.draft?.elements[0]).toMatchObject({ type: "frame" });
  });

  it("cada persona ve solo lo suyo y se puede borrar por álbum o por persona", async () => {
    const backend = memoryBackend();
    const storage = listableStorage();
    const store = createDraftStore({ backend, storage });
    await store.put(record(1, withPhoto("de ana")));
    store.putSync(record(2, withPhoto("de luis"), "luis"));
    expect(await store.list("ana")).toEqual(["sb"]);
    expect(await store.get("eva", "sb")).toBeNull();
    expect(text(await store.get("luis", "sb"))).toBe("de luis");
    await store.removeOwner("ana");
    expect(await store.get("ana", "sb")).toBeNull();
    expect(text(await store.get("luis", "sb"))).toBe("de luis");
    await store.removeAlbum("sb");
    expect(await store.list("luis")).toEqual([]);
  });

  it.each([["con IndexedDB", false], ["solo con localStorage", true]])("dos pestañas con el mismo álbum no se pisan (%s)", async (_name, broken) => {
    const backend = memoryBackend();
    backend.broken = broken;
    const storage = listableStorage();
    const [a, b] = [createDraftStore({ backend, storage }), createDraftStore({ backend, storage })];
    await a.put({ ...record(5, withPhoto("de a")), rev: "a:5" });
    await b.put({ ...record(3, withPhoto("de b")), rev: "b:3" });
    b.putSync({ ...record(4, withPhoto("de b, más")), rev: "b:4" });
    expect(await a.list("ana")).toEqual(["sb"]);
    const next = createDraftStore({ backend, storage });
    const first = await next.get("ana", "sb");
    expect(text(first)).toBe("de a");
    await next.remove("ana", "sb", (rev) => continues({ rev: "c:6", parent: first!.record.rev }, rev));
    const second = await next.get("ana", "sb");
    expect(text(second)).toBe("de b, más");
    expect(photo(second)?.src).toBe(PHOTO);
    // La copia síncrona era de la misma edición que la anterior: al quitarla no reaparece la vieja.
    await next.remove("ana", "sb", (rev) => continues({ rev: "c:7", parent: second!.record.rev }, rev));
    expect(await next.get("ana", "sb")).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it("quien continúa un borrador recuperado escribe en el mismo sitio y no deja la versión vieja", async () => {
    const backend = memoryBackend();
    const storage = listableStorage();
    await createDraftStore({ backend, storage }).put({ ...record(1, withPhoto("uno")), rev: "a:1" });
    const next = createDraftStore({ backend, storage });
    await next.get("ana", "sb");
    await next.put({ ...record(2, withPhoto("dos")), rev: "b:2", parent: "a:1" });
    expect(backend.records.size).toBe(1);
    expect(backend.photoWrites).toBe(1);
    expect(text(await next.get("ana", "sb"))).toBe("dos");
  });

  it("no borra la copia que ha dejado otra pestaña", async () => {
    const store = createDraftStore({ backend: memoryBackend(), storage: listableStorage() });
    await store.put({ ...record(1, withPhoto("de otra pestaña")), rev: "otra:1" });
    await store.remove("ana", "sb", (rev) => rev.startsWith("esta:"));
    expect(text(await store.get("ana", "sb"))).toBe("de otra pestaña");
  });
});
