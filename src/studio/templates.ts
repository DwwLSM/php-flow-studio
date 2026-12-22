import type { Bi } from '../engine/types';

export interface StudioTemplate {
  id: string;
  name: Bi;
  description: Bi;
  files: Record<string, string>;
  order: string[];
  active: string;
}

const GUESTBOOK_CSS = `:root { color-scheme: light; }
* { box-sizing: border-box; }
body {
  margin: 0; padding: 28px 16px 48px; background: #f4f1ea; color: #26221c;
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; line-height: 1.5;
}
.card { max-width: 640px; margin: 0 auto; }
.head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
h1 { margin: 0; font-size: 26px; letter-spacing: -0.02em; }
.pill { background: #26221c; color: #fff; border-radius: 999px; padding: 3px 11px; font-size: 12px; }
.form { display: grid; gap: 6px; background: #fff; border: 1px solid #e2dccf; border-radius: 14px; padding: 14px; margin-bottom: 18px; }
.form label { font-size: 12px; font-weight: 600; color: #6b6153; margin-top: 4px; }
input, textarea { width: 100%; padding: 8px 10px; border: 1px solid #d8d0bf; border-radius: 9px; font: inherit; background: #fffdf8; }
input:focus, textarea:focus { outline: 2px solid #c2410c; outline-offset: 1px; }
button { justify-self: start; margin-top: 8px; background: #c2410c; color: #fff; border: none; padding: 8px 16px; border-radius: 9px; font-weight: 600; cursor: pointer; }
button:hover { background: #9a3412; }
.error { background: #fee2e2; color: #991b1b; border-radius: 9px; padding: 8px 12px; font-size: 13px; }
.entries { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.entries li { background: #fff; border: 1px solid #e2dccf; border-radius: 14px; padding: 12px 14px; }
.entries .meta { font-size: 12px; color: #8a7f6e; margin-left: 8px; }
.entries p { margin: 6px 0 8px; }
.row { display: flex; gap: 12px; align-items: center; }
.link { color: #c2410c; font-size: 13px; text-decoration: none; }
.link:hover { text-decoration: underline; }
.link.danger { color: #b91c1c; }
`;

const AUTH_CSS = `:root { color-scheme: light; }
* { box-sizing: border-box; }
body {
  margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #0f172a; color: #e2e8f0;
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; line-height: 1.5;
}
.card { width: 100%; max-width: 380px; background: #1e293b; border: 1px solid #334155; border-radius: 18px; padding: 26px 24px; }
h1 { margin: 0 0 6px; font-size: 22px; letter-spacing: -0.02em; }
.hint { margin: 0 0 16px; font-size: 13px; color: #94a3b8; }
.hint code { background: #334155; padding: 1px 6px; border-radius: 5px; color: #e2e8f0; }
form { display: grid; gap: 6px; }
label { font-size: 12px; font-weight: 600; color: #94a3b8; margin-top: 6px; }
input { width: 100%; padding: 9px 11px; border-radius: 9px; border: 1px solid #475569; background: #0f172a; color: #f8fafc; font: inherit; }
input:focus { outline: 2px solid #38bdf8; outline-offset: 1px; }
button, .button { display: inline-block; margin-top: 14px; background: #38bdf8; color: #082f49; border: none; padding: 9px 16px; border-radius: 9px; font-weight: 700; cursor: pointer; text-decoration: none; font-size: 14px; }
button:hover, .button:hover { background: #7dd3fc; }
.error { background: #7f1d1d; color: #fecaca; border-radius: 9px; padding: 8px 12px; font-size: 13px; margin: 0 0 10px; }
p { color: #cbd5e1; font-size: 14px; }
`;

