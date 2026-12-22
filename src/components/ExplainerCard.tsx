import { useAppStore } from '../state/store';
import { IconLightbulb, IconSparkles } from './Icons';

const KIND_LABEL: Record<string, string> = {
  assign: 'ASSIGNMENT',
  sanitize: 'CLEAN INPUT',
  guard: 'VALIDATION GATE',
  branch: 'BRANCH',
  loop: 'LOOP',
  die: 'STOP',
  echo: 'RESPONSE',
  connect: 'MYSQL CONNECT',
  prepare: 'PREPARE',
  bind: 'BIND PARAM',
  execute: 'EXECUTE',
  query: 'QUERY',
  session: 'SESSION',
  cookie: 'COOKIE',
  close: 'CLOSE',
  return: 'FUNCTION RETURN',
  done: 'FINISHED',
  error: 'ERROR',
  exprstmt: 'STATEMENT',
};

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
  const setLanguage = useAppStore((s) => s.setLanguage);

  const step = cursor >= 0 && cursor < steps.length ? steps[cursor] : null;
  let eyebrow = 'READY WHEN YOU ARE';
  let text = '';
  let tip: string | null = null;
  let badge: string | null = null;
  let tone = 'idle';

  if (step) {
    eyebrow = KIND_LABEL[step.kind] || 'STEP';
    text = step.explain[language];
    tip = step.tip ? step.tip[language] : null;
    badge = step.kind === 'done' ? 'Finished' : 'Line ' + step.line;
    tone = step.kind === 'error' || step.kind === 'die' ? 'warn' : step.kind === 'done' ? 'done' : 'active';
  } else if (parseErrors.length > 0) {
    eyebrow = 'SYNTAX HINT';
    text = parseErrors[0].friendly + ' (line ' + parseErrors[0].line + ')';
    badge = 'Line ' + parseErrors[0].line;
    tone = 'hint';
  } else if (language === 'zh') {
    text = '按 Run 逐行播放这段 PHP 脚本。输入代码时，右侧舞台会先预览会出场的角色——把它们拖来拖去，搭出你自己的心智模型。';
    tip = '小提示：展开 Client inputs，改一改 URL 参数或表单字段，Browser 节点和请求数据会立刻跟着变。';
  } else {
    text =
      'Press Run to watch this PHP script run line by line. While you type, the stage previews the actors your code will use — drag them around to build your own mental model.';
    tip = 'Tip: open Client inputs and tweak the URL query or form fields — the Browser actor and its payload update instantly.';
  }

  return (
    <div className={'explainer explainer--' + tone} aria-live="polite">
      <div className="explainer-main">
        <div className="explainer-kicker">
          <span className="explainer-icon">
            <IconSparkles size={13} />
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
              <IconLightbulb size={12} />
              {language === 'zh' ? '小提示' : 'TIP'}
            </span>
            <span className="tip-text">
              <RichText text={tip} />
            </span>
          </p>
        ) : null}
      </div>
      <div className="explainer-side">
        <div className="lang-toggle" role="group" aria-label="Explanation language">
          <button type="button" className={language === 'en' ? 'is-on' : ''} onClick={() => setLanguage('en')} aria-pressed={language === 'en'}>
            EN
          </button>
          <button type="button" className={language === 'zh' ? 'is-on' : ''} onClick={() => setLanguage('zh')} aria-pressed={language === 'zh'}>
            中文
          </button>
        </div>
      </div>
    </div>
  );
}
