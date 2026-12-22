import type { CSSProperties } from 'react';
import { SPEEDS, useAppStore } from '../state/store';
import { stepCountLabel, tr } from '../i18n';
import ExplainerCard from './ExplainerCard';
import { IconPause, IconPlay, IconReset, IconStepBack, IconStepForward } from './Icons';

export default function BottomDock() {
  const cursor = useAppStore((s) => s.cursor);
  const playing = useAppStore((s) => s.playing);
  const steps = useAppStore((s) => s.result.trace.steps);
  const speed = useAppStore((s) => s.speed);
  const liveMode = useAppStore((s) => s.liveMode);
  const language = useAppStore((s) => s.language);
  const runOrPause = useAppStore((s) => s.runOrPause);
  const stepForward = useAppStore((s) => s.stepForward);
  const stepBack = useAppStore((s) => s.stepBack);
  const reset = useAppStore((s) => s.reset);
  const setCursor = useAppStore((s) => s.setCursor);
  const setSpeed = useAppStore((s) => s.setSpeed);
  const setLiveMode = useAppStore((s) => s.setLiveMode);

  const last = steps.length - 1;
  const hasSteps = last >= 0;
  const runLabel = playing ? tr(language, 'tPause') : !hasSteps ? tr(language, 'tRun') : cursor >= last ? tr(language, 'tReplay') : cursor >= 0 ? tr(language, 'tResume') : tr(language, 'tRun');
  const progress = last > 0 ? (Math.max(cursor, 0) / last) * 100 : 0;

  return (
    <footer className="dock" aria-label={tr(language, 'dockAria')}>
      <div className="dock-row">
        <div className="transport" role="group" aria-label={tr(language, 'transportAria')}>
          <button
            type="button"
            className="tbtn"
            data-act="reset"
            onClick={reset}
            disabled={cursor < 0 && !playing}
            title={tr(language, 'tResetTitle')}
            aria-label={tr(language, 'tReset')}
          >
            <IconReset size={17} />
          </button>
          <button
            type="button"
            className="tbtn"
            data-act="back"
            onClick={stepBack}
            disabled={cursor < 0}
            title={tr(language, 'tStepBack')}
            aria-label={tr(language, 'tStepBack')}
          >
            <IconStepBack size={15} />
          </button>
          <button
            type="button"
            className={'tbtn tbtn--run' + (playing ? ' is-playing' : '')}
            data-act="run"
            onClick={runOrPause}
            disabled={!hasSteps}
            aria-label={runLabel}
          >
            {playing ? <IconPause size={16} /> : <IconPlay size={16} />}
            <span>{runLabel}</span>
          </button>
          <button
            type="button"
            className="tbtn"
            data-act="forward"
            onClick={stepForward}
            disabled={!hasSteps || cursor >= last}
            title={tr(language, 'tStepForward')}
            aria-label={tr(language, 'tStepForward')}
          >
            <IconStepForward size={15} />
          </button>
        </div>

        <div className="timeline">
          <div className="timeline-head">
            <span className="eyebrow">{tr(language, 'timeline')}</span>
            <span className="step-count">{stepCountLabel(language, cursor, steps.length, hasSteps)}</span>
          </div>
          <input
            type="range"
            className="scrub"
            min={-1}
            max={Math.max(last, 0)}
            step={1}
            value={cursor}
            disabled={!hasSteps}
            onChange={(e) => setCursor(Number(e.target.value))}
            style={{ '--progress': progress + '%' } as CSSProperties}
            aria-label={tr(language, 'scrubAria')}
          />
        </div>

        <div className="speed-block">
          <span className="eyebrow">{tr(language, 'speed')}</span>
          <div className="speed-seg" role="group" aria-label={tr(language, 'speedAria')}>
            {SPEEDS.map((sp) => (
              <button
                type="button"
                key={sp}
                className={'speed-btn' + (speed === sp ? ' is-on' : '')}
                onClick={() => setSpeed(sp)}
                aria-pressed={speed === sp}
              >
                {sp}×
              </button>
            ))}
          </div>
        </div>

        <label className="live-toggle" title={tr(language, 'liveTitleAttr')}>
          <input type="checkbox" checked={liveMode} onChange={(e) => setLiveMode(e.target.checked)} />
          <span className="switch" aria-hidden="true">
            <span className="knob" />
          </span>
          <span className="live-copy">
            <span className="live-title">{tr(language, 'liveTitle')}</span>
            <span className="live-sub">{tr(language, 'liveSub')}</span>
          </span>
        </label>
      </div>

      <ExplainerCard />
    </footer>
  );
}
