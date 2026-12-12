import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'

// One branded confirmation / question dialog for the whole app, in place of the browser's plain window.confirm() / window.prompt().
//   if (!(await confirmDialog({ title: 'Delete this?', tone: 'danger', confirmLabel: 'Delete' }))) return
//   const note = await askDialog({ title: 'Reject payment?', input: { label: 'Note for the member', optional: true } }) // null = cancelled

export type Tone = 'danger' | 'success' | 'info'
export interface DialogOptions {
  title: string
  message?: ReactNode
  /** Who or what this is about, shown in a small card (for example a member's name). */
  subject?: string
  subjectNote?: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: Tone
  input?: { label: string; placeholder?: string; optional?: boolean; maxLength?: number }
}
interface Item { id: number; opts: DialogOptions; done: (ok: boolean, text: string) => void }

let items: Item[] = []
let seq = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const snapshot = () => items

function open(opts: DialogOptions) {
  return new Promise<{ ok: boolean; text: string }>(resolve => {
    const id = ++seq
    items = [...items, { id, opts, done: (ok, text) => { items = items.filter(i => i.id !== id); emit(); resolve({ ok, text }) } }]
    emit()
  })
}
export const confirmDialog = (opts: DialogOptions) => open(opts).then(r => r.ok)
/** Resolves with the typed text (maybe empty), or null when cancelled. */
export const askDialog = (opts: DialogOptions & { input: NonNullable<DialogOptions['input']> }) => open(opts).then(r => (r.ok ? r.text.trim() : null))

const TONES: Record<Tone, { ring: string; icon: string; btn: string }> = {
  danger: { ring: 'border-spike/70', icon: 'bg-spike/20 text-[#ff9a90]', btn: 'bg-spike text-white hover:brightness-110' },
  success: { ring: 'border-emerald-400/70', icon: 'bg-emerald-400/20 text-emerald-300', btn: 'bg-emerald-400 text-court hover:brightness-110' },
  info: { ring: 'border-gold/60', icon: 'bg-gold/20 text-gold', btn: 'btn-fire text-white' },
}
const ICON: Record<Tone, ReactNode> = {
  danger: <path d="M12 9v4m0 4h.01M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />,
  success: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  info: <path d="M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18Z" />,
}

// Several dialogs can overlap while one fades out and the next fades in, so count the locks instead of saving and restoring a value.
let locks = 0
function lockScroll() {
  if (locks++ === 0) document.body.style.overflow = 'hidden'
  return () => { if (--locks === 0) document.body.style.overflow = '' }
}

function Card({ item }: { item: Item }) {
  const { opts } = item
  const tone = TONES[opts.tone ?? 'info']
  const [text, setText] = useState('')
  const cancelRef = useRef<HTMLButtonElement>(null)
  const okRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const need = !!opts.input && !opts.input.optional && !text.trim()
  const ok = () => { if (!need) item.done(true, text) }
  const no = () => item.done(false, '')

  useEffect(() => {
    // Careful by default: the safe button has focus when the action is destructive.
    const before = document.activeElement as HTMLElement | null
    ;(inputRef.current ?? (opts.tone === 'danger' ? cancelRef.current : okRef.current))?.focus()
    const unlock = lockScroll()
    return () => { unlock(); before?.focus?.() }
  }, [opts.tone])

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
      className="fixed inset-0 z-[100] grid place-items-end bg-black/70 backdrop-blur-sm sm:place-items-center sm:px-5" onMouseDown={e => { if (e.target === e.currentTarget) no() }}>
      <motion.div role="alertdialog" aria-modal="true" aria-labelledby={`dlg-${item.id}`} data-lenis-prevent
        initial={{ opacity: 0, y: 40, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30, scale: 0.97 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        onKeyDown={e => {
          if (e.key === 'Escape') { e.stopPropagation(); no() }
          else if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON' && (!opts.input || e.ctrlKey || e.metaKey)) { e.preventDefault(); ok() }
          else if (e.key === 'Tab') { // keep focus inside the dialog
            const f = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), textarea')]
            const first = f[0], last = f[f.length - 1]
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
          }
        }}
        className={`max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] border-t-2 bg-court-2 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-10px_60px_rgba(0,0,0,.55)] ring-1 ring-white/10 sm:rounded-[2rem] ${tone.ring}`}>
        <div className="flex items-start gap-4">
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${tone.icon}`} aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{ICON[opts.tone ?? 'info']}</svg>
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={`dlg-${item.id}`} className="font-display text-3xl leading-tight">{opts.title.toUpperCase()}</h2>
            {opts.message && <div className="mt-1.5 text-sm leading-relaxed text-white/75">{opts.message}</div>}
          </div>
        </div>
        {opts.subject && (
          <div className="mt-4 rounded-2xl bg-white/[.06] px-4 py-3 ring-1 ring-white/10">
            <div className="truncate font-bold">{opts.subject}</div>
            {opts.subjectNote && <div className="truncate text-xs text-white/55">{opts.subjectNote}</div>}
          </div>
        )}
        {opts.input && (
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">{opts.input.label}{opts.input.optional && <span className="ml-1 font-normal normal-case tracking-normal text-white/40">(optional)</span>}</span>
            <textarea ref={inputRef} rows={3} value={text} maxLength={opts.input.maxLength ?? 255} onChange={e => setText(e.target.value)} placeholder={opts.input.placeholder} className="input resize-none" />
          </label>
        )}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button ref={cancelRef} onClick={no} className="rounded-full border border-white/25 px-6 py-3 text-sm font-bold transition hover:bg-white/10">{opts.cancelLabel ?? 'Cancel'}</button>
          <button ref={okRef} onClick={ok} disabled={need} className={`rounded-full px-6 py-3 text-sm font-bold transition disabled:opacity-50 ${tone.btn}`}>{opts.confirmLabel ?? 'Confirm'}</button>
        </div>
      </motion.div>
    </motion.div>
  )
}

if (import.meta.env.DEV) Object.assign(window, { __dialogs: { confirmDialog, askDialog } }) // lets the dev server try the dialogs by hand

/** Mount once, near the root of the app. */
export default function DialogHost() {
  const list = useSyncExternalStore(subscribe, snapshot)
  return createPortal(<AnimatePresence>{list[0] && <Card key={list[0].id} item={list[0]} />}</AnimatePresence>, document.body)
}
