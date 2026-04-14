import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { supabaseMisconfigured } from './lib/supabase'
import Layout from './components/Layout'
import { ErrorBoundary } from './components/ErrorBoundary'
import AuthPage from './pages/Auth'
import DailyLog from './pages/DailyLog'
import WeeklyView from './pages/WeeklyView'
import Reports from './pages/Reports'
import LearningLog from './pages/LearningLog'
import Settings from './pages/Settings'
import AdminDashboard from './pages/AdminDashboard'
import CalendarPage from './pages/Calendar'
import ManagerReports from './pages/ManagerReports'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 1000 * 60 * 2 },
  },
})

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <div className="text-center">
        <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">Loading TimeLog...</p>
      </div>
    </div>
  )
  if (!user) return <Navigate to="/auth" replace />
  return <Layout>{children}</Layout>
}

function SetupScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-8">
      <div className="max-w-[520px] w-full">
        <div className="text-center mb-8">
          <div className="text-4xl mb-2">⚡</div>
          <h1 className="text-3xl font-extrabold text-foreground mb-2">TimeLog Setup</h1>
          <p className="text-sm text-muted-foreground">Complete the setup to get started</p>
        </div>
        <div className="bg-card backdrop-blur-lg border border-border rounded-2xl shadow-lg p-7">
          <h3 className="font-bold mb-4 flex items-center gap-2 text-foreground">
            <span className="bg-destructive/10 text-destructive w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-extrabold">!</span>
            Missing Supabase Configuration
          </h3>
          <p className="text-sm text-foreground/80 mb-5 leading-relaxed">
            Create a <code className="bg-muted px-1.5 py-0.5 rounded text-xs text-primary font-medium">frontend/.env</code> file with your Supabase credentials:
          </p>
          <pre className="bg-muted border border-border rounded-lg p-4 text-xs text-primary/80 overflow-x-auto mb-5 font-mono">
            {`VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key`}
          </pre>
          <div className="flex flex-col gap-2 text-sm text-muted-foreground">
            <p>📋 Also run the SQL migration in <strong className="text-foreground">supabase/migrations/001_init.sql</strong> in your Supabase SQL editor.</p>
            <p>📖 See <strong className="text-foreground">README.md</strong> for full setup instructions.</p>
          </div>
          <div className="mt-6 p-3.5 bg-accent rounded-lg border border-border text-xs text-muted-foreground">
            Once your <code className="bg-card px-1.5 py-0.5 rounded shadow-sm border border-border">.env</code> is set, restart the dev server with <code className="bg-card px-1.5 py-0.5 rounded shadow-sm border border-border font-mono">npm run dev</code>.
          </div>
        </div>
      </div>
    </div>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/daily" element={<ProtectedRoute><DailyLog /></ProtectedRoute>} />
      <Route path="/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
      <Route path="/weekly" element={<ProtectedRoute><WeeklyView /></ProtectedRoute>} />
      <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
      <Route path="/learning" element={<ProtectedRoute><LearningLog /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
      <Route path="/reports/manager" element={<ProtectedRoute><ManagerReports /></ProtectedRoute>} />
      <Route path="/" element={<Navigate to="/daily" replace />} />
      <Route path="*" element={<Navigate to="/daily" replace />} />
    </Routes>
  )
}

export default function App() {
  if (supabaseMisconfigured) {
    return <SetupScreen />
  }
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <ErrorBoundary>
              <AppRoutes />
            </ErrorBoundary>
            <Toaster
              position="top-right"
              toastOptions={{
                className: '!bg-card !text-foreground !border !border-border !shadow-xl !rounded-xl !p-4 !text-sm',
                success: { iconTheme: { primary: 'var(--primary)', secondary: 'var(--primary-foreground)' } },
                error: { iconTheme: { primary: 'var(--destructive)', secondary: 'var(--destructive-foreground)' } },
              }}
            />
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

