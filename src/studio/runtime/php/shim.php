<?php
/**
 * PHP Flow Studio — Web Studio runtime shim.
 *
 * Loaded before every user script (runner.php). Everything lives in the
 * StudioApp namespace so compiled project files (prefixed with
 * "namespace StudioApp;") resolve these classes/functions instead of PHP's
 * built-in ones. The web PHP build ships without ext/mysqli, so our mysqli
 * classes are free names; header()/setcookie()/session_start() are shadowed
 * by namespaced functions because built-ins can never be redeclared.
 */

namespace StudioApp {

const STUDIO_DB_DIR = '/persist/dbs';
const STUDIO_RESULT_FILE = '/internal/result.json';
const STUDIO_SESSIONS_FILE = '/persist/sessions.json';
const STUDIO_CATALOG_FILE = '/persist/dbs/_catalog.json';

const MYSQLI_ASSOC = 1;
const MYSQLI_NUM = 2;
const MYSQLI_BOTH = 3;

final class StudioState {
    public static array $headers = [];
    public static int $status = 200;
    public static array $queries = [];
    public static bool $sessionStarted = false;
    public static string $sessionId = '';
    public static bool $hooked = false;

    public static function begin(): void {
        self::$headers = [];
        self::$status = 200;
        self::$queries = [];
        self::$sessionStarted = false;
        self::$sessionId = '';
        if (!self::$hooked) {
            self::$hooked = true;
            register_shutdown_function([self::class, 'finish']);
        }
    }

    public static function addHeader(string $header, bool $replace = true): void {
        $name = strtolower(trim(explode(':', $header, 2)[0]));
        if ($replace) {
            self::$headers = array_values(array_filter(self::$headers, static function ($h) use ($name) {
                return strtolower(trim(explode(':', $h, 2)[0])) !== $name;
            }));
        }
        self::$headers[] = $header;
    }

    public static function logQuery(string $db, string $sql, array $params, int $rows, string $action, ?string $error): void {
        self::$queries[] = [
            'db' => $db,
            'sql' => $sql,
            'params' => array_values(array_map(static fn($p) => $p === null ? 'NULL' : (string)$p, $params)),
            'rows' => $rows,
            'action' => $action,
            'error' => $error,
        ];
    }

    public static function readJson(string $path, $fallback) {
        if (!is_file($path)) return $fallback;
        $raw = @file_get_contents($path);
        if ($raw === false || $raw === '') return $fallback;
        $data = json_decode($raw, true);
        return $data === null ? $fallback : $data;
    }

