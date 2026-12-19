import { useEffect, useRef, useState } from 'react';
import { version } from '../../package.json';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  HelpCircle,
  LockKeyhole,
  Monitor,
  PanelRightClose,
  PanelRightOpen,
  ShieldCheck,
  RotateCw,
  Settings2,
  X,
} from 'lucide-react';
import { client, isExtension } from './client.js';
import { createActiveTabSession } from './active-tab.js';
import { Brand, BrandMark } from './components/Brand.jsx';
import { Sidebar, Hero } from './components/Workspace.jsx';
import { CorsControl, ActiveTab, HeaderRules } from './components/TabControls.jsx';
import { Insights } from './components/Insights.jsx';
import { Dialog } from './components/Dialog.jsx';

export default function App() {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(true);
  const [closing, setClosing] = useState(false);
  const [panelClosed, setPanelClosed] = useState(false);
  const selectedTab = useRef(null);
  const selectionEpoch = useRef(0);
  const sessionRef = useRef(null);
  const sidePanel = document.body.classList.contains('sidepanel-mode');
  const [dialog, setDialog] = useState(null);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState(
    () => !sidePanel && !isExtension && window.innerWidth > 960,
  );
  const enabled = !!state?.enabled;
  const supported = !!state?.supported;
  const needsAccess = !!state?.tab && !state.tab.url && !state.hasAccess;
  const preview = !isExtension;

  useEffect(() => {
    let mounted = true;
    const receive = (value) => {
      if (!mounted) return;
      const id = value.tab?.id;
      if (selectedTab.current !== null && selectedTab.current !== id) {
        setDialog(null);
        setError('');
        setNotice('');
      }
      selectedTab.current = id;
      setState(value);
      setPending(false);
    };
    const fail = (error) => {
      if (!mounted) return;
      selectedTab.current = null;
      setState(null);
      setPending(false);
      setError(error.message);
    };
    if (!isExtension) {
      const refresh = () => client.init().then(receive).catch(fail);
      refresh();
      const changed = (event) => {
        if (event.key === 'origin-preview') refresh();
      };
      window.addEventListener('storage', changed);
      return () => {
        mounted = false;
        window.removeEventListener('storage', changed);
      };
    }
    const session = createActiveTabSession({
      api: chrome,
      read: client.status,
      onState: receive,
      onError: fail,
      onPending: () => {
        selectionEpoch.current++;
        setPending(true);
      },
    });
    sessionRef.current = session;
    session.start();
    return () => {
      mounted = false;
      session.stop();
      sessionRef.current = null;
    };
  }, []);
  useEffect(() => {
    const visible = () => {
      if (!document.hidden) setClosing(false);
    };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pageshow', visible);
    return () => {
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pageshow', visible);
    };
  }, []);
  async function closePanel() {
    if (closing || panelClosed) return;
    setClosing(true);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) await new Promise((resolve) => setTimeout(resolve, 160));
    try {
      await client.closePanel();
      if (preview) setPanelClosed(true);
    } catch (error) {
      setError(`Could not close the panel. ${error.message}`);
    } finally {
      setClosing(false);
    }
  }
  useEffect(() => {
    const escape = (event) => {
      if (sidePanel && event.key === 'Escape' && !event.repeat && !dialog && !panelClosed) {
        event.preventDefault();
        closePanel();
      }
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [sidePanel, dialog, closing, panelClosed]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  async function toggle() {
    if (busy || pending || !supported) return;
    const epoch = selectionEpoch.current;
    const tabId = state.tab.id;
    setBusy(true);
    setError('');
    try {
      const result = await client.setEnabled(tabId, !enabled);
      // A same-tab refresh may finish before permissions resolve. Always reconcile
      // the selected tab after mutation, rather than discarding a successful change.
      if (sessionRef.current) sessionRef.current.refresh();
      else if (selectedTab.current === tabId) setState(result);
    } catch (e) {
      if (selectionEpoch.current === epoch) setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function grantWebsiteAccess() {
    setBusy(true);
    setError('');
    try {
      const granted = await client.requestWebsiteAccess();
      if (!granted)
        throw new Error('Website access was not granted. You can try again when you’re ready.');
      sessionRef.current?.refresh();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function reload() {
    setError('');
    setBusy(true);
    try {
      await client.reload(state.tab.id);
      setNotice(
        preview
          ? 'Preview only — your browser tab was not reloaded.'
          : 'Tab reloaded. Your CORS setting is unchanged.',
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function copyOrigin() {
    try {
      await navigator.clipboard.writeText(state.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice('Clipboard unavailable. You can select and copy the origin.');
    }
  }
  async function saveHeaders(headers) {
    await client.saveHeaders(headers);
    if (sessionRef.current) sessionRef.current.refresh();
    else setState(await client.init());
  }

  if (panelClosed)
    return (
      <div className="panel-reopen">
        <Brand />
        <div className="reopen-symbol">
          <PanelRightOpen size={28} />
        </div>
        <h1>Back to your flow.</h1>
        <p>Closing the panel keeps your tab’s CORS setting exactly as you left it.</p>
        <button className="primary-button" onClick={() => setPanelClosed(false)}>
          <PanelRightOpen size={16} /> Open Origin
        </button>
        <span className="preview-footnote">Interactive side panel preview</span>
      </div>
    );
  return (
    <div className={`app-shell ${closing ? 'is-closing' : ''}`} aria-busy={pending}>
      <Sidebar onDialog={setDialog} />

      <div className="workspace">
        <header className="workspace-header">
          <div className="breadcrumbs">
            <span>{preview ? 'Preview workspace' : 'Workspace'}</span>
            <ChevronRight size={13} />
            <span>Overview</span>
          </div>
          <div className="header-right">
            <span className="privacy-label">
              <LockKeyhole size={12} />
              Private by default
            </span>
            {preview && (
              <a className="panel-preview-link" href="./sidepanel.html">
                Side panel preview <PanelRightOpen size={14} />
              </a>
            )}
            <span className="version-tag">MANIFEST V3</span>
          </div>
        </header>
        <main>
          <div className="mobile-brand">
            <Brand compact />
            <div className="panel-header-actions">
              <button
                className="icon-button"
                title="Preferences"
                aria-label="Preferences"
                onClick={() => setDialog('settings')}
              >
                <Settings2 size={19} />
              </button>
              {sidePanel && (
                <button
                  className="icon-button panel-close"
                  aria-label="Close side panel"
                  title="Close panel · keeps this tab’s setting"
                  onClick={closePanel}
                  disabled={closing}
                >
                  <PanelRightClose size={19} />
                </button>
              )}
            </div>
          </div>
          {sidePanel && (
            <div className="panel-intro">
              <span className="eyebrow">RIGHT BESIDE YOUR WORK</span>
              <h1>Stay in your flow.</h1>
              <p>Your tab. A clear path. A little less friction.</p>
            </div>
          )}
          <Hero />

          <div className="dashboard-grid">
            <div className="primary-column">
              <div className="section-heading">
                <h2>
                  <Monitor size={15} />
                  TAB CONTROL
                </h2>
                <span className="session-label">
                  <span className="tiny-dot" />
                  Current session
                </span>
              </div>
              <CorsControl
                state={state}
                busy={busy || pending}
                needsAccess={needsAccess}
                onToggle={toggle}
              />
              {needsAccess && (
                <div className="access-notice">
                  <p>Connect Origin to your websites. Only tabs you enable are affected.</p>
                  <button
                    className="primary-button"
                    onClick={grantWebsiteAccess}
                    disabled={busy || pending}
                  >
                    Allow website access <ArrowRight size={15} />
                  </button>
                </div>
              )}

              <ActiveTab
                key={state?.tab?.id ?? 'loading'}
                state={state}
                copied={copied}
                onCopy={copyOrigin}
              />

              {error && (
                <div className="error-notice" role="alert">
                  <InfoIcon />
                  <p>{error}</p>
                  <button
                    className="icon-button"
                    aria-label="Dismiss error"
                    onClick={() => setError('')}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
              {!state && error && (
                <button
                  className="text-link"
                  onClick={() => {
                    setError('');
                    if (sessionRef.current) {
                      sessionRef.current.refresh();
                      return;
                    }
                    client
                      .init()
                      .then(setState)
                      .catch((e) => setError(e.message));
                  }}
                >
                  Try connecting again <RotateCw size={13} />
                </button>
              )}
              <button
                className="reload-button"
                onClick={reload}
                disabled={!supported || busy || pending}
              >
                <RotateCw size={16} />
                Reload this tab
                <ArrowRight size={16} />
              </button>
              <p className="reload-hint">
                A fresh start helps. Reload after changing your CORS setting.
              </p>
              <HeaderRules
                state={state}
                expanded={expanded}
                onExpand={() => setExpanded(!expanded)}
                onSettings={() => setDialog('settings')}
              />

              <div className="panel-help">
                <button onClick={() => setDialog('help')}>
                  <HelpCircle size={13} />
                  How it works
                </button>
                <span>v{version} · Manifest V3</span>
              </div>
            </div>

            <Insights enabled={enabled} onHelp={() => setDialog('help')} />
          </div>
          {preview && (
            <div className="preview-banner">
              <div className="preview-indicator">
                <span />
                <span />
                <span />
              </div>
              <p>
                <strong>You’re in the browser preview.</strong>
                <span> Install Origin to handle real requests in Chrome.</span>
              </p>
              <button onClick={() => setDialog('install')}>
                Get set up
                <ArrowRight size={14} />
              </button>
            </div>
          )}
          {sidePanel && (
            <div className="panel-bottom">
              <div className="panel-scope-note">
                <ShieldCheck size={17} />
                <div>
                  <strong>Just this tab. Just this session.</strong>
                  <p>
                    Close the panel and keep building.
                    <br />
                    Your CORS setting stays in place.
                  </p>
                </div>
              </div>
              <div className="panel-status-line">
                <span>
                  <span className="tiny-dot" />
                  {preview
                    ? 'Interactive preview'
                    : pending
                      ? 'Syncing with your tab…'
                      : 'Connected to your browser'}
                </span>
                <span>100% local</span>
              </div>
            </div>
          )}
          <footer className="workspace-footer">
            <span>
              <BrandMark />A little less friction, a lot more possibility.
            </span>
            <button onClick={() => setDialog('help')}>
              Built for developers
              <ArrowUpRight size={12} />
            </button>
          </footer>
        </main>
      </div>
      {notice && (
        <div className="toast" role="status">
          <Check size={16} />
          {notice}
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => setNotice('')}
          >
            <X size={14} />
          </button>
        </div>
      )}
      <div className="sr-only" aria-live="polite">
        {state
          ? `CORS handling ${enabled ? 'enabled' : 'disabled'} for ${state.origin || 'this tab'}.`
          : 'Loading tab state.'}
      </div>
      {dialog && (
        <Dialog
          key={dialog}
          kind={dialog}
          close={() => setDialog(null)}
          customHeaders={state?.customHeaders}
          saveHeaders={saveHeaders}
          isPreview={preview}
        />
      )}
    </div>
  );
}
function InfoIcon() {
  return <HelpCircle size={17} />;
}
