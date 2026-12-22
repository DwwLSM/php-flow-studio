import type { Bi, Language } from './engine/types';

export interface LangOption {
  id: Language;
  short: string;
  label: string;
  htmlLang: string;
}

export const LANGS: LangOption[] = [
  { id: 'zh-Hans', short: '简', label: '简体中文', htmlLang: 'zh-Hans' },
  { id: 'zh-Hant', short: '繁', label: '繁體中文', htmlLang: 'zh-Hant' },
  { id: 'en', short: 'EN', label: 'English', htmlLang: 'en' },
];

/** Accepts the current codes and legacy values ('zh' -> Simplified). */
export function normalizeLanguage(raw: unknown): Language {
  if (typeof raw !== 'string') return 'en';
  const s = raw.trim();
  if (s === 'zh' || s === 'zh-CN' || s === 'zh_CN' || s === 'zh-Hans' || s === 'zh-hans' || s === 'zh-cn') return 'zh-Hans';
  if (s === 'zh-Hant' || s === 'zh-hant' || s === 'zh-TW' || s === 'zh-HK' || s === 'zh_TW' || s === 'zh_HK' || s === 'zh-tw' || s === 'zh-hk') {
    return 'zh-Hant';
  }
  if (s === 'en' || s === 'en-US' || s === 'en-GB') return 'en';
  return 'en';
}

export function pick(bi: Bi | null | undefined, lang: Language): string {
  if (!bi) return '';
  if (lang === 'zh-Hans') return bi.zhHans;
  if (lang === 'zh-Hant') return bi.zhHant;
  return bi.en;
}

