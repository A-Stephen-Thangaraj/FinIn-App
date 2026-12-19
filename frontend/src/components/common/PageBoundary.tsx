import { Component, type ReactNode } from 'react';
import { ErrorState } from './ui';

/** Keeps a crashing page from blanking the whole app. Reset by remounting with a new `key` (the route). */
export class PageBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    return this.state.error
      ? <ErrorState error={{ message: `This page could not be displayed (${this.state.error.message}).` }} />
      : this.props.children;
  }
}
