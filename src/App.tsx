import { useEffect } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import Lenis from 'lenis'
import Nav from './components/Nav'
import PushPrompt from './components/PushPrompt'
import InstallBanner from './components/InstallBanner'
import ScrollBall from './components/ScrollBall'
import Landing from './pages/Landing'
import { Login, Register } from './pages/Auth'
import { Pay, StatusPage } from './pages/Member'
import Events from './pages/Events'
import Profile from './pages/Profile'
import ForgotPassword from './pages/ForgotPassword'
import Notifications from './pages/Notifications'
import Legal from './pages/Legal'
import ConsentGate from './components/ConsentGate'
import DialogHost from './components/Dialog'
import { AdminDashboard, AdminLogin } from './pages/Admin'
import { applySeo } from './lib/seo'

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => {
    // Smooth page scrolling, but never take over the mouse wheel from something that scrolls by itself (dropdown lists, menus, panels).
    const scrollsInside = (node: EventTarget | null) => {
      for (let el = node instanceof Element ? node : null; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const oy = getComputedStyle(el).overflowY
        if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) return true
      }
      return false
    }
    const lenis = new Lenis({ lerp: 0.09, prevent: scrollsInside })
    let raf = requestAnimationFrame(function loop(t) { lenis.raf(t); raf = requestAnimationFrame(loop) })
    return () => { cancelAnimationFrame(raf); lenis.destroy() }
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  useEffect(() => { applySeo(pathname) }, [pathname])
  return (
    <>
      <DialogHost />
      {!pathname.startsWith('/admin') && <Nav />}
      {!pathname.startsWith('/admin') && <PushPrompt />}
      {!pathname.startsWith('/admin') && <InstallBanner />}
      {!pathname.startsWith('/admin') && pathname !== '/privacy' && pathname !== '/terms' && <ConsentGate />}
      {pathname === '/' && <ScrollBall />}
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<Login />} />
        <Route path="/pay" element={<Pay />} />
        <Route path="/status" element={<StatusPage />} />
        <Route path="/events" element={<Events />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/privacy" element={<Legal kind="privacy" />} />
        <Route path="/terms" element={<Legal kind="terms" />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminDashboard />} />
      </Routes>
      {!pathname.startsWith('/admin') && (
        <footer className="px-5 pb-8 pt-2 text-center text-xs text-white/45">
          &copy; {new Date().getFullYear()} Shrimp Spikers Volleyball Club
          <span className="mx-2">&middot;</span><Link to="/privacy" className="hover:text-gold hover:underline">Privacy Notice</Link>
          <span className="mx-2">&middot;</span><Link to="/terms" className="hover:text-gold hover:underline">Terms &amp; Conditions</Link>
        </footer>
      )}
    </>
  )
}
