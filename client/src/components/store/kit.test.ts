import { describe, expect, it } from "vitest";
import { addToKit, kitCount, kitTotal, packCountLabel, removeFromKit, type Kit } from "./kit";
import { PACKS } from "./packs";

const kitOf = (...ids: Parameters<typeof addToKit>[1][]) => ids.reduce<Kit>(addToKit, []);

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

  it("concuerda en número", () => {
    expect([packCountLabel(1), packCountLabel(2)]).toEqual(["1 pack", "2 packs"]);
  });

  it("mantiene los precios y que todos los packs lleven pegatina", () => {
    expect(Object.values(PACKS).map((pack) => [pack.name, pack.price])).toEqual([
      ["Pack Pegatinas", 12], ["Pack Viaje", 24], ["Pack Vuelta a casa", 26], ["Pack Celebración", 30], ["Pack Pieza de ciudad", 58], ["Pack Memento Mundi", 84],
    ]);
    expect(Object.values(PACKS).every((pack) => pack.items.includes("sticker"))).toBe(true);
  });
});
