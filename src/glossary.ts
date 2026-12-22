import type { Bi, Language, NodeId, Tone } from './engine/types';

/**
 * Hover glossary — the single source of truth for every glossary popover.
 *
 * GlossaryId extends NodeId so every stage actor is forced (by the type
 * system) to own an entry; ActorShell applies glossAttrs(type) to its title.
 * The extra ids cover concepts that live on badges or in the client-inputs
 * drawer rather than on an actor header.
 */
export type GlossaryId = NodeId | 'mysql-connect' | 'get' | 'post' | 'cookie';

export interface GlossaryEntry {
  /** Localized display name. */
  title: Bi;
  /** Canonical English term, shown after a middle dot: `伺服器工作階段 · Session`. */
  term: string;
  /** Plain-language definition, 1–2 sentences. Backticked spans render as code. */
  body: Bi;
  /** One-line key distinction / mental model. */
  contrast: Bi;
  /** Actor accent reused by the card (matches the .tone-* palette). */
  tone: Tone;
}

export const GLOSSARY: Record<GlossaryId, GlossaryEntry> = {
  browser: {
    title: { en: 'Browser', zhHans: '浏览器', zhHant: '瀏覽器' },
    term: 'Client',
    body: {
      en: 'The client side: sends HTTP requests and displays only the final response the server returns. PHP source code and database credentials never reach it.',
      zhHans: '客户端：向服务器发出 HTTP 请求，只显示服务器最终返回的响应。PHP 源码和数据库凭据始终留在服务器端，浏览器看不到。',
      zhHant: '用戶端：向伺服器發出 HTTP 請求，只顯示伺服器最終傳回的內容。PHP 原始碼和資料庫憑證始終留在伺服器端，瀏覽器看不到。',
    },
    contrast: {
      en: 'Client checks are convenience; server checks are the real gate.',
      zhHans: '前端校验只是体验，服务器校验才是关卡。',
      zhHant: '用戶端檢查只是體驗，伺服器驗證才是關卡。',
    },
    tone: 'sky',
  },
  server: {
    title: { en: 'PHP server', zhHans: 'PHP 服务器', zhHant: 'PHP 伺服器' },
    term: 'Server-side script',
    body: {
      en: 'PHP is a server-side script: it runs on the server, reads input, talks to MySQL, then sends back only the rendered output.',
      zhHans: 'PHP 是服务器端脚本：在服务器上读取输入、连接 MySQL，最后只把渲染好的输出发回浏览器。',
      zhHant: 'PHP 是伺服器端腳本：在伺服器上讀取輸入、連線 MySQL，最後只把渲染好的輸出傳回瀏覽器。',
    },
    contrast: {
      en: 'The browser receives output, never the PHP source.',
      zhHans: '浏览器只拿到输出，看不到 PHP 源码。',
      zhHant: '瀏覽器只拿到輸出，看不到 PHP 原始碼。',
    },
    tone: 'violet',
  },
  gate: {
    title: { en: 'Validation gate', zhHans: '校验门', zhHant: '驗證閘門' },
    term: 'empty() / die()',
    body: {
      en: 'Server-side checks that run before any real work: is the field present, is the value valid? One failed check calls `die()` and stops the script right there.',
      zhHans: '服务器端的前置检查：字段有没有送来（存在性检验）、值是否有效。只要有一条不通过，就调用 `die()` 让脚本立刻停止。',
      zhHant: '伺服器端的檢查：欄位有沒有送來（存在性檢驗）、值是否有效（數據有效性檢驗）。只要有一條不通過，就呼叫 `die()` 讓指令碼立刻停止。',
    },
    contrast: {
      en: 'Client checks can be skipped; server validation cannot.',
      zhHans: '前端检查能被绕过，服务器校验不能。',
      zhHant: '用戶端檢查能被繞過，伺服器驗證不能。',
    },
    tone: 'pink',
  },
  filter: {
    title: { en: 'Sanitizer', zhHans: '净化器', zhHant: '淨化器' },
    term: 'trim() / htmlspecialchars()',
    body: {
      en: 'Cleans raw input before it is stored or shown: `trim()` strips stray whitespace, `htmlspecialchars()` turns `<`, `>` and `&` into entities so they display as text.',
      zhHans: '在保存或显示之前清理输入：`trim()` 去掉首尾空白，`htmlspecialchars()` 把 `<`、`>`、`&` 等字符转成实体，让它们只显示为文字。',
      zhHant: '在儲存或顯示之前清理輸入：`trim()` 去掉首尾空白，`htmlspecialchars()` 把 `<`、`>`、`&` 等字元跳脫成實體，讓它們只顯示為文字。',
    },
    contrast: {
      en: 'Escaping stops XSS; only placeholders stop SQL injection.',
      zhHans: '转义防 XSS；防 SQL 注入还得靠占位符。',
      zhHant: '跳脫防 XSS；防 SQL 注入還得靠佔位符。',
    },
    tone: 'cyan',
  },
  session: {
    title: { en: 'Session', zhHans: '服务器会话', zhHant: '伺服器工作階段' },
    term: 'Session',
    body: {
      en: 'HTTP is stateless, so sessions keep user state between requests in private server memory. The browser holds only a session ID (`PHPSESSID`) in its cookie jar.',
      zhHans: 'HTTP 是无状态协议，本身不记得谁是谁。Session 把用户状态保存在服务器端，浏览器只拿到一个会话编号 `PHPSESSID`（通常存在 Cookie 里）。',
      zhHant: 'HTTP 是無狀態協定，本身不記得誰是誰。工作階段把使用者狀態存在伺服器端的私有記憶體，瀏覽器只拿到一個工作階段編號 `PHPSESSID`（通常存在 Cookie 裡）。',
    },
    contrast: {
      en: 'Session data stays on the server; the cookie is just the ticket.',
      zhHans: 'Session 数据留在服务器，Cookie 只是凭证。',
      zhHant: '工作階段資料留在伺服器，Cookie 只是憑證。',
    },
    tone: 'emerald',
  },
  sql: {
    title: { en: 'SQL blueprint', zhHans: 'SQL 蓝图', zhHant: 'SQL 藍圖' },
    term: 'Prepared statement',
    body: {
      en: 'Sends the SQL command with `?` placeholders first, then binds values separately. MySQL parses the command before it ever sees the data.',
      zhHans: '先把带 `?` 占位符的 SQL 命令发给数据库，再单独绑定参数值——这就是预处理语句。数据库先解析命令结构，之后才看到数据本身。',
      zhHant: '先把帶 `?` 佔位符的 SQL 指令送給資料庫，再單獨綁定參數值——這就是預備語句。資料庫先解析指令結構，之後才看到資料本身。',
    },
    contrast: {
      en: "`' OR '1'='1` stays plain text, never executable SQL.",
      zhHans: "`' OR '1'='1` 只是文字，永远拼不进 SQL。",
      zhHant: "`' OR '1'='1` 只是文字，永遠拼不進 SQL。",
    },
    tone: 'rose',
  },
  mysql: {
    title: { en: 'MySQL database', zhHans: 'MySQL 数据库', zhHant: 'MySQL 資料庫' },
    term: 'Table / Field / Record',
    body: {
      en: 'Stores structured data in tables: fields are the columns, records are the rows, and `id` is the primary key that identifies each record.',
      zhHans: '把结构化数据存在数据表里：字段是列，记录是行，主键（`id`）唯一标识每一条记录。',
      zhHant: '把結構化資料存在資料表裡：欄位是直欄，記錄是資料列，主鍵（`id`）唯一標識每一筆記錄。',
    },
    contrast: {
      en: 'MySQL only answers the queries the server sends.',
      zhHans: '数据库只听服务器发来的 SQL。',
      zhHant: '資料庫只聽伺服器送來的 SQL。',
    },
    tone: 'amber',
  },
  response: {
    title: { en: 'HTTP response', zhHans: 'HTTP 响应', zhHant: 'HTTP 回應' },
    term: 'echo / die',
    body: {
      en: 'The HTTP response the server sends back: status `200 OK` plus whatever was echoed, or the halt message from `die()`. Anything echoed before a halt stays in the body.',
      zhHans: '服务器发回的 HTTP 响应：状态 `200 OK` 加上所有 echo 的内容，或者 `die()` 的中止信息。中止之前已经输出的内容仍会留在响应正文里。',
      zhHant: '伺服器傳回的 HTTP 回應：狀態 `200 OK` 加上所有 echo 的內容，或者 `die()` 的中止訊息。中止之前已經輸出的內容仍會留在回應主體裡。',
    },
    contrast: {
      en: 'Output streams in order; headers leave before the first echo.',
      zhHans: '输出按序发出；响应头要先于第一次 echo。',
      zhHant: '輸出按序傳送；回應標頭要先於第一次 echo。',
    },
    tone: 'lime',
  },
  'mysql-connect': {
    title: { en: 'MySQLi connection', zhHans: 'MySQLi 连接', zhHant: 'MySQLi 連線' },
    term: 'new mysqli',
    body: {
      en: 'Opens a live channel from PHP to MySQL with host, username, password and database name. On failure the error lands in `connect_error` instead of throwing.',
      zhHans: '用主机名、用户名、密码和数据库名，在 PHP 服务器与 MySQL 之间打开一条连接。连接失败时错误会写进 `connect_error`，而不是直接抛异常。',
      zhHant: '用主機名稱、使用者名稱、密碼和資料庫名稱，在 PHP 伺服器與 MySQL 之間開啟一條連線。連線失敗時錯誤會寫進 `connect_error`，而不是直接拋出異常。',
    },
    contrast: {
      en: 'Credentials stay on the server; the browser never connects.',
      zhHans: '凭据留在服务器；浏览器不直连 MySQL。',
      zhHant: '憑證留在伺服器；瀏覽器不直連 MySQL。',
    },
    tone: 'amber',
  },
  get: {
    title: { en: 'URL query', zhHans: 'URL 查询参数', zhHant: 'URL 查詢參數' },
    term: '$_GET',
    body: {
      en: 'Reads the `?key=value` pairs appended to the URL; PHP puts them in `$_GET`. Visible in the address bar, easy to bookmark and share.',
      zhHans: '读取拼在 URL 后面的 `?key=value` 参数，PHP 把它们放进 `$_GET`。会显示在地址栏，可以收藏、可以分享。',
      zhHant: '讀取接在 URL 後面的 `?key=value` 參數，PHP 把它們放進 `$_GET`。會顯示在網址列，可以加入書籤、也可以分享。',
    },
    contrast: {
      en: 'Visible and length-limited — never use it for secrets.',
      zhHans: '看得见、长度有限——别放敏感信息。',
      zhHant: '看得見、長度有限——別放敏感資料。',
    },
    tone: 'sky',
  },
  post: {
    title: { en: 'Form body', zhHans: '表单请求体', zhHant: '表單主體' },
    term: '$_POST',
    body: {
      en: 'Reads form fields sent in the HTTP request body, away from the URL; PHP puts them in `$_POST`. Handles larger payloads and file uploads.',
      zhHans: '读取放在 HTTP 请求体里的表单字段，PHP 把它们放进 `$_POST`，不会出现在 URL 上。适合较长的表单内容和文件上传。',
      zhHant: '讀取放在 HTTP 請求主體裡的表單欄位，PHP 把它們放進 `$_POST`，不會出現在 URL 上。適合較長的表單內容和檔案上傳。',
    },
    contrast: {
      en: 'Hidden from the URL is not encrypted — use HTTPS.',
      zhHans: '不出现在 URL 上不等于加密——保密靠 HTTPS。',
      zhHant: '不出現在 URL 上不等於加密——保密靠 HTTPS。',
    },
    tone: 'violet',
  },
  cookie: {
    title: { en: 'Cookie jar', zhHans: 'Cookie 罐', zhHant: 'Cookie 罐' },
    term: 'setcookie()',
    body: {
      en: 'Small key-value state stored in the browser and sent back automatically on later requests. With an expiry (TTL) it survives visits; without one it lasts for the session.',
      zhHans: '存在浏览器里的小块键值状态，之后的请求会自动带上。设置过期时间（TTL）后可以跨访问保留；不设置就随会话结束失效。',
      zhHant: '存在瀏覽器裡的小型鍵值狀態，之後的請求會自動帶上。設定到期時間（TTL）後可以跨訪問保留；不設定就隨工作階段結束失效。',
    },
    contrast: {
      en: "Stored on the user's machine — inspectable and editable.",
      zhHans: '存在用户机器上，可被查看和修改。',
      zhHant: '存在使用者電腦上，可被檢視和修改。',
    },
    tone: 'amber',
  },
};

