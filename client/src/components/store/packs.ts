export type ProductKind = "sticker" | "keyring" | "magnet" | "ornament" | "wall";
export type PackId = "sticker" | "duo" | "home" | "festive" | "wall" | "mundi";
export type Pack = {
  id: PackId;
  name: string;
  description: string;
  /** Euros, con el envío incluido. */
  price: number;
  items: readonly ProductKind[];
};

export const PRODUCTS: Record<ProductKind, string> = {
  sticker: "Pegatina NFC + QR",
  keyring: "Llavero de destino",
  magnet: "Imán de nevera",
  ornament: "Bola de Navidad",
  wall: "Cuadro pieza de ciudad",
};

export const PACKS: Record<PackId, Pack> = {
  sticker: { id: "sticker", name: "Pack Pegatinas", description: "Una pegatina NFC + QR. Es lo único que hace falta para desbloquear un scrapbook.", price: 12, items: ["sticker"] },
  duo: { id: "duo", name: "Pack Viaje", description: "Pegatina y llavero, para llevar el destino en la mochila.", price: 24, items: ["sticker", "keyring"] },
  home: { id: "home", name: "Pack Vuelta a casa", description: "Pegatina e imán, para la puerta de la nevera.", price: 26, items: ["sticker", "magnet"] },
  festive: { id: "festive", name: "Pack Celebración", description: "Pegatina y bola de Navidad, para colgar el viaje en el árbol.", price: 30, items: ["sticker", "ornament"] },
  wall: { id: "wall", name: "Pack Pieza de ciudad", description: "Pegatina, imán y cuadro de pared.", price: 58, items: ["sticker", "magnet", "wall"] },
  mundi: { id: "mundi", name: "Pack Memento Mundi", description: "La colección completa: pegatina, llavero, imán, bola de Navidad y cuadro de ciudad.", price: 84, items: ["sticker", "keyring", "magnet", "ornament", "wall"] },
};

export const euros = (amount: number) => `${amount}\u00a0€`;
