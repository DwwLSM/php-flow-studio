import { useAppStore } from '../state/store';
import { tr } from '../i18n';
import { glossAttrs } from '../glossary';
import type { QueryPair } from '../engine/types';
import { IconPlus, IconX } from './Icons';

interface PairEditorProps {
  pairs: QueryPair[];
  onChange: (pairs: QueryPair[]) => void;
  keyPlaceholder: string;
  valuePlaceholder: string;
  nameAria: string;
  valueAria: string;
  removeAria: string;
  emptyText: string;
  addText: string;
}

function PairEditor({ pairs, onChange, keyPlaceholder, valuePlaceholder, nameAria, valueAria, removeAria, emptyText, addText }: PairEditorProps) {
  const update = (i: number, patch: Partial<QueryPair>) => onChange(pairs.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  const remove = (i: number) => onChange(pairs.filter((_, idx) => idx !== i));
  const add = () => onChange([...pairs, { key: '', value: '' }]);
  return (
    <div className="pair-editor">
      {pairs.length === 0 ? <div className="empty-line">{emptyText}</div> : null}
      {pairs.map((p, i) => (
        <div className="pair-row" key={i}>
          <input
            className="pair-key"
            value={p.key}
            placeholder={keyPlaceholder}
            spellCheck={false}
            onChange={(e) => update(i, { key: e.target.value })}
            aria-label={nameAria}
          />
          <span className="pair-eq">=</span>
          <input
            className="pair-val"
            value={p.value}
            placeholder={valuePlaceholder}
            spellCheck={false}
            onChange={(e) => update(i, { value: e.target.value })}
            aria-label={valueAria}
          />
          <button type="button" className="pair-x" onClick={() => remove(i)} aria-label={removeAria}>
            <IconX size={12} />
          </button>
        </div>
      ))}
      <button type="button" className="pair-add" onClick={add}>
        <IconPlus size={12} /> {addText}
      </button>
    </div>
  );
}

export default function InputsDrawer() {
  const inputs = useAppStore((s) => s.inputs);
  const setInputs = useAppStore((s) => s.setInputs);
  const setInputsOpen = useAppStore((s) => s.setInputsOpen);
  const language = useAppStore((s) => s.language);

  const toggle = (flag: 'emptyUsername' | 'wrongDbPassword') => {
    setInputs({ ...inputs, flags: { ...inputs.flags, [flag]: !inputs.flags[flag] } });
  };

  return (
    <div className="inputs-drawer" aria-label="client-inputs">
      <div className="drawer-head">
        <div>
          <div className="eyebrow">{tr(language, 'drawerEyebrow')}</div>
          <div className="drawer-title">{tr(language, 'drawerTitle')}</div>
        </div>
        <button type="button" className="icon-btn" onClick={() => setInputsOpen(false)} aria-label={tr(language, 'drawerCloseAria')}>
          <IconX size={15} />
        </button>
      </div>

      <div className="drawer-grid">
        <div className="input-group">
          <div className="group-title">
            <span className="tone-dot sky" />
            {tr(language, 'drawerUrlQuery')}{' '}
            <code className="inline-code" {...glossAttrs('get')}>
              $_GET
            </code>
          </div>
          <PairEditor
            pairs={inputs.get}
            onChange={(get) => setInputs({ ...inputs, get })}
            keyPlaceholder={tr(language, 'drawerPhKey')}
            valuePlaceholder={tr(language, 'drawerPhValue')}
            nameAria={tr(language, 'drawerParamNameAria')}
            valueAria={tr(language, 'drawerParamValueAria')}
            removeAria={tr(language, 'drawerRemoveAria')}
            emptyText={tr(language, 'drawerEmpty')}
            addText={tr(language, 'drawerAdd')}
          />
        </div>
        <div className="input-group">
          <div className="group-title">
            <span className="tone-dot violet" />
            {tr(language, 'drawerFormBody')}{' '}
            <code className="inline-code" {...glossAttrs('post')}>
              $_POST
            </code>
          </div>
          <PairEditor
            pairs={inputs.post}
            onChange={(post) => setInputs({ ...inputs, post })}
            keyPlaceholder={tr(language, 'drawerPhField')}
            valuePlaceholder={tr(language, 'drawerPhValue')}
            nameAria={tr(language, 'drawerParamNameAria')}
            valueAria={tr(language, 'drawerParamValueAria')}
            removeAria={tr(language, 'drawerRemoveAria')}
            emptyText={tr(language, 'drawerEmpty')}
            addText={tr(language, 'drawerAdd')}
          />
        </div>
      </div>

      <div className="edge-toggles">
        <span className="eyebrow">{tr(language, 'drawerEdgeCases')}</span>
        <div className="toggle-row">
          <button
            type="button"
            role="switch"
            data-flag="emptyUsername"
            aria-checked={inputs.flags.emptyUsername}
            className={'edge-toggle' + (inputs.flags.emptyUsername ? ' is-on' : '')}
            onClick={() => toggle('emptyUsername')}
          >
            <span className="switch-dot" />
            <span className="edge-main">
              {tr(language, 'drawerEmptyUser')}
              <span className="edge-sub">{tr(language, 'drawerEmptyUserSub')}</span>
            </span>
          </button>
          <button
            type="button"
            role="switch"
            data-flag="wrongDbPassword"
            aria-checked={inputs.flags.wrongDbPassword}
            className={'edge-toggle' + (inputs.flags.wrongDbPassword ? ' is-on' : '')}
            onClick={() => toggle('wrongDbPassword')}
          >
            <span className="switch-dot" />
            <span className="edge-main">
              {tr(language, 'drawerWrongPass')}
              <span className="edge-sub">{tr(language, 'drawerWrongPassSub')}</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
