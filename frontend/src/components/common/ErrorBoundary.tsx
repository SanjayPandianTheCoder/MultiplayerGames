import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ErrorState } from './States'

interface Props {
  children: ReactNode
  message?: string
}

interface State {
  failed: boolean
}

/** Keeps a crashing lazily-loaded module (e.g. a game client) from taking down the shell. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Rendering failed', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <ErrorState
        message={this.props.message ?? 'This view could not be displayed.'}
        onRetry={() => this.setState({ failed: false })}
      />
    )
  }
}
