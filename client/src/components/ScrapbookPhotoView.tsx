import { useMemo, useState } from "react";
import { ArrowLeft, Edit3, Maximize2 } from "lucide-react";
import { getContentBounds, type ScrapbookComposition } from "@/lib/composition";
import { formatDate, relativeDate } from "@/lib/scrapbook-library";
import type { Scrapbook } from "@/lib/scrapbooks";
import CompositionCanvas from "@/components/scrapbook/CompositionCanvas";
import CompositionViewer from "@/components/scrapbook/CompositionViewer";
import DownloadImageButton from "@/components/scrapbook/DownloadImageButton";
import ActionButton from "@/components/ui/ActionButton";
import Mascot from "@/components/ui/Mascot";

type Props = {
  scrapbook: Scrapbook;
  composition: ScrapbookComposition;
  /** Aviso si lo que se ve no está (todo) guardado. */
  note?: string | null;
  onBack: () => void;
  onEdit: () => void;
  onScan?: () => void;
  /** Abre directamente la pantalla completa (deep link ?fullscreen). */
  initialFullscreen?: boolean;
};

/** Lugar, fotos, personas y fechas contados como se dirían, sin etiquetas sueltas. */
function facts(scrapbook: Scrapbook, updatedAt: string | undefined) {
  const photos = scrapbook.photos === 0 ? "sin fotos" : scrapbook.photos === 1 ? "con 1 foto" : `con ${scrapbook.photos} fotos`;
  const people = scrapbook.invited === 0 ? "de momento solo tú" : `${scrapbook.invited + 1} personas`;
  const created = formatDate(scrapbook.createdAt);
  const edited = relativeDate(updatedAt);
  const dates = [created && `Creado el ${created}`, edited && `${created ? "editado" : "Editado"} ${edited}`].filter(Boolean).join(" y ");
  return `${scrapbook.location}, ${photos} y ${people}.${dates ? ` ${dates}.` : ""}`;
}

/**
 * Vista previa del scrapbook: el cuaderno abierto, con la composición completa guardada (no
 * solo la portada) y las acciones Editar, Ver y Descargar arriba.
 */
export default function ScrapbookPhotoView({ scrapbook, composition, note, onBack, onEdit, initialFullscreen = false }: Props) {
  const [fullscreen, setFullscreen] = useState(initialFullscreen);
  const bounds = useMemo(() => getContentBounds(composition), [composition]);
  // El cuaderno entero cabe en pantalla (también en formatos verticales).
  const width = `max(18rem, calc((100dvh - 19rem) * ${bounds.width / bounds.height}))`;

  return (
    <main className="min-h-screen overflow-x-hidden bg-cream pb-36">
      <div className="mx-auto flex max-w-6xl flex-col px-4 pt-20 sm:px-8 sm:pt-24 lg:px-12">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onBack} aria-label="Volver a tus scrapbooks" className="flex min-h-11 shrink-0 items-center gap-2 rounded-full text-base font-bold focus-visible:!outline-ink">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-ink bg-card">
              <ArrowLeft size={18} />
            </span>
            <span className="hidden md:inline">Scrapbooks</span>
          </button>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3" role="toolbar" aria-label="Acciones del scrapbook">
            <ActionButton onClick={onEdit} className="!gap-2 !px-4 sm:!px-6">
              <Edit3 size={17} aria-hidden="true" /> Editar
            </ActionButton>
            <ActionButton variant="secondary" onClick={() => setFullscreen(true)} aria-label="Ver a pantalla completa" title="Ver a pantalla completa" className="!gap-2 !px-3 sm:!px-5">
              {/* En pantallas anchas se lee «Ver a pantalla completa»; en el móvil, «Ver». */}
              <Maximize2 size={17} aria-hidden="true" />
              <span className="order-last -ml-1 hidden sm:inline">a pantalla completa</span> Ver
            </ActionButton>
            <DownloadImageButton
              composition={composition}
              title={scrapbook.title}
              className="flex h-12 min-w-11 items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-card px-3 text-[1.0625rem] font-bold hover:bg-white focus-visible:!outline-ink disabled:opacity-60 sm:px-5"
            />
          </div>
        </div>

        {note ? (
          <p role="status" className="mt-4 rounded-xl border-2 border-ink bg-[#f2c5a0] px-3 py-2 text-center text-[13px] font-bold">
            {note}
          </p>
        ) : null}

        {/* El cuaderno abierto: tapa verde, canto de las hojas, lomo en el centro y la cinta que marca la página. */}
        <section aria-label="Cuaderno" className="relative mx-auto mb-3 mt-6 w-full rounded-[0.9rem] border-2 border-ink bg-teal px-2.5 py-3.5 shadow-[8px_10px_0_rgba(11,33,48,.18)] sm:px-4 sm:py-5" style={{ maxWidth: width }}>
          <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-6 -translate-x-1/2 border-x-2 border-ink/40 bg-ink/20" />
          <div
            role="button"
            tabIndex={0}
            onClick={() => setFullscreen(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setFullscreen(true);
              }
            }}
            aria-label="Ver la composición a pantalla completa"
            className="relative block w-full cursor-zoom-in rounded-[0.35rem] bg-card text-left shadow-[-4px_0_0_-1px_#fffdf6,-5px_0_0_-1px_#0b2130,4px_0_0_-1px_#fffdf6,5px_0_0_-1px_#0b2130] focus-visible:outline-3 focus-visible:outline-offset-8 focus-visible:outline-ink"
          >
            <CompositionCanvas
              composition={composition}
              bounds={bounds}
              label={`Previsualización de ${scrapbook.title}`}
              className="rounded-[0.35rem] border-2 border-ink"
              emptyState={
                <div className="max-w-xs px-3 text-center">
                  <div className="hidden sm:block"><Mascot name="12-scrapbook-album" size="sm" className="mx-auto" /></div>
                  <p className="font-display text-xl sm:text-2xl">Aún no hay nada pegado</p>
                  <p className="mt-1 text-[0.9375rem] font-semibold leading-snug sm:text-[1.0625rem]">Pulsa Editar y pon la primera foto o nota.</p>
                </div>
              }
            />
          </div>
          <span aria-hidden="true" className="absolute -bottom-7 right-[18%] h-10 w-4 border-x-2 border-ink bg-orange [clip-path:polygon(0_0,100%_0,100%_100%,50%_72%,0_100%)]" />
        </section>

        <header className="mx-auto mt-8 w-full" style={{ maxWidth: `max(${width}, min(100%, 40rem))` }}>
          <h1 className="font-display text-teal ![font-size:clamp(2.25rem,6vw,3.75rem)] !leading-[1.08]">{scrapbook.title}</h1>
          {scrapbook.description ? <p className="reading mt-3">{scrapbook.description}</p> : null}
          <p className="reading mt-2">{facts(scrapbook, composition.updatedAt ?? scrapbook.updatedAt)}</p>
        </header>
      </div>

      <CompositionViewer open={fullscreen} composition={composition} title={scrapbook.title} location={scrapbook.location} onClose={() => setFullscreen(false)} />
    </main>
  );
}
