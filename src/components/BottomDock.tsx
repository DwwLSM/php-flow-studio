import type { CSSProperties } from 'react';
import { SPEEDS, useAppStore } from '../state/store';
import ExplainerCard from './ExplainerCard';
import { IconPause, IconPlay, IconReset, IconStepBack, IconStepForward } from './Icons';

export default function BottomDock() {
  const cursor = useAppStore((s) => s.cursor);
  const playing = useAppStore((s) => s.playing);
  const steps = useAppStore((s) => s.result.trace.steps);
  const speed = useAppStore((s) => s.speed);
  const liveMode = useAppStore((s) => s.liveMode);
  const runOrPause = useAppStore((s) => s.runOrPause);
  const stepForward = useAppStore((s) => s.stepForward);
  const stepBack = useAppStore((s) => s.stepBack);
  const reset = useAppStore((s) => s.reset);
  const setCursor = useAppStore((s) => s.setCursor);
  const setSpeed = useAppStore((s) => s.setSpeed);
  const setLiveMode = useAppStore((s) => s.setLiveMode);

  const last = steps.length - 1;
  const hasSteps = last >= 0;
  const runLabel = playing ? 'Pause' : !hasSteps ? 'Run' : cursor >= last ? 'Replay' : cursor >= 0 ? 'Resume' : 'Run';
  const progress = last > 0 ? (Math.max(cursor, 0) / last) * 100 : 0;

  return (
    <footer className="dock" aria-label="Playback controls and explanation">
      <div className="dock-row">
        <div className="transport" role="group" aria-label="Playback controls">
          <button
            type="button"
            className="tbtn"
            onClick={reset}
            disabled={cursor < 0 && !playing}
            title="Reset to preview"
            aria-label="Reset"
          >
            <IconReset size={17} />
          </button>
          <button type="button" className="tbtn" onClick={stepBack} disabled={cursor < 0} title="Step back" aria-label="Step back">
            <IconStepBack size={15} />
          </button>
          <button
            type="button"
            className={'tbtn tbtn--run' + (playing ? ' is-playing' : '')}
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
            onClick={stepForward}
            disabled={!hasSteps || cursor >= last}
            title="Step forward"
            aria-label="Step forward"
          >
            <IconStepForward size={15} />
          </button>
        </div>

        <div className="timeline">
          <div className="timeline-head">
            <span className="eyebrow">TIMELINE</span>
            <span className="step-count">
              {hasSteps ? (cursor < 0 ? 'Preview · ' + steps.length + ' steps' : 'Step ' + (cursor + 1) + ' / ' + steps.length) : 'Nothing to run yet'}
            </span>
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
            aria-label="Playback position"
          />
        </div>

        <div className="speed-block">
          <span className="eyebrow">SPEED</span>
          <div className="speed-seg" role="group" aria-label="Playback speed">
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

        <label className="live-toggle" title="Preview actors as you type, before pressing Run">
          <input type="checkbox" checked={liveMode} onChange={(e) => setLiveMode(e.target.checked)} />
          <span className="switch" aria-hidden="true">
            <span className="knob" />
          </span>
          <span className="live-copy">
            <span className="live-title">Live as you type</span>
            <span className="live-sub">preview actors before Run</span>
          </span>
        </label>
      </div>

      <ExplainerCard />
    </footer>
  );
}
