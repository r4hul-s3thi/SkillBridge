import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Eye, EyeOff, ArrowRight, Zap, Users, Star, Code2 } from "lucide-react"
import { SkillSwapLogo } from "@/components/shared/SkillSwapLogo"
import { Input } from "@/components/ui/input"
import { useAuthStore } from "@/store/authStore"
import { authService } from "@/services/authService"
import { toast } from "sonner"
import type { AuthUser } from "@/types"

async function loginUser(email: string, password: string): Promise<{ user: AuthUser; token: string }> {
  const response = await authService.login(email, password)
  return response.data
}

export default function Login() {
  const navigate = useNavigate()
  const { setAuth } = useAuthStore()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) { toast.error("Please fill in all fields"); return }
    setLoading(true)
    try {
      const result = await loginUser(email, password)
      setAuth(result.user, result.token)
      toast.success(`Welcome back, ${result.user.name}!`)
      navigate("/dashboard")
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } }
      toast.error(!err.response ? "Could not reach SkillBridge. Wait a moment and try again." : err.response?.data?.message ?? "Invalid email or password")
    } finally {
      setLoading(false)
    }
  }

  if (import.meta.env.MODE === 'showcase') return (
    <main className="min-h-screen bg-[#14132c] text-white grid place-items-center p-5">
      <div className="max-w-lg py-10">
        <a href="../" className="text-sm text-violet-200 underline">{import.meta.env.VITE_RETURN_LABEL || "SkillBridge home"}</a>
        <h1 className="text-4xl font-bold tracking-tight mt-8 mb-4">SkillBridge</h1>
        <p className="text-lg text-violet-100">Choose a sample profile to explore the platform.</p>
        <p className="my-4 text-sm text-violet-200">Open this page in two tabs in the same browser. Pick a different profile in each and use Messages to chat.</p>
        {['Aarav Patel','Priya Sharma','Ananya Bose'].map((name,i) =>
          <button key={name} className="w-full text-left my-1 px-5 py-4 border border-white/20 rounded-2xl bg-white/5 hover:bg-violet-800 focus-visible:bg-violet-800"
            onClick={async () => {
              try {
                const r = await loginUser(String(i+1),'');
                setAuth(r.user,r.token); navigate('/dashboard')
              } catch { toast.error('Enable browser storage to use this demo.') }
            }}>
            <span className="text-lg font-semibold">{name}</span>
            <span className="block text-violet-200 text-sm">{['React and Node.js','Figma and UI design','Python and data analysis'][i]}</span>
          </button>)}
        <p className="mt-5 text-sm text-violet-200">This preview stores sample data in this browser. Use fictional messages only. The downloadable app runs the full PostgreSQL and Socket.IO server.</p>
        <button className="underline mt-4 text-sm" onClick={() => {
          if (confirm('Reset all sample profiles and messages in this browser?')) {
            localStorage.removeItem('sb-showcase-v1'); toast.success('Sample data reset. Reload any other open tabs.')
          }
        }}>Reset sample data</button>
      </div>
    </main>
  )
  const features = [
    { icon: Users, text: "Get matched with devs who have skills you need", color: "text-cyan-400" },
    { icon: Code2, text: "Post your project and find the perfect co-builder", color: "text-violet-400" },
    { icon: Zap, text: "Real-time chat and session scheduling", color: "text-amber-400" },
    { icon: Star, text: "Build reputation through peer ratings", color: "text-emerald-400" },
  ]

  return (
    <div className="min-h-screen flex bg-[#0a0a0f]">
      {/* Left panel */}
      <div className="hidden lg:flex flex-1 flex-col justify-between p-14 relative overflow-hidden border-r border-white/[0.06]">
        {/* Background */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(99,102,241,0.15),transparent)]" />
        <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />

        {/* Dot grid */}
        <div className="absolute inset-0 opacity-[0.15]" style={{
          backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.4) 1px, transparent 1px)",
          backgroundSize: "32px 32px"
        }} />

        {/* Logo */}
        <div className="relative z-10 flex items-center gap-3">
          <SkillSwapLogo size={36} />
          <span className="text-white font-semibold text-lg tracking-tight">SkillBridge</span>
        </div>

        {/* Main content */}
        <div className="relative z-10 space-y-10">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/60">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Skill-based collaboration platform
            </div>
            <h1 className="text-5xl font-bold text-white leading-[1.1] tracking-tight">
              Find your<br />
              <span className="bg-gradient-to-r from-cyan-400 via-violet-400 to-pink-400 bg-clip-text text-transparent">
                missing piece.
              </span>
            </h1>
            <p className="text-white/50 text-base leading-relaxed max-w-sm">
              You build the frontend. Someone else handles the backend. Together you ship something real.
            </p>
          </div>

          <div className="space-y-3">
            {features.map(({ icon: Icon, text, color }) => (
              <div key={text} className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-white/5 border border-white/8 flex items-center justify-center shrink-0">
                  <Icon className={`h-4 w-4 ${color}`} />
                </div>
                <p className="text-sm text-white/60">{text}</p>
              </div>
            ))}
          </div>

        </div>
      </div>

      {/* Right panel - Login form */}
      <div className="flex-1 flex items-center justify-center p-6 relative">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_60%_at_50%_50%,rgba(99,102,241,0.06),transparent)]" />

        <div className="relative z-10 w-full max-w-[380px]">
          {/* Mobile logo */}
          <div className="flex items-center gap-2.5 mb-8 lg:hidden">
            <SkillSwapLogo size={28} />
            <span className="font-semibold text-white">SkillBridge</span>
          </div>

          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-white">Sign in</h2>
              <p className="text-sm text-white/40 mt-1">New here? <Link to="/register" className="text-violet-400 hover:text-violet-300 transition-colors">Create an account</Link></p>
            </div>

            {import.meta.env.PROD && <a className="block text-center border border-violet-300/40 rounded-xl bg-violet-400/10 py-3 px-4 text-violet-100 hover:bg-violet-400/20 text-base" href="/preview/index.html">Try the browser demo without signing in</a>}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-white/50 uppercase tracking-wider">Email</label>
                <Input
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="h-11 rounded-lg border-white/10 bg-white/5 text-white placeholder:text-white/20 focus:border-violet-500/60 focus:bg-white/8 transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-white/50 uppercase tracking-wider">Password</label>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="h-11 rounded-lg border-white/10 bg-white/5 pr-10 text-white placeholder:text-white/20 focus:border-violet-500/60 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/25 hover:text-white/60 transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed shadow-lg shadow-violet-500/20"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 rounded-full border-2 border-white/20 border-t-white animate-spin" />
                    Signing in...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    Sign In <ArrowRight className="h-4 w-4" />
                  </span>
                )}
              </button>
            </form>

            <p className="text-center text-xs text-white/20">
              By signing in, you agree to our terms of service
            </p>
          </div>
        </div>
      </div>

    </div>
  )
}