const DUAL_CSS = `:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; padding: 26px 18px 46px; background: #eef6f4; color: #17332d; font-family: 'Segoe UI', system-ui, sans-serif; line-height: 1.5; }
.wrap { max-width: 860px; margin: 0 auto; }
h1 { margin: 0 0 4px; font-size: 25px; letter-spacing: -0.02em; }
.sub { margin: 0 0 18px; color: #3f6b61; font-size: 14px; }
form { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
input { flex: 1 1 180px; padding: 9px 11px; border: 1px solid #b8d6cf; border-radius: 9px; font: inherit; background: #fff; }
button { background: #0f766e; color: #fff; border: none; padding: 9px 16px; border-radius: 9px; font-weight: 600; cursor: pointer; }
button:hover { background: #115e59; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px; }
.db { background: #fff; border: 1px solid #c5e0d9; border-radius: 14px; padding: 14px; }
.db h2 { margin: 0 0 2px; font-size: 15px; font-family: Consolas, monospace; }
.db .host { font-size: 12px; color: #4b7d72; margin-bottom: 10px; font-family: Consolas, monospace; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th { text-align: left; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #4b7d72; border-bottom: 1px solid #d7ebe5; padding: 4px 6px; }
td { padding: 5px 6px; border-bottom: 1px solid #eef6f4; }
.empty { color: #6c8c85; font-style: italic; font-size: 13px; }
.flash { background: #fef3c7; color: #92400e; border-radius: 9px; padding: 8px 12px; margin-bottom: 12px; font-size: 13px; }
`;

const guestbookIndex = `<?php
require 'db.php';

$errors = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (isset($_POST['update_id'])) {
        $id = (int)$_POST['update_id'];
        $message = trim($_POST['message'] ?? '');
        if ($message === '') {
            $errors[] = 'The message cannot be empty.';
        } else {
            $stmt = $conn->prepare('UPDATE entries SET message = ? WHERE id = ?');
            $stmt->bind_param('si', $message, $id);
            $stmt->execute();
            header('Location: index.php');
            exit;
        }
    } else {
        $name = trim($_POST['name'] ?? '');
        $message = trim($_POST['message'] ?? '');
        if ($name === '' || $message === '') {
            $errors[] = 'Please fill in both your name and a message.';
        } else {
            $stmt = $conn->prepare('INSERT INTO entries (name, message) VALUES (?, ?)');
            $stmt->bind_param('ss', $name, $message);
            $stmt->execute();
            header('Location: index.php');
            exit;
        }
    }
}

if (isset($_GET['delete'])) {
    $id = (int)$_GET['delete'];
    $stmt = $conn->prepare('DELETE FROM entries WHERE id = ?');
    $stmt->bind_param('i', $id);
    $stmt->execute();
    header('Location: index.php');
    exit;
}

$editing = null;
if (isset($_GET['edit'])) {
    $id = (int)$_GET['edit'];
    $stmt = $conn->prepare('SELECT * FROM entries WHERE id = ?');
    $stmt->bind_param('i', $id);
    $stmt->execute();
    $editing = $stmt->get_result()->fetch_assoc();
}

$res = $conn->query('SELECT * FROM entries ORDER BY id DESC');
$total = $res->num_rows;
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Guestbook · PHP Flow Studio</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main class="card">
    <header class="head">
      <h1>Guestbook</h1>
      <span class="pill"><?= $total ?> <?= $total === 1 ? 'entry' : 'entries' ?></span>
    </header>

    <?php if ($errors): ?>
      <p class="error"><?= htmlspecialchars($errors[0]) ?></p>
    <?php endif; ?>

    <?php if ($editing): ?>
      <form method="post" class="form">
        <input type="hidden" name="update_id" value="<?= (int)$editing['id'] ?>">
        <label>Editing the message from <?= htmlspecialchars($editing['name']) ?></label>
        <textarea name="message" rows="2"><?= htmlspecialchars($editing['message']) ?></textarea>
        <div class="row">
          <button type="submit">Save change</button>
          <a class="link" href="index.php">Cancel</a>
        </div>
      </form>
    <?php else: ?>
      <form method="post" class="form">
        <label>Name</label>
        <input type="text" name="name" placeholder="Ada">
        <label>Message</label>
        <textarea name="message" rows="2" placeholder="Hello from PHP!"></textarea>
        <button type="submit">Sign the guestbook</button>
      </form>
    <?php endif; ?>

    <ul class="entries">
      <?php while ($row = $res->fetch_assoc()): ?>
        <li>
          <div>
            <strong><?= htmlspecialchars($row['name']) ?></strong>
            <span class="meta">#<?= $row['id'] ?> · <?= htmlspecialchars($row['created_at']) ?></span>
          </div>
          <p><?= htmlspecialchars($row['message']) ?></p>
          <div class="row">
            <a class="link" href="?edit=<?= $row['id'] ?>">Edit</a>
            <a class="link danger" href="?delete=<?= $row['id'] ?>">Delete</a>
          </div>
        </li>
      <?php endwhile; ?>
    </ul>
  </main>
</body>
</html>
`;

