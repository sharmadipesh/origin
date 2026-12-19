import {
  ArrowUpRight,
  BookOpen,
  HelpCircle,
  Layers2,
  Leaf,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { Brand } from './Brand.jsx';
import { version } from '../../../package.json';

export function Sidebar({ onDialog }) {
  return (
    <aside className="sidebar">
      <Brand />
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">
        <button className="nav-item selected" aria-current="page">
          <Layers2 size={18} />
          Overview
          <span className="nav-dot" />
        </button>
        <button className="nav-item" onClick={() => onDialog('settings')}>
          <SlidersHorizontal size={18} />
          Preferences
        </button>
        <button className="nav-item" onClick={() => onDialog('install')}>
          <BookOpen size={18} />
          Setup guide
          <ArrowUpRight size={13} className="nav-end" />
        </button>
      </nav>
      <div className="sidebar-bottom">
        <div className="local-card">
          <div className="local-card-icon">
            <Leaf size={20} />
          </div>
          <h3>Local. By design.</h3>
          <p>
            No proxies. No accounts.
            <br />
            Just you and your browser.
          </p>
          <span>
            <span className="tiny-dot" />
            100% on your device
          </span>
        </div>
        <button className="nav-item help-nav" onClick={() => onDialog('help')}>
          <HelpCircle size={17} />A little help
          <ArrowUpRight size={13} className="nav-end" />
        </button>
        <div className="sidebar-footer">
          <span>Made for your flow.</span>
          <span>v{version}</span>
        </div>
      </div>
    </aside>
  );
}

export function Hero() {
  return (
    <section className="hero">
      <div>
        <div className="hero-eyebrow">
          <span className="tiny-dot" />
          LESS FRICTION. MORE BUILDING.
        </div>
        <h1>
          Cross origins.
          <br />
          <span>Keep your flow.</span>
        </h1>
        <p>
          Your localhost and the rest of the internet.
          <br className="desktop-break" /> Finally, on speaking terms.
        </p>
      </div>
      <div className="hero-note">
        <div className="hero-note-icon">
          <Sparkles size={18} />
        </div>
        <span>
          A small switch.
          <br />A smoother workday.
        </span>
        <svg viewBox="0 0 65 45" fill="none" aria-hidden="true">
          <path
            d="M5 5c45-5 53 15 41 23-10 7-19-4-7-6 14-2 19 8 16 17m-8-6 8 7 5-10"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </section>
  );
}
