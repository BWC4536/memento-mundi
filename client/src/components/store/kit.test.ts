import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { OBJECT_IDS, PACK_IDS, PACKS, packsWith } from "./catalog";
import { addToKit, kitCount, kitTotal, packCountLabel, parseKit, removeFromKit, type Kit } from "./kit";
import { degreesOf, frameOf } from "./spin";
import { WALL_OPENING } from "./WallPiece";

const kitOf = (...ids: Parameters<typeof addToKit>[1][]) => ids.reduce<Kit>(addToKit, []);
const shopFolder = path.resolve(import.meta.dirname, "../../../public/tienda");

describe("kit de la tienda", () => {
  it("agrupa los repetidos con su cantidad y respeta el orden en que se añadieron", () => {
    expect(kitOf("sticker", "mundi", "sticker")).toEqual([{ id: "sticker", quantity: 2 }, { id: "mundi", quantity: 1 }]);
  });

  it("suma unidades y total contando los repetidos", () => {
    const kit = kitOf("sticker", "mundi", "sticker");
    expect(kitCount(kit)).toBe(3);
    expect(kitTotal(kit)).toBe(108);
    expect(kitTotal([])).toBe(0);
  });

  it("quita de una en una y borra la línea con la última, sin tocar las demás", () => {
    const kit = kitOf("duo", "duo", "home");
    const once = removeFromKit(kit, "duo");
    expect(once).toEqual([{ id: "duo", quantity: 1 }, { id: "home", quantity: 1 }]);
    expect(removeFromKit(once, "duo")).toEqual([{ id: "home", quantity: 1 }]);
    expect(removeFromKit(once, "wall")).toEqual(once);
  });

  it("recupera el kit guardado y descarta lo que no vale", () => {
    const kit = kitOf("duo", "duo", "home");
    expect(parseKit(JSON.stringify(kit))).toEqual(kit);
    expect(parseKit('[{"id":"duo","quantity":1},{"id":"duo","quantity":4},{"id":"viejo","quantity":1},{"id":"home","quantity":-2},null]')).toEqual([{ id: "duo", quantity: 1 }]);
    expect([parseKit(null), parseKit("{"), parseKit('"x"')]).toEqual([[], [], []]);
  });

  it("concuerda en número", () => {
    expect([packCountLabel(1), packCountLabel(2)]).toEqual(["1 pack", "2 packs"]);
  });
});

describe("catálogo", () => {
  it("mantiene los precios y que todos los packs lleven pegatina", () => {
    expect(PACK_IDS.map((id) => [PACKS[id].name, PACKS[id].price])).toEqual([
      ["Pack Pegatinas", 12], ["Pack Viaje", 24], ["Pack Vuelta a casa", 26], ["Pack Celebración", 30], ["Pack Pieza de ciudad", 58], ["Pack Memento Mundi", 84],
    ]);
    expect(packsWith("pegatina")).toHaveLength(6);
    expect(packsWith("cuadro")).toEqual(["wall", "mundi"]);
  });

  it("tiene todas sus imágenes y el hueco del cuadro coincide con la foto", () => {
    const files = [
      ...OBJECT_IDS.flatMap((id) => [`objetos/${id}.webp`, `giro/${id}.webp`]),
      ...PACK_IDS.map((id) => `packs/${id}.webp`), "packs/mundi-ancho.webp",
      "uso/pega.webp", "uso/escanea.webp", "uso/vuelve.webp", "pared.webp",
    ];
    expect(files.filter((file) => !existsSync(path.join(shopFolder, file)))).toEqual([]);
    expect(JSON.parse(readFileSync(path.join(shopFolder, "pared.json"), "utf8"))).toMatchObject(WALL_OPENING);
  });
});

describe("giro", () => {
  it("da la vuelta en los dos sentidos", () => {
    expect([frameOf(0), frameOf(23.6), frameOf(-1), frameOf(49), degreesOf(-1)]).toEqual([0, 0, 23, 1, 345]);
  });
});
