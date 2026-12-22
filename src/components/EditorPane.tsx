import { useMemo } from 'react';
import { useAppStore } from '../state/store';
import { presetById } from '../engine/presets';
import CodeEditor from './CodeEditor';
import InputsDrawer from './InputsDrawer';
import { IconInfo } from './Icons';

export default function EditorPane() {
  const code = useAppStore((s) => s.code);
  const setCode = useAppStore((s) => s.setCode);
  const cursor = useAppStore((s) => s.cursor);
  const steps = useAppStore((s) => s.result.trace.steps);
  const parseErrors = useAppStore((s) => s.result.parseErrors);
  const selectedNode = useAppStore((s) => s.selectedNode);
  const linkedLines = useAppStore((s) => s.linkedLines);
  const setHoverLine = useAppStore((s) => s.setHoverLine);
  const inputsOpen = useAppStore((s) => s.inputsOpen);
  const presetId = useAppStore((s) => s.presetId);
  const analyzeMs = useAppStore((s) => s.analyzeMs);

  const preset = presetById(presetId);
  const lineCount = useMemo(() => code.split('\n').length, [code]);
  const activeLine = cursor >= 0 && cursor < steps.length ? steps[cursor].line : null;

  const pills = useMemo(() => {
    const map: Record<number, { name: string; value: string }[]> = {};
    if (cursor < 0) return map;
    const byLine: Record<number, Map<string, string>> = {};
    const end = Math.min(cursor, steps.length - 1);
    for (let i = 0; i <= end; i++) {
      const st = steps[i];
      for (const w of st.writes) {
        if (!byLine[st.line]) byLine[st.line] = new Map();
        byLine[st.line].set(w.name, w.value);
      }
    }
    for (const key of Object.keys(byLine)) {
      map[Number(key)] = Array.from(byLine[Number(key)].entries()).map(([name, value]) => ({ name, value }));
    }
    return map;
  }, [cursor, steps]);

  const errorLines = useMemo(() => Array.from(new Set(parseErrors.map((e) => e.line))), [parseErrors]);
  const msText = analyzeMs < 10 ? analyzeMs.toFixed(1) : String(Math.round(analyzeMs));

  return (
    <section className="editor-pane" aria-label="PHP editor and client inputs">
      <div className="editor-chrome">
        <div className="file-tab">
          <span className="php-dot" />
          index.php
        </div>
        <div className="editor-crumb">{preset.title}</div>
        <div className="editor-hint">hover a line → spotlight its actor</div>
      </div>

      <div className="editor-shell">
        <CodeEditor
          code={code}
          onChange={setCode}
          activeLine={activeLine}
          pills={pills}
          linkedLines={linkedLines}
          errorLines={errorLines}
          onHoverLine={setHoverLine}
        />
      </div>

      {parseErrors.length > 0 ? (
        <div className="hints" role="status" aria-live="polite">
          <span className="hints-icon">
            <IconInfo size={13} />
          </span>
          <div className="hints-copy">
            {parseErrors.slice(0, 2).map((e, i) => (
              <span className="hint" key={i}>
                <span className="hint-line">Line {e.line}</span>
                <span>{e.friendly}</span>
              </span>
            ))}
            {parseErrors.length > 2 ? <span className="hint-more">+{parseErrors.length - 2} more hints</span> : null}
          </div>
        </div>
      ) : null}

      {inputsOpen ? <InputsDrawer /> : null}

      <div className="editor-foot">
        <span>line {activeLine != null ? activeLine : '—'}</span>
        <span className="foot-sep">/</span>
        <span>{lineCount} lines</span>
        {selectedNode ? (
          <span className="foot-linked">
            linking: {selectedNode} → {linkedLines.length} line{linkedLines.length === 1 ? '' : 's'}
          </span>
        ) : null}
        <span className="engine-badge" title="C++20 engine compiled to WebAssembly; the script is re-analysed after every edit">
          <span className="engine-led" />
          C++→Wasm · {msText} ms
        </span>
      </div>
    </section>
  );
}