const STR = {
  docTitle: {
    en: 'PHP Flow Studio — PHP & MySQLi visual sandbox',
    zhHans: 'PHP Flow Studio — PHP 与 MySQLi 可视化沙箱',
    zhHant: 'PHP Flow Studio — PHP 與 MySQLi 視覺化沙箱',
  },
  docTitleStudio: {
    en: 'Web Studio — PHP & MySQLi browser IDE',
    zhHans: 'Web Studio — PHP 与 MySQLi 浏览器 IDE',
    zhHant: 'Web Studio — PHP 與 MySQLi 瀏覽器 IDE',
  },
  brandSub: { en: 'code → motion sandbox', zhHans: '代码 → 动画沙盒', zhHant: '程式碼 → 動畫沙盒' },
  clientInputs: { en: 'Client inputs', zhHans: '客户端输入', zhHant: '用戶端輸入' },
  autoLayout: { en: 'Auto-layout', zhHans: '自动排版', zhHant: '自動排版' },
  presetMenuAria: { en: 'Examples', zhHans: '示例', zhHant: '範例' },
  langAria: { en: 'Language', zhHans: '界面语言', zhHant: '介面語言' },

  hoverHint: {
    en: 'hover a line → spotlight its actor',
    zhHans: '悬停某行 → 聚焦对应角色',
    zhHant: '游標移到某行 → 聚焦對應角色',
  },
  engineTitle: {
    en: 'C++20 engine compiled to WebAssembly; the script is re-analysed after every edit',
    zhHans: 'C++20 引擎编译为 WebAssembly；每次编辑后都会重新分析脚本',
    zhHant: 'C++20 引擎編譯為 WebAssembly；每次編輯後都會重新分析指令碼',
  },

  drawerEyebrow: { en: 'SIMULATED CLIENT', zhHans: '模拟客户端', zhHant: '模擬用戶端' },
  drawerTitle: { en: 'What the browser sends', zhHans: '浏览器发来的数据', zhHant: '瀏覽器送來的資料' },
  drawerUrlQuery: { en: 'URL query', zhHans: 'URL 查询参数', zhHant: 'URL 查詢參數' },
  drawerFormBody: { en: 'Form body', zhHans: '表单请求体', zhHant: '表單請求主體' },
  drawerEmpty: { en: 'nothing sent', zhHans: '没有数据', zhHant: '沒有資料' },
  drawerAdd: { en: 'Add', zhHans: '添加', zhHant: '新增' },
  drawerPhKey: { en: 'key', zhHans: '参数名', zhHant: '參數名稱' },
  drawerPhField: { en: 'field', zhHans: '字段名', zhHant: '欄位名稱' },
  drawerPhValue: { en: 'value', zhHans: '值', zhHant: '值' },
  drawerEdgeCases: { en: 'EDGE CASES', zhHans: '边界情况', zhHant: '邊界情況' },
  drawerEmptyUser: { en: 'Empty username', zhHans: '空用户名', zhHant: '空白使用者名稱' },
  drawerEmptyUserSub: {
    en: "forces $_POST['user'] = \"\"",
    zhHans: "强制 $_POST['user'] = \"\"",
    zhHant: "強制 $_POST['user'] = \"\"",
  },
  drawerWrongPass: { en: 'Wrong DB password', zhHans: '错误的数据库密码', zhHant: '錯誤的資料庫密碼' },
  drawerWrongPassSub: {
    en: 'MySQL answers 1045 Access denied',
    zhHans: 'MySQL 返回 1045 Access denied',
    zhHant: 'MySQL 回應 1045 Access denied',
  },
  drawerCloseAria: { en: 'Close client inputs', zhHans: '关闭客户端输入', zhHant: '關閉用戶端輸入' },
  drawerParamNameAria: { en: 'Parameter name', zhHans: '参数名', zhHant: '參數名稱' },
  drawerParamValueAria: { en: 'Parameter value', zhHans: '参数值', zhHant: '參數值' },
  drawerRemoveAria: { en: 'Remove parameter', zhHans: '删除参数', zhHant: '刪除參數' },

  stageName: { en: 'Visual stage', zhHans: '可视化舞台', zhHant: '視覺化舞台' },
  zoomOutAria: { en: 'Zoom out', zhHans: '缩小', zhHant: '縮小' },
  zoomInAria: { en: 'Zoom in', zhHans: '放大', zhHant: '放大' },
  fitAria: { en: 'Fit view', zhHans: '适应视图', zhHant: '符合檢視' },
  hintPre: { en: 'Live preview is off — press ', zhHans: '实时预览已关闭——按 ', zhHant: '即時預覽已關閉——按 ' },
  hintPost: { en: ' to animate your code.', zhHans: ' 播放代码动画。', zhHant: ' 播放程式碼動畫。' },
  stateLiveOff: { en: 'live preview off', zhHans: '实时预览已关闭', zhHant: '即時預覽已關閉' },

  actorBrowserKicker: { en: 'CLIENT', zhHans: '客户端', zhHant: '用戶端' },
  actorBrowserTitle: { en: 'Browser', zhHans: '浏览器', zhHant: '瀏覽器' },
  actorServerKicker: { en: 'RUNTIME', zhHans: '运行时', zhHant: '執行環境' },
  actorServerTitle: { en: 'PHP Server', zhHans: 'PHP 服务器', zhHant: 'PHP 伺服器' },
  actorGateKicker: { en: 'VALIDATION', zhHans: '校验', zhHant: '驗證' },
  actorGateTitle: { en: 'Gate', zhHans: '校验门', zhHant: '驗證閘門' },
  actorFilterKicker: { en: 'SANITIZE', zhHans: '清洗', zhHant: '清理' },
  actorFilterTitle: { en: 'Sanitizer Halo', zhHans: '净化光环', zhHant: '淨化光環' },
  actorSessionKicker: { en: 'SERVER-SIDE', zhHans: '服务器端', zhHant: '伺服器端' },
  actorSessionTitle: { en: 'Session Vault', zhHans: 'Session 保险库', zhHant: 'Session 保險庫' },
  actorSqlKicker: { en: 'BLUEPRINT', zhHans: '蓝图', zhHant: '藍圖' },
  actorSqlTitle: { en: 'SQL Blueprint', zhHans: 'SQL 蓝图', zhHant: 'SQL 藍圖' },
  actorMysqlKicker: { en: 'DATABASE', zhHans: '数据库', zhHant: '資料庫' },
  actorMysqlTitle: { en: 'MySQL', zhHans: 'MySQL', zhHant: 'MySQL' },
  actorResponseKicker: { en: 'BROWSER OUTPUT', zhHans: '浏览器输出', zhHant: '瀏覽器輸出' },
  actorResponseTitle: { en: 'HTTP Response', zhHans: 'HTTP 响应', zhHant: 'HTTP 回應' },

  stIdle: { en: 'idle', zhHans: '待机', zhHant: '待機' },
  stRunning: { en: 'running', zhHans: '运行中', zhHant: '執行中' },
  stDone: { en: 'done', zhHans: '完成', zhHant: '完成' },
  stHalted: { en: 'halted', zhHans: '已中止', zhHant: '已中止' },
  stError: { en: 'error', zhHans: '出错', zhHant: '錯誤' },
  stWaiting: { en: 'waiting', zhHans: '等待中', zhHant: '等待中' },
  stPassed: { en: '✓ passed', zhHans: '✓ 通过', zhHant: '✓ 通過' },
  stBlocked: { en: '✗ blocked', zhHans: '✗ 拦截', zhHant: '✗ 攔截' },
  stApplied: { en: 'applied', zhHans: '已应用', zhHant: '已套用' },
  stStandby: { en: 'standby', zhHans: '待命', zhHant: '待命' },
  stActive: { en: 'active', zhHans: '已开启', zhHant: '已啟用' },
  stPrepared: { en: 'prepared', zhHans: '已预编译', zhHant: '已預編譯' },
  stBound: { en: 'bound', zhHans: '已绑定', zhHant: '已綁定' },
  stExecuted: { en: 'executed', zhHans: '已执行', zhHant: '已執行' },
  stClosed: { en: 'closed', zhHans: '已关闭', zhHant: '已關閉' },
  stConnected: { en: 'connected', zhHans: '已连接', zhHant: '已連線' },
  stFailed: { en: 'failed', zhHans: '连接失败', zhHant: '連線失敗' },

  serverMethod: { en: 'METHOD', zhHans: '方法', zhHant: '方法' },
  serverOutput: { en: 'OUTPUT', zhHans: '输出', zhHant: '輸出' },
  serverPending: { en: 'pending', zhHans: '未发送', zhHant: '未傳送' },
  serverSent: { en: 'sent', zhHans: '已发送', zhHant: '已傳送' },
  browserFormBody: { en: 'FORM BODY', zhHans: '表单内容', zhHant: '表單內容' },
  browserCookieJar: { en: 'COOKIE JAR', zhHans: 'Cookie 罐', zhHant: 'Cookie 罐' },
  browserCookiesEmpty: {
    en: 'empty — no cookies stored yet',
    zhHans: '空——还没有 Cookie',
    zhHant: '空——還沒有 Cookie',
  },
  cookiePending: { en: 'pending', zhHans: '待写入', zhHant: '待寫入' },
  filterEmpty: { en: 'no filters yet', zhHans: '还没有过滤器', zhHant: '還沒有過濾器' },
  filterWait: { en: 'awaiting run', zhHans: '等待运行', zhHant: '等待執行' },
  gateEmpty: { en: 'waiting for a guard check', zhHans: '等待校验条件', zhHant: '等待驗證條件' },
  sessionNotStarted: { en: 'not started', zhHans: '未开启', zhHant: '未開啟' },
  sessionEmpty: { en: 'no keys stored yet', zhHans: '还没有存入任何键', zhHant: '還沒有存入任何鍵' },
  sqlShieldStandby: { en: 'shield standby', zhHans: '护盾待命', zhHant: '護盾待命' },
  sqlShieldOn: { en: 'SQLi shield on', zhHans: 'SQLi 护盾已开启', zhHant: 'SQLi 護盾已啟動' },
  sqlNoSlots: { en: 'no ? placeholders', zhHans: '没有 ? 占位符', zhHant: '沒有 ? 佔位符' },
  mysqlNoRows: {
    en: 'no rows yet — execute() will add one',
    zhHans: '还没有数据行——execute() 会插入一行',
    zhHant: '還沒有資料列——execute() 會插入一筆',
  },
  mysqlRefused: { en: 'connection refused', zhHans: '连接被拒绝', zhHant: '連線被拒絕' },
  responseWaiting: { en: 'waiting for echo…', zhHans: '等待 echo 输出…', zhHant: '等待 echo 輸出…' },
  dbRowsLabel: { en: 'Rows', zhHans: '行数', zhHant: '資料列' },
  dbCompactHint: { en: 'Click to expand', zhHans: '点击展开', zhHant: '點擊展開' },

  dockAria: { en: 'Playback controls and explanation', zhHans: '播放控制与讲解', zhHant: '播放控制與解說' },
  transportAria: { en: 'Playback controls', zhHans: '播放控制', zhHant: '播放控制' },
  tReset: { en: 'Reset', zhHans: '重置', zhHant: '重設' },
  tResetTitle: { en: 'Reset to preview', zhHans: '重置回预览', zhHant: '重設至預覽' },
  tStepBack: { en: 'Step back', zhHans: '后退一步', zhHant: '倒退一步' },
  tStepForward: { en: 'Step forward', zhHans: '前进一步', zhHant: '前進一步' },
  timeline: { en: 'TIMELINE', zhHans: '时间轴', zhHant: '時間軸' },
  nothingToRun: { en: 'Nothing to run yet', zhHans: '暂无可运行代码', zhHant: '暫無可執行內容' },
  speed: { en: 'SPEED', zhHans: '速度', zhHant: '速度' },
  speedAria: { en: 'Playback speed', zhHans: '播放速度', zhHant: '播放速度' },
  liveTitle: { en: 'Live as you type', zhHans: '随写随预览', zhHant: '隨寫即預覽' },
  liveSub: { en: 'preview actors before Run', zhHans: '运行前就能预览角色', zhHant: '執行前就能預覽角色' },
  liveTitleAttr: {
    en: 'Preview actors as you type, before pressing Run',
    zhHans: '输入代码时立即预览角色，不必先按运行',
    zhHant: '輸入程式碼時立即預覽角色，不必先按執行',
  },
  tRun: { en: 'Run', zhHans: '运行', zhHant: '執行' },
  tPause: { en: 'Pause', zhHans: '暂停', zhHant: '暫停' },
  tReplay: { en: 'Replay', zhHans: '重播', zhHant: '重播' },
  tResume: { en: 'Resume', zhHans: '继续', zhHant: '繼續' },
  scrubAria: { en: 'Playback position', zhHans: '播放进度', zhHant: '播放進度' },

  exReady: { en: 'READY WHEN YOU ARE', zhHans: '随时开始', zhHant: '隨時開始' },
  exSyntaxHint: { en: 'SYNTAX HINT', zhHans: '语法提示', zhHant: '語法提示' },
  exFinished: { en: 'Finished', zhHans: '已完成', zhHant: '已完成' },
  tipTag: { en: 'TIP', zhHans: '小提示', zhHant: '小提示' },
  exIdleText: {
    en: 'Press Run to watch this PHP script run line by line. While you type, the stage previews the actors your code will use — drag them around to build your own mental model.',
    zhHans: '按“运行”逐行播放这段 PHP 脚本。输入代码时，右侧舞台会先预览会出场的角色——把它们拖来拖去，搭出你自己的心智模型。',
    zhHant: '按「執行」逐行播放這段 PHP 指令碼。輸入程式碼時，右側舞台會先預覽會出場的角色——把它們拖來拖去，建立你自己的心智模型。',
  },
  exIdleTip: {
    en: 'Tip: open Client inputs and tweak the URL query or form fields — the Browser actor and its payload update instantly.',
    zhHans: '小提示：展开“客户端输入”，改一改 URL 参数或表单字段，浏览器节点和请求数据会立刻跟着变。',
    zhHant: '小提示：展開「用戶端輸入」，改一改 URL 參數或表單欄位，瀏覽器節點和請求資料會立刻跟著變。',
  },

  settingsAria: { en: 'Settings', zhHans: '设置', zhHant: '設定' },
  settingsMode: { en: 'MODE', zhHans: '模式', zhHant: '模式' },
  openStudio: { en: 'Open Web Studio', zhHans: '打开 Web Studio', zhHant: '開啟 Web Studio' },
  backToTheater: { en: 'Back to Learning Theater', zhHans: '回到学习剧场', zhHant: '回到學習劇場' },
  settingsWorkspace: { en: 'WORKSPACE', zhHans: '工作区', zhHant: '工作區' },
  resetDb: { en: 'Reset virtual database', zhHans: '重置虚拟数据库', zhHant: '重設虛擬資料庫' },
  copyStudioLink: { en: 'Copy Studio link', zhHans: '复制 Studio 链接', zhHant: '複製 Studio 連結' },
  copied: { en: 'Studio link copied', zhHans: '已复制 Studio 链接', zhHant: '已複製 Studio 連結' },
  fontSizeLabel: { en: 'Editor font size', zhHans: '编辑器字号', zhHant: '編輯器字號' },
  studioLoading: { en: 'Opening Web Studio…', zhHans: '正在打开 Web Studio…', zhHant: '正在開啟 Web Studio…' },

  bootFailStaleTitle: { en: 'A new version is available', zhHans: '已有新版本', zhHant: '已有新版本' },
  bootFailStaleBody: {
    en: 'PHP Flow Studio was just updated. Your browser still has part of the old cached files, so the page could not finish loading. Reload to get the new version.',
    zhHans: 'PHP Flow Studio 刚刚更新。浏览器里还缓存着部分旧文件，所以页面没能完成加载。重新载入即可获取新版本。',
    zhHant: 'PHP Flow Studio 剛剛更新。瀏覽器裡還快取著部分舊檔案，所以頁面沒能完成載入。重新載入即可取得新版本。',
  },
  bootFailChunkTitle: { en: 'PHP Flow Studio could not start', zhHans: 'PHP Flow Studio 无法启动', zhHant: 'PHP Flow Studio 無法啟動' },
  bootFailChunkBody: {
    en: 'Part of the app could not be downloaded. Check your connection, then reload the page.',
    zhHans: '应用的一部分没能下载成功。请检查网络连接，然后重新载入页面。',
    zhHant: '應用程式的一部分沒能下載成功。請檢查網路連線，然後重新載入頁面。',
  },
  bootFailEngineTitle: { en: 'PHP Flow Studio could not start', zhHans: 'PHP Flow Studio 无法启动', zhHant: 'PHP Flow Studio 無法啟動' },
  bootFailEngineBody: {
    en: 'The WebAssembly engine failed to load. Reload the page — and if you opened this file directly, serve it over HTTP instead of double-clicking it.',
    zhHans: 'WebAssembly 引擎加载失败。请重新载入页面；如果是直接打开文件，请通过 HTTP 访问，而不是双击打开。',
    zhHant: 'WebAssembly 引擎載入失敗。請重新載入頁面；如果是直接開啟檔案，請透過 HTTP 存取，而不是雙擊開啟。',
  },
  studioLoadFailTitle: { en: 'Web Studio could not load', zhHans: 'Web Studio 无法载入', zhHant: 'Web Studio 無法載入' },
  studioLoadFailBody: {
    en: 'The Studio bundle could not be downloaded. Check your connection, then reload the page.',
    zhHans: 'Studio 代码包没能下载成功。请检查网络连接，然后重新载入页面。',
    zhHant: 'Studio 程式碼包沒能下載成功。請檢查網路連線，然後重新載入頁面。',
  },
  reloadPage: { en: 'Reload page', zhHans: '重新载入页面', zhHant: '重新載入頁面' },
} satisfies Record<string, Bi>;

