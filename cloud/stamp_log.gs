/* 感應章測試紀錄收件（獨立的 Apps Script，和會員系統的 apps_script.gs 分開，不碰會員資料）
   用途：stamp/lab.html 每蓋一次章，把那一次的紀錄 POST 到這裡，寫進一張新的 Google 試算表「感應章測試紀錄」。
   部署（Dari 自己的 Google 帳號，約 3 分鐘）：
   1. 開 https://script.new ，把編輯器裡原本的內容全部刪掉，貼上這整份。
   2. 右上「部署」→「新增部署作業」→ 類型選「網頁應用程式」。
   3. 「執行身分」選「我」，「誰可以存取」選「所有人」→ 部署 → 依畫面授權（只會要求建立／編輯這支程式自己建的試算表）。
   4. 複製「網頁應用程式網址」（https://script.google.com/macros/s/…/exec），貼給 Claude。
   試算表會在第一次收到紀錄時自動建立，在雲端硬碟根目錄，名稱「感應章測試紀錄」。
   12/21：已由 Claude 用內建瀏覽器貼上並部署（Dari 本人授權），網址寫在 stamp/lab.html 的 UP_URL。 */
var KEY = 'stamp-test-2026';      // 只是擋掉亂貼的請求，不是機密
function sheet_() {
  var ps = PropertiesService.getScriptProperties(), id = ps.getProperty('sheetId'), ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create('感應章測試紀錄'); ps.setProperty('sheetId', ss.getId()); ss.getSheets()[0].appendRow(['時間', '手機型號', '點數', '點數變化', '系統中斷', '我的規則', '廠商 API', '廠商訊息', '完整紀錄(JSON)']); }
  return ss.getSheets()[0];
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents); if (b.k !== KEY) return out_({ ok: false, msg: 'key' });
    delete b.k; var a = b.api || {}, raw = JSON.stringify(b); if (raw.length > 45000) raw = raw.slice(0, 45000);
    sheet_().appendRow([new Date(), String(b.phone || '').slice(0, 60), b.n || 0, (b.seq || []).join('→'), b.cancel || 0, b.mine && b.mine.ok ? '通過' : '不通過', !a.sent ? '沒送' : a.err ? '連不上' : a.matched === true ? '通過' : '不通過', String(a.msg || a.why || a.err || '').slice(0, 80), raw]);
    return out_({ ok: true });
  } catch (x) { return out_({ ok: false, msg: String(x) }); }
}
function doGet(e) {      // 給 Claude 讀回紀錄：?k=<KEY>&n=<最近幾筆，預設 200>
  var p = (e && e.parameter) || {}; if (p.k !== KEY) return out_({ ok: false, msg: 'key' });
  var v = sheet_().getDataRange().getValues(), n = Math.min(+p.n || 200, Math.max(0, v.length - 1));
  return out_({ ok: true, total: v.length - 1, rows: v.slice(v.length - n).map(function (r) { return r[8]; }) });
}
function setup() { return sheet_().getParent().getUrl(); }      // 在編輯器按「執行」一次：建立試算表並完成授權
