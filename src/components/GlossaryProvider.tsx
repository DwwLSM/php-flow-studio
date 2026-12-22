import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  GLOSSARY,
  glossaryTitle,
  isGlossaryId,
  placeGlossary,
  type GlossPlacement,
  type GlossaryId,
  type Rect,
} from '../glossary';
import { pick } from '../i18n';
import { useAppStore } from '../state/store';
import RichText from './RichText';

const DWELL_MS = 400;
const FOCUS_DWELL_MS = 180;
const CARD_ID = 'glossary-card';

interface OpenState {
  id: GlossaryId;
  triggerEl: HTMLElement;
  anchor: Rect;
}

function rectOf(el: Element): Rect {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function triggerFrom(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest('[data-gloss]');
  return el instanceof HTMLElement ? el : null;
}

/** Keyboard focus only counts when the browser considers it focus-visible. */
function isFocusVisible(el: HTMLElement): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
}

function GlossaryCard({ id, anchor }: { id: GlossaryId; anchor: Rect }) {
  const language = useAppStore((s) => s.language);
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<GlossPlacement | null>(null);
  const entry = GLOSSARY[id];

  // Measure before paint, then clamp to the viewport. Re-runs when the copy
  // (and therefore the card height) changes — e.g. a language switch.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // offsetWidth/offsetHeight are layout sizes, so the enter animation's
    // scale(0.98) transform cannot shrink what we measure and clamp with.
    const next = placeGlossary(
      anchor,
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    );
    setPos((prev) =>
      prev && prev.left === next.left && prev.top === next.top && prev.placement === next.placement ? prev : next,
    );
  }, [anchor, language, id]);

  return createPortal(
    <div
      ref={ref}
      id={CARD_ID}
      role="tooltip"
      data-gloss-card={id}
      className={'glossary-card tone-' + entry.tone + (pos ? (pos.placement === 'top' ? ' is-top' : ' is-bottom') : '')}
      style={{ left: pos ? pos.left : 0, top: pos ? pos.top : 0, visibility: pos ? 'visible' : 'hidden' }}
    >
      <div className="glossary-head">
        <span className="glossary-dot" />
        <span className="glossary-title">{glossaryTitle(entry, language)}</span>
      </div>
      <p className="glossary-body">
        <RichText text={pick(entry.body, language)} />
      </p>
      <p className="glossary-contrast">
        <span>
          <RichText text={pick(entry.contrast, language)} />
        </span>
      </p>
    </div>,
    document.body,
  );
}

/**
 * One delegated provider owns every glossary popover: triggers are plain
 * `data-gloss` attributes, the dwell timer and listeners live here, and a
 * single portal card renders on document.body so it can never be clipped by
 * the canvas or shift layout. Opening a popover re-renders only this provider.
 */
export default function GlossaryProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<OpenState | null>(null);
  const openRef = useRef<OpenState | null>(null);
  openRef.current = open;
  const pendingRef = useRef<HTMLElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const pressedRef = useRef(false);

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      pendingRef.current = null;
    };
    const close = () => {
      if (openRef.current) setOpen(null);
    };
    const schedule = (el: HTMLElement, delay: number) => {
      if (pressedRef.current) return;
      if (pendingRef.current === el) return;
      const cur = openRef.current;
      if (cur && cur.triggerEl === el) return;
      clearTimer();
      pendingRef.current = el;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        pendingRef.current = null;
        const raw = el.getAttribute('data-gloss');
        if (!el.isConnected || !isGlossaryId(raw)) return;
        setOpen({ id: raw, triggerEl: el, anchor: rectOf(el) });
      }, delay);
    };
    const leave = (el: HTMLElement) => {
      if (pendingRef.current === el) clearTimer();
      if (openRef.current && openRef.current.triggerEl === el) setOpen(null);
    };

    const onOver = (e: PointerEvent) => {
      const el = triggerFrom(e.target);
      if (!el) return;
      if (pendingRef.current === el) return;
      const cur = openRef.current;
      if (cur && cur.triggerEl === el) return;
      if (cur) setOpen(null);
      schedule(el, DWELL_MS);
    };
    const onOut = (e: PointerEvent) => {
      const el = triggerFrom(e.target);
      if (!el) return;
      if (triggerFrom(e.relatedTarget) === el) return;
      leave(el);
    };
    const onDown = () => {
      // Drag-aware dismissal: any pointerdown (node drag, click, pane pan) closes.
      pressedRef.current = true;
      clearTimer();
      close();
    };
    const onUp = () => {
      pressedRef.current = false;
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = triggerFrom(e.target);
      if (!el || !isFocusVisible(el)) return;
      schedule(el, FOCUS_DWELL_MS);
    };
    const onFocusOut = (e: FocusEvent) => {
      const el = triggerFrom(e.target);
      if (!el) return;
      if (triggerFrom(e.relatedTarget) === el) return;
      leave(el);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearTimer();
        close();
      }
    };
    const onViewportChange = () => {
      clearTimer();
      close();
    };

    document.addEventListener('pointerover', onOver, true);
    document.addEventListener('pointerout', onOut, true);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('wheel', onViewportChange, true);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
    return () => {
      clearTimer();
      document.removeEventListener('pointerover', onOver, true);
      document.removeEventListener('pointerout', onOut, true);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('wheel', onViewportChange, true);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
    };
  }, []);

  // If the hovered trigger unmounts (stepping past an actor, preset switch),
  // close instead of leaving an orphaned card on screen.
  useEffect(
    () =>
      useAppStore.subscribe(() => {
        const cur = openRef.current;
        if (cur && !cur.triggerEl.isConnected) setOpen(null);
      }),
    [],
  );

  // Describe the trigger with the open card for assistive technologies.
  useEffect(() => {
    if (!open) return;
    open.triggerEl.setAttribute('aria-describedby', CARD_ID);
    return () => {
      open.triggerEl.removeAttribute('aria-describedby');
    };
  }, [open]);

  return (
    <>
      {children}
      {open ? <GlossaryCard key={open.id} id={open.id} anchor={open.anchor} /> : null}
    </>
  );
}