    public static function writeJson(string $path, $data): void {
        $dir = dirname($path);
        if (!is_dir($dir)) @mkdir($dir, 0777, true);
        @file_put_contents($path, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    public static function finish(): void {
        $error = error_get_last();
        $fatal = null;
        if ($error && in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR], true)) {
            $fatal = $error['message'] . ' in ' . $error['file'] . ' on line ' . $error['line'];
        }
        if (self::$sessionStarted) {
            $all = self::readJson(STUDIO_SESSIONS_FILE, []);
            if (!is_array($all)) $all = [];
            $all[self::$sessionId] = isset($_SESSION) && is_array($_SESSION) ? $_SESSION : [];
            self::writeJson(STUDIO_SESSIONS_FILE, $all);
        }
        $payload = [
            'status' => self::$status,
            'headers' => self::$headers,
            'queries' => self::$queries,
            'session' => self::$sessionStarted && isset($_SESSION) && is_array($_SESSION) ? $_SESSION : null,
            'sessionId' => self::$sessionStarted ? self::$sessionId : null,
            'fatal' => $fatal,
        ];
        @file_put_contents(STUDIO_RESULT_FILE, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
}

final class StudioDb {
    public static function fileFor(string $host, string $db): string {
        $h = preg_replace('/[^A-Za-z0-9._-]+/', '_', $host === '' ? 'localhost' : $host);
        $d = preg_replace('/[^A-Za-z0-9._-]+/', '_', $db === '' ? 'default' : $db);
        return STUDIO_DB_DIR . '/' . $h . '__' . $d . '.sqlite';
    }

    public static function register(string $file, string $host, string $db): void {
        $cat = StudioState::readJson(STUDIO_CATALOG_FILE, []);
        if (!is_array($cat)) $cat = [];
        $base = basename($file);
        if (($cat[$base]['host'] ?? null) !== $host || ($cat[$base]['db'] ?? null) !== $db) {
            $cat[$base] = ['host' => $host, 'db' => $db];
            StudioState::writeJson(STUDIO_CATALOG_FILE, $cat);
        }
    }

    public static function actionOf(string $sql): string {
        if (preg_match('/^\s*([a-z]+)/i', $sql, $m)) {
            $w = strtolower($m[1]);
            if (in_array($w, ['select', 'insert', 'update', 'delete', 'create', 'drop', 'alter', 'replace', 'pragma'], true)) return $w;
        }
        return 'other';
    }

    /** Light MySQL -> SQLite DDL normalisation for the teaching schema subset. */
    public static function normalizeSql(string $sql): string {
        $s = trim($sql);
        if (preg_match('/^create\s+table/i', $s)) {
            $s = preg_replace('/\b(?:tinyint|smallint|mediumint|int|integer|bigint)\s*(?:\(\s*\d+\s*\))?\s+(?:unsigned\s+)?auto_increment\s+primary\s+key\b/i', 'INTEGER PRIMARY KEY AUTOINCREMENT', $s);
            $s = preg_replace('/\b(?:tinyint|smallint|mediumint|int|integer|bigint)\s*(?:\(\s*\d+\s*\))?\s+primary\s+key\s+auto_increment\b/i', 'INTEGER PRIMARY KEY AUTOINCREMENT', $s);
            $s = preg_replace('/\bauto_increment\b/i', '', $s);
            $s = preg_replace('/\bunsigned\b/i', '', $s);
            $s = preg_replace('/\b(?:int|integer|bigint)\s*\(\s*\d+\s*\)/i', 'INTEGER', $s);
            $s = preg_replace('/\b(?:tinyint|smallint|mediumint)\s*(?:\(\s*\d+\s*\))?/i', 'INTEGER', $s);
            $s = preg_replace('/\b(?:int|bigint)\b/i', 'INTEGER', $s);
            $s = preg_replace('/\b(?:datetime|timestamp|date)\b/i', 'TEXT', $s);
            $s = preg_replace('/\b(?:decimal|float|double)\s*(?:\(\s*\d+(?:\s*,\s*\d+)?\s*\))?/i', 'REAL', $s);
            $s = preg_replace('/\benum\s*\([^)]*\)/i', 'TEXT', $s);
            $s = preg_replace('/\b(?:character\s+set|charset)\s+[a-z0-9_]+/i', '', $s);
            $s = preg_replace('/\bcollate\s+[a-z0-9_]+/i', '', $s);
            $s = preg_replace('/\bON\s+UPDATE\s+CURRENT_TIMESTAMP\b/i', '', $s);
            $s = preg_replace('/\bCOMMENT\s+\'(?:[^\'\\\\]|\\\\.)*\'/i', '', $s);
            $s = preg_replace('/\bUNIQUE\s+KEY\s+\x60?[A-Za-z0-9_]+\x60?\s*\(/i', 'UNIQUE (', $s);
            $s = preg_replace('/,\s*(?:KEY|INDEX)\s+\x60?[A-Za-z0-9_]+\x60?\s*\([^)]*\)/i', '', $s);
            $s = preg_replace('/\bNOW\(\)/i', 'CURRENT_TIMESTAMP', $s);
            $s = preg_replace('/\)\s*(?:ENGINE|DEFAULT\s+CHARSET|CHARSET|COLLATE|AUTO_INCREMENT|ROW_FORMAT|COMMENT)\b.*$/is', ')', $s);
        }
        $s = preg_replace('/\bNOW\(\)/i', 'CURRENT_TIMESTAMP', $s);
        return $s;
    }
}

function header(string $header, bool $replace = true, int $response_code = 0): void {
    $text = trim($header);
    if (stripos($text, 'location:') === 0) {
        StudioState::addHeader('Location: ' . trim(substr($text, 9)), true);
        if ($response_code === 0) $response_code = 302;
    } else {
        StudioState::addHeader($text, $replace);
    }
    if ($response_code > 0) StudioState::$status = $response_code;
}

function http_response_code(?int $code = null) {
    if ($code !== null && $code >= 100) StudioState::$status = $code;
    return StudioState::$status;
}

function setcookie(string $name, string $value = '', $expires_or_options = 0, string $path = '/', string $domain = '', bool $secure = false, bool $httponly = false): bool {
    $expires = 0;
    if (is_array($expires_or_options)) {
        $expires = (int)($expires_or_options['expires'] ?? 0);
        $path = (string)($expires_or_options['path'] ?? '/');
        $domain = (string)($expires_or_options['domain'] ?? '');
        $secure = (bool)($expires_or_options['secure'] ?? false);
        $httponly = (bool)($expires_or_options['httponly'] ?? false);
    } else {
        $expires = (int)$expires_or_options;
    }
    $cookie = 'Set-Cookie: ' . $name . '=' . rawurlencode((string)$value);
    if ($expires > 0) $cookie .= '; Expires=' . gmdate('D, d M Y H:i:s', $expires) . ' GMT; Max-Age=' . max(0, $expires - time());
    if ($path !== '') $cookie .= '; Path=' . $path;
    if ($domain !== '') $cookie .= '; Domain=' . $domain;
    if ($secure) $cookie .= '; Secure';
    if ($httponly) $cookie .= '; HttpOnly';
    StudioState::addHeader($cookie, true);
    return true;
}

function session_start(): bool {
    if (StudioState::$sessionStarted) return true;
    $id = isset($_COOKIE['PHPSESSID']) && is_string($_COOKIE['PHPSESSID']) ? $_COOKIE['PHPSESSID'] : '';
    if (!preg_match('/^[A-Za-z0-9]{8,64}$/', $id)) $id = bin2hex(random_bytes(12));
    StudioState::$sessionStarted = true;
    StudioState::$sessionId = $id;
    $all = StudioState::readJson(STUDIO_SESSIONS_FILE, []);
    $_SESSION = isset($all[$id]) && is_array($all[$id]) ? $all[$id] : [];
    if (($_COOKIE['PHPSESSID'] ?? '') !== $id) {
        StudioState::addHeader('Set-Cookie: PHPSESSID=' . $id . '; Path=/; HttpOnly', true);
    }
    return true;
}

function session_destroy(): bool {
    if (!StudioState::$sessionStarted) return false;
    $all = StudioState::readJson(STUDIO_SESSIONS_FILE, []);
    if (!is_array($all)) $all = [];
    unset($all[StudioState::$sessionId]);
    StudioState::writeJson(STUDIO_SESSIONS_FILE, $all);
    $_SESSION = [];
    StudioState::addHeader('Set-Cookie: PHPSESSID=; Path=/; Max-Age=0', true);
    return true;
}

class mysqli_result {
    public int $num_rows = 0;
    public int $field_count = 0;
    public array $columns = [];
    private array $rows = [];
    private int $pos = 0;

    public function __construct(array $rows, array $columns) {
        $this->rows = array_values($rows);
        $this->columns = $columns;
        $this->num_rows = count($this->rows);
        $this->field_count = count($columns);
    }

    public function fetch_assoc(): ?array {
        if ($this->pos >= count($this->rows)) return null;
        $row = $this->rows[$this->pos++];
        if (count($this->columns) === 0) return $row;
        $out = [];
        foreach ($this->columns as $c) $out[$c] = $row[$c] ?? null;
        return $out;
    }

    public function fetch_row(): ?array {
        $a = $this->fetch_assoc();
        return $a === null ? null : array_values($a);
    }

    public function fetch_array(int $mode = MYSQLI_BOTH): ?array {
        $a = $this->fetch_assoc();
        if ($a === null) return null;
        if ($mode === MYSQLI_ASSOC) return $a;
        if ($mode === MYSQLI_NUM) return array_values($a);
        $out = [];
        $i = 0;
        foreach ($a as $k => $v) {
            $out[$i++] = $v;
            $out[$k] = $v;
        }
        return $out;
    }

    public function fetch_object(string $class = 'stdClass'): ?object {
        $a = $this->fetch_assoc();
        return $a === null ? null : (object)$a;
    }

    public function fetch_all(int $mode = MYSQLI_NUM): array {
        $out = [];
        while (($a = $this->fetch_assoc()) !== null) {
            if ($mode === MYSQLI_ASSOC) {
                $out[] = $a;
            } elseif ($mode === MYSQLI_NUM) {
                $out[] = array_values($a);
            } else {
                $m = [];
                $i = 0;
                foreach ($a as $k => $v) {
                    $m[$i++] = $v;
                    $m[$k] = $v;
                }
                $out[] = $m;
            }
        }
        return $out;
    }

    public function free(): void {}
    public function close(): void {}
    public function free_result(): void {}
}

class mysqli_stmt {
    public int $insert_id = 0;
    public int $affected_rows = 0;
    public int $errno = 0;
    public string $error = '';
    public int $num_rows = 0;
    private mysqli $conn;
    private string $sql;
    private \PDOStatement $ps;
    private string $types = '';
    private array $refs = [];
    private bool $executed = false;
    private array $resultRows = [];
    private array $resultCols = [];

    public function __construct(mysqli $conn, string $sql, \PDOStatement $ps) {
        $this->conn = $conn;
        $this->sql = $sql;
        $this->ps = $ps;
    }

    public function bind_param(string $types, mixed &...$vars): bool {
        $this->types = $types;
        $this->refs = [];
        foreach ($vars as $k => &$v) {
            $this->refs[$k] = &$v;
        }
        unset($v);
        return true;
    }

    private function boundValues(): array {
        $out = [];
        $t = $this->types;
        foreach ($this->refs as $i => $v) {
            $type = $t[$i] ?? 's';
            if ($type === 'i') $out[] = (int)$v;
            elseif ($type === 'd') $out[] = (float)$v;
            elseif ($type === 'b') $out[] = (string)$v;
            else $out[] = $v === null ? null : (string)$v;
        }
        return $out;
    }

    public function execute(?array $params = null): bool {
        $values = $params !== null ? array_values($params) : $this->boundValues();
        $action = StudioDb::actionOf($this->ps->queryString);
        try {
            $this->ps->execute($values);
            $this->executed = true;
            if ($this->ps->columnCount() > 0) {
                $this->resultRows = $this->ps->fetchAll(\PDO::FETCH_ASSOC);
                $this->resultCols = count($this->resultRows) > 0 ? array_keys($this->resultRows[0]) : [];
                $this->num_rows = count($this->resultRows);
                $this->affected_rows = $this->num_rows;
                $this->conn->affected_rows = $this->affected_rows;
                StudioState::logQuery($this->conn->dbId, $this->sql, $values, $this->num_rows, $action, null);
            } else {
                $this->affected_rows = $this->ps->rowCount();
                $this->insert_id = (int)$this->conn->pdo->lastInsertId();
                $this->conn->affected_rows = $this->affected_rows;
                $this->conn->insert_id = $this->insert_id;
                StudioState::logQuery($this->conn->dbId, $this->sql, $values, $this->affected_rows, $action, null);
            }
            return true;
        } catch (\Throwable $e) {
            $this->errno = 1064;
            $this->error = $e->getMessage();
            $this->conn->errno = 1064;
            $this->conn->error = $e->getMessage();
            StudioState::logQuery($this->conn->dbId, $this->sql, $values, 0, $action, $e->getMessage());
            return false;
        }
    }

    public function get_result(): mysqli_result|false {
        if (!$this->executed || $this->ps->columnCount() === 0) return false;
        return new mysqli_result($this->resultRows, $this->resultCols);
    }

    public function store_result(): bool {
        return true;
    }

    public function free_result(): void {}

    public function close(): bool {
        return true;
    }
}

class mysqli {
    public ?string $connect_error = null;
    public int $connect_errno = 0;
    public string $error = '';
    public int $errno = 0;
    public int $insert_id = 0;
    public int $affected_rows = 0;
    public string $server_info = '8.0.36-studio';
    public string $host_info = 'Localhost via Virtual MySQLi';
    public string $sqlstate = '00000';
    public string $host;
    public string $dbname;
    public string $user;
    public string $dbId;
    public ?\PDO $pdo = null;
    private string $file;

    public function __construct(string $hostname = 'localhost', string $username = 'root', ?string $password = null, ?string $database = null, ?int $port = null, ?string $socket = null) {
        $this->host = $hostname !== '' ? $hostname : 'localhost';
        $this->user = $username;
        $this->dbname = $database ?? '';
        $this->dbId = $this->host . '/' . ($this->dbname !== '' ? $this->dbname : 'default');
        $this->file = StudioDb::fileFor($this->host, $this->dbname);
        if (!is_dir(STUDIO_DB_DIR)) @mkdir(STUDIO_DB_DIR, 0777, true);
        try {
            $pdo = new \PDO('sqlite:' . $this->file);
            $pdo->setAttribute(\PDO::ATTR_ERRMODE, \PDO::ERRMODE_EXCEPTION);
            $pdo->setAttribute(\PDO::ATTR_DEFAULT_FETCH_MODE, \PDO::FETCH_ASSOC);
            $pdo->exec('PRAGMA foreign_keys = ON');
            $pdo->sqliteCreateFunction('now', static fn() => date('Y-m-d H:i:s'));
            $pdo->sqliteCreateFunction('concat', static function (...$args) {
                return implode('', array_map(static fn($a) => (string)$a, $args));
            });
            $this->pdo = $pdo;
            StudioDb::register($this->file, $this->host, $this->dbname);
        } catch (\Throwable $e) {
            $this->connect_errno = 1045;
            $this->connect_error = 'Access denied for user \'' . $username . '\'@\'' . $this->host . '\' (' . $e->getMessage() . ')';
            $this->errno = 1045;
            $this->error = $this->connect_error;
        }
    }

    public function set_charset(string $charset): bool { return true; }
    public function ping(): bool { return $this->pdo !== null; }
    public function begin_transaction(int $flags = 0, ?string $name = null): bool { return $this->pdo ? $this->pdo->beginTransaction() : false; }
    public function commit(int $flags = 0, ?string $name = null): bool { return $this->pdo ? $this->pdo->commit() : false; }
    public function rollback(int $flags = 0, ?string $name = null): bool { return $this->pdo ? $this->pdo->rollBack() : false; }

    public function real_escape_string(string $string): string {
        return str_replace(['\\', "\0", "\n", "\r", "'", '"', "\x1a"], ['\\\\', '\\0', '\\n', '\\r', "\\'", '\\"', '\\Z'], $string);
    }

    public function query(string $sql) {
        if ($this->pdo === null) return false;
        $norm = StudioDb::normalizeSql($sql);
        $action = StudioDb::actionOf($norm);
        try {
            $stmt = $this->pdo->query($norm);
            if ($stmt === false) return false;
            if ($stmt->columnCount() > 0) {
                $rows = $stmt->fetchAll(\PDO::FETCH_ASSOC);
                $cols = count($rows) > 0 ? array_keys($rows[0]) : $this->columnsOf($stmt);
                $this->affected_rows = count($rows);
                StudioState::logQuery($this->dbId, $sql, [], count($rows), $action, null);
                return new mysqli_result($rows, $cols);
            }
            $this->affected_rows = $stmt->rowCount();
            $this->insert_id = (int)$this->pdo->lastInsertId();
            StudioState::logQuery($this->dbId, $sql, [], $this->affected_rows, $action, null);
            return true;
        } catch (\Throwable $e) {
            $this->errno = 1064;
            $this->error = $e->getMessage();
            $this->sqlstate = '42000';
            StudioState::logQuery($this->dbId, $sql, [], 0, $action, $e->getMessage());
            return false;
        }
    }

    public function prepare(string $sql): mysqli_stmt|false {
        if ($this->pdo === null) return false;
        $norm = StudioDb::normalizeSql($sql);
        try {
            $ps = $this->pdo->prepare($norm);
            if ($ps === false) return false;
            return new mysqli_stmt($this, $sql, $ps);
        } catch (\Throwable $e) {
            $this->errno = 1064;
            $this->error = $e->getMessage();
            StudioState::logQuery($this->dbId, $sql, [], 0, StudioDb::actionOf($norm), $e->getMessage());
            return false;
        }
    }

    public function close(): bool {
        $this->pdo = null;
        return true;
    }

    private function columnsOf(\PDOStatement $stmt): array {
        $cols = [];
        for ($i = 0; $i < $stmt->columnCount(); $i++) {
            $meta = $stmt->getColumnMeta($i);
            if ($meta && isset($meta['name'])) $cols[] = $meta['name'];
        }
        return $cols;
    }
}

function mysqli_connect(string $hostname = 'localhost', string $username = 'root', ?string $password = null, ?string $database = null, ?int $port = null, ?string $socket = null) {
    return new mysqli($hostname, $username, $password, $database, $port, $socket);
}

} // namespace StudioApp

namespace {
    if (!class_exists('mysqli', false)) {
        class_alias('StudioApp\\mysqli', 'mysqli');
        class_alias('StudioApp\\mysqli_stmt', 'mysqli_stmt');
        class_alias('StudioApp\\mysqli_result', 'mysqli_result');
    }
}
