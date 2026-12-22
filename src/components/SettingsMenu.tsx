import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../state/store';
import { tr } from '../i18n';
import { resetVirtualDatabase } from '../studio/runtime/persistence';
import { useStudioUi } from '../studio/studioUi';
import { IconDatabase, IconGear, IconLink, IconStudio, IconType } from './Icons';

export default function SettingsMenu({ mode }: { mode: 'theater' | 'studio' }) {
  const language = useAppStore((s) => s.language);
  const fontSize = useStudioUi((s) => s.fontSize);
  const toggleFontSize = useStudioUi((s) => s.toggleFontSize);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && e.target instanceof Element && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(null), 1600);
    return () => window.clearTimeout(timer);
  }, [done]);

  const switchMode = () => {
    window.location.hash = mode === 'theater' ? '#/studio' : '#/';
    setOpen(false);
  };

  const resetDb = async () => {
    await resetVirtualDatabase();
    setDone('db');
  };

  const copyLink = async () => {
    const link = window.location.origin + window.location.pathname + '#/studio';
    try {
      await navigator.clipboard.writeText(link);
      setDone('link');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = link;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setDone('link');
      } catch {
        // clipboard unavailable — nothing else to try
      }
      document.body.removeChild(ta);
    }
  };

  return (
    <div className="settings-wrap" ref={ref}>
      <button
        type="button"
        className={'settings-btn' + (open ? ' is-open' : '')}
        data-act="settings"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={tr(language, 'settingsAria')}
        title={tr(language, 'settingsAria')}
        onClick={() => setOpen((v) => !v)}
      >
        <IconGear size={17} />
      </button>
      {open ? (
        <div className="settings-menu" role="menu" aria-label={tr(language, 'settingsAria')}>
          <div className="settings-section">{tr(language, 'settingsMode')}</div>
          <button
            type="button"
            role="menuitem"
            className="settings-item"
            data-act={mode === 'theater' ? 'open-studio' : 'open-theater'}
            onClick={switchMode}
          >
            <span className="settings-ico">
              <IconStudio size={15} />
            </span>
            <span className="settings-copy">
              <span className="settings-label">{mode === 'theater' ? tr(language, 'openStudio') : tr(language, 'backToTheater')}</span>
            </span>
          </button>
          <div className="settings-sep" />
          <div className="settings-section">{tr(language, 'settingsWorkspace')}</div>
          <button type="button" role="menuitem" className="settings-item" data-act="reset-db" onClick={() => void resetDb()}>
            <span className="settings-ico">
              <IconDatabase size={15} />
            </span>
            <span className="settings-copy">
              <span className="settings-label">{tr(language, 'resetDb')}</span>
            </span>
            {done === 'db' ? <span className="settings-ok">✓</span> : null}
          </button>
          <button type="button" role="menuitem" className="settings-item" data-act="copy-studio-link" onClick={() => void copyLink()}>
            <span className="settings-ico">
              <IconLink size={15} />
            </span>
            <span className="settings-copy">
              <span className="settings-label">{done === 'link' ? tr(language, 'copied') : tr(language, 'copyStudioLink')}</span>
            </span>
            {done === 'link' ? <span className="settings-ok">✓</span> : null}
          </button>
          <button
            type="button"
            role="menuitem"
            className="settings-item"
            data-act="font-size"
            onClick={() => {
              toggleFontSize();
              setDone('font');
            }}
          >
            <span className="settings-ico">
              <IconType size={15} />
            </span>
            <span className="settings-copy">
              <span className="settings-label">{tr(language, 'fontSizeLabel')}</span>
            </span>
            <span className="settings-value">{fontSize}px</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
