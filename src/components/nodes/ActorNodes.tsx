import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Handle, Position, type NodeProps, type NodeTypes } from '@xyflow/react';
import type {
  BrowserData,
  FilterData,
  GateData,
  Language,
  MysqlData,
  ActorKind,
  ResponseData,
  ServerData,
  SessionData,
  SqlData,
} from '../../engine/types';
import { filterRemovedLabel, rowsBadgeLabel, stageLineLabel, tr, ttlLabel, type StrKey } from '../../i18n';
import { glossAttrs } from '../../glossary';
import {
  IconBrowser,
  IconCheck,
  IconDatabase,
  IconFilter,
  IconGate,
  IconLock,
  IconResponse,
  IconServer,
  IconSql,
  IconX,
} from '../Icons';

interface NodeFlags {
  __active?: boolean;
  __spot?: boolean;
  __run?: boolean;
  __line?: number | null;
  __lang?: Language;
  __focus?: boolean;
  __multiDb?: boolean;
  __dbIndex?: number;
}

function langOf(d: NodeFlags): Language {
  return d.__lang || 'en';
}

function clip(s: string, n: number): string {
  if (s.length <= n) return s;
  return s.slice(0, Math.max(0, n - 1)) + '…';
}

function quote(s: string | null | undefined): string {
  return '"' + (s == null ? '' : s) + '"';
}

interface ShellProps {
  type: ActorKind;
  extraClass?: string;
  kicker: string;
  title: string;
  icon: ReactNode;
  chip?: ReactNode;
  selected?: boolean;
  active?: boolean;
  spot?: boolean;
  children: ReactNode;
  handles?: ReactNode;
}

function ActorShell({ type, kicker, title, icon, chip, selected, active, spot, extraClass, children, handles }: ShellProps) {
  const cls = ['actor', 'actor--' + type];
  if (extraClass) cls.push(extraClass);
  if (selected) cls.push('is-selected');
  if (active) cls.push('is-active');
  if (spot) cls.push('is-spot');
  return (
    <div className={cls.join(' ')}>
      {handles}
      <div className="actor-head">
        <span className="actor-icon">{icon}</span>
        <div className="actor-titles">
          <span className="actor-kicker">{kicker}</span>
          <span className="actor-title" {...glossAttrs(type)}>
            {title}
          </span>
        </div>
        {chip ? <span className="actor-chip">{chip}</span> : null}
      </div>
      <div className="actor-body">{children}</div>
    </div>
  );
}

