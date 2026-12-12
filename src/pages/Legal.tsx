import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PRIVACY, TERMS, UPDATED, type Lang } from '../lib/legal'

export default function Legal({ kind }: { kind: 'privacy' | 'terms' }) {
  const [lang, setLang] = useState<Lang>('en')
  const doc = (kind === 'privacy' ? PRIVACY : TERMS)[lang]
  const other = kind === 'privacy' ? { to: '/terms', label: 'Terms & Conditions' } : { to: '/privacy', label: 'Privacy Notice' }
  return (
    <main className="mx-auto max-w-3xl px-5 pb-20 pt-28">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="text-sm font-bold text-gold hover:underline">&larr; Back to SSVC</Link>
        <div role="group" aria-label="Language" className="flex gap-0.5 rounded-full bg-white/[.06] p-1 ring-1 ring-white/10">
          {([['en', 'English'], ['ms', 'Bahasa Malaysia']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setLang(k)} aria-pressed={lang === k} className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${lang === k ? 'btn-fire text-white' : 'text-white/70 hover:bg-white/10'}`}>{l}</button>
          ))}
        </div>
      </div>
      <h1 className="mt-6 font-display text-5xl">{doc.title.toUpperCase()}</h1>
      <p className="mt-1 text-sm text-white/55">{lang === 'en' ? 'Last updated' : 'Dikemas kini'}: {UPDATED}</p>
      <p className="mt-5 leading-relaxed text-white/80">{doc.intro}</p>
      {doc.sections.map(s => (
        <section key={s.h} className="mt-8">
          <h2 className="text-lg font-bold text-gold">{s.h}</h2>
          {s.ul && <ul className="mt-2 list-disc space-y-1.5 pl-6 leading-relaxed text-white/80">{s.ul.map(x => <li key={x}>{x}</li>)}</ul>}
          {s.p?.map(x => <p key={x} className="mt-3 leading-relaxed text-white/80">{x}</p>)}
        </section>
      ))}
      <p className="mt-12 border-t border-white/10 pt-6 text-sm text-white/60">{lang === 'en' ? 'Also read' : 'Baca juga'}: <Link to={other.to} className="font-bold text-gold hover:underline">{other.label}</Link></p>
    </main>
  )
}