export type StrKey = keyof typeof STR;

export function tr(lang: Language, key: StrKey): string {
  return pick(STR[key], lang);
}

export const KIND_LABEL: Record<string, Bi> = {
  assign: { en: 'ASSIGNMENT', zhHans: '赋值', zhHant: '賦值' },
  sanitize: { en: 'CLEAN INPUT', zhHans: '清洗输入', zhHant: '清理輸入' },
  guard: { en: 'VALIDATION GATE', zhHans: '校验门', zhHant: '驗證閘門' },
  branch: { en: 'BRANCH', zhHans: '分支', zhHant: '分支' },
  loop: { en: 'LOOP', zhHans: '循环', zhHant: '迴圈' },
  die: { en: 'STOP', zhHans: '停止', zhHant: '停止' },
  echo: { en: 'RESPONSE', zhHans: '响应', zhHant: '回應' },
  header: { en: 'HEADER', zhHans: '响应头', zhHant: '回應標頭' },
  connect: { en: 'MYSQL CONNECT', zhHans: 'MySQL 连接', zhHant: 'MySQL 連線' },
  prepare: { en: 'PREPARE', zhHans: '预处理', zhHant: '預處理' },
  bind: { en: 'BIND PARAM', zhHans: '绑定参数', zhHant: '綁定參數' },
  execute: { en: 'EXECUTE', zhHans: '执行', zhHant: '執行' },
  query: { en: 'QUERY', zhHans: '查询', zhHant: '查詢' },
  session: { en: 'SESSION', zhHans: 'Session', zhHant: 'Session' },
  cookie: { en: 'COOKIE', zhHans: 'Cookie', zhHant: 'Cookie' },
  close: { en: 'CLOSE', zhHans: '关闭', zhHant: '關閉' },
  return: { en: 'FUNCTION RETURN', zhHans: '函数返回', zhHant: '函式傳回' },
  done: { en: 'FINISHED', zhHans: '完成', zhHant: '完成' },
  error: { en: 'ERROR', zhHans: '错误', zhHant: '錯誤' },
  exprstmt: { en: 'STATEMENT', zhHans: '语句', zhHant: '語句' },
};

