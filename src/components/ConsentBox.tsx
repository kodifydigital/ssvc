import { Link } from 'react-router-dom'
import { CONSENT_TEXT } from '../lib/legal'

/** The PDPA consent checkbox. The documents open in a new tab so nothing typed in the form is lost. */
export default function ConsentBox({ checked, onChange, error }: { checked: boolean; onChange: (v: boolean) => void; error?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ring-1 ${error && !checked ? 'bg-spike/10 ring-spike/50' : 'bg-white/[.04] ring-white/15'}`}>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#ffb703]" />
        <span className="text-sm leading-relaxed text-white/85">
          {CONSENT_TEXT.en}
          <span className="mt-2 block text-white/65">{CONSENT_TEXT.ms}</span>
        </span>
      </label>
      <p className="mt-3 pl-8 text-sm">
        <Link to="/privacy" target="_blank" className="font-bold text-gold hover:underline">Privacy Notice / Notis Privasi</Link>
        <span className="mx-2 text-white/30">|</span>
        <Link to="/terms" target="_blank" className="font-bold text-gold hover:underline">Terms &amp; Conditions / Terma &amp; Syarat</Link>
      </p>
      {error && !checked && <p role="alert" className="mt-2 pl-8 text-xs font-semibold text-[#ff9a90]">Please tick the box to continue. / Sila tandakan kotak untuk meneruskan.</p>}
    </div>
  )
}
