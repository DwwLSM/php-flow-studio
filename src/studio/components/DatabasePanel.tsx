import { useState } from 'react';
import { useAppStore } from '../../state/store';
import { st, stf } from '../studioI18n';
import { useStudioStore } from '../studioStore';
import type { AdminQueryResult } from '../runtime/phpRuntime';
import { IconDatabase, IconDownload, IconPlay, IconRefresh, IconTrash } from '../../components/Icons';

export default function DatabasePanel() {
  const language = useAppStore((s) => s.language);
  const dbInfo = useStudioStore((s) => s.dbInfo);
  const refresh = useStudioStore((s) => s.refreshDbInfo);
  const reset = useStudioStore((s) => s.resetDatabase);
  const exportSchema = useStudioStore((s) => s.exportSchema);
  const runSql = useStudioStore((s) => s.runSql);
  const [sqlDb, setSqlDb] = useState('');
  const [sqlText, setSqlText] = useState('SELECT * FROM users');
  const [result, setResult] = useState<AdminQueryResult | null>(null);
  const [busy, setBusy] = useState(false);

  const activeDb = sqlDb && dbInfo.some((d) => d.id === sqlDb) ? sqlDb : dbInfo[0]?.id || '';

  const exec = async () => {
    if (!activeDb || !sqlText.trim() || busy) return;
    setBusy(true);
    try {
      const res = await runSql(activeDb, sqlText);
      setResult(res);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel-scroll db-panel">
      <div className="side-head">
        <span className="side-title">{st(language, 'dbTitle')}</span>
        <div className="side-actions">
          <button type="button" className="side-act" data-act="db-refresh" title={st(language, 'dbRefresh')} aria-label={st(language, 'dbRefresh')} onClick={() => void refresh()}>
            <IconRefresh size={13} />
          </button>
          <button type="button" className="side-act" data-act="db-reset" title={st(language, 'dbReset')} aria-label={st(language, 'dbReset')} onClick={() => void reset()}>
            <IconTrash size={13} />
          </button>
        </div>
      </div>

      {dbInfo.length === 0 ? (
        <div className="side-empty db-empty-hint">
          <IconDatabase size={18} />
          <span>{st(language, 'dbEmpty')}</span>
        </div>
      ) : (
        dbInfo.map((db) => (
          <section className="db-card" key={db.id} data-db={db.id}>
            <div className="db-card-head">
              <span className="db-card-host">{db.host}</span>
              <span className="db-card-name">{db.db}</span>
            </div>
            <div className="db-card-file">{db.id}</div>
            {db.tables.length === 0 ? (
              <div className="side-empty">{st(language, 'dbNoRows')}</div>
            ) : (
              db.tables.map((t) => (
                <div className="db-table-card" key={t.name} data-table={t.name}>
                  <div className="db-table-head">
                    <span className="db-table-title">{t.name}</span>
                    <span className="db-table-count">{stf(language, 'dbRowsCount', { n: t.count })}</span>
                  </div>
                  <div className="db-cols">
                    {t.columns.map((c) => (
                      <span className={'db-col' + (c.pk ? ' is-pk' : '')} key={c.name}>
                        {c.pk ? <span className="db-col-pk">{st(language, 'dbPk')}</span> : null}
                        {c.name}
                      </span>
                    ))}
                  </div>
                  {t.rows.length === 0 ? (
                    <div className="side-empty">{st(language, 'dbNoRows')}</div>
                  ) : (
                    <div className="db-grid-wrap">
                      <table className="db-grid">
                        <thead>
                          <tr>
                            {t.columns.map((c) => (
                              <th key={c.name}>{c.name}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {t.rows.map((row, i) => (
                            <tr key={i}>
                              {t.columns.map((c) => (
                                <td key={c.name} title={row[c.name] == null ? '' : String(row[c.name])}>
                                  {row[c.name] == null ? '' : String(row[c.name])}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        ))
      )}

      <div className="side-sep" />
      <div className="side-section-title">{st(language, 'dbQuickTitle')}</div>
      <div className="quick-sql">
        {dbInfo.length > 1 ? (
          <select className="quick-select" value={activeDb} aria-label={st(language, 'dbPick')} onChange={(e) => setSqlDb(e.target.value)}>
            {dbInfo.map((d) => (
              <option key={d.id} value={d.id}>
                {d.host} · {d.db}
              </option>
            ))}
          </select>
        ) : null}
        <textarea
          className="quick-input"
          rows={2}
          spellCheck={false}
          value={sqlText}
          placeholder={st(language, 'dbQuickPlaceholder')}
          aria-label={st(language, 'dbQuickTitle')}
          onChange={(e) => setSqlText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void exec();
          }}
        />
        <button type="button" className="quick-run" data-act="db-run-sql" disabled={!activeDb || busy} onClick={() => void exec()}>
          <IconPlay size={12} />
          <span>{st(language, 'dbRun')}</span>
        </button>
        {result ? (
          <div className={'quick-result' + (result.ok ? '' : ' is-error')} data-result={result.ok ? 'ok' : 'error'}>
            {!result.ok ? (
              <span className="quick-error">{result.error}</span>
            ) : result.kind === 'rows' ? (
              result.rows && result.rows.length > 0 ? (
                <div className="db-grid-wrap">
                  <table className="db-grid">
                    <thead>
                      <tr>
                        {(result.columns || []).map((c) => (
                          <th key={c}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.map((row, i) => (
                        <tr key={i}>
                          {(result.columns || []).map((c) => (
                            <td key={c} title={row[c] == null ? '' : String(row[c])}>
                              {row[c] == null ? '' : String(row[c])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <span className="quick-note">{st(language, 'dbQuickEmpty')}</span>
              )
            ) : (
              <span className="quick-note">{stf(language, 'dbAffected', { n: result.affected ?? 0 })}</span>
            )}
          </div>
        ) : null}
      </div>

      <button type="button" className="db-export" data-act="db-export-schema" onClick={() => void exportSchema()}>
        <IconDownload size={13} />
        <span>{st(language, 'dbExportSchema')}</span>
      </button>
    </div>
  );
}
