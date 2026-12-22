import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../state/store';
import { presets } from '../engine/presets';
import { IconChevronDown, IconLayout, IconLogo, IconSliders } from './Icons';

export default function Header() {
  const presetId = useAppStore((s) => s.presetId);
  const selectPreset = useAppStore((s) => s.selectPreset);
  const inputsOpen = useAppStore((s) => s.inputsOpen);
  const setInputsOpen = useAppStore((s) => s.setInputsOpen);
  const resetLayout = useAppStore((s) => s.resetLayout);
  const inputs = useAppStore((s) => s.inputs);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const current = presets.find((p) => p.id === presetId) || presets[0];
  const currentIndex = Math.max(0, presets.findIndex((p) => p.id === current.id));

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
          <div className="brand-sub">code → motion sandbox</div>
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
            <span className="preset-title">{current.title}</span>
            <span className="preset-sub">{current.subtitle}</span>
          </span>
          <IconChevronDown size={16} />
        </button>
        {open ? (
          <div className="preset-menu" role="listbox" aria-label="Examples">
            {presets.map((p, i) => (
              <button
                type="button"
                key={p.id}
                role="option"
                aria-selected={p.id === current.id}
                className={'preset-item' + (p.id === current.id ? ' is-active' : '')}
                onClick={() => {
                  selectPreset(p.id);
                  setOpen(false);
                }}
              >
                <span className="preset-num">{String(i + 1).padStart(2, '0')}</span>
                <span className="preset-copy">
                  <span className="preset-title">{p.title}</span>
                  <span className="preset-sub">{p.subtitle}</span>
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className={'btn' + (inputsOpen ? ' is-on' : '')}
          onClick={() => setInputsOpen(!inputsOpen)}
          aria-expanded={inputsOpen}
        >
          <IconSliders size={16} />
          Client inputs
          <span className="count-pill">{paramCount}</span>
        </button>
        <button type="button" className="btn" onClick={resetLayout}>
          <IconLayout size={16} />
          Auto-layout
        </button>
      </div>
    </header>
  );
}
