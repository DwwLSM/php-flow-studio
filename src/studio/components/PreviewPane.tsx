import { useEffect, useState } from 'react';
import { useAppStore } from '../../state/store';
import { st } from '../studioI18n';
import { useStudioStore } from '../studioStore';
import { buildQueryString, parseUrl, resolveUrl } from '../runtime/url';
import { IconChevronLeft, IconChevronRight, IconDevice, IconRefresh, IconStudio } from '../../components/Icons';

export default function PreviewPane() {
  const language = useAppStore((s) => s.language);
  const url = useStudioStore((s) => s.url);
  const doc = useStudioStore((s) => s.doc);
  const docNonce = useStudioStore((s) => s.docNonce);
  const docStatus = useStudioStore((s) => s.docStatus);
  const histIndex = useStudioStore((s) => s.histIndex);
  const histLen = useStudioStore((s) => s.history.length);
  const navBusy = useStudioStore((s) => s.navBusy);
  const mobile = useStudioStore((s) => s.mobilePreview);
  const setMobile = useStudioStore((s) => s.setMobilePreview);
  const setUrl = useStudioStore((s) => s.setUrl);
  const navigate = useStudioStore((s) => s.navigate);
  const back = useStudioStore((s) => s.back);
  const forward = useStudioStore((s) => s.forward);
  const reload = useStudioStore((s) => s.reload);
  const [addr, setAddr] = useState(url);

  useEffect(() => setAddr(url), [url]);

  const attach = (frame: HTMLIFrameElement) => {
    const d = frame.contentDocument;
    if (!d) return;
    // NOTE: events come from the iframe's own realm, so avoid parent-realm
    // `instanceof` checks here — duck-type element access instead.
    d.addEventListener('click', (ev) => {
      const raw = ev.target as Element | null;
      const target = raw && typeof raw.closest === 'function' ? raw.closest('a') : null;
      if (!target) return;
      const href = target.getAttribute('href');
      if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(href)) return;
      ev.preventDefault();
      const s = useStudioStore.getState();
      void s.navigate(resolveUrl(href, s.url), { method: 'GET', push: true });
    });
    d.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const form = ev.target as HTMLFormElement | null;
      if (!form || typeof form.getAttribute !== 'function') return;
      const s = useStudioStore.getState();
      const method = (form.getAttribute('method') || 'GET').toUpperCase();
      const action = form.getAttribute('action') || '';
      const pairs: [string, string][] = [];
      const fields = Array.prototype.slice.call(form.elements || []) as Array<{
        name?: string;
        value?: string;
        type?: string;
        tagName?: string;
        disabled?: boolean;
        checked?: boolean;
      }>;
      for (const el of fields) {
        if (!el || !el.name || el.disabled) continue;
        const tag = (el.tagName || '').toUpperCase();
        const type = (el.type || '').toLowerCase();
        if (tag === 'BUTTON' || type === 'submit' || type === 'button' || type === 'reset' || type === 'image' || type === 'file') continue;
        if ((type === 'checkbox' || type === 'radio') && !el.checked) continue;
        pairs.push([el.name, el.value == null ? '' : String(el.value)]);
      }
      if (method === 'POST') {
        const target = action ? resolveUrl(action, s.url) : s.url.split('?')[0];
        void s.navigate(target, { method: 'POST', post: pairs, push: true });
      } else {
        const base = parseUrl(action ? resolveUrl(action, s.url) : s.url).path;
        void s.navigate(base + buildQueryString(pairs), { method: 'GET', push: true });
      }
    });
  };

  return (
    <section className="preview-pane" aria-label="Live preview">
      <div className="preview-bar">
        <button
          type="button"
          className="pv-btn"
          data-act="pv-back"
          disabled={histIndex <= 0}
          title={st(language, 'pvBack')}
          aria-label={st(language, 'pvBack')}
          onClick={() => void back()}
        >
          <IconChevronLeft size={15} />
        </button>
        <button
          type="button"
          className="pv-btn"
          data-act="pv-forward"
          disabled={histIndex >= histLen - 1}
          title={st(language, 'pvForward')}
          aria-label={st(language, 'pvForward')}
          onClick={() => void forward()}
        >
          <IconChevronRight size={15} />
        </button>
        <button
          type="button"
          className="pv-btn"
          data-act="pv-reload"
          title={st(language, 'pvReload')}
          aria-label={st(language, 'pvReload')}
          onClick={() => void reload()}
        >
          <IconRefresh size={14} />
        </button>
        <form
          className="pv-address"
          onSubmit={(e) => {
            e.preventDefault();
            const v = addr.trim();
            if (!v) return;
            void navigate(v.startsWith('/') ? v : '/' + v, { method: 'GET', push: true });
          }}
        >
          <span className="pv-lock">
            <IconStudio size={11} />
          </span>
          <input
            data-act="pv-url"
            value={addr}
            spellCheck={false}
            aria-label={st(language, 'pvAddress')}
            onChange={(e) => {
              setAddr(e.target.value);
              setUrl(e.target.value);
            }}
          />
          <span className={'pv-status' + (docStatus >= 400 ? ' is-err' : '')}>{docStatus}</span>
        </form>
        <div className="pv-device" role="group">
          <button type="button" data-act="pv-desktop" className={!mobile ? 'is-on' : ''} aria-pressed={!mobile} title={st(language, 'pvDesktop')} onClick={() => setMobile(false)}>
            <IconStudio size={13} />
            <span>{st(language, 'pvDesktop')}</span>
          </button>
          <button type="button" data-act="pv-mobile" className={mobile ? 'is-on' : ''} aria-pressed={mobile} title={st(language, 'pvMobile')} onClick={() => setMobile(true)}>
            <IconDevice size={13} />
            <span>{st(language, 'pvMobile')}</span>
          </button>
        </div>
      </div>
      <div className={'preview-stage' + (mobile ? ' is-mobile' : '') + (navBusy ? ' is-busy' : '')}>
        {doc ? (
          <iframe
            key={docNonce}
            title="Live preview"
            className="preview-frame"
            srcDoc={doc}
            sandbox="allow-same-origin allow-scripts allow-forms"
            onLoad={(e) => attach(e.currentTarget)}
          />
        ) : (
          <div className="preview-empty">{st(language, 'reqEmpty')}</div>
        )}
      </div>
    </section>
  );
}
