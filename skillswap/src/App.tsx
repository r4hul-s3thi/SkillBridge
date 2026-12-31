import { useEffect, lazy, Suspense } from "react"
import { HashRouter, BrowserRouter, Routes, Route, Navigate } from "react-router-dom"
import Login from "@/pages/auth/Login"
import Register from "@/pages/auth/Register"
import { Toaster } from "@/components/ui/sonner"
import { useAuthStore } from "@/store/authStore"
import { usePresenceStore } from "@/store/presenceStore"
import { socketService } from "@/services/socketService"

const AppLayout = lazy(() => import("@/components/layout/AppLayout").then(m => ({default:m.AppLayout})))
const Dashboard = lazy(() => import("@/pages/Dashboard"))
const Profile = lazy(() => import("@/pages/Profile"))
const Matches = lazy(() => import("@/pages/Matches"))
const Messages = lazy(() => import("@/pages/Messages"))
const Sessions = lazy(() => import("@/pages/Sessions"))
const Ratings = lazy(() => import("@/pages/Ratings"))
const Collabs = lazy(() => import("@/pages/Collabs"))
const Leaderboard = lazy(() => import("@/pages/Leaderboard"))

const Router = import.meta.env.MODE === 'showcase' ? HashRouter : BrowserRouter
function SocketManager() {
  const { user, token } = useAuthStore()
  const { setOnlineUsers } = usePresenceStore()

  useEffect(() => {
    if (import.meta.env.MODE === 'showcase') return
    // Ping backend to wake up Render free tier
    const apiUrl = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:8080/api')
    fetch(apiUrl.replace(/\/$/, '') + '/health').catch(() => {})
  }, [])

  useEffect(() => {
    if (!user || !token) return
    const socket = socketService.connect(token)
    socket.on('presence:update', setOnlineUsers)
    socket.on('disconnect', () => setOnlineUsers([]))
    return () => {
      setOnlineUsers([])
      socketService.disconnect()
    }
  }, [user?.id, token, setOnlineUsers])

  return null
}

export default function App() {
  return (
    <Router>
      <>
        <SocketManager />
        <Suspense fallback={<p role="status" className="p-6 text-muted-foreground">Loading SkillBridge…</p>}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={import.meta.env.MODE === "showcase" ? <Navigate to="/login" replace /> : <Register />} />
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/matches" element={<Matches />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/sessions" element={<Sessions />} />
            <Route path="/ratings" element={<Ratings />} />
            <Route path="/collabs" element={<Collabs />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
          </Route>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
        </Suspense>
        <Toaster richColors position="bottom-right" />
      </>
    </Router>
  )
}
