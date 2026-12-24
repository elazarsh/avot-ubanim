/* core.js — הלוגיקה של "אבות ובנים".
   אותו קובץ רץ בדפדפן (מיידי, גם בלי קליטה) וב-Apps Script (המקור הקובע).
   db = {שם טבלה: [שורות]}. כל שינוי עובר דרך Core.run. */
var Core = (function () {
  'use strict';

  var TABLES = {
    settings: ['key', 'value'],
    families: ['id', 'name', 'parent1', 'phone1', 'parent2', 'phone2', 'token', 'status', 'consent', 'note', 'created', 'email'],
    children: ['id', 'family_id', 'first', 'last', 'grade', 'card', 'opening', 'joined', 'status', 'food_note', 'note', 'created', 'merged_into'],
    cards: ['id', 'child_id', 'status', 'issued', 'replaced_by'],
    books: ['id', 'name', 'unit', 'units', 'start', 'end', 'siyum', 'rule', 'threshold', 'status', 'plan', 'first', 'pos', 'pace', 'day', 'next_date', 'next_from', 'next_to'],
    sessions: ['id', 'date', 'book_id', 'topic', 'status', 'opened', 'closed', 'note', 'from', 'to'],
    attendance: ['id', 'session_id', 'child_id', 'ts', 'method', 'by', 'canceled'],
    progress: ['id', 'book_id', 'child_id', 'units', 'override', 'by', 'ts', 'done'],
    draws: ['id', 'session_id', 'child_id', 'prize', 'ts', 'by', 'canceled'],
    pizzas: ['id', 'child_id', 'milestone', 'ts', 'by', 'canceled'],
    donations: ['id', 'family_id', 'name', 'amount', 'method', 'purpose', 'date', 'status', 'note', 'by', 'ts'],
    expenses: ['id', 'date', 'category', 'amount', 'note', 'by', 'canceled'],
    requests: ['id', 'type', 'family_id', 'child_id', 'payload', 'status', 'ts', 'handled', 'by'],
    log: ['id', 'ts', 'role', 'by', 'action', 'detail'],
    subs: ['id', 'family_id', 'endpoint', 'topics', 'status', 'ts'],
    messages: ['id', 'ts', 'title', 'body', 'topic', 'audience', 'families', 'status', 'sent', 'by'],
    grands: ['id', 'date', 'prizes', 'status', 'opened', 'closed', 'by'],
    grand_entries: ['id', 'grand_id', 'child_id', 'tickets', 'ts'],
    grand_wins: ['id', 'grand_id', 'child_id', 'prize', 'ts', 'by', 'canceled']
  };

  var DEFAULTS = {
    program: 'אבות ובנים', every: '10', reward: 'פיצה', winners: '4', grand_winners: '4', raffle_skip: '0', absent_alert: '3',
    when: '', announcement: '', manager: '', manager_phone: '', pay_link: '', pay_name: 'פייבוקס',
    donate_text: '', goal: '0', show_goal: '0', grades: 'גן,א,ב,ג,ד,ה,ו,ז,ח', parent_progress: '1', join_open: '1', auto_card: '1', pre_from: '501', topics: 'תזכורת לפני המפגש,אירועים מיוחדים,פרסים והגרלות', push_pub: ''
  };
  var PUBLIC = ['program', 'every', 'reward', 'when', 'announcement', 'manager', 'manager_phone', 'pay_link', 'pay_name',
    'donate_text', 'grades', 'parent_progress', 'join_open', 'topics', 'push_pub'];
  var KEYS = ['key_admin', 'key_helper', 'key_pizza'], SECRETS = ['key_claim', 'push_key']; /* הסודות: קוד הספחים וחתימת ההתראות */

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
  function code(n) { n = int(n); return '61' + pad(n, 4) + pad((n * 37 + 11) % 97, 2); }
  function decode(s) {
    var m = /^61(\d{4})(\d{2})$/.exec(String(s || '').trim());
    if (!m) return 0;
    var n = int(m[1]);
    return n && pad((n * 37 + 11) % 97, 2) === m[2] ? n : 0;
  }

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
  function codeOk(db, card, given) { var s = setting(db, 'key_claim'), n = int(card); return !!s && n > 0 && n <= 9999 && claimCode(s, n) === String(given || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  var NOPE = 'הפרטים לא תואמים. בודקים את המספר ואת הקוד שעל הספח'; /* אותה תשובה תמיד, כדי לא לגלות אם הכרטיס קיים */
  function peek(db, q) {
    if (!codeOk(db, q.card, q.code)) return { ok: false };
    var r = childByCard(db, int(q.card)); if (r.state === 'free') return { ok: true, stamps: 0 };
    if (r.state !== 'ok' || !r.child || r.child.family_id || ['active', 'inactive'].indexOf(r.child.status) < 0) return { ok: false };
    /* השם נמסר רק למי שיש לו את הקוד הסודי מהספח, כדי שההורה לא יקליד אותו שוב */
    var o = { ok: true, stamps: stats(db).by.get(r.child.id).total }; if (r.child.first) { o.first = r.child.first; o.last = r.child.last; } return o;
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

  function nextCard(db, from) { var n = from || 1; while (get(db, 'cards', n)) n++; return n; }
  function childByCard(db, n) {
    var c = get(db, 'cards', n);
    if (!c) return { state: 'free' };
    var k = get(db, 'children', c.child_id);
    return { state: c.status === 'replaced' ? 'replaced' : 'ok', child: k, card: c };
  }
  function assignCard(db, c, child, wanted) {
    var n = wanted ? int(wanted) : nextCard(db);
    if (n < 1 || n > 9999) fail('מספר כרטיס לא תקין');
    var ex = get(db, 'cards', n);
    if (ex && ex.child_id !== child.id) {
      if (c.offlineSafe) n = nextCard(db); else fail('כרטיס ' + n + ' כבר שייך ל' + kidName(get(db, 'children', ex.child_id)));
    }
    if (child.card && int(child.card) !== n && get(db, 'cards', child.card)) put(db, c, 'cards', { id: String(child.card), status: 'replaced', replaced_by: String(n) });
    put(db, c, 'cards', { id: String(n), child_id: child.id, status: 'active', issued: c.day, replaced_by: '' });
    put(db, c, 'children', { id: child.id, card: String(n) });
    return n;
  }

  /* ---------- חישובים ---------- */
  function stats(db) {
    var every = Math.max(1, int(setting(db, 'every'), 10));
    var ses = db.sessions.filter(function (s) { return s.status !== 'canceled'; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.opened < b.opened ? -1 : 1); });
    var here = new Map(), given = new Map(), wins = new Map(), used = new Map(), okSes = {};
    ses.forEach(function (s) { okSes[s.id] = 1; });
    db.attendance.forEach(function (a) { if (live(a) && okSes[a.session_id]) { var m = here.get(a.child_id); if (!m) here.set(a.child_id, m = new Map()); m.set(a.session_id, a); } });
    db.pizzas.forEach(function (p) { if (live(p)) given.set(p.child_id, (given.get(p.child_id) || 0) + 1); });
    db.draws.forEach(function (d) { if (live(d)) wins.set(d.child_id, (wins.get(d.child_id) || 0) + 1); });
    db.grand_entries.forEach(function (e) { var g = get(db, 'grands', e.grand_id); if (g && g.status !== 'canceled') used.set(e.child_id, (used.get(e.child_id) || 0) + int(e.tickets)); });
    var by = new Map();
    db.children.forEach(function (k) {
      var m = here.get(k.id) || new Map(), total = int(k.opening) + m.size, g = given.get(k.id) || 0;
      var streak = 0, missed = 0, broke = false, poss = 0, best = 0, run = 0, last = '';
      ses.forEach(function (s) {
        var at = m.has(s.id);
        if (at) { last = s.date; run++; if (run > best) best = run; }
        else if (s.status !== 'open') run = 0;
        if (s.date >= (k.joined || '') && (at || s.status !== 'open')) poss++;
      });
      for (var i = ses.length - 1; i >= 0; i--) {
        var s = ses[i], at2 = m.has(s.id);
        if (!at2 && s.status === 'open') continue;
        if (at2) { if (missed) break; streak++; } else { if (streak) break; if (s.date < (k.joined || '')) break; missed++; }
      }
      var cards = Math.floor(total / every);
      by.set(k.id, { total: total, count: m.size, inCard: total % every, toNext: every - (total % every), earned: cards, given: g, owed: Math.max(0, cards - g), tickets: Math.max(0, cards - (used.get(k.id) || 0)),
        streak: streak, best: best, missed: missed, last: last, possible: poss, pct: poss ? Math.round(100 * Math.min(m.size, poss) / poss) : 0, wins: wins.get(k.id) || 0, here: m });
    });
    return { every: every, sessions: ses, by: by };
  }

  /* ---------- הספר לפי סדר ההלכות. הלכה נכתבת 20:9, פרק ואז הלכה ---------- */
  function cat() { return typeof Books !== 'undefined' ? Books : typeof require === 'function' ? require('./books.js') : {}; }
  function heb(n) { return n === 15 ? 'טו' : n === 16 ? 'טז' : ['', 'י', 'כ', 'ל'][Math.floor(n / 10)] + ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'][n % 10]; }
  var plans = {};
  function plan(b) {
    var k = b && Object.prototype.hasOwnProperty.call(cat(), b.plan || '') && cat()[b.plan]; if (!k) return null;
    var first = int(b.first) || k.first, key = b.plan + '|' + first; if (plans[key]) return plans[key];
    var p = { id: b.plan, name: k.name, credit: k.credit, site: k.site, first: first, refs: [], at: {}, ch: [] };
    Object.keys(k.chapters).map(Number).sort(function (x, y) { return x - y; }).filter(function (n) { return n >= first; }).forEach(function (n) {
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
        return { child: k, attended: n, pct: ses.length ? Math.round(100 * n / ses.length) : 0, units: tot, done: tot, left: ln, ready: ln === 0, met: met, mine: mine, finished: p.override === 'yes', how: p.override === 'yes' ? 'אישור מנהל' : '', override: p.override === 'yes' ? 'yes' : '', gap: ln };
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
  function raffle(db, sessionId, skip) {
    if (skip == null) skip = int(setting(db, 'raffle_skip'));
    var out = {}, s = need(db, 'sessions', sessionId);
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

  /* ---------- פעולות ---------- */
  var A = {};
  function act(name, roles, run) { A[name] = { roles: roles, run: run }; }
  var ADM = ['admin'], STAFF = ['admin', 'helper'];

  act('session.open', STAFF, function (db, d, c) {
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
    if (d.date !== undefined) u.date = date(d.date);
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
  act('session.close', STAFF, function (db, d, c) { need(db, 'sessions', d.id); put(db, c, 'sessions', { id: d.id, status: 'closed', closed: c.ts }); });

  act('att.mark', STAFF, function (db, d, c) {
    var s = need(db, 'sessions', d.session_id, 'הערב לא נמצא'), k = need(db, 'children', d.child_id, 'הילד לא נמצא');
    if (s.status === 'canceled') fail('הערב בוטל');
    var id = s.id + '|' + k.id, ex = get(db, 'attendance', id);
    if (ex && live(ex)) return { dup: true };
    if (k.status === 'merged') fail('הכרטיס אוחד עם ילד אחר');
    if (k.status === 'inactive') put(db, c, 'children', { id: k.id, status: 'active' }); /* ילד שחזר */
    put(db, c, 'attendance', { id: id, session_id: s.id, child_id: k.id, ts: c.ts, method: clean(d.method, 12) || 'scan', by: c.by, canceled: '' });
    return {};
  });
  /* כרטיס שלא נסרק מעולם נרשם לבד כמשתתף בלי שם. המזהה נגזר מהמספר, ולכן שני מכשירים בלי קליטה יוצרים ילד אחד */
  act('card.scan', STAFF, function (db, d, c) {
    var s = need(db, 'sessions', d.session_id, 'הערב לא נמצא'), n = int(d.card), r, created = false;
    if (s.status === 'canceled') fail('הערב בוטל'); if (n < 1 || n > 9999) fail('מספר כרטיס לא תקין');
    r = childByCard(db, n); if (r.state === 'replaced') fail('כרטיס ' + n + ' הוחלף');
    if (r.state === 'free') {
      if (setting(db, 'auto_card') !== '1') fail('הכרטיס לא רשום');
      r.child = put(db, c, 'children', { id: 'k_' + n, family_id: '', first: '', last: '', grade: '', card: String(n), opening: '0', joined: s.date, status: 'active', created: c.ts });
      put(db, c, 'cards', { id: String(n), child_id: 'k_' + n, status: 'active', issued: c.day, replaced_by: '' }); created = true;
    }
    var m = A['att.mark'].run(db, { session_id: s.id, child_id: r.child.id, method: d.method }, c) || {};
    return { child_id: r.child.id, created: created, dup: !!m.dup };
  });

  /* מאחד משתתף אחד לתוך אחר. לא מוחקים שורות: הישנות מסומנות, והסכומים מחושבים מחדש מהמקור */
  function merge(db, c, from, to) {
    if (from.id === to.id) fail('זה אותו ילד'); if ([from, to].some(function (k) { return k.status === 'merged' || k.status === 'erased'; })) fail('אחד הכרטיסים כבר אוחד או נמחק');
    var every = Math.max(1, int(setting(db, 'every'), 10)), old = to.card, card = from.card;
    db.attendance.filter(function (a) { return a.child_id === from.id && live(a); }).forEach(function (a) {
      var id = a.session_id + '|' + to.id, ex = get(db, 'attendance', id);
      if (!ex || !live(ex)) put(db, c, 'attendance', { id: id, session_id: a.session_id, child_id: to.id, ts: a.ts, method: a.method, by: a.by, canceled: '' });
      put(db, c, 'attendance', { id: a.id, canceled: c.ts });
    });
    db.draws.filter(function (x) { return x.child_id === from.id; }).forEach(function (x) { put(db, c, 'draws', { id: x.id, child_id: to.id }); });
    db.progress.filter(function (x) { return x.child_id === from.id && (int(x.units) || x.override || x.done); }).forEach(function (x) {
      var id = x.book_id + '|' + to.id, ex = get(db, 'progress', id) || {};
      put(db, c, 'progress', { id: id, book_id: x.book_id, child_id: to.id, units: String(Math.max(int(x.units), int(ex.units))), override: ex.override || x.override, by: x.by, ts: x.ts, done: pack(Object.assign(unpack(x.done), unpack(ex.done))) }); put(db, c, 'progress', { id: x.id, units: '0', override: '', done: '' });
    });
    db.grand_wins.filter(function (x) { return x.child_id === from.id; }).forEach(function (x) { put(db, c, 'grand_wins', { id: x.id, child_id: to.id }); });
    db.grand_entries.filter(function (x) { return x.child_id === from.id && int(x.tickets); }).forEach(function (x) {
      var id = x.grand_id + '|' + to.id, ex = get(db, 'grand_entries', id);
      put(db, c, 'grand_entries', { id: id, grand_id: x.grand_id, child_id: to.id, tickets: String(int(x.tickets) + int(ex && ex.tickets)), ts: x.ts }); put(db, c, 'grand_entries', { id: x.id, tickets: '0' });
    });
    db.pizzas.filter(function (x) { return x.child_id === from.id && live(x); }).forEach(function (x) {
      var n = every, ex; while ((ex = get(db, 'pizzas', to.id + '|' + n)) && live(ex)) n += every;
      put(db, c, 'pizzas', { id: to.id + '|' + n, child_id: to.id, milestone: String(n), ts: x.ts, by: x.by, canceled: '' }); put(db, c, 'pizzas', { id: x.id, canceled: c.ts });
    });
    db.cards.filter(function (x) { return x.child_id === from.id; }).forEach(function (x) { put(db, c, 'cards', { id: x.id, child_id: to.id }); });
    if (old && get(db, 'cards', old)) put(db, c, 'cards', { id: old, status: 'replaced', replaced_by: card });
    put(db, c, 'children', { id: to.id, card: card, opening: String(int(to.opening) + int(from.opening)), joined: from.joined && from.joined < to.joined ? from.joined : to.joined, status: 'active' });
    put(db, c, 'children', { id: from.id, status: 'merged', merged_into: to.id, opening: '0', card: '' });
  }
  act('child.merge', ADM, function (db, d, c) { merge(db, c, need(db, 'children', d.from), need(db, 'children', d.to)); });

  /* ---------- הורים ---------- */
  function phoneTaken(db, p) { return db.families.filter(function (f) { return f.status === 'active' && p && (f.phone1 === p || f.phone2 === p); })[0]; }
  act('card.claim', ['public', 'family'], function (db, d, c) {
    var n = int(d.card), p = peek(db, d), r, k, fam; if (!p.ok) fail(NOPE);
    var first = clean(d.first, 40), keep = d.child_id && c.role === 'family' ? need(db, 'children', d.child_id) : null;
    if (keep && keep.family_id !== c.familyId) fail('אין הרשאה');
    if (!keep && !first) fail('חסר שם פרטי');
    if (c.role === 'family') fam = need(db, 'families', c.familyId);
    else {
      if (!d.consent) fail('צריך לאשר את שמירת הפרטים'); var f = d.family || {}, ph = phone(f.phone1);
      if (!clean(f.name) || ph.length < 9) fail('חסר שם משפחה או טלפון תקין');
      if (phoneTaken(db, ph)) return { known: true }; /* טלפון אינו הוכחת זהות: לא מחזירים קישור ולא מחברים */
      fam = addFamily(db, c, { name: f.name, parent1: f.parent1, phone1: f.phone1, email: f.email, consent: true });
    }
    if (c.role === 'family' && db.children.filter(function (x) { return x.family_id === fam.id && x.status === 'active'; }).length >= 12 && !keep) fail('יש כבר 12 ילדים במשפחה');
    r = childByCard(db, n);
    if (keep) { if (r.child) merge(db, c, r.child, keep); else assignCard(db, c, keep, n); return { child_id: keep.id }; }
    if (r.child) k = r.child; else {
      k = put(db, c, 'children', { id: 'k_' + n, card: String(n), opening: '0', joined: c.day, status: 'active', created: c.ts });
      put(db, c, 'cards', { id: String(n), child_id: k.id, status: 'active', issued: c.day, replaced_by: '' });
    }
    put(db, c, 'children', { id: k.id, family_id: fam.id, first: first, last: clean(d.last, 40) || fam.name, grade: grade(db, d.grade) || k.grade, food_note: clean(d.food_note, 120) || k.food_note });
    var out = { child_id: k.id }; if (c.role === 'public') out.token = fam.token; return out;
  });
  /* כניסה ממכשיר נוסף: מספר, קוד מהספח, והטלפון שנרשם. שלושתם ביחד */
  act('card.login', ['public'], function (db, d) {
    var r = codeOk(db, d.card, d.code) && childByCard(db, int(d.card)), f = r && r.state === 'ok' && r.child && r.child.family_id && get(db, 'families', r.child.family_id), p = phone(d.phone);
    if (!f || f.status !== 'active' || p.length < 9 || (f.phone1 !== p && f.phone2 !== p)) fail('הפרטים לא תואמים. בודקים את המספר, את הקוד ואת הטלפון שנרשם');
    return { token: f.token };
  });
  /* איבדו את הקוד או את הקישור: ההורה כותב טלפון. יש מייל, הקישור נשלח אליו לבד. אין מייל, האחראי שולח בלחיצה לטלפון הרשום.
     התשובה תמיד אותו דבר, כדי לא לגלות אילו טלפונים רשומים */
  act('family.recover', ['public'], function (db, d, c) {
    var f = phone(d.phone).length >= 9 && phoneTaken(db, phone(d.phone)); if (!f) return {};
    if (!db.requests.some(function (r) { return r.type === 'resend' && r.family_id === f.id && (r.status === 'open' || r.status === 'mail'); }))
      put(db, c, 'requests', { id: 'q_' + c.id, type: 'resend', family_id: f.id, child_id: '', payload: '{}', status: f.email ? 'mail' : 'open', ts: c.ts });
    return {};
  });
  act('family.email', ['family'], function (db, d, c) { put(db, c, 'families', { id: c.familyId, email: email(d.email) }); });
  act('child.rename', ['family'], function (db, d, c) {
    var k = need(db, 'children', d.id); if (k.family_id !== c.familyId || k.status === 'merged' || k.status === 'erased') fail('אין הרשאה');
    var u = { id: k.id, first: clean(d.first, 40) || fail('חסר שם פרטי') };
    if (d.last !== undefined) u.last = clean(d.last, 40) || fail('חסר שם משפחה');
    if (d.grade !== undefined) u.grade = grade(db, d.grade); if (d.food_note !== undefined) u.food_note = clean(d.food_note, 120);
    put(db, c, 'children', u);
  });

  /* ---------- הודעות והתראות. ההתראה עצמה ריקה, והתוכן נמשך מהשרת, כדי ששום פרט לא יעבור דרך גוגל או אפל ---------- */
  function topicsOf(db) { return setting(db, 'topics').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
  function audience(db, who, st) {
    /* מחזיר את המשפחות לפי הקבוצה שנבחרה */
    st = st || stats(db); var last = st.sessions[st.sessions.length - 1], alert = int(setting(db, 'absent_alert'), 3), m = /^grade:(.+)$/.exec(who || ''), out = {};
    db.children.forEach(function (k) {
      if (k.status !== 'active' || !k.family_id) return; var x = st.by.get(k.id);
      if (who === 'all' || (who === 'tonight' && last && x.here.has(last.id)) || (who === 'missing' && last && !x.here.has(last.id)) || (who === 'absent' && x.missed >= alert) || (who === 'reward' && x.owed > 0) || (m && k.grade === m[1])) out[k.family_id] = 1;
    });
    return Object.keys(out);
  }
  function inbox(db, famId) {
    return db.messages.filter(function (m) { return m.status !== 'canceled' && (m.audience === 'all' || (',' + m.families + ',').indexOf(',' + famId + ',') >= 0); })
      .sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).slice(0, 12).map(function (m) { return pick(m, ['id', 'ts', 'title', 'body', 'topic']); });
  }
  /* מה להציג בהתראה: רק נושאים שהמכשיר הזה בחר, מאז שנרשם וב-12 השעות שבהן התראה עוד יכולה להגיע. המכשיר מדלג על מה שכבר הציג */
  function pushed(db, famId, endpoint, now) {
    var l = inbox(db, famId), s = endpoint && db.subs.filter(function (x) { return x.family_id === famId && x.status === 'active' && x.endpoint === endpoint; })[0]; if (!s) return l.slice(0, 1);
    var from = Math.max(new Date(s.ts) - 9e5, new Date(now) - 432e5); /* רבע שעה מרווח, כי שעון של טלפון יכול לזוז */
    return l.filter(function (m) { return (',' + s.topics + ',').indexOf(',' + m.topic + ',') >= 0 && new Date(m.ts) >= from; }).slice(0, 3);
  }
  act('message.send', ADM, function (db, d, c) {
    var id = 'm_' + c.id; if (get(db, 'messages', id)) return { id: id };
    var title = clean(d.title, 60) || fail('חסרה כותרת'), who = String(d.audience || 'all'), topic = clean(d.topic, 40), f = audience(db, who);
    if (topicsOf(db).indexOf(topic) < 0) fail('בוחרים נושא'); if (!f.length) fail('אין משפחות בקבוצה הזאת');
    put(db, c, 'messages', { id: id, ts: c.ts, title: title, body: clean(d.body, 300), topic: topic, audience: who, families: who === 'all' ? '' : f.join(','), status: 'queued', sent: '', by: c.by });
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
    var p1 = phone(f.phone1), p2 = phone(f.phone2), name = clean(f.name);
    var ex = db.families.filter(function (x) { return x.status !== 'erased' && ((p1 && (x.phone1 === p1 || x.phone2 === p1)) || (p2 && (x.phone1 === p2 || x.phone2 === p2))); })[0];
    if (ex) return ex;
    if (!name) fail('חסר שם משפחה');
    return put(db, c, 'families', { id: 'f_' + c.id + (i ? '_' + i : ''), name: name, parent1: clean(f.parent1), phone1: p1, parent2: clean(f.parent2), phone2: p2,
      token: c.token('f' + (i || '')), status: 'active', consent: f.consent ? c.ts : '', note: '', created: c.ts, email: email(f.email) });
  }
  function grade(db, g) { g = clean(g, 6).replace(/^כיתה\s*/, '').replace(/['׳"״]/g, ''); return setting(db, 'grades').split(',').indexOf(g) >= 0 ? g : ''; }
  function addChild(db, c, d, fam, i) {
    var first = clean(d.first, 40), last = clean(d.last, 40) || (fam ? fam.name : '');
    if (!first) fail('חסר שם פרטי'); if (!last) fail('חסר שם משפחה');
    var id = 'c_' + c.id + (i ? '_' + i : '');
    if (get(db, 'children', id)) return get(db, 'children', id);
    var k = put(db, c, 'children', { id: id, family_id: fam ? fam.id : '', first: first, last: last, grade: grade(db, d.grade),
      opening: String(Math.max(0, Math.min(9999, int(d.opening)))), joined: isDate(d.joined) ? d.joined : c.day, status: 'active', food_note: clean(d.food_note, 120), note: clean(d.note, 200), created: c.ts });
    assignCard(db, c, k, d.card);
    return k;
  }
  act('child.add', STAFF, function (db, d, c) {
    if (get(db, 'children', 'c_' + c.id)) return { id: 'c_' + c.id };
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
      var dup = db.children.some(function (k) { return k.status !== 'erased' && k.first === first && k.last === last && k.grade === grade(db, r.grade); });
      if (dup) { skipped.push(first + ' ' + last); return; }
      var fam = p ? addFamily(db, c, { name: last, parent1: r.parent1, phone1: p, phone2: r.phone2, parent2: r.parent2 }, i + 1) : null;
      addChild(db, c, r, fam, i + 1); added++;
    });
    return { added: added, skipped: skipped };
  });
  act('child.update', ADM, function (db, d, c) {
    var k = need(db, 'children', d.id), u = { id: k.id };
    if (d.first !== undefined) u.first = clean(d.first, 40) || fail('חסר שם פרטי');
    if (d.last !== undefined) u.last = clean(d.last, 40) || fail('חסר שם משפחה');
    if (d.grade !== undefined) u.grade = grade(db, d.grade);
    if (d.opening !== undefined) u.opening = String(Math.max(0, int(d.opening)));
    if (d.food_note !== undefined) u.food_note = clean(d.food_note, 120);
    if (d.note !== undefined) u.note = clean(d.note, 200);
    if (d.status !== undefined && ['active', 'inactive'].indexOf(d.status) >= 0) u.status = d.status;
    if (d.family_id !== undefined) { if (d.family_id) need(db, 'families', d.family_id); u.family_id = d.family_id; }
    if (d.family) u.family_id = addFamily(db, c, d.family).id;
    put(db, c, 'children', u);
  });
  act('child.card', STAFF, function (db, d, c) { return { card: assignCard(db, c, need(db, 'children', d.id), d.card) }; });
  act('child.erase', ADM, function (db, d, c) {
    /* מחיקת פרטים אישיים לבקשת הורה. הנוכחות נשארת כמספר בלי שם */
    var k = need(db, 'children', d.id), f = k.family_id;
    var ids = {}, queue = [k.id], cur; while ((cur = queue.pop())) { ids[cur] = 1; db.children.forEach(function (x) { if (x.merged_into === cur && !ids[x.id]) queue.push(x.id); }); } /* גם מי שאוחד לתוכו, בשרשרת */
    Object.keys(ids).forEach(function (id) { put(db, c, 'children', { id: id, first: 'נמחק', last: '', food_note: '', note: '', family_id: '' }); });
    put(db, c, 'children', { id: k.id, status: 'erased' });
    db.requests.forEach(function (r) { if (ids[r.child_id]) put(db, c, 'requests', { id: r.id, payload: '{}', status: r.status === 'open' ? 'declined' : r.status }); });
    if (f && !db.children.some(function (x) { return x.family_id === f; })) {
      var fam = get(db, 'families', f), tel = [fam.phone1, fam.phone2].filter(Boolean);
      db.requests.forEach(function (r) { if (r.type === 'join' && r.status === 'open') { var q = {}; try { q = JSON.parse(r.payload).family || {}; } catch (e) { } if (tel.indexOf(q.phone1) >= 0 || (q.phone2 && tel.indexOf(q.phone2) >= 0)) put(db, c, 'requests', { id: r.id, payload: '{}', status: 'declined' }); } });
      put(db, c, 'families', { id: f, name: 'נמחק', parent1: '', phone1: '', parent2: '', phone2: '', note: '', token: '', email: '', status: 'erased' });
      db.requests.forEach(function (r) { if (r.family_id === f) put(db, c, 'requests', { id: r.id, payload: '{}' }); });
      db.donations.forEach(function (r) { if (r.family_id === f) put(db, c, 'donations', { id: r.id, name: 'נמחק', note: '' }); });
      db.subs.forEach(function (s) { if (s.family_id === f) put(db, c, 'subs', { id: s.id, status: 'off', endpoint: '' }); });
    }
  });
  act('grades.promote', ADM, function (db, d, c) {
    var g = setting(db, 'grades').split(','), n = 0, out = 0;
    db.children.forEach(function (k) {
      if (k.status !== 'active' || !k.grade) return;
      var i = g.indexOf(k.grade); if (i < 0) return;
      if (i + 1 < g.length) { put(db, c, 'children', { id: k.id, grade: g[i + 1] }); n++; } else { put(db, c, 'children', { id: k.id, status: 'inactive' }); out++; }
    });
    return { promoted: n, graduated: out };
  });
  act('family.update', ADM, function (db, d, c) {
    var f = need(db, 'families', d.id), u = { id: f.id };
    ['name', 'parent1', 'parent2'].forEach(function (x) { if (d[x] !== undefined) u[x] = clean(d[x]); });
    ['phone1', 'phone2'].forEach(function (x) { if (d[x] !== undefined) u[x] = phone(d[x]); });
    if (d.note !== undefined) u.note = clean(d.note, 200);
    if (d.rotate) u.token = c.token('r');
    put(db, c, 'families', u);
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
    if (c.role === 'family') { if (k.family_id !== c.familyId) fail('אין הרשאה'); if (setting(db, 'parent_progress') !== '1') fail('העדכון סגור כרגע'); if (b.status !== 'active') fail('הספר כבר הסתיים'); }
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
    if (d.override !== undefined && c.role === 'admin') u.override = ['yes', 'no'].indexOf(d.override) >= 0 ? d.override : '';
    put(db, c, 'progress', u);
  });

  act('draw.win', STAFF, function (db, d, c) {
    var id = 'd_' + c.id; if (get(db, 'draws', id)) return;
    var a = get(db, 'attendance', d.session_id + '|' + d.child_id);
    if (!a || !live(a)) fail('הילד לא מסומן כנוכח');
    if (db.draws.some(function (x) { return x.session_id === d.session_id && x.child_id === d.child_id && live(x); })) fail('הילד כבר זכה הערב');
    put(db, c, 'draws', { id: id, session_id: d.session_id, child_id: d.child_id, prize: clean(d.prize), ts: c.ts, by: c.by, canceled: '' });
  });
  act('draw.void', STAFF, function (db, d, c) { need(db, 'draws', d.id); put(db, c, 'draws', { id: d.id, canceled: c.ts }); });

  act('grand.save', ADM, function (db, d, c) {
    var id = d.id || 'g_' + c.id, day = date(d.date), ex = d.id && need(db, 'grands', d.id);
    if (ex && ex.status !== 'planned') fail('ההגרלה הזאת כבר נפתחה');
    if (db.grands.some(function (g) { return g.id !== id && g.date === day && g.status !== 'canceled'; })) fail('כבר יש הגרלה גדולה בתאריך הזה');
    put(db, c, 'grands', { id: id, date: day, prizes: d.prizes === undefined ? undefined : clean(d.prizes, 300), status: 'planned', by: c.by }); return { id: id };
  });
  act('grand.open', ADM, function (db, d, c) {
    var g = need(db, 'grands', d.id), l; if (g.status === 'open') return {}; if (g.status !== 'planned') fail('ההגרלה הזאת כבר הסתיימה או בוטלה');
    if (db.grands.some(function (x) { return x.status === 'open'; })) fail('יש הגרלה גדולה אחרת שעוד פתוחה');
    l = grandNow(db); if (!l.length) fail('עוד אין ילד שמילא כרטיסייה מאז ההגרלה הקודמת');
    l.forEach(function (x) { put(db, c, 'grand_entries', { id: g.id + '|' + x.child.id, grand_id: g.id, child_id: x.child.id, tickets: String(x.tickets), ts: c.ts }); });
    put(db, c, 'grands', { id: g.id, status: 'open', opened: c.ts });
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

  act('pizza.give', ['admin', 'helper', 'pizza'], function (db, d, c) {
    var k = need(db, 'children', d.child_id), x = stats(db).by.get(k.id), n = int(d.milestone) || (x.given + 1) * int(setting(db, 'every'), 10), id = k.id + '|' + n, ex = get(db, 'pizzas', id);
    if (ex && live(ex)) return { dup: true };
    if (x.owed < 1) fail(kidName(k) + ' לא זכאי כרגע');
    put(db, c, 'pizzas', { id: id, child_id: k.id, milestone: String(n), ts: c.ts, by: c.by, canceled: '' });
  });
  act('pizza.undo', ['admin', 'helper', 'pizza'], function (db, d, c) { need(db, 'pizzas', d.id); put(db, c, 'pizzas', { id: d.id, canceled: c.ts }); });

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
      var f = p.family || {}, kids = (p.kids || []).slice(0, 10).map(function (k) { return { first: clean(k.first, 40), last: clean(k.last, 40), grade: grade(db, k.grade), food_note: clean(k.food_note, 120) }; }).filter(function (k) { return k.first; });
      if (!p.consent) fail('צריך לאשר את שמירת הפרטים');
      if (!clean(f.name) || phone(f.phone1).length < 9) fail('חסר שם משפחה או טלפון תקין');
      if (!kids.length) fail('צריך לרשום לפחות ילד אחד');
      out = { family: { name: clean(f.name), parent1: clean(f.parent1), phone1: phone(f.phone1), parent2: clean(f.parent2), phone2: phone(f.phone2), consent: true }, kids: kids };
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
          if (ex) { if (!ex.family_id) put(db, c, 'children', { id: ex.id, family_id: fam.id }); if (k.food_note) put(db, c, 'children', { id: ex.id, food_note: k.food_note }); return; }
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
      if (!(k in DEFAULTS)) return;
      var v = clean(d.values[k], 400);
      if (k === 'pay_link' && v && !/^https:\/\/[^\s"'<>]+$/.test(v)) fail('קישור התשלום חייב להתחיל ב-https');
      if (k === 'every') v = String(Math.max(1, Math.min(100, int(v, 10))));
      if (k === 'winners' || k === 'grand_winners') v = String(Math.max(1, Math.min(20, int(v, 4))));
      if (k === 'manager_phone') v = phone(v);
      put(db, c, 'settings', { key: k, value: v });
    });
  });
  act('key.rotate', ADM, function (db, d, c) { if (['key_helper', 'key_pizza'].indexOf(d.key) < 0) fail('מפתח לא מוכר'); put(db, c, 'settings', { key: d.key, value: c.token(d.key) }); });

  /* ליומן נכנסים רק מזהים ומצבים. שמות, טלפונים וטקסט חופשי לא, כדי שמחיקת פרטים לבקשת הורה תהיה מלאה */
  function logDetail(d, out) {
    var o = {};
    ['id', 'child_id', 'grand_id', 'session_id', 'book_id', 'family_id', 'card', 'date', 'status', 'approve', 'units', 'override', 'milestone', 'key', 'type', 'from', 'to', 'topic', 'audience'].forEach(function (k) { if (d[k] !== undefined && d[k] !== '' && typeof d[k] !== 'object') o[k] = String(d[k]).slice(0, 60); });
    if (!o.id && !o.child_id && out && out.id) o.id = String(out.id);
    return o;
  }

  /* ---------- הרצה ---------- */
  function run(db, a, ctx) {
    var def = A[a.type]; if (!def) fail('פעולה לא מוכרת');
    if (def.roles.indexOf(ctx.role) < 0) fail('אין הרשאה לפעולה הזאת');
    if (!/^[\w-]{6,40}$/.test(a.id || '')) fail('מזהה פעולה לא תקין');
    var c = { id: a.id, role: ctx.role, by: ctx.by || ctx.role, familyId: ctx.familyId, changes: ctx.changes, token: ctx.token || function (s) { return 'tmp_' + a.id + s; }, offlineSafe: ctx.offlineSafe };
    c.ts = a.ts && Math.abs(new Date(a.ts) - new Date(ctx.now)) < 14 * 864e5 ? a.ts : ctx.now;
    c.now = ctx.now; c.day = isDate(a.day) ? a.day : c.ts.slice(0, 10);
    var out = def.run(db, a.data || {}, c) || {};
    if (a.type.indexOf('att.') !== 0 && a.type !== 'card.scan' && a.type !== 'card.login' && ctx.changes) put(db, c, 'log', { id: a.id, ts: c.ts, role: ctx.role, by: c.by, action: a.type, detail: JSON.stringify(Object.assign(logDetail(a.data || {}, out), c.familyId ? { family_id: c.familyId } : {})) });
    return out;
  }

  function auth(db, key) {
    key = String(key || '');
    if (key === 'join') return { role: 'public', by: 'הרשמה' };
    if (key.length < 12) return null;
    if (key === setting(db, 'key_admin')) return { role: 'admin', by: 'מנהל' };
    if (key === setting(db, 'key_helper')) return { role: 'helper', by: 'עוזר' };
    if (key === setting(db, 'key_pizza')) return { role: 'pizza', by: 'אחראי פיצה' };
    var f = db.families.filter(function (x) { return x.token === key && x.status === 'active'; })[0];
    return f ? { role: 'family', familyId: f.id, by: 'הורה' } : null;
  }

  function pick(o, ks) { var r = {}; ks.forEach(function (k) { r[k] = o[k]; }); return r; }
  function pub(db) { var s = {}; PUBLIC.forEach(function (k) { s[k] = setting(db, k); }); return s; }

  function kidCard(db, k, st) {
    var x = st.by.get(k.id), r = pick(x, ['total', 'count', 'inCard', 'toNext', 'earned', 'given', 'owed', 'streak', 'best', 'pct', 'wins', 'last', 'tickets']);
    r.grand_prizes = db.grand_wins.filter(function (w) { return w.child_id === k.id && live(w); }).map(function (w) { return { date: w.ts.slice(0, 10), prize: w.prize }; });
    r.id = k.id; r.first = k.first; r.last = k.last; r.grade = k.grade; r.card = k.card; r.opening = int(k.opening); r.food_note = k.food_note;
    r.stamps = st.sessions.filter(function (s) { return x.here.has(s.id); }).map(function (s) { return s.date; });
    r.history = st.sessions.filter(function (s) { return s.date >= (k.joined || '') || x.here.has(s.id); }).slice(-60).map(function (s) { return { id: s.id, date: s.date, topic: s.topic, open: s.status === 'open', here: x.here.has(s.id) }; }).reverse();
    r.prizes = db.draws.filter(function (d) { return d.child_id === k.id && live(d); }).map(function (d) { var s = get(db, 'sessions', d.session_id); return { date: s ? s.date : '', prize: d.prize }; });
    r.pizzas = db.pizzas.filter(function (p) { return p.child_id === k.id && live(p); }).map(function (p) { return { milestone: p.milestone, ts: p.ts }; });
    r.books = db.books.map(function (b) {
      var rep = bookReport(db, b.id, st), row = rep.rows.filter(function (q) { return q.child.id === k.id; })[0];
      return row && { id: b.id, name: b.name, unit: b.unit, total: int(b.units), rule: b.rule, status: b.status, siyum: b.siyum, sessions: rep.sessions, attended: row.attended, pct: row.pct, units: row.units, finished: row.finished, gap: row.gap,
        plan: rep.plan ? b.plan : '', first: b.first, left: row.left, done: row.mine ? pack(row.mine) : '', met: row.met ? pack(row.met) : '' };
    }).filter(Boolean);
    return r;
  }

  function view(db, ctx) {
    var v = { role: ctx.role, settings: pub(db) }, st;
    if (ctx.role === 'public') return v;
    if (ctx.role === 'admin') {
      var d = {}; for (var t in TABLES) if (t !== 'log' && t !== 'subs') d[t] = db[t];
      d.settings = db.settings.filter(function (s) { return s.key !== 'push_key'; });
      v.subs = db.subs.filter(function (s) { return s.status === 'active'; }).map(function (s) { return pick(s, ['family_id', 'topics']); });
      v.db = d; v.log = db.log.slice(-60).reverse(); return v;
    }
    if (ctx.role === 'helper') {
      v.db = empty(); v.db.settings = db.settings.filter(function (s) { return KEYS.concat(SECRETS).indexOf(s.key) < 0; });
      v.db.children = db.children.filter(function (k) { return k.status !== 'erased' && k.status !== 'merged'; }).map(function (k) { var r = pick(k, TABLES.children); r.note = ''; r.family_id = ''; r.food_note = k.food_note ? 'לבדוק עם המנהל' : ''; return r; });
      ['cards', 'books', 'sessions', 'attendance', 'draws', 'pizzas'].forEach(function (t2) { v.db[t2] = db[t2]; });
      return v;
    }
    st = stats(db);
    if (ctx.role === 'pizza') {
      v.kids = db.children.filter(function (k) { return k.status === 'active'; }).map(function (k) { var x = st.by.get(k.id); return { id: k.id, first: k.first, last: k.last, grade: k.grade, card: k.card, owed: x.owed, given: x.given, toNext: x.toNext, food: !!k.food_note }; })
        .filter(function (k) { return k.owed > 0 || k.toNext <= 2 || k.given > 0; });
      var recent = new Date(new Date(ctx.now) - 864e5).toISOString();
      v.given = db.pizzas.filter(function (p) { return live(p) && p.ts > recent; }).map(function (p) { return pick(p, ['id', 'child_id', 'milestone', 'ts']); });
      return v;
    }
    var f = get(db, 'families', ctx.familyId);
    v.family = pick(f, ['id', 'name', 'parent1', 'phone1', 'parent2', 'phone2', 'email']);
    v.kids = db.children.filter(function (k) { return k.family_id === f.id && k.status !== 'erased' && k.status !== 'merged'; }).map(function (k) { return kidCard(db, k, st); });
    v.donations = db.donations.filter(function (x) { return x.family_id === f.id; }).map(function (x) { return pick(x, ['id', 'amount', 'method', 'purpose', 'date', 'status']); });
    v.messages = inbox(db, f.id);
    v.topics = db.subs.filter(function (x) { return x.family_id === f.id && x.status === 'active'; }).map(function (x) { return pick(x, ['id', 'topics']); });
    v.requests = db.requests.filter(function (x) { return x.family_id === f.id; }).slice(-10).map(function (x) { return pick(x, ['id', 'type', 'child_id', 'payload', 'status', 'ts']); });
    v.sessions = st.sessions.slice(-8).reverse().map(function (s) { var r = pick(s, ['id', 'date', 'topic', 'status']); r.count = present(db, s.id).length; return r; });
    var ng = nextGrand(db, String(ctx.now).slice(0, 10)); v.grand = ng ? { date: ng.date } : null;
    var ab = db.books.filter(function (b) { return b.status === 'active' && plan(b); })[0], os = db.sessions.filter(function (s) { return s.status === 'open' && ab && s.book_id === ab.id && s.from; })[0];
    v.next = ab ? os ? { book_id: ab.id, date: os.date, from: os.from, to: os.to, open: true } : nextStudy(db, ab, String(ctx.now).slice(0, 10)) : null;
    if (setting(db, 'show_goal') === '1' && int(setting(db, 'goal')) > 0) v.fund = { goal: int(setting(db, 'goal')), raised: funds(db).inn };
    return v;
  }
  function funds(db) {
    var i = 0, o = 0, w = 0;
    db.donations.forEach(function (d) { if (d.status === 'confirmed') i += +d.amount; else if (d.status === 'declared') w += +d.amount; });
    db.expenses.forEach(function (e) { if (live(e)) o += +e.amount; });
    return { inn: i, out: o, wait: w, balance: i - o };
  }

  /* נקודת כניסה אחת לשרת: זיהוי, הרצת פעולות, תשובה */
  function handle(db, req, env) {
    var ctx = auth(db, req.key);
    if (!ctx) return { ok: false, error: 'auth', message: 'הקישור לא תקין או שהוחלף. מבקשים קישור חדש מהאחראי' };
    ctx.now = env.now; ctx.token = env.token; ctx.changes = new Map(); ctx.offlineSafe = true;
    if (req.by && ctx.role !== 'family' && ctx.role !== 'public') ctx.by = ctx.by + ' · ' + clean(req.by, 20);
    if (req.inbox) return ctx.role === 'family' ? { ok: true, role: 'family', messages: pushed(db, ctx.familyId, req.sub, env.now) } : { ok: false, error: 'auth', message: '' }; /* בשביל ההתראה: בלי שום נתון אחר */
    var results = (req.actions || []).slice(0, ctx.role === 'public' ? 1 : ctx.role === 'family' ? 5 : 300).map(function (a) {
      try { return { id: a.id, ok: true, out: run(db, a, ctx) }; } catch (e) { return { id: a && a.id, ok: false, error: e.user ? e.message : 'שגיאה: ' + e.message }; }
    });
    var out = { ok: true, role: ctx.role, results: results, changes: Array.from(ctx.changes.values()) };
    /* דופק: בזמן ערב פתוח שולחים רק את מה שהשתנה בערב הזה, כדי לא להעמיס על הקליטה */
    if (req.pulse && (ctx.role === 'admin' || ctx.role === 'helper')) {
      out.pulse = { session: get(db, 'sessions', req.pulse) || null, kids: db.children.length, attendance: db.attendance.filter(function (a) { return a.session_id === req.pulse; }), draws: db.draws.filter(function (x) { return x.session_id === req.pulse; }) };
    } else out.view = view(db, ctx);
    if (req.claim && out.view && (ctx.role === 'public' || ctx.role === 'family')) out.view.claim = peek(db, req.claim);
    return out;
  }

  /* ---------- טבלאות שטוחות ל-BI ---------- */
  function bi(db, clock) {
    clock = clock || String;
    var st = stats(db), T = {}, bookName = function (id) { var b = get(db, 'books', id); return b ? b.name : ''; }, fam = function (id) { var f = get(db, 'families', id); return f ? f.name : ''; };
    T['BI נוכחות'] = [['תאריך', 'שנה', 'חודש', 'ספר', 'נושא', 'מספר כרטיס', 'ילד', 'כיתה', 'משפחה', 'אופן סימון', 'שעה', 'נוכחות']];
    st.sessions.forEach(function (s) { present(db, s.id).forEach(function (a) { var k = get(db, 'children', a.child_id); if (k) T['BI נוכחות'].push([s.date, +s.date.slice(0, 4), +s.date.slice(5, 7), bookName(s.book_id), s.topic, +k.card, kidName(k), k.grade, fam(k.family_id), a.method, clock(a.ts), 1]); }); });
    T['BI ילדים'] = [['מספר כרטיס', 'ילד', 'כיתה', 'משפחה', 'סטטוס', 'הצטרף', 'סך חתימות', 'מפגשים במערכת', 'אחוז נוכחות', 'רצף נוכחי', 'רצף שיא', 'חיסורים רצופים', 'נוכחות אחרונה', 'פיצות שהגיעו', 'פיצות שניתנו', 'פיצות ממתינות', 'זכיות בהגרלה', 'כרטיסים להגרלה הגדולה']];
    db.children.forEach(function (k) { if (k.status === 'erased' || k.status === 'merged') return; var x = st.by.get(k.id); T['BI ילדים'].push([+k.card, kidName(k), k.grade, fam(k.family_id), k.status === 'active' ? 'פעיל' : 'לא פעיל', k.joined, x.total, x.count, x.pct / 100, x.streak, x.best, x.missed, x.last, x.earned, x.given, x.owed, x.wins, x.tickets]); });
    T['BI הגרלה גדולה'] = [['תאריך', 'מצב', 'מספר כרטיס', 'ילד', 'כיתה', 'משפחה', 'כרטיסי הגרלה', 'זכה', 'פרס']];
    db.grands.forEach(function (g) { if (g.status === 'canceled') return; var w = {}; grandWins(db, g.id).forEach(function (x) { w[x.child_id] = x; }); db.grand_entries.forEach(function (e) { var k = get(db, 'children', e.child_id); if (e.grand_id === g.id && int(e.tickets) && k) T['BI הגרלה גדולה'].push([g.date, g.status === 'done' ? 'הסתיימה' : 'פתוחה', +k.card, kidName(k), k.grade, fam(k.family_id), int(e.tickets), w[k.id] ? 'כן' : 'לא', w[k.id] ? w[k.id].prize : '']); }); });
    T['BI מפגשים'] = [['תאריך', 'ספר', 'נושא', 'נוכחים', 'חדשים', 'זוכים', 'סטטוס']];
    st.sessions.forEach(function (s) { var p = present(db, s.id); T['BI מפגשים'].push([s.date, bookName(s.book_id), s.topic, p.length, db.children.filter(function (k) { return k.joined === s.date; }).length, db.draws.filter(function (d) { return d.session_id === s.id && live(d); }).map(function (d) { return kidName(get(db, 'children', d.child_id)); }).join(', '), s.status === 'open' ? 'פתוח' : 'סגור']); });
    T['BI סיום ספרים'] = [['ספר', 'ילד', 'כיתה', 'משפחה', 'מפגשים שהגיע', 'מפגשים בספר', 'אחוז נוכחות', 'יחידות שלמד', 'יחידות בספר', 'סיים', 'נקבע לפי', 'כמה חסר']];
    db.books.forEach(function (b) { var r = bookReport(db, b.id, st); r.rows.forEach(function (q) { T['BI סיום ספרים'].push([b.name, kidName(q.child), q.child.grade, fam(q.child.family_id), q.attended, r.sessions, q.pct / 100, q.units, int(b.units), q.finished ? 'כן' : 'לא', q.how, q.gap]); }); });
    T['BI כספים'] = [['תאריך', 'סוג', 'קטגוריה', 'שם', 'אמצעי', 'סכום', 'סטטוס']];
    db.donations.forEach(function (d) { if (d.status !== 'canceled') T['BI כספים'].push([d.date, 'תרומה', d.purpose, d.name, d.method, +d.amount, d.status === 'confirmed' ? 'התקבל' : 'ממתין לאישור']); });
    db.expenses.forEach(function (e) { if (live(e)) T['BI כספים'].push([e.date, 'הוצאה', e.category, e.note, '', -e.amount, 'שולם']); });
    return T;
  }

  return { TABLES: TABLES, DEFAULTS: DEFAULTS, KEYS: KEYS, empty: empty, get: get, put: put, setting: setting, run: run, handle: handle, auth: auth, view: view, stats: stats, bookReport: bookReport,
    plan: plan, span: span, spanItems: spanItems, spanLabel: spanLabel, chunk: chunk, pack: pack, unpack: unpack, nextStudy: nextStudy, books: cat, heb: heb,
    present: present, raffle: raffle, grandPool: grandPool, grandNow: grandNow, grandWins: grandWins, nextGrand: nextGrand, childByCard: childByCard, nextCard: nextCard, claimCode: claimCode, sha256: sha256, audience: audience, inbox: inbox, merge: merge, SECRETS: SECRETS, code: code, decode: decode, funds: funds, bi: bi, kidName: kidName, kidCard: kidCard, live: live, int: int, phone: phone, clean: clean };
})();
if (typeof module !== 'undefined') module.exports = Core;