const PRESET_TEXT: Record<string, { title: Bi; subtitle: Bi }> = {
  'get-post': {
    title: { en: 'GET & POST Basics', zhHans: 'GET 与 POST 基础', zhHant: 'GET 與 POST 基礎' },
    subtitle: {
      en: 'Read the URL, read the form, validate, echo',
      zhHans: '读取 URL、读取表单、校验、输出',
      zhHant: '讀取 URL、讀取表單、驗證、輸出',
    },
  },
  'session-cookie': {
    title: { en: 'Session vs Cookie', zhHans: 'Session 与 Cookie', zhHant: 'Session 與 Cookie' },
    subtitle: {
      en: 'Server-side vault + browser cookie jar',
      zhHans: '服务器端保险库 + 浏览器 Cookie 罐',
      zhHant: '伺服器端保險庫 + 瀏覽器 Cookie 罐',
    },
  },
  'mysqli-insert': {
    title: { en: 'MySQLi Connect & Insert', zhHans: 'MySQLi 连接与插入', zhHant: 'MySQLi 連線與插入' },
    subtitle: {
      en: 'new mysqli, connect_error guard, query()',
      zhHans: 'new mysqli、connect_error 校验、query()',
      zhHant: 'new mysqli、connect_error 驗證、query()',
    },
  },
  'prepared-shield': {
    title: { en: 'Prepared Statement Shield', zhHans: '预处理语句护盾', zhHant: '預處理語句護盾' },
    subtitle: { en: 'prepare -> bind_param -> execute', zhHans: 'prepare -> bind_param -> execute', zhHant: 'prepare -> bind_param -> execute' },
  },
  'full-flow': {
    title: { en: 'Full End-to-End Flow', zhHans: '完整端到端流程', zhHant: '完整端到端流程' },
    subtitle: {
      en: 'GET + POST + session + cookie + prepared insert',
      zhHans: 'GET + POST + Session + Cookie + 预处理插入',
      zhHant: 'GET + POST + Session + Cookie + 預處理插入',
    },
  },
  'dual-db': {
    title: { en: 'Dual-Database Sync', zhHans: '双数据库同步', zhHant: '雙資料庫同步' },
    subtitle: {
      en: '$conn and $conn2, statement ownership, close only one',
      zhHans: '$conn 与 $conn2、语句归属、只关一个连接',
      zhHant: '$conn 與 $conn2、語句歸屬、只關一個連線',
    },
  },
};

