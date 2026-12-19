import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App.jsx';

class ErrorBoundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    if (this.state.error)
      return (
        <div className="fallback">
          <h1>Let’s try that again.</h1>
          <p>
            Origin could not load. Reopen the side panel or reload the extension from
            chrome://extensions.
          </p>
          <button onClick={() => location.reload()}>Try again</button>
        </div>
      );
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
