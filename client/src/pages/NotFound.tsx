import { useEffect } from "react";
import SiteFooter from "@/components/SiteFooter";
import ActionButton from "@/components/ui/ActionButton";
import Mascot from "@/components/ui/Mascot";
import PageTitle from "@/components/ui/PageTitle";
import Print from "@/components/ui/Print";
import { PAISAJES } from "@/lib/paisajes";

export default function NotFound() {
  useEffect(() => {
    document.title = "Página no encontrada · Memento Mundi";
  }, []);

  return (
    <main className="min-h-screen overflow-x-clip bg-[#EAE7DA] pt-24 sm:pt-28">
      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-8 lg:px-12">
        <PageTitle
          lines={["Esta página", "se ha", "perdido"]}
          aside={
            // Postal desde Praga con tormenta: el sitio donde uno se pierde.
            <div className="relative mx-auto w-[min(100%,24rem)] px-2 pb-8">
              <Print photo={PAISAJES.pragaTyn} tilt={3} ratio={3 / 4} priority />
              {/* En móvil, arriba de la postal: abajo la taparía el dock. */}
              <div className="absolute -left-4 top-3 sm:-left-20 sm:bottom-20 sm:top-auto">
                <Mascot name="21-error-404-perdido" size="lg" mobileSize="md" decorative={false} alt="La mascota de Memento Mundi, perdida" priority tilt={-6} />
              </div>
            </div>
          }
        >
          <p>Error 404. No encontramos lo que buscas: puede que se haya movido o que el enlace no sea correcto.</p>
          <div className="!mt-7 flex flex-wrap gap-3">
            <ActionButton href="/">Volver al inicio</ActionButton>
            <ActionButton variant="secondary" href="/explore">
              Explorar el mapa
            </ActionButton>
          </div>
        </PageTitle>
      </div>
      <SiteFooter />
    </main>
  );
}