export function presetText(id: string, lang: Language): { title: string; subtitle: string } {
  const item = PRESET_TEXT[id] || PRESET_TEXT['get-post'];
  return { title: pick(item.title, lang), subtitle: pick(item.subtitle, lang) };
}

const EDGE_LABEL_BI: Record<string, Bi> = {
  'HTTP request': { en: 'HTTP request', zhHans: 'HTTP 请求', zhHant: 'HTTP 請求' },
  validation: { en: 'validation', zhHans: '校验', zhHant: '驗證' },
  Connected: { en: 'Connected', zhHans: '已连接', zhHant: '已連線' },
  'Connection failed': { en: 'Connection failed', zhHans: '连接失败', zhHant: '連線失敗' },
  Closed: { en: 'Closed', zhHans: '已关闭', zhHant: '已關閉' },
  '✓ passed': { en: '✓ passed', zhHans: '✓ 通过', zhHant: '✓ 通過' },
  '✗ blocked': { en: '✗ blocked', zhHans: '✗ 拦截', zhHant: '✗ 攔截' },
  'HTTP response': { en: 'HTTP response', zhHans: 'HTTP 响应', zhHant: 'HTTP 回應' },
};

export function localizeEdgeLabel(label: string, lang: Language): string {
  const hit = EDGE_LABEL_BI[label];
  return hit ? pick(hit, lang) : label;
}

