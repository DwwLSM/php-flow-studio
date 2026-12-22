import type { Bi, Language } from '../engine/types';

const S = {
  studioTitle: { en: 'Web Studio', zhHans: 'Web Studio', zhHant: 'Web Studio' },
  studioSub: {
    en: 'PHP 8.3 · virtual MySQLi · live preview',
    zhHans: 'PHP 8.3 · 虚拟 MySQLi · 实时预览',
    zhHant: 'PHP 8.3 · 虛擬 MySQLi · 即時預覽',
  },
  booting: { en: 'Starting the PHP 8.3 runtime…', zhHans: '正在启动 PHP 8.3 运行时…', zhHant: '正在啟動 PHP 8.3 執行環境…' },
  bootingHint: {
    en: 'The first visit downloads the WebAssembly PHP runtime once; after that Studio starts instantly.',
    zhHans: '首次进入会下载一次 WebAssembly PHP 运行时，之后即可秒开。',
    zhHant: '第一次進入會下載一次 WebAssembly PHP 執行環境，之後就能立即開啟。',
  },
  bootError: { en: 'Web Studio could not start', zhHans: 'Web Studio 启动失败', zhHant: 'Web Studio 啟動失敗' },
  retry: { en: 'Try again', zhHans: '重试', zhHant: '重試' },

  abExplorer: { en: 'Explorer', zhHans: '资源管理器', zhHant: '檔案總管' },
  abDatabase: { en: 'Database inspector', zhHans: '数据库检查器', zhHant: '資料庫檢查器' },
  abTemplates: { en: 'Templates & export', zhHans: '模板与导出', zhHant: '範本與匯出' },

  explorerTitle: { en: 'EXPLORER', zhHans: '资源管理器', zhHant: '檔案總管' },
  newFile: { en: 'New file', zhHans: '新建文件', zhHant: '新增檔案' },
  newFolder: { en: 'New folder', zhHans: '新建文件夹', zhHant: '新增資料夾' },
  fileNamePlaceholder: { en: 'File name, e.g. about.php', zhHans: '文件名，例如 about.php', zhHant: '檔案名稱，例如 about.php' },
  folderNamePlaceholder: { en: 'Folder name, e.g. pages', zhHans: '文件夹名，例如 pages', zhHant: '資料夾名稱，例如 pages' },
  rename: { en: 'Rename', zhHans: '重命名', zhHant: '重新命名' },
  renamePlaceholder: { en: 'New path', zhHans: '新路径', zhHant: '新路徑' },
  deleteFile: { en: 'Delete', zhHans: '删除', zhHant: '刪除' },
  deleteConfirm: { en: 'Delete {file}?', zhHans: '确定删除 {file}？', zhHant: '確定刪除 {file}？' },
  emptyExplorer: {
    en: 'No files yet — create one or load a starter project.',
    zhHans: '还没有文件——新建一个，或加载示例项目。',
    zhHant: '還沒有檔案——新增一個，或載入範例專案。',
  },
  startersTitle: { en: 'STARTER PROJECTS', zhHans: '示例项目', zhHant: '範例專案' },
  loadStarter: { en: 'Load', zhHans: '加载', zhHant: '載入' },
  starterConfirm: {
    en: 'Replace the current project with this starter?',
    zhHans: '用这个示例替换当前项目？',
    zhHant: '用這個範例替換目前的專案？',
  },
  currentBadge: { en: 'Current', zhHans: '当前', zhHant: '目前' },
  unsavedTitle: {
    en: 'Unsaved changes — Ctrl/⌘+S to save',
    zhHans: '有未保存修改——Ctrl/⌘+S 保存',
    zhHant: '有未儲存修改——Ctrl/⌘+S 儲存',
  },
  editorEmptyTitle: { en: 'Pick a file to start editing', zhHans: '选择一个文件开始编辑', zhHant: '選擇一個檔案開始編輯' },
  editorEmptySub: {
    en: 'Create files in the Explorer, or load a starter project to see a full PHP + MySQLi app.',
    zhHans: '在资源管理器里新建文件，或者加载一个示例项目，看看完整的 PHP + MySQLi 应用。',
    zhHant: '在檔案總管裡新增檔案，或載入範例專案，看看完整的 PHP + MySQLi 應用。',
  },
  editorHint: {
    en: 'Ctrl/⌘+S saves and reloads the preview',
    zhHans: 'Ctrl/⌘+S 保存并刷新预览',
    zhHant: 'Ctrl/⌘+S 儲存並重新整理預覽',
  },
  saved: { en: 'Saved', zhHans: '已保存', zhHant: '已儲存' },
  saving: { en: 'Saving…', zhHans: '正在保存…', zhHant: '正在儲存…' },
  saveRun: { en: 'Save & run', zhHans: '保存并运行', zhHant: '儲存並執行' },
  savedToast: { en: 'Project saved — preview reloaded', zhHans: '项目已保存——预览已刷新', zhHant: '專案已儲存——預覽已重新整理' },

  dbTitle: { en: 'DATABASE INSPECTOR', zhHans: '数据库检查器', zhHant: '資料庫檢查器' },
  dbEmpty: {
    en: 'No virtual databases yet. Open a page that calls new mysqli(...) and one will appear here.',
    zhHans: '还没有虚拟数据库。打开一个调用 new mysqli(...) 的页面，这里就会出现对应的库。',
    zhHant: '還沒有虛擬資料庫。開啟一個呼叫 new mysqli(...) 的頁面，這裡就會出現對應的資料庫。',
  },
  dbRefresh: { en: 'Refresh', zhHans: '刷新', zhHant: '重新整理' },
  dbReset: { en: 'Reset database', zhHans: '重置数据库', zhHant: '重設資料庫' },
  dbResetDone: { en: 'Virtual databases cleared', zhHans: '虚拟数据库已清空', zhHant: '虛擬資料庫已清空' },
  dbResetConfirm: {
    en: 'Delete every table and row in the virtual databases?',
    zhHans: '清空虚拟数据库里的所有表和数据？',
    zhHant: '清空虛擬資料庫裡的所有資料表與資料？',
  },
  dbExportSchema: { en: 'Export schema.sql', zhHans: '导出 schema.sql', zhHant: '匯出 schema.sql' },
  dbRowsCount: { en: '{n} rows', zhHans: '{n} 行', zhHant: '{n} 筆資料' },
  dbNoRows: { en: 'No rows', zhHans: '暂无数据', zhHant: '尚無資料' },
  dbQuickTitle: { en: 'QUICK SQL', zhHans: '快速 SQL', zhHant: '快速 SQL' },
  dbQuickPlaceholder: { en: 'SELECT * FROM users', zhHans: 'SELECT * FROM users', zhHant: 'SELECT * FROM users' },
  dbRun: { en: 'Run', zhHans: '执行', zhHant: '執行' },
  dbQuickEmpty: { en: 'The query returned no rows.', zhHans: '查询没有返回任何行。', zhHant: '查詢沒有傳回任何資料列。' },
  dbAffected: { en: '{n} row(s) affected', zhHans: '影响 {n} 行', zhHant: '影響 {n} 筆資料' },
  dbPick: { en: 'Database', zhHans: '选择数据库', zhHant: '選擇資料庫' },
  dbPk: { en: 'PK', zhHans: '主键', zhHant: '主鍵' },

  tplTitle: { en: 'TEMPLATES & EXPORT', zhHans: '模板与导出', zhHant: '範本與匯出' },
  tplExportTitle: { en: 'EXPORT PROJECT', zhHans: '导出项目', zhHant: '匯出專案' },
  tplExportZip: { en: 'Export project (.zip)', zhHans: '导出项目（.zip）', zhHant: '匯出專案（.zip）' },
  tplExportHint: {
    en: 'Bundles every project file plus schema.sql (DDL + current rows) — ready for XAMPP, MAMP or any LAMP stack.',
    zhHans: '打包所有项目文件以及 schema.sql（建表语句 + 当前数据）——可以直接放进 XAMPP、MAMP 或任何 LAMP 环境。',
    zhHant: '打包所有專案檔案以及 schema.sql（建表語句 + 目前資料）——可以直接放進 XAMPP、MAMP 或任何 LAMP 環境。',
  },
  tplLoaded: { en: 'Starter project loaded', zhHans: '示例项目已加载', zhHant: '範例專案已載入' },
  exportZipDone: { en: 'Project exported', zhHans: '项目已导出', zhHant: '專案已匯出' },
  exportSchemaDone: { en: 'schema.sql exported', zhHans: 'schema.sql 已导出', zhHant: 'schema.sql 已匯出' },
  exportZipFail: { en: 'Export failed — try running a page first', zhHans: '导出失败——先运行一下页面再试', zhHant: '匯出失敗——先執行一下頁面再試' },

  pvBack: { en: 'Back', zhHans: '后退', zhHant: '上一頁' },
  pvForward: { en: 'Forward', zhHans: '前进', zhHant: '下一頁' },
  pvReload: { en: 'Reload', zhHans: '刷新', zhHant: '重新整理' },
  pvDesktop: { en: 'Desktop', zhHans: '桌面', zhHant: '桌面' },
  pvMobile: { en: 'Mobile', zhHans: '手机', zhHant: '手機' },
  pvAddress: { en: 'Virtual address', zhHans: '虚拟地址栏', zhHant: '虛擬網址列' },
  pvGo: { en: 'Open URL', zhHans: '打开地址', zhHant: '開啟網址' },

  panelTitle: { en: 'WHAT JUST HAPPENED', zhHans: '刚刚发生了什么', zhHant: '剛剛發生了什麼' },
  panelHide: { en: 'Hide panel', zhHans: '收起面板', zhHant: '收合面板' },
  panelShow: { en: 'Show panel', zhHans: '展开面板', zhHant: '展開面板' },
  ptRequests: { en: 'Requests', zhHans: '请求', zhHant: '請求' },
  ptSql: { en: 'SQL log', zhHans: 'SQL 日志', zhHant: 'SQL 記錄' },
  ptState: { en: 'State', zhHans: '状态快照', zhHant: '狀態快照' },
  ptErrors: { en: 'PHP errors', zhHans: 'PHP 错误', zhHant: 'PHP 錯誤' },
  reqEmpty: { en: 'No requests yet — press Save & run.', zhHans: '还没有请求——按“保存并运行”。', zhHant: '還沒有請求——按「儲存並執行」。' },
  reqRedirect: { en: 'Redirect', zhHans: '重定向', zhHant: '重新導向' },
  reqStatic: { en: 'static', zhHans: '静态文件', zhHant: '靜態檔案' },
  reqError: { en: 'error', zhHans: '出错', zhHant: '錯誤' },
  sqlEmpty: { en: 'No SQL statements ran yet.', zhHans: '还没有执行任何 SQL。', zhHant: '還沒有執行任何 SQL。' },
  sqlTemplate: { en: 'Prepared template', zhHans: '预处理模板', zhHant: '預處理範本' },
  sqlParams: { en: 'params', zhHans: '参数', zhHant: '參數' },
  sqlRows: { en: 'rows', zhHans: '行数', zhHant: '筆數' },
  stateSession: { en: 'Session ($_SESSION)', zhHans: '会话（$_SESSION）', zhHant: '工作階段（$_SESSION）' },
  stateCookies: { en: 'Browser cookies', zhHans: '浏览器 Cookie', zhHant: '瀏覽器 Cookie' },
  stateEmpty: { en: 'empty', zhHans: '空', zhHant: '空' },
  stateNoRequest: {
    en: 'Open a page to see its session and cookies.',
    zhHans: '打开一个页面后，这里会显示它的会话和 Cookie。',
    zhHant: '開啟一個頁面後，這裡會顯示它的工作階段與 Cookie。',
  },
  errEmpty: { en: 'No PHP errors — nice.', zhHans: '没有 PHP 错误，很好。', zhHant: '沒有 PHP 錯誤，很好。' },
  errJump: { en: 'Jump to line', zhHans: '跳转到该行', zhHant: '跳至該行' },

  sbReady: { en: 'PHP 8.3 ready', zhHans: 'PHP 8.3 就绪', zhHant: 'PHP 8.3 就緒' },
  sbStarting: { en: 'PHP 8.3 starting…', zhHans: 'PHP 8.3 启动中…', zhHant: 'PHP 8.3 啟動中…' },
  sbDb: { en: '{n} DB', zhHans: '{n} 个库', zhHant: '{n} 個資料庫' },
  sbDbNone: { en: 'no DB yet', zhHans: '暂无数据库', zhHant: '尚無資料庫' },
  sbLnCol: { en: 'Ln {l}, Col {c}', zhHans: '行 {l}，列 {c}', zhHant: '行 {l}，欄 {c}' },
  sbBack: { en: 'Learning Theater', zhHans: '学习剧场', zhHant: '學習劇場' },
  sashAria: { en: 'Resize panels', zhHans: '调整面板大小', zhHant: '調整面板大小' },
} satisfies Record<string, Bi>;

export const STUDIO_STRINGS = S;
export type StudioStrKey = keyof typeof S;

export function st(lang: Language, key: StudioStrKey): string {
  const bi = S[key];
  return lang === 'zh-Hans' ? bi.zhHans : lang === 'zh-Hant' ? bi.zhHant : bi.en;
}

export function stf(lang: Language, key: StudioStrKey, vars: Record<string, string | number>): string {
  let text = st(lang, key);
  for (const [k, v] of Object.entries(vars)) text = text.split('{' + k + '}').join(String(v));
  return text;
}

export function biText(lang: Language, bi: Bi): string {
  return lang === 'zh-Hans' ? bi.zhHans : lang === 'zh-Hant' ? bi.zhHant : bi.en;
}
