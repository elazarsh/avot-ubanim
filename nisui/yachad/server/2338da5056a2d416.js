/* Server.gs — החיבור לגוגל שיטס. כל הלוגיקה נמצאת ב-Core.
   התקנה: מדביקים את הקובץ כולו, מריצים את setup פעם אחת, ואז פריסה כאפליקציית אינטרנט. */
var APP_URL = 'https://avot-ubanim.web.app/nisui/yachad/'; /* הכתובת של האתר ב-GitHub Pages. נכנסת לקישורים שהמערכת מציגה */

function ss_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  var s = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.create('אבות ובנים - מאגר');
  p.setProperty('SHEET_ID', s.getId());
  return s;
}
function token_() {
  /* 32 תווים הקסדצימליים, מתוך מזהה אקראי של גוגל */
  return Utilities.getUuid().replace(/-/g, '');
}
function now_() { return Utilities.formatDate(new Date(), 'Asia/Jerusalem', "yyyy-MM-dd'T'HH:mm:ssXXX"); }

function sheet_(s, t) {
  /* לשונית נתונים עם כותרות. נקראת גם בשמירה, כדי שטבלה שנוספה בגרסה חדשה תיווצר לבד */
  var sh = s.getSheetByName(t) || s.insertSheet(t), h = Core.TABLES[t];
  sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#2446e8').setFontColor('#ffffff');
  sh.setFrozenRows(1); return sh;
}
/* כותרות, טבלאות והגדרות שנוספו בגרסה. לא נוגע בנתונים, במפתחות קיימים או בטריגרים, ורץ לבד בכל עדכון */
function migrate() {
  var s = ss_(); forget_(Object.keys(Core.TABLES));
  Object.keys(Core.TABLES).forEach(function (t) {
    sheet_(s, t);
  });
  var db = load_(s), changes = new Map(), c = { changes: changes };
  Core.KEYS.forEach(function (k) { if (!Core.get(db, 'settings', k)) Core.put(db, c, 'settings', { key: k, value: token_() }); });
  if (Core.setting(db, 'key_helper')) Core.put(db, c, 'settings', { key: 'key_helper', value: '' }); /* קישור כללי וקבוע לעוזר: בוטל, ובמקומו הרשאה לכל אדם. ADR 0010 */
  if (!Core.setting(db, 'key_claim')) Core.put(db, c, 'settings', { key: 'key_claim', value: token_() }); /* החלפה שלו מבטלת ספחים שהודפסו */
  if (!Core.setting(db, 'push_key')) { var vk = Vapid.keys(token_() + token_()); Core.put(db, c, 'settings', { key: 'push_key', value: vk.priv }); Core.put(db, c, 'settings', { key: 'push_pub', value: vk.pub }); }
  Object.keys(Core.DEFAULTS).forEach(function (k) { if (!Core.get(db, 'settings', k)) Core.put(db, c, 'settings', { key: k, value: Core.DEFAULTS[k] }); });
  db.settings.slice().forEach(function (r) { var a = Core.ABOUT[r.key] || ''; if (a && r.about !== a) Core.put(db, c, 'settings', { key: r.key, about: a }); });
  save_(s, Array.from(changes.values()));
  var sh = s.getSheetByName('settings'); if (sh.setColumnWidth) { sh.setColumnWidth(1, 130); sh.setColumnWidth(2, 260); sh.setColumnWidth(3, 620); sh.setRightToLeft(true); }
}
function setup() {
  ss_().setSpreadsheetTimeZone('Asia/Jerusalem');
  migrate();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['nightly', 'weekly'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('nightly').timeBased().everyDays(1).atHour(2).create();
  ScriptApp.newTrigger('weekly').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
  nightly();
  links();
}
function links() {
  var s = ss_(), db = load_(s), out = 'גיליון: ' + s.getUrl() +
    '\nניהול: ' + APP_URL + 'nihul/#k=' + Core.setting(db, 'key_admin') +
    '\nהורים: ' + APP_URL + 'horim/' + '\nהרשמה מראש: ' + APP_URL + 'horim/#join';
  Logger.log(out); return out;
}
/* מחליף את קישור המנהל. מריצים מכאן אם הקישור דלף או כשמתחלף אחראי */
function newAdminKey() {
  withLock_(function () { var s = ss_(), db = load_(s), m = new Map(); Core.put(db, { changes: m }, 'settings', { key: 'key_admin', value: token_() }); save_(s, Array.from(m.values())); });
  links();
}

/* ---------- קריאה וכתיבה ---------- */
/* טבלה נקראת מהגיליון רק כשנוגעים בה. קריאה של 22 טבלאות בכל בקשה לקחה 2.5 שניות. ADR 0019.
   box, רק בבקשה שלא כותבת: מה שנקרא נשמר לשלוש דקות בזיכרון של הסקריפט, ונמחק ממנו בכל כתיבה לאותה טבלה.
   ממלאים אותו רק כשהנעילה אצלנו, ולכן לא נשמר בו מצב של אמצע כתיבה. בקשה שכותבת קוראת תמיד מהגיליון עצמו */
function load_(s, box) {
  var db = {}, hot = box ? hot_() : {};
  Object.keys(Core.TABLES).forEach(function (t) {
    var v = null; Object.defineProperty(db, t, { enumerable: true, configurable: true, set: function (x) { v = x; }, get: function () {
      if (v) return v; var h = Core.TABLES[t], raw = hot[t];
      if (!raw) { if (box && box.lock === undefined) { box.l = LockService.getScriptLock(); box.lock = box.l.tryLock(1); } raw = read_(s, t); if (box && box.lock && t !== 'log') (box.raw = box.raw || {})[t] = raw; }
      return v = raw.map(function (r) { var o = {}; h.forEach(function (f, i) { o[f] = r[i] == null ? '' : r[i]; }); return o; }).filter(function (o) { return o[h[0]] !== ''; });
    } });
  });
  return db;
}
function read_(s, t) {
  /* מהיומן נטענות רק השורות האחרונות: הוא גדל בלי סוף */
  var sh = (typeof s === 'function' ? s() : s).getSheetByName(t), n = sh ? sh.getLastRow() : 0; if (n < 2) return [];
  var from = t === 'log' ? Math.max(2, n - 59) : 2; return sh.getRange(from, 1, n - from + 1, Core.TABLES[t].length).getDisplayValues();
}
/* ערך אחד בזיכרון מוגבל ל-100KB, ולכן טבלה גדולה נשמרת בחלקים. החותמת בשם של כל חלק, כדי שחלקים משני מועדים לא יתחברו */
function hot_() {
  var out = {}; try {
    var c = CacheService.getScriptCache(), T = Object.keys(Core.TABLES), head = c.getAll(T.map(function (t) { return 't:' + t; })), at = {}, keys = [];
    T.forEach(function (t) { var m = /^(\w+):(\d+):(\d+)$/.exec(head['t:' + t] || ''); if (!m || +m[3] !== Core.TABLES[t].length) return; at[t] = []; for (var i = 0; i < +m[2]; i++) { at[t].push('t:' + t + ':' + m[1] + ':' + i); keys.push(at[t][i]); } });
    var part = keys.length ? c.getAll(keys) : {}; Object.keys(at).forEach(function (t) { if (at[t].every(function (k) { return part[k] != null; })) out[t] = JSON.parse(at[t].map(function (k) { return part[k]; }).join('')); });
  } catch (e) { console.error('cache: ' + e.message); return {}; } return out;
}
function keep_(box) {
  if (!box.lock) return; try {
    var o = {}, id = token_().slice(0, 12); Object.keys(box.raw || {}).forEach(function (t) { var z = JSON.stringify(box.raw[t]), n = Math.ceil(z.length / 30000); if (n > 12) return; for (var i = 0; i < n; i++) o['t:' + t + ':' + id + ':' + i] = z.slice(i * 30000, (i + 1) * 30000); o['t:' + t] = id + ':' + n + ':' + Core.TABLES[t].length; });
    if (Object.keys(o).length) CacheService.getScriptCache().putAll(o, 180);
  } catch (e) { console.error('cache: ' + e.message); } finally { box.l.releaseLock(); }
}
function forget_(T) { CacheService.getScriptCache().removeAll(T.map(function (t) { return 't:' + t; })); }
function save_(s, changes) {
  var by = {};
  changes.forEach(function (c) { (by[c.t] = by[c.t] || []).push(c); });
  if (changes.length) forget_(Object.keys(by)); /* לפני הכתיבה, ובתוך הנעילה */
  Object.keys(by).forEach(function (t) {
    var sh = s.getSheetByName(t) || sheet_(s, t), h = Core.TABLES[t], arr = function (r) { return h.map(function (f) { return String(r[f] == null ? '' : r[f]); }); };
    var ups = by[t].filter(function (c) { return c.op === 'update'; }), ins = by[t].filter(function (c) { return c.op !== 'update'; });
    if (ups.length) {
      var ids = sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), 1).getDisplayValues(), at = {};
      ids.forEach(function (r, i) { at[r[0]] = i + 2; });
      ups.forEach(function (c) { var row = at[String(c.row[h[0]])]; if (row) sh.getRange(row, 1, 1, h.length).setNumberFormat('@').setValues([arr(c.row)]); /* בלי זה גוגל הופך 20:9 לשעה */ else ins.push(c); });
    }
    if (ins.length) {
      var from = sh.getLastRow() + 1, need = from + ins.length - 1 - sh.getMaxRows();
      if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 200);
      sh.getRange(from, 1, ins.length, h.length).setNumberFormat('@').setValues(ins.map(function (c) { return arr(c.row); }));
    }
  });
}
function withLock_(fn) {
  var l = LockService.getScriptLock(); l.waitLock(25000);
  try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}

/* ---------- API ---------- */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return json_({ ok: true, service: 'avot-ubanim' }); }
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) || '{}';
    if (raw.length > 400000) return json_({ ok: false, error: 'size', message: 'הבקשה גדולה מדי' });
    var req = JSON.parse(raw), write = (req.actions || []).length > 0;
    var cache = CacheService.getScriptCache(), a0 = (req.actions || [])[0] || {}, count = function (k) { return +(cache.get(k) || 0); }, bump = function (k) { cache.put(k, String(count(k) + 1), 3600); };
    if (req.key === 'join' && a0.type === 'request.create') {
      if (count('join') >= 60) return json_({ ok: false, error: 'busy', message: 'יש עומס בהרשמות. מנסים שוב בעוד שעה' });
      bump('join');
    }
    if (a0.type === 'family.recover') {
      var rk = 'rec:' + Core.phone((a0.data || {}).phone); if (count(rk) >= 3 || count('rec') >= 80) return json_({ ok: false, error: 'busy', message: 'כבר ביקשתם כמה פעמים. מנסים שוב בעוד שעה' });
      bump(rk); bump('rec');
    }
    /* רישום עם הדף המודפס: סיסמה אחת לכולם, ולכן מגבילים ניחושים וגם כמה כרטיסים בודקים בשעה */
    var rj = (req.actions || []).filter(function (x) { return x && x.type === 'card.join'; }), reg = rj.length || (req.claim && req.claim.pass !== undefined);
    if (reg) { if (rj.length > 1 || (req.actions || []).length > 1 || (rj.length && req.claim)) return json_({ ok: false, error: 'bad', message: 'הבקשה לא תקינה' }); if (count('regbad') >= 300 || count('reg') >= 1200) return json_({ ok: false, error: 'busy', message: 'יותר מדי ניסיונות. מנסים שוב בעוד שעה' }); bump('reg'); }
    /* ניחוש קודים: סופרים רק כישלונות, לכל כרטיס ובסך הכול, כדי שערב עמוס לא ייחסם */
    var cg = (req.actions || []).filter(function (x) { return x && /^card\.(claim|login)$/.test(x.type); }), g0 = cg.length ? cg[0].data || {} : null, guess = g0 || (req.claim && !req.claim.invite && !reg ? req.claim : null), slot = guess && 'bad:' + Core.int(guess.card);
    /* ניחוש אחד לבקשה, ובדיקת הספח היא של אותו כרטיס ואותו קוד. אחרת ספח תקין אחד היה מכסה על ניחוש של כרטיס אחר */
    if (cg.length > 1 || (g0 && req.claim && (Core.int(g0.card) !== Core.int(req.claim.card) || String(g0.code) !== String(req.claim.code)))) return json_({ ok: false, error: 'bad', message: 'הבקשה לא תקינה' });
    if (guess && (count(slot) >= 12 || count('bad') >= 400)) return json_({ ok: false, error: 'busy', message: 'יותר מדי ניסיונות. מנסים שוב בעוד שעה' });
    var go = function () {
      var s0 = null, s = function () { return s0 || (s0 = ss_()); }, box = write ? null : {}; try {
        var res = Core.handle(load_(s, box), req, { now: new Date().toISOString(), day: now_().slice(0, 10), token: token_ });
        if (res.view && res.role === 'admin' && !res.view.me) res.view.sheet = s().getUrl();
        if (res.changes && res.changes.length) save_(s(), res.changes);
        delete res.changes;
        return res;
      } finally { if (box) keep_(box); }
    };
    var out = write ? withLock_(go) : go();
    /* כניסה שנשלחה עם בדיקת ספח: קוד נכון של כרטיס שעוד לא חובר הוא כניסה ראשונה, ולא ניחוש */
    var no = (out.results || []).some(function (x) { return !x.ok; }), cl = req.claim && out.view && out.view.claim;
    if (reg && out.ok && (cl ? cl.why === 'pass' : /סיסמה/.test((out.results[0] || {}).error || ''))) bump('regbad');
    if (guess && out.ok && (cl ? !cl.ok && (no || !(out.results || []).length) : no)) { bump(slot); bump('bad'); }
    /* קוד חדש או ניתוק: מי שניחש יותר מדי ונחסם יכול להיכנס מיד */ if (out.ok) (req.actions || []).forEach(function (x, i) { var o = out.results[i]; if (o && o.ok) (x.type === 'card.reset' ? [x.data.card] : x.type === 'family.unlink' ? o.out.cards : []).forEach(function (n) { cache.remove('bad:' + Core.int(n)); }); });
    if (out.ok && (req.actions || []).some(function (x) { return x.type === 'message.send'; })) { try { sendPush_(); } catch (e2) { console.error('push: ' + e2.message); } }
    if (out.ok && (req.actions || []).some(function (x) { return x.type === 'child.erase'; })) { try { nightly(); } catch (e4) { console.error('bi: ' + e4.message); } } /* השם נמחק גם מהדוחות, בלי לחכות ללילה */
    if (out.ok && a0.type === 'family.recover') { try { sendLinks_(); } catch (e3) { console.error('mail: ' + e3.message); } }
    return json_(out);
  } catch (err) {
    return json_({ ok: false, error: 'server', message: 'תקלה בשרת: ' + err.message });
  }
}

/* ---------- שחזור כניסה ---------- */
function sendLinks_() {
  /* שולח למייל שנרשם הזמנה לטלפון אחד, ליום אחד. אם המכסה היומית נגמרה, מבקשים שוב מחר */
  var s = ss_(); withLock_(function () {
    var db = load_(s), m = new Map(), name = Core.setting(db, 'program');
    db.requests.filter(function (r) { return r.type === 'resend' && r.status === 'mail'; }).forEach(function (r) {
      var f = Core.get(db, 'families', r.family_id), ok = false;
      try { if (f && f.email && f.status === 'active' && MailApp.getRemainingDailyQuota() > 0) { var k = token_(); Core.put(db, { changes: m }, 'phones', { id: 'i_' + r.id, family_id: f.id, name: '', key: k, status: 'invite', created: new Date().toISOString(), by: 'mail' }); MailApp.sendEmail({ to: f.email, name: name, subject: 'חיבור הטלפון, ' + name, body: 'שלום משפחת ' + f.name + ',\n\nפותחים את הקישור בטלפון שרוצים לחבר, ורואים את הפתקים של הילדים שלכם:\n' + APP_URL + 'horim/#j=' + k + '\n\nהקישור עובד פעם אחת, עד מחר. לא ביקשתם? אפשר להתעלם.' }); ok = true; } } catch (e) { console.error('mail: ' + e.message); }
      Core.put(db, { changes: m }, 'requests', { id: r.id, status: ok ? 'approved' : 'declined', handled: now_(), by: 'מייל' });
    });
    save_(s, Array.from(m.values()));
  });
}

/* ---------- התראות ---------- */
function sendPush_() {
  /* מסמנים בתוך הנעילה ושולחים מחוצה לה, כדי שסימון נוכחות לא יחכה ושהודעה לא תישלח פעמיים */
  var s = ss_(), jobs = [], db;
  withLock_(function () {
    db = load_(s); var m = new Map();
    db.messages.filter(function (x) { return x.status === 'queued'; }).forEach(function (x) { jobs.push(x); Core.put(db, { changes: m }, 'messages', { id: x.id, status: 'sending' }); });
    save_(s, Array.from(m.values()));
  });
  if (!jobs.length) return;
  var priv = Core.setting(db, 'push_key'), pub = Core.setting(db, 'push_pub'), sub = APP_URL || 'https://example.com/', auth = {}, gone = {}, sent = {};
  jobs.forEach(function (x) {
    var fams = ',' + x.families + ',', to = db.subs.filter(function (q) { return q.status === 'active' && q.endpoint && (x.audience === 'all' || fams.indexOf(',' + q.family_id + ',') >= 0) && (',' + q.topics + ',').indexOf(',' + x.topic + ',') >= 0; });
    sent[x.id] = 0;
    for (var i = 0; i < to.length; i += 50) {
      var part = to.slice(i, i + 50), res = UrlFetchApp.fetchAll(part.map(function (q) {
        var o = /^https:\/\/[^\/]+/.exec(q.endpoint)[0]; auth[o] = auth[o] || 'vapid t=' + Vapid.jwt(o, sub, Math.floor(Date.now() / 1000) + 43200, priv, token_()) + ', k=' + pub;
        return { url: q.endpoint, method: 'post', headers: { Authorization: auth[o], TTL: '43200', Urgency: 'high' }, payload: '', contentType: 'application/octet-stream', muteHttpExceptions: true };
      }));
      res.forEach(function (r, j) { var c = r.getResponseCode(); if (c >= 200 && c < 300) sent[x.id]++; else if (c === 404 || c === 410) gone[part[j].id] = 1; else console.error('push ' + c); });
    }
  });
  withLock_(function () {
    var d = load_(s), m = new Map(), ch = { changes: m };
    Object.keys(gone).forEach(function (id) { if (Core.get(d, 'subs', id)) Core.put(d, ch, 'subs', { id: id, status: 'gone', endpoint: '' }); });
    Object.keys(sent).forEach(function (id) { var x = Core.get(d, 'messages', id); if (x && x.status === 'sending') Core.put(d, ch, 'messages', { id: id, status: 'sent', sent: String(sent[id]) }); });
    save_(s, Array.from(m.values()));
  });
}

/* ---------- דוחות BI וגיבוי ---------- */
function nightly() {
  var s = ss_(), T = Core.bi(load_(s), now_().slice(0, 10));
  Object.keys(T).forEach(function (name) {
    var sh = s.getSheetByName(name) || s.insertSheet(name), rows = T[name], w = rows[0].length;
    sh.clearContents(); sh.setRightToLeft(true); if (rows.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows.length - sh.getMaxRows() + 500); /* שורה לכל ילד בכל ערב: עוברים 1,000 תוך כמה חודשים */
    sh.getRange(1, 1, rows.length, w).setValues(rows);
    sh.getRange(1, 1, 1, w).setFontWeight('bold').setBackground('#ffc72e');
    rows[0].forEach(function (h, i) { if (h.indexOf('אחוז') === 0 && rows.length > 1) sh.getRange(2, i + 1, rows.length - 1, 1).setNumberFormat('0%'); });
    sh.setFrozenRows(1);
  });
  try { remind_(); } catch (e) { console.error('remind: ' + e.message); }
}
/* 023, FR-2307: תזכורת שהגיע יומה. הריצה של הלילה קובעת ריצה נוספת לשעה הנכונה, באותו שם, כי רק השמות שבקובץ הטעינה יכולים לרוץ לבד */
function remind_() {
  var P = PropertiesService.getScriptProperties(), was = P.getProperty('ONCE'); if (was) { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getUniqueId() === was) ScriptApp.deleteTrigger(t); }); P.deleteProperty('ONCE'); }
  var r, s = ss_(), n = now_(); withLock_(function () { var db = load_(s), m = new Map(); r = Core.remindNow(db, { changes: m, now: new Date().toISOString() }, n.slice(0, 10), +n.slice(11, 13)); save_(s, Array.from(m.values())); });
  if (r.sent) sendPush_(); if (r.later) P.setProperty('ONCE', ScriptApp.newTrigger('nightly').timeBased().at(new Date(Date.now() + ((r.later - +n.slice(11, 13)) * 60 - +n.slice(14, 16) + 5) * 6e4)).create().getUniqueId());
}
function weekly() {
  var s = ss_(), folderName = 'אבות ובנים - גיבויים', it = DriveApp.getFoldersByName(folderName), f = it.hasNext() ? it.next() : DriveApp.createFolder(folderName);
  DriveApp.getFileById(s.getId()).makeCopy('גיבוי ' + now_().slice(0, 10), f);
  var files = f.getFiles(), all = []; while (files.hasNext()) all.push(files.next());
  all.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); }).slice(4).forEach(function (x) { x.setTrashed(true); }); /* 4 גיבויים, ועוד 30 יום בסל המחזור, כדי שמחיקה לבקשת הורה תגיע גם אליהם */
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('אבות ובנים').addItem('רענון דוחות BI', 'nightly').addItem('הצגת קישורים', 'showLinks_').addItem('גיבוי עכשיו', 'weekly').addToUi();
}
function showLinks_() { SpreadsheetApp.getUi().alert(links()); }


/* books.js — מבנה הספרים שלומדים: פרקים וכותרות של הלכות, בלי הטקסט עצמו.
   פניני הלכה, הרב אליעזר מלמד, מכון הר ברכה, ברישיון CC BY 4.0. נלקח מ-ph.yhb.org.il ב-2026-12-24.
   כתובת של הלכה: base + פרק + '-' + הלכה + '/', שתי ספרות לכל אחד.
   שינוי אחד מהמקור: בפרק כג הלכה ו כתוב באתר רק ״המשך״.
   first: הפרק הראשון בכרך המודפס. אפשר לשנות בהגדרת הספר, ולכן יש כאן גם פרקים שלפניו. */
