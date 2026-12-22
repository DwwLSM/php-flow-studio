import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../state/store';
import { presets } from '../engine/presets';
import { LANGS, presetText, tr } from '../i18n';
import { IconChevronDown, IconLayout, IconLogo, IconSliders } from './Icons';
import SettingsMenu from './SettingsMenu';

export default function Header() {
  const presetId = useAppStore((s) => s.presetId);
  const selectPreset = useAppStore((s) => s.selectPreset);
  const inputsOpen = useAppStore((s) => s.inputsOpen);
  const setInputsOpen = useAppStore((s) => s.setInputsOpen);
  const resetLayout = useAppStore((s) => s.resetLayout);
  const inputs = useAppStore((s) => s.inputs);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const current = presets.find((p) => p.id === presetId) || presets[0];
  const currentIndex = Math.max(0, presets.findIndex((p) => p.id === current.id));
  const curText = presetText(current.id, language);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && e.target instanceof Element && !menuRef.current.contains(e.target)) setOpen(false);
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

  const paramCount = inputs.get.length + inputs.post.length;

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">
          <IconLogo size={20} />
        </div>
        <div className="brand-text">
          <div className="brand-name">PHP Flow Studio</div>
          <div className="brand-sub">{tr(language, 'brandSub')}</div>
        </div>
      </div>

      <div className="preset-picker" ref={menuRef}>
        <button
          type="button"
          className={'preset-btn' + (open ? ' is-open' : '')}
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span className="preset-num">{String(currentIndex + 1).padStart(2, '0')}</span>
          <span className="preset-copy">
            <span className="preset-title">{curText.title}</span>
            <span className="preset-sub">{curText.subtitle}</span>
          </span>
          <IconChevronDown size={16} />
        </button>
        {open ? (
          <div className="preset-menu" role="listbox" aria-label={tr(language, 'presetMenuAria')}>
            {presets.map((p, i) => {
              const text = presetText(p.id, language);
              return (
                <button
                  type="button"
                  key={p.id}
                  role="option"
                  data-preset={p.id}
                  aria-selected={p.id === current.id}
                  className={'preset-item' + (p.id === current.id ? ' is-active' : '')}
                  onClick={() => {
                    selectPreset(p.id);
                    setOpen(false);
                  }}
                >
                  <span className="preset-num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="preset-copy">
                    <span className="preset-title">{text.title}</span>
                    <span className="preset-sub">{text.subtitle}</span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className={'btn btn--inputs' + (inputsOpen ? ' is-on' : '')}
          data-act="inputs"
          onClick={() => setInputsOpen(!inputsOpen)}
          aria-expanded={inputsOpen}
        >
          <IconSliders size={16} />
          <span className="btn-label">{tr(language, 'clientInputs')}</span>
          <span className="count-pill">{paramCount}</span>
        </button>
        <button type="button" className="btn btn--layout" data-act="layout" onClick={resetLayout}>
          <IconLayout size={16} />
          <span className="btn-label">{tr(language, 'autoLayout')}</span>
        </button>
        <div className="lang-switch" role="group" aria-label={tr(language, 'langAria')}>
          {LANGS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-lang={opt.id}
              className={language === opt.id ? 'is-on' : ''}
              onClick={() => setLanguage(opt.id)}
              aria-pressed={language === opt.id}
              title={opt.label}
            >
              {opt.short}
            </button>
          ))}
        </div>
        <SettingsMenu mode="theater" />
      </div>
    </header>
  );
}
