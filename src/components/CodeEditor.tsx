import { useEffect, useRef } from 'react';
import { EditorState, StateEffect, StateField, type Range } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  WidgetType,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  keymap,
  type DecorationSet,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { StreamLanguage, HighlightStyle, syntaxHighlighting, indentOnInput, bracketMatching } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

export interface Pill {
  name: string;
  value: string;
}

interface PhpState {
  inBlockComment: boolean;
}

const KEYWORDS = new Set([
  'if', 'else', 'elseif', 'echo', 'print', 'die', 'exit', 'return', 'new', 'function', 'while',
  'foreach', 'for', 'as', 'switch', 'case', 'default', 'break', 'continue', 'class', 'public',
  'private', 'protected', 'static', 'try', 'catch', 'throw', 'namespace', 'use', 'require',
  'include', 'array', 'and', 'or',
]);

const BUILTINS = new Set([
  'trim', 'ltrim', 'rtrim', 'htmlspecialchars', 'session_start', 'setcookie', 'time', 'strlen',
  'strtolower', 'strtoupper', 'strip_tags', 'intval', 'is_numeric', 'empty', 'isset', 'mysqli',
]);

const BACKSLASH = String.fromCharCode(92);
const OPERATORS = ['->', '=>', '===', '!==', '==', '!=', '<=', '>=', '&&', '||', '??', '+=', '-=', '*=', '/=', '.='];

function isLetter(ch: string | undefined): boolean {
  return !!ch && /[A-Za-z_]/.test(ch);
}

function isWordChar(ch: string | undefined): boolean {
  return !!ch && /[A-Za-z0-9_]/.test(ch);
}

function isDigitChar(ch: string | undefined): boolean {
  return !!ch && ch >= '0' && ch <= '9';
}

const phpLanguage = StreamLanguage.define<PhpState>({
  startState: () => ({ inBlockComment: false }),
  token(stream, state) {
    if (state.inBlockComment) {
      if (stream.skipTo('*/')) {
        stream.match('*/');
        state.inBlockComment = false;
      } else {
        stream.skipToEnd();
      }
      return 'comment';
    }
    if (stream.eatSpace()) return null;
    if (stream.match('//') || stream.match('#')) {
      stream.skipToEnd();
      return 'comment';
    }
    if (stream.match('/*')) {
      state.inBlockComment = true;
      return 'comment';
    }
    if (stream.match('<?php')) return 'meta';
    if (stream.match('<?=')) return 'meta';
    if (stream.match('?>')) return 'meta';

    const ch = stream.peek();
    if (ch === '"' || ch === "'") {
      const quote = ch;
      stream.next();
      while (!stream.eol()) {
        const c = stream.next();
        if (c === BACKSLASH) {
          stream.next();
          continue;
        }
        if (c === quote) break;
      }
      return 'string';
    }
    if (ch === '$') {
      stream.next();
      if (isLetter(stream.peek())) {
        while (isWordChar(stream.peek())) stream.next();
        return 'variable';
      }
      return null;
    }
    if (isDigitChar(ch)) {
      while (isDigitChar(stream.peek()) || stream.peek() === '.') stream.next();
      return 'number';
    }
    if (isLetter(ch)) {
      let word = '';
      while (isWordChar(stream.peek())) word += stream.next();
      const low = word.toLowerCase();
      if (low === 'true' || low === 'false' || low === 'null') return 'bool';
      if (KEYWORDS.has(low)) return 'keyword';
      if (BUILTINS.has(low)) return 'builtin';
      const rest = stream.string.slice(stream.pos).trimStart();
      if (rest.startsWith('(')) return 'def';
      return 'variable';
    }
    for (const op of OPERATORS) {
      if (stream.match(op)) return 'operator';
    }
    if (ch && '+-*/%.=!<>?:'.includes(ch)) {
      stream.next();
      return 'operator';
    }
    if (ch && '{}()[];,'.includes(ch)) {
      stream.next();
      return 'punctuation';
    }
    stream.next();
    return null;
  },
});

const phpHighlight = HighlightStyle.define([
  { tag: t.keyword, color: '#ff8fb3', fontWeight: '600' },
  { tag: [t.bool, t.null], color: '#f6c177' },
  { tag: t.variableName, color: '#8ad8ff' },
  { tag: t.special(t.variableName), color: '#67e8f9' },
  { tag: t.definition(t.variableName), color: '#fbbf24' },
  { tag: t.standard(t.variableName), color: '#c4b5fd' },
  { tag: t.propertyName, color: '#c4b5fd' },
  { tag: t.string, color: '#b7f28b' },
  { tag: t.number, color: '#f6c177' },
  { tag: t.comment, color: '#64748b', fontStyle: 'italic' },
  { tag: t.operator, color: '#f0a6ca' },
  { tag: t.punctuation, color: '#8b9ab5' },
  { tag: t.meta, color: '#64748b' },
]);