const guestbookDb = `<?php
// Shared database bootstrap: opens the virtual MySQLi connection and makes
// sure the entries table exists.
$conn = new mysqli('localhost', 'root', '', 'demo_app');
if ($conn->connect_error) {
    die('Database connection failed: ' . $conn->connect_error);
}

$conn->query("CREATE TABLE IF NOT EXISTS entries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

$count = $conn->query('SELECT COUNT(*) AS c FROM entries')->fetch_assoc();
if ((int)$count['c'] === 0) {
    $conn->query("INSERT INTO entries (name, message) VALUES ('Studio bot', 'Welcome! Write the first entry.')");
}
`;

const authDb = `<?php
$conn = new mysqli('localhost', 'root', '', 'demo_app');
if ($conn->connect_error) {
    die('Database connection failed: ' . $conn->connect_error);
}

$conn->query("CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

// Seed the demo account once: alice / secret123
$alice = 'alice';
$check = $conn->prepare('SELECT id FROM users WHERE username = ?');
$check->bind_param('s', $alice);
$check->execute();
if ($check->get_result()->fetch_assoc() === null) {
    $hash = password_hash('secret123', PASSWORD_DEFAULT);
    $insert = $conn->prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)');
    $insert->bind_param('ss', $alice, $hash);
    $insert->execute();
}
`;

const loginIndex = `<?php
session_start();
if (!empty($_SESSION['user'])) {
    header('Location: dashboard.php');
    exit;
}
$error = isset($_GET['error']);
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Sign in · PHP Flow Studio</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main class="card">
    <h1>Sign in</h1>
    <p class="hint">Demo account: <code>alice</code> / <code>secret123</code></p>
    <?php if ($error): ?>
      <p class="error">Wrong username or password. Try again.</p>
    <?php endif; ?>
    <form method="post" action="login.php">
      <label>Username</label>
      <input type="text" name="username" value="alice" autocomplete="username">
      <label>Password</label>
      <input type="password" name="password" autocomplete="current-password">
      <button type="submit">Sign in</button>
    </form>
  </main>
</body>
</html>
`;

const loginAction = `<?php
session_start();
require 'db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: index.php');
    exit;
}

$username = trim($_POST['username'] ?? '');
$password = $_POST['password'] ?? '';

$stmt = $conn->prepare('SELECT username, password_hash FROM users WHERE username = ?');
$stmt->bind_param('s', $username);
$stmt->execute();
$user = $stmt->get_result()->fetch_assoc();

if ($user && password_verify($password, $user['password_hash'])) {
    $_SESSION['user'] = $user['username'];
    header('Location: dashboard.php');
    exit;
}

header('Location: index.php?error=1');
exit;
`;

const dashboard = `<?php
session_start();
if (empty($_SESSION['user'])) {
    header('Location: index.php');
    exit;
}
$user = $_SESSION['user'];
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Dashboard · PHP Flow Studio</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main class="card">
    <h1>Welcome back, <?= htmlspecialchars($user) ?>!</h1>
    <p>This page is only visible while your PHP session is active. Close the tab and come back later — the session ID cookie is still in the browser jar.</p>
    <p><a class="button" href="logout.php">Sign out</a></p>
  </main>
</body>
</html>
`;

const logout = `<?php
session_start();
session_destroy();
header('Location: index.php');
exit;
`;

