/** Pestaña de archivador: la elegida es de papel naranja y descansa sobre la línea que separa el contenido. */
export const tabClass = (active: boolean) =>
  `min-h-11 min-w-0 flex-auto truncate rounded-t-xl border-2 border-b-0 px-1.5 text-base font-bold transition-colors focus-visible:!outline-ink focus-visible:!outline-offset-[-5px] sm:px-4 sm:text-[1.0625rem] ${active ? "border-ink bg-orange" : "border-transparent hover:bg-card"}`;
