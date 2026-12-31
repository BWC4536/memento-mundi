import { Fragment, useEffect } from "react";
import { Link } from "wouter";
import SiteFooter from "@/components/SiteFooter";
import ActionButton from "@/components/ui/ActionButton";
import PageTitle from "@/components/ui/PageTitle";
import { openCookiePreferences } from "@/lib/cookie-consent";
import { LEGAL_DOCS, LEGAL_LIST, LEGAL_UPDATED, type LegalBlock, type LegalSlug } from "@/lib/legal";

const LINK = "flex min-h-11 w-fit items-center text-[1.0625rem] underline-offset-8 focus-visible:!outline-ink";

/** Resalta los datos pendientes de rellenar ([...]) para que no pasen desapercibidos. */
function Text({ value }: { value: string }) {
  const parts = value.split(/(\[[^\]]+\])/g);
  return (
    <>
      {parts.map((part, index) =>
        /^\[[^\]]+\]$/.test(part) ? (
          <mark key={index} className="rounded bg-orange/35 px-1 text-ink">
            {part}
          </mark>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === "string") return <p><Text value={block} /></p>;
  if ("list" in block) {
    return (
      <ul>
        {block.list.map((item) => (
          <li key={item}><Text value={item} /></li>
        ))}
      </ul>
    );
  }
  return (
    <>
      {/* Tabla desde tableta; en móvil, un bloque por fila separado por líneas. */}
      <table className="hidden w-full border-y-2 border-ink text-left text-base sm:table">
        <thead className="border-b-2 border-ink">
          <tr>{block.table.head.map((cell) => <th key={cell} className="py-2 pr-4 font-bold">{cell}</th>)}</tr>
        </thead>
        <tbody>
          {block.table.rows.map((row) => (
            <tr key={row[0]} className="border-t border-ink/30">
              {row.map((cell, index) => <td key={index} className={`py-3 pr-4 align-top ${index === 0 ? "break-all font-bold" : ""}`}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="divide-y divide-ink/30 border-y-2 border-ink sm:hidden">
        {block.table.rows.map((row) => (
          <dl key={row[0]} className="py-3 text-[1.0625rem]">
            <dt className="break-all font-bold">{row[0]}</dt>
            {row.slice(1).map((cell, index) => (
              <dd key={index} className="mt-1">
                <span className="font-bold">{block.table.head[index + 1]}: </span>
                {cell}
              </dd>
            ))}
          </dl>
        ))}
      </div>
    </>
  );
}

export default function LegalPage({ slug }: { slug: LegalSlug }) {
  const doc = LEGAL_DOCS[slug];
  // «Política de / Privacidad», «Términos / y Condiciones».
  const lines = doc.title.replace(/ de /, " de\n").replace(/ y /, "\ny ").split("\n");

  useEffect(() => {
    document.title = `${doc.title} · Memento Mundi`;
    window.scrollTo({ top: 0 });
  }, [doc.title]);

  return (
    <main className="min-h-screen overflow-x-clip bg-[#EAE7DA] pt-24 sm:pt-28">
      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-8 lg:px-12">
        <PageTitle lines={lines}>
          <p>{doc.summary}</p>
          <p>Se actualizó por última vez el {LEGAL_UPDATED}.</p>
        </PageTitle>

        <div className="mt-10 lg:grid lg:grid-cols-[11rem_minmax(0,46rem)] lg:gap-12">
          <div className="lg:sticky lg:top-8 lg:self-start">
            <nav aria-label="Documentos legales">
              <ul className="flex flex-wrap gap-x-6 lg:flex-col">
                {LEGAL_LIST.map((item) => (
                  <li key={item.slug}>
                    <Link href={item.path} aria-current={item.slug === slug ? "page" : undefined} className={`${LINK} ${item.slug === slug ? "font-bold underline decoration-[3px]" : "font-semibold text-ink/75 decoration-2 hover:underline"}`}>
                      {item.short}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <Link href="/perfil#legal" className={`${LINK} font-semibold text-ink/75 decoration-2 hover:underline lg:mt-4`}>
              Volver al perfil
            </Link>
          </div>

          <article className="mt-4 rounded-md border-2 border-ink bg-[#FFFDF6] px-5 py-8 shadow-hard sm:px-12 sm:py-12 lg:mt-0">
            {slug === "cookies" ? (
              <ActionButton onClick={openCookiePreferences} className="mb-10">
                Configurar cookies
              </ActionButton>
            ) : null}

            <div className="space-y-9">
              {doc.sections.map((section, index) => (
                <section key={section.heading} aria-labelledby={`legal-${index}`}>
                  <h2 id={`legal-${index}`} className="![font-size:1.5rem] sm:![font-size:1.75rem]">
                    {section.heading}
                  </h2>
                  <div className="reading mt-3">
                    {section.blocks.map((block, blockIndex) => <Block key={blockIndex} block={block} />)}
                  </div>
                </section>
              ))}
            </div>
          </article>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
