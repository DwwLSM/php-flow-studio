import { beforeAll, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { initEngine, analyze } from '../src/engine/wasm';
import { deriveFromResult, graphAt, graphFromSnapshot } from '../src/engine/graph';
import { presets, defaultInputs } from '../src/engine/presets';
import type { ClientInputs, EngineResult, NodeData, TraceStep } from '../src/engine/types';

async function loadWasm(): Promise<ArrayBuffer> {
  const buf = await readFile(new URL('../src/wasm/php_engine.wasm', import.meta.url));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

beforeAll(async () => {
  await initEngine(loadWasm);
});

function run(code: string, inputs: ClientInputs = defaultInputs): EngineResult {
  return analyze(code, inputs);
}

function withFlags(flags: Partial<ClientInputs['flags']>): ClientInputs {
  return { ...defaultInputs, flags: { ...defaultInputs.flags, ...flags } };
}

function afterAll(result: EngineResult) {
  const derived = deriveFromResult(result, 0);
  const steps = result.trace.steps;
  const final = graphAt(derived.baseGraph, steps, steps.length - 1);
  return { derived, steps, final };
}

function findStep(steps: TraceStep[], kind: string, line?: number) {
  return steps.find((s) => s.kind === kind && (line === undefined || s.line === line));
}

const preset = (id: string) => presets.find((p) => p.id === id)!;

describe('presets', () => {
  it('parses all five presets with zero hints', () => {
    for (const p of presets) {
      const res = run(p.code);
      expect(res.parseErrors, p.id).toEqual([]);
      expect(res.trace.steps.length, p.id).toBeGreaterThan(3);
      expect(res.trace.steps[res.trace.steps.length - 1].kind, p.id).toBe('done');
    }
  });

  it('preview lists the expected actors for every preset', () => {
    expect(run(preset('get-post').code).preview.nodes.map((n) => n.id)).toEqual(['browser', 'server', 'gate', 'filter', 'response']);
    expect(run(preset('session-cookie').code).preview.nodes.map((n) => n.id)).toEqual(['browser', 'server', 'gate', 'filter', 'session', 'response']);
    expect(run(preset('mysqli-insert').code).preview.nodes.map((n) => n.id)).toEqual(['browser', 'server', 'gate', 'mysql', 'response']);
    expect(run(preset('prepared-shield').code).preview.nodes.map((n) => n.id)).toEqual(['browser', 'server', 'gate', 'filter', 'sql', 'mysql', 'response']);
    expect(run(preset('full-flow').code).preview.nodes.map((n) => n.id)).toEqual(['browser', 'server', 'gate', 'filter', 'session', 'sql', 'mysql', 'response']);
  });

  it('base graph carries the simulated inputs', () => {
    const res = run(preset('full-flow').code);
    const browser = res.base.nodes.find((n) => n.id === 'browser')!.data as NodeData & { url: string; query: { key: string; value: string }[]; post: { key: string; value: string }[] };
    expect(browser.url).toBe('/index.php?action=register');
    expect(browser.query).toEqual([{ key: 'action', value: 'register' }]);
    expect(browser.post.map((p) => p.key)).toEqual(['user', 'email']);
    expect(res.base.edges.map((e) => e.id)).toEqual(['http']);
    const server = res.base.nodes.find((n) => n.id === 'server')!.data as NodeData & { status: string; headersSent: boolean };
    expect(server.status).toBe('idle');
    expect(server.headersSent).toBe(false);
  });

  it('preview stays idle (no runtime side effects leak into standby)', () => {
    const res = run(preset('full-flow').code);
    const server = res.preview.nodes.find((n) => n.id === 'server')!.data as NodeData & { status: string; headersSent: boolean };
    expect(server.status).toBe('idle');
    expect(server.headersSent).toBe(false);
    expect(res.preview.edges.length).toBe(6);
    const mysql = res.preview.nodes.find((n) => n.id === 'mysql')!.data as NodeData & { status: string; rows: unknown[] };
    expect(mysql.status).toBe('idle');
    expect(mysql.rows).toEqual([]);
  });

  it('GET & POST preset echoes the cleaned value and adds no database row', () => {
    const { steps, final } = afterAll(run(preset('get-post').code));
    const response = final.nodes.response as NodeData & { lines: string[]; halted: boolean };
    expect(response.lines).toEqual(['Hello, Alice! (action: register)']);
    expect(response.halted).toBe(false);
    expect(final.nodes.mysql).toBeUndefined();
    expect(findStep(steps, 'sanitize')).toBeTruthy();
    const gate = final.nodes.gate as NodeData & { status: string };
    expect(gate.status).toBe('pass');
  });

  it('session vs cookie preset fills the vault and the browser jar', () => {
    const { steps, final } = afterAll(run(preset('session-cookie').code));
    const session = final.nodes.session as NodeData & { id: string; status: string; slots: { key: string; value: string }[] };
    expect(session.status).toBe('active');
    expect(session.id.length).toBeGreaterThan(8);
    expect(session.slots).toEqual([{ key: 'user', value: 'Alice' }, { key: 'visits', value: '1' }]);
    const browser = final.nodes.browser as NodeData & { cookies: { name: string; value: string; ttl: string }[] };
    const names = browser.cookies.map((c) => c.name);
    expect(names).toContain('PHPSESSID');
    expect(names).toContain('remember_user');
    const remember = browser.cookies.find((c) => c.name === 'remember_user')!;
    expect(remember.value).toBe('Alice');
    expect(remember.ttl).toBe('1 hour');
    expect(findStep(steps, 'cookie')).toBeTruthy();
    const cookieStep = findStep(steps, 'cookie')!;
    expect(cookieStep.actions.some((a) => a.type === 'packet' && a.direction === 'back')).toBe(true);
  });

  it('mysqli preset connects, runs INSERT and closes', () => {
    const { steps, final } = afterAll(run(preset('mysqli-insert').code));
    const mysql = final.nodes.mysql as NodeData & { status: string; rows: Record<string, string>[] };
    expect(mysql.status).toBe('closed');
    expect(mysql.rows).toEqual([{ id: '1', name: 'Alice', email: 'alice@example.com' }]);
    const response = final.nodes.response as NodeData & { lines: string[] };
    expect(response.lines).toEqual(['User Alice was saved to MySQL.']);
    expect(steps.filter((s) => s.kind === 'query').length).toBe(1);
    expect(findStep(steps, 'connect')).toBeTruthy();
    expect(findStep(steps, 'close')).toBeTruthy();
  });

  it('prepared statement preset binds two string capsules and inserts a row', () => {
    const { steps, final } = afterAll(run(preset('prepared-shield').code));
    const bind = findStep(steps, 'bind')!;
    const sqlUpdate = bind.actions.find((a) => a.type === 'update' && a.node === 'sql');
    expect(sqlUpdate).toBeTruthy();
    const sqlData = (sqlUpdate as { data: { slots: { type: string; value: string; filled: boolean }[] } }).data;
    expect(sqlData.slots).toEqual([
      { type: 's', value: 'Alice', filled: true },
      { type: 's', value: 'alice@example.com', filled: true },
    ]);
    const mysql = final.nodes.mysql as NodeData & { rows: Record<string, string>[] };
    expect(mysql.rows).toEqual([{ id: '1', name: 'Alice', email: 'alice@example.com' }]);
    expect(findStep(steps, 'prepare')).toBeTruthy();
    expect(findStep(steps, 'execute')).toBeTruthy();
  });

  it('full flow touches all eight actors and completes end to end', () => {
    const { steps, final } = afterAll(run(preset('full-flow').code));
    for (const id of ['browser', 'server', 'gate', 'filter', 'session', 'sql', 'mysql', 'response']) {
      expect(final.nodes[id], id).toBeTruthy();
    }
    const response = final.nodes.response as NodeData & { lines: string[]; halted: boolean };
    expect(response.lines).toEqual(['Welcome, Alice! Your account is ready.']);
    expect(response.halted).toBe(false);
    const mysql = final.nodes.mysql as NodeData & { rows: Record<string, string>[]; status: string };
    expect(mysql.rows).toEqual([{ id: '1', name: 'Alice', email: 'alice@example.com' }]);
    expect(mysql.status).toBe('closed');
    const session = final.nodes.session as NodeData & { slots: { key: string; value: string }[] };
    expect(session.slots).toEqual([{ key: 'user', value: 'Alice' }]);
    const browser = final.nodes.browser as NodeData & { cookies: { name: string; value: string }[] };
    expect(browser.cookies.map((c) => c.name)).toEqual(['PHPSESSID', 'remember_user']);
    const nodeKinds = new Set(steps.map((s) => s.kind));
    for (const k of ['session', 'connect', 'guard', 'sanitize', 'cookie', 'prepare', 'bind', 'execute', 'echo', 'close', 'done']) {
      expect(nodeKinds.has(k as never), k).toBe(true);
    }
    expect(steps.length).toBeGreaterThanOrEqual(17);
  });

  it('every trace step is well formed and the line map knows the server', () => {
    const res = run(preset('full-flow').code);
    for (const s of res.trace.steps) {
      expect(s.line).toBeGreaterThan(0);
      expect(s.explain.en.length).toBeGreaterThan(12);
      expect(s.explain.zhHans.length).toBeGreaterThan(6);
      expect(s.explain.zhHant.length).toBeGreaterThan(6);
      expect(Array.isArray(s.actions)).toBe(true);
      expect(s.writes).toBeTruthy();
    }
    const entries = Object.values(res.lineMap);
    expect(entries.length).toBeGreaterThan(10);
    for (const nodes of entries) expect(nodes).toContain('server');
    expect(res.lineMap['3']).toContain('session');
    expect(res.lineMap['3']).toContain('browser');
  });
});

describe('deterministic playback fold', () => {
  it('applying steps is pure and step-back restores the exact earlier graph', () => {
    const res = run(preset('full-flow').code);
    const { baseGraph, previewGraph } = deriveFromResult(res, 0);
    const steps = res.trace.steps;
    const mid = 8;
    const a = graphAt(baseGraph, steps, mid);
    const b = graphAt(baseGraph, steps, mid);
    expect(a).toEqual(b);
    const end = graphAt(baseGraph, steps, steps.length - 1);
    expect(end.nodes.mysql).toBeTruthy();
    const back = graphAt(baseGraph, steps, mid);
    expect(back).toEqual(a);
    expect(graphAt(baseGraph, steps, -1)).toEqual(baseGraph);
    expect(previewGraph.nodes.response).toBeTruthy();
    expect(back.nodes.mysql).toBeUndefined();
  });

  it('spawn/update merge produces the same shape the interpreter emitted', () => {
    const res = run(preset('full-flow').code);
    const base = graphFromSnapshot(res.base);
    const steps = res.trace.steps;
    const final = graphAt(base, steps, steps.length - 1);
    const mysql = final.nodes.mysql as NodeData & { rows: Record<string, string>[]; columns: string[] };
    expect(mysql.columns).toEqual(['id', 'name', 'email']);
    expect(mysql.rows.length).toBe(1);
    expect(final.edges['db-link'].label).toBe('Closed');
    expect(final.edges['exec-link'].status).toBe('ok');
    expect(final.edges['prepare-link'].status).toBe('active');
  });
});

describe('edge cases and error paths', () => {
  it('empty username flag stops at the guard with a die() step and no database', () => {
    const res = run(preset('full-flow').code, withFlags({ emptyUsername: true }));
    expect(res.parseErrors).toEqual([]);
    const { steps, final } = afterAll(res);
    expect(steps[steps.length - 1].kind).toBe('die');
    expect(steps.some((s) => s.kind === 'connect')).toBe(false);
    expect(final.nodes.mysql).toBeUndefined();
    expect(final.nodes.sql).toBeUndefined();
    const gate = final.nodes.gate as NodeData & { status: string; checks: { status: string }[] };
    expect(gate.status).toBe('blocked');
    expect(gate.checks[0].status).toBe('blocked');
    const response = final.nodes.response as NodeData & { lines: string[]; halted: boolean };
    expect(response.halted).toBe(true);
    expect(response.lines).toEqual(['Username is required.']);
    const server = final.nodes.server as NodeData & { status: string };
    expect(server.status).toBe('halted');
  });

  it('an empty username is visible in the simulated browser payload', () => {
    const res = run(preset('get-post').code, withFlags({ emptyUsername: true }));
    const browser = res.base.nodes.find((n) => n.id === 'browser')!.data as NodeData & { post: { key: string; value: string }[] };
    expect(browser.post.find((p) => p.key === 'user')!.value).toBe('');
    const previewBrowser = res.preview.nodes.find((n) => n.id === 'browser')!.data as NodeData & { post: { key: string; value: string }[] };
    expect(previewBrowser.post.find((p) => p.key === 'user')!.value).toBe('');
    const { steps, final } = afterAll(res);
    expect(steps[steps.length - 1].kind).toBe('die');
    const gate = final.nodes.gate as NodeData & { status: string };
    expect(gate.status).toBe('blocked');
  });

  it('wrong database password fails the connection, blocks the gate and halts', () => {
    const res = run(preset('mysqli-insert').code, withFlags({ wrongDbPassword: true }));
    const { steps, final } = afterAll(res);
    const mysql = final.nodes.mysql as NodeData & { status: string; error: string; rows: unknown[] };
    expect(mysql.status).toBe('failed');
    expect(mysql.error).toContain('Access denied');
    expect(mysql.rows).toEqual([]);
    expect(final.edges['db-link'].status).toBe('error');
    const gate = final.nodes.gate as NodeData & { status: string };
    expect(gate.status).toBe('blocked');
    expect(steps[steps.length - 1].kind).toBe('die');
    const response = final.nodes.response as NodeData & { lines: string[]; halted: boolean };
    expect(response.halted).toBe(true);
    expect(response.lines[0]).toContain('Connection failed: Access denied');
    const kinds = steps.map((s) => s.kind);
    expect(kinds).not.toContain('query');
    expect(kinds).not.toContain('execute');
  });

  it('prepared statements treat injected SQL as harmless data', () => {
    const inputs: ClientInputs = {
      ...defaultInputs,
      post: [
        { key: 'user', value: "' OR 1=1 --" },
        { key: 'email', value: 'x@y.z' },
      ],
    };
    const res = run(preset('prepared-shield').code, inputs);
    expect(res.parseErrors).toEqual([]);
    const { steps, final } = afterAll(res);
    const bind = findStep(steps, 'bind')!;
    const sqlUpdate = bind.actions.find((a) => a.type === 'update' && a.node === 'sql') as { data: { slots: { value: string }[] } };
    expect(sqlUpdate.data.slots[0].value).toBe("' OR 1=1 --");
    const mysql = final.nodes.mysql as NodeData & { rows: Record<string, string>[] };
    expect(mysql.rows).toEqual([{ id: '1', name: "' OR 1=1 --", email: 'x@y.z' }]);
  });

  it('communicates a bad password in the full flow without throwing', () => {
    const res = run(preset('full-flow').code, withFlags({ wrongDbPassword: true }));
    const { steps, final } = afterAll(res);
    expect(steps[steps.length - 1].kind).toBe('die');
    const response = final.nodes.response as NodeData & { lines: string[] };
    expect(response.lines[0]).toContain('Database connection failed: Access denied');
    expect(final.nodes.session).toBeTruthy();
    expect(final.nodes.mysql).toBeTruthy();
  });
});

describe('tolerant parser (live typing)', () => {
  it('does not throw and still previews unrecognised trailing code', () => {
    const cases = [
      "<?php\n$conn = new mysqli(",
      "<?php\n$conn = new mysqli('localhost',",
      "<?php\nif (empty($_POST['user'])) {",
      "<?php\n$x = 1\necho $x",
      '<?php\necho "hello',
      '<html><?php echo 1;',
      '<?php @@@ ###',
      '<?php\n$x = [1, 2,',
      '<?php\nfunction f($a) { return $a',
      '<?php\n$stmt = $conn->prepare(',
    ];
    for (const src of cases) {
      let res: EngineResult | null = null;
      expect(() => { res = run(src); }).not.toThrow();
      expect(res).toBeTruthy();
      expect(Array.isArray(res!.trace.steps)).toBe(true);
      expect(Array.isArray(res!.preview.nodes)).toBe(true);
    }
  });

  it('typing new mysqli( spawns a standby MySQL actor immediately', () => {
    const res = run("<?php\n$conn = new mysqli(");
    expect(res.preview.nodes.map((n) => n.id)).toContain('mysql');
    const mysql = res.preview.nodes.find((n) => n.id === 'mysql')!.data as NodeData & { status: string };
    expect(mysql.status).toBe('idle');
    expect(res.parseErrors.length).toBeGreaterThan(0);
    const hints = res.parseErrors.map((e) => e.friendly.en).join(' ');
    expect(hints).toContain(')');
  });

  it('typing new mysqli with partial args keeps the MySQL actor and its preview link', () => {
    const res = run("<?php\n$conn = new mysqli('localhost', 'root',");
    expect(res.preview.nodes.map((n) => n.id)).toContain('mysql');
    expect(res.preview.edges.map((e) => e.id)).toContain('db-link');
    expect(res.parseErrors.length).toBeGreaterThan(0);
  });

  it('missing semicolons at line breaks are recovered with a hint', () => {
    const res = run("<?php\n$a = 1\n$b = $a + 1\necho $b;");
    expect(res.parseErrors.length).toBeGreaterThan(0);
    const { steps } = afterAll(res);
    expect(steps.length).toBeGreaterThanOrEqual(4);
    const last = steps[steps.length - 1];
    expect(last.kind).toBe('done');
    const response = (graphAt(graphFromSnapshot(res.base), res.trace.steps, res.trace.steps.length - 1).nodes.response) as NodeData & { lines: string[] };
    expect(response.lines).toEqual(['2']);
  });

  it('unsupported constructs produce friendly hints without crashing', () => {
    const res = run("<?php\nforeach ($_POST as $k => $v) { echo $v; }\necho 'end';");
    expect(res.parseErrors.length).toBeGreaterThan(0);
    expect(res.parseErrors[0].friendly.en).toContain('foreach');
    const { steps, final } = afterAll(res);
    expect(steps[steps.length - 1].kind).toBe('done');
    const response = final.nodes.response as NodeData & { lines: string[] };
    expect(response.lines).toEqual(['end']);
  });

  it('unterminated strings produce a friendly hint and a string literal', () => {
    const res = run('<?php\necho "hello');
    expect(res.parseErrors.some((e) => e.friendly.en.includes('closing quote'))).toBe(true);
  });

  it('garbage input returns an empty, valid result', () => {
    const res = run('<?php @@@ ###');
    expect(res.parseErrors).toEqual([]);
    expect(res.trace.steps.length).toBe(0);
    expect(res.preview.nodes.map((n) => n.id)).toEqual(['browser', 'server']);
  });
});

describe('language features', () => {
  it('runs while loops and stops runaway loops with a friendly error', () => {
    const ok = run("<?php\n$i = 0;\nwhile ($i < 3) { $i = $i + 1; }\necho $i;");
    expect(ok.parseErrors).toEqual([]);
    const { steps, final } = afterAll(ok);
    const response = final.nodes.response as NodeData & { lines: string[] };
    expect(response.lines).toEqual(['3']);
    expect(findStep(steps, 'loop')).toBeTruthy();

    const runaway = run('<?php\nwhile (true) { $x = 1; }');
    const { steps: runawaySteps } = afterAll(runaway);
    const last = runawaySteps[runawaySteps.length - 1];
    expect(last.kind).toBe('error');
    expect(last.explain.en).toContain('200');
  });

  it('supports user functions with return values', () => {
    const res = run("<?php\nfunction clean($v) { return trim($v); }\n$u = clean('  bob  ');\necho $u;");
    expect(res.parseErrors).toEqual([]);
    const { steps, final } = afterAll(res);
    expect(steps.some((s) => s.kind === 'return')).toBe(true);
    const response = final.nodes.response as NodeData & { lines: string[] };
    expect(response.lines).toEqual(['bob']);
  });

  it('reports unknown functions as friendly error steps instead of throwing', () => {
    const res = run("<?php\n$hash = password_hash('x');\necho 'never';");
    const { steps } = afterAll(res);
    const last = steps[steps.length - 1];
    expect(last.kind).toBe('error');
    expect(last.explain.en).toContain('password_hash');
    expect(last.actions.some((a) => a.type === 'update' && a.node === 'server')).toBe(true);
  });

  it('warns when session_start or setcookie runs after output', () => {
    const res = run("<?php\necho 'hi';\nsession_start();");
    const { steps } = afterAll(res);
    const sessionStep = findStep(steps, 'session')!;
    const toast = sessionStep.actions.find((a) => a.type === 'toast') as { title: { en: string; zhHans: string; zhHant: string } } | undefined;
    expect(toast).toBeTruthy();
    expect(toast!.title.en).toContain('Headers already sent');
    expect(toast!.title.zhHant).toContain('標頭已傳送');
  });

  it('rejects writing to $_SESSION before session_start with a friendly error', () => {
    const res = run("<?php\n$_SESSION['x'] = 1;");
    const { steps } = afterAll(res);
    const last = steps[steps.length - 1];
    expect(last.kind).toBe('error');
    expect(last.explain.en).toContain('session_start');
  });
});


describe('trilingual engine copy', () => {
  it('explanations and tips carry natural Traditional Chinese terminology', () => {
    const res = run(preset('full-flow').code);
    const steps = res.trace.steps;
    const connect = steps.find((s) => s.kind === 'connect')!;
    expect(connect.explain.zhHant).toContain('資料庫');
    expect(connect.explain.zhHant).toContain('伺服器');
    expect(connect.explain.zhHant).not.toContain('数据库');
    const prepare = steps.find((s) => s.kind === 'prepare')!;
    expect(prepare.explain.zhHant).toContain('預處理');
    expect(prepare.explain.zhHant).toContain('佔位符');
    const guard = steps.find((s) => s.kind === 'guard')!;
    expect(guard.explain.zhHant).toContain('驗證閘門');
    expect(guard.tip?.zhHant).toBeTruthy();
    for (const s of steps) {
      expect(s.explain.en.length).toBeGreaterThan(10);
      expect(s.explain.zhHans.length).toBeGreaterThan(6);
      expect(s.explain.zhHant.length).toBeGreaterThan(6);
      expect(s.explain.zhHant).not.toBe(s.explain.zhHans);
      if (s.tip) {
        expect(s.tip.en.length).toBeGreaterThan(5);
        expect(s.tip.zhHans.length).toBeGreaterThan(4);
        expect(s.tip.zhHant.length).toBeGreaterThan(4);
      }
    }
  });

  it('parse hints, toasts and packet labels are trilingual', () => {
    const incomplete = run("<?php\n$conn = new mysqli(");
    expect(incomplete.parseErrors.length).toBeGreaterThan(0);
    const f = incomplete.parseErrors[0].friendly;
    expect(f.en.length).toBeGreaterThan(4);
    expect(f.zhHans.length).toBeGreaterThan(4);
    expect(f.zhHant.length).toBeGreaterThan(4);
    expect(f.zhHant).not.toBe(f.zhHans);

    const res = run(preset('full-flow').code);
    const actions = res.trace.steps.flatMap((s) => s.actions);
    const toast = actions.find((a) => a.type === 'toast') as { title: { en: string; zhHans: string; zhHant: string }; detail: { en: string; zhHans: string; zhHant: string } };
    expect(toast.title.zhHant).toBeTruthy();
    expect(toast.title.zhHant).not.toBe(toast.title.zhHans);
    expect(toast.detail.zhHant).toBeTruthy();
    const packet = actions.find((a) => a.type === 'packet' && a.label && a.label.en === 'SQL template') as { label: { en: string; zhHans: string; zhHant: string } };
    expect(packet).toBeTruthy();
    expect(packet.label.zhHant).toBe('SQL 範本');
  });
});
