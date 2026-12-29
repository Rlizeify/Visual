// Keeps one broken part from blanking the whole site. Wrap a page or a tab;
// change `resetKey` (the path, the tab) to try rendering again.

import { Component, type ReactNode } from 'react'

interface Props {
  resetKey?: string
  /** What to show instead; `retry` renders the children again. */
  fallback: (retry: () => void) => ReactNode
  children: ReactNode
}

export default class ErrorBoundary extends Component<Props, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() { return { broken: true } }

  componentDidCatch(error: unknown) { console.error('[ui] render failed:', error) }

  componentDidUpdate(prev: Props) {
    if (this.state.broken && prev.resetKey !== this.props.resetKey) this.setState({ broken: false })
  }

  render() {
    return this.state.broken ? this.props.fallback(() => this.setState({ broken: false })) : this.props.children
  }
}
