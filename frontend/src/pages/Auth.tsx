import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { Zap, Mail, Lock, Eye, EyeOff, Loader2 } from 'lucide-react'
import { Component as GlowBackground } from '@/components/ui/background-components'

type Mode = 'signin' | 'signup' | 'reset'

export default function AuthPage() {
  const { user, loading } = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [role, setRole] = useState<'employee' | 'manager'>('employee')
  const [jobType, setJobType] = useState('')
  const [suggestions] = useState(['Software Engineer', 'Product Manager', 'Designer', 'QA Engineer', 'DevOps'])

  if (loading) return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <Loader2 size={32} className="text-primary animate-spin" />
    </div>
  )
  if (user) return <Navigate to="/daily" replace />

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setSubmitting(true)

    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/daily`,
        })
        if (error) throw error
        setMessage('Check your email for a password reset link.')
      } else if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { role, jobType }
          }
        })
        if (error) throw error
        setMessage('Account created! Check your email to confirm before signing in.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        // AuthContext will pick up the session change and redirect
      }
    } catch (err: any) {
      setError(err.message ?? 'Something went wrong.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <GlowBackground>
      <div className="min-h-screen w-full flex items-center justify-center p-4 relative z-10">

        {/* Existing Sub-decorations */}
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-primary/5 blur-[100px] pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-chart-2/5 blur-[100px] pointer-events-none" />

        <div className="w-full max-w-[400px] z-10">
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-chart-2 mx-auto flex items-center justify-center mb-4 shadow-lg shadow-primary/20 border border-primary/20">
              <Zap size={28} className="text-white drop-shadow-sm" />
            </div>
            <h1 className="text-3xl font-extrabold text-foreground tracking-tight">TimeLog</h1>
            <p className="text-muted-foreground mt-1 text-sm font-medium">
              Operational intelligence & timesheets
            </p>
          </div>

          <div className="card p-8 shadow-2xl">
            <h2 className="mb-6 text-lg font-bold text-slate-900 dark:text-slate-100 text-center tracking-wide">
              {mode === 'signin' ? 'Sign in to your account' : mode === 'signup' ? 'Create an account' : 'Reset password'}
            </h2>

            {mode === 'signup' && (
              <div className="space-y-4 mb-6">
                <div className="flex p-1 bg-muted/50 backdrop-blur-sm rounded-xl border border-border/50">
                  <button
                    type="button"
                    onClick={() => setRole('employee')}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${role === 'employee' ? 'bg-primary text-white shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
                  >
                    Employee
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('manager')}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer ${role === 'manager' ? 'bg-primary text-white shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
                  >
                    Manager
                  </button>
                </div>

                {role === 'employee' && (
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 ml-1">Your Position</label>
                    <div className="relative group">
                      <Zap size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary/40 group-focus-within:text-primary transition-colors" />
                      <input
                        type="text"
                        placeholder="e.g. Software Engineer"
                        value={jobType}
                        onChange={e => setJobType(e.target.value)}
                        list="position-suggestions"
                        className="input w-full !pl-9 text-xs font-bold focus-visible:ring-primary"
                        required={role === 'employee'}
                      />
                      <datalist id="position-suggestions">
                        {suggestions.map(s => <option key={s} value={s} />)}
                      </datalist>
                    </div>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {/* Email */}
              <div className="relative">
                <Mail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/50" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  placeholder="Email address"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="input w-full !pl-10 focus-visible:ring-2 focus-visible:ring-primary"
                />
              </div>

              {/* Password */}
              {mode !== 'reset' && (
                <div className="relative">
                  <Lock size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/50" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="input w-full !pl-10 !pr-10 focus-visible:ring-2 focus-visible:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-muted-foreground/50 hover:text-foreground transition-colors bg-transparent border-none cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              )}

              {/* Error / Message */}
              {error && (
                <p className="m-0 text-sm font-medium text-destructive bg-destructive/10 border border-destructive/20 px-3 py-2.5 rounded-lg flex items-start gap-2">
                  {error}
                </p>
              )}
              {message && (
                <p className="m-0 text-sm font-medium text-primary bg-primary/10 border border-primary/20 px-3 py-2.5 rounded-lg flex items-start gap-2">
                  {message}
                </p>
              )}

              {/* Submit */}
              <button
                id="auth-submit"
                type="submit"
                disabled={submitting}
                className={`w-full py-3 mt-2 rounded-xl border border-transparent font-bold text-[15px] flex items-center justify-center gap-2 text-white bg-primary shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background ${submitting ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer hover:scale-[1.02]'}`}
              >
                {submitting && <Loader2 size={18} className="animate-spin" />}
                {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
              </button>
            </form>

            {/* Footer links */}
            <div className="mt-8 flex flex-col gap-3 items-center">
              {mode === 'signin' && (
                <>
                  <button onClick={() => { setMode('reset'); setError(null); setMessage(null); }}
                    className="bg-transparent border-none text-primary hover:text-primary/80 text-sm font-semibold cursor-pointer transition-colors p-0 outline-none focus-visible:underline">
                    Forgot password?
                  </button>
                  <button onClick={() => { setMode('signup'); setError(null); setMessage(null); }}
                    className="bg-transparent border-none text-muted-foreground hover:text-foreground text-sm cursor-pointer transition-colors p-0 outline-none focus-visible:underline mt-2">
                    Don't have an account? <span className="font-bold text-primary">Sign up</span>
                  </button>
                </>
              )}
              {mode === 'signup' && (
                <button onClick={() => { setMode('signin'); setError(null); setMessage(null); }}
                  className="bg-transparent border-none text-muted-foreground hover:text-foreground text-sm cursor-pointer transition-colors p-0 outline-none focus-visible:underline">
                  Already have an account? <span className="font-bold text-primary">Sign in</span>
                </button>
              )}
              {mode === 'reset' && (
                <button onClick={() => { setMode('signin'); setError(null); setMessage(null); }}
                  className="bg-transparent border-none text-primary hover:text-primary/80 text-sm font-semibold cursor-pointer transition-colors p-0 outline-none focus-visible:underline flex items-center gap-1.5">
                  ← Back to sign in
                </button>
              )}
            </div>
          </div>

          <p className="text-center mt-6 text-[10px] font-bold text-muted-foreground/50 tracking-widest uppercase">
            © 2026 TimeLog · Operational Intelligence
          </p>
        </div>
      </div>
    </GlowBackground>
  )
}