export const GLOSSARY_IDS = Object.keys(GLOSSARY) as GlossaryId[];

export function isGlossaryId(raw: string | null | undefined): raw is GlossaryId {
  return typeof raw === 'string' && Object.prototype.hasOwnProperty.call(GLOSSARY, raw);
}

/** `localized name · canonical English term`, collapsed when both are the same. */
export function glossaryTitle(entry: GlossaryEntry, lang: Language): string {
  const name = lang === 'zh-Hans' ? entry.title.zhHans : lang === 'zh-Hant' ? entry.title.zhHant : entry.title.en;
  if (name.trim().toLowerCase() === entry.term.trim().toLowerCase()) return name;
  return name + ' · ' + entry.term;
}

/** Props a trigger element spreads to become glossary-enabled. */
export function glossAttrs(id: GlossaryId): { 'data-gloss': GlossaryId; tabIndex: 0 } {
  return { 'data-gloss': id, tabIndex: 0 };
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface GlossPlacement {
  left: number;
  top: number;
  placement: 'top' | 'bottom';
}

export const GLOSS_MARGIN = 8;
export const GLOSS_GAP = 10;

/**
 * Pure viewport-clamped placement for the glossary card.
 * Prefers below the trigger, flips above when there is no room, and when
 * neither side fits it picks the roomier side — always clamped so the card
 * stays fully inside the viewport.
 */
export function placeGlossary(
  anchor: Rect,
  card: Size,
  viewport: Size,
  margin: number = GLOSS_MARGIN,
  gap: number = GLOSS_GAP,
): GlossPlacement {
  const maxLeft = Math.max(margin, viewport.width - margin - card.width);
  const centered = anchor.left + anchor.width / 2 - card.width / 2;
  const left = Math.min(Math.max(centered, margin), maxLeft);

  const below = anchor.top + anchor.height + gap;
  const above = anchor.top - gap - card.height;
  const maxTop = Math.max(margin, viewport.height - margin - card.height);

  let placement: 'top' | 'bottom';
  let top: number;
  if (below + card.height <= viewport.height - margin) {
    placement = 'bottom';
    top = below;
  } else if (above >= margin) {
    placement = 'top';
    top = above;
  } else {
    const roomBelow = viewport.height - margin - below;
    const roomAbove = anchor.top - gap - margin;
    placement = roomBelow >= roomAbove ? 'bottom' : 'top';
    top = placement === 'bottom' ? below : above;
  }
  top = Math.min(Math.max(top, margin), maxTop);
  return { left, top, placement };
}
