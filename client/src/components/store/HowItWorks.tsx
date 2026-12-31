import Mascot, { type MascotName } from "@/components/ui/Mascot";

const STEPS: readonly { mascot: MascotName; title: string; text: string }[] = [
  { mascot: "28-pegatina-despegar", title: "Pega", text: "Pon la pegatina en una postal, en la mochila o en tu cuaderno de viaje." },
  { mascot: "13-escanear-qr", title: "Escanea", text: "Acerca el móvil o lee el QR y se desbloquea el scrapbook de ese viaje." },
  { mascot: "12-scrapbook-album", title: "Vuelve", text: "Añade fotos, invita a quien fue contigo y ábrelo cuando quieras." },
];

/** Tres viñetas en una sola tira: la misma línea entra por un borde de la pantalla y sale por el otro. En móvil, baja. */
export default function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="relative mt-20 overflow-hidden bg-[#d8e2dc] py-14 sm:mt-28 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-12">
        <h2 id="how-title" className="max-w-3xl text-balance ![font-size:clamp(2.25rem,5vw,3.75rem)] !leading-[1.06]">Así funciona la pegatina</h2>
        <div className="relative mt-8 md:mt-10">
          {/* La línea va por detrás de la mascota, que es opaca y la tapa. */}
          <svg aria-hidden viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute left-1/2 top-16 hidden h-32 w-screen -translate-x-1/2 md:block" fill="none" stroke="#0B2130" strokeWidth="4">
            <path vectorEffect="non-scaling-stroke" d="M-10 80 C40 80 90 45 160 45 S300 100 350 75 S400 45 450 45 S600 100 640 75 S690 45 740 45 S900 80 1010 20" />
          </svg>
          <span aria-hidden className="absolute -bottom-40 -top-4 left-[3.75rem] w-1 -translate-x-1/2 bg-ink md:hidden" />
          <ol className="relative grid gap-5 md:grid-cols-3 md:gap-10">
            {STEPS.map((step) => (
              <li key={step.title} className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-4 md:block">
                <Mascot name={step.mascot} size="lg" mobileSize="md" className="-mx-7 !w-44 !max-w-none md:-ml-10 md:mr-0 md:!w-52 lg:-ml-14 lg:!w-[17rem]" />
                <div className="md:mt-3 md:max-w-[18rem]">
                  <h3 className="![font-size:clamp(1.9rem,3.4vw,2.75rem)]">{step.title}</h3>
                  <p className="mt-1.5 text-[1.1875rem] font-medium leading-snug">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