const dualDb = `<?php
// Two independent connections: a local database and a remote mirror.
$local = new mysqli('localhost', 'root', '', 'demo_app');
$remote = new mysqli('129.23.12.23', 'root', '', 'demo_app');
if ($local->connect_error) {
    die('Local database failed: ' . $local->connect_error);
}
if ($remote->connect_error) {
    die('Remote database failed: ' . $remote->connect_error);
}

$sql = "CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
$local->query($sql);
$remote->query($sql);
`;

const dualIndex = `<?php
require 'db.php';

$message = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $name = trim($_POST['name'] ?? '');
    $email = trim($_POST['email'] ?? '');
    if ($name !== '' && $email !== '') {
        $stmt = $local->prepare('INSERT INTO users (name, email) VALUES (?, ?)');
        $stmt->bind_param('ss', $name, $email);
        $stmt->execute();

        $stmt = $remote->prepare('INSERT INTO users (name, email) VALUES (?, ?)');
        $stmt->bind_param('ss', $name, $email);
        $stmt->execute();

        header('Location: index.php');
        exit;
    }
    $message = 'Please fill in both name and email.';
}

$localRows = $local->query('SELECT * FROM users ORDER BY id DESC')->fetch_all(MYSQLI_ASSOC);
$remoteRows = $remote->query('SELECT * FROM users ORDER BY id DESC')->fetch_all(MYSQLI_ASSOC);
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Dual-Database Sync · PHP Flow Studio</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div class="wrap">
    <h1>Dual-Database Sync</h1>
    <p class="sub">One form, two <code>mysqli</code> connections — each database keeps its own table.</p>

    <?php if ($message !== ''): ?><p class="flash"><?= htmlspecialchars($message) ?></p><?php endif; ?>

    <form method="post">
      <input type="text" name="name" placeholder="Name">
      <input type="email" name="email" placeholder="Email">
      <button type="submit">Write to both databases</button>
    </form>

    <div class="grid">
      <section class="db">
        <h2>$local</h2>
        <div class="host">localhost · demo_app · <?= count($localRows) ?> rows</div>
        <?php if (count($localRows) === 0): ?>
          <p class="empty">No rows yet.</p>
        <?php else: ?>
          <table><thead><tr><th>ID</th><th>Name</th><th>Email</th></tr></thead><tbody>
          <?php foreach ($localRows as $row): ?>
            <tr><td><?= $row['id'] ?></td><td><?= htmlspecialchars($row['name']) ?></td><td><?= htmlspecialchars($row['email']) ?></td></tr>
          <?php endforeach; ?>
          </tbody></table>
        <?php endif; ?>
      </section>

      <section class="db">
        <h2>$remote</h2>
        <div class="host">129.23.12.23 · demo_app · <?= count($remoteRows) ?> rows</div>
        <?php if (count($remoteRows) === 0): ?>
          <p class="empty">No rows yet.</p>
        <?php else: ?>
          <table><thead><tr><th>ID</th><th>Name</th><th>Email</th></tr></thead><tbody>
          <?php foreach ($remoteRows as $row): ?>
            <tr><td><?= $row['id'] ?></td><td><?= htmlspecialchars($row['name']) ?></td><td><?= htmlspecialchars($row['email']) ?></td></tr>
          <?php endforeach; ?>
          </tbody></table>
        <?php endif; ?>
      </section>
    </div>
  </div>
</body>
</html>
`;

const blankIndex = `<?php
$title = 'Hello from PHP';
$features = [
    'Zero-install PHP 8.3 runtime (WebAssembly)',
    'Virtual MySQLi databases that persist in your browser',
    'Live preview, request log and SQL log',
];
$now = date('Y-m-d H:i');
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= htmlspecialchars($title) ?></title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main class="card">
    <h1><?= htmlspecialchars($title) ?></h1>
    <p>Edit <code>index.php</code> or <code>style.css</code>, then press <kbd>Ctrl/⌘+S</kbd> to refresh the preview.</p>
    <ul>
      <?php foreach ($features as $feature): ?>
        <li><?= htmlspecialchars($feature) ?></li>
      <?php endforeach; ?>
    </ul>
    <p class="stamp">Server time: <?= htmlspecialchars($now) ?></p>
  </main>
</body>
</html>
`;

