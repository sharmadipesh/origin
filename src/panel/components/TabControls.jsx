import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Globe2,
  LoaderCircle,
  Power,
  ShieldCheck,
} from 'lucide-react';
import { METHODS } from '../../shared/rules.js';

export function CorsControl({ state, busy, needsAccess = false, onToggle }) {
  const enabled = !!state?.enabled;
  const supported = !!state?.supported;
  return (
    <section
      className={`control-card ${enabled ? 'is-on' : ''} ${!supported && state ? 'unsupported' : ''}`}
      aria-labelledby="control-title"
    >
      <div className="control-top">
        <div className="control-symbol">
          <Power size={20} />
        </div>
        <span className={`status-pill ${enabled ? 'on' : ''}`}>
          <span />
          {busy ? 'UPDATING' : !state ? 'CONNECTING' : enabled ? 'ENABLED' : 'STANDBY'}
        </span>
      </div>
      <div className="control-main">
        <div>
          <h2 id="control-title">
            {!state ? (
              'Getting things ready.'
            ) : needsAccess ? (
              'Let’s get connected.'
            ) : !supported ? (
              'A web tab, please.'
            ) : enabled ? (
              <>
                You’re clear
                <br />
                to connect.
              </>
            ) : (
              <>
                Your next request,
                <br />
                without the friction.
              </>
            )}
          </h2>
          <p>
            {needsAccess
              ? 'Allow website access to control this tab.'
              : !supported && state
                ? 'Open a regular web page to use Origin.'
                : enabled
                  ? 'CORS headers are handled. Go build something.'
                  : 'Enable CORS handling and get back to building.'}
          </p>
        </div>
        <button
          className="toggle"
          role="switch"
          aria-checked={enabled}
          aria-label="CORS handling for this tab"
          disabled={busy || !supported}
          onClick={onToggle}
        >
          <span className="toggle-thumb">
            {busy ? (
              <LoaderCircle size={19} className="spin" />
            ) : enabled ? (
              <Check size={20} strokeWidth={2.5} />
            ) : (
              <Power size={18} />
            )}
          </span>
        </button>
      </div>
      <div className="control-bottom">
        <span>
          <ShieldCheck size={14} />
          Only this tab. Always.
        </span>
        <span className="state-caption">
          {enabled ? 'YOU’RE IN FLOW' : 'READY WHEN YOU ARE'}
          <ArrowUpRight size={13} />
        </span>
      </div>
    </section>
  );
}

export function ActiveTab({ state, copied, onCopy }) {
  const supported = !!state?.supported;
  return (
    <section className="tab-card" aria-label="Selected tab">
      <div className="tab-icon">
        <Globe2 size={20} />
      </div>
      <div className="tab-info">
        <div className="tab-title">
          {state?.tab?.title ||
            (state ? (supported ? 'Untitled tab' : 'Current tab') : 'Finding your tab…')}
          {supported && (
            <span className="tab-type">
              {state.origin.includes('localhost') || state.origin.includes('127.0.0.1')
                ? 'LOCAL'
                : 'WEB'}
            </span>
          )}
        </div>
        <span className="tab-origin">{state?.origin || 'Select an HTTP or HTTPS page'}</span>
      </div>
      {state?.origin && (
        <button
          className="icon-button copy-button"
          onClick={onCopy}
          aria-label="Copy tab origin"
          title="Copy origin"
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
        </button>
      )}
    </section>
  );
}

export function HeaderRules({ state, expanded, onExpand, onSettings }) {
  return (
    <div className="rules-panel">
      <button
        className="rules-heading"
        onClick={onExpand}
        aria-expanded={expanded}
        aria-controls="rules-content"
      >
        <span>
          <Code2 size={17} />
          <span>
            Under the hood<small>The headers doing the heavy lifting</small>
          </span>
        </span>
        <ChevronDown size={16} className={expanded ? 'rotate' : ''} />
      </button>
      <div className="rules-content" id="rules-content" hidden={!expanded}>
        <div>
          <span>Allowed origin</span>
          <code>{state?.origin || 'Current tab origin'}</code>
        </div>
        <div>
          <span>Credentials</span>
          <code>true</code>
        </div>
        <div>
          <span>HTTP methods</span>
          <code>{METHODS}</code>
        </div>
        <div>
          <span>Request headers</span>
          <code>Common headers{state?.customHeaders ? ' + custom' : ' included'}</code>
        </div>
        <button className="text-link" onClick={onSettings}>
          Customize allowed headers <ArrowUpRight size={13} />
        </button>
        <p>
          Applied to network fetch / XHR responses when enabled. No outbound headers are rewritten.
        </p>
      </div>
    </div>
  );
}
