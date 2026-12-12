'use client'

import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Button } from '@/components/ui/Button'

// Props keep the boundary reusable without coupling it to one page
export interface ErrorBoundaryProps {
  children: ReactNode
  fallback?: ReactNode
  title?: string
  description?: string
  onReset?: () => void
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

// Friendly inline error panel used by pages and API failures
export function ErrorState({
  title = 'Something went wrong',
  description = 'Please try again. If the problem continues, refresh the page.',
  onRetry,
  retryLabel = 'Try again',
}: {
  title?: string
  description?: string
  onRetry?: () => void
  retryLabel?: string
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-4 rounded-card border border-red-100 bg-white px-6 py-12 text-center shadow-card"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-2xl" aria-hidden="true">
        ⚠️
      </span>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        <p className="max-w-md text-sm text-ink-muted">{description}</p>
      </div>
      {onRetry && (
        <Button onClick={onRetry} size="sm">
          {retryLabel}
        </Button>
      )}
    </div>
  )
}

// Catches render errors so one broken widget never blanks the whole app
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MessMate UI error:', error, info.componentStack)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
    this.props.onReset?.()
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    if (this.props.fallback) {
      return this.props.fallback
    }

    return (
      <ErrorState
        title={this.props.title}
        description={
          this.props.description ||
          this.state.error?.message ||
          'An unexpected error interrupted this page.'
        }
        onRetry={this.handleReset}
      />
    )
  }
}
