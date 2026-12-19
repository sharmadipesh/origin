import { useEffect, useRef, useState } from 'react';
import {
  X,
  ArrowUpRight,
  Check,
  Copy,
  Terminal,
  Puzzle,
  FolderOpen,
  ShieldCheck,
  SlidersHorizontal,
  Info,
} from 'lucide-react';
import { DEFAULT_HEADERS } from '../../shared/rules.js';

export function Dialog({ kind, close, customHeaders, saveHeaders, isPreview }) {
  const ref = useRef(null);
  const [headers, setHeaders] = useState(customHeaders || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    ref.current.showModal();
    const dialog = ref.current;
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);
  const settings = kind === 'settings';
  const install = kind === 'install';
  async function save(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await saveHeaders(headers);
      setSaved(true);
      setTimeout(() => setSaved(false), 2200);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className="dialog"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-labelledby="dialog-title"
    >
      <div className="dialog-heading">
        <div className="dialog-symbol">
          {settings ? (
            <SlidersHorizontal size={21} />
          ) : install ? (
            <Puzzle size={21} />
          ) : (
            <Info size={21} />
          )}
        </div>
        <button className="icon-button" onClick={close} aria-label="Close dialog">
          <X size={19} />
        </button>
      </div>
      <span className="eyebrow">
        {settings ? 'MAKE IT YOURS' : install ? 'A MINUTE TO SET UP' : 'A LITTLE CONTEXT'}
      </span>
      <h2 id="dialog-title">
        {settings
          ? 'The finer details.'
          : install
            ? 'Meet your new shortcut.'
            : 'Small tool. Clear boundaries.'}
      </h2>
      {settings ? (
        <form onSubmit={save}>
          <p className="dialog-intro">
            The essentials are already covered. Add any custom request headers your API needs.
          </p>
          <label className="field-label" htmlFor="headers">
            Additional allowed headers <span>Optional</span>
          </label>
          <textarea
            id="headers"
            value={headers}
            onChange={(e) => {
              setHeaders(e.target.value);
              setSaved(false);
            }}
            placeholder="x-tenant-id, x-client-id"
            rows={3}
            spellCheck="false"
            maxLength={4096}
          />
          <p className="field-hint">
            Comma-separated names. Applied to all enabled tabs. Clear to restore defaults.
          </p>
          <details className="default-headers">
            <summary>
              Included by default <span>{DEFAULT_HEADERS.length} headers</span>
            </summary>
            <code>{DEFAULT_HEADERS.join(', ')}</code>
          </details>
          <div className="subtle-note">
            <ShieldCheck size={17} />
            <p>
              Your Origin and authentication request headers stay untouched. Only response headers
              are adjusted.
            </p>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary-button" type="submit" disabled={busy}>
            {saved ? (
              <>
                <Check size={17} /> Changes saved
              </>
            ) : busy ? (
              'Saving…'
            ) : (
              'Save preferences'
            )}
          </button>
          {isPreview && (
            <p className="preview-footnote">Preview preferences apply to this demo only.</p>
          )}
        </form>
      ) : install ? (
        <>
          <p className="dialog-intro">
            Origin runs right in Chrome. No account, no server, no detours.
          </p>
          <ol className="install-steps">
            <li>
              <span className="step-number">1</span>
              <div>
                <h3>Build the extension</h3>
                <p>In the project folder, run:</p>
                <div className="command">
                  <Terminal size={14} />
                  <code>npm install && npm run build</code>
                  <button
                    aria-label="Copy build command"
                    className="icon-button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText('npm install && npm run build');
                        setCopied(true);
                      } catch {
                        setError('Copy unavailable. Select the command above.');
                      }
                    }}
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>
              </div>
            </li>
            <li>
              <span className="step-number">2</span>
              <div>
                <h3>Open Chrome Extensions</h3>
                <p>
                  Visit <code>chrome://extensions</code> and turn on <strong>Developer mode</strong>{' '}
                  in the top right.
                </p>
              </div>
            </li>
            <li>
              <span className="step-number">3</span>
              <div>
                <h3>Load it. Pin it. Done.</h3>
                <p>
                  Click <strong>Load unpacked</strong>, select the <code>dist</code> folder, then
                  pin Origin from the puzzle menu.
                </p>
              </div>
            </li>
          </ol>
          <div className="subtle-note">
            <FolderOpen size={18} />
            <p>
              A build is also included in <code>dist/</code>. You can load that folder directly.
            </p>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary-button" onClick={close}>
            Got it <Check size={16} />
          </button>
        </>
      ) : (
        <>
          <p className="dialog-intro">
            Origin adjusts CORS response headers for fetch and XHR requests from the tab you enable.
            Everything stays on your device.
          </p>
          <div className="help-items">
            <div>
              <h3>One tab, one origin.</h3>
              <p>
                Other tabs are unaffected. Reloads keep your setting; navigating to a different
                origin turns it off. Browser restarts start fresh.
              </p>
            </div>
            <div>
              <h3>Preflight needs a response.</h3>
              <p>
                Origin can adjust headers on successful OPTIONS responses. It cannot change a
                rejected 401, 403 or 405 response into a success. Use a local dev proxy when the
                server rejects preflight.
              </p>
            </div>
            <div>
              <h3>Some boundaries stay in place.</h3>
              <p>
                Authentication, cookies, HTTPS, mixed content, CSP, local network permissions and
                service-worker cached responses still follow browser and server rules. Embedded
                frames with another origin are not covered.
              </p>
            </div>
            <div>
              <h3>Access, explained.</h3>
              <p>
                Chrome asks for HTTP(S) website access so Origin can adjust responses from arbitrary
                API hosts. It applies rules only to tabs you enable. No analytics or request
                logging.
              </p>
            </div>
          </div>
          <a
            className="text-link"
            href="https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest"
            target="_blank"
            rel="noreferrer"
          >
            Built on Chrome’s supported APIs <ArrowUpRight size={14} />
          </a>
          <button className="primary-button" onClick={close}>
            Back to your flow
          </button>
        </>
      )}
    </dialog>
  );
}
