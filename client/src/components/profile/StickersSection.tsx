import { QrCode } from "lucide-react";
import { useLocation } from "wouter";
import ActionButton from "@/components/ui/ActionButton";
import EmptyState from "@/components/ui/EmptyState";
import type { LinkedSticker } from "@/lib/profile";
import { Section } from "./ProfileUi";

const formatDate = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });

/** Pegatinas NFC/QR vinculadas a la cuenta y el scrapbook que abre cada una. */
export default function StickersSection({ stickers }: { stickers: LinkedSticker[] }) {
  const [, setLocation] = useLocation();
  const scan = () => setLocation("/?scan=1");

  return (
    <Section
      id="pegatinas"
      title="Pegatinas"
      description="Cada pegatina abre el scrapbook al que está vinculada al acercar el móvil o escanear su QR."
      action={
        stickers.length > 0 ? (
          <ActionButton variant="secondary" onClick={scan}>
            Vincular otra
          </ActionButton>
        ) : undefined
      }
    >
      {stickers.length === 0 ? (
        <EmptyState
          className="!py-0"
          mascot="28-pegatina-despegar"
          mascotSize="sm"
          title="Aún no hay pegatinas."
          description="Escanea la pegatina de tu pack para vincularla a un scrapbook."
          action={{ label: "Escanear pegatina", onClick: scan }}
          secondaryAction={{ label: "Ver packs", onClick: () => setLocation("/store") }}
        />
      ) : (
        <ul className="grid gap-x-10 gap-y-7 md:grid-cols-2">
          {stickers.map((sticker) => (
            <li key={sticker.id} className="flex items-start gap-4">
              <span className="flex h-16 w-16 shrink-0 -rotate-3 items-center justify-center overflow-hidden rounded-xl border-2 border-ink bg-orange shadow-hard-sm">
                {sticker.imageUrl ? <img src={sticker.imageUrl} alt="" className="h-full w-full object-cover" /> : <QrCode size={26} aria-hidden />}
              </span>
              <div className="min-w-0">
                <p className="break-words text-[1.1875rem] font-bold leading-tight">{sticker.title}</p>
                <p className="mt-1 text-base font-medium text-ink/75">{sticker.unlockedAt ? `Activada el ${formatDate(sticker.unlockedAt)}` : "Sin activar"}</p>
                {sticker.scrapbookId ? (
                  <ActionButton variant="quiet" className="!justify-start !px-0 !text-left" onClick={() => setLocation(`/?scrapbook=${encodeURIComponent(sticker.scrapbookId!)}`)}>
                    {sticker.scrapbookTitle ?? "Abrir scrapbook"}
                  </ActionButton>
                ) : (
                  <p className="mt-2 text-base font-medium text-ink/75">Sin scrapbook vinculado</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
