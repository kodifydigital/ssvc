import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import { MEMBERSHIP } from '../lib/api'
import { usePaymentSettings } from '../components/PaymentPanel'
import { fmtMoney } from '../lib/format'

const fade = { hidden: { opacity: 0, y: 50 }, show: { opacity: 1, y: 0 } }
const once = { once: true, margin: '-80px' }

function Hero() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y1 = useTransform(scrollYProgress, [0, 1], [0, -160])
  const y2 = useTransform(scrollYProgress, [0, 1], [0, -320])
  const glow = useTransform(scrollYProgress, [0, 1], [1, 0.2])
  return (
    <section ref={ref} className="relative flex min-h-screen items-center overflow-hidden px-5 pt-24">
      <motion.div style={{ opacity: glow }} className="absolute -left-40 top-10 h-[34rem] w-[34rem] rounded-full bg-sky/30 blur-3xl" />
      <motion.div style={{ opacity: glow }} className="absolute -right-32 bottom-0 h-[30rem] w-[30rem] rounded-full bg-spike/30 blur-3xl" />
      <motion.img src="/logo.jpg" alt="Shrimp Spikers Volleyball Club logo" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4, duration: 0.8 }}
        className="absolute right-6 top-1/2 hidden w-[24rem] -translate-y-1/2 rounded-[2rem] shadow-[0_0_90px_rgba(229,37,27,.5)] xl:block" />
      <div className="relative mx-auto w-full max-w-6xl">
        <img src="/logo.jpg" alt="SSVC logo" className="mb-5 h-24 w-24 rounded-2xl shadow-[0_0_40px_rgba(229,37,27,.5)] xl:hidden" />
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="mb-4 inline-block rounded-full border border-gold/50 px-4 py-1 text-xs font-bold uppercase tracking-[.3em] text-gold">Shrimp Spikers Volleyball Club · Membership open</motion.p>
        <motion.h1 style={{ y: y1 }} className="font-display text-[clamp(4.5rem,16vw,13rem)] leading-[.85]">
          {['SERVE.', 'SET.', 'SPIKE.'].map((w, i) => (
            <motion.span key={w} initial={{ opacity: 0, x: -80 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.18, type: 'spring', stiffness: 80 }}
              className={`block ${i === 1 ? 'stroke-text' : i === 2 ? 'text-gold' : ''}`}>{w}</motion.span>
          ))}
        </motion.h1>
        <motion.div style={{ y: y2 }} className="mt-8 max-w-md">
          <p className="text-lg text-white/75">Join the club that lives for the rally. Register, pay with one QR scan, and get approved to play.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/register" className="rounded-full btn-fire px-8 py-3.5 font-bold shadow-[0_10px_30px_rgba(229,37,27,.55)] transition hover:scale-105">Become a member</Link>
            <a href="#how" className="rounded-full border border-white/30 px-8 py-3.5 font-bold transition hover:bg-white/10">How it works</a>
          </div>
        </motion.div>
      </div>
      <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-xs uppercase tracking-widest text-white/50">
        Scroll<motion.span animate={{ y: [0, 10, 0] }} transition={{ repeat: Infinity, duration: 1.4 }} className="block h-6 w-px bg-gold" />
      </div>
    </section>
  )
}

function Marquee() {
  const words = ['SERVE', 'SET', 'SPIKE', 'BLOCK', 'DIG', 'ACE', 'RALLY']
  const row = [...words, ...words, ...words, ...words]
  return (
    <div className="-rotate-2 overflow-hidden border-y-2 border-gold bg-gradient-to-r from-spike via-sky to-spike py-3 text-white shadow-[0_0_40px_rgba(229,37,27,.45)]">
      <div className="flex w-max gap-10 font-display text-4xl" style={{ animation: 'marquee 24s linear infinite' }}>
        {row.map((w, i) => <span key={i} className="flex items-center gap-10">{w}<span className="text-gold">★</span></span>)}
      </div>
    </div>
  )
}

