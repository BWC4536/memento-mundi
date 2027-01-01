/** Catálogo de la tienda: los cinco objetos y los seis packs que los combinan. */
export type ObjectId = "pegatina" | "llavero" | "iman" | "bola" | "cuadro";
export type PackId = "sticker" | "duo" | "home" | "festive" | "wall" | "mundi";

export type StoreObject = { id: ObjectId; name: string; the: string; line: string; color: string };
export type Pack = { id: PackId; name: string; description: string; price: number; color: string; items: readonly ObjectId[]; alt: string };

export const OBJECTS: Record<ObjectId, StoreObject> = {
  pegatina: { id: "pegatina", name: "Pegatina NFC + QR", the: "la pegatina", line: "Apoya el móvil en ella y se abre tu cuaderno digital.", color: "#fa9223" },
  llavero: { id: "llavero", name: "Llavero de destino", the: "el llavero", line: "Tu destino, siempre en la mochila.", color: "#e7d8c2" },
  iman: { id: "iman", name: "Imán de nevera", the: "el imán", line: "Convierte la nevera en tu pequeño atlas.", color: "#f2c5a0" },
  bola: { id: "bola", name: "Bola de Navidad", the: "la bola de Navidad", line: "Un viaje que vuelve cada diciembre.", color: "#cbd8d1" },
  cuadro: { id: "cuadro", name: "Cuadro pieza de ciudad", the: "el cuadro", line: "Una pieza de la ciudad que fue, para tu pared.", color: "#d9d1bd" },
};
export const OBJECT_IDS = Object.keys(OBJECTS) as ObjectId[];

export const PACKS: Record<PackId, Pack> = {
  sticker: { id: "sticker", name: "Pack Pegatinas", description: "Una pegatina NFC + QR para desbloquear tu scrapbook al instante.", price: 12, color: "#d8e2dc", items: ["pegatina"], alt: "Pegatina de Memento Mundi" },
  duo: { id: "duo", name: "Pack Viaje", description: "Pegatina y llavero, para que tu destino vaya siempre en tu mochila.", price: 24, color: "#e7d8c2", items: ["pegatina", "llavero"], alt: "Pegatina y llavero" },
  home: { id: "home", name: "Pack Vuelta a casa", description: "Pegatina e imán, para convertir la nevera en tu pequeño atlas.", price: 26, color: "#f2c5a0", items: ["pegatina", "iman"], alt: "Pegatina e imán de nevera" },
  festive: { id: "festive", name: "Pack Celebración", description: "Pegatina y bola de Navidad: un viaje que vuelve cada diciembre.", price: 30, color: "#d9d1bd", items: ["pegatina", "bola"], alt: "Pegatina y bola de Navidad" },
  wall: { id: "wall", name: "Pack Pieza de ciudad", description: "Pegatina, imán y cuadro de pared con una pieza de la ciudad que fue.", price: 58, color: "#cbd8d1", items: ["pegatina", "iman", "cuadro"], alt: "Pegatina, imán y cuadro de pared" },
  mundi: { id: "mundi", name: "Pack Memento Mundi", description: "La colección completa: pegatina, llavero, imán, bola y cuadro de ciudad.", price: 84, color: "#fa9223", items: ["pegatina", "llavero", "iman", "bola", "cuadro"], alt: "Pegatina, llavero, imán, bola de Navidad y cuadro" },
};
export const PACK_IDS = Object.keys(PACKS) as PackId[];

export const packsWith = (object: ObjectId) => PACK_IDS.filter((id) => PACKS[id].items.includes(object));
export const euros = (amount: number) => `${amount} €`;

export const objectSrc = (id: ObjectId) => `/tienda/objetos/${id}.webp`;
export const spinSrc = (id: ObjectId) => `/tienda/giro/${id}.webp`;
export const packSrc = (id: PackId, wide = false) => `/tienda/packs/${id}${wide ? "-ancho" : ""}.webp`;
export const packAnchor = (id: PackId) => `pack-${id}`;