export function lineLabel(lang: Language, n: number): string {
  return lang === 'en' ? 'Line ' + n : '第 ' + n + ' 行';
}

export function stageLineLabel(lang: Language, n: number): string {
  return lang === 'en' ? 'line ' + n : '第 ' + n + ' 行';
}

export function footLineLabel(lang: Language, n: number | null): string {
  if (n == null) return lang === 'en' ? 'line —' : '行 —';
  return lang === 'en' ? 'line ' + n : '行 ' + n;
}

export function linesLabel(lang: Language, n: number): string {
  if (lang === 'en') return n + (n === 1 ? ' line' : ' lines');
  return n + ' 行';
}

export function nodeDisplayName(id: string): string {
  return id.startsWith('mysql:$') ? id.slice(6) : id;
}

export function linkingLabel(lang: Language, node: string, n: number): string {
  if (lang === 'en') return 'linking: ' + node + ' → ' + n + (n === 1 ? ' line' : ' lines');
  return (lang === 'zh-Hans' ? '已关联：' : '已關聯：') + node + ' → ' + n + ' 行';
}

export function hintsMoreLabel(lang: Language, n: number): string {
  if (lang === 'en') return '+' + n + ' more hints';
  return lang === 'zh-Hans' ? '还有 ' + n + ' 条提示' : '還有 ' + n + ' 則提示';
}

