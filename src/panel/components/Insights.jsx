import { ArrowUpRight, Check, Layers2, LockKeyhole, Terminal, Zap } from 'lucide-react';
import { ConnectionArt } from './ConnectionArt.jsx';

export function Insights({ enabled, onHelp }) {
  return (
    <aside className="details-column">
      <div className="section-heading">
        <h2>GOOD TO KNOW</h2>
        <span className="small-spark">✳</span>
      </div>
      <section className="flow-card">
        <div className="flow-title">
          <span className="flow-label">A DIRECT CONNECTION</span>
          <ArrowUpRight size={16} />
        </div>
        <ConnectionArt enabled={enabled} />
        <div className="flow-copy">
          <h2>
            One tab.
            <br />
            Zero spillover.
          </h2>
          <p>
            A little freedom for your dev tab.
            <br />
            Business as usual everywhere else.
          </p>
        </div>
        <div className="feature-rows">
          <div>
            <div className="feature-icon">
              <Layers2 size={16} />
            </div>
            <span>
              Isolated to your active tab<small>Your other tabs stay untouched</small>
            </span>
            <Check size={13} />
          </div>
          <div>
            <div className="feature-icon">
              <Zap size={16} />
            </div>
            <span>
              Ready through every reload<small>Until you close or leave this origin</small>
            </span>
            <Check size={13} />
          </div>
          <div>
            <div className="feature-icon">
              <LockKeyhole size={16} />
            </div>
            <span>
              Yours, and yours alone<small>No traffic is sent to a proxy</small>
            </span>
            <Check size={13} />
          </div>
        </div>
      </section>
      <button className="help-card" onClick={onHelp}>
        <div className="help-icon">
          <Terminal size={17} />
        </div>
        <div>
          <h3>Still seeing a CORS error?</h3>
          <p>Some things need a closer look.</p>
        </div>
        <ArrowUpRight size={16} />
      </button>
    </aside>
  );
}
