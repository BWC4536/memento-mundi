/** Qué se le dice al usuario sobre su guardado. Regla: nunca afirmar una copia que no existe. */
import type { ScrapbookComposition } from "./composition";
import type { SyncState } from "./composition-sync";

export type SyncNotice = {
  /** Dos o tres palabras, para la cabecera. */
  short: string;
  /** Explicación completa. Solo cuando hay algo que saber o hacer. */
  detail?: string;
  tone: "ok" | "pending" | "warn";
  action?: "reintentar" | "entrar" | "elegir";
};

const ONLY_HERE = "En este dispositivo no cabe una copia: lo que has escrito solo está en esta pantalla. No la cierres hasta que se guarde.";

export function describeSync(state: SyncState, mode: "cloud" | "local"): SyncNotice {
  const copy = state.copyFailed ? ONLY_HERE : state.copied ? "Hay una copia en este dispositivo." : "";
  const join = (...parts: Array<string | null | undefined | false>) => parts.filter(Boolean).join(" ");
  const unsaved = state.unsaved && "Además tienes cambios nuevos sin guardar.";
  const photos = state.missingPhotos > 0 && (state.missingPhotos === 1 ? "Una foto no llegó a copiarse: vuelve a ponerla en su marco." : `${state.missingPhotos} fotos no llegaron a copiarse: vuelve a ponerlas en su marco.`);

  switch (state.phase) {
    case "guardando":
      return { short: "Guardando…", tone: "pending", detail: state.copyFailed ? ONLY_HERE : undefined };
    case "conflicto":
      return { short: "Elige versión", tone: "warn", detail: join(state.message, copy), action: "elegir" };
    case "error":
      return { short: "No guardado", tone: "warn", detail: join(state.message, copy, unsaved), action: state.needsLogin ? "entrar" : "reintentar" };
    case "pendiente":
      return {
        short: "Pendiente de subir",
        tone: "warn",
        detail: join("Pendiente de subir.", state.message, state.copyFailed ? ONLY_HERE : state.copied && "Hay una copia en este dispositivo y se subirá sola cuando se pueda.", unsaved, photos),
        action: "reintentar",
      };
    case "sin-guardar":
      if (state.copyFailed) return { short: "Sin guardar", tone: "warn", detail: `Cambios sin guardar. ${ONLY_HERE}` };
      if (state.recovered) return { short: "Sin guardar", tone: "pending", detail: join("Hemos recuperado lo que no habías guardado. Pulsa Guardar para conservarlo", mode === "cloud" ? "en la nube." : "en el álbum.", photos) };
      return { short: state.hasCopy ? "Sin guardar · copia en este dispositivo" : "Sin guardar", tone: "pending" };
    default:
      return { short: !state.confirmed ? "Sin cambios" : mode === "cloud" ? "Cambios guardados" : "Guardado en este navegador", tone: "ok" };
  }
}

const texts = (composition: ScrapbookComposition) => composition.elements.map((element) => element.content?.trim()).filter((text): text is string => !!text);

/** Resumen de una versión y de lo que solo está en ella, para elegir sin adivinar. */
export function summarizeVersion(composition: ScrapbookComposition, other: ScrapbookComposition) {
  const photos = composition.elements.filter((element) => element.type === "photo").length;
  const notes = composition.elements.filter((element) => element.type === "text").length;
  const rest = composition.elements.length - photos - notes;
  const count = (value: number, one: string, many: string) => (value ? `${value} ${value === 1 ? one : many}` : null);
  const elsewhere = new Set(texts(other));
  return {
    counts: [count(notes, "texto", "textos"), count(photos, "foto", "fotos"), count(rest, "adorno", "adornos")].filter(Boolean).join(" · ") || "En blanco",
    onlyHere: texts(composition).filter((text) => !elsewhere.has(text)).slice(0, 2).map((text) => (text.length > 60 ? `${text.slice(0, 59)}…` : text)),
  };
}

/** Aviso para la vista previa de un álbum con algo pendiente. */
export function previewNote(state: SyncState): string | null {
  switch (state.phase) {
    case "guardado":
      return null;
    case "sin-guardar":
      return "Ves cambios que aún no has guardado. Pulsa Editar para guardarlos.";
    case "guardando":
      return "Guardando los últimos cambios…";
    case "conflicto":
      return "Este álbum tiene dos versiones. Pulsa Editar para elegir cuál conservar.";
    default:
      return state.unsaved ? "Hay cambios pendientes de subir y otros sin guardar. Pulsa Editar para revisarlos." : "Ves cambios pendientes de subir a la nube.";
  }
}