export function stepCountLabel(lang: Language, cursor: number, total: number, hasSteps: boolean): string {
  if (!hasSteps) return tr(lang, 'nothingToRun');
  if (cursor < 0) {
    if (lang === 'en') return 'Preview · ' + total + ' steps';
    return lang === 'zh-Hans' ? '预览 · 共 ' + total + ' 步' : '預覽 · 共 ' + total + ' 步';
  }
  if (lang === 'en') return 'Step ' + (cursor + 1) + ' / ' + total;
  return '第 ' + (cursor + 1) + ' / ' + total + ' 步';
}

export interface StageStatusInputs {
  cursor: number;
  playing: boolean;
  total: number;
  halted: boolean;
  previewActors: number;
  liveMode: boolean;
}

export function stageStatusText(lang: Language, o: StageStatusInputs): string {
  if (o.cursor < 0) {
    if (lang === 'en') return o.liveMode ? 'preview · ' + o.previewActors + ' actors ready' : tr(lang, 'stateLiveOff');
    if (lang === 'zh-Hans') return o.liveMode ? '预览 · ' + o.previewActors + ' 个角色就绪' : '实时预览已关闭';
    return o.liveMode ? '預覽 · ' + o.previewActors + ' 個角色就緒' : '即時預覽已關閉';
  }
  if (o.playing) {
    if (lang === 'en') return 'playing · step ' + (o.cursor + 1) + ' / ' + o.total;
    return (lang === 'zh-Hans' ? '播放中 · 第 ' : '播放中 · 第 ') + (o.cursor + 1) + ' / ' + o.total + ' 步';
  }
  if (o.cursor >= o.total - 1) {
    if (lang === 'en') return (o.halted ? 'halted' : 'complete') + ' · ' + o.total + ' steps';
    const head = o.halted ? '已中止' : lang === 'zh-Hans' ? '已完成' : '已完成';
    return head + ' · 共 ' + o.total + ' 步';
  }
  if (lang === 'en') return 'paused · step ' + (o.cursor + 1) + ' / ' + o.total;
  return (lang === 'zh-Hans' ? '已暂停 · 第 ' : '已暫停 · 第 ') + (o.cursor + 1) + ' / ' + o.total + ' 步';
}

