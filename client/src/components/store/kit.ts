import { PACK_IDS, PACKS, type PackId } from "./catalog";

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

const KEY = "memento-mundi:kit";

/** Lee un kit guardado; descarta lo que no sea un pack de ahora con una cantidad válida. */
export function parseKit(saved: string | null): Kit {
  try {
    const lines: unknown = JSON.parse(saved ?? "[]");
    if (!Array.isArray(lines)) return [];
    return lines.flatMap((line: Partial<KitLine> | null, index) => {
      const valid = line && PACK_IDS.includes(line.id as PackId) && Number.isInteger(line.quantity) && line.quantity! > 0;
      const repeated = lines.findIndex((other) => other?.id === line?.id) < index;
      return valid && !repeated ? [{ id: line.id!, quantity: line.quantity! }] : [];
    });
  } catch {
    return [];
  }
}

/** El kit dura lo que la pestaña: aguanta recargar, entrar en la cuenta y pasear por la web. Sin almacenamiento, vive en memoria. */
export const loadKit = (): Kit => { try { return parseKit(sessionStorage.getItem(KEY)); } catch { return []; } };
export const saveKit = (kit: Kit) => { try { sessionStorage.setItem(KEY, JSON.stringify(kit)); } catch { /* navegación sin almacenamiento */ } };
