import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { paymentSettings, type PaymentSettings } from '../lib/api'

/** Sample QR shown until the admin uploads the club's real payment QR. */
function FakeQR() {
  const n = 25
  const cells = Array.from({ length: n * n }, (_, i) => {
    const x = i % n, y = Math.floor(i / n)
    const finder = (x < 7 && y < 7) || (x > n - 8 && y < 7) || (x < 7 && y > n - 8)
    if (finder) {
      const lx = x < 7 ? x : x - (n - 7), ly = y < 7 ? y : y - (n - 7)
      return lx === 0 || lx === 6 || ly === 0 || ly === 6 || (lx > 1 && lx < 5 && ly > 1 && ly < 5)
    }
    return ((x * 7 + y * 13 + x * y) % 5) < 2
  })
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="mx-auto w-52 rounded-2xl bg-white p-3" shapeRendering="crispEdges">
      {cells.map((on, i) => on && <rect key={i} x={i % n} y={Math.floor(i / n)} width="1" height="1" fill="#140607" />)}
    </svg>
  )
}

/** Loads the club's payment QR and bank details. */
export function usePaymentSettings() {
  const [cfg, setCfg] = useState<PaymentSettings | null>(null)
  useEffect(() => { paymentSettings().then(setCfg).catch(() => setCfg({ qr_url: null, bank_name: null, account_name: null, note: null, price: 50, whatsapp: [], whatsapp_slots: [] })) }, [])
  return cfg
}

/** Members send their payment receipt to the club on WhatsApp (no upload on the site). */
export function WhatsAppLinks({ cfg }: { cfg: PaymentSettings }) {
  return (
    <div className="rounded-3xl bg-emerald-400/10 p-5 ring-1 ring-emerald-400/30">
      <p className="font-bold">After paying, send your receipt on WhatsApp</p>
      <p className="mt-1 text-sm text-white/65">Include your full name so the admin can match your payment.</p>
      {cfg.whatsapp.length === 0 ? <p className="mt-3 text-sm text-spike">The club has not added a WhatsApp link yet. Please ask an admin.</p> : (
        <div className="mt-4 flex flex-wrap gap-3">
          {cfg.whatsapp.map((w, i) => (
            <a key={w.url} href={w.url ?? '#'} target="_blank" rel="noreferrer" className="rounded-full bg-emerald-400 px-5 py-2.5 font-bold text-court transition hover:scale-105">{w.label || `WhatsApp ${i + 1}`}</a>
          ))}
        </div>
      )}
    </div>
  )
}

export default function PaymentPanel({ amount, cfg }: { amount: number; cfg: PaymentSettings }) {
  return (
    <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-3xl bg-gold/10 p-6 text-center ring-1 ring-gold/40">
      {cfg.qr_url ? <img src={cfg.qr_url} alt="Payment QR code" className="mx-auto w-56 rounded-2xl bg-white p-3" /> : <FakeQR />}
      <p className="mt-3 font-display text-4xl text-gold">RM{amount.toFixed(2)}</p>
      {cfg.qr_url ? <p className="text-sm text-white/60">Scan with your banking app</p> : <p className="text-sm text-spike">Sample QR only. The club has not set its payment QR yet.</p>}
      {(cfg.bank_name || cfg.account_name) && <p className="mt-2 text-sm text-white/80">{[cfg.bank_name, cfg.account_name].filter(Boolean).join(' · ')}</p>}
      {cfg.note && <p className="mt-1 text-xs text-white/60">{cfg.note}</p>}
    </motion.div>
  )
}