function Court() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 80%', 'end 40%'] })
  const draw = useTransform(scrollYProgress, [0, 0.7], [0, 1])
  const fill = useTransform(scrollYProgress, [0.55, 0.95], [0, 1])
  const tilt = useTransform(scrollYProgress, [0, 1], [38, 0])
  const line = { stroke: '#fff', strokeWidth: 5, fill: 'none', pathLength: draw }
  return (
    <section ref={ref} className="relative px-5 py-32">
      <div className="mx-auto max-w-6xl text-center">
        <motion.h2 variants={fade} initial="hidden" whileInView="show" viewport={once} className="font-display text-6xl md:text-8xl">YOUR COURT <span className="text-gold">IS WAITING</span></motion.h2>
        <p className="mx-auto mt-4 max-w-xl text-white/70">Weekly sessions, friendly matches and tournaments. Every line on this court is a chance to play.</p>
        <motion.div style={{ rotateX: tilt, transformPerspective: 1000 }} className="mx-auto mt-14 max-w-4xl">
          <svg viewBox="-60 -60 1020 570" className="w-full drop-shadow-2xl">
            <motion.rect x="-60" y="-60" width="1020" height="570" rx="20" fill="#3a0b0e" style={{ opacity: fill }} />
            <motion.rect x="0" y="0" width="900" height="450" fill="#c9201a" style={{ opacity: fill }} />
            <motion.rect x="0" y="0" width="900" height="450" {...line} />
            <motion.path d="M450 0 V450" {...line} strokeWidth={10} />
            <motion.path d="M300 0 V450" {...line} />
            <motion.path d="M600 0 V450" {...line} />
          </svg>
        </motion.div>
        <div className="mt-12 grid gap-4 sm:grid-cols-3">
          {[['120+', 'Active players'], ['3x', 'Sessions per week'], ['12', 'Tournaments a year']].map(([n, l], i) => (
            <motion.div key={l} variants={fade} initial="hidden" whileInView="show" viewport={once} transition={{ delay: i * 0.12 }} className="rounded-3xl border-t border-gold/40 bg-gradient-to-br from-white/[.07] to-spike/10 p-6 ring-1 ring-gold/15">
              <div className="font-display text-6xl text-gold">{n}</div><div className="text-white/70">{l}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

function How() {
  const steps = [
    ['01', 'Register', 'Create your account with your name, email, phone, gender, birthday and a password.'],
    ['02', 'Scan and pay', 'Scan the bank QR with your banking app, then send your receipt to the club on WhatsApp. Pay right away or later.'],
    ['03', 'Get approved', 'Our admin verifies your payment and activates your membership. Game on!'],
  ]
  return (
    <section id="how" className="relative bg-gradient-to-b from-court-2 via-court to-court-2 px-5 py-32 text-white">
      <div className="mx-auto max-w-5xl">
        <motion.h2 variants={fade} initial="hidden" whileInView="show" viewport={once} className="mb-16 text-center font-display text-6xl md:text-8xl">THREE TOUCHES <span className="text-spike">TO PLAY</span></motion.h2>
        <div className="space-y-10">
          {steps.map(([n, t, d], i) => (
            <motion.div key={n} initial={{ opacity: 0, x: i % 2 ? 120 : -120 }} whileInView={{ opacity: 1, x: 0 }} viewport={once} transition={{ type: 'spring', stiffness: 70 }}
              className={`flex items-center gap-6 rounded-[2rem] border-t-2 border-gold/60 bg-gradient-to-br from-white/[.09] to-spike/15 p-8 ring-1 ring-gold/25 md:w-3/4 ${i % 2 ? 'md:ml-auto md:flex-row-reverse md:text-right' : ''}`}>
              <div className="font-display text-7xl text-gold">{n}</div>
              <div><h3 className="font-display text-4xl">{t}</h3><p className="mt-1 text-white/70">{d}</p></div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Membership() {
  const cfg = usePaymentSettings()
  return (
    <section className="px-5 py-32">
      <div className="mx-auto max-w-4xl">
        <motion.h2 variants={fade} initial="hidden" whileInView="show" viewport={once} className="mb-14 text-center font-display text-5xl sm:text-6xl md:text-8xl">ONE MEMBERSHIP. <span className="text-gold">ONE YEAR.</span></motion.h2>
        <motion.div variants={fade} initial="hidden" whileInView="show" viewport={once} whileHover={{ y: -8 }} className="relative mx-auto max-w-xl rounded-[2rem] bg-gradient-to-br from-gold to-sky p-8 text-court shadow-[0_30px_80px_rgba(229,37,27,.4)] md:p-10">
          <h3 className="font-display text-5xl">{MEMBERSHIP.name}</h3>
          <div className="mt-2 flex flex-wrap items-end gap-2"><span className="font-display text-7xl leading-none sm:text-8xl">{cfg ? fmtMoney(cfg.price) : '...'}</span><span className="pb-2 text-lg opacity-70">/ {MEMBERSHIP.per}</span></div>
          <ul className="my-7 space-y-2 text-lg">{MEMBERSHIP.perks.map(k => <li key={k} className="flex gap-3"><span>✔</span>{k}</li>)}</ul>
          <p className="mb-7 rounded-2xl bg-court/10 px-4 py-3 text-sm">Your 12 months start from the day you pay, so every member has their own renewal date.</p>
          <Link to="/register" className="block rounded-full bg-court py-3.5 text-center font-bold text-white transition hover:scale-105">Become a member</Link>
        </motion.div>
      </div>
    </section>
  )
}

function Net() {
  return (
    <section className="relative overflow-hidden px-5 py-40 text-center">
      <div className="absolute inset-0 opacity-25" style={{ backgroundImage: 'linear-gradient(#fff 1.5px,transparent 1.5px),linear-gradient(90deg,#fff 1.5px,transparent 1.5px)', backgroundSize: '38px 38px', maskImage: 'linear-gradient(transparent,#000 30%,#000 70%,transparent)' }} />
      <div className="absolute inset-x-0 top-0 h-3 bg-gradient-to-r from-spike via-gold to-spike" />
      <motion.h2 variants={fade} initial="hidden" whileInView="show" viewport={once} className="relative font-display text-7xl md:text-9xl">READY TO <span className="text-spike">SERVE?</span></motion.h2>
      <Link to="/register" className="relative mt-10 inline-block rounded-full btn-fire px-12 py-4 text-lg font-bold transition hover:scale-110">Join SSVC</Link>
      <p className="relative mt-16 text-sm text-white/40">© {new Date().getFullYear()} SSVC · Shrimp Spikers Volleyball Club</p>
    </section>
  )
}

export default function Landing() {
  return <><Hero /><Marquee /><Court /><How /><Membership /><Net /></>
}
