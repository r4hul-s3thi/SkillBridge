import { Outlet, Navigate, useLocation } from "react-router-dom"
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { AppSidebar } from "./AppSidebar"
import { useAuthStore } from "@/store/authStore"
import { useEffect, useState, Suspense } from "react"
import { useAppStore } from "@/store/appStore"
import { skillService } from "@/services/skillService"
import { matchService } from "@/services/matchService"
import { socketService } from "@/services/socketService"
import { sessionService } from "@/services/sessionService"
import { messageService } from "@/services/messageService"
import { ratingService } from "@/services/ratingService"
import { ThemeToggle } from "@/components/shared/ThemeToggle"
import { ChatBot } from "@/components/shared/ChatBot"

function AppSkeleton() {
  return (
    <div className="flex-1 p-4 md:p-6 space-y-4 animate-pulse">
      <div className="h-32 rounded-[24px] bg-muted/60" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <div key={i} className="h-24 rounded-2xl bg-muted/50" />)}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 h-64 rounded-2xl bg-muted/50" />
        <div className="h-64 rounded-2xl bg-muted/50" />
      </div>
    </div>
  )
}

export function AppLayout() {
  const { isAuthenticated, logout } = useAuthStore()
  const { pathname } = useLocation()
  const { setConversations, setMatches, setSessions, setRatings, setSkills } = useAppStore()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!isAuthenticated) return

    let active = true
    setLoading(true)
    Promise.allSettled([
      skillService.getSkills(),
      matchService.getMatches(),
      sessionService.getSessions(),
      messageService.getConversations(),
      ratingService.getRatings(),
    ]).then(([skills, matches, sessions, conversations, ratings]) => {
      if (!active) return
      if (skills.status === "fulfilled") setSkills(skills.value.data)
      if (matches.status === "fulfilled") setMatches(matches.value.data)
      if (sessions.status === "fulfilled") setSessions(sessions.value.data)
      if (conversations.status === "fulfilled") setConversations(conversations.value.data)
      if (ratings.status === "fulfilled") setRatings(ratings.value.data)
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [isAuthenticated, setSkills, setMatches, setSessions, setConversations, setRatings])

  useEffect(() => {
    if (!isAuthenticated) return
    if (loading) return
    const socket = socketService.getSocket()
    let active = true
    let revision = 0
    const refreshSessions = () => {
      if (document.hidden) return
      const request = ++revision
      sessionService.getSessions().then(res => {
        if (active && request === revision) setSessions(res.data)
      }).catch(() => {})
    }
    const conversations = () => {
      if (document.hidden || pathname === '/messages') return
      messageService.getConversations().then(res => { if (active) setConversations(res.data) }).catch(() => {})
    }
    const sync = () => { refreshSessions(); conversations() }
    const interval = window.setInterval(sync, 30000)
    socket?.on('connect', sync)
    socket?.on('sessions:changed', refreshSessions)
    socket?.on('message:receive', conversations)
    socket?.on('inbox:read', conversations)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      active = false
      socket?.off('connect', sync)
      socket?.off('sessions:changed', refreshSessions)
      socket?.off('message:receive', conversations)
      socket?.off('inbox:read', conversations)
      window.clearInterval(interval)
      window.removeEventListener('focus',sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [isAuthenticated, loading, pathname, setConversations, setSessions])
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-12 items-center gap-2 border-b border-border/40 bg-background/80 px-4 backdrop-blur-xl">
          <SidebarTrigger className="-ml-1 text-muted-foreground transition-colors hover:text-foreground" />
          <Separator orientation="vertical" className="h-4" />
          <div className="flex-1" />
          {import.meta.env.MODE === 'showcase' && <div className="flex items-center gap-3 text-sm">
            <span className="hidden sm:inline">Browser demo</span>
            <button className="font-medium underline" onClick={logout}>Switch profile</button>
            <a href="../" className="underline">{import.meta.env.VITE_RETURN_LABEL || "Home"}</a>
          </div>}
          <ThemeToggle className="border-border/60 bg-background/70 text-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:bg-muted dark:bg-card/70" />
        </header>
        {loading ? (
          <AppSkeleton />
        ) : (
          <main className="animate-fade-up flex-1 p-3 sm:p-4 md:p-6 min-w-0 page-enter">
            <div className="max-w-7xl mx-auto">
              <Suspense fallback={<AppSkeleton />}><Outlet /></Suspense>
            </div>
          </main>
        )}
      </SidebarInset>
      <ChatBot />
    </SidebarProvider>
  )
}
