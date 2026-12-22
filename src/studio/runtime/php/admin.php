<?php
/**
 * Studio admin endpoint: Database Inspector, quick SQL runner and schema
 * export. Reads /internal/admin.json, prints one JSON document.
 */
ini_set('display_errors', '0');
require_once '/internal/shim.php';

$req = json_decode((string)@file_get_contents('/internal/admin.json'), true);
if (!is_array($req)) $req = [];
$action = (string)($req['action'] ?? 'inspect');

function admin_catalog(): array {
    $cat = \StudioApp\StudioState::readJson('/persist/dbs/_catalog.json', []);
    return is_array($cat) ? $cat : [];
}

function admin_pdo(string $file): ?PDO {
    try {
        $pdo = new PDO('sqlite:' . $file);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        return $pdo;
    } catch (Throwable $e) {
        return null;
    }
}

function admin_quote(string $name): string {
    return '"' . str_replace('"', '""', $name) . '"';
}

function admin_tables(PDO $pdo): array {
    $out = [];
    $names = $pdo->query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")->fetchAll(PDO::FETCH_COLUMN);
    foreach ($names as $name) {
        $cols = [];
        $info = $pdo->query('PRAGMA table_info(' . admin_quote($name) . ')')->fetchAll();
        foreach ($info as $c) {
            $cols[] = ['name' => (string)$c['name'], 'type' => (string)$c['type'], 'pk' => ((int)$c['pk']) > 0];
        }
        $rows = $pdo->query('SELECT * FROM ' . admin_quote($name) . ' LIMIT 200')->fetchAll();
        $count = (int)$pdo->query('SELECT COUNT(*) FROM ' . admin_quote($name))->fetchColumn();
        $out[] = ['name' => (string)$name, 'columns' => $cols, 'rows' => $rows, 'count' => $count];
    }
    return $out;
}

$result = [];
try {
    if ($action === 'inspect') {
        $cat = admin_catalog();
        $dbs = [];
        foreach (glob('/persist/dbs/*.sqlite') ?: [] as $file) {
            $base = basename($file);
            $meta = $cat[$base] ?? ['host' => 'localhost', 'db' => preg_replace('/\.sqlite$/', '', $base)];
            $pdo = admin_pdo($file);
            $dbs[] = ['id' => $base, 'host' => (string)($meta['host'] ?? 'localhost'), 'db' => (string)($meta['db'] ?? 'default'), 'tables' => $pdo ? admin_tables($pdo) : []];
        }
        $result = ['ok' => true, 'databases' => $dbs];
    } elseif ($action === 'query') {
        $file = basename((string)($req['db'] ?? ''));
        $sql = trim((string)($req['sql'] ?? ''));
        $path = '/persist/dbs/' . $file;
        if ($file === '' || !is_file($path)) {
            $result = ['ok' => false, 'error' => 'Database not found'];
        } elseif ($sql === '') {
            $result = ['ok' => false, 'error' => 'Write a SQL statement first'];
        } else {
            $pdo = admin_pdo($path);
            if (!$pdo) {
                $result = ['ok' => false, 'error' => 'Could not open the database'];
            } else {
                $norm = \StudioApp\StudioDb::normalizeSql($sql);
                $started = microtime(true);
                try {
                    $stmt = $pdo->query($norm);
                    if ($stmt !== false && $stmt->columnCount() > 0) {
                        $rows = $stmt->fetchAll();
                        $cols = count($rows) > 0 ? array_keys($rows[0]) : [];
                        $result = ['ok' => true, 'kind' => 'rows', 'columns' => $cols, 'rows' => $rows, 'ms' => round((microtime(true) - $started) * 1000, 1)];
                    } else {
                        $affected = $stmt === false ? 0 : $stmt->rowCount();
                        $result = ['ok' => true, 'kind' => 'write', 'affected' => $affected, 'ms' => round((microtime(true) - $started) * 1000, 1)];
                    }
                } catch (Throwable $e) {
                    $result = ['ok' => false, 'error' => $e->getMessage()];
                }
            }
        }
    } elseif ($action === 'schema') {
        $cat = admin_catalog();
        $dbs = [];
        foreach (glob('/persist/dbs/*.sqlite') ?: [] as $file) {
            $base = basename($file);
            $meta = $cat[$base] ?? ['host' => 'localhost', 'db' => preg_replace('/\.sqlite$/', '', $base)];
            $pdo = admin_pdo($file);
            $tables = [];
            if ($pdo) {
                $sqls = $pdo->query("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")->fetchAll();
                foreach ($sqls as $t) {
                    $rows = $pdo->query('SELECT * FROM ' . admin_quote((string)$t['name']))->fetchAll();
                    $tables[] = ['name' => (string)$t['name'], 'sql' => (string)$t['sql'], 'rows' => $rows];
                }
            }
            $dbs[] = ['id' => $base, 'host' => (string)($meta['host'] ?? 'localhost'), 'db' => (string)($meta['db'] ?? 'default'), 'tables' => $tables];
        }
        $result = ['ok' => true, 'databases' => $dbs];
    } elseif ($action === 'reset') {
        foreach (glob('/persist/dbs/*') ?: [] as $f) {
            if (is_file($f)) @unlink($f);
        }
        @unlink('/persist/sessions.json');
        $result = ['ok' => true];
    } else {
        $result = ['ok' => false, 'error' => 'Unknown admin action'];
    }
} catch (Throwable $e) {
    $result = ['ok' => false, 'error' => $e->getMessage()];
}
echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
