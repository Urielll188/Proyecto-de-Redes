import Link from 'next/link'

export interface LegalSection {
  title: string
  body: string[]
}

/** Página de texto legal: fondo oscuro de la marca y lectura cómoda. */
export function LegalPage({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  return (
    <main className="min-h-screen bg-[#050507] text-zinc-300 px-5 py-12">
      <article className="mx-auto max-w-2xl">
        <Link href="/" className="inline-block py-2 text-lg font-black tracking-wider text-white">
          BLITZR <span className="text-cyan-400">IA</span>
        </Link>
        <h1 className="mt-8 text-3xl font-bold text-white">{title}</h1>
        <p className="mt-2 text-sm text-zinc-400">Última actualización: 4 de diciembre de 2026</p>
        <p className="mt-6 leading-7">{intro}</p>
        {sections.map((section) => (
          <section key={section.title} className="mt-8">
            <h2 className="text-xl font-semibold text-white">{section.title}</h2>
            {section.body.map((text) => (
              <p key={text} className="mt-3 leading-7">
                {text}
              </p>
            ))}
          </section>
        ))}
      </article>
    </main>
  )
}
