import { describe, expect, it } from "vitest";
import { addElement, createEmptyComposition, createPhotoElement, createTextElement, type ScrapbookComposition } from "./composition";
import { CACHE_KEY_PREFIX, createDraftStore, draftStorageKey, type DraftRecord } from "./draft-store";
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

  it("no borra la copia que ha dejado otra pestaña", async () => {
    const store = createDraftStore({ backend: memoryBackend(), storage: listableStorage() });
    await store.put({ ...record(1, withPhoto("de otra pestaña")), rev: "otra:1" });
    await store.remove("ana", "sb", (rev) => rev.startsWith("esta:"));
    expect(text(await store.get("ana", "sb"))).toBe("de otra pestaña");
  });
});
