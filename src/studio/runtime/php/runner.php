<?php
/**
 * Per-request entry point for the Web Studio. The TS router writes
 * /internal/req.json, then runs this script through PHP-Wasm and captures
 * stdout as the response body. StudioState::begin() registers a shutdown
 * handler that writes /internal/result.json (status, headers, SQL log,
 * session snapshot) so fatal errors are still reported.
 */
ini_set('display_errors', '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);
require_once '/internal/shim.php';

$req = json_decode((string)@file_get_contents('/internal/req.json'), true);
if (!is_array($req)) $req = [];
$path = (string)($req['path'] ?? '/index.php');
$method = strtoupper((string)($req['method'] ?? 'GET'));

\StudioApp\StudioState::begin();

$_GET = [];
foreach (($req['get'] ?? []) as $pair) {
    if (is_array($pair) && count($pair) >= 2) $_GET[(string)$pair[0]] = (string)$pair[1];
}
$_POST = [];
foreach (($req['post'] ?? []) as $pair) {
    if (is_array($pair) && count($pair) >= 2) $_POST[(string)$pair[0]] = (string)$pair[1];
}
$_COOKIE = [];
foreach (($req['cookies'] ?? []) as $k => $v) {
    $_COOKIE[(string)$k] = (string)$v;
}
$_FILES = [];
$_REQUEST = array_merge($_GET, $_POST);
$qs = http_build_query($_GET);
$_SERVER = [
    'REQUEST_METHOD' => $method,
    'REQUEST_URI' => $path . ($qs !== '' ? '?' . $qs : ''),
    'SCRIPT_NAME' => $path,
    'PHP_SELF' => $path,
    'SCRIPT_FILENAME' => '/app' . $path,
    'DOCUMENT_ROOT' => '/app',
    'HTTP_HOST' => 'localhost',
    'SERVER_NAME' => 'localhost',
    'SERVER_PORT' => '80',
    'SERVER_PROTOCOL' => 'HTTP/1.1',
    'REMOTE_ADDR' => '127.0.0.1',
    'QUERY_STRING' => $qs,
    'REQUEST_TIME' => time(),
    'REQUEST_TIME_FLOAT' => microtime(true),
];
$_SESSION = [];

$target = '/app' . $path;
if (!is_file($target)) {
    \StudioApp\StudioState::$status = 404;
    echo '<!doctype html><html><head><meta charset="utf-8"><title>404 Not Found</title></head><body style="font-family:system-ui;background:#0b1020;color:#e2e8f0;padding:40px"><h1>404 Not Found</h1><p>' . htmlspecialchars($path) . ' does not exist in this project.</p></body></html>';
} else {
    chdir('/app');
    require $target;
}
