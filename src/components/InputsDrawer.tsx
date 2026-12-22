import { useAppStore } from '../state/store';
import type { QueryPair } from '../engine/types';
import { IconPlus, IconX } from './Icons';

interface PairEditorProps {
  pairs: QueryPair[];
  onChange: (pairs: QueryPair[]) => void;
  keyPlaceholder: string;
}

function PairEditor({ pairs, onChange, keyPlaceholder }: PairEditorProps) {
  const update = (i: number, patch: Partial<QueryPair>) => onChange(pairs.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  const remove = (i: number) => onChange(pairs.filter((_, idx) => idx !== i));
  const add = () => onChange([...pairs, { key: '', value: '' }]);
  return (
    <div className="pair-editor">
      {pairs.length === 0 ? <div className="empty-line">nothing sent</div> : null}
      {pairs.map((p, i) => (
        <div className="pair-row" key={i}>
          <input
            className="pair-key"
            value={p.key}
            placeholder={keyPlaceholder}
            spellCheck={false}
            onChange={(e) => update(i, { key: e.target.value })}
            aria-label="Parameter name"
          />
          <span className="pair-eq">=</span>
          <input
            className="pair-val"
            value={p.value}
            placeholder="value"
            spellCheck={false}
            onChange={(e) => update(i, { value: e.target.value })}
            aria-label="Parameter value"
          />
          <button type="button" className="pair-x" onClick={() => remove(i)} aria-label="Remove parameter">
            <IconX size={12} />
          </button>
        </div>
      ))}
      <button type="button" className="pair-add" onClick={add}>
        <IconPlus size={12} /> Add
      </button>
    </div>
  );
}

export default function InputsDrawer() {
  const inputs = useAppStore((s) => s.inputs);
  const setInputs = useAppStore((s) => s.setInputs);
  const setInputsOpen = useAppStore((s) => s.setInputsOpen);

  const toggle = (flag: 'emptyUsername' | 'wrongDbPassword') => {
    setInputs({ ...inputs, flags: { ...inputs.flags, [flag]: !inputs.flags[flag] } });
  };

  return (
    <div className="inputs-drawer" aria-label="Simulated client inputs">
      <div className="drawer-head">
        <div>
          <div className="eyebrow">SIMULATED CLIENT</div>
          <div className="drawer-title">What the browser sends</div>
        </div>
        <button type="button" className="icon-btn" onClick={() => setInputsOpen(false)} aria-label="Close client inputs">
          <IconX size={15} />
        </button>
      </div>

      <div className="drawer-grid">
        <div className="input-group">
          <div className="group-title">
            <span className="tone-dot sky" />
            URL query <code className="inline-code">$_GET</code>
          </div>
          <PairEditor pairs={inputs.get} onChange={(get) => setInputs({ ...inputs, get })} keyPlaceholder="key" />
        </div>
        <div className="input-group">
          <div className="group-title">
            <span className="tone-dot violet" />
            Form body <code className="inline-code">$_POST</code>
          </div>
          <PairEditor pairs={inputs.post} onChange={(post) => setInputs({ ...inputs, post })} keyPlaceholder="field" />
        </div>
      </div>

      <div className="edge-toggles">
        <span className="eyebrow">EDGE CASES</span>
        <div className="toggle-row">
          <button
            type="button"
            role="switch"
            aria-checked={inputs.flags.emptyUsername}
            className={'edge-toggle' + (inputs.flags.emptyUsername ? ' is-on' : '')}
            onClick={() => toggle('emptyUsername')}
          >
            <span className="switch-dot" />
            <span className="edge-main">
              Empty username
              <span className="edge-sub">forces $_POST['user'] = ""</span>
            </span>
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={inputs.flags.wrongDbPassword}
            className={'edge-toggle' + (inputs.flags.wrongDbPassword ? ' is-on' : '')}
            onClick={() => toggle('wrongDbPassword')}
          >
            <span className="switch-dot" />
            <span className="edge-main">
              Wrong DB password
              <span className="edge-sub">MySQL answers 1045 Access denied</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
