import { Component, type ReactNode } from 'react';
import { STORAGE_KEY } from '../store/graph';

/** Last line of defence: a broken saved pipeline must not leave a blank page for good. */
export class Recover extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  reset = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } finally {
      location.reload();
    }
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="recover" role="alert">
        <h1>Something went wrong</h1>
        <p>The canvas could not be shown. Resetting restores the example pipeline.</p>
        <button type="button" className="primary" onClick={this.reset}>Reset demo</button>
      </div>
    );
  }
}
