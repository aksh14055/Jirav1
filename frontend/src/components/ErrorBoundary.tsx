import React from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
          <div className="max-w-md w-full text-center">
            <div className="w-16 h-16 rounded-2xl bg-destructive/10 flex items-center justify-center mx-auto mb-6">
              <AlertCircle size={28} className="text-destructive" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tighter text-foreground mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-muted-foreground mb-2 leading-relaxed">
              An unexpected error occurred. The details have been logged to the console.
            </p>
            {this.state.error && (
              <pre className="text-left text-[10px] bg-muted/40 border border-border rounded-xl p-3 mb-6 font-mono text-destructive overflow-x-auto">
                {this.state.error.message}
              </pre>
            )}
            <button
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-white font-bold text-sm hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20"
              onClick={() => {
                this.setState({ hasError: false, error: null })
                window.location.reload()
              }}
            >
              <RefreshCw size={16} />
              Reload App
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