var Books = {
  'ph-shabbat-2': {
    name: 'פניני הלכה, שבת ב׳', credit: 'פניני הלכה, הרב אליעזר מלמד, מכון הר ברכה', site: 'https://ph.yhb.org.il/category/%D7%A9%D7%91%D7%AA/', base: 'https://ph.yhb.org.il/01-', first: 15,
    chapters: {
      9: ['כללי המלאכות', 'המצווה בתורה|ל״ט מלאכות שהיו במשכן ותולדותיהן|איסור חכמים לעשות מלאכות בשינוי ובשניים|יסוד גזרות ותקנות חכמים בשבת|דבר שאינו מתכוון ופסיק רישא|מלאכה שאינה צריכה לגופה|מקלקל|קיום|גרמא|ילדים וגוים ובעלי חיים|׳שבות דשבות׳ לצורך מצווה וצורך גדול|׳שבות׳ לצורך מצווה גדולה ולצורך רבים'],
      10: ['בישול', 'הקדמה|כללי הלכות בישול|בישול אסור, חימום מאכל מבושל מותר|חום שהיד סולדת בו|בישול בתבשיל נוזלי ומנהג הספרדים|מנהג תימנים ואשכנזים בתבשיל נוזלי|כלי ראשון, שני ושלישי|הכנת תה וקפה בשבת|עירוי רותחים לכוס רטובה|האם גוש חם מבשל?|בישול אחר אפיה וכדומה|מגיס – ערבוב|הוספת מים לתבשיל שעל הפלטה כדי שלא ישרף|פתיחה לדין השהיית תבשיל בערב שבת|ההיתר הראשון – כאשר התבשיל מבושל|ההיתר השני – לכסות את האש|השהייה בתנור חשמלי ובישול בשעון שבת|הנחה בשבת – שלא יעשה פעולה שנראית כבישול|החזרה בשבת|דינים בהנחה והחזרה על פלטה|האם מותר להחזיר תבשילים לתוך תנור אפיה|כללי הטמנה|הטמנה על פלטה וסיר לבישול איטי (קראק-פאט)|מים מדוד חשמל|דוד שמש'],
      11: ['בורר', 'ארבע המלאכות הקשורות למלאכת ׳בורר׳|דרך אכילה מותר ודרך מלאכה אסור|שני מיני מאכלים מעורבים|האיסור רק בתערובת|איסור הוצאת פסולת מתוך אוכל|לאלתר|ביד ולא בכלי|הסרת קליפות וגלעינים|עצמות שבדגים ובבשר|הוצאת גרעיני אבטיח ופירות שנרקבו|סינון משקים|הפרדת מרק מחתיכות אוכל שבתוכו|דינים נוספים בהפרדת נוזלים ממאכלים|תיון ושקית תה|הוצאת חרקים מאוכל ועוד דינים|כלים, משחקים, סכו״ם וספרים|מלאכת דש ומפרק|פיצוח אגוזים שקדים ובוטנים'],
      12: ['הכנת מאכלים', 'מלאכת טוחן|חיתוך ירקות ומיעוך בננה ואבוקדו|מלאכת לש|מותר להכין עיסה רכה בשינוי|אם מותר לעשות עיסה עבה בשינוי|דברים שמותר לערבבם כדרכם או בשינוי|דינים שונים|סחיטת פירות|איסור כבישה ומליחה במאכלים|צביעה במאכלים|כתיבה, בניין ומירוח במאכלים|ריסוק קרח למים והפיכת קרוש לנוזלי ולהיפך'],
      13: ['מלאכות הבגד', 'פתיחה|המלאכות שבבגד|הלכות ליבון – כיבוס|השריית בגדים בנוזלים|ניקוי שולחן וכלים שבכיור|בגדי עור ונעליים והסרת בוץ|מפות ובגדים מניילון, פלסטיק ומחוטי פוליאסטר|הסרת כתמים ואבק בשבת|קיפול הטלית בשבת ועוד דינים|תופר|קורע|טיטולים ופלסטרים ודבקיות|קושר ומתיר|קשרים אסורים|קשרי עניבה וקשר יחיד|דינים שונים'],
      14: ['הטיפול בגוף', 'מלאכת גוזז|גוזז וחובל באדם|סירוק שיער וסידור צמות|איפור הפנים|סיכת שמנים ובשמים ומריחת קרמים ומשחות|סבון נוזלי וקשה ושימוש במגבונים|צחצוח שיניים ומשחת שיניים|רחצה בשבת|שחייה וטבילה בשבת'],
      15: ['בונה סותר בבית וכלים', 'כללי בונה וסותר ומכה בפטיש|מלאכת בונה בקרקע וסייגים לזה|חיבור דברים לבית ולקרקע|מלאכת אוהל מהתורה ומדברי חכמים|מדיני אוהל|האסור והמותר בכלים|איזו הרכבה ופירוק מותרים בכלים|כלים שהתקלקלו אימתי מותר לתקנם|ניקוי רצפה ותיקונים בבית|מחתך|פתיחת קופסאות שימורים|פתיחת שקיות חלב וסוכר|פתיחת בקבוקים|פתיחת פחיות והפרדת גביעים'],
      16: ['מבעיר ומכבה', 'מלאכת הבערה|פרטי הלכות הבערה|גזירת חכמים שלא לקרוא לאור הנר|דינים הקשורים לנר שבת|מלאכת מכבה וביאור ׳מלאכה שאינה צריכה לגופה׳|דין שריפה המכלה ממון|כיבוי אש במקום פיקוח נפש|כיבוי למניעת נזקי גוף מרבים'],
      17: ['חשמל ומכשיריו', 'איסור הדלקת נורות ומכונות חשמליות מהתורה|איסור חשמל מהתורה או מחכמים|מכשירים חשמליים שמשמיעים קול (כטלפון ורמקול)|מעליות|שימוש בחשמל המיוצר בשבת|שעון שבת והרחקת זמן פעולתו|כפתור ויסות לתרמוסטט|פתיחת מקרר ותנור חשמלי וכניסה לחדר עם מזגן|מקרר ששכחו לנתק את הנורה שבו|מדיח כלים|דלתות חשמליות|חדרים שבכניסה אליהם נדלק אור|שימוש באינטרקום, מסך ופעמון בכניסה לבניין|פעילות חיישנים ברשות הרבים ובבית|מערכות אזעקה בשבת|כיבוי אזעקה שהופעלה בשבת|שעון מעורר ושעון אלקטרוני ואלבום דיגיטאלי|פתרונות גרמא של מכונים שונים'],
      18: ['כותב מוחק וצובע', 'כתיבה ומחיקה|גדרי האיסור וההיתרים לצורך פיקוח נפש|מחיקה וכתיבה כדרך אגב|כתיבה דרך ארעי ומשחקי אותיות ופאזל|מלאכת צובע|מלאכת מפשיט, מעבד, ממחק ומשרטט'],
      19: ['מלאכות שבצומח', 'חורש|גרירת חפצים והסעת עגלה|זורע|השקיה|שימוש בכיור שמימיו נשפכים בחצר|קוצר|איסור שימוש באילן|דינים נוספים|ענפים ופרחים שבאגרטל|עציץ|מעמר'],
      20: ['בעלי חיים', 'שביתת בעלי חיים|במה בהמה יוצאה ובמה אינה יוצאה|האכלת בהמות וחיות|חליבה בשבת|טלטול חיות מחמד ובעלי חיים חולים|מלאכת צידה|צידה ללא כוונה|שוחט|חובל|הריגת וצידת נחשים, עקרבים, חרקים ויתושים'],
      21: ['הלכות הוצאה', 'מלאכת הוצאה|רשות היחיד ורשות הרבים|מקום פטור וכרמלית|טעם איסור טלטול ד׳ אמות ב׳רשות הרבים׳|איסור טלטול מהתורה ומדברי חכמים|טלטול פחות פחות מד׳ אמות ברשות הרבים|ההיתר לטלטל למקום פטור|רשות הרבים מן התורה|הלכה למעשה|לבישת בגד אינה נחשבת הוצאה|מהם הדברים הטפלים לבגד ודין כפתורי רזרבה|תשמישי הגוף – משקפיים ותחבושת|מקל הליכה וכלב נחייה וכסא גלגלים|תכשיטים|שעון, מפתח, תעודת זהות ותרופות'],
      22: ['צביון השבת', 'המצווה לשמור על צביון השבת כיום מנוחה|מקח וממכר|קבלת מוצרים מחנות ומסעדה|הלוואה השאלה ומתנה|מעשה בית דין, נישואין, תרומות ומעשרות|טבילה ומדידה בשבת|הליכה בנחת, ריצה וקפיצה|התעמלות ואופניים|הליכה לצורך חול|דיבור בענייני מלאכה וחשבונות|הליכה ודיבור לצורך מצווה|המותר והאסור בקריאה|משחקים בשבת|שכר שבת|הכנה משבת לחול וסידור הבית והשולחן|היתרים להכין משבת לחול|ניגון בכלי זמר והשמעת קול|מחיאת כף וריקוד|מוזיקה וסרטים ממכשירים אלקטרוניים'],
      23: ['מוקצה', 'יסוד האיסור|כללי מוקצה|מוקצה מחמת גופו|מוקצה מחמת חסרון כיס|בסיס לדבר האסור – נעשה בכוונה|בסיס לדבר האסור – המשך|כלים שמלאכתם לאיסור|כלים שמשמשים להיתר ואיסור|כלים שמלאכתם להיתר ומאכלים וספרים|מוקצה בבין השמשות משום איסור או מצווה|איסור לבטל כלי מהיכנו|היתר סילוק דברים מטונפים – גרף של רעי|כלים שנשברו ובגדים שהתבלו|ההיתר לטלטל מוקצה מהצד ובגופו|נטל מוקצה בהיתר או בטעות ודין קטן'],
      24: ['דיני קטן', 'מצוות חינוך|החינוך למצוות לא תעשה|על מי חובת החינוך והמחאה|איסור הדלקת אור וכיבויו על ידי קטן|היתרים לשעת הדחק|קטן כחולה|משחקים מותרים ואסורים בשבת|משחקים נוספים ומשחקים בחצר|משחקי כדור וריצה|אופניים קורקינט וסקטים'],
      25: ['מלאכת גוי', 'איסור אמירה לנכרי|מותר ליהנות ממלאכה שעשה הגוי עבור עצמו|כיצד מותר להיעזר במלאכת גוי עבור יהודי|לצורך מצווה וצורך גדול|היתר מלאכת גוי עבור חולה ועבור מצטער (מזגן)|שכיר, אריס ושוכר בשדה ובמפעל|מראית עין והכשלת ישראל|עבודת גוי בקבלנות|שותפות מניות ובנק'],
      26: ['מעשה שבת ולפני עיוור', 'כללי איסור הנאה ממעשה שבת|איסור הנאה ממלאכה שנעשתה בשבת|מקרים שמותר ליהנות בהם (שגגה בדרבנן ומתעסק)|הנאה ממעשה שלא שינה את גוף הדבר|עבר ועשה דבר ששנוי במחלוקת הפוסקים|הפסקת חשמל|הנאה במוצאי שבת ממלאכה שנעשתה בשבת|דינים בצאת השבת|בין דתיים לחילוניים (לפני עיוור)|מכשירים ואתרים שפועלים בשבת'],
      27: ['פיקוח נפש וחולה', 'כללי פיקוח נפש|כיצד קובעים אם המצב מסוכן|על מי מחללים שבת כדי להצילו|האם טוב להיעזר בגוי או קטן כדי למעט באיסור|האם ראוי להשתדל לשנות כדי למעט באיסור|הנסיעה לבית חולים|בחירת בית החולים ורופא לנסוע אליו|נסיעה של מלווי חולים ויולדת לבית חולים|האם מותר לאמבולנס, לחולה ולמלווים לחזור למקומם|נסיעת רופאים ואחיות לתורנות בשבת וחזרתם לביתם|קביעת ניתוח ומילה בימים הסמוכים לשבת|מלחמה בשבת|מצב מלחמה ומצב שיגרה בצבא וסמכות המפקד|שאלות שכיחות בצבא|האם אנשים צריכים לוותר כדי למעט באיסור|פעילות משטרה בשבת|טלפונים ניידים ונשק לצורך רפואה וביטחון'],
      28: ['חולה שאינו מסוכן', 'כללי הלכות חולה|חולה רגיל|חולה במקצת ומיחושים|גזירת תרופות – שחיקת סממנים|תרופות בימינו|דין תרופות שנוטלים ברצף|זריקה, עירוי והנקה|משחה וקומפרסים|פלסטר, תחבושות וטיפול בפצעים|פתיחת אריזות של תרופות|מדידות רפואיות ומד חום|פעולות מותרות|פיזיותרפיה, עיסוי ודיקור|האם מותר ללכת לרופא חילוני'],
      29: ['עירובין', 'כיצד מתקנים רשות הרבים|צורת הפתח|החוט צריך להיות מתוח מעל העמוד ועמודי חשמל|גדרות, פרצות ותל המתלקט|השיתוף שנעשה על ידי מזון שתי סעודות|סדר הנחת ה׳עירוב׳ וברכתו|ה׳עירוב׳ במקום שגרים בו מחללי שבת|עירוב שנפל בשבת'],
      30: ['תחומי שבת', 'כללי מצוות תחומין|ריבוע התחום|תחום שבת יחודי לכל אדם|השובת בתוך העיר והשובת מחוצה לה|צורת המדידה בזמן חז״ל וכיום|ריבוע העולם וריבוע העיר|אימתי אין מרבעים|חיבורי ישובים|הבלעת ריבועים|דין הערים הגדולות|היוצא מתחום שבת ודברים הבאים מחוץ לתחום|עירוב תחומין|סדר הנחת ׳עירוב תחומין׳ וברכתו|הנחת עירוב על תנאי לכל תושבי המקום']
    }
  }
};
/* שבת א׳: פרקים א עד יד. פרקים ט עד יד כבר למעלה, והם אותם פרקים. הכותרות נלקחו מאותו אתר ב-2026-12-24 */
Books['ph-shabbat-1'] = Object.assign({}, Books['ph-shabbat-2'], {
  name: 'פניני הלכה, שבת א׳', first: 1, last: 14,
  chapters: Object.assign({}, Books['ph-shabbat-2'].chapters, {
      1: ['פתיחה', 'שבת מנוחה – השלמת הבריאה|שבת וישראל|יציאת מצרים לחירות והשבת|סגולת ישראל והשבת|ששת הימים ושבת|ברכה וקדושה|המן בשבת|זכור ושמור|זכור – יסודות האמונה|שמור – שביתה ממלאכת המשכן|שקולה כנגד כל המצוות כי בה מתגלית האמונה|החורבן בעוון חילול שבת|הגאולה תלויה בשמירת שבת|חומרת עוון חילול שבת|המחלל שבת מפריש עצמו מישראל|שבת שלום ואחדות'],
      2: ['הכנות לשבת', 'ההכנות לשבת|יום שישי|קניית המאכלים לשבת|כבוד השבת בבגדים|כבוד השבת בהכנת הגוף והבית|המצווה להשתתף בהכנות לשבת|איסור קביעת סעודה בערב שבת|איסור עשיית מלאכה בערב שבת|מלאכות שמתחילות לפני שבת ונמשכות בשבת|הפלגה בספינה לטיול שיימשך ביום השבת|הפלגה לצורך מצווה, והפלגה בספינה של יהודים|נסיעה במטוס או רכבת בערב שבת'],
      3: ['זמני השבת', 'זמני השבת|מצוות תוספת שבת|כיצד מקבלים תוספת שבת|דין המקבל על עצמו שבת|האם מותר להתפלל מנחה אחר קבלת תוספת שבת'],
      4: ['הדלקת נרות שבת', 'מצוות הדלקת נרות שבת|מקום ההדלקה ועל מי המצווה להדליק|במה מדליקים וכמה נרות|ברכת ההדלקה|האם אפשר לצאת בתאורה חשמלית|דין הדלקת שתי משפחות שאוכלות יחד|דין נשוי ורווק השובת מחוץ לביתו|המתגוררים בפנימיות וחולים'],
      5: ['תורה ותפילה בשבת', 'לימוד תורה בשבת|סדרי הלימוד בשבת|שינה בשבת|דרשת השבת|נשים בלימוד תורה בשבת|קריאת התורה בשבת|הפטרה|קריאה בתורה במנחה של שבת|שניים מקרא ואחד תרגום|מנהגי שניים מקרא ואחד תרגום|תפילות השבת|ויכולו|מגן אבות – מעין שבע|׳קבלת שבת׳ ועוד הוספות בתפילות|מנהג אמירת שבת שלום לרב'],
      6: ['הלכות קידוש', 'זכור ושמור|כיצד מקיימים מצוות זכור|קידוש על היין|היינות הכשרים לקידוש|שיעור היין בכוס של ברכה|דיני כוס של ברכה|חלוקת היין לכל המסובים|מנהגי הקידוש וכיסוי החלה|איסור אכילה ושתייה לפני הקידוש|קידוש במקום סעודה'],
      7: ['סעודות השבת ומלווה מלכה', 'מצוות סעודות שבת|גדרי המצווה|לחם משנה ובציעת הפת|מעלת סעודת היום|סעודה שלישית|ברכת המזון|משמעותה של סעודת ׳מלווה מלכה׳|הלכות סעודת ׳מלווה מלכה׳'],
      8: ['הבדלה ומוצאי שבת', 'יסוד ההבדלה|סדר ההבדלה על הכוס|מנהגי ההבדלה|משקה מדינה|בשמים|נר|עד מתי אפשר להבדיל|איסור אכילה ועשיית מלאכה לפני הבדלה']
  })
});
if (typeof module !== 'undefined') module.exports = Books;


/* core.js — הלוגיקה של "אבות ובנים".
   אותו קובץ רץ בדפדפן (מיידי, גם בלי קליטה) וב-Apps Script (המקור הקובע).
   db = {שם טבלה: [שורות]}. כל שינוי עובר דרך Core.run. */
