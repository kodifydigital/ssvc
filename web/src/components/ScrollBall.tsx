import { motion, useScroll, useSpring, useTransform } from 'framer-motion'
import Ball from './Ball'

/** A volleyball that follows the page: zig-zags between sides, bounces, and spins with scroll. */
export default function ScrollBall() {
  const { scrollYProgress } = useScroll()
  const p = useSpring(scrollYProgress, { stiffness: 90, damping: 24, mass: 0.4 })

  const stops = [0, 0.12, 0.28, 0.44, 0.6, 0.76, 0.9, 1]
  const x = useTransform(p, stops, ['72vw', '8vw', '78vw', '10vw', '76vw', '12vw', '70vw', '46vw'])
  const y = useTransform(p, [0, 0.06, 0.12, 0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.7, 0.76, 0.88, 1],
    ['28vh', '60vh', '22vh', '68vh', '24vh', '70vh', '26vh', '66vh', '24vh', '68vh', '30vh', '62vh', '50vh'])
  const rotate = useTransform(p, [0, 1], [0, 1800])
  const scale = useTransform(p, [0, 0.12, 0.28, 0.44, 0.6, 0.76, 1], [1.2, 0.8, 1, 0.8, 1, 0.8, 1.5])

  return (
    <div className="pointer-events-none fixed inset-0 z-30 hidden md:block" aria-hidden>
      <motion.div style={{ x, y, scale, rotate, filter: "drop-shadow(0 0 14px rgba(255,122,26,.9)) drop-shadow(0 0 34px rgba(229,37,27,.55))" }} className="absolute left-0 top-0 h-24 w-24 -translate-x-1/2 -translate-y-1/2">
        <Ball className="h-full w-full" />
      </motion.div>
    </div>
  )
}