const blankCss = `* { box-sizing: border-box; }
body {
  margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
  background: linear-gradient(160deg, #0f172a, #1e293b); color: #e2e8f0;
  font-family: 'Segoe UI', system-ui, sans-serif; line-height: 1.6;
}
.card { max-width: 520px; background: rgba(15, 23, 42, 0.72); border: 1px solid #334155; border-radius: 20px; padding: 30px 28px; }
h1 { margin: 0 0 10px; font-size: 28px; letter-spacing: -0.03em; }
code, kbd { background: #334155; padding: 1px 7px; border-radius: 6px; font-size: 0.9em; }
ul { padding-left: 20px; color: #cbd5e1; }
.stamp { margin-top: 18px; font-size: 13px; color: #7dd3fc; font-family: Consolas, monospace; }
`;

export const templates: StudioTemplate[] = [
  {
    id: 'guestbook',
    name: { en: 'Simple Guestbook CRUD', zhHans: '简易留言簿 CRUD', zhHant: '簡易留言簿 CRUD' },
    description: {
      en: 'Forms, prepared INSERT / UPDATE / DELETE and a list rendered with while + fetch_assoc().',
      zhHans: '表单、预处理 INSERT / UPDATE / DELETE，以及 while + fetch_assoc() 渲染的列表。',
      zhHant: '表單、預處理 INSERT / UPDATE / DELETE，以及 while + fetch_assoc() 渲染的清單。',
    },
    files: { '/index.php': guestbookIndex, '/db.php': guestbookDb, '/style.css': GUESTBOOK_CSS },
    order: ['/index.php', '/db.php', '/style.css'],
    active: '/index.php',
  },
  {
    id: 'login',
    name: { en: 'Login & Session Dashboard', zhHans: '登录与 Session 仪表盘', zhHant: '登入與 Session 儀表板' },
    description: {
      en: 'password_hash / password_verify, $_SESSION guard, header(Location) redirects and a sign-out flow.',
      zhHans: 'password_hash / password_verify、$_SESSION 守卫、header(Location) 重定向与退出登录。',
      zhHant: 'password_hash / password_verify、$_SESSION 守衛、header(Location) 重新導向與登出流程。',
    },
    files: {
      '/index.php': loginIndex,
      '/login.php': loginAction,
      '/dashboard.php': dashboard,
      '/logout.php': logout,
      '/db.php': authDb,
      '/style.css': AUTH_CSS,
    },
    order: ['/index.php', '/login.php', '/dashboard.php', '/logout.php', '/db.php', '/style.css'],
    active: '/index.php',
  },
  {
    id: 'dual',
    name: { en: 'Dual-Database Sync Demo', zhHans: '双数据库同步演示', zhHant: '雙資料庫同步示範' },
    description: {
      en: 'Two mysqli handles (localhost + 129.23.12.23) writing the same row to independent databases.',
      zhHans: '两个 mysqli 连接（localhost 与 129.23.12.23）把同一行写入各自独立的数据库。',
      zhHant: '兩個 mysqli 連線（localhost 與 129.23.12.23）把同一筆資料寫入各自獨立的資料庫。',
    },
    files: { '/index.php': dualIndex, '/db.php': dualDb, '/style.css': DUAL_CSS },
    order: ['/index.php', '/db.php', '/style.css'],
    active: '/index.php',
  },
  {
    id: 'blank',
    name: { en: 'Blank PHP + CSS App', zhHans: '空白 PHP + CSS 应用', zhHant: '空白 PHP + CSS 應用' },
    description: {
      en: 'A tiny starter with a loop, a date and a stylesheet — build anything from here.',
      zhHans: '带循环、日期和样式表的最小起点——从这里开始搭任何东西。',
      zhHant: '帶迴圈、日期和樣式表的最小起點——從這裡開始建任何東西。',
    },
    files: { '/index.php': blankIndex, '/style.css': blankCss },
    order: ['/index.php', '/style.css'],
    active: '/index.php',
  },
];

export function templateById(id: string): StudioTemplate {
  return templates.find((t) => t.id === id) || templates[0];
}
