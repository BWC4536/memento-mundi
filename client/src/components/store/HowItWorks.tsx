const STEPS = [
  { id: "pega", title: "Pega", text: "Coloca tu pegatina en una postal, mochila o cuaderno de viaje.", alt: "Cuaderno de viaje con la pegatina de Memento en la tapa" },
  { id: "escanea", title: "Escanea", text: "Abre Memento Mundi y desbloquea el scrapbook de esa coordenada.", alt: "Móvil con Memento Mundi abierto junto a la pegatina" },
  { id: "vuelve", title: "Vuelve", text: "Añade fotos, invita a tu gente y revive el viaje cuando quieras.", alt: "El cuaderno rodeado de fotos de viajes" },
] as const;

/** Pega, escanea, vuelve: una tira de tres viñetas, porque es una secuencia. */
export default function HowItWorks() {
  return (
    <section aria-labelledby="uso-title">
      <h2 id="uso-title" className="sr-only">Cómo funciona</h2>
      <ol className="store-strip">
        {STEPS.map(({ id, title, text, alt }) => (
          <li key={id} className="store-panel">
            <div className="store-panel-photo"><img src={`/tienda/uso/${id}.webp`} alt={alt} width={1200} height={1200} loading="lazy" decoding="async" draggable={false} /></div>
            <div className="store-panel-text">
              <h3 className="![font-size:clamp(1.7rem,4.4vw+.9rem,3.6rem)] !leading-[1]">{title}</h3>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
