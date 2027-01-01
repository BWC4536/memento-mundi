import { PACKS, type PackId } from "./catalog";

/** Una línea por pack, en el orden en que se añadió por primera vez. */
export type KitLine = { id: PackId; quantity: number };
export type Kit = readonly KitLine[];

export const addToKit = (kit: Kit, id: PackId): Kit =>
  kit.some((line) => line.id === id)
    ? kit.map((line) => (line.id === id ? { ...line, quantity: line.quantity + 1 } : line))
    : [...kit, { id, quantity: 1 }];

/** Quita una unidad; con la última desaparece la línea. */
export const removeFromKit = (kit: Kit, id: PackId): Kit =>
  kit.map((line) => (line.id === id ? { ...line, quantity: line.quantity - 1 } : line)).filter((line) => line.quantity > 0);

export const kitCount = (kit: Kit) => kit.reduce((sum, line) => sum + line.quantity, 0);
export const kitTotal = (kit: Kit) => kit.reduce((sum, line) => sum + line.quantity * PACKS[line.id].price, 0);
export const packCountLabel = (count: number) => `${count} ${count === 1 ? "pack" : "packs"}`;
