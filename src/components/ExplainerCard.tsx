import { useAppStore } from '../state/store';
import { KIND_LABEL, lineLabel, pick, tr } from '../i18n';

const TICK = String.fromCharCode(96);

function RichText({ text }: { text: string }) {
  const parts = text.split(TICK);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <code className="inline-code" key={i}>
            {part}
          </code>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

export default function ExplainerCard() {
  const cursor = useAppStore((s) => s.cursor);
  const steps = useAppStore((s) => s.result.trace.steps);
  const parseErrors = useAppStore((s) => s.result.parseErrors);
  const language = useAppStore((s) => s.language);

  const step = cursor >= 0 && cursor < steps.length ? steps[cursor] : null;
  let eyebrow = tr(language, 'exReady');
  let text = '';
  let tip: string | null = null;
  let badge: string | null = null;
  let tone = 'idle';

  if (step) {
    const kindBi = KIND_LABEL[step.kind];
    eyebrow = kindBi ? pick(kindBi, language) : 'STEP';
    text = pick(step.explain, language);
    tip = step.tip ? pick(step.tip, language) : null;
    badge = step.kind === 'done' ? tr(language, 'exFinished') : lineLabel(language, step.line);
    tone = step.kind === 'error' || step.kind === 'die' ? 'warn' : step.kind === 'done' ? 'done' : 'active';
  } else if (parseErrors.length > 0) {
    eyebrow = tr(language, 'exSyntaxHint');
    const suffix = language === 'en' ? ' (line ' + parseErrors[0].line + ')' : '（第 ' + parseErrors[0].line + ' 行）';
    text = pick(parseErrors[0].friendly, language) + suffix;
    badge = lineLabel(language, parseErrors[0].line);
    tone = 'hint';
  } else {
    text = tr(language, 'exIdleText');
    tip = tr(language, 'exIdleTip');
  }

  return (
    <div className={'explainer explainer--' + tone} aria-live="polite">
      <div className="explainer-main">
        <div className="explainer-kicker">
          <span className="explainer-icon">
            <SparkIcon />
          </span>
          <span className="eyebrow">{eyebrow}</span>
          {badge ? <span className="line-badge">{badge}</span> : null}
        </div>
        <p className="explain-text">
          <RichText text={text} />
        </p>
        {tip ? (
          <p className="tip-line">
            <span className="tip-tag">
              <TipIcon />
              {tr(language, 'tipTag')}
            </span>
            <span className="tip-text">
              <RichText text={tip} />
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

function SparkIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </svg>
  );
}

function TipIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3Z" />
    </svg>
  );
}
