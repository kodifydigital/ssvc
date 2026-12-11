import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

export interface Option<T extends string> { value: T; label: string }

/** Styled dropdown that replaces the browser's native <select> (whose open list cannot be themed). Keyboard and screen-reader friendly. */
export default function Select<T extends string>({ value, onChange, options, label, className = '' }: { value: T; onChange: (v: T) => void; options: Option<T>[]; label: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [place, setPlace] = useState<{ up: boolean; max: number }>({ up: false, max: 288 })
  const root = useRef<HTMLDivElement>(null)
  const id = useId()
  const selected = options.find(o => o.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])

  const show = () => {
    // Open towards the side with more room, and never taller than the room there, so the whole list can be reached.
    const r = root.current?.getBoundingClientRect()
    if (r) {
      const below = window.innerHeight - r.bottom - 16, above = r.top - 16
      const up = below < 240 && above > below
      setPlace({ up, max: Math.max(140, Math.min(288, up ? above : below)) })
    }
    setActive(Math.max(0, options.findIndex(o => o.value === value)))
    setOpen(true)
  }
  const pick = (v: T) => { onChange(v); setOpen(false) }

  function onKey(e: React.KeyboardEvent) {
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show() } return }
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => (i + 1) % options.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => (i - 1 + options.length) % options.length) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(options.length - 1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(options[active].value) }
    else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={root} className={`relative ${className}`}>
      <button type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={id} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKey}
        className={`input flex w-full items-center justify-between gap-3 text-left ${open ? 'border-gold bg-white/10' : ''}`}>
        <span className="truncate">{selected?.label}</span>
        <svg viewBox="0 0 24 24" className={`mr-1 h-4 w-4 shrink-0 text-gold transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul id={id} role="listbox" aria-label={label} data-lenis-prevent style={{ maxHeight: place.max }} initial={{ opacity: 0, y: place.up ? 6 : -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: place.up ? 6 : -6, scale: 0.98 }} transition={{ duration: 0.12 }}
            className={`absolute left-0 right-0 z-40 overflow-y-auto overscroll-contain rounded-2xl border border-gold/30 bg-court-2 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,.6)] ring-1 ring-white/10 ${place.up ? 'bottom-full mb-2' : 'top-full mt-2'}`}>
            {options.map((o, i) => (
              <li key={o.value} role="option" aria-selected={o.value === value} onMouseEnter={() => setActive(i)} onMouseDown={e => e.preventDefault()} onClick={() => pick(o.value)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm transition ${i === active ? 'bg-white/10' : ''} ${o.value === value ? 'font-bold text-gold' : 'text-white/85'}`}>
                <span className="truncate">{o.label}</span>
                {o.value === value && <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg>}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