const TTL_UNITS: Record<string, [string, string]> = {
  second: ['秒', '秒'],
  seconds: ['秒', '秒'],
  minute: ['分钟', '分鐘'],
  minutes: ['分钟', '分鐘'],
  hour: ['小时', '小時'],
  hours: ['小时', '小時'],
  day: ['天', '天'],
  days: ['天', '天'],
};

export function ttlLabel(lang: Language, ttl: string): string {
  if (lang === 'en') return ttl;
  if (ttl === 'session') return lang === 'zh-Hans' ? '会话期间' : '工作階段期間';
  if (ttl === 'expired') return lang === 'zh-Hans' ? '已过期' : '已過期';
  const m = /^(\d+) (second|seconds|minute|minutes|hour|hours|day|days)$/.exec(ttl);
  if (!m) return ttl;
  const pair = TTL_UNITS[m[2]];
  if (!pair) return ttl;
  return m[1] + ' ' + (lang === 'zh-Hans' ? pair[0] : pair[1]);
}


export function rowsBadgeLabel(lang: Language, n: number): string {
  return tr(lang, 'dbRowsLabel') + ': ' + n;
}

export function filterRemovedLabel(lang: Language, removed: string | null): string {
  if (!removed) return '';
  if (removed === 'no change') {
    if (lang === 'en') return removed;
    return lang === 'zh-Hans' ? '无变化' : '沒有變更';
  }
  const sp = /^(\d+) spaces? trimmed$/.exec(removed);
  if (sp) {
    if (lang === 'en') return removed;
    return lang === 'zh-Hans' ? sp[1] + ' 个空格已去除' : sp[1] + ' 個空格已移除';
  }
  const ch = /^(\d+) chars? escaped$/.exec(removed);
  if (ch) {
    if (lang === 'en') return removed;
    return lang === 'zh-Hans' ? ch[1] + ' 个字符已转义' : ch[1] + ' 個字元已跳脫';
  }
  return removed;
}
