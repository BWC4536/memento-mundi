/**
 * Huella del contenido de una composición, para saber si dos versiones son
 * «la misma» sin mirar fechas: sirve para detectar un guardado que sí llegó
 * aunque se perdiera la respuesta, y para no preguntar por copias iguales.
 *
 * Ignora lo que cambia sin que el usuario haga nada: fecha, id de página, zoom
 * y URL firmada de las fotos (cada foto se identifica por su archivo).
 */
import { createElementId, sortByZ, type CanvasElement, type ScrapbookComposition } from "./composition";

export const isInlineSrc = (src: string | undefined): src is string => !!src && /^(data|blob):/i.test(src);

/** La foto aún hay que subirla: sigue embebida y no consta como subida. */
export const needsUpload = (element: CanvasElement) => isInlineSrc(element.src) && !(element.asset?.storagePath && element.asset.inline === false);

/** Da a cada foto sin subir un identificador fijo: reintentar usa siempre el mismo archivo. */
export function ensureAssetIds(composition: ScrapbookComposition): ScrapbookComposition {
  if (!composition.elements.some((element) => needsUpload(element) && !element.asset?.assetId)) return composition;
  return {
    ...composition,
    elements: composition.elements.map((element) => (needsUpload(element) && !element.asset?.assetId ? { ...element, asset: { ...element.asset, assetId: createElementId() } } : element)),
  };
}

const fileId = (path: string) => path.split("/").pop()!.replace(/\.[^.]+$/, "");

function photoKey(element: CanvasElement) {
  if (!element.src && !element.asset?.storagePath) return undefined;
  if (needsUpload(element)) return element.asset?.assetId ?? element.src;
  return element.asset?.storagePath ? fileId(element.asset.storagePath) : element.src;
}

/** JSON con claves ordenadas, sin vacíos y con los decimales redondeados (la base puede variar el último dígito). */
function stable(value: unknown): unknown {
  if (typeof value === "number") return Math.round(value * 100) / 100;
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined && item !== null)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([key, item]) => [key, stable(item)]),
    );
  }
  return value;
}

/** Hash de 53 bits (cyrb53) + longitud: evita guardar el texto entero de cada intento. */
function hash(text: string) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${text.length.toString(36)}-${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}`;
}

export function compositionFingerprint(composition: ScrapbookComposition) {
  const { width, height, background, texture, frame, formatId, backgroundImage } = composition.canvas;
  const elements = sortByZ(composition.elements).map((element, index) => {
    const { asset: _asset, src: _src, z: _z, locked, visible, filter, metadata, ...rest } = element;
    return {
      ...rest,
      order: index,
      photo: photoKey(element),
      locked: locked === true,
      visible: visible !== false,
      filter: filter ?? "original",
      metadata: metadata && Object.keys(metadata).length ? metadata : undefined,
    };
  });
  const canvas = { width, height, background, texture: texture ?? "none", frame: frame ?? "none", formatId, backgroundImage };
  return hash(JSON.stringify(stable({ canvas, elements })));
}