var Core = (function () {
  'use strict';
  /* באיזו מערכת הקוד רץ. הבנייה מחליפה את השורה לכל מערכת. ADR 0011 */
  var ED = {"id":"avot","name":"אבות ובנים","pre":"61","away":["71","72"],"test":1,"sex":"m","trial":"nisui","other":null};

  var TABLES = {
    settings: ['key', 'value', 'about'],
    families: ['id', 'name', 'parent1', 'phone1', 'parent2', 'phone2', 'token', 'status', 'consent', 'note', 'created', 'email'],
    children: ['id', 'family_id', 'first', 'last', 'grade', 'card', 'opening', 'joined', 'status', 'food_note', 'note', 'created', 'merged_into', 'old_in', 'sex', 'grade_on'],
    cards: ['id', 'child_id', 'status', 'issued', 'replaced_by', 'turn'],
    books: ['id', 'name', 'unit', 'units', 'start', 'end', 'siyum', 'rule', 'threshold', 'status', 'plan', 'first', 'pos', 'pace', 'day', 'next_date', 'next_from', 'next_to'],
    sessions: ['id', 'date', 'book_id', 'topic', 'status', 'opened', 'closed', 'note', 'from', 'to'],
    attendance: ['id', 'session_id', 'child_id', 'ts', 'method', 'by', 'canceled'],
    progress: ['id', 'book_id', 'child_id', 'units', 'override', 'by', 'ts', 'done', 'approved'],
    draws: ['id', 'session_id', 'child_id', 'prize', 'ts', 'by', 'canceled'],
    pizzas: ['id', 'child_id', 'milestone', 'ts', 'by', 'canceled'],
    donations: ['id', 'family_id', 'name', 'amount', 'method', 'purpose', 'date', 'status', 'note', 'by', 'ts'],
    expenses: ['id', 'date', 'category', 'amount', 'note', 'by', 'canceled'],
    requests: ['id', 'type', 'family_id', 'child_id', 'payload', 'status', 'ts', 'handled', 'by'],
    log: ['id', 'ts', 'role', 'by', 'action', 'detail'],
    subs: ['id', 'family_id', 'endpoint', 'topics', 'status', 'ts'],
    messages: ['id', 'ts', 'title', 'body', 'topic', 'audience', 'families', 'status', 'sent', 'by', 'ask'],
    grands: ['id', 'date', 'prizes', 'status', 'opened', 'closed', 'by', 'opened_on', 'remind', 'before'], /* remind 1: תזכורת להורים יוצאת לבד. FR-2307. before 1: נערכה בלי האפליקציה, וכל מה שנחתם עד אליה כבר השתתף. FR-811 */
    grand_entries: ['id', 'grand_id', 'child_id', 'tickets', 'ts'],
    grand_wins: ['id', 'grand_id', 'child_id', 'prize', 'ts', 'by', 'canceled'],
    old_cards: ['id', 'child_id', 'date', 'src', 'ts', 'canceled', 'name', 'no', 'grade'], /* כרטיסיות נייר שהתמלאו לפני המערכת, שורה לכל שובר פיצה. בלי ילד: מחכה לשיוך */
    merges: ['id', 'a', 'b', 'data', 'status', 'ts', 'by'], /* a אוחד לתוך b. ‏data: מה השתנה, כדי שאפשר יהיה לבטל */
    access: ['id', 'name', 'role', 'day', 'draw', 'key', 'created', 'by', 'canceled'], /* קישור כניסה לאדם אחד. ‏admin: מנהל, עד שמבטלים. ‏sign: החתמה בערב אחד, day. ‏draw: גם ההגרלה השבועית. ADR 0010 */
    phones: ['id', 'family_id', 'name', 'key', 'status', 'created', 'by', 'child_id', 'more', 'group_id', 'tel'], /* הטלפונים של ההורים. ‏key נוצר בטלפון עצמו, ולא נשלח בחזרה לאף אחד. ‏status: ‏active, ‏invite: הזמנה פתוחה, ‏used: הזמנה שנוצלה, ‏off. ‏child_id: הזמנה שמנהל הכין לילד. ADR 0016 */
    groups: ['id', 'name', 'kids', 'fams', 'status', 'created', 'by'] /* 025: קבוצת לימוד. ‏kids: מזהי ילדים, fams: מי שמחזיק את הברקודים שלהם. ADR 0020 */
  };

  /* מסרים על ערך הלימוד, אחד בשורה: כותרת | משפט | ציטוט (מקור). ניתנים לעריכה בהגדרות */
  var VALUES = ['הזמן שלכם יחד | שעה בשבוע שהיא רק שלכם. מה שלומדים עם אבא נשאר לכל החיים. | ושננתם לבניך ודברת בם (דברים ו, ז)',
    'ככה נראית התמדה | מי שבא עוד שבוע ועוד שבוע מגלה כמה רחוק הוא יכול להגיע. | עשה תורתך קבע (אבות א, טו)',
    'לומדים בחבורה | לידכם יושבים חברים שלומדים בדיוק את אותן הלכות. כשאחד מתחזק, כולם מתחזקים. | קנה לך חבר (אבות א, ו)',
    'עומדים ביעד | ספר שלם נראה גדול, ובכל שבוע הוא נעשה קטן יותר. כך מגיעים לכל יעד. | ילכו מחיל אל חיל (תהלים פד, ח)',
    'לא מוותרים | לא חייבים לסיים היום. צריך רק להמשיך. | לא עליך המלאכה לגמור, ולא אתה בן חורין ליבטל ממנה (אבות ב, טז)',
    'התורה נעשית שלכם | כל הלכה שלמדתם היא עוד דבר שאתם יודעים, ויכולים ללמד בשולחן השבת. | תורה צוה לנו משה, מורשה קהלת יעקב (דברים לג, ד)'].join('\n');
  var LEVELS = 'צעד ראשון,קביעת עיתים,התמדה,שקידה,אהבת תורה,כתר תורה';
  var DEFAULTS = {
    program: 'אבות ובנים', every: '10', reward: 'פיצה', winners: '4', grand_winners: '4', raffle_skip: '0',
    when: '', announcement: '', manager: '', manager_phone: '', pay_link: '', pay_name: 'פייבוקס',
    donate_text: '', win_ask: 'מאחורי כל פיצה יש מי שדואג לה. רוצים להיות שותפים לפיצה הבאה?', goal: '0', show_goal: '0', grades: 'גן,א,ב,ג,ד,ה,ו,ז,ח', parent_progress: '1', join_open: '0', reg_open: '', reg_turn: '', auto_card: '1', paper: '0', printed: '0', pre_from: '501', topics: 'תזכורת לפני המפגש,אירועים מיוחדים,פרסים והגרלות', push_pub: '',
    siyum_text: '', levels: LEVELS, iluy: '', values: VALUES,
    donate_on: '0', card_link: '', card_name: 'אשראי או ביט, דרך העמותה', bank_text: ''
  };
  /* הסבר לכל שורה בלשונית ההגדרות. נכתב לגיליון בכל עדכון גרסה */
  var APP = 'אפשר לשנות באפליקציה: עוד, הגדרות. ', OFF = 'לא בשימוש כרגע. שמור לתרומות, שעוד לא נפתחו להורים.', ABOUT = {
    program: APP + 'שם התוכנית. מופיע בכותרות, בכרטיסים ובהדפסות.',
    when: APP + 'מתי ואיפה נפגשים. מופיע אצל ההורים, בשלט ובדף הבית.',
    manager: APP + 'שם האחראי. מופיע אצל ההורים כמי שרואה את המידע ומאשר סיום.',
    manager_phone: APP + 'טלפון האחראי. ממנו נבנה הקישור ״כותבים לאחראי״ בווטסאפ. ריק: אין קישור.',
    every: APP + 'כל כמה מפגשים מקבלים פרס. שינוי מחשב מחדש את הזכאות של כולם.',
    reward: APP + 'מה מקבלים, למשל פיצה.',
    winners: APP + 'כמה זוכים בהגרלה של כל ערב.',
    grand_winners: APP + 'כמה זוכים בהגרלה הגדולה.',
    raffle_skip: APP + 'כמה שבועות מי שזכה לא משתתף בהגרלת הערב. 0: משתתף גם בשבוע הבא.',
    siyum_text: APP + 'מה קורה באירוע הסיום, אם יש. ריק: לא מוזכר אירוע. את התאריך קובעים בספר עצמו.',
    iluy: APP + 'למי מוקדש הלימוד, למשל: פלוני בן פלוני. מופיע אצל הילדים כ״הלימוד לעילוי נשמת״. ריק: לא מופיע.',
    values: APP + 'המסרים שמתחלפים אצל הילדים. שורה לכל מסר: כותרת | משפט | ציטוט (מקור).',
    levels: APP + 'שש הדרגות של הילד, מהנמוכה לגבוהה, מופרדות בפסיק.',
    grades: APP + 'רשימת הכיתות, מופרדות בפסיק. הכיתה של כל ילד עולה לבד ב-1 בספטמבר.',
    topics: APP + 'נושאי ההודעות שהורה יכול לבחור לקבל עליהם התראה, מופרדים בפסיק.',
    paper: APP + 'תקופת המעבר מהכרטיסיות הישנות. 1: קולטים חתימות מהנייר. 0: נספרות רק סריקות.',
    join_open: APP + 'הרשמה מראש של הורים בלי כרטיס. 1: פתוחה. 0: סגורה.',
    reg_open: 'לא לשנות כאן. עד איזה יום רישום ההורים עם הדף המודפס פתוח. פותחים וסוגרים באפליקציה: ״רישום הורים״ במסך הראשון.',
    reg_turn: 'לא לשנות. מתחלף כשמכינים דף רישום חדש, ואז הדף הקודם והסיסמה שעליו מפסיקים לעבוד.',
    parent_progress: APP + 'הורים מסמנים מה למדו בבית. 1: כן. 0: לא.',
    auto_card: APP + 'כרטיס חדש מהערימה נרשם לבד בסריקה הראשונה. 1: כן. 0: מופיעה שגיאה.',
    printed: APP + 'המספר האחרון שהודפס. מספר גבוה ממנו לא נרשם בסריקה. 0: בלי בדיקה. מתעדכן לבד בהדפסה.',
    pre_from: APP + 'מאיזה מספר מתחילים כרטיסים של הרשמה מראש, כדי לא להתנגש עם הערימה המודפסת.',
    announcement: 'לא בשימוש. במקומה יש ״הודעות להורים״.',
    donate_on: APP + '1: אזור התרומות מופיע אצל ההורים. 0: לא מופיע.',
    pay_link: APP + 'הקישור לקבוצת הפייבוקס. ריק: הכפתור לא מופיע.',
    pay_name: APP + 'מה כתוב על הכפתור של הקישור הראשון.',
    card_link: APP + 'קישור לתרומה באשראי או בביט, דרך עמותה. ריק: הכפתור לא מופיע.',
    card_name: APP + 'מה כתוב על הכפתור של הקישור השני.',
    bank_text: APP + 'פרטי ההעברה הבנקאית, כמה שורות. ריק: לא מופיע.',
    donate_text: APP + 'הטקסט בראש אזור התרומות ובבקשות שנשלחות.',
    win_ask: APP + 'השורה שההורים רואים אחרי שחגגו פיצה, ליד הכפתור ״להיות שותפים״. ריק: לא מופיעה.',
    goal: OFF,
    show_goal: OFF,
    key_admin: 'לא לשנות ולא לשתף. הסיסמה שבתוך קישור הניהול. מי שמחזיק בה רואה ומשנה הכול.',
    key_helper: 'לא לשנות כאן. כבר לא בשימוש: נותנים הרשאה לכל אדם בנפרד, באפליקציה: עוד, קישורים והרשאות.',
    key_pizza: 'לא לשנות כאן. הסיסמה שבתוך קישור אחראי הפיצה. מחליפים באפליקציה: עוד, קישורים והרשאות.',
    key_claim: 'לא לשנות. ממנו נוצרים הקודים שעל הספחים. שינוי יבטל את כל הספחים שכבר הודפסו.',
    push_key: 'לא לשנות. מפתח סודי של ההתראות. שינוי יכבה את ההתראות אצל כל ההורים.',
    push_pub: 'לא לשנות. החלק הגלוי של מפתח ההתראות.',
    server_ok: 'לא לשנות. מספר הגרסה שאושרה לשרת.'
  };
  var PUBLIC = ['program', 'every', 'reward', 'when', 'announcement', 'manager', 'manager_phone', 'pay_link', 'pay_name',
    'donate_text', 'win_ask', 'donate_on', 'card_link', 'card_name', 'bank_text', 'grades', 'parent_progress', 'join_open', 'reg_open', 'topics', 'push_pub', 'siyum_text', 'levels', 'iluy', 'values'];
  var KEYS = ['key_admin', 'key_pizza'], SECRETS = ['key_claim', 'push_key']; /* הסודות: קוד הספחים וחתימת ההתראות */

  /* ---------- עזר ---------- */
  function fail(msg) { var e = new Error(msg); e.user = true; throw e; }
  function clean(v, max) {
    /* מנקה תווי בקרה ומונע הזרקת נוסחאות לגיליון */
    return String(v == null ? '' : v).replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e]+/g, ' ').replace(/^[\s=+\-@]+/, '').trim().slice(0, max || 80);
  }
  function phone(v) {
    var s = String(v == null ? '' : v).replace(/\D/g, '').replace(/^972/, '0');
    if (s && s.charAt(0) !== '0') s = '0' + s;
    return s.slice(0, 11);
  }
  function email(v) { var s = String(v == null ? '' : v).trim().toLowerCase().slice(0, 100); if (s && !/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(s)) fail('כתובת המייל לא תקינה'); return s; }
  function int(v, d) { var n = parseInt(v, 10); return isFinite(n) ? n : (d || 0); }
  function money(v) { var n = Math.round(parseFloat(v) * 100) / 100; return isFinite(n) && n > 0 && n < 1000000 ? n : fail('סכום לא תקין'); }
  function isDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || ''); }
  function date(v) { return isDate(v) ? v : fail('תאריך לא תקין'); }
  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }

  /* ---------- קוד הכרטיס: 8 ספרות עם ספרות ביקורת. ברקוד זר לא יזוהה כילד ---------- */
  function code(n) { n = int(n); return ED.pre + pad(n, 4) + pad((n * 37 + 11) % 97, 2); }
  function decode(s) {
    return decodeOf(s, ED.pre);
  }
  function decodeOf(s, pre) {
    var m = /^(\d\d)(\d{4})(\d{2})$/.exec(String(s || '').trim());
    if (!m || m[1] !== pre) return 0;
    var n = int(m[2]);
    return n && pad((n * 37 + 11) % 97, 2) === m[3] ? n : 0;
  }
  /* למה ברקוד שנקרא לא נקלט: כרטיס או ספח של הניסוי במערכת האמיתית ולהפך (FR-1215), של התוכנית השנייה, ספח של הורים, ספרות ביקורת שגויות, או משהו שלא שלנו */
  function readCode(s) {
    var t = String(s || '').trim(), n = decode(t), m, i; if (n) return { n: n };
    for (i = 0; i < ED.away.length; i++) if ((n = decodeOf(t, ED.away[i]))) return { bad: 'env', n: n };
    var o = ED.other, his = o ? decodeOf(t, o.pre) : 0; if (his) return { bad: 'sister', n: his };
    m = /#c=(\d{1,4})(?:-[A-Za-z0-9]{6})?$/.exec(t); if (m) return (t.indexOf('/nisui/') >= 0) !== !!ED.test ? { bad: 'env', n: int(m[1]) } : { bad: o && (t.indexOf('/' + (o.dir || ED.id + '/')) >= 0) === !!o.dir ? 'sister' : 'stub', n: int(m[1]) };
    return { bad: /^\d{8}$/.test(t) && t.slice(0, 2) === ED.pre ? 'broken' : 'foreign' };
  }
  /* מספר גבוה מכל מה שהודפס. בדיקת סבירות במכשיר הסורק: השרת לא דוחה, כדי שסימון בלי קליטה לא יימחק */
  function unprinted(db, n) { var p = int(setting(db, 'printed')); return p > 0 && int(n) > p; }

  /* ---------- קוד הספח: מוכיח שההורה מחזיק את הכרטיס. נגזר מסוד, ולכן לא נשמר ולא משתנה בהדפסה חוזרת ---------- */
  function sha256(bytes) {
    /* סינכרוני, כי אותו קוד רץ גם ב-Apps Script. מקבל ומחזיר מערך בתים */
    var K = sha256.K, H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], i, j;
    if (!K) { K = sha256.K = []; for (var p = 2; K.length < 64; p++) { for (j = 2; j * j <= p && p % j; j++); if (j * j > p) { var r = Math.pow(p, 1 / 3); K.push(((r - Math.floor(r)) * 4294967296) | 0); } } }
    var m = bytes.slice(), l = m.length; m.push(128); while (m.length % 64 !== 56) m.push(0);
    for (i = 7; i >= 0; i--) m.push(i > 3 ? 0 : ((l * 8) >>> (i * 8)) & 255);
    function R(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (i = 0; i < m.length; i += 64) {
      var w = [], v = H.slice();
      for (j = 0; j < 64; j++) {
        w[j] = j < 16 ? (m[i + 4 * j] << 24) | (m[i + 4 * j + 1] << 16) | (m[i + 4 * j + 2] << 8) | m[i + 4 * j + 3]
          : (w[j - 16] + (R(w[j - 15], 7) ^ R(w[j - 15], 18) ^ (w[j - 15] >>> 3)) + w[j - 7] + (R(w[j - 2], 17) ^ R(w[j - 2], 19) ^ (w[j - 2] >>> 10))) | 0;
        var t1 = (v[7] + (R(v[4], 6) ^ R(v[4], 11) ^ R(v[4], 25)) + ((v[4] & v[5]) ^ (~v[4] & v[6])) + K[j] + w[j]) | 0;
        var t2 = ((R(v[0], 2) ^ R(v[0], 13) ^ R(v[0], 22)) + ((v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]))) | 0;
        v = [(t1 + t2) | 0, v[0], v[1], v[2], (v[3] + t1) | 0, v[4], v[5], v[6]];
      }
      for (j = 0; j < 8; j++) H[j] = (H[j] + v[j]) | 0;
    }
    var out = []; H.forEach(function (x) { out.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); }); return out;
  }
  var AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; /* בלי תווים שמתבלבלים: 0 O 1 I L */
  function claimCode(secret, n) { return sha256((secret + ':' + int(n)).split('').map(function (x) { return x.charCodeAt(0) & 255; })).slice(0, 6).map(function (b) { return AB.charAt(b % 31); }).join(''); }
  /* FR-717: הקוד של הכרטיס עכשיו. turn הוא מזהה האיפוס האחרון, ובלי איפוס הוא ריק והקוד הוא זה שעל הספח. הקוד עצמו לא נשמר בשום מקום */
  function cardCode(db, card) { var s = setting(db, 'key_claim'), x = get(db, 'cards', int(card)); return s ? claimCode(s + (x && x.turn ? ':' + x.turn : ''), card) : ''; }
  function codeOk(db, card, given) { var n = int(card), k = n > 0 && n <= 9999 ? cardCode(db, n) : ''; return !!k && k === String(given || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  var NOPE = 'הפרטים לא תואמים. בודקים את המספר ואת הקוד'; /* אותה תשובה תמיד, כדי לא לגלות אם הכרטיס קיים, אם הוא מחובר או מה לא נכון */
  /* 023: דף אחד שמודפס ומונח במפגש. הברקוד שעליו פותח את האפליקציה, והסיסמה שבו אחידה לכולם. עובד רק כשהמנהל פתח את הרישום. ADR 0017 */
  function regOpen(db, day) { return !!setting(db, 'key_claim') && setting(db, 'reg_open') >= day; }
  function regCode(db) { var k = setting(db, 'key_claim'), h = k ? sha256((k + ':reg:' + setting(db, 'reg_turn')).split('').map(function (x) { return x.charCodeAt(0) & 255; })) : 0; return h ? String(1e6 + ((h[0] * 16777216 + (h[1] << 16) + (h[2] << 8) + h[3]) % 1e6)).slice(1) : ''; }
  /* למה כרטיס לא נפתח ברישום. מי שיש לו סיסמה נכונה מקבל תשובה מדויקת, כדי שיידע מה לעשות */
  var REG = { closed: 'הרישום סגור עכשיו. מבקשים מהאחראי הזמנה', pass: 'הסיסמה לא נכונה. סורקים שוב את הדף', free: 'הכרטיס הזה עוד לא נסרק במפגש. קודם סורקים אותו אצל האחראי, ואז ממשיכים כאן', old: 'הכרטיס הזה כבר לא בשימוש. סורקים את הכרטיס החדש של הילד', linked: 'הילד כבר מחובר לטלפון אחר. מבקשים הזמנה מהטלפון הזה: ״להורים״, ואז ״חיבור עוד טלפון״. או מהאחראי', other: 'שם המשפחה שונה משל הילד שכבר מחובר. אם הוא שלכם, מבקשים מהאחראי ״חיבור הורה״, וזה עובד גם עם שם שונה. אם רק לומדים יחד, מבקשים ״קבוצת לימוד״' };
  function regCard(db, d, day) {
    if (!regOpen(db, day)) return { why: 'closed' }; if (String(d.pass || '').replace(/\D/g, '') !== regCode(db)) return { why: 'pass' };
    var n = int(d.card), r = childByCard(db, n); if (n < 1 || r.state === 'free') return { why: 'free' }; if (r.state !== 'ok' || !r.child || r.child.status !== 'active') return { why: 'old' };
    return taken(db, r.child) ? { why: 'linked', k: r.child } : { k: r.child };
  }
  /* שם המשפחה לא נשלח, כדי שמי שמחזיק את הדף לא יאסוף רשימה של שמות מלאים */
  function peekReg(db, q, day) { var r = regCard(db, q, day), k = r.k, o; if (r.why) return { ok: false, why: r.why, text: REG[r.why] }; o = { ok: true, card: k.card, first: k.first, named: !!(k.first && k.last), stamps: stats(db).by.get(k.id).total }; if (girl(k)) o.girl = true; return o; }
  function peek(db, q, now, day) {
    if (q.pass !== undefined) return peekReg(db, q, day);
    if (q.invite) return peekInvite(db, q.invite, now);
    if (!codeOk(db, q.card, q.code)) return { ok: false };
    var r = childByCard(db, int(q.card)); if (r.state === 'free') return { ok: true, stamps: 0 };
    if (r.state !== 'ok' || !r.child || r.child.family_id || ['active', 'inactive'].indexOf(r.child.status) < 0) return { ok: false };
    /* השם נמסר רק למי שיש לו את הקוד הסודי מהספח, כדי שההורה לא יקליד אותו שוב */
    var x = stats(db).by.get(r.child.id), o = { ok: true, stamps: x.total }; if (x.pending) o.pending = true; if (r.child.first) { o.first = r.child.first; o.last = r.child.last; } if (girl(r.child)) o.girl = true; return o; /* כדי שהטופס יראה את מה שכבר רשום */
  }

  /* ---------- גישה לנתונים ---------- */
  function empty() { var d = {}; for (var t in TABLES) d[t] = []; return d; }
  function pk(t) { return t === 'settings' ? 'key' : 'id'; }
  function index(db, t) {
    if (!db._ix) Object.defineProperty(db, '_ix', { value: {}, enumerable: false, writable: true });
    if (!db._ix[t]) { var m = new Map(), k = pk(t); (db[t] || []).forEach(function (r) { m.set(String(r[k]), r); }); db._ix[t] = m; }
    return db._ix[t];
  }
  function get(db, t, id) { return index(db, t).get(String(id)); }
  function need(db, t, id, msg) { return get(db, t, id) || fail(msg || 'הרשומה לא נמצאה'); }
  function setting(db, k) { var r = get(db, 'settings', k); return r ? String(r.value) : (DEFAULTS[k] || ''); }
  function put(db, c, t, row) {
    var id = String(row[pk(t)]), old = get(db, t, id), r = old || {};
    TABLES[t].forEach(function (f) { if (row[f] !== undefined) r[f] = row[f]; else if (r[f] === undefined) r[f] = ''; });
    if (!old) { db[t].push(r); index(db, t).set(id, r); }
    if (c.changes) c.changes.set(t + '|' + id, { t: t, op: (old && !(c.changes.get(t + '|' + id) || {}).fresh) ? 'update' : 'insert', fresh: !old || (c.changes.get(t + '|' + id) || {}).fresh, row: r });
    return r;
  }
  function live(r) { return !r.canceled; }
  function kidName(k) { return k ? (k.first + ' ' + k.last).trim() || 'כרטיס ' + k.card : ''; }

  /* status free: כרטיס שניתן בטעות וחזר לערימה. FR-217 */
  function nextCard(db, from) { var n = from || 1; while (childByCard(db, n).state !== 'free') n++; return n; }
  /* FR-219: כמה כרטיסים ריקים נשארו מאלה שהודפסו */
  function pile(db) { var p = int(setting(db, 'printed')), n = 0; for (var i = 1; i <= p; i++) if (childByCard(db, i).state === 'free') n++; return n; }
  function childByCard(db, n) {
    var c = get(db, 'cards', n);
    if (!c || c.status === 'free') return { state: 'free' };
    var k = get(db, 'children', c.child_id);
    return { state: c.status === 'replaced' ? 'replaced' : !k || k.status === 'erased' ? 'void' : 'ok', child: k, card: c };
  }
  function assignCard(db, c, child, wanted) {
    var n = wanted ? int(wanted) : nextCard(db);
    if (n < 1 || n > 9999) fail('מספר כרטיס לא תקין');
    var ex = get(db, 'cards', n); if (ex && ex.status === 'free') ex = null;
    if (ex && ex.child_id !== child.id) {
      if (c.offlineSafe) n = nextCard(db); else fail('כרטיס ' + n + ' כבר שייך ל' + kidName(get(db, 'children', ex.child_id)));
      ex = null;
    }
    if (child.card && int(child.card) !== n && get(db, 'cards', child.card)) put(db, c, 'cards', { id: String(child.card), status: 'replaced', replaced_by: String(n) });
    put(db, c, 'cards', { id: String(n), child_id: child.id, status: 'active', issued: ex ? ex.issued : c.day, replaced_by: '' });
    put(db, c, 'children', { id: child.id, card: String(n) });
    return n;
  }

  /* ---------- השוואת שמות, לשיוך שוברי העבר ---------- */
  function words(v) { return String(v || '').replace(/['"׳״`]/g, '').replace(/[ךםןףץ]/g, function (x) { return 'כמנפצ'['ךםןףץ'.indexOf(x)]; }).split(/[^\u05d0-\u05eaa-z0-9]+/i).filter(Boolean); }
  /* אותן מילים, בכל סדר */
  /* הפרש של אות אחת בשם משפחה של ארבע אותיות ומעלה: כתיב חסר או טעות הקלדה, ולא משפחה אחרת */
  function near(a, b) { if (a === b) return true; if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false; var i = 0, l = a.length > b.length ? a : b, s = l === a ? b : a; while (i < s.length && s.charAt(i) === l.charAt(i)) i++; return l.slice(i + 1) === (l.length === s.length ? s.slice(i + 1) : s.slice(i)); }
  function sameName(a, b) { a = words(a).sort().join(' '); return !!a && a === words(b).sort().join(' '); }
  function far(a, b) { /* מרחק עריכה, כולל היפוך שכנים */
    var p, q = [], i, j; for (j = 0; j <= b.length; j++) q[j] = j; var old = null;
    for (i = 1; i <= a.length; i++) { p = q; q = [i]; for (j = 1; j <= b.length; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (old && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) q[j] = Math.min(q[j], old[j - 2] + 1); } old = p; } return q[b.length];
  }
  function like(x, y) { return x === y ? 3 : x.length > 2 && y.length > 2 && far(x, y) <= (Math.min(x.length, y.length) > 5 ? 2 : 1) ? 2 : 0; }
  /* ילדים שהשם יכול להיות שלהם: כל המילים שנכתבו נמצאות בשם הילד, או להפך. אח שלא רשום לא מוצע כמישהו אחר */
  function nearNames(kids, name) {
    var w = words(name), l = !w.length ? [] : kids.map(function (k) {
      var ks = words(k.first + ' ' + k.last), hit = function (a, b) { /* כל מילה מתאימה למילה אחת לכל היותר */ var free = b.slice(); return a.slice().sort(function (x, y) { return b.indexOf(y) - b.indexOf(x) || y.length - x.length; }).map(function (x) { var i = -1, m = 0; free.forEach(function (y, j) { var v = like(x, y); if (v > m) { m = v; i = j; } }); if (i >= 0) free.splice(i, 1); return m; }); },
        A1 = hit(w, ks), B1 = ks.length > 1 ? hit(ks, w) : [0], sum = function (a) { return a.reduce(function (m, x) { return m + x; }, 0) / a.length; };
      return { k: k, n: Math.max(A1.every(Boolean) ? sum(A1) : 0, B1.every(Boolean) ? sum(B1) : 0) };
    }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n || a.k.card - b.k.card; });
    return l.filter(function (x) { return x.n === l[0].n || w.length > 1; }).map(function (x) { return x.k; });
  }
  /* שם אחד לשם פרטי ושם משפחה. מה שכבר רשום מלמד מה משפחה ומה פרטי, גם כשהסדר הפוך. בלי רמז: המילה האחרונה היא המשפחה */
  function splitName(name, kids) {
    var t = String(name || '').trim().split(/\s+/).filter(Boolean), n = t.length, L = {}, F = {}, i, W = function (a) { return words(a.join(' ')).join(' '); };
    if (n < 2) return { first: t[0] || '', last: '', sure: false };
    (kids || []).forEach(function (k) { if (k.last) L[W([k.last])] = 1; if (k.first) F[W([k.first])] = 1; });
    var fwd = function (i, s) { return { first: t.slice(0, i).join(' '), last: t.slice(i).join(' '), sure: s }; }, rev = function (i) { return { first: t.slice(i).join(' '), last: t.slice(0, i).join(' '), sure: true }; };
    for (i = 1; i < n; i++) if (L[W(t.slice(i))]) return fwd(i, true);
    for (i = n - 1; i > 0; i--) if (L[W(t.slice(0, i))] && (F[W(t.slice(i))] || !F[W(t.slice(0, i))])) return rev(i);
    for (i = 1; i < n; i++) if (F[W(t.slice(i))] && !F[W(t.slice(0, i))]) return rev(i);
    return fwd(n > 2 && /^(בן|בר|אבן|אבו|דה|בית|אל)$/.test(t[n - 2]) ? n - 2 : n - 1, false);
  }
  /* חיפוש אחד לכל המסכים: חלקי מילים בכל סדר, מספר כרטיס, או טלפון למי שמותר לו לראות טלפונים. אין תוצאה: מוצעים שמות דומים */
  function find(kids, q, phoneOf) {
    q = String(q || '').trim(); if (!q) return kids; var d = q.replace(/\D/g, ''), w;
    if (d && !/[^\d\s+().-]/.test(q)) { var p = d.replace(/^972/, '0'); return kids.filter(function (k) { return (d.length < 5 && String(k.card).indexOf(d) === 0) || (phoneOf && p.length > 3 && String(phoneOf(k) || '').indexOf(p) >= 0); }); }
    w = words(q); if (!w.length) return [];
    var fit = function (t, ks, hit) { if (!t.length) return true; for (var i = 0; i < ks.length; i++) if (hit(ks[i], t[0]) && fit(t.slice(1), ks.slice(0, i).concat(ks.slice(i + 1)), hit)) return true; return false; };
    var by = function (hit) { return kids.filter(function (k) { return fit(w, words(k.first + ' ' + k.last).concat(String(k.card)), hit); }); }, r = by(function (x, t) { return x.indexOf(t) === 0; });
    if (!r.length) r = by(function (x, t) { return t.length > 1 && x.indexOf(t) > 0 || x.indexOf(t) === 0; }); return r.length || q.length < 3 ? r : nearNames(kids, q);
  }
  /* ---------- כיתה לפי שנת לימודים. נשמר מה נרשם ומתי, והכיתה בכל תאריך מחושבת ---------- */
  var SCALE = 'גן,א,ב,ג,ד,ה,ו,ז,ח,ט,י,יא,יב'.split(',');
  function schoolYear(day) { return +day.slice(0, 4) + (+day.slice(5, 7) >= 9 ? 1 : 0); }
  function gradeOf(k, day) {
    var i = SCALE.indexOf(k.grade || ''); if (i < 0 || !isDate(k.grade_on) || !day) return k.grade || '';
    i += schoolYear(day) - schoolYear(k.grade_on); return i < 0 ? '' : SCALE[i] || 'בוגר';
  }
  /* רוב הילדים בנים, ולכן זו ברירת המחדל ברישום. ״לא ידוע״ נשמר רק כשבוחרים בו */
  function girl(k) { return ED.sex === 'f' || k.sex === 'f'; }
  function sexOf(v) { return v === 'm' || v === 'f' ? v : ''; }
  /* שם של שנת לימוד לפי השנה שבה היא מסתיימת, כמו ב-schoolYear: 2027 היא תשפ״ז */
  function hebYear(y) {
    var n = (y + 3760) % 1000, s = ''; [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'], [30, 'ל'], [20, 'כ']].forEach(function (x) { while (n >= x[0]) { s += x[1]; n -= x[0]; } });
    if (n === 15) s += 'טו'; else if (n === 16) s += 'טז'; else { if (n >= 10) { s += 'י'; n -= 10; } s += ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'][n]; } return s.length > 1 ? s.slice(0, -1) + '״' + s.slice(-1) : s + '׳';
  }
  /* ---------- חישובים ---------- */
  /* ההגרלה הגדולה האחרונה שהייתה לפני המערכת: הסתיימה, ומעולם לא נפתחה כאן */
  function oldCut(db) { return db.grands.reduce(function (m, g) { return g.status === 'done' && !g.opened && g.date > m ? g.date : m; }, ''); }
  function stats(db) {
    var every = Math.max(1, int(setting(db, 'every'), 10));
    var ses = db.sessions.filter(function (s) { return s.status !== 'canceled'; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.opened < b.opened ? -1 : 1); });
    var here = new Map(), given = new Map(), wins = new Map(), used = new Map(), okSes = {};
    ses.forEach(function (s) { okSes[s.id] = 1; });
    db.attendance.forEach(function (a) { if (live(a) && okSes[a.session_id]) { var m = here.get(a.child_id); if (!m) here.set(a.child_id, m = new Map()); m.set(a.session_id, a); } });
    db.pizzas.forEach(function (p) { if (live(p)) given.set(p.child_id, (given.get(p.child_id) || 0) + 1); });
    db.draws.forEach(function (d) { if (live(d)) wins.set(d.child_id, (wins.get(d.child_id) || 0) + 1); });
    /* הגרלה שנערכה בלי האפליקציה מאפסת: כרטיסיות שהתמלאו עד אליה, בנייר או כאן, כבר השתתפו. הנייר תמיד מלפניה, גם אם הוא מדווח אחר כך */
    var held = db.grands.reduce(function (m, g) { return g.status === 'done' && !g.opened && g.before === '1' && g.date > m ? g.date : m; }, ''), dayOf = {}; ses.forEach(function (s) { dayOf[s.id] = s.date; });
    db.grand_entries.forEach(function (e) { var g = get(db, 'grands', e.grand_id); if (g && g.status !== 'canceled' && g.date > held) used.set(e.child_id, (used.get(e.child_id) || 0) + int(e.tickets)); });
    /* כרטיסיות נייר מלאות: הפיצה עליהן כבר ניתנה, ולכן הן נספרות רק להגרלה הגדולה, ורק אם התמלאו אחרי ההגרלה האחרונה שהייתה לפני המערכת */
    var olds = new Map(), cut = oldCut(db), paper = setting(db, 'paper') === '1';
    db.old_cards.forEach(function (o) { if (live(o)) { var q = olds.get(o.child_id); if (!q) olds.set(o.child_id, q = { all: 0, sack: 0 }); q.all++; if (o.date > cut) q.sack++; } });
    var by = new Map();
    db.children.forEach(function (k) {
      var m = here.get(k.id) || new Map(), total = int(k.opening) + m.size, g = given.get(k.id) || 0, o = olds.get(k.id) || { all: 0, sack: 0 };
      /* רק מה שהילד עשה: כמה, ורצף. היעדרות ואחוז נוכחות לא מחושבים בכוונה, ADR 0006 */
      var streak = 0, best = 0, run = 0, i, at; ses.forEach(function (s) { if (m.has(s.id)) { run++; if (run > best) best = run; } else if (s.status !== 'open') run = 0; });
      for (i = ses.length - 1; i >= 0; i--) { at = m.has(ses[i].id); if (at) streak++; else if (ses[i].status !== 'open') break; }
      var cards = Math.floor(total / every), was = 0; if (held) { m.forEach(function (a, sid) { if (dayOf[sid] <= held) was++; }); was = Math.floor((int(k.opening) + was) / every); }
      by.set(k.id, { girl: girl(k), pending: paper && !k.old_in && k.status === 'active', oldFull: o.sack, all: total + o.all * every, total: total, count: m.size, inCard: total % every, toNext: every - (total % every), earned: cards, given: g, owed: Math.max(0, cards - g), tickets: Math.max(0, cards - was + o.sack - (used.get(k.id) || 0)),
        streak: streak, best: best, wins: wins.get(k.id) || 0, here: m });
    });
    return { every: every, sessions: ses, by: by, held: held };
  }

  /* ---------- הספר לפי סדר ההלכות. הלכה נכתבת 20:9, פרק ואז הלכה ---------- */
  function cat() { return typeof Books !== 'undefined' ? Books : typeof require === 'function' ? require('./books.js') : {}; }
  function heb(n) { return n === 15 ? 'טו' : n === 16 ? 'טז' : ['', 'י', 'כ', 'ל'][Math.floor(n / 10)] + ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'][n % 10]; }
  var plans = {};
  function plan(b) {
    var k = b && Object.prototype.hasOwnProperty.call(cat(), b.plan || '') && cat()[b.plan]; if (!k) return null;
    var first = int(b.first) || k.first, key = b.plan + '|' + first; if (plans[key]) return plans[key];
    var p = { id: b.plan, name: k.name, credit: k.credit, site: k.site, first: first, refs: [], at: {}, ch: [] };
    Object.keys(k.chapters).map(Number).sort(function (x, y) { return x - y; }).filter(function (n) { return n >= first && n <= (k.last || 99); }).forEach(function (n) {
      p.ch.push({ n: n, name: k.chapters[n][0], items: k.chapters[n][1].split('|').map(function (t, i) { var r = n + ':' + (i + 1); p.at[r] = p.refs.length; p.refs.push(r); return { ref: r, n: i + 1, title: t, url: k.base + pad(n, 2) + '-' + pad(i + 1, 2) + '/' }; }) });
    });
    return plans[key] = p;
  }
  function span(p, from, to) { var a = p ? p.at[from] : undefined, z = p ? p.at[to] : undefined; return a === undefined || z === undefined || z < a ? [] : p.refs.slice(a, z + 1); }
  function spanItems(p, from, to) { return span(p, from, to).map(function (r) { var x = r.split(':'); return p.ch[x[0] - p.ch[0].n].items[x[1] - 1]; }); }
  function spanLabel(from, to) {
    var a = String(from || '').split(':').map(Number), z = String(to || '').split(':').map(Number); if (!a[1] || !z[1]) return '';
    if (a[0] !== z[0]) return 'פרק ' + heb(a[0]) + ' הלכה ' + heb(a[1]) + ' עד פרק ' + heb(z[0]) + ' הלכה ' + heb(z[1]);
    return 'פרק ' + heb(a[0]) + (a[1] === z[1] ? ', הלכה ' + heb(a[1]) : ', הלכות ' + heb(a[1]) + '-' + heb(z[1]));
  }
  /* הסוף המוצע: לפי הקצב, ברצף, גם כשעוברים לפרק הבא */
  function chunk(b, from) { var p = plan(b); return p.refs[Math.min(p.refs.length, p.at[from] + Math.max(1, int(b.pace, 4))) - 1]; }
  function unpack(s) { var o = {}; String(s || '').split(',').forEach(function (x) { var m = /^(\d{1,2}):(\d{1,2})(?:-(\d{1,2}))?$/.exec(x); if (m) for (var i = +m[2]; i <= +(m[3] || m[2]); i++) o[m[1] + ':' + i] = 1; }); return o; }
  function pack(o) {
    var by = {}; Object.keys(o).forEach(function (r) { if (!o[r]) return; var x = r.split(':'); (by[x[0]] = by[x[0]] || []).push(+x[1]); });
    return Object.keys(by).map(Number).sort(function (x, y) { return x - y; }).map(function (c) {
      var l = by[c].sort(function (x, y) { return x - y; }), out = [], a = l[0], z = a;
      for (var i = 1; i <= l.length; i++) { if (l[i] === z + 1) { z = l[i]; continue; } out.push(c + ':' + a + (z > a ? '-' + z : '')); a = z = l[i]; }
      return out.join(',');
    }).join(',');
  }
  /* הלימוד הבא: ממשיך מהמפגש האחרון, ביום הקבוע. מה שהמנהל קבע מראש גובר, עד שהמועד עובר */
  function nextStudy(db, b, day) {
    var p = plan(b); if (!p) return null;
    var ses = db.sessions.filter(function (s) { return s.book_id === b.id && s.status !== 'canceled'; }).sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : x.opened < y.opened ? -1 : 1; });
    var with_ = ses.filter(function (s) { return p.at[s.to] !== undefined; }), last = with_[with_.length - 1], i = last ? p.at[last.to] + 1 : p.at[b.pos] || 0; if (i >= p.refs.length) return null;
    var d = new Date(day + 'T12:00:00Z'), latest = ses.length ? ses[ses.length - 1].date : ''; if (latest >= day) { d = new Date(latest + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); }
    while (d.getUTCDay() !== int(b.day, 3)) d.setUTCDate(d.getUTCDate() + 1);
    var r = { book_id: b.id, date: d.toISOString().slice(0, 10), from: p.refs[i], to: chunk(b, p.refs[i]), set: false };
    if (b.next_date && b.next_date >= day) { r.date = b.next_date; r.set = true; if (span(p, b.next_from, b.next_to).length) { r.from = b.next_from; r.to = b.next_to; } }
    return r;
  }
  function askedSpan(b, d) {
    if (!d.from && !d.to) return { from: '', to: '' };
    var p = plan(b) || fail('לספר הזה אין רשימת הלכות'), to = d.to || d.from; if (!span(p, d.from, to).length) fail('ההלכות שנבחרו לא מתאימות לספר');
    return { from: d.from, to: to };
  }

  function bookReport(db, bookId, st) {
    var b = need(db, 'books', bookId); st = st || stats(db);
    var ses = st.sessions.filter(function (s) { return s.book_id === b.id; }), prog = new Map();
    db.progress.forEach(function (p) { if (p.book_id === b.id) prog.set(p.child_id, p); });
    var p_ = plan(b), spans = p_ ? ses.map(function (s) { return { id: s.id, refs: span(p_, s.from, s.to) }; }) : [];
    var th = int(b.threshold, 75), need_ = Math.ceil(ses.length * th / 100);
    var rows = db.children.map(function (k) {
      var x = st.by.get(k.id), n = ses.filter(function (s) { return x.here.has(s.id); }).length, p = prog.get(k.id) || {};
      if (p_) {
        /* מה שנלמד = הלכות של מפגשים שהגיע אליהם, ומה שהמשפחה סימנה. סיום רק באישור המנהל */
        var met = {}, mine = {}, tot = 0, raw = unpack(p.done); spans.forEach(function (s) { if (x.here.has(s.id)) s.refs.forEach(function (r) { met[r] = 1; }); }); for (var r0 in raw) if (p_.at[r0] !== undefined) mine[r0] = 1;
        p_.refs.forEach(function (r) { if (met[r] || mine[r]) tot++; }); var ln = p_.refs.length - tot;
        return { child: k, attended: n, pct: ses.length ? Math.round(100 * n / ses.length) : 0, units: tot, done: tot, left: ln, ready: ln === 0, met: met, mine: mine, finished: p.override === 'yes', how: p.override === 'yes' ? 'אישור מנהל' : '', override: p.override === 'yes' ? 'yes' : '', on: p.override === 'yes' ? p.approved || '' : '', gap: ln };
      }
      var pct = ses.length ? Math.round(100 * n / ses.length) : 0, u = int(p.units), auto, how;
      if (b.rule === 'units') { auto = int(b.units) > 0 && u >= int(b.units); how = 'לימוד'; } else { auto = ses.length > 0 && n >= need_; how = 'נוכחות'; }
      var fin = p.override === 'yes' ? true : p.override === 'no' ? false : auto;
      return { child: k, attended: n, pct: pct, units: u, finished: fin, how: p.override ? 'ידני' : how, override: p.override || '',
        gap: fin ? 0 : b.rule === 'units' ? Math.max(0, int(b.units) - u) : Math.max(0, need_ - n) };
    }).filter(function (r) { return r.child.status === 'active' || (r.child.status === 'inactive' && r.attended > 0); });
    rows.sort(function (a, z) { return (z.finished - a.finished) || (p_ ? z.done - a.done : 0) || (z.pct - a.pct) || (z.units - a.units) || kidName(a.child).localeCompare(kidName(z.child), 'he'); });
    return { book: b, plan: p_, ready: rows.filter(function (r) { return r.ready; }).length, sessions: ses.length, needed: need_, rows: rows, finished: rows.filter(function (r) { return r.finished; }).length };
  }

  function present(db, sessionId) {
    return db.attendance.filter(function (a) { return a.session_id === sessionId && live(a); }).sort(function (a, b) { return a.ts < b.ts ? -1 : 1; });
  }
  /* ההגרלה הגדולה של אותו ערב, או null. עד שנפתחה קובע התאריך שלה, ואחרי זה היום שבו נפתחה בפועל. בערב כזה אין הגרלה רגילה */
  function grandOn(db, s) { return s && db.grands.filter(function (g) { return g.status !== 'canceled' && (g.opened_on || (g.opened ? String(g.opened).slice(0, 10) : g.date)) === s.date; })[0] || null; }
  function raffle(db, sessionId, skip) {
    if (skip == null) skip = int(setting(db, 'raffle_skip'));
    var out = {}, s = need(db, 'sessions', sessionId); if (grandOn(db, s)) return [];
    db.draws.forEach(function (d) { if (d.session_id === sessionId) out[d.child_id] = 1; }); /* גם זוכה שבוטל כי לא היה בחדר */
    if (skip > 0) {
      var prev = db.sessions.filter(function (x) { return x.status !== 'canceled' && x.id !== s.id && x.date <= s.date; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, skip).map(function (x) { return x.id; });
      db.draws.forEach(function (d) { if (live(d) && prev.indexOf(d.session_id) >= 0) out[d.child_id] = 1; });
    }
    return present(db, sessionId).map(function (a) { return get(db, 'children', a.child_id); }).filter(function (k) { return k && k.status === 'active' && !out[k.id]; });
  }

  /* ---------- ההגרלה הגדולה. כרטיס הגרלה = כרטיסייה שהושלמה ועוד לא נוצלה. הניצול נרשם בפתיחה, ולכן תיקון מאוחר לא מאבד ולא מכפיל ---------- */
  function grandWins(db, id) { return db.grand_wins.filter(function (w) { return w.grand_id === id && live(w); }).sort(function (a, b) { return a.ts < b.ts ? -1 : 1; }); }
  function grandPool(db, id) {
    var out = {}; db.grand_wins.forEach(function (w) { if (w.grand_id === id) out[w.child_id] = 1; }); /* גם זוכה שלא נמצא לא חוזר */
    return db.grand_entries.filter(function (e) { return e.grand_id === id && int(e.tickets) > 0 && !out[e.child_id]; }).map(function (e) { return { child: get(db, 'children', e.child_id), tickets: int(e.tickets) }; })
      .filter(function (x) { return x.child && (x.child.status === 'active' || x.child.status === 'inactive'); });
  }
  function grandNow(db, st) {
    /* מי ישתתף אם יפתחו עכשיו */
    st = st || stats(db);
    return db.children.filter(function (k) { return (k.status === 'active' || k.status === 'inactive') && st.by.get(k.id).tickets > 0; }).map(function (k) { return { child: k, tickets: st.by.get(k.id).tickets }; })
      .sort(function (a, b) { return b.tickets - a.tickets || a.child.card - b.child.card; });
  }
  function nextGrand(db, day) { return db.grands.filter(function (g) { return g.status === 'open' || (g.status === 'planned' && g.date >= day); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0]; }

  /* 023, FR-2307: תזכורות להגרלה הגדולה, שבועיים, שבוע ויום לפניה. לא בשבת ולא ביום טוב: מקדימים ליום שלפני, ובערב שבת ובערב חג שולחים בבוקר */
  function rest(day) {
    var t = new Date(day + 'T12:00:00Z'), m = {}; if (t.getUTCDay() === 6) return true;
    try { new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', timeZone: 'UTC' }).formatToParts(t).forEach(function (p) { m[p.type] = p.value; }); } catch (e) { return false; }
    return ({ Tishri: [1, 2, 10, 15, 22], Nisan: [15, 21], Sivan: [6] }[m.month] || []).indexOf(int(m.day)) >= 0;
  }
  function reminders(db) {
    var out = []; db.grands.forEach(function (g) {
      if (g.status !== 'planned' || g.remind !== '1') return;
      [14, 7, 1].forEach(function (n) {
        var at = dayPlus(g.date, -n), left, w; while (rest(at)) at = dayPlus(at, -1); left = Math.round((Date.parse(g.date) - Date.parse(at)) / 864e5); w = { 1: 'מחר', 2: 'מחרתיים', 7: 'בעוד שבוע', 14: 'בעוד שבועיים' }[left] || 'בעוד ' + left + ' ימים';
        out.push({ id: 'm_r_' + g.id + '_' + n, date: at, hour: rest(dayPlus(at, 1)) ? 10 : 18, title: 'ההגרלה הגדולה ' + w + '!', body: 'מגרילים ב-' + int(g.date.slice(8)) + '.' + int(g.date.slice(5, 7)) + '. מי שמשלים כרטיסייה עד אז מקבל עוד כרטיס להגרלה.' });
      });
    }); return out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  }
  /* מכניס לתור את מה שהגיע הזמן שלו, ומחזיר באיזו שעה היום צריך לבדוק שוב */
  function remindNow(db, c, day, hour) {
    var r = { sent: 0, later: 0 }, t = topicsOf(db); reminders(db).forEach(function (x) {
      if (x.date !== day || get(db, 'messages', x.id)) return; if (hour < x.hour) { r.later = x.hour; return; }
      put(db, c, 'messages', { id: x.id, ts: c.now, title: x.title, body: x.body, topic: t[Math.min(2, t.length - 1)], audience: 'all', families: '', status: 'queued', sent: '', by: 'תזכורת אוטומטית', ask: '' }); r.sent++;
    }); return r;
  }

  /* ---------- פעולות ---------- */
  var A = {};
  function act(name, roles, run) { A[name] = { roles: roles, run: run }; }
  /* helper: מי שקיבל קישור להחתמה בערב אחד. מותר לו רק מה שכאן, ורק בערב שלו. ADR 0010 */
  var ADM = ['admin'], STAFF = ['admin', 'helper'], SIGN = ['card.scan', 'att.mark', 'att.unmark', 'child.add', 'child.old', 'child.card', 'card.back', 'child.invite'], DRAW = ['draw.win', 'draw.void'];
  function onlyTonight(db, a, ctx) {
    var p = ctx.pass, d = a.data || {}, id = a.type === 'draw.void' ? (get(db, 'draws', d.id) || {}).session_id : d.session_id, s = id && get(db, 'sessions', id);
    if (!p || p.role !== 'sign' || (SIGN.indexOf(a.type) < 0 && !(p.draw === '1' && DRAW.indexOf(a.type) >= 0))) fail('אין הרשאה לפעולה הזאת');
    if (id && (!s || s.date !== p.day)) fail('הקישור הזה הוא לערב אחר');
    if (ctx.late && a.day !== p.day) fail('הערב כבר הסתיים');
  }

  act('session.open', ADM, function (db, d, c) {
    var day = date(d.date), id = 's_' + c.id;
    if (get(db, 'sessions', id)) return { id: id };
    var same = db.sessions.filter(function (s) { return s.status === 'open'; })[0];
    if (same) { if (same.date === day) return { id: same.id }; fail('יש ערב פתוח מתאריך ' + same.date + '. סוגרים אותו קודם'); }
    var b = d.book_id ? need(db, 'books', d.book_id) : null, sp = askedSpan(b, d);
    put(db, c, 'sessions', { id: id, date: day, book_id: d.book_id || '', topic: clean(d.topic) || spanLabel(sp.from, sp.to), status: 'open', opened: c.ts, from: sp.from, to: sp.to });
    if (b && b.next_date) put(db, c, 'books', { id: b.id, next_date: '', next_from: '', next_to: '' });
    return { id: id };
  });
  act('session.update', ADM, function (db, d, c) {
    var s = need(db, 'sessions', d.id), u = { id: s.id };
    if (d.date !== undefined) { u.date = date(d.date); if (u.date !== s.date) db.access.forEach(function (p) { if (p.role === 'sign' && live(p) && p.day === s.date) put(db, c, 'access', { id: p.id, day: u.date }); }); } /* הערב זז, והקישורים שנשלחו אליו זזים איתו */
    if (d.topic !== undefined) u.topic = clean(d.topic);
    if (d.note !== undefined) u.note = clean(d.note, 300);
    if (d.book_id !== undefined) { if (d.book_id) need(db, 'books', d.book_id); u.book_id = d.book_id; }
    if (d.from !== undefined || (u.book_id !== undefined && u.book_id !== s.book_id && s.from)) {
      var sp = askedSpan(get(db, 'books', u.book_id !== undefined ? u.book_id : s.book_id), d.from !== undefined ? d : {}), topic = u.topic !== undefined ? u.topic : s.topic;
      u.from = sp.from; u.to = sp.to; if (!topic || topic === spanLabel(s.from, s.to)) u.topic = spanLabel(sp.from, sp.to);
    }
    if (d.status !== undefined) {
      if (['open', 'closed', 'canceled'].indexOf(d.status) < 0) fail('מצב לא מוכר');
      if (d.status === 'open' && db.sessions.some(function (x) { return x.status === 'open' && x.id !== s.id; })) fail('יש כבר ערב פתוח אחר');
      u.status = d.status; if (d.status === 'closed') u.closed = c.ts;
    }
    put(db, c, 'sessions', u);
  });
  act('session.close', ADM, function (db, d, c) { need(db, 'sessions', d.id); put(db, c, 'sessions', { id: d.id, status: 'closed', closed: c.ts }); });

  act('att.mark', STAFF, function (db, d, c) {
    var s = need(db, 'sessions', d.session_id, 'הערב לא נמצא'), k = need(db, 'children', d.child_id, 'הילד לא נמצא');
    if (s.status === 'canceled') fail('הערב בוטל');
    var id = s.id + '|' + k.id, ex = get(db, 'attendance', id);
    if (ex && live(ex)) return { dup: true };
    if (k.status === 'merged') fail('הכרטיס אוחד עם ילד אחר'); if (k.status === 'erased') fail('הכרטיס מבוטל');
    if (k.status === 'inactive') put(db, c, 'children', { id: k.id, status: 'active' }); /* ילד שחזר */
    put(db, c, 'attendance', { id: id, session_id: s.id, child_id: k.id, ts: c.ts, method: clean(d.method, 12) || 'scan', by: c.by, canceled: '' });
    return {};
  });
  /* כרטיס שלא נסרק מעולם נרשם לבד כמשתתף בלי שם. המזהה נגזר מהמספר, ולכן שני מכשירים בלי קליטה יוצרים ילד אחד */
  act('card.scan', STAFF, function (db, d, c) {
    var s = need(db, 'sessions', d.session_id, 'הערב לא נמצא'), n = int(d.card), r, created = false;
    if (s.status === 'canceled') fail('הערב בוטל'); if (n < 1 || n > 9999) fail('מספר כרטיס לא תקין');
    r = childByCard(db, n); if (r.state === 'replaced') fail('כרטיס ' + n + ' הוחלף'); if (r.state === 'void') fail('כרטיס ' + n + ' מבוטל');
    if (r.state === 'free') {
      if (setting(db, 'auto_card') !== '1') fail('הכרטיס לא רשום');
      r.child = put(db, c, 'children', { id: 'k_' + n, family_id: '', first: '', last: '', sex: ED.sex, grade: '', card: String(n), opening: '0', joined: s.date, status: 'active', created: c.ts });
      put(db, c, 'cards', { id: String(n), child_id: 'k_' + n, status: 'active', issued: c.day, replaced_by: '' }); created = true;
    }
    var m = A['att.mark'].run(db, { session_id: s.id, child_id: r.child.id, method: d.method }, c) || {};
    return { child_id: r.child.id, created: created, dup: !!m.dup };
  });

  /* מאחד משתתף אחד לתוך אחר. לא מוחקים שורות: הישנות מסומנות, והסכומים מחושבים מחדש מהמקור. כל שדה שהשתנה נרשם, כדי שאפשר יהיה לבטל */
  function merge(db, c, from, to, keep) {
    if (from.id === to.id) fail('זה אותו ילד'); if ([from, to].some(function (k) { return k.status === 'merged' || k.status === 'erased'; })) fail('אחד הכרטיסים כבר אוחד או נמחק');
    var every = Math.max(1, int(setting(db, 'every'), 10)), cf = from.card, ct = to.card, card = keep === 'to' && ct || !cf ? ct : cf, drop = card === ct ? cf : ct, rec = [];
    var P = function (t, row) {
      var id = String(row[pk(t)]), ex = get(db, t, id), was = ex && Object.assign({}, ex), now = put(db, c, t, row), o = {}, w = {};
      if (was) TABLES[t].forEach(function (f) { if (was[f] !== now[f]) { o[f] = was[f]; w[f] = now[f]; } }); else ['done', 'units', 'override', 'tickets'].forEach(function (f) { if (now[f]) w[f] = now[f]; }); if (!was || Object.keys(w).length) rec.push([t, id, was ? o : null, w]);
    };
    db.attendance.filter(function (a) { return a.child_id === from.id && live(a); }).forEach(function (a) {
      var id = a.session_id + '|' + to.id, ex = get(db, 'attendance', id);
      if (!ex || !live(ex)) P('attendance', { id: id, session_id: a.session_id, child_id: to.id, ts: a.ts, method: a.method, by: a.by, canceled: '' });
      P('attendance', { id: a.id, canceled: c.ts });
    });
    ['draws', 'grand_wins', 'old_cards'].forEach(function (t) { db[t].filter(function (x) { return x.child_id === from.id; }).forEach(function (x) { P(t, { id: x.id, child_id: to.id }); }); });
    db.progress.filter(function (x) { return x.child_id === from.id && (int(x.units) || x.override || x.done); }).forEach(function (x) {
      var id = x.book_id + '|' + to.id, ex = get(db, 'progress', id) || {};
      P('progress', { id: id, book_id: x.book_id, child_id: to.id, units: String(Math.max(int(x.units), int(ex.units))), override: ex.override || x.override, by: x.by, ts: x.ts, done: pack(Object.assign(unpack(x.done), unpack(ex.done))) }); P('progress', { id: x.id, units: '0', override: '', done: '' });
    });
    db.grand_entries.filter(function (x) { return x.child_id === from.id && int(x.tickets); }).forEach(function (x) {
      var id = x.grand_id + '|' + to.id, ex = get(db, 'grand_entries', id);
      P('grand_entries', { id: id, grand_id: x.grand_id, child_id: to.id, tickets: String(int(x.tickets) + int(ex && ex.tickets)), ts: x.ts }); P('grand_entries', { id: x.id, tickets: '0' });
    });
    db.pizzas.filter(function (x) { return x.child_id === from.id && live(x); }).forEach(function (x) {
      var n = every, ex; while ((ex = get(db, 'pizzas', to.id + '|' + n)) && live(ex)) n += every;
      P('pizzas', { id: to.id + '|' + n, child_id: to.id, milestone: String(n), ts: x.ts, by: x.by, canceled: '' }); P('pizzas', { id: x.id, canceled: c.ts });
    });
    db.cards.filter(function (x) { return x.child_id === from.id; }).forEach(function (x) { P('cards', { id: x.id, child_id: to.id }); });
    db.groups.forEach(function (g) { var l = ids(g.kids); if (l.indexOf(from.id) >= 0) P('groups', { id: g.id, kids: l.map(function (x) { return x === from.id ? to.id : x; }).filter(function (x, n, a) { return a.indexOf(x) === n; }).join() }); });
    if (drop && get(db, 'cards', drop)) P('cards', { id: drop, status: 'replaced', replaced_by: card });
    var named = to.first && to.last, gr = from.grade && (!to.grade || (from.grade_on || '') > (to.grade_on || ''));
    P('children', { id: to.id, card: card, opening: String(int(to.opening) + int(from.opening)), old_in: to.old_in || from.old_in, joined: from.joined && from.joined < to.joined ? from.joined : to.joined, status: 'active',
      first: named ? to.first : from.first || to.first, last: named ? to.last : from.last || to.last, family_id: to.family_id || from.family_id, sex: to.sex || from.sex, grade: gr ? from.grade : to.grade, grade_on: gr ? from.grade_on : to.grade_on });
    P('children', { id: from.id, status: 'merged', merged_into: to.id, opening: '0', card: '' });
    put(db, c, 'merges', { id: 'mg_' + c.id, a: from.id, b: to.id, data: JSON.stringify(rec), status: 'done', ts: c.ts, by: c.by }); return 'mg_' + c.id;
  }
  act('child.merge', ADM, function (db, d, c) { return { id: merge(db, c, need(db, 'children', d.from), need(db, 'children', d.to), d.card) }; });
  /* מה נשאר בשדה אחרי ביטול. סכומים וסימונים בספר: מבטלים רק את השינוי שהאיחוד עשה. שדה אחר חוזר רק אם לא השתנה מאז */
  function before(f, cur, was, now) {
    if (f === 'done') { var o = unpack(cur), w = unpack(was), z = unpack(now); Object.keys(z).forEach(function (x) { if (!w[x]) delete o[x]; }); Object.keys(w).forEach(function (x) { if (!z[x]) o[x] = 1; }); return pack(o); }
    if (f === 'opening' || f === 'tickets') return String(Math.max(0, int(cur) - int(now) + int(was)));
    return String(cur || '') === String(now || '') ? was : cur;
  }
  act('child.unmerge', ADM, function (db, d, c) {
    var m = need(db, 'merges', d.id), a = get(db, 'children', m.a), b = get(db, 'children', m.b), l; if (m.status !== 'done') fail('האיחוד הזה כבר בוטל');
    if (!a || !b || a.status !== 'merged' || a.merged_into !== b.id || b.status === 'merged' || b.status === 'erased') fail('אי אפשר לבטל, כי הילד אוחד שוב או נמחק'); try { l = JSON.parse(m.data); } catch (e) { fail('אין פרטים לביטול'); }
    var late = db.merges.slice(db.merges.indexOf(m) + 1).filter(function (x) { return x.status === 'done' && x.b === m.b; })[0]; if (late) fail('קודם מבטלים את האיחוד המאוחר יותר של ' + kidName(b));
    l.reverse().forEach(function (r) {
      var t = r[0], cur = get(db, t, r[1]), row = {}; if (!cur) return; row[pk(t)] = r[1];
      if (!r[2]) { if (TABLES[t].indexOf('canceled') >= 0) row.canceled = c.ts; else for (var g in r[3]) row[g] = before(g, cur[g], g === 'units' ? '0' : '', r[3][g]); } else for (var f in r[3]) row[f] = before(f, cur[f], r[2][f], r[3][f]);
      put(db, c, t, row);
    });
    put(db, c, 'merges', { id: m.id, status: 'undone' });
  });
  act('dup.no', ADM, function (db, d, c) { need(db, 'children', d.a); need(db, 'children', d.b); put(db, c, 'merges', { id: 'no_' + [d.a, d.b].sort().join('_'), a: d.a, b: d.b, data: '', status: 'no', ts: c.ts, by: c.by }); });
  /* זוגות שנראים כמו אותו ילד. רק הצעה, אף פעם לא איחוד לבד */
  function dups(db) {
    var l = db.children.filter(function (k) { return k.status === 'active' && k.first && k.last; }), no = {}, seen = {}, out = []; db.merges.forEach(function (m) { if (m.status === 'no') no[[m.a, m.b].sort().join()] = 1; });
    l.forEach(function (k) { nearNames(l, k.first + ' ' + k.last).forEach(function (x) { var id = [k.id, x.id].sort().join(); if (x.id !== k.id && !seen[id] && !no[id]) { seen[id] = 1; out.push([k, x]); } }); }); return out;
  }

  /* ---------- הורים ---------- */
  function phoneTaken(db, p) { return db.families.filter(function (f) { return f.status === 'active' && p && (f.phone1 === p || f.phone2 === p); })[0]; }
  act('card.claim', ['public', 'family'], function (db, d, c) {
    var n = int(d.card), p, r, k, fam, dev = d.dev === undefined ? '' : /^[\w-]{32,64}$/.test(d.dev) ? String(d.dev) : fail(NOPE), mine = dev && phoneBy(db, dev);
    /* התשובה אבדה בדרך, והטלפון שלח שוב */ if (mine) { r = childByCard(db, n); if (c.role === 'public' && r.child && r.child.family_id === mine.family_id) return { child_id: r.child.id }; fail(NOPE); }
    p = peek(db, { card: d.card, code: d.code }); if (!p.ok) fail(NOPE);
    var first = clean(d.first, 40), keep = d.child_id && c.role === 'family' ? need(db, 'children', d.child_id) : null;
    if (keep && keep.family_id !== c.familyId) fail('אין הרשאה');
    if (!keep && !first) fail('חסר שם פרטי');
    if (c.role === 'family') fam = need(db, 'families', c.familyId);
    else {
      if (!d.consent) fail('צריך לאשר את שמירת הפרטים'); var f = d.family || {}, ph = phone(f.phone1);
      if (!clean(f.name)) fail('חסר שם משפחה'); if (f.phone1 && ph.length < 9) fail('מספר הטלפון לא תקין'); /* הטלפון והמייל הם רשות, לשחזור הכניסה בלבד */
      if (phoneTaken(db, ph)) return { known: true }; /* טלפון אינו הוכחת זהות: לא מחזירים קישור ולא מחברים */
      fam = addFamily(db, c, { name: f.name, phone1: f.phone1, email: f.email, consent: true, own: !!dev }); if (dev) addPhone(db, c, fam.id, dev, d.phone_name);
    }
    if (c.role === 'family' && db.children.filter(function (x) { return x.family_id === fam.id && x.status === 'active'; }).length >= 12 && !keep) fail('יש כבר 12 ילדים במשפחה');
    r = childByCard(db, n);
    if (keep) { if (r.child) merge(db, c, r.child, keep); else assignCard(db, c, keep, n); return { child_id: keep.id }; }
    if (r.child) k = r.child; else {
      k = put(db, c, 'children', { id: 'k_' + n, sex: ED.sex, card: String(n), opening: '0', joined: c.day, status: 'active', created: c.ts });
      put(db, c, 'cards', { id: String(n), child_id: k.id, status: 'active', issued: c.day, replaced_by: '' });
    }
    put(db, c, 'children', { id: k.id, family_id: fam.id, first: first, last: clean(d.last, 40) || fam.name });
    /* מההורה נשמרים השם, ורק אם בחר לכתוב: כיתה ובן או בת */ var u = {}; if (grade(db, d.grade)) Object.assign(u, gradeSet(db, k, d.grade, c.day)); if (sexOf(d.sex)) u.sex = sexOf(d.sex); if (Object.keys(u).length) { u.id = k.id; put(db, c, 'children', u); }
    var out = { child_id: k.id }; if (c.role === 'public' && !dev) out.token = fam.token; return out;
  });

  /* ---------- הטלפונים של המשפחה. ADR 0014 ---------- */
  /* הזמנה עובדת פעם אחת. ממשפחה: יום אחד. ממי שסורק בערב או ממנהל: שבוע, כי שולחים אותה גם בווטסאפ */
  var INVITE_MS = 864e5, GONE = 'ההזמנה כבר נוצלה או פגה. מבקשים הזמנה חדשה';
  function openInvite(db, key, now) { var i = /^[\w-]{24,64}$/.test(key || '') && db.phones.filter(function (p) { return p.key === key && p.status === 'invite'; })[0]; return i && new Date(now) - new Date(i.created) <= INVITE_MS * (i.child_id || i.group_id ? 7 : 1) ? i : null; }
  var FAR = 'הטלפון הזה כבר מחובר למשפחה אחרת. מי שלומד עם ילדים מכמה משפחות מבקש מהאחראי ״קבוצת לימוד״';
  function ids(v) { return String(v || '').split(',').filter(Boolean); }
  function kin(db, a, b) { var w = {}; kidsOf(db, a).forEach(function (x) { words(x.last).forEach(function (y) { w[y] = 1; }); }); return kidsOf(db, b).some(function (x) { return words(x.last).some(function (y) { return w[y]; }); }); }
  function kidsOf(db, fam) { return db.children.filter(function (x) { return x.family_id === fam && x.status !== 'erased' && x.status !== 'merged'; }); }
  function linkedTo(db, k) { var f = k && k.family_id && get(db, 'families', k.family_id); return f && f.status === 'active' ? f : null; }
  /* FR-2503: מחובר הוא מי שיש לו טלפון, או קישור אישי מהרשמה שאושרה. מספר שהמנהל הקליד בכרטיס הילד אינו חיבור, ולא חוסם את ההורה */
  function used(db, f) { return !!(f.token && f.consent) || db.phones.some(function (p) { return p.family_id === f.id && p.status === 'active'; }); }
  function taken(db, k) { var f = linkedTo(db, k); return f && used(db, f) ? f : null; }
  /* מי שמחזיק הזמנה פתוחה רואה את מי הוא מחבר, ולא יותר */
  function peekInvite(db, key, now) {
    var i = openInvite(db, key, now), k = i && i.child_id && get(db, 'children', i.child_id), g = i && i.group_id && get(db, 'groups', i.group_id); if (g) return g.status === 'active' ? { ok: true, group: g.name, kids: circleKids(db, g).map(function (x) { return x.name; }) } : { ok: false }; if (!i || (i.child_id ? !k || k.status !== 'active' : !linkedTo(db, i))) return { ok: false };
    if (!k) { var own = kidsOf(db, i.family_id), cs = own.length ? [] : db.groups.filter(function (x) { return x.status === 'active' && ids(x.fams).indexOf(i.family_id) >= 0; }); if (cs.length) return { ok: true, group: cs.map(function (x) { return x.name; }).join(', '), kids: [].concat.apply([], cs.map(function (x) { return circleKids(db, x).map(function (y) { return y.name; }); })) }; return { ok: true, kids: own.map(function (x) { return x.first; }).filter(Boolean) }; }
    var x = stats(db).by.get(k.id), o = { ok: true, card: k.card, first: k.first, last: k.last, stamps: x.total }; if (taken(db, k)) o.linked = true; if (girl(k)) o.girl = true;
    var m = ids(i.more).map(function (id) { return get(db, 'children', id); }).filter(function (y) { return y && y.status === 'active' && !taken(db, y); }); if (m.length) o.more = m.map(function (y) { return y.first || 'כרטיס ' + y.card; }); return o;
  }
  /* שני טלפונים של אותה משפחה התחברו בנפרד, כל אחד עם ילד אחר. ההזמנה מאחדת אותם, ואף אחד לא מאבד ילד */
  function joinFamilies(db, c, from, to) {
    /* סבא שמחובר למשפחה אחת וקיבל הזמנה של משפחה אחרת: איחוד היה מראה לכל משפחה את הילדים של השנייה */ if (kidsOf(db, from).length && kidsOf(db, to).length && used(db, get(db, 'families', from)) && used(db, get(db, 'families', to)) && !kin(db, from, to)) fail(FAR);
    var on = function (f) { return db.phones.filter(function (p) { return p.family_id === f && p.status === 'active'; }).length; }; if (kidsOf(db, from).length + kidsOf(db, to).length > 12) fail('יש כבר 12 ילדים במשפחה'); if (on(from) + on(to) > 10) fail('יש כבר 10 טלפונים מחוברים. מנתקים אחד קודם');
    var a = get(db, 'families', from), b = get(db, 'families', to), key = a.token, ph = a.phone1;
    ['children', 'phones', 'subs', 'requests', 'donations'].forEach(function (t) { db[t].forEach(function (x) { if (x.family_id === from) put(db, c, t, { id: x.id, family_id: to }); }); });
    db.groups.forEach(function (g) { var l = ids(g.fams); if (l.indexOf(from) >= 0) put(db, c, 'groups', { id: g.id, fams: l.map(function (x) { return x === from ? to : x; }).filter(function (x, n, a) { return a.indexOf(x) === n; }).join() }); });
    put(db, c, 'families', { id: from, status: 'off', token: '', phone1: '', phone2: '', email: '' }); if (!b.phone1 && ph) put(db, c, 'families', { id: to, phone1: ph });
    /* מי שנכנס עד היום עם הקישור האישי של המשפחה ממשיך להיכנס איתו. קישור של משפחה שהמנהל רק הקליד לה מספר לא נשלח לאף אחד */ if (key && a.consent) addPhone(db, c, to, key, '');
  }
  function phoneBy(db, k) { return db.phones.filter(function (p) { return p.key === k && p.status === 'active'; })[0]; }
  function addPhone(db, c, fam, dev, name) {
    if (db.phones.some(function (p) { return p.key === dev; })) fail(NOPE); if (db.phones.filter(function (p) { return p.family_id === fam && p.status === 'active'; }).length >= 10) fail('יש כבר 10 טלפונים מחוברים. מנתקים אחד קודם');
    return put(db, c, 'phones', { id: 't_' + c.id, family_id: fam, name: clean(name, 20), key: dev, status: 'active', created: c.now, by: c.role });
  }
  function dropPhone(db, c, p) { put(db, c, 'phones', { id: p.id, status: 'off', key: '' }); }
  /* FR-2204: טלפון מחובר מזמין טלפון אחר. ההזמנה היא לפעם אחת, ליום אחד, והיא לא כניסה */
  act('phone.invite', ['family'], function (db, d, c) {
    var open = db.phones.filter(function (p) { return p.family_id === c.familyId && p.status === 'invite'; }); while (open.length >= 5) dropPhone(db, c, open.shift());
    var k = c.token('inv'); put(db, c, 'phones', { id: 'i_' + c.id, family_id: c.familyId, name: '', key: k, status: 'invite', created: c.now, by: 'family' }); return { invite: k };
  });
  /* FR-2211: מי שסורק את הילד מכין הזמנה להורה שלידו. לילד יש הזמנה פתוחה אחת, והחדשה מבטלת את הקודמת. מי שקיבל קישור לערב אחד מזמין רק לילד שנסרק עכשיו ועוד לא מחובר, ולכן אינו יכול להצטרף למשפחה קיימת */
  act('child.invite', STAFF, function (db, d, c) {
    var k = need(db, 'children', d.child_id), s = db.sessions.filter(function (x) { return x.status === 'open'; })[0], a = s && get(db, 'attendance', s.id + '|' + k.id); if (k.status !== 'active') fail('הילד לא פעיל');
    if (c.role === 'helper') { if (!(a && live(a))) fail('קודם סורקים את הילד'); if (taken(db, k)) fail('הילד כבר מחובר להורה. עוד טלפון מוסיפים מהטלפון של ההורה'); }
    /* FR-2501: אותו הורה, כמה ילדים, גם בשמות משפחה שונים. רק מנהל, ורק ילדים שעוד לא מחוברים */
    var home = taken(db, k), more = c.role === 'admin' ? (d.more || []).slice(0, 10).map(String).filter(function (id, n, a) { return id !== k.id && a.indexOf(id) === n; }).filter(function (id) { var x = need(db, 'children', id), f = taken(db, x); if (x.status !== 'active') fail('הילד לא פעיל'); if (f && !(home && f.id === home.id)) fail(kidName(x) + ' כבר מחובר להורה. פותחים את הכרטיס שלו, או מוסיפים אותו לקבוצת לימוד'); return !f; }) : [];
    db.phones.forEach(function (p) { if (p.child_id === k.id && p.status === 'invite') dropPhone(db, c, p); });
    var key = c.token('inv'); put(db, c, 'phones', { id: 'i_' + c.id, family_id: '', name: '', key: key, status: 'invite', created: c.now, by: c.role, child_id: k.id, more: more.join(), tel: c.role === 'admin' ? phone(d.tel) : '' }); return { invite: key };
  });
  /* ילד שעוד לא מחובר נכנס למשפחה של הטלפון, או פותח משפחה חדשה */
  function firstLink(db, c, k, mine, d) {
    var first = k.first || clean(d.first, 40), last = k.last || clean(d.last, 40); if (!first || !last) fail('חסר שם פרטי או שם משפחה'); if (!mine && !d.consent) fail('צריך לאשר את שמירת הפרטים'); if (mine && kidsOf(db, mine).length >= 12) fail('יש כבר 12 ילדים במשפחה');
    var home = linkedTo(db, k); if (home && mine && home.id !== mine) joinFamilies(db, c, home.id, mine); else if (home && !mine) put(db, c, 'families', { id: home.id, consent: home.consent || c.ts, token: '' }); /* מעכשיו נכנסים מהטלפון, ולא בקישור */
    var to = mine || (home ? home.id : addFamily(db, c, { name: last, consent: true, own: true }).id); if (mine && !kidsOf(db, mine).length) put(db, c, 'families', { id: mine, name: last }); put(db, c, 'children', { id: k.id, family_id: to, first: first, last: last }); return to;
  }
  /* FR-2303: רישום עם הדף המודפס. FR-2304: טלפון אחד לא מחבר ילדים ממשפחות שונות. מספיקה מילה אחת משותפת בשם המשפחה */
  act('card.join', ['public'], function (db, d, c) {
    var dev = /^[\w-]{32,64}$/.test(d.dev || '') ? String(d.dev) : fail(GONE), was = phoneBy(db, dev), old = !was && db.families.filter(function (f) { return f.status === 'active' && f.token === dev; })[0], mine = was ? was.family_id : old ? old.id : '', r = regCard(db, d, c.today); if (!mine && auth(db, dev, c.today)) fail(GONE);
    /* התשובה אבדה בדרך, והטלפון שלח שוב */ if (r.why === 'linked' && mine && r.k.family_id === mine) return {}; if (r.why) fail(REG[r.why]);
    if (mine) { var has = {}, w = words(r.k.last || clean(d.last, 40)); kidsOf(db, mine).forEach(function (x) { words(x.last).forEach(function (y) { has[y] = 1; }); }); if (Object.keys(has).length && !w.some(function (y) { return has[y] || Object.keys(has).some(function (z) { return near(y, z); }); })) fail(REG.other); }
    var to = firstLink(db, c, r.k, mine, d); if (!mine) addPhone(db, c, to, dev, d.name); return {};
  });
  /* FR-2301: פותחים עד סוף יום מסוים, וזה נסגר לבד. fresh: דף חדש, והקודם מפסיק לעבוד */
  act('reg.set', ADM, function (db, d, c) {
    if (d.fresh) put(db, c, 'settings', { key: 'reg_turn', value: c.id }); if (d.until === undefined) return {};
    var u = d.until ? date(d.until) : ''; if (u && (u < c.today || u > dayPlus(c.today, 14))) fail('פותחים את הרישום לכל היותר לשבועיים'); put(db, c, 'settings', { key: 'reg_open', value: u }); return {};
  });
  /* מצטרפים עם הזמנה. מטלפון חדש, או מטלפון שכבר מחובר ומוסיף ילד. הטלפון שולח את המפתח שיצר בעצמו */
  act('phone.join', ['public'], function (db, d, c) {
    var dev = /^[\w-]{32,64}$/.test(d.dev || '') ? String(d.dev) : fail(GONE), was = phoneBy(db, dev), old = !was && db.families.filter(function (f) { return f.status === 'active' && f.token === dev; })[0], mine = was ? was.family_id : old ? old.id : '', i = openInvite(db, d.invite, c.now), k, to, who = !mine && auth(db, dev, c.today); if (who) fail(GONE); /* מפתח של מנהל או של הרשאה אינו טלפון של הורה */
    /* התשובה אבדה בדרך, והטלפון שלח שוב */ if (!i && mine && db.phones.some(function (p) { return p.key === d.invite && p.status === 'used' && p.family_id === mine; })) return {};
    if (!i) fail(GONE);
    if (i.group_id) { var g = need(db, 'groups', i.group_id), l = ids(g.fams); if (g.status !== 'active') fail(GONE); if (!mine) { mine = addFamily(db, c, { name: g.name, consent: true, own: true }).id; addPhone(db, c, mine, dev, d.name); } if (l.indexOf(mine) < 0) { if (l.length >= 6) fail('כבר יש 6 שמחזיקים את הקבוצה הזאת'); put(db, c, 'groups', { id: g.id, fams: l.concat(mine).join() }); } put(db, c, 'phones', { id: i.id, status: 'used', family_id: mine }); return {}; }
    k = i.child_id && get(db, 'children', i.child_id); if (i.child_id && (!k || k.status !== 'active')) fail(GONE);
    to = k ? taken(db, k) : linkedTo(db, i); if (!k && !to) fail(GONE); to = to ? to.id : '';
    if (!to) to = firstLink(db, c, k, mine, d); else if (mine && mine !== to) joinFamilies(db, c, mine, to);
    ids(i.more).forEach(function (id) { var x = get(db, 'children', id); var h = linkedTo(db, x); if (!x || x.status !== 'active' || x.family_id === to || taken(db, x)) return; if (h) return joinFamilies(db, c, h.id, to); if (kidsOf(db, to).length >= 12) fail('יש כבר 12 ילדים במשפחה'); put(db, c, 'children', { id: id, family_id: to }); });
    if (!mine) addPhone(db, c, to, dev, d.name); var tel = i.tel; put(db, c, 'phones', { id: i.id, status: 'used', family_id: to, tel: '' });
    /* FR-2603: המספר שהמנהל שלח אליו נשמר במשפחה, כדי שילד נוסף יצורף לפיו. מספר שכבר שמור אצל הורה אחר לא עוצר את החיבור */
    if (tel && !get(db, 'families', to).phone1 && !db.families.some(function (f) { return f.id !== to && f.status === 'active' && f.phone1 === tel && used(db, f); })) setTel(db, c, get(db, 'families', to), tel); return {};
  });
  /* מספר טלפון הוא הורה אחד. משפחה שרק הוקלד לה אותו מספר נכנסת למשפחה המחוברת */
  function setTel(db, c, f, tel) {
    var o = tel && db.families.filter(function (x) { return x.id !== f.id && x.status === 'active' && x.phone1 === tel; })[0];
    if (o && used(db, o) && used(db, f)) fail('המספר הזה שמור אצל הורה אחר שמחובר'); if (o && used(db, o)) { put(db, c, 'families', { id: f.id, phone1: '' }); return joinFamilies(db, c, f.id, o.id); }
    if (o) joinFamilies(db, c, o.id, f.id); put(db, c, 'families', { id: f.id, phone1: tel });
  }
  /* 026, FR-2601: המנהל מצרף ילד להורה שכבר מחובר. מיד, בלי שההורה עושה משהו. ADR 0021 */
  act('family.add', ADM, function (db, d, c) {
    var f = need(db, 'families', d.id), l = (d.kids || []).slice(0, 12).map(String).filter(function (id, n, a) { var k = need(db, 'children', id); if (k.status !== 'active') fail('הילד לא פעיל'); if (k.family_id !== f.id && taken(db, k)) fail(kidName(k) + ' כבר מחובר להורה אחר. קודם מנתקים אותו שם'); return k.family_id !== f.id && a.indexOf(id) === n; });
    if (f.status !== 'active' || !used(db, f)) fail('ההורה הזה לא מחובר. שולחים לו הזמנה'); if (kidsOf(db, f.id).length + l.length > 12) fail('יש כבר 12 ילדים במשפחה'); var tel = phone(d.phone1); if (tel && db.families.some(function (x) { return x.id !== f.id && x.status === 'active' && x.phone1 === tel && used(db, x); })) fail('המספר הזה שמור אצל הורה אחר שמחובר');
    if (l.length && !kidsOf(db, f.id).length && get(db, 'children', l[0]).last) put(db, c, 'families', { id: f.id, name: get(db, 'children', l[0]).last });
    l.forEach(function (id) { var k = get(db, 'children', id), h = linkedTo(db, k); if (k.family_id === f.id) return; if (h) joinFamilies(db, c, h.id, f.id); else put(db, c, 'children', { id: id, family_id: f.id }); });
    if (tel) setTel(db, c, get(db, 'families', f.id), tel); return { n: l.length };
  });
  /* ילד אחד יוצא מהדף של ההורה. שאר הילדים והטלפונים נשארים. הקוד הקבוע שלו מתחלף, כמו בניתוק מלא */
  act('family.out', ADM, function (db, d, c) { var k = need(db, 'children', d.child_id); if (!k.family_id) fail('אף הורה לא מחובר'); put(db, c, 'children', { id: k.id, family_id: '' }); if (get(db, 'cards', int(k.card))) put(db, c, 'cards', { id: String(int(k.card)), turn: c.id }); });
  /* 025: קבוצת לימוד. מי שלומד עם ילדים ממשפחות אחרות מחזיק את הברקוד ואת השם שלהם, ושום דבר אחר. הילדים נשארים במשפחה שלהם. ADR 0020 */
  function circleKids(db, g) { return ids(g.kids).map(function (id) { return get(db, 'children', id); }).filter(function (k) { return k && k.status === 'active'; }).map(function (k) { return { card: k.card, name: kidName(k) }; }).sort(function (a, b) { return a.card - b.card; }); }
  /* מי שהחזיק רק קבוצה ולא נשאר לו כלום מתנתק לגמרי */
  function leaveGroup(db, c, g, f) {
    put(db, c, 'groups', { id: g.id, fams: ids(g.fams).filter(function (x) { return x !== f; }).join() }); if (kidsOf(db, f).length || db.groups.some(function (x) { return x.status === 'active' && ids(x.fams).indexOf(f) >= 0; })) return;
    db.phones.forEach(function (p) { if (p.family_id === f && p.status !== 'off') dropPhone(db, c, p); }); db.subs.forEach(function (s) { if (s.family_id === f && s.status === 'active') put(db, c, 'subs', { id: s.id, status: 'off', endpoint: '' }); }); put(db, c, 'families', { id: f, status: 'off', token: '', phone1: '', phone2: '', email: '' });
  }
  act('group.save', ADM, function (db, d, c) {
    var g = d.id ? need(db, 'groups', d.id) : null, name = clean(d.name, 40), l = (d.kids || []).map(String).filter(function (x, n, a) { return a.indexOf(x) === n; }); if (!name) fail('חסר שם לקבוצה'); if (!l.length) fail('בוחרים לפחות ילד אחד'); if (l.length > 25) fail('עד 25 ילדים בקבוצה'); if (g && g.status !== 'active') fail('הקבוצה נסגרה');
    l.forEach(function (id) { if (need(db, 'children', id).status !== 'active' && !(g && ids(g.kids).indexOf(id) >= 0)) fail('הילד לא פעיל'); }); return { id: put(db, c, 'groups', { id: g ? g.id : 'gr_' + c.id, name: name, kids: l.join(), fams: g ? g.fams : '', status: 'active', created: g ? g.created : c.ts, by: g ? g.by : c.by }).id };
  });
  act('group.invite', ADM, function (db, d, c) {
    var g = need(db, 'groups', d.id), open; if (g.status !== 'active') fail('הקבוצה נסגרה'); open = db.phones.filter(function (p) { return p.group_id === g.id && p.status === 'invite'; }); while (open.length >= 5) dropPhone(db, c, open.shift());
    var key = c.token('inv'); put(db, c, 'phones', { id: 'i_' + c.id, family_id: '', name: '', key: key, status: 'invite', created: c.now, by: c.role, group_id: g.id }); return { invite: key };
  });
  act('group.out', ADM, function (db, d, c) { var g = need(db, 'groups', d.id); if (ids(g.fams).indexOf(d.family_id) >= 0) leaveGroup(db, c, g, d.family_id); });
  act('group.off', ADM, function (db, d, c) { var g = need(db, 'groups', d.id); put(db, c, 'groups', { id: g.id, status: 'off' }); db.phones.forEach(function (p) { if (p.group_id === g.id && p.status === 'invite') dropPhone(db, c, p); }); ids(g.fams).forEach(function (f) { leaveGroup(db, c, g, f); }); });
  /* הורה רואה מי מחזיק את הברקוד של הילד שלו, ומוציא אותו מהקבוצה בלי לבקש */
  act('group.leave', ['family'], function (db, d, c) { var g = need(db, 'groups', d.id), k = need(db, 'children', d.child_id); if (k.family_id !== c.familyId) fail('אין הרשאה'); put(db, c, 'groups', { id: g.id, kids: ids(g.kids).filter(function (x) { return x !== k.id; }).join() }); });
  /* FR-2205: ניתוק טלפון אחד. הורה מנתק רק במשפחה שלו */
  act('phone.off', ['family', 'admin'], function (db, d, c) { var p = need(db, 'phones', d.id); if (c.role === 'family' && p.family_id !== c.familyId) fail('אין הרשאה'); if (p.status !== 'off') dropPhone(db, c, p); });
  /* FR-2206: ניתוק מלא. כל הטלפונים, ההזמנות וההתראות של המשפחה נסגרים, והכרטיסים של כל הילדים שלה פתוחים כמו בפעם הראשונה. החתימות לא משתנות */
  act('family.unlink', ADM, function (db, d, c) {
    var k = need(db, 'children', d.child_id), f = k.family_id && get(db, 'families', k.family_id), cards = []; if (!f) fail('אף הורה לא מחובר');
    db.phones.forEach(function (p) { if (p.family_id === f.id && p.status !== 'off') dropPhone(db, c, p); });
    db.subs.forEach(function (s) { if (s.family_id === f.id && s.status === 'active') put(db, c, 'subs', { id: s.id, status: 'off', endpoint: '' }); });
    db.requests.forEach(function (r) { if (r.family_id === f.id && (r.status === 'open' || r.status === 'mail')) put(db, c, 'requests', { id: r.id, status: 'declined', handled: c.ts, by: c.by }); });
    db.children.forEach(function (x) { if (x.family_id === f.id) { put(db, c, 'children', { id: x.id, family_id: '' }); if (x.status === 'active' || x.status === 'inactive') cards.push(x.card); } });
    /* ההודעה עם הקוד הקבוע אולי נמצאת בטלפון שאבד. לכן הוא מתחלף */ cards.forEach(function (n) { if (get(db, 'cards', int(n))) put(db, c, 'cards', { id: String(int(n)), turn: c.id }); });
    db.groups.forEach(function (g) { var l = ids(g.fams); if (l.indexOf(f.id) >= 0) put(db, c, 'groups', { id: g.id, fams: l.filter(function (x) { return x !== f.id; }).join() }); });
    put(db, c, 'families', { id: f.id, status: 'off', token: '', phone1: '', phone2: '', email: '' }); return { cards: cards };
  });
  /* כניסה ממכשיר נוסף: מספר, קוד מהספח, והטלפון שנרשם. שלושתם ביחד */
  act('card.login', ['public'], function (db, d, c) {
    var r = codeOk(db, d.card, d.code) && childByCard(db, int(d.card)), f = r && r.state === 'ok' && r.child && r.child.family_id && get(db, 'families', r.child.family_id), p = phone(d.phone), row = get(db, 'cards', int(d.card));
    /* קוד שמנהל הכין ושלח בעצמו מספיק לבדו, כדי שההורה יקליד דבר אחד. קוד מספח מודפס, שאפשר למצוא, דורש גם את הטלפון שנרשם. FR-2209 */ if (!f || f.status !== 'active' || (f.phone1 && f.phone1 !== p && !(row && row.turn))) fail('הפרטים לא תואמים. בודקים את המספר ואת הקוד, ואם רשמתם טלפון, גם אותו');
    if (d.dev === undefined) return f.token ? { token: f.token } : fail(NOPE); if (!/^[\w-]{32,64}$/.test(d.dev)) fail(NOPE); var w = phoneBy(db, d.dev); if (w && w.family_id !== f.id) dropPhone(db, c, w); if (!w || w.family_id !== f.id) addPhone(db, c, f.id, String(d.dev), d.phone_name); return {};
  });
  /* איבדו את הטלפון: מי שרשם טלפון ומייל מקבל למייל הזמנה חדשה. בלי מייל לא נפתחת בקשה, כי אף אחד לא מחכה למנהל. FR-2207
     התשובה תמיד אותו דבר, כדי לא לגלות אילו טלפונים רשומים */
  act('family.recover', ['public'], function (db, d, c) {
    var f = phone(d.phone).length >= 9 && phoneTaken(db, phone(d.phone)); if (!f || !f.email) return {};
    if (!db.requests.some(function (r) { return r.type === 'resend' && r.family_id === f.id && (r.status === 'open' || r.status === 'mail'); }))
      put(db, c, 'requests', { id: 'q_' + c.id, type: 'resend', family_id: f.id, child_id: '', payload: '{}', status: 'mail', ts: c.ts });
    return {};
  });
  /* FR-717: ההורה שכח את הקוד או איבד את הספח. המזהה של הפעולה הוא האיפוס, ולכן שליחה חוזרת נותנת אותו קוד. מי שכבר מחובר נשאר מחובר */
  act('card.reset', ADM, function (db, d, c) {
    var n = int(d.card), r = childByCard(db, n); if (r.state !== 'ok' || ['active', 'inactive'].indexOf(r.child.status) < 0) fail('הכרטיס לא פעיל'); if (!setting(db, 'key_claim')) fail('אין קודים במערכת הזאת');
    put(db, c, 'cards', { id: String(n), turn: c.id }); return { card: n };
  });
  act('family.email', ['family'], function (db, d, c) { put(db, c, 'families', { id: c.familyId, email: email(d.email) }); });
  act('child.rename', ['family'], function (db, d, c) {
    var k = need(db, 'children', d.id); if (k.family_id !== c.familyId || k.status === 'merged' || k.status === 'erased') fail('אין הרשאה');
    var u = { id: k.id, first: clean(d.first, 40) || fail('חסר שם פרטי') };
    if (d.last !== undefined) u.last = clean(d.last, 40) || fail('חסר שם משפחה');
    put(db, c, 'children', u);
  });

  /* ---------- הודעות והתראות. ההתראה עצמה ריקה, והתוכן נמשך מהשרת, כדי ששום פרט לא יעבור דרך גוגל או אפל ---------- */
  function topicsOf(db) { return setting(db, 'topics').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
  function audience(db, who, st, day) {
    /* מחזיר את המשפחות לפי הקבוצה שנבחרה. אין קבוצה לפי מי הגיע ומי לא */
    st = st || stats(db); var m = /^grade:(.+)$/.exec(who || ''), one = /^fam:(.+)$/.exec(who || ''), out = {}; if (one) return db.families.some(function (f) { return f.id === one[1] && f.status === 'active'; }) ? [one[1]] : []; /* משפחה אחת. FR-026 */
    db.children.forEach(function (k) { if (k.status === 'active' && k.family_id && (who === 'all' || (who === 'reward' && st.by.get(k.id).owed > 0) || (m && gradeOf(k, day) === m[1]))) out[k.family_id] = 1; });
    return Object.keys(out);
  }
  function inbox(db, famId) {
    return db.messages.filter(function (m) { return m.status !== 'canceled' && (m.audience === 'all' || (',' + m.families + ',').indexOf(',' + famId + ',') >= 0); })
      .sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).slice(0, 12).map(function (m) { return pick(m, ['id', 'ts', 'title', 'body', 'topic', 'ask']); });
  }
  /* מה להציג בהתראה: רק נושאים שהמכשיר הזה בחר, מאז שנרשם וב-12 השעות שבהן התראה עוד יכולה להגיע. המכשיר מדלג על מה שכבר הציג */
  function pushed(db, famId, endpoint, now) {
    var l = inbox(db, famId), s = endpoint && db.subs.filter(function (x) { return x.family_id === famId && x.status === 'active' && x.endpoint === endpoint; })[0]; if (!s) return l.slice(0, 1);
    var from = Math.max(new Date(s.ts) - 9e5, new Date(now) - 432e5); /* רבע שעה מרווח, כי שעון של טלפון יכול לזוז */
    return l.filter(function (m) { return (',' + s.topics + ',').indexOf(',' + m.topic + ',') >= 0 && new Date(m.ts) >= from; }).slice(0, 3);
  }
  act('message.send', ADM, function (db, d, c) {
    var id = 'm_' + c.id; if (get(db, 'messages', id)) return { id: id };
    var title = clean(d.title, 60) || fail('חסרה כותרת'), who = String(d.audience || 'all'), topic = clean(d.topic, 40), f = audience(db, who, null, c.day);
    if (topicsOf(db).indexOf(topic) < 0) fail('בוחרים נושא'); if (!f.length) fail('אין משפחות בקבוצה הזאת');
    put(db, c, 'messages', { id: id, ts: c.ts, title: title, body: clean(d.body, 300), topic: topic, audience: who, families: who === 'all' ? '' : f.join(','), status: 'queued', sent: '', by: c.by, ask: d.ask === '1' && setting(db, 'donate_on') === '1' ? '1' : '' });
    return { id: id, families: f.length };
  });
  act('message.cancel', ADM, function (db, d, c) { need(db, 'messages', d.id); put(db, c, 'messages', { id: d.id, status: 'canceled' }); });
  /* רק שירותי ההתראות של הדפדפנים, כדי שהשרת לא ישלח בקשות לכתובת שמישהו שתל */
  var PUSH = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w-]+\.notify\.windows\.com)\/[\w\-.~:\/?#\[\]@!$&'()*+,;=%]{10,900}$/;
  act('push.on', ['family'], function (db, d, c) {
    var e = String(d.endpoint || ''); if (!PUSH.test(e)) fail('הדפדפן הזה לא נתמך להתראות');
    var id = 'p_' + claimCode(e, 1) + claimCode(e, 2) + claimCode(e, 3), all = topicsOf(db), t = (d.topics || all).filter(function (x) { return all.indexOf(x) >= 0; });
    if (!get(db, 'subs', id) && db.subs.filter(function (s) { return s.family_id === c.familyId && s.status === 'active'; }).length >= 8) fail('יש כבר 8 מכשירים');
    put(db, c, 'subs', { id: id, family_id: c.familyId, endpoint: e, topics: t.join(','), status: 'active', ts: c.now }); return { id: id };
  });
  act('push.off', ['family'], function (db, d, c) { var s = need(db, 'subs', d.id); if (s.family_id !== c.familyId) fail('אין הרשאה'); put(db, c, 'subs', { id: s.id, status: 'off', endpoint: '' }); });

  act('att.unmark', STAFF, function (db, d, c) {
    var id = d.session_id + '|' + d.child_id; if (!get(db, 'attendance', id)) return;
    put(db, c, 'attendance', { id: id, canceled: c.ts });
  });

  function addFamily(db, c, f, i) {
    var p1 = phone(f.phone1), name = clean(f.name);
    var ex = db.families.filter(function (x) { return x.status !== 'erased' && (p1 && x.phone1 === p1); })[0];
    if (ex) return ex;
    if (!name) fail('חסר שם משפחה');
    return put(db, c, 'families', { id: 'f_' + c.id + (i ? '_' + i : ''), name: name, phone1: p1,
      token: f.own ? '' : c.token('f' + (i || '')), status: 'active', consent: f.consent ? c.ts : '', note: '', created: c.ts, email: email(f.email) });
  }
  function grade(db, g) { g = clean(g, 14).replace(/^כיתה\s*/, '').replace(/['׳"״\d\s]+$/, '').replace(/['׳"״]/g, ''); if (/^גן( |$)/.test(g)) g = 'גן'; return SCALE.concat(setting(db, 'grades').split(',')).indexOf(g) >= 0 ? g : ''; }
  /* מה לשמור כשמישהו בחר כיתה. בחירה במה שכבר מוצג לא מזיזה את התאריך */
  function gradeSet(db, k, g, day) { g = grade(db, g); return k && gradeOf(k, day) === g ? {} : { grade: g, grade_on: g ? day : '' }; }
  function addChild(db, c, d, fam, i) {
    var first = clean(d.first, 40), last = clean(d.last, 40) || (fam ? fam.name : '');
    if (!first) fail('חסר שם פרטי'); if (!last) fail('חסר שם משפחה');
    var id = 'c_' + c.id + (i ? '_' + i : '');
    if (get(db, 'children', id)) return get(db, 'children', id);
    var k = put(db, c, 'children', { id: id, family_id: fam ? fam.id : '', first: first, last: last, sex: d.sex === undefined ? ED.sex : sexOf(d.sex), grade: grade(db, d.grade), grade_on: grade(db, d.grade) ? (isDate(d.grade_on) ? d.grade_on : c.day) : '',
      opening: String(Math.max(0, Math.min(9999, int(d.opening)))), old_in: int(d.opening) > 0 ? c.day : '', joined: isDate(d.joined) ? d.joined : c.day, status: 'active', created: c.ts });
    assignCard(db, c, k, d.card);
    return k;
  }
  act('child.add', STAFF, function (db, d, c) {
    var was = get(db, 'children', 'c_' + c.id); if (was) return { id: was.id, card: was.card };
    /* FR-022: שני אנשים רשמו את אותו ילד על אותו כרטיס, או שהכרטיס כבר נסרק בלי שם בטלפון אחר. זה אותו ילד, ולא נוצר שני */
    var on = int(d.card) ? childByCard(db, int(d.card)) : null, o = on && on.state === 'ok' ? on.child : null;
    if (o && ((!o.first && !o.last) || sameName(o.first + ' ' + o.last, d.first + ' ' + d.last))) {
      var g = grade(db, d.grade), u = { id: o.id }; if (!o.first) u.first = clean(d.first, 40) || fail('חסר שם פרטי'); if (!o.last) u.last = clean(d.last, 40) || fail('חסר שם משפחה'); if (d.sex !== undefined && !o.first) u.sex = sexOf(d.sex); if (g && !o.grade) { u.grade = g; u.grade_on = c.day; } if (int(d.opening) > 0 && !o.old_in) { u.opening = String(Math.min(9999, int(d.opening))); u.old_in = c.day; }
      if (!o.family_id && d.family && d.family.phone1) u.family_id = addFamily(db, c, d.family).id; put(db, c, 'children', u);
      if (d.session_id) A['att.mark'].run(db, { session_id: d.session_id, child_id: o.id, method: 'new' }, c); c.alias = c.alias || {}; c.alias['c_' + c.id] = o.id; return { id: o.id, card: o.card, same: true };
    }
    var fam = d.family_id ? need(db, 'families', d.family_id) : (d.family && (d.family.phone1 || d.family.name)) ? addFamily(db, c, d.family) : null;
    var k = addChild(db, c, d, fam);
    if (d.session_id) A['att.mark'].run(db, { session_id: d.session_id, child_id: k.id, method: 'new' }, c);
    return { id: k.id, card: k.card };
  });
  act('child.import', ADM, function (db, d, c) {
    var rows = (d.rows || []).slice(0, 400), added = 0, skipped = [];
    rows.forEach(function (r, i) {
      var first = clean(r.first, 40), last = clean(r.last, 40);
      if (!first || !last) { skipped.push((first + ' ' + last).trim() || 'שורה ' + (i + 1)); return; }
      var p = phone(r.phone1);
      var dup = db.children.some(function (k) { return k.status !== 'erased' && k.first === first && k.last === last && gradeOf(k, c.day) === grade(db, r.grade); });
      if (dup) { skipped.push(first + ' ' + last); return; }
      var fam = p ? addFamily(db, c, { name: last, phone1: p }, i + 1) : null;
      addChild(db, c, r, fam, i + 1); added++;
    });
    return { added: added, skipped: skipped };
  });
  act('child.update', ADM, function (db, d, c) {
    var k = need(db, 'children', d.id), u = { id: k.id };
    if (d.first !== undefined) u.first = clean(d.first, 40) || fail('חסר שם פרטי');
    if (d.last !== undefined) u.last = clean(d.last, 40) || fail('חסר שם משפחה');
    if (d.grade !== undefined) Object.assign(u, gradeSet(db, k, d.grade, c.day)); if (d.sex !== undefined) u.sex = sexOf(d.sex);
    if (d.opening !== undefined) { u.opening = String(Math.max(0, int(d.opening))); if (u.opening !== String(int(k.opening))) u.old_in = c.day; }
    if (d.status !== undefined && ['active', 'inactive'].indexOf(d.status) >= 0) u.status = d.status;
    if (d.family_id !== undefined) { if (d.family_id) need(db, 'families', d.family_id); u.family_id = d.family_id; }
    if (d.family) u.family_id = addFamily(db, c, d.family).id;
    put(db, c, 'children', u);
  });
  /* מעבר מנייר. ממלאים כמה חתימות יש על הכרטיסייה הפתוחה: ההזנה מחליפה את הקודמת ולא מוסיפה עליה, כדי שטעות תתוקן בהקלדה חוזרת */
  function setSack(db, c, k, v) {
    var f = Number(v), cut = oldCut(db), l = db.old_cards.filter(function (o) { return o.child_id === k.id && live(o) && o.date > cut; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (f !== Math.floor(f) || f < 0 || f > 20) fail('מספר הכרטיסיות לא הגיוני');
    l.slice(f).forEach(function (o) { put(db, c, 'old_cards', { id: o.id, canceled: c.ts }); });
    for (var i = l.length; i < f; i++) put(db, c, 'old_cards', { id: 'o_' + c.id + '_' + i, child_id: k.id, date: c.day, src: 'hand', ts: c.ts, canceled: '' });
  }
  /* תיקון ביד של המנהל: חתימות בלי תאריך, וכרטיסיות בסל */
  act('child.fix', ADM, function (db, d, c) {
    var k = need(db, 'children', d.id), n = Number(d.opening); if (d.opening === undefined && d.full === undefined) fail('אין מה לתקן');
    if (d.opening !== undefined && (d.opening === '' || n !== Math.floor(n) || n < 0 || n > 9999)) fail('מספר החתימות לא תקין'); if (d.full !== undefined) setSack(db, c, k, d.full);
    if (d.opening !== undefined) put(db, c, 'children', { id: k.id, opening: String(n), old_in: k.old_in || c.day });
  });
  act('child.old', STAFF, function (db, d, c) {
    var k = need(db, 'children', d.id), every = Math.max(1, int(setting(db, 'every'), 10)), n = Number(d.stamps); if (k.status === 'merged' || k.status === 'erased') fail('הכרטיס הזה כבר לא פעיל');
    if (d.undo) { put(db, c, 'children', { id: k.id, opening: '0', old_in: '' }); return; }
    if (d.stamps === '' || d.stamps == null || n !== Math.floor(n) || n < 0 || n > every) fail('על כרטיסייה יש בין 0 ל-' + every + ' חתימות');
    var u = { id: k.id, opening: String(n), old_in: c.day }; if (d.first !== undefined || d.last !== undefined) { if (k.first && k.last) fail('לילד הזה כבר יש שם. משנים אותו בעריכה'); u.first = clean(d.first, 40) || fail('חסר שם פרטי'); u.last = clean(d.last, 40) || fail('חסר שם משפחה'); }
    if (d.full !== undefined) {
      if (c.role !== 'admin') fail('רק המנהל מתקן כרטיסיות מלאות'); setSack(db, c, k, d.full);
    }
    put(db, c, 'children', u);
  });
  /* הכיתה שנכתבה ליד השובר, נכון לתאריך שלו. הרשומה החדשה ביותר קובעת */
  function gradeFrom(db, c, o) { var k = get(db, 'children', o.child_id), g = grade(db, o.grade); if (k && g && isDate(o.date) && (!k.grade || (k.grade_on || '') < o.date)) put(db, c, 'children', { id: k.id, grade: g, grade_on: o.date }); }
  /* רשימת השוברים ותאריכי ההגרלות מלפני המערכת. המזהה הוא מספר השובר והתאריך, ולכן קליטה חוזרת לא מכפילה, ומה שסולק ביד לא חוזר */
  act('old.import', ADM, function (db, d, c) {
    var out = { added: 0, skipped: 0, open: 0, grands: 0 }, rows = (d.rows || []).slice(0, 2000);
    rows.forEach(function (r) { if (!/^[\w-]{1,30}$/.test(r.ref || '')) fail('חסר מזהה לשורה ברשימה'); if (r.child_id) need(db, 'children', r.child_id); else if (!clean(r.name, 60)) fail('שורה בלי ילד ובלי שם'); if (r.date && !isDate(r.date)) fail('תאריך לא תקין ברשימה'); });
    (d.grands || []).slice(0, 60).forEach(function (g) { var day = date(g), id = 'g_old_' + day; if (get(db, 'grands', id) || db.grands.some(function (x) { return x.date === day && x.status !== 'canceled'; })) return; put(db, c, 'grands', { id: id, date: day, prizes: '', status: 'done', opened: '', closed: '', by: c.by }); out.grands++; });
    rows.forEach(function (r) {
      var id = 'v_' + r.ref, ex = get(db, 'old_cards', id), o; if (ex && (!live(ex) || ex.child_id || !r.child_id)) return void out.skipped++;
      o = put(db, c, 'old_cards', { id: id, child_id: r.child_id || '', date: r.date || '', src: 'voucher', ts: c.ts, canceled: '', name: clean(r.name, 60), no: clean(r.no, 8), grade: grade(db, r.grade) }); out.added++; if (o.child_id) gradeFrom(db, c, o); else out.open++;
    });
    return out;
  });
  /* שיוך שובר לילד. same: גם שאר השוברים הממתינים עם אותו שם מלא */
  act('old.assign', ADM, function (db, d, c) {
    var o = need(db, 'old_cards', d.id), k, l = [o]; if (o.src !== 'voucher') fail('זה לא שובר מהרשימה');
    if (d.undo) { put(db, c, 'old_cards', { id: o.id, child_id: '', canceled: '' }); return { n: 1 }; }
    if (d.drop) { put(db, c, 'old_cards', { id: o.id, child_id: '', canceled: c.ts }); return { n: 1 }; }
    k = need(db, 'children', d.child_id); if (k.status === 'merged' || k.status === 'erased') fail('הכרטיס הזה כבר לא פעיל');
    if (d.same && words(o.name).length > 1) l = l.concat(db.old_cards.filter(function (x) { return x.id !== o.id && live(x) && !x.child_id && sameName(x.name, o.name); }));
    l.forEach(function (x) { gradeFrom(db, c, put(db, c, 'old_cards', { id: x.id, child_id: k.id, canceled: '' })); }); return { n: l.length };
  });
  /* FR-215: כרטיס במקום זה שאבד. פנייה פתוחה של ההורה על אותו כרטיס נסגרת */
  act('child.card', STAFF, function (db, d, c) {
    var k = need(db, 'children', d.id), n = assignCard(db, c, k, d.card);
    db.requests.filter(function (r) { return r.type === 'lost' && r.status === 'open' && r.child_id === k.id; }).forEach(function (r) { put(db, c, 'requests', { id: r.id, status: 'approved', handled: c.ts, by: c.by }); });
    return { card: n };
  });
  /* FR-217: הכרטיס ניתן לילד הלא נכון. באותו יום בלבד: הישן שלו חוזר לעבוד, והחדש חוזר לערימה כאילו לא ניתן */
  act('card.back', STAFF, function (db, d, c) {
    var n = int(d.card), r = childByCard(db, n), old = r.state === 'ok' && String(r.child.card) === String(n) && r.card.issued === c.day && db.cards.filter(function (x) { return x.status === 'replaced' && String(x.replaced_by) === String(n) && x.child_id === r.child.id; })[0];
    if (!old) fail('אי אפשר לבטל את ההחלפה הזאת');
    put(db, c, 'cards', { id: String(old.id), status: 'active', replaced_by: '' }); put(db, c, 'children', { id: r.child.id, card: String(old.id) });
    put(db, c, 'cards', { id: String(n), child_id: '', status: 'free', issued: '', replaced_by: '', turn: '' }); return { card: int(old.id) };
  });
  act('child.erase', ADM, function (db, d, c) {
    /* מחיקת פרטים אישיים לבקשת הורה. הנוכחות נשארת כמספר בלי שם */
    var k = need(db, 'children', d.id), f = k.family_id, k0 = { first: k.first, last: k.last };
    var ids_ = {}, queue = [k.id], cur; while ((cur = queue.pop())) { ids_[cur] = 1; db.children.forEach(function (x) { if (x.merged_into === cur && !ids_[x.id]) queue.push(x.id); }); } /* גם מי שאוחד לתוכו, בשרשרת */
    Object.keys(ids_).forEach(function (id) { put(db, c, 'children', { id: id, first: 'נמחק', last: '', food_note: '', note: '', family_id: '' }); });
    var was = k0.first + ' ' + k0.last; db.old_cards.forEach(function (o) { if (ids_[o.child_id]) put(db, c, 'old_cards', { id: o.id, name: '' }); else if (!o.child_id && sameName(o.name, was)) put(db, c, 'old_cards', { id: o.id, name: '', canceled: o.canceled || c.ts }); });
    db.merges.forEach(function (m) { if (ids_[m.a] || ids_[m.b]) put(db, c, 'merges', { id: m.id, data: '' }); });
    put(db, c, 'children', { id: k.id, status: 'erased' }); db.groups.forEach(function (g) { var l = ids(g.kids); if (l.some(function (x) { return ids_[x]; })) put(db, c, 'groups', { id: g.id, kids: l.filter(function (x) { return !ids_[x]; }).join() }); });
    db.requests.forEach(function (r) { if (ids_[r.child_id]) put(db, c, 'requests', { id: r.id, payload: '{}', status: r.status === 'open' ? 'declined' : r.status }); });
    if (f && !db.children.some(function (x) { return x.family_id === f; })) {
      var fam = get(db, 'families', f), tel = [fam.phone1, fam.phone2].filter(Boolean);
      db.requests.forEach(function (r) { if (r.type === 'join' && r.status === 'open') { var q = {}; try { q = JSON.parse(r.payload).family || {}; } catch (e) { } if (tel.indexOf(q.phone1) >= 0 || (q.phone2 && tel.indexOf(q.phone2) >= 0)) put(db, c, 'requests', { id: r.id, payload: '{}', status: 'declined' }); } });
      put(db, c, 'families', { id: f, name: 'נמחק', parent1: '', phone1: '', parent2: '', phone2: '', note: '', token: '', email: '', status: 'erased' });
      db.requests.forEach(function (r) { if (r.family_id === f) put(db, c, 'requests', { id: r.id, payload: '{}' }); });
      db.donations.forEach(function (r) { if (r.family_id === f) put(db, c, 'donations', { id: r.id, name: 'נמחק', note: '' }); });
      db.phones.forEach(function (p) { if (p.family_id === f && p.status !== 'off') dropPhone(db, c, p); }); db.subs.forEach(function (s) { if (s.family_id === f) put(db, c, 'subs', { id: s.id, status: 'off', endpoint: '' }); });
    }
  });
  act('child.sexes', ADM, function (db, d, c) { var n = 0; ['m', 'f'].forEach(function (x) { (d[x] || []).slice(0, 400).forEach(function (id) { need(db, 'children', id); put(db, c, 'children', { id: id, sex: x }); n++; }); }); return { n: n }; });
  act('family.update', ADM, function (db, d, c) {
    var f = need(db, 'families', d.id), u = { id: f.id };
    if (d.name !== undefined) u.name = clean(d.name); if (d.rotate) u.token = c.token('r');
    put(db, c, 'families', u); if (d.phone1 !== undefined) setTel(db, c, get(db, 'families', f.id), phone(d.phone1));
  });

  act('book.save', ADM, function (db, d, c) {
    var ex = d.id ? need(db, 'books', d.id) : {}, was = function (k) { return d[k] !== undefined ? d[k] : ex[k]; };
    var x = { plan: was('plan') || '', first: String(int(was('first')) || ''), pos: was('pos') || '', pace: '', day: '' }, p = plan(x); if (!p) x = { plan: '', first: '', pos: '', pace: '', day: '' };
    else { if (x.pos && p.at[x.pos] === undefined) fail('ההלכה שממנה מתחילים לא נמצאת בכרך'); x.pace = String(Math.max(1, Math.min(20, int(was('pace'), 4)))); x.day = String(Math.max(0, Math.min(6, int(was('day'), 3)))); }
    var id = d.id || 'b_' + c.id, name = clean(d.name) || (p && p.name) || fail('חסר שם ספר');
    var status = d.status === 'done' ? 'done' : 'active';
    put(db, c, 'books', { id: id, name: name, plan: x.plan, first: x.first, pos: x.pos, pace: x.pace, day: x.day, unit: p ? 'הלכות' : clean(d.unit, 20) || 'פרקים', units: String(p ? p.refs.length : Math.max(0, int(d.units))), start: isDate(d.start) ? d.start : c.day, end: isDate(d.end) ? d.end : '',
      siyum: isDate(d.siyum) ? d.siyum : '', rule: p ? 'plan' : d.rule === 'units' ? 'units' : 'attendance', threshold: String(Math.min(100, Math.max(1, int(d.threshold, 75)))), status: status });
    if (status === 'active') db.books.forEach(function (b) { if (b.id !== id && b.status === 'active') put(db, c, 'books', { id: b.id, status: 'done' }); });
    return { id: id };
  });
  /* הלימוד הבא, כשיש שינוי. בלי תאריך חוזרים להצעה הרגילה */
  act('study.next', ADM, function (db, d, c) {
    var b = need(db, 'books', d.book_id), sp = askedSpan(b, d.date ? d : {}); if (!plan(b)) fail('לספר הזה אין רשימת הלכות');
    put(db, c, 'books', { id: b.id, next_date: d.date ? date(d.date) : '', next_from: sp.from, next_to: sp.to });
  });
  function progressRow(db, d, c) {
    var b = need(db, 'books', d.book_id), k = need(db, 'children', d.child_id);
    if (c.role === 'family') { if (k.family_id !== c.familyId) fail('אין הרשאה'); if (setting(db, 'parent_progress') !== '1') fail('העדכון סגור כרגע'); if (b.status !== 'active' && !plan(b)) fail('הספר כבר הסתיים'); }
    return { b: b, u: { id: b.id + '|' + k.id, book_id: b.id, child_id: k.id, by: c.by, ts: c.ts } };
  }
  /* נשלח מה השתנה ולא הרשימה כולה, כדי ששני הורים לא ידרסו זה את זה */
  act('study.mark', ['admin', 'family'], function (db, d, c) {
    var r = progressRow(db, d, c), p = plan(r.b) || fail('לספר הזה אין רשימת הלכות'), o = unpack((get(db, 'progress', r.u.id) || {}).done), set = function (l, v) { (Array.isArray(l) ? l : []).slice(0, 999).forEach(function (x) { if (p.at[x] !== undefined) { if (v) o[x] = 1; else delete o[x]; } }); };
    set(d.on, 1); set(d.off, 0); r.u.done = pack(o); put(db, c, 'progress', r.u);
  });
  act('progress.set', ['admin', 'family'], function (db, d, c) {
    var r = progressRow(db, d, c), b = r.b, u = r.u;
    if (d.units !== undefined) u.units = String(Math.max(0, Math.min(int(b.units) || 999, int(d.units))));
    if (d.override !== undefined && c.role === 'admin') { u.override = ['yes', 'no'].indexOf(d.override) >= 0 ? d.override : ''; u.approved = u.override === 'yes' ? c.day : ''; }
    put(db, c, 'progress', u);
  });

  act('draw.win', STAFF, function (db, d, c) {
    var id = 'd_' + c.id; if (get(db, 'draws', id)) return;
    var a = get(db, 'attendance', d.session_id + '|' + d.child_id);
    if (!a || !live(a)) fail('הילד לא מסומן כנוכח');
    var g = grandOn(db, get(db, 'sessions', d.session_id)); if (g && !(g.opened && c.ts < g.opened)) fail('הערב ההגרלה הגדולה, ולכן אין הגרלה רגילה');
    if (db.draws.some(function (x) { return x.session_id === d.session_id && x.child_id === d.child_id && live(x); })) fail('הילד כבר זכה הערב');
    put(db, c, 'draws', { id: id, session_id: d.session_id, child_id: d.child_id, prize: clean(d.prize), ts: c.ts, by: c.by, canceled: '' });
  });
  act('draw.void', STAFF, function (db, d, c) { need(db, 'draws', d.id); put(db, c, 'draws', { id: d.id, canceled: c.ts }); });

  act('grand.save', ADM, function (db, d, c) {
    var id = d.id || 'g_' + c.id, day = date(d.date), ex = d.id && need(db, 'grands', d.id);
    if (ex && ex.status !== 'planned') fail('ההגרלה הזאת כבר נפתחה');
    if (db.grands.some(function (g) { return g.id !== id && g.date === day && g.status !== 'canceled'; })) fail('כבר יש הגרלה גדולה בתאריך הזה');
    put(db, c, 'grands', { id: id, date: day, prizes: d.prizes === undefined ? undefined : clean(d.prizes, 300), status: 'planned', by: c.by, remind: d.remind === undefined ? undefined : d.remind === '1' ? '1' : '0' }); return { id: id };
  });
  /* FR-811: הגרלה שכבר נערכה, בלי האפליקציה. אותה פעולה גם על תאריך שכבר רשום */
  act('grand.held', ADM, function (db, d, c) {
    var day = date(d.date), g = db.grands.filter(function (x) { return x.date === day && x.status !== 'canceled'; })[0]; if (day > c.day) fail('התאריך עוד לא הגיע'); if (g && g.opened) fail('ההגרלה הזאת נערכה באפליקציה');
    put(db, c, 'grands', { id: g ? g.id : 'g_held_' + day, date: day, prizes: g ? undefined : '', status: 'done', opened: g ? undefined : '', closed: c.ts, by: c.by, before: '1' });
  });
  act('grand.open', ADM, function (db, d, c) {
    var g = need(db, 'grands', d.id), l; if (g.status === 'open') return {}; if (g.status !== 'planned') fail('ההגרלה הזאת כבר הסתיימה או בוטלה');
    if (db.grands.some(function (x) { return x.status === 'open'; })) fail('יש הגרלה גדולה אחרת שעוד פתוחה');
    l = grandNow(db); if (!l.length) fail('עוד אין ילד שמילא כרטיסייה מאז ההגרלה הקודמת');
    l.forEach(function (x) { put(db, c, 'grand_entries', { id: g.id + '|' + x.child.id, grand_id: g.id, child_id: x.child.id, tickets: String(x.tickets), ts: c.ts }); });
    put(db, c, 'grands', { id: g.id, status: 'open', opened: c.ts, opened_on: c.day });
  });
  act('grand.win', ADM, function (db, d, c) {
    var id = 'gw_' + c.id, g = need(db, 'grands', d.grand_id); if (get(db, 'grand_wins', id)) return; if (g.status !== 'open') fail('ההגרלה לא פתוחה');
    if (!grandPool(db, g.id).some(function (x) { return x.child.id === d.child_id; })) fail('הילד לא משתתף בהגרלה, או שכבר זכה בה');
    var left = g.prizes.split(',').map(function (x) { return x.trim(); }).filter(Boolean); grandWins(db, g.id).forEach(function (w) { var i = left.indexOf(w.prize); if (i >= 0) left.splice(i, 1); });
    put(db, c, 'grand_wins', { id: id, grand_id: g.id, child_id: d.child_id, prize: left[0] || '', ts: c.ts, by: c.by, canceled: '' });
  });
  act('grand.void', ADM, function (db, d, c) { var w = need(db, 'grand_wins', d.id); if (need(db, 'grands', w.grand_id).status !== 'open') fail('ההגרלה כבר הסתיימה'); put(db, c, 'grand_wins', { id: w.id, canceled: c.ts }); });
  act('grand.close', ADM, function (db, d, c) { var g = need(db, 'grands', d.id); if (g.status === 'done') return; if (g.status !== 'open') fail('ההגרלה לא פתוחה'); put(db, c, 'grands', { id: g.id, status: 'done', closed: c.ts }); });
  act('grand.cancel', ADM, function (db, d, c) { need(db, 'grands', d.id); grandWins(db, d.id).forEach(function (w) { put(db, c, 'grand_wins', { id: w.id, canceled: c.ts }); }); put(db, c, 'grands', { id: d.id, status: 'canceled' }); });

  act('pizza.give', ['admin', 'pizza'], function (db, d, c) {
    var k = need(db, 'children', d.child_id), x = stats(db).by.get(k.id), n = int(d.milestone) || (x.given + 1) * int(setting(db, 'every'), 10), id = k.id + '|' + n, ex = get(db, 'pizzas', id);
    if (ex && live(ex)) return { dup: true };
    if (x.owed < 1) fail(kidName(k) + ' לא זכאי כרגע');
    put(db, c, 'pizzas', { id: id, child_id: k.id, milestone: String(n), ts: c.ts, by: c.by, canceled: '' });
  });
  act('pizza.undo', ['admin', 'pizza'], function (db, d, c) { need(db, 'pizzas', d.id); put(db, c, 'pizzas', { id: d.id, canceled: c.ts }); });

  act('donation.add', ['admin', 'family'], function (db, d, c) {
    var id = 'n_' + c.id; if (get(db, 'donations', id)) return;
    var fam = c.role === 'family' ? c.familyId : (d.family_id || ''), f = fam && need(db, 'families', fam);
    put(db, c, 'donations', { id: id, family_id: fam, name: f ? f.name : clean(d.name) || 'אנונימי', amount: String(money(d.amount)), method: clean(d.method, 20), purpose: clean(d.purpose, 40) || 'כללי',
      date: isDate(d.date) ? d.date : c.day, status: c.role === 'family' ? 'declared' : 'confirmed', note: clean(d.note, 200), by: c.by, ts: c.ts });
  });
  act('donation.status', ADM, function (db, d, c) {
    need(db, 'donations', d.id); if (['confirmed', 'canceled', 'declared'].indexOf(d.status) < 0) fail('מצב לא מוכר');
    put(db, c, 'donations', { id: d.id, status: d.status });
  });
  act('expense.add', ADM, function (db, d, c) {
    var id = 'e_' + c.id; if (get(db, 'expenses', id)) return;
    put(db, c, 'expenses', { id: id, date: isDate(d.date) ? d.date : c.day, category: clean(d.category, 40) || 'אחר', amount: String(money(d.amount)), note: clean(d.note, 200), by: c.by, canceled: '' });
  });
  act('expense.void', ADM, function (db, d, c) { need(db, 'expenses', d.id); put(db, c, 'expenses', { id: d.id, canceled: c.ts }); });

  act('request.create', ['family', 'public'], function (db, d, c) {
    var id = 'q_' + c.id; if (get(db, 'requests', id)) return;
    var type = d.type, p = d.payload || {}, out = {}, open = db.requests.filter(function (r) { return r.status === 'open'; });
    if (c.role === 'public') {
      if (type !== 'join') fail('אין הרשאה');
      if (setting(db, 'join_open') !== '1') fail('ההרשמה סגורה כרגע');
      if (open.filter(function (r) { return r.type === 'join'; }).length >= 200) fail('יש עומס בהרשמות. מנסים שוב מאוחר יותר');
      var f = p.family || {}, kids = (p.kids || []).slice(0, 10).map(function (k) { return { first: clean(k.first, 40), last: clean(k.last, 40) }; }).filter(function (k) { return k.first; });
      if (!p.consent) fail('צריך לאשר את שמירת הפרטים');
      if (!clean(f.name) || phone(f.phone1).length < 9) fail('חסר שם משפחה או טלפון תקין');
      if (!kids.length) fail('צריך לרשום לפחות ילד אחד');
      out = { family: { name: clean(f.name), phone1: phone(f.phone1), consent: true }, kids: kids };
      type = 'join';
    } else {
      if (['missed', 'lost', 'fix'].indexOf(type) < 0) fail('סוג פנייה לא מוכר');
      if (d.child_id && need(db, 'children', d.child_id).family_id !== c.familyId) fail('אין הרשאה');
      if (type !== 'fix' && !d.child_id) fail('חסר ילד');
      if (type === 'missed') { need(db, 'sessions', p.session_id, 'צריך לבחור מפגש'); out.session_id = p.session_id; }
      out.text = clean(p.text, 300);
      if (type === 'fix' && !out.text) fail('הפנייה ריקה');
      if (open.filter(function (r) { return r.family_id === c.familyId; }).length >= 15) fail('יש כבר הרבה פניות פתוחות');
    }
    put(db, c, 'requests', { id: id, type: type, family_id: c.familyId || '', child_id: d.child_id || '', payload: JSON.stringify(out), status: 'open', ts: c.ts });
    return { id: id };
  });
  act('request.handle', ADM, function (db, d, c) {
    var r = need(db, 'requests', d.id), p = {}; if (r.status !== 'open') return;
    try { p = JSON.parse(r.payload || '{}'); } catch (e) { }
    var out = {};
    if (d.approve) {
      if (r.type === 'join') {
        var fam = addFamily(db, c, p.family || {}); out.family_id = fam.id; out.kids = [];
        if (!fam.consent) put(db, c, 'families', { id: fam.id, consent: r.ts });
        (p.kids || []).forEach(function (k, i) {
          var ex = db.children.filter(function (x) { return x.first === k.first && (x.family_id === fam.id || (!x.family_id && x.last === (k.last || fam.name))); })[0];
          if (ex) { if (!ex.family_id) put(db, c, 'children', { id: ex.id, family_id: fam.id }); return; }
          k.card = nextCard(db, int(setting(db, 'pre_from'), 501)); /* הערימה המודפסת נשארת פנויה */
          out.kids.push(addChild(db, c, k, fam, i + 1).id);
        });
      } else if (r.type === 'missed') { A['att.mark'].run(db, { session_id: p.session_id, child_id: r.child_id, method: 'parent' }, c); }
      else if (r.type === 'lost') { out.card = assignCard(db, c, need(db, 'children', r.child_id), d.card); }
    }
    put(db, c, 'requests', { id: r.id, status: d.approve ? 'approved' : 'declined', handled: c.ts, by: c.by, payload: r.type === 'join' ? '{}' : undefined }); /* אחרי הטיפול אין סיבה להחזיק את פרטי ההרשמה פעמיים */
    return out;
  });
  act('settings.set', ADM, function (db, d, c) {
    Object.keys(d.values || {}).forEach(function (k) {
      if (!(k in DEFAULTS) || k === 'reg_open' || k === 'reg_turn') return;
      var v = k === 'bank_text' || k === 'donate_text' ? String(d.values[k] || '').split(/\r?\n/).map(function (l) { return clean(l, 200); }).filter(Boolean).slice(0, 12).join('\n') : k === 'values' ? String(d.values[k] || '').split(/\r?\n/).map(function (l) { return clean(l, 300); }).filter(Boolean).slice(0, 20).join('\n') : clean(d.values[k], 400);
      if ((k === 'pay_link' || k === 'card_link') && v && !/^https:\/\/[^\s"'<>]+$/.test(v)) fail('קישור לתרומה חייב להתחיל ב-https');
      if (k === 'every') v = String(Math.max(1, Math.min(100, int(v, 10))));
      if (k === 'winners' || k === 'grand_winners') v = String(Math.max(1, Math.min(20, int(v, 4))));
      if (k === 'manager_phone') v = phone(v);
      if (k === 'pre_from') v = String(Math.max(2, Math.min(9000, int(v, 501))));
      if (k === 'printed') v = String(Math.max(0, Math.min(9999, int(v))));
      put(db, c, 'settings', { key: k, value: v });
    });
  });
  /* הרשאות לפי אדם. הקישור הראשי נותן כל הרשאה. מי שקיבל ניהול נותן רק החתמה לערב, כדי שניהול לא יעבור הלאה בלי לדעת */
  act('access.add', ADM, function (db, d, c) {
    var id = 'a_' + c.id, adm = d.role === 'admin', name = clean(d.name, 30), day = adm ? '' : date(d.day); if (get(db, 'access', id)) return { id: id };
    if (!name) fail('כותבים למי הקישור'); if (adm && c.pass) fail('רק מהקישור הראשי נותנים הרשאת מנהל'); if (!adm && day < c.day) fail('התאריך הזה כבר עבר');
    put(db, c, 'access', { id: id, name: name, role: adm ? 'admin' : 'sign', day: day, draw: !adm && d.draw && d.draw !== '0' ? '1' : '', key: c.token('pass'), created: c.ts, by: c.by, canceled: '' }); return { id: id };
  });
  act('access.end', ADM, function (db, d, c) { var p = need(db, 'access', d.id); if (p.role === 'admin' && c.pass) fail('רק מהקישור הראשי מבטלים הרשאת מנהל'); if (live(p)) put(db, c, 'access', { id: p.id, canceled: c.ts }); });
  act('key.rotate', ADM, function (db, d, c) { if (['key_pizza'].indexOf(d.key) < 0) fail('מפתח לא מוכר'); put(db, c, 'settings', { key: d.key, value: c.token(d.key) }); });

  /* ליומן נכנסים רק מזהים ומצבים. שמות, טלפונים וטקסט חופשי לא, כדי שמחיקת פרטים לבקשת הורה תהיה מלאה */
  function logDetail(d, out) {
    var o = {};
    ['id', 'child_id', 'grand_id', 'session_id', 'book_id', 'family_id', 'card', 'date', 'status', 'approve', 'units', 'override', 'milestone', 'key', 'type', 'from', 'to', 'topic', 'audience', 'stamps', 'full', 'undo', 'opening', 'a', 'b', 'role', 'day'].forEach(function (k) { if (d[k] !== undefined && d[k] !== '' && typeof d[k] !== 'object') o[k] = String(d[k]).slice(0, 60); });
    if (!o.id && !o.child_id && out && out.id) o.id = String(out.id);
    return o;
  }

  /* ---------- הרצה ---------- */
  function run(db, a, ctx) {
    var def = A[a.type]; if (!def) fail('פעולה לא מוכרת');
    if (def.roles.indexOf(ctx.role) < 0) fail('אין הרשאה לפעולה הזאת');
    if (ctx.role === 'helper') onlyTonight(db, a, ctx);
    if (!/^[\w-]{6,40}$/.test(a.id || '')) fail('מזהה פעולה לא תקין');
    var c = { id: a.id, role: ctx.role, by: ctx.by || ctx.role, familyId: ctx.familyId, pass: ctx.pass, changes: ctx.changes, token: ctx.token || function (s) { return 'tmp_' + a.id + s; }, offlineSafe: ctx.offlineSafe };
    c.ts = a.ts && Math.abs(new Date(a.ts) - new Date(ctx.now)) < 14 * 864e5 ? a.ts : ctx.now;
    c.now = ctx.now; c.today = ctx.today || String(ctx.now).slice(0, 10); c.day = isDate(a.day) ? a.day : c.ts.slice(0, 10);
    var out = def.run(db, a.data || {}, c) || {};
    if (a.type.indexOf('att.') !== 0 && a.type !== 'card.scan' && a.type !== 'card.login' && ctx.changes) put(db, c, 'log', { id: a.id, ts: c.ts, role: ctx.role, by: c.by, action: a.type, detail: JSON.stringify(Object.assign(logDetail(a.data || {}, out), c.familyId ? { family_id: c.familyId } : {})) });
    return out;
  }

  function dayPlus(day, n) { return new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  /* on: פעיל. early: הערב עוד לא הגיע. over: הערב נסגר או עבר. off: בוטל. ערב שנמשך אחרי חצות עדיין פעיל */
  function passState(db, p, day) {
    if (!live(p)) return 'off'; if (p.role === 'admin') return 'on'; if (day < p.day) return 'early';
    var l = db.sessions.filter(function (s) { return s.date === p.day && s.status !== 'canceled'; });
    if (l.some(function (s) { return s.status === 'open'; })) return day <= dayPlus(p.day, 1) ? 'on' : 'over'; return day === p.day && !l.length ? 'on' : 'over';
  }
  function auth(db, key, day) {
    key = String(key || '');
    if (key === 'join') return { role: 'public', by: 'הרשמה' };
    if (key.length < 12) return null;
    if (key === setting(db, 'key_admin')) return { role: 'admin', by: 'מנהל' };
    if (key === setting(db, 'key_pizza')) return { role: 'pizza', by: 'אחראי פיצה' };
    var p = db.access.filter(function (x) { return x.key === key; })[0];
    if (p) return { role: p.role === 'admin' ? 'admin' : 'helper', by: p.name, pass: p, state: passState(db, p, day) };
    var f = db.families.filter(function (x) { return x.token === key && x.status === 'active'; })[0];
    var t = !f && phoneBy(db, key), tf = t && get(db, 'families', t.family_id); if (tf && tf.status === 'active') return { role: 'family', familyId: tf.id, phoneId: t.id, by: 'הורה' };
    return f ? { role: 'family', familyId: f.id, by: 'הורה' } : null;
  }

  function pick(o, ks) { var r = {}; ks.forEach(function (k) { r[k] = o[k]; }); return r; }
  /* FR-025: כשהתרומות כבויות, גם הקישורים והחשבון לא נשלחים לאף הורה */
  function pub(db) { var s = {}; PUBLIC.forEach(function (k) { s[k] = setting(db, k); }); if (s.donate_on !== '1') ['pay_link', 'card_link', 'bank_text', 'donate_text', 'win_ask'].forEach(function (k) { s[k] = ''; }); return s; }

  function kidCard(db, k, st) {
    var x = st.by.get(k.id), r = pick(x, ['total', 'count', 'inCard', 'toNext', 'earned', 'given', 'owed', 'streak', 'best', 'wins', 'tickets', 'all', 'pending']);
    r.grand_prizes = db.grand_wins.filter(function (w) { return w.child_id === k.id && live(w); }).map(function (w) { return { date: w.ts.slice(0, 10), prize: w.prize }; });
    r.id = k.id; r.first = k.first; r.last = k.last; r.card = k.card; r.opening = int(k.opening);
    r.stamps = st.sessions.filter(function (s) { return x.here.has(s.id); }).map(function (s) { return s.date; });
    r.history = st.sessions.filter(function (s) { return x.here.has(s.id); }).slice(-60).map(function (s) { return { id: s.id, date: s.date, topic: s.topic, open: s.status === 'open', here: x.here.has(s.id) }; }).reverse();
    r.prizes = db.draws.filter(function (d) { return d.child_id === k.id && live(d); }).map(function (d) { var s = get(db, 'sessions', d.session_id); return { date: s ? s.date : '', prize: d.prize }; });
    r.pizzas = db.pizzas.filter(function (p) { return p.child_id === k.id && live(p); }).map(function (p) { return { milestone: p.milestone, ts: p.ts }; });
    r.books = db.books.map(function (b) {
      var rep = bookReport(db, b.id, st), row = rep.rows.filter(function (q) { return q.child.id === k.id; })[0];
      return row && { id: b.id, name: b.name, unit: b.unit, total: int(b.units), rule: b.rule, status: b.status, siyum: b.siyum, sessions: rep.sessions, attended: row.attended, pct: row.pct, units: row.units, finished: row.finished, gap: row.gap,
        plan: rep.plan ? b.plan : '', first: b.first, left: row.left, done: row.mine ? pack(row.mine) : '', met: row.met ? pack(row.met) : '', on: row.on || '' };
    }).filter(Boolean);
    return r;
  }

  /* כל הספרים של ילד: כמה הושלמו, וכמה הלכות נלמדו בכולם. ספר בלי רשימת הלכות נספר רק כשאושר */
  function shelf(books) {
    var o = { done: 0, refs: 0 }; books.forEach(function (b) { var p = plan(b), m; if (p) { m = unpack(b.done); var t = unpack(b.met); for (var r in t) m[r] = 1; var n = p.refs.filter(function (x) { return m[x]; }).length; o.refs += n; if (b.finished || n === p.refs.length) o.done++; } else if (b.finished && b.status !== 'active') o.done++; }); return o;
  }
  /* סיכום לכל המשפחה, מתוך מה שההורה כבר קיבל על כל ילד. ערב משותף נספר פעם אחת. בלי דירוג ובלי מי לא הגיע, ADR 0006 */
  function family(kids, every) {
    var by = {}, o = { nights: 0, together: 0, all: 0, given: 0, tickets: 0, wins: 0, owed: [], next: null };
    kids.forEach(function (k) {
      (k.stamps || []).forEach(function (d) { by[d] = (by[d] || 0) + 1; }); o.all += k.all; o.given += k.given + (k.all - k.total) / every; o.tickets += k.tickets || 0; o.wins += k.wins + (k.grand_prizes || []).length;
      if (k.owed) o.owed.push(k); else if (!k.pending && (!o.next || k.toNext < o.next.toNext)) o.next = k;
    });
    Object.keys(by).forEach(function (d) { o.nights++; if (by[d] > 1) o.together++; }); return o;
  }
  /* הדרך לסיום הספר: באיזה שלב נמצאים, כמה נשאר, ואיזה ציון דרך נחצה עכשיו */
  function road(done, total, before) {
    var p = total ? Math.floor(100 * done / total) : 0, x = 0;
    if (total && before !== undefined) [25, 50, 75, 90, 100].forEach(function (m) { if (done * 100 >= m * total && before * 100 < m * total) x = m; });
    return { pct: p, left: total - done, step: !done ? 0 : done >= total ? 6 : p < 25 ? 1 : p < 50 ? 2 : p < 75 ? 3 : p < 90 ? 4 : 5, crossed: x };
  }
  function values(s) {
    var l = String(s || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); if (!l.length) l = VALUES.split('\n');
    return l.map(function (x) { var p = x.split('|').map(function (y) { return y.trim(); }), m = /^(.*?)\s*\(([^()]+)\)$/.exec(p[2] || ''); return { t: p.length > 1 ? p[0] : '', x: p.length > 1 ? p[1] : p[0], q: m ? m[1] : p[2] || '', s: m ? m[2] : '' }; });
  }
  /* החבורה סביב הספר הפעיל: סכומים בלבד, ורק כשיש חבורה. בלי שמות ובלי השוואה, ADR 0006 */
  function group(db, book, st) {
    var ks = {}, o = { kids: 0, slips: 0, nights: 0 }; if (!book) return null; st.sessions.forEach(function (s) { if (s.book_id !== book.id) return; o.nights++; present(db, s.id).forEach(function (a) { ks[a.child_id] = 1; o.slips++; }); }); o.kids = Object.keys(ks).length; return o.kids < 5 ? null : o;
  }
  function levels(s) { var d = LEVELS.split(','), l = String(s || '').split(','); return d.map(function (x, i) { return (l[i] || '').trim() || x; }); }
  function view(db, ctx) {
    var v = { role: ctx.role, settings: pub(db) }, st; if (ctx.pass) v.me = pick(ctx.pass, ['name', 'role', 'day', 'draw']);
    if (ctx.role === 'public') return v;
    if (ctx.role === 'admin') {
      var d = {}; for (var t in TABLES) if (t !== 'log' && t !== 'subs') d[t] = db[t];
      d.settings = db.settings.filter(function (s) { return s.key !== 'push_key' && !(ctx.pass && s.key === 'key_admin'); });
      d.phones = db.phones.filter(function (p) { return p.status === 'active'; }).map(function (p) { return pick(p, ['id', 'family_id', 'name', 'status', 'created']); }); /* המפתח של הטלפון לא נשלח גם למנהל */
      if (ctx.pass) d.access = db.access.filter(function (p) { return p.role === 'sign'; }); /* הקישור הראשי וקישורי מנהל אחרים לא נחשפים למי שקיבל ניהול */
      v.subs = db.subs.filter(function (s) { return s.status === 'active'; }).map(function (s) { return pick(s, ['family_id', 'topics']); });
      v.db = d; v.log = db.log.slice(-60).reverse(); return v;
    }
    if (ctx.role === 'helper') {
      v.db = empty(); v.db.settings = db.settings.filter(function (s) { return KEYS.concat(SECRETS, 'key_helper').indexOf(s.key) < 0; });
      v.db.children = db.children.filter(function (k) { return k.status !== 'erased' && k.status !== 'merged'; }).map(function (k) { var r = pick(k, TABLES.children); r.linked = !!taken(db, k); r.family_id = r.grade = r.grade_on = r.sex = ''; return r; });
      ['cards', 'books', 'sessions', 'attendance', 'draws', 'pizzas'].forEach(function (t2) { v.db[t2] = db[t2]; }); v.db.cards = db.cards.map(function (x) { return pick(x, ['id', 'child_id', 'status', 'issued', 'replaced_by']); });
      v.db.grands = db.grands.map(function (g, i) { return { id: String(i), date: g.date, prizes: '', status: g.status, opened: g.opened, closed: '', by: '', opened_on: g.opened_on, before: g.before }; }); /* רק מתי, כדי שלא יוצע לו להגריל */
      return v;
    }
    st = stats(db);
    if (ctx.role === 'pizza') {
      v.kids = db.children.filter(function (k) { return k.status === 'active'; }).map(function (k) { var x = st.by.get(k.id); return { id: k.id, first: k.first, last: k.last, card: k.card, owed: x.owed, given: x.given, toNext: x.toNext }; })
        .filter(function (k) { return k.owed > 0 || k.toNext <= 2 || k.given > 0; });
      var recent = new Date(new Date(ctx.now) - 864e5).toISOString();
      v.given = db.pizzas.filter(function (p) { return live(p) && p.ts > recent; }).map(function (p) { return pick(p, ['id', 'child_id', 'milestone', 'ts']); });
      return v;
    }
    var f = get(db, 'families', ctx.familyId);
    v.family = pick(f, ['id', 'name', 'phone1', 'email']);
    v.phones = db.phones.filter(function (p) { return p.family_id === f.id && p.status === 'active'; }).map(function (p) { var r = pick(p, ['id', 'name', 'created']); if (p.id === ctx.phoneId) r.me = true; return r; });
    v.kids = db.children.filter(function (k) { return k.family_id === f.id && k.status !== 'erased' && k.status !== 'merged'; }).map(function (k) { return kidCard(db, k, st); });
    db.groups.forEach(function (g) { if (g.status !== 'active') return; if (ids(g.fams).indexOf(f.id) >= 0) (v.circles = v.circles || []).push({ id: g.id, name: g.name, kids: circleKids(db, g) }); if (g.fams) v.kids.forEach(function (k) { if (ids(g.kids).indexOf(k.id) >= 0) (k.held = k.held || []).push({ id: g.id, name: g.name }); }); });
    v.donations = db.donations.filter(function (x) { return x.family_id === f.id; }).map(function (x) { return pick(x, ['id', 'amount', 'method', 'purpose', 'date', 'status']); });
    v.messages = inbox(db, f.id);
    v.topics = db.subs.filter(function (x) { return x.family_id === f.id && x.status === 'active'; }).map(function (x) { return pick(x, ['id', 'topics']); });
    v.requests = db.requests.filter(function (x) { return x.family_id === f.id; }).slice(-10).map(function (x) { return pick(x, ['id', 'type', 'child_id', 'payload', 'status', 'ts']); });
    v.sessions = st.sessions.slice(-8).reverse().map(function (s) { var r = pick(s, ['id', 'date', 'topic', 'status']); r.count = present(db, s.id).length; return r; });
    var ng = nextGrand(db, String(ctx.now).slice(0, 10)); v.grand = ng ? { date: ng.date } : null;
    var ab = db.books.filter(function (b) { return b.status === 'active' && plan(b); })[0], os = db.sessions.filter(function (s) { return s.status === 'open' && ab && s.book_id === ab.id && s.from; })[0];
    v.group = group(db, ab, st);
    v.next = ab ? os ? { book_id: ab.id, date: os.date, from: os.from, to: os.to, open: true } : nextStudy(db, ab, String(ctx.now).slice(0, 10)) : null;
    if (setting(db, 'show_goal') === '1' && int(setting(db, 'goal')) > 0) v.fund = { goal: int(setting(db, 'goal')), raised: funds(db).inn };
    return v;
  }
  /* FR-027: מי תרם וכמה. רק מה שאושר. תורם שהוא משפחה רשומה מזוהה לפיה, ואחר לפי השם שנכתב */
  function donors(db, from, to) {
    var m = {}; db.donations.forEach(function (d) { if (d.status !== 'confirmed' || (from && d.date < from) || (to && d.date > to)) return; var k = d.family_id || 'n:' + words(d.name).join(' '), x = m[k] = m[k] || { name: d.name || 'אנונימי', n: 0, sum: 0, last: '', how: {} }; x.n++; x.sum += +d.amount; if (d.date > x.last) x.last = d.date; x.how[d.method || 'לא צוין'] = 1; });
    return Object.keys(m).map(function (k) { var x = m[k]; x.how = Object.keys(x.how).join(', '); return x; }).sort(function (a, b) { return b.sum - a.sum; });
  }
  function funds(db) {
    var i = 0, o = 0, w = 0;
    db.donations.forEach(function (d) { if (d.status === 'confirmed') i += +d.amount; else if (d.status === 'declared') w += +d.amount; });
    db.expenses.forEach(function (e) { if (live(e)) o += +e.amount; });
    return { inn: i, out: o, wait: w, balance: i - o };
  }

  /* סימן שמשתנה בכל שינוי במאגר הילדים, בערב או בהגדרות. לפיו טלפון אחר יודע לבקש הכול מחדש. FR-022 */
  function rev(db) { for (var i = db.log.length - 1; i >= 0; i--) if (!/^(study|push|request|draw|donation|expense|msg|family\.email)/.test(db.log[i].action)) return db.log[i].id; return ''; }

  /* נקודת כניסה אחת לשרת: זיהוי, הרצת פעולות, תשובה */
  function handle(db, req, env) {
    var day = env.day || String(env.now).slice(0, 10), ctx = auth(db, req.key, day), acts = req.actions || [];
    if (!ctx) return { ok: false, error: 'auth', message: 'הקישור לא תקין או שהוחלף. מבקשים קישור חדש מהאחראי' };
    if (ctx.state === 'off') return { ok: false, error: 'auth', ended: 'off', message: 'האחראי ביטל את הקישור הזה. אם צריך, מבקשים ממנו חדש.' };
    if (ctx.state === 'early') return { ok: false, error: 'early', day: ctx.pass.day, message: 'הקישור יעבוד ביום של הערב.' };
    /* הערב נגמר. חתימות שנעשו בו בלי קליטה עוד מתקבלות שלושה ימים, ושום נתון לא חוזר */
    if (ctx.state === 'over') { ctx.late = true; if (!acts.length || day > dayPlus(ctx.pass.day, 3)) return { ok: false, error: 'auth', ended: 'over', message: 'הקישור היה לערב הזה בלבד. תודה על העזרה!' }; }
    ctx.now = env.now; ctx.today = day; ctx.token = env.token; ctx.changes = new Map(); ctx.offlineSafe = true;
    if (req.by && !ctx.pass && ctx.role !== 'family' && ctx.role !== 'public') ctx.by = ctx.by + ' · ' + clean(req.by, 20);
    if (req.inbox) return ctx.role === 'family' ? { ok: true, role: 'family', messages: pushed(db, ctx.familyId, req.sub, env.now) } : { ok: false, error: 'auth', message: '' }; /* בשביל ההתראה: בלי שום נתון אחר */
    var results = acts.slice(0, ctx.role === 'public' ? 1 : ctx.role === 'family' ? 5 : 300).map(function (a) {
      /* הטלפון נתן לילד מזהה זמני, והשרת גילה שהוא כבר רשום: גם הפעולות הבאות שלו שייכות לילד הרשום */ if (ctx.alias && a && a.data) ['id', 'child_id'].forEach(function (f) { if (ctx.alias[a.data[f]]) a.data[f] = ctx.alias[a.data[f]]; });
      try { return { id: a.id, ok: true, out: run(db, a, ctx) }; } catch (e) { return { id: a && a.id, ok: false, error: e.user ? e.message : 'שגיאה: ' + e.message }; }
    });
    var out = { ok: true, role: ctx.role, results: results, changes: Array.from(ctx.changes.values()) };
    if (ctx.late) { out.ended = 'over'; out.message = 'הקישור היה לערב הזה בלבד. תודה על העזרה!'; return out; }
    /* דופק: בזמן ערב פתוח שולחים רק את מה שהשתנה בערב הזה, כדי לא להעמיס על הקליטה */
    if (req.pulse && (ctx.role === 'admin' || ctx.role === 'helper')) {
      out.pulse = { session: get(db, 'sessions', req.pulse) || null, kids: db.children.length, attendance: db.attendance.filter(function (a) { return a.session_id === req.pulse; }), draws: db.draws.filter(function (x) { return x.session_id === req.pulse; }) };
    } else out.view = view(db, ctx);
    if (ctx.role === 'admin' || ctx.role === 'helper') out.rev = rev(db);
    if (req.claim && out.view && (ctx.role === 'public' || ctx.role === 'family')) out.view.claim = peek(db, req.claim, env.now, day);
    return out;
  }

  /* ---------- טבלאות שטוחות ל-BI ---------- */
  /* מחושב רק מהמאגר המלא, שיש רק לשרת ולמנהל. בלי היעדרות ואחוזי נוכחות, ADR 0006 */
  var HOW = { scan: 'סריקה', number: 'מספר כרטיס', tap: 'בחירה ברשימה', forgot: 'שכח כרטיס', manual: 'תיקון ידני', new: 'רישום חדש', parent: 'פניית הורה' };
  /* סיכום לאורך זמן, לערב, לחודש או לשנת לימוד. סכומים של החבורה בלבד: בלי שמות, בלי דירוג ובלי מי לא הגיע, ADR 0006.
     הממוצע הוא לערב, כדי שחודש עם שני ערבים לא ייראה חלש. ערב פתוח לא נכנס */
  function trend(db, st, o) {
    var by = {}, all, inR = function (d) { return d && (!o.from || d >= o.from) && (!o.to || d <= o.to); }, key = function (d, id) { return o.by === 's' ? id || '' : o.by === 'y' ? String(schoolYear(d)) : d.slice(0, 7); };
    var row = function (k) { return { key: k, from: '', to: '', nights: 0, sum: 0, max: 0, who: {}, fresh: 0, pizzas: 0, wins: 0 }; }, at = function (k) { return by[k] = by[k] || row(k); }; all = row('');
    st.sessions.forEach(function (s) {
      if (s.status === 'open' || !inR(s.date) || (o.book && s.book_id !== o.book)) return; var l = present(db, s.id);
      [at(key(s.date, s.id)), all].forEach(function (r) { r.nights++; r.sum += l.length; r.max = Math.max(r.max, l.length); if (!r.from || s.date < r.from) r.from = s.date; if (s.date > r.to) r.to = s.date; l.forEach(function (a) { r.who[a.child_id] = s.date; }); });
    });
    /* full: גם חודש שהיו בו רק כסף, פיצה או ילד חדש, בלי ערב סגור */
    var add = function (d, f) { if (!inR(d) || o.by === 's') return; var k = key(d); if (o.full) at(k); [by[k], all].forEach(function (r) { if (r) r[f]++; }); };
    if (!o.book) { db.children.forEach(function (k) { if (k.status !== 'erased' && k.status !== 'merged') add(k.joined, 'fresh'); }); db.pizzas.forEach(function (p) { if (live(p)) add(String(p.ts).slice(0, 10), 'pizzas'); }); }
    db.draws.forEach(function (d) { var s = live(d) && get(db, 'sessions', d.session_id); if (s && (!o.book || s.book_id === o.book)) add(s.date, 'wins'); });
    if (o.full) db.donations.filter(function (d) { return d.status === 'confirmed'; }).concat(db.expenses.filter(live)).forEach(function (x) { if (x.date) at(key(String(x.date))); });
    var end = function (r) { var ids = Object.keys(r.who), g = {}; r.nograde = 0; ids.forEach(function (id) { var k = get(db, 'children', id), x = k && gradeOf(k, r.who[id]); if (x) g[x] = (g[x] || 0) + 1; else r.nograde++; }); r.grades = g; r.kids = ids.length; r.avg = r.nights ? Math.round(r.sum / r.nights) : 0; delete r.who; delete r.sum; return r; };
    return { rows: Object.keys(by).map(function (k) { return end(by[k]); }).sort(function (a, b) { return (a.from || a.key) < (b.from || b.key) ? -1 : 1; }), all: end(all) };
  }

  function bi(db, day) {
    var st = stats(db), T = {}, bookName = function (id) { var b = get(db, 'books', id); return b ? b.name : ''; }, WHO = ['מספר כרטיס', 'ילד', 'כיתה', 'בן או בת', 'משפחה'];
    var who = function (k, at) { var f = get(db, 'families', k.family_id); return [+k.card, kidName(k), gradeOf(k, at) || 'לא ידוע', girl(k) ? 'בת' : k.sex === 'm' ? 'בן' : 'לא ידוע', f ? f.name : 'לא מחובר']; };
    T['BI נוכחות'] = [['תאריך', 'שנה', 'חודש', 'ספר', 'נושא'].concat(WHO, ['אופן סימון', 'נוכחות'])];
    st.sessions.forEach(function (s) { present(db, s.id).forEach(function (a) { var k = get(db, 'children', a.child_id); if (k) T['BI נוכחות'].push([s.date, +s.date.slice(0, 4), +s.date.slice(5, 7), bookName(s.book_id), s.topic].concat(who(k, s.date), [HOW[a.method] || a.method, 1])); }); });
    T['BI ילדים'] = [WHO.concat(['סטטוס', 'הצטרף', 'סך חתימות', 'מפגשים במערכת', 'פיצות שהגיעו', 'פיצות שניתנו', 'פיצות ממתינות', 'זכיות בהגרלה', 'כרטיסים להגרלה הגדולה', 'כרטיסיות מלאות לפני המערכת'])];
    db.children.forEach(function (k) { if (k.status === 'erased' || k.status === 'merged') return; var x = st.by.get(k.id); T['BI ילדים'].push(who(k, day).concat([k.status === 'active' ? 'פעיל' : 'לא פעיל', k.joined, x.total, x.count, x.earned, x.given, x.owed, x.wins, x.tickets, (x.all - x.total) / st.every])); });
    T['BI הגרלה גדולה'] = [['תאריך', 'מצב'].concat(WHO, ['כרטיסי הגרלה', 'זכה', 'פרס'])];
    db.grands.forEach(function (g) { if (g.status === 'canceled') return; var w = {}; grandWins(db, g.id).forEach(function (x) { w[x.child_id] = x; }); db.grand_entries.forEach(function (e) { var k = get(db, 'children', e.child_id); if (e.grand_id === g.id && int(e.tickets) && k) T['BI הגרלה גדולה'].push([g.date, g.status === 'done' ? 'הסתיימה' : 'פתוחה'].concat(who(k, g.date), [int(e.tickets), w[k.id] ? 'כן' : 'לא', w[k.id] ? w[k.id].prize : ''])); }); });
    T['BI מפגשים'] = [['תאריך', 'ספר', 'נושא', 'נוכחים', 'חדשים', 'זוכים', 'סטטוס']];
    st.sessions.forEach(function (s) { T['BI מפגשים'].push([s.date, bookName(s.book_id), s.topic, present(db, s.id).length, db.children.filter(function (k) { return k.joined === s.date; }).length, db.draws.filter(function (d) { return d.session_id === s.id && live(d); }).map(function (d) { return kidName(get(db, 'children', d.child_id)); }).join(', '), s.status === 'open' ? 'פתוח' : 'סגור']); });
    T['BI חודשים'] = [['חודש', 'שנת לימוד', 'ערבים', 'ממוצע לערב', 'הערב הגדול', 'ילדים שונים', 'ילדים חדשים', 'בלי כיתה', 'פיצות', 'זכיות בהגרלה', 'תרומות שהתקבלו', 'הוצאות']];
    var sumIn = function (l, ok, m) { return l.reduce(function (n, x) { return ok(x) && String(x.date).slice(0, 7) === m ? n + (+x.amount || 0) : n; }, 0); };
    trend(db, st, { by: 'm', full: 1 }).rows.forEach(function (r) { T['BI חודשים'].push([r.key, hebYear(schoolYear(r.key + '-01')), r.nights, r.avg, r.max, r.kids, r.fresh, r.nograde, r.pizzas, r.wins, sumIn(db.donations, function (d) { return d.status === 'confirmed'; }, r.key), sumIn(db.expenses, live, r.key)]); });
    T['BI סיום ספרים'] = [['ספר'].concat(WHO, ['מפגשים שהגיע', 'מפגשים בספר', 'יחידות שלמד', 'יחידות בספר', 'סיים', 'נקבע לפי', 'כמה חסר'])];
    db.books.forEach(function (b) { var r = bookReport(db, b.id, st); r.rows.forEach(function (q) { T['BI סיום ספרים'].push([b.name].concat(who(q.child, b.end || day), [q.attended, r.sessions, q.units, int(b.units), q.finished ? 'כן' : 'לא', q.how, q.gap])); }); });
    T['BI תורמים'] = [['שם', 'סך הכול', 'כמה תרומות', 'האחרונה', 'איך']]; donors(db).forEach(function (x) { T['BI תורמים'].push([x.name, x.sum, x.n, x.last, x.how]); });
    T['BI כספים'] = [['תאריך', 'סוג', 'קטגוריה', 'שם', 'אמצעי', 'סכום', 'סטטוס']];
    db.donations.forEach(function (d) { if (d.status !== 'canceled') T['BI כספים'].push([d.date, 'תרומה', d.purpose, d.name, d.method, +d.amount, d.status === 'confirmed' ? 'התקבל' : 'ממתין לאישור']); });
    db.expenses.forEach(function (e) { if (live(e)) T['BI כספים'].push([e.date, 'הוצאה', e.category, e.note, '', -e.amount, 'שולם']); });
    return T;
  }

  return { TABLES: TABLES, DEFAULTS: DEFAULTS, ABOUT: ABOUT, KEYS: KEYS, empty: empty, get: get, put: put, setting: setting, run: run, ED: ED, handle: handle, auth: auth, passState: passState, view: view, stats: stats, bookReport: bookReport,
    plan: plan, span: span, spanItems: spanItems, spanLabel: spanLabel, chunk: chunk, pack: pack, unpack: unpack, nextStudy: nextStudy, books: cat, heb: heb,
    present: present, donors: donors, raffle: raffle, grandPool: grandPool, grandNow: grandNow, grandWins: grandWins, grandOn: grandOn, nextGrand: nextGrand, childByCard: childByCard, regOpen: regOpen, regCode: regCode, dayPlus: dayPlus, reminders: reminders, remindNow: remindNow, family: family, road: road, levels: levels, values: values, shelf: shelf, trend: trend, schoolYear: schoolYear, hebYear: hebYear, nextCard: nextCard, pile: pile,  claimCode: claimCode, cardCode: cardCode, sha256: sha256, audience: audience, inbox: inbox, merge: merge, SECRETS: SECRETS, code: code, decode: decode, readCode: readCode, unprinted: unprinted, funds: funds, bi: bi, kidName: kidName, kidCard: kidCard, sameName: sameName, nameNear: function (a, b) { b = words(b); return words(a).some(function (x) { return b.some(function (y) { return near(x, y); }); }); }, splitName: splitName, find: find, nearNames: nearNames, gradeOf: gradeOf, SCALE: SCALE, oldCut: oldCut, dups: dups, live: live, int: int, phone: phone, clean: clean };
})();
if (typeof module !== 'undefined') module.exports = Core;


/* Push.gs — התראות לדפדפן (Web Push) ישירות מ-Apps Script, בלי שירות חיצוני ובלי עלות.
   ההתראה נשלחת ריקה: הטלפון מתעורר ומושך את התוכן מהשרת שלנו. ל-Apps Script אין חתימת ES256, ולכן היא ממומשת כאן */
var Vapid = (function () {
  var B = BigInt, h = function (x) { return B('0x' + x); }, O = B(0), I = B(1), TWO = B(2), THREE = B(3);
  var P = h('ffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), N = h('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  var G = [h('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), h('4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
  function mod(a, m) { var r = a % m; return r < O ? r + m : r; }
  function inv(a, m) { var x = O, y = I, b = m, q, t; a = mod(a, m); while (a) { q = b / a; t = b % a; b = a; a = t; t = x - q * y; x = y; y = t; } return mod(x, m); }
  function add(p, q) {
    if (!p) return q; if (!q) return p; var l;
    if (p[0] === q[0]) { if (mod(p[1] + q[1], P) === O) return null; l = mod((THREE * p[0] * p[0] - THREE) * inv(TWO * p[1], P), P); } else l = mod((q[1] - p[1]) * inv(q[0] - p[0], P), P);
    var x = mod(l * l - p[0] - q[0], P); return [x, mod(l * (p[0] - x) - p[1], P)];
  }
  function mul(k) { var r = null, a = G; while (k) { if (k & I) r = add(r, a); a = add(a, a); k >>= I; } return r; }
  function bytes(n) { var s = n.toString(16), o = []; while (s.length < 64) s = '0' + s; for (var i = 0; i < 64; i += 2) o.push(parseInt(s.substr(i, 2), 16)); return o; }
  function num(b) { return h(b.map(function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('')); }
  function text(s) { return String(s).split('').map(function (c) { return c.charCodeAt(0) & 255; }); }
  function b64(b) { var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', o = ''; for (var i = 0; i < b.length; i += 3) { var n = b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0); o += A[n >> 18 & 63] + A[n >> 12 & 63] + (i + 1 < b.length ? A[n >> 6 & 63] : '') + (i + 2 < b.length ? A[n & 63] : ''); } return o; }
  /* seed הוא טקסט אקראי מהשרת. שני גיבובים לכל ערך, כדי שההטיה של mod תהיה זניחה */
  function scalar(seed) { return mod(num(Core.sha256(text('a' + seed)).concat(Core.sha256(text('b' + seed)))), N - I) + I; }
  function keys(seed) { var d = scalar(seed), q = mul(d); return { priv: d.toString(16), pub: b64([4].concat(bytes(q[0]), bytes(q[1]))) }; }
  function jwt(aud, sub, exp, priv, seed) {
    var m = b64(text('{"typ":"JWT","alg":"ES256"}')) + '.' + b64(text(JSON.stringify({ aud: aud, exp: exp, sub: sub }))), hash = Core.sha256(text(m)), d = h(priv), r = O, s = O, i = 0;
    while (!r || !s) { var k = scalar(priv + ':' + b64(hash) + ':' + seed + ':' + i++); r = mod(mul(k)[0], N); s = mod(inv(k, N) * (num(hash) + r * d), N); }
    return m + '.' + b64(bytes(r).concat(bytes(s)));
  }
  return { keys: keys, jwt: jwt };
})();


/* seed.js — הילדים הבדויים של הניסוי. אותם נתונים בניסוי שבטלפון (trial.js) ובניסוי המשותף (shared-gas.js) */
var TrialSeed = (() => {
  const FIRST = 'נועם,איתן,יהודה,דוד,אוריה,יאיר,אריאל,נריה,עמיחי,שילה,אביתר,יונתן,אלישע,בניה,מתניה,צבי,תמר,יוסף,נעמה,רועי,ידידיה,שמואל,אסף,חיים'.split(','), LAST = 'כהן,לוי,מזרחי,פרץ,ביטון,דהן,אברהם,פרידמן,שפירא,אזולאי,מלכה,כץ'.split(',');
  const MORE = 'אורי,נתנאל,אליהו,ידידיה,ראם,עילאי,הראל,אביחי,שלמה,מעוז,אלון,יהונתן,ניר'.split(',');
  /* השם שמודפס על כרטיס 1 עד 16, גם אם הילד עוד לא במאגר */
  const nameOf = n => n <= 16 ? FIRST[n - 1] + ' ' + LAST[((n - 1) * 5) % LAST.length] : '';
  const day = (from, n) => { const d = new Date(from + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  /* keys: המפתחות של הסביבה. o.today: היום. o.db ו-o.c: מאגר קיים ורשימת שינויים, כשכותבים לגיליון */
  function make(keys, o) {
    const db = o.db || Core.empty(), c = o.c || {}, put = (t, x) => Core.put(db, c, t, x), dow = new Date(o.today + 'T12:00:00Z').getUTCDay(), at = n => day(o.today, n); Object.entries({ ...Core.DEFAULTS, program: 'אבות ובנים', donate_on: '1', donate_text: 'תודה רבה על הנכונות לתרום ללימוד! זה אתר הניסוי, והקישורים כאן לא אמיתיים.', pay_link: 'https://example.com/paybox', card_link: 'https://example.com/amuta', bank_text: 'עבור: עמותה לדוגמה\nחשבון 000000, סניף 000\nבהערה כותבים את שם התוכנית', when: 'כל יום רביעי בערב', manager: 'האחראי', paper: '1', printed: '37', ...keys, ...o.settings }).forEach(([key, value]) => put('settings', { key, value }));
    put('books', { id: 'b1', name: 'פניני הלכה, שבת ב׳', plan: 'ph-shabbat-2', first: '15', pos: '20:9', pace: '4', day: '3', unit: 'הלכות', units: String(Core.plan({ plan: 'ph-shabbat-2', first: '15' }).refs.length), start: at(-60), rule: 'plan', threshold: '75', status: 'active' });
    /* מותאם לכרטיסים 1 עד 16 שכבר הודפסו עם שמות: 11, 12, 15 ו-16 עוד לא במאגר, 13 הוחלף ו-14 בוטל */
    const kid = (n, first, last, x = {}) => { const id = 'n' + n; put('children', { id, first, last, card: String(n), opening: '0', joined: at(0), status: 'active', created: at(0), ...x }); put('cards', { id: String(n), child_id: id, status: 'active', issued: at(0) }); return id; };
    FIRST.forEach((first, i) => { const n = i + 1; if ([11, 12, 14, 15, 16].includes(n)) return; kid(n === 13 ? 28 : n, first, LAST[(i * 5) % LAST.length], { grade: i % 5 ? 'אבגדהוז'[i % 7] : '', grade_on: i % 5 ? at(0) : '', sex: first === 'תמר' || first === 'נעמה' ? 'f' : '' }); });
    MORE.forEach((first, i) => kid(38 + i, first, LAST[(i * 7 + 3) % LAST.length]));
    /* אותו ילד פעמיים, כדי לנסות איחוד */
    kid(25, FIRST[2], LAST[10]);
    [['13', 'n28', '28'], ['26', 'n24', '24']].forEach(([id, child_id, by]) => put('cards', { id, child_id, status: 'replaced', replaced_by: by, issued: at(-90) }));
    [14, 27].forEach(n => kid(n, 'נמחק', '', { status: 'erased' }));
    put('grands', { id: 'g_old', date: at(-78), status: 'done' }); /* ביום רביעי, בעוד שבוע עד שבועיים, כדי שהתזכורת תופיע מיד */ put('grands', { id: 'g1', date: at((10 - dow) % 7 + 7), prizes: 'אופניים, אוהל, רמקול, משחק קופסה', status: 'planned' });
    [[1, -120], [1, -30], [2, -45], [4, -16], [5, -60], [7, -9], [9, -23], [18, -51]].forEach(([k, d], i) => { const w = Core.get(db, 'children', 'n' + k); put('old_cards', { id: 'v_' + (i + 1), child_id: w.id, date: at(d), src: 'voucher', ts: at(0), name: w.first + ' ' + w.last, no: String(i + 1) }); });
    /* אביתר מזרחי הוא הילד של כרטיס 11: אחרי הרישום שלו אפשר לשייך את השובר */
    [['לוי', -23], ['אביתר מזרחי', -16], ['נחום ברק', -16], ['ליאור', -90]].forEach(([name, d], i) => put('old_cards', { id: 'v_' + (20 + i), date: at(d), src: 'voucher', ts: at(0), name, no: String(20 + i) }));
    put('groups', { id: 'gr1', name: 'הנכדים של משה', kids: 'n1,n2,n4', fams: '', status: 'active', created: at(0), by: 'ניסוי' });
    return prev(db, o.today, c);
  }
  /* הספר הקודם, גם למי שהתחיל לנסות לפני שנוסף */
  function prev(db, now, c = {}) {
    const at = n => day(now, n); if (!db.books.some(b => b.plan === 'ph-shabbat-1')) Core.put(db, c, 'books', { id: 'b0', name: 'פניני הלכה, שבת א׳', plan: 'ph-shabbat-1', first: '1', unit: 'הלכות', units: String(Core.plan({ plan: 'ph-shabbat-1' }).refs.length), start: at(-300), end: at(-61), rule: 'plan', threshold: '75', status: 'done' });
    /* מספיק ילדים עם כרטיס להגרלה הגדולה, כדי שאפשר יהיה לנסות גם שמונה זוכים */ if (db.grands.some(g => g.id === 'g1' && g.status === 'planned')) [6, 8, 10, 19, 21].forEach(k => { const w = Core.get(db, 'children', 'n' + k); if (w && w.status === 'active' && !Core.get(db, 'old_cards', 'v_3' + k)) Core.put(db, c, 'old_cards', { id: 'v_3' + k, child_id: w.id, date: at(-5), src: 'voucher', ts: at(0), name: Core.kidName(w), no: String(30 + k) }); });
    return db;
  }
  return { make, prev, nameOf, at: day };
})();


/* shared-server.js — נוסף לשרת רק בניסוי המשותף */
/* מנקה את כל הלשוניות חוץ מההגדרות, וכותב מחדש את הילדים הבדויים. המפתחות לא משתנים, ולכן הקישורים ממשיכים לעבוד */
function seed() {
  withLock_(function () {
    var s = ss_(); forget_(Object.keys(Core.TABLES)); Object.keys(Core.TABLES).forEach(function (t) { if (t === 'settings') return; var sh = s.getSheetByName(t); if (sh) sh.clearContents(); sheet_(s, t); }); SpreadsheetApp.flush();
    var m = new Map(); TrialSeed.make({ key_claim: 'nisui-cards' }, { db: load_(s), c: { changes: m }, today: now_().slice(0, 10), settings: { manager_phone: '' } }); save_(s, Array.from(m.values()));
  });
  nightly();
}
function shared() { var s = ss_(), db = load_(s); return { admin: APP_URL + 'nihul/#k=' + Core.setting(db, 'key_admin'), home: APP_URL + 'horim/', sheet: s.getUrl() }; }
