import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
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
import { AdminDashboard, AdminLogin } from './pages/Admin'

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => {
    const lenis = new Lenis({ lerp: 0.09 })
    let raf = requestAnimationFrame(function loop(t) { lenis.raf(t); raf = requestAnimationFrame(loop) })
    return () => { cancelAnimationFrame(raf); lenis.destroy() }
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <>
      {!pathname.startsWith('/admin') && <Nav />}
      {!pathname.startsWith('/admin') && <PushPrompt />}
      {!pathname.startsWith('/admin') && <InstallBanner />}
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
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminDashboard />} />
      </Routes>
    </>
  )
}