function BrowserNode({ data, selected }: NodeProps) {
  const d = data as unknown as BrowserData & NodeFlags;
  const lang = langOf(d);
  const methodClass = d.method === 'POST' ? 'chip chip--violet' : 'chip chip--sky';
  return (
    <ActorShell
      type="browser"
      kicker={tr(lang, 'actorBrowserKicker')}
      title={tr(lang, 'actorBrowserTitle')}
      icon={<IconBrowser size={16} />}
      chip={<span className={methodClass}>{d.method}</span>}
      selected={selected}
      active={d.__active}
      spot={d.__spot}
      handles={<Handle type="source" position={Position.Right} id="out" className="actor-handle" />}
    >
      <div className="urlbar" title={d.url}>
        <span className="urlbar-lock">
          <IconLock size={10} />
        </span>
        <span className="urlbar-text" {...glossAttrs('get')}>
          {d.url}
        </span>
      </div>

      {d.post.length > 0 ? (
        <div className="actor-section">
          <div className="section-label">
            <span {...glossAttrs('post')}>{tr(lang, 'browserFormBody')}</span>
            <span className="section-count">{d.post.length}</span>
          </div>
          <div className="kv-list">
            {d.post.map((p, i) => (
              <div className="kv" key={p.key + '-' + i}>
                <span className="kv-key">{p.key}</span>
                <span className="kv-val" title={p.value}>
                  {clip(JSON.stringify(p.value), 18)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="actor-section">
        <div className="section-label">
          <span {...glossAttrs('cookie')}>{tr(lang, 'browserCookieJar')}</span>
          <span className="section-count">{d.cookies.length}</span>
        </div>
        {d.cookies.length === 0 ? (
          <div className="empty-line">{tr(lang, 'browserCookiesEmpty')}</div>
        ) : (
          <div className="cookie-list">
            {d.cookies.map((c) => (
              <div className={'cookie' + (c.pending ? ' is-pending' : '')} key={c.name} title={c.name + ' = ' + c.value}>
                <span className="cookie-name">{c.name}</span>
                <span className="cookie-val">{clip(c.value, 9)}</span>
                <span className="cookie-ttl">{c.pending ? tr(lang, 'cookiePending') : ttlLabel(lang, c.ttl)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ActorShell>
  );
}

const SERVER_STATUS: Record<string, StrKey> = {
  idle: 'stIdle',
  running: 'stRunning',
  done: 'stDone',
  halted: 'stHalted',
  error: 'stError',
};

function ServerNode({ data, selected }: NodeProps) {
  const d = data as unknown as ServerData & NodeFlags;
  const lang = langOf(d);
  const status = d.status === 'idle' && d.__run ? 'running' : d.status;
  const lineNo = d.__run && d.__line != null ? d.__line : d.line;
  const tone = status === 'done' ? 'emerald' : status === 'halted' || status === 'error' ? 'rose' : status === 'running' ? 'violet' : 'slate';
  return (
    <ActorShell
      type="server"
      kicker={tr(lang, 'actorServerKicker')}
      title={tr(lang, 'actorServerTitle')}
      icon={<IconServer size={16} />}
      chip={<span className={'chip chip--' + tone}>{tr(lang, SERVER_STATUS[status] || 'stIdle')}</span>}
      selected={selected}
      active={d.__active}
      spot={d.__spot}
      handles={
        <>
          <Handle type="target" position={Position.Left} id="in-left" className="actor-handle" />
          <Handle type="target" position={Position.Top} id="in-top" className="actor-handle" />
          <Handle type="source" position={Position.Right} id="out-right" className="actor-handle" />
          <Handle type="source" position={Position.Bottom} id="out-bottom" className="actor-handle" />
        </>
      }
    >
      <div className="server-file">
        <span className="file-glyph">php</span>
        <span className="server-file-name">index.php</span>
        {lineNo != null ? <span className="server-line">{stageLineLabel(lang, lineNo)}</span> : null}
      </div>
      <div className="server-meta">
        <span className="meta-pill">
          <span className="meta-k">{tr(lang, 'serverMethod')}</span>
          <span className="meta-v">{d.method}</span>
        </span>
        <span className="meta-pill">
          <span className="meta-k">{tr(lang, 'serverOutput')}</span>
          <span className="meta-v">{d.headersSent ? tr(lang, 'serverSent') : tr(lang, 'serverPending')}</span>
        </span>
      </div>
    </ActorShell>
  );
}

function GateNode({ data, selected }: NodeProps) {
  const d = data as unknown as GateData & NodeFlags;
  const lang = langOf(d);
  const checks = d.checks || [];
  const label = d.status === 'pass' ? tr(lang, 'stPassed') : d.status === 'blocked' ? tr(lang, 'stBlocked') : tr(lang, 'stWaiting');
  const tone = d.status === 'pass' ? 'emerald' : d.status === 'blocked' ? 'rose' : 'slate';
  return (
    <ActorShell
      type="gate"
      kicker={tr(lang, 'actorGateKicker')}
      title={tr(lang, 'actorGateTitle')}
      icon={<IconGate size={16} />}
      chip={<span className={'chip chip--' + tone}>{label}</span>}
      selected={selected}
      active={d.__active}
      spot={d.__spot}
      handles={<Handle type="source" position={Position.Bottom} id="out" className="actor-handle" />}
    >
      {checks.length === 0 ? (
        <div className="empty-line">{tr(lang, 'gateEmpty')}</div>
      ) : (
        <div className="gate-checks">
          {checks.map((c, i) => (
            <div className={'gate-check is-' + c.status} key={i}>
              <span className="gate-mark">
                {c.status === 'pass' ? <IconCheck size={11} /> : c.status === 'blocked' ? <IconX size={11} /> : <span className="gate-idle-dot" />}
              </span>
              <span className="gate-condition" title={c.condition}>
                {c.condition}
              </span>
              <span className="gate-line">L{c.line}</span>
            </div>
          ))}
        </div>
      )}
    </ActorShell>
  );
}

function FilterNode({ data, selected }: NodeProps) {
  const d = data as unknown as FilterData & NodeFlags;
  const lang = langOf(d);
  const stages = d.stages || [];
  return (
    <ActorShell
      type="filter"
      kicker={tr(lang, 'actorFilterKicker')}
      title={tr(lang, 'actorFilterTitle')}
      icon={<IconFilter size={16} />}
      chip={<span className={'chip chip--' + (d.status === 'applied' ? 'cyan' : 'slate')}>{d.status === 'applied' ? tr(lang, 'stApplied') : tr(lang, 'stStandby')}</span>}
      selected={selected}
      active={d.__active}
      spot={d.__spot}
    >
      {stages.length === 0 ? (
        <div className="empty-line">{tr(lang, 'filterEmpty')}</div>
      ) : (
        <div className="filter-stages">
          {stages.map((st, i) => (
            <div className={'filter-stage' + (st.pending ? ' is-pending' : '')} key={i}>
              <div className="filter-head">
                <code className="fn">{st.fn}()</code>
                {st.pending ? (
                  <span className="filter-wait">{tr(lang, 'filterWait')}</span>
                ) : (
                  <span className="filter-removed">{filterRemovedLabel(lang, st.removed)}</span>
                )}
              </div>
              {st.pending ? (
                <div className="filter-arg">{st.arg || '…'}</div>
              ) : (
                <div className="filter-flow">
                  <span
                    className={'filter-raw' + (st.removed && st.removed !== 'no change' ? ' is-struck' : '')}
                    title={st.raw || ''}
                  >
                    {quote(st.raw)}
                  </span>
                  <span className="filter-arrow">→</span>
                  <span className="filter-out" title={st.out || ''}>
                    {quote(st.out)}
                  </span>
                </div>
              )}
              <div className="stage-line">{stageLineLabel(lang, st.line)}</div>
            </div>
          ))}
        </div>
      )}
    </ActorShell>
  );
}

function SessionNode({ data, selected }: NodeProps) {
  const d = data as unknown as SessionData & NodeFlags;
  const lang = langOf(d);
  const active = d.status === 'active';
  return (
    <ActorShell
      type="session"
      kicker={tr(lang, 'actorSessionKicker')}
      title={tr(lang, 'actorSessionTitle')}
      icon={<IconLock size={16} />}
      chip={<span className={'chip chip--' + (active ? 'emerald' : 'slate')}>{active ? tr(lang, 'stActive') : tr(lang, 'stStandby')}</span>}
      selected={selected}
      active={d.__active}
      spot={d.__spot}
    >
      <div className="vault-id">
        <span className="vault-id-label">PHPSESSID</span>
        <span className="vault-id-value" title={d.id || 'No session yet'}>
          {d.id ? clip(d.id, 18) : tr(lang, 'sessionNotStarted')}
        </span>
      </div>
      {d.slots.length === 0 ? (
        <div className="empty-line">{tr(lang, 'sessionEmpty')}</div>
      ) : (
        <div className="slot-list">
          {d.slots.map((s) => (
            <div className="vault-slot" key={s.key}>
              <span className="slot-key">{s.key}</span>
              <span className="slot-sep">=</span>
              <span className="slot-value" title={s.value}>
                {clip(s.value, 18)}
              </span>
            </div>
          ))}
        </div>
      )}
    </ActorShell>
  );
}

const SQL_STATUS: Record<string, StrKey> = {
  idle: 'stStandby',
  prepared: 'stPrepared',
  bound: 'stBound',
  executed: 'stExecuted',
  closed: 'stClosed',
};

function SqlNode({ data, selected }: NodeProps) {
  const d = data as unknown as SqlData & NodeFlags;
  const lang = langOf(d);
  const slots = d.slots || [];
  const tone = d.status === 'executed' || d.status === 'bound' || d.status === 'prepared' ? 'rose' : 'slate';
  return (
    <ActorShell
      type="sql"
      kicker={tr(lang, 'actorSqlKicker')}
      title={tr(lang, 'actorSqlTitle')}
      icon={<IconSql size={16} />}
      chip={<span className={'chip chip--' + tone}>{tr(lang, SQL_STATUS[d.status] || 'stStandby')}</span>}
      selected={selected}
      active={d.__active}
      spot={d.__spot}
      handles={
        <>
          <Handle type="target" position={Position.Top} id="in" className="actor-handle" />
          <Handle type="source" position={Position.Right} id="out" className="actor-handle" />
        </>
      }
    >
      <div className={'sql-box' + (d.status === 'idle' ? '' : ' is-shielded')}>
        <div className="sql-shield">
          <IconSql size={13} />
          <span>{tr(lang, d.status === 'idle' ? 'sqlShieldStandby' : 'sqlShieldOn')}</span>
        </div>
        <div className="sql-text">{d.sql || '—'}</div>
      </div>
      <div className="sql-slots">
        {slots.length === 0 ? (
          <span className="empty-line">{tr(lang, 'sqlNoSlots')}</span>
        ) : (
          slots.map((s, i) => (
            <div className={'sql-slot' + (s.filled ? ' is-filled' : '')} key={i} title={s.value || 'empty slot'}>
              <span className="sql-slot-type">{s.filled ? s.type : '?'}</span>
              <span className="sql-slot-val">{s.filled ? quote(s.value) : '?'}</span>
            </div>
          ))
        )}
      </div>
    </ActorShell>
  );
}

const MYSQL_STATUS: Record<string, StrKey> = {
  idle: 'stStandby',
  connected: 'stConnected',
  failed: 'stFailed',
  closed: 'stClosed',
};

function MysqlNode({ data, selected }: NodeProps) {
  const d = data as unknown as MysqlData & NodeFlags;
  const lang = langOf(d);
  const rows = d.rows || [];
  const columns = d.columns && d.columns.length > 0 ? d.columns : ['id', 'name', 'email'];
  const [fresh, setFresh] = useState<string | null>(null);
  const prevCount = useRef(rows.length);

  useEffect(() => {
    const was = prevCount.current;
    prevCount.current = rows.length;
    if (rows.length > was && rows.length > 0) {
      const last = rows[rows.length - 1];
      setFresh(last && last.id != null ? String(last.id) : null);
      const timer = window.setTimeout(() => setFresh(null), 1500);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [rows.length, rows]);

  const tone = d.status === 'connected' ? 'amber' : d.status === 'failed' ? 'rose' : 'slate';
  const gridCols = columns.map((c) => (c === 'id' ? '26px' : 'minmax(0, 1fr)')).join(' ');
  const multi = !!d.__multiDb;
  const expanded = !multi || !!d.__focus;
  const dbIdx = typeof d.__dbIndex === 'number' ? d.__dbIndex : 0;
  const identity = (d.var ? d.var + ' · ' : '') + (d.host || 'localhost');

  return (
    <ActorShell
      type="mysql"
      extraClass={(multi ? 'has-db-tone db-tone-' + (dbIdx % 5) : '') + (multi && !expanded ? ' is-collapsed' : '')}
      kicker={tr(lang, 'actorMysqlKicker')}
      title={tr(lang, 'actorMysqlTitle')}
      icon={<IconDatabase size={16} />}
      chip={
        <span className={'chip chip--' + tone} {...glossAttrs('mysql-connect')}>
          {tr(lang, MYSQL_STATUS[d.status] || 'stStandby')}
        </span>
      }
      selected={selected}
      active={d.__active}
      spot={d.__spot}
      handles={<Handle type="target" position={Position.Left} id="in" className="actor-handle" />}
    >
      {!expanded ? (
        <div className="db-compact" title={tr(lang, 'dbCompactHint')}>
          <span className="db-id-pill">{identity}</span>
          <span className="db-compact-db">
            {d.database || 'demo_app'} / {d.table || 'users'}
          </span>
          <span className="db-rows-badge">{rowsBadgeLabel(lang, rows.length)}</span>
        </div>
      ) : (
        <>
          {multi ? (
            <div className="db-ident-row">
              <span className="db-id-pill">{identity}</span>
              <span className="db-rows-badge">{rowsBadgeLabel(lang, rows.length)}</span>
            </div>
          ) : null}
          <div className="db-name">
            <span className="db-dot" />
            <span className="db-name-text">{d.database || 'demo_app'}</span>
            <span className="db-table-name">{d.table || 'users'}</span>
          </div>

          {d.status === 'failed' ? (
            <div className="db-error">
              <span className="db-error-head">
                <IconX size={11} /> {tr(lang, 'mysqlRefused')}
              </span>
              <span className="db-error-body">{d.error || 'Access denied'}</span>
            </div>
          ) : (
            <div className="db-table">
              <div className="db-row db-row--head" style={{ gridTemplateColumns: gridCols }}>
                {columns.map((c) => (
                  <span className="db-cell" key={c}>
                    {c}
                  </span>
                ))}
              </div>
              {rows.length === 0 ? (
                <div className="empty-line db-empty">{tr(lang, 'mysqlNoRows')}</div>
              ) : (
                rows.map((r, i) => (
                  <div
                    className={'db-row' + (String(r.id) === fresh ? ' is-new' : '')}
                    key={r.id != null ? String(r.id) : i}
                    style={{ gridTemplateColumns: gridCols }}
                  >
                    {columns.map((c) => (
                      <span className="db-cell" key={c} title={r[c] || ''}>
                        {r[c] == null ? '' : r[c]}
                      </span>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </ActorShell>
  );
}

function ResponseNode({ data, selected }: NodeProps) {
  const d = data as unknown as ResponseData & NodeFlags;
  const lang = langOf(d);
  const lines = d.lines || [];
  const redirect = d.redirect || null;
  const chipTone = d.halted ? 'rose' : lines.length > 0 || redirect ? 'lime' : 'slate';
  const chipText = d.halted ? tr(lang, 'stHalted') : redirect ? d.status + ' →' : lines.length > 0 ? d.status + ' OK' : tr(lang, 'stStandby');
  return (
    <ActorShell
      type="response"
      kicker={tr(lang, 'actorResponseKicker')}
      title={tr(lang, 'actorResponseTitle')}
      icon={<IconResponse size={16} />}
      chip={<span className={'chip chip--' + chipTone}>{chipText}</span>}
      selected={selected}
      active={d.__active}
      spot={d.__spot}
      handles={<Handle type="target" position={Position.Left} id="in" className="actor-handle" />}
    >
      <div className={'response-window' + (d.halted ? ' is-halted' : '')}>
        <div className="resp-dots">
          <span />
          <span />
          <span />
        </div>
        {lines.length === 0 && !redirect ? (
          <div className="empty-line">{tr(lang, 'responseWaiting')}</div>
        ) : (
          <div className="resp-lines">
            {lines.map((line, i) => (
              <div className="resp-line" key={i}>
                {line}
              </div>
            ))}
            {redirect ? <div className="resp-redirect">→ {redirect}</div> : null}
          </div>
        )}
      </div>
    </ActorShell>
  );
}

export const nodeTypes: NodeTypes = {
  browser: BrowserNode,
  server: ServerNode,
  gate: GateNode,
  filter: FilterNode,
  session: SessionNode,
  sql: SqlNode,
  mysql: MysqlNode,
  response: ResponseNode,
};