const editorTheme = EditorView.theme(
  {
    '&': { color: '#dbe6f6', backgroundColor: 'transparent', fontSize: '13px', height: '100%' },
    '.cm-scroller': {
      fontFamily: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace",
      lineHeight: '1.72',
      overflow: 'auto',
    },
    '.cm-content': { padding: '14px 0 26px', caretColor: '#F8FAFC' },
    '.cm-gutters': { backgroundColor: 'transparent', color: '#4b5b78', border: 'none', paddingLeft: '8px', fontSize: '11px' },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 6px', minWidth: '32px' },
    '.cm-activeLine': { backgroundColor: 'rgba(56, 189, 248, 0.08)' },
    '.cm-activeLineGutter': { backgroundColor: 'rgba(56, 189, 248, 0.09)', color: '#c7d2fe' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#F8FAFC', borderLeftWidth: '2px', marginLeft: '-1px' },
    '&.cm-focused': { outline: 'none' },
    // The child selector is needed to beat CodeMirror's base &dark selection rule.
    '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
      backgroundColor: 'rgba(56, 189, 248, 0.32)',
    },
    '.cm-content ::selection': { backgroundColor: 'rgba(56, 189, 248, 0.32)' },
    '.cm-line': { padding: '0 18px 0 6px' },
    '.cm-matchingBracket': { backgroundColor: 'rgba(167, 139, 250, 0.18)', outline: 'none' },
    '.cm-pills': {
      display: 'inline-flex',
      flexWrap: 'wrap',
      gap: '5px',
      marginLeft: '14px',
      verticalAlign: 'middle',
      userSelect: 'none',
      pointerEvents: 'none',
    },
    '.cm-pill': {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '2px',
      padding: '1px 8px',
      borderRadius: '999px',
      border: '1px solid rgba(125, 211, 252, 0.28)',
      background: 'rgba(14, 116, 144, 0.22)',
      fontSize: '10.5px',
      lineHeight: '16px',
      whiteSpace: 'nowrap',
    },
    '.cm-pill-name': { color: '#7dd3fc' },
    '.cm-pill-val': { color: '#fde68a' },
  },
  { dark: true },
);

interface DecorInput {
  activeLine: number | null;
  pills: Record<number, Pill[]>;
  linkedLines: number[];
  errorLines: number[];
}

const setDecor = StateEffect.define<DecorInput>();

class PillsWidget extends WidgetType {
  constructor(readonly pills: Pill[]) {
    super();
  }

  eq(other: PillsWidget): boolean {
    return JSON.stringify(other.pills) === JSON.stringify(this.pills);
  }

  toDOM(): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'cm-pills';
    for (const p of this.pills) {
      const pill = document.createElement('span');
      pill.className = 'cm-pill';
      const name = document.createElement('span');
      name.className = 'cm-pill-name';
      name.textContent = p.name;
      const value = document.createElement('span');
      value.className = 'cm-pill-val';
      value.textContent = ' = ' + p.value;
      pill.append(name, value);
      wrap.append(pill);
    }
    return wrap;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

function buildDecorations(state: EditorState, input: DecorInput): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  const doc = state.doc;
  const linked = new Set(input.linkedLines);
  const errors = new Set(input.errorLines);
  const lines = new Set<number>();
  if (input.activeLine != null) lines.add(input.activeLine);
  for (const l of input.linkedLines) lines.add(l);
  for (const l of input.errorLines) lines.add(l);
  for (const l of lines) {
    if (l < 1 || l > doc.lines) continue;
    const line = doc.line(l);
    if (input.activeLine === l) ranges.push(Decoration.line({ class: 'exec-line' }).range(line.from));
    else if (linked.has(l)) ranges.push(Decoration.line({ class: 'linked-line' }).range(line.from));
    if (errors.has(l)) ranges.push(Decoration.line({ class: 'error-line' }).range(line.from));
  }
  for (const key of Object.keys(input.pills)) {
    const lineNo = Number(key);
    if (!Number.isFinite(lineNo) || lineNo < 1 || lineNo > doc.lines) continue;
    const pills = input.pills[lineNo];
    if (!pills || pills.length === 0) continue;
    const line = doc.line(lineNo);
    ranges.push(Decoration.widget({ widget: new PillsWidget(pills), side: 1 }).range(line.to));
  }
  return Decoration.set(ranges, true);
}

const decorField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    let next = deco.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setDecor)) next = buildDecorations(tr.state, effect.value);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export interface CodeEditorProps {
  code: string;
  onChange: (code: string) => void;
  activeLine: number | null;
  pills: Record<number, Pill[]>;
  linkedLines: number[];
  errorLines: number[];
  onHoverLine: (line: number | null) => void;
}

export default function CodeEditor({ code, onChange, activeLine, pills, linkedLines, errorLines, onHoverLine }: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const lastHover = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  const onHoverRef = useRef(onHoverLine);
  onChangeRef.current = onChange;
  onHoverRef.current = onHoverLine;

  useEffect(() => {
    if (!hostRef.current) return;
    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: code,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          EditorView.lineWrapping,
          phpLanguage,
          syntaxHighlighting(phpHighlight),
          editorTheme,
          decorField,
          keymap.of([...defaultKeymap, ...historyKeymap]),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) onChangeRef.current(u.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            mousemove(event, v) {
              const pos = v.posAtCoords({ x: event.clientX, y: event.clientY });
              if (pos == null) return;
              const line = v.state.doc.lineAt(pos).number;
              if (lastHover.current !== line) {
                lastHover.current = line;
                onHoverRef.current(line);
              }
            },
            mouseleave() {
              if (lastHover.current !== null) {
                lastHover.current = null;
                onHoverRef.current(null);
              }
            },
          }),
          EditorView.contentAttributes.of({ 'aria-label': 'PHP code editor', spellcheck: 'false' }),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // The editor is created once; callbacks are kept fresh through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (code !== current) {
      view.dispatch({ changes: { from: 0, to: current.length, insert: code } });
    }
  }, [code]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: setDecor.of({ activeLine, pills, linkedLines, errorLines }) });
  }, [activeLine, pills, linkedLines, errorLines]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || activeLine == null) return;
    const total = view.state.doc.lines;
    const line = Math.min(Math.max(activeLine, 1), total);
    view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(line).from, { y: 'center' }) });
  }, [activeLine]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || linkedLines.length === 0) return;
    const total = view.state.doc.lines;
    const line = Math.min(Math.max(linkedLines[0], 1), total);
    view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(line).from, { y: 'center' }) });
  }, [linkedLines]);

  return <div className="code-editor" ref={hostRef} />;
}
