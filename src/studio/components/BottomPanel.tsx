import { useAppStore } from '../../state/store';
import { st } from '../studioI18n';
import { useStudioStore, type PanelTab } from '../studioStore';
import { IconChevronRight, IconX } from '../../components/Icons';

export default function BottomPanel() {
  const language = useAppStore((s) => s.language);
  const open = useStudioStore((s) => s.panelOpen);
  const tab = useStudioStore((s) => s.panelTab);
  const setOpen = useStudioStore((s) => s.setPanelOpen);
  const setTab = useStudioStore((s) => s.setPanelTab);
  const transactions = useStudioStore((s) => s.transactions);
  const sqlLog = useStudioStore((s) => s.sqlLog);
  const errors = useStudioStore((s) => s.errors);
  const session = useStudioStore((s) => s.session);
  const cookies = useStudioStore((s) => s.cookies);
  const jumpToLine = useStudioStore((s) => s.jumpToLine);

  if (!open) {
    return (
      <div className="panel-collapsed">
        <button type="button" className="panel-expand" data-act="panel-open" onClick={() => setOpen(true)}>
          <IconChevronRight size={13} />
          <span>{st(language, 'panelShow')}</span>
        </button>
        <span className="panel-collapsed-meta">
          {st(language, 'ptErrors')} {errors.length} · {st(language, 'ptSql')} {sqlLog.length}
        </span>
      </div>
    );
  }

  const tabs: { id: PanelTab; label: string; count?: number }[] = [
    { id: 'requests', label: st(language, 'ptRequests'), count: transactions.length },
    { id: 'sql', label: st(language, 'ptSql'), count: sqlLog.length },
    { id: 'state', label: st(language, 'ptState') },
    { id: 'errors', label: st(language, 'ptErrors'), count: errors.length },
  ];

  return (
    <section className="bottom-panel" aria-label={st(language, 'panelTitle')}>
      <div className="panel-head">
        <span className="panel-eyebrow">{st(language, 'panelTitle')}</span>
        <div className="panel-tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              data-panel-tab={t.id}
              className={'panel-tab' + (tab === t.id ? ' is-on' : '') + (t.id === 'errors' && errors.length > 0 ? ' has-err' : '')}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {typeof t.count === 'number' ? <span className="panel-tab-count">{t.count}</span> : null}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="panel-close"
          data-act="panel-close"
          title={st(language, 'panelHide')}
          aria-label={st(language, 'panelHide')}
          onClick={() => setOpen(false)}
        >
          <IconX size={13} />
        </button>
      </div>

      <div className="panel-body">
        {tab === 'requests' ? (
          transactions.length === 0 ? (
            <div className="panel-empty">{st(language, 'reqEmpty')}</div>
          ) : (
            transactions.map((tx) => (
              <div className="req-row" key={tx.id}>
                <span className="req-time">{new Date(tx.time).toTimeString().slice(0, 8)}</span>
                <span className="req-chain">
                  {tx.hops.map((h, i) => (
                    <span className="req-hop-wrap" key={i}>
                      {i > 0 ? <span className="req-arrow">→</span> : null}
                      <span className={'req-hop hop--' + h.kind} data-hop={h.method + ' ' + h.path}>
                        <span className="req-method">{h.method}</span>
                        <span className="req-path">{h.path}</span>
                        <span className="req-status">{h.status}</span>
                        {h.location ? (
                          <span className="req-loc">
                            {st(language, 'reqRedirect')} → {h.location}
                          </span>
                        ) : null}
                        {h.kind === 'static' ? <span className="req-kind">{st(language, 'reqStatic')}</span> : null}
                        {h.kind === 'error' ? <span className="req-kind">{st(language, 'reqError')}</span> : null}
                        <span className="req-ms">{Math.round(h.ms)} ms</span>
                      </span>
                    </span>
                  ))}
                </span>
              </div>
            ))
          )
        ) : null}

        {tab === 'sql' ? (
          sqlLog.length === 0 ? (
            <div className="panel-empty">{st(language, 'sqlEmpty')}</div>
          ) : (
            sqlLog.map((q, i) => (
              <div className={'sql-row' + (q.error ? ' is-error' : '')} key={i}>
                <span className="sql-db">{q.db}</span>
                <span className={'sql-action act--' + q.action}>{q.action}</span>
                <code className="sql-text">{q.sql}</code>
                {q.params.length > 0 ? (
                  <span className="sql-params">
                    {st(language, 'sqlParams')} [{q.params.map((p) => JSON.stringify(p)).join(', ')}]
                  </span>
                ) : null}
                <span className="sql-rows">
                  {st(language, 'sqlRows')} {q.rows}
                </span>
                {q.error ? <span className="sql-err">{q.error}</span> : null}
              </div>
            ))
          )
        ) : null}

        {tab === 'state' ? (
          <div className="state-grid">
            <div className="state-card">
              <div className="state-title">{st(language, 'stateSession')}</div>
              {Object.keys(session).length === 0 ? (
                <div className="panel-empty">{st(language, 'stateEmpty')}</div>
              ) : (
                Object.entries(session).map(([k, v]) => (
                  <div className="state-row" key={k}>
                    <span className="state-k">{k}</span>
                    <span className="state-v">{typeof v === 'string' ? v : JSON.stringify(v)}</span>
                  </div>
                ))
              )}
            </div>
            <div className="state-card">
              <div className="state-title">{st(language, 'stateCookies')}</div>
              {Object.keys(cookies).length === 0 ? (
                <div className="panel-empty">{st(language, 'stateEmpty')}</div>
              ) : (
                Object.entries(cookies).map(([k, v]) => (
                  <div className="state-row" key={k}>
                    <span className="state-k">{k}</span>
                    <span className="state-v">{v}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}

        {tab === 'errors' ? (
          errors.length === 0 ? (
            <div className="panel-empty">{st(language, 'errEmpty')}</div>
          ) : (
            errors.map((e, i) => (
              <button
                type="button"
                className="err-row"
                key={i}
                data-err-file={e.file}
                data-err-line={e.line}
                title={st(language, 'errJump')}
                onClick={() => jumpToLine(e.file, e.line)}
              >
                <span className={'err-sev sev--' + e.severity}>{e.severity}</span>
                <span className="err-loc">
                  {e.file || '?'}:{e.line}
                </span>
                <span className="err-msg">{e.message}</span>
              </button>
            ))
          )
        ) : null}
      </div>
    </section>
  );
}
