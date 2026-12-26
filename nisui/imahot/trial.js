/* trial.js — סביבת ניסוי: אותו קוד, והמאגר כולו בטלפון. אין שרת ואין שמות אמיתיים. נטען רק ב-dist/nisui */
'use strict';
const Trial = (() => {
  /* מאגר מגרסת ניסוי קודמת מתחיל מחדש, כולל התאריך ומה שחיכה לשמירה */
  const SEED = '4'; try { if (localStorage.getItem('imnisui:db') && localStorage.getItem('imnisui:seed') !== SEED) Object.keys(localStorage).filter(k => k.startsWith('imnisui:')).forEach(k => localStorage.removeItem(k)); localStorage.setItem('imnisui:seed', SEED); } catch { }
  const RD = Date, DAYS = 'imnisui:days', DB = 'imnisui:db', days = () => +localStorage.getItem(DAYS) || 0;
  /* ״שבוע קדימה״: כל השעונים באפליקציה זזים יחד */
  window.Date = class Date extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + days() * 864e5); } static now() { return RD.now() + days() * 864e5; } };
  /* גלויים בכוונה: הנתונים בדויים, וכך כרטיס מודפס עובד גם אחרי התחלה מחדש */
  const key = r => ('imnisui' + r + '0'.repeat(32)).slice(0, 32), keys = { admin: key('admin'), helper: key('helper'), pizza: key('pizza') }, CLAIM = 'imnisui-cards';
  const FIRST = 'הודיה,שירה,אביגיל,רות,נעמי,תהילה,אסתר,רבקה,מרים,שקד,אפרת,יעל,הדס,טליה,רחל,לאה,תמר,חנה,נעמה,רוני,איילת,מיכל,דבורה,שרה'.split(','), LAST = 'כהן,לוי,מזרחי,פרץ,ביטון,דהן,אברהם,פרידמן,שפירא,אזולאי,מלכה,כץ'.split(',');
  const MORE = 'אורית,נטע,אליה,עדי,רננה,צופיה,הילה,אביטל,שולמית,מעיין,אלה,יסכה,נגה'.split(',');
  /* השם שמודפס על כרטיס 1 עד 16, גם אם הילד עוד לא במאגר */
  const nameOf = n => n <= 16 ? FIRST[n - 1] + ' ' + LAST[((n - 1) * 5) % LAST.length] : '';
  const at = n => { const d = new Date(); d.setDate(d.getDate() + n); return today(d); };
  function seed() {
    const db = Core.empty(), put = (t, o) => Core.put(db, {}, t, o); Object.entries({ ...Core.DEFAULTS, program: 'אמהות ובנות', when: 'כל יום רביעי בערב', manager: 'האחראית', paper: '1', printed: '37', key_admin: keys.admin, key_pizza: keys.pizza, key_claim: CLAIM }).forEach(([key, value]) => put('settings', { key, value }));
    put('books', { id: 'b1', name: 'פניני הלכה, שבת ב׳', plan: 'ph-shabbat-2', first: '15', pos: '20:9', pace: '4', day: '3', unit: 'הלכות', units: String(Core.plan({ plan: 'ph-shabbat-2', first: '15' }).refs.length), start: at(-60), rule: 'plan', threshold: '75', status: 'active' });
    /* מותאם לכרטיסים 1 עד 16 שכבר הודפסו עם שמות: 11, 12, 15 ו-16 עוד לא במאגר, 13 הוחלף ו-14 בוטל */
    const kid = (n, first, last, x = {}) => { const id = 'n' + n; put('children', { id, first, last, card: String(n), opening: '0', joined: at(0), status: 'active', created: at(0), ...x }); put('cards', { id: String(n), child_id: id, status: 'active', issued: at(0) }); return id; };
    FIRST.forEach((first, i) => { const n = i + 1; if ([11, 12, 14, 15, 16].includes(n)) return; kid(n === 13 ? 28 : n, first, LAST[(i * 5) % LAST.length], { grade: i % 5 ? 'אבגדהוז'[i % 7] : '', grade_on: i % 5 ? at(0) : '', sex: first === 'תמר' || first === 'נעמה' ? 'f' : '' }); });
    MORE.forEach((first, i) => kid(38 + i, first, LAST[(i * 7 + 3) % LAST.length]));
    /* אותו ילד פעמיים, כדי לנסות איחוד */
    kid(25, FIRST[2], LAST[10]);
    [['13', 'n28', '28'], ['26', 'n24', '24']].forEach(([id, child_id, by]) => put('cards', { id, child_id, status: 'replaced', replaced_by: by, issued: at(-90) }));
    [14, 27].forEach(n => kid(n, 'נמחק', '', { status: 'erased' }));
    put('grands', { id: 'g_old', date: at(-78), status: 'done' }); put('grands', { id: 'g1', date: at(20), prizes: 'אופניים, אוהל, רמקול, משחק קופסה', status: 'planned' });
    [[1, -120], [1, -30], [2, -45], [4, -16], [5, -60], [7, -9], [9, -23], [18, -51]].forEach(([k, d], i) => { const c = Core.get(db, 'children', 'n' + k); put('old_cards', { id: 'v_' + (i + 1), child_id: c.id, date: at(d), src: 'voucher', ts: at(0), name: c.first + ' ' + c.last, no: String(i + 1) }); });
    /* אביתר מזרחי הוא הילד של כרטיס 11: אחרי הרישום שלו אפשר לשייך את השובר */
    [['לוי', -23], ['אפרת מזרחי', -16], ['נחמה ברק', -16], ['ליאורה', -90]].forEach(([name, d], i) => put('old_cards', { id: 'v_' + (20 + i), date: at(d), src: 'voucher', ts: at(0), name, no: String(20 + i) }));
    return db;
  }
  /* הספר הקודם, גם למי שהתחיל לנסות לפני שנוסף */ const prev = db => { if (!db.books.some(b => b.plan === 'ph-shabbat-1')) Core.put(db, {}, 'books', { id: 'b0', name: 'פניני הלכה, שבת א׳', plan: 'ph-shabbat-1', first: '1', unit: 'הלכות', units: String(Core.plan({ plan: 'ph-shabbat-1' }).refs.length), start: at(-300), end: at(-61), rule: 'plan', threshold: '75', status: 'done' });
    /* מספיק ילדים עם כרטיס להגרלה הגדולה, כדי שאפשר יהיה לנסות גם שמונה זוכים */ if (db.grands.some(g => g.id === 'g1' && g.status === 'planned')) [6, 8, 10, 19, 21].forEach(k => { const c = Core.get(db, 'children', 'n' + k); if (c && c.status === 'active' && !Core.get(db, 'old_cards', 'v_3' + k)) Core.put(db, {}, 'old_cards', { id: 'v_3' + k, child_id: c.id, date: at(-5), src: 'voucher', ts: at(0), name: Core.kidName(c), no: String(30 + k) }); });
    return db; };
  const load = () => { try { const d = JSON.parse(localStorage.getItem(DB)); if (d && d.children) { (d.settings || []).forEach(r => { if (r.key === 'siyum_text' && /^בסיום הספר כל היישוב/.test(r.value)) r.value = ''; }); return prev(Object.assign(Core.empty(), d)); } } catch { } const d = prev(seed()); save(d); return d; }, save = db => localStorage.setItem(DB, JSON.stringify(db));
  const hex = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  async function call(req) { await new Promise(f => setTimeout(f, 60)); const db = load(), res = Core.handle(db, JSON.parse(JSON.stringify(req)), { now: new Date().toISOString(), day: today(), token: hex }); if (res.error === 'auth' && !res.ended) res.message = req.key === keys.helper ? 'הכניסה בתור עוזרת השתנתה: עכשיו כל אחת מקבלת קישור משלה. לוחצים על הפס הצהוב, ואז ״להיכנס בתור מנהלת״.' : 'זה קישור מאתר הניסיון, והוא נפתח רק בטלפון שבו נוצר. באתר האמיתי הוא ייפתח בכל טלפון.'; if (res.changes && res.changes.length) save(db); delete res.changes; return JSON.parse(JSON.stringify(res)); }
  /* כמו קישור שהמנהל שלח למישהו לערב הזה */
  const sign = () => { const db = load(), s = db.sessions.find(x => x.status === 'open'); Core.put(db, {}, 'access', { id: 'a_try', name: 'דנה (ניסיון)', role: 'sign', day: s ? s.date : at(0), draw: '1', key: keys.helper, created: at(0), by: 'מנהלת', canceled: '' }); save(db); };
  const move = n => { localStorage.setItem(DAYS, String(days() + n)); App.scrollTop = true; App.ui = {}; App.tab = 'home'; App.sub = ''; render(1); flush(true); };
  /* FR-1211: שנה של ערבים שכבר היו, כדי לראות דוחות ודף ילד עם הרבה מידע. חולק גם מה שמגיע, כדי שלא יחכו פתאום עשרות פיצות */
  function year() {
    const db = load(), put = (t, o) => Core.put(db, {}, t, o), W = 44, ev = +S('every') || 10, kids = db.children.filter(k => k.status === 'active'), n = {}; if (db.sessions.some(s => s.id === 'y1')) return false;
    const first = db.sessions.map(s => s.date).concat(today()).sort()[0], back = w => { const d = new Date(first + 'T12:00:00'); d.setDate(d.getDate() - 7 * w); return today(d); };
    for (let w = W; w >= 1; w--) {
      const d = back(w), s = 'y' + w, here = kids.filter((k, i) => ((i * 31 + w * 17 + (i * w) % 7) % 100) < 42 + (W - w) / 2); put('sessions', { id: s, date: d, book_id: 'b1', topic: 'מפגש ' + (W + 1 - w), status: 'closed', opened: d + 'T17:00:00Z', closed: d + 'T18:30:00Z' });
      here.forEach((k, i) => { put('attendance', { id: s + '|' + k.id, session_id: s, child_id: k.id, ts: d + 'T17:10:00Z', method: 'scan', by: 'admin' }); if (!n[k.id]) { n[k.id] = 0; if (k.joined > d) put('children', { id: k.id, joined: d }); } if (!(++n[k.id] % ev)) put('pizzas', { id: k.id + '|y' + n[k.id], child_id: k.id, milestone: String(n[k.id]), ts: d + 'T18:20:00Z', by: 'admin' }); if ((i + w) % 6 === 0 && i < 24) put('draws', { id: 'yd' + w + '_' + i, session_id: s, child_id: k.id, ts: d + 'T18:10:00Z', by: 'admin' }); });
      if (w % 4 === 0) { put('donations', { id: 'yn' + w, name: 'תורם בדוי', amount: '300', method: 'פייבוקס', date: d, status: 'confirmed', ts: d + 'T10:00:00Z' }); put('expenses', { id: 'ye' + w, date: d, category: 'פיצה', amount: '240', by: 'admin' }); }
    }
    save(db); return true;
  }
  const wipe = () => { Object.keys(localStorage).filter(k => k.startsWith('imnisui:') && k !== 'imnisui:hello').forEach(k => localStorage.removeItem(k)); location.hash = ''; location.reload(); };
  return { call, keys, sign, days, nameOf, db: load, week: () => { if (App.role === 'helper') { const db = load(); db.sessions.filter(s => s.status === 'open').forEach(s => Core.put(db, {}, 'sessions', { id: s.id, status: 'closed', closed: new Date().toISOString() })); save(db); } move(7); }, year, wipe };
})();
/* דף שלם של מקרים, ומתחת לכל כרטיס מה אמור להופיע במסך הסריקה */
const trialCases = () => { const c5 = Core.code(5); return [
  [25, Core.code(25), 'אותה בת כמו 3', 'נקלט. בדף הבית תופיע ״כפילות אפשרית״'], [1, Core.code(1), 'עותק של כרטיס 1', 'כבר מסומן הערב'],
  [26, Core.code(26), 'כרטיס שהוחלף', 'כרטיס ישן. הכרטיס החדש שלה: 24'], [27, Core.code(27), 'בת שנמחקה', 'הכרטיס מבוטל'],
  [900, Core.code(900), 'מספר שלא הודפס', 'הכרטיס לא הודפס אצלנו'], [5, c5.slice(0, 7) + (+c5[7] + 1) % 10, 'ברקוד פגום', 'הברקוד משובש'],
  ['?', 'https://example.com/', 'ברקוד ממקום אחר', 'זה לא כרטיס של התוכנית'], [31, claimLink(31), 'ספח במקום כרטיס', 'זה הספח להורים']]; };
const trialGuide = [
  ['פתיחת הערב', 'הלימוד של השבוע כבר מוכן, ולוחצים ״פתיחה״.'], ['בנות שבמאגר', 'סורקים את 1 עד 10. בכל סריקה מופיע השם, ותזכורת לקלוט את הכרטיסייה הישנה.'],
  ['בנות שלא במאגר', 'סורקים את 11, 12, 15 ו-16. מופיע ״בת חדשה נוספה למאגר״, והן מסומנות.'], ['הורה רושם מהבית', 'מצלמת הטלפון על הספח של 11, או ״סריקת הספח במצלמה״ בתוך אפליקציית ההורים. כותבים את השם שעל הכרטיס, חוזרים לניהול, והשם שם.'],
  ['הצוות רושם במקום', '״קליטת כרטיסיות ישנות״, מספר 12: שם, משפחה וכמה חתימות יש בנייר.'], ['כרטיסייה ישנה', 'באותו מסך, מספר 2, עם 8 חתימות. עם הסריקה של הערב יש 9, ובשבוע הבא פיצה.'],
  ['כרטיסים לא תקינים', 'סורקים את 13 (הוחלף), את 14 (בוטל), ספח במקום הכרטיס, וכל ברקוד מרובע אחר. בכל פעם כתוב מה הבעיה. בדף המקרים יש עוד.'], ['שכחה כרטיס', 'במסך הסריקה, ״שכחה כרטיס״, ובוחרים בת לפי השם.'],
  ['הגרלה', 'בפס הצהוב ״להביא 12 בנות״, ואז מגרילים 4 זוכות וסוגרים את הערב.'], ['לימוד בבית', 'באפליקציית ההורים, ״הדרך לסיום״: לוחצים על פרק, מסמנים הלכות ולוחצים ״אישור״. ״למדנו הכול עד״ מקפיץ קדימה, ובסוף הספר מופיע ״הדרן עלך״.'], ['בנות לזיהוי', 'בלשונית ״עוד״. את ״אפרת מזרחי״ מחברים לבת שנרשמה בכרטיס 11. על ״לוי״ בוחרים בת, או ״לא יודע״.'], ['כפילות', 'דף הבית, ״כפילות אפשרית״: מאחדים את 3 ו-25, ואז מבטלים.'],
  ['פיצה', 'לוחצים ״שבוע קדימה״ בפס הצהוב, פותחים ערב, סורקים את 2 ומחלקים פיצה.'], ['הגרלה גדולה', 'מתקדמים 3 שבועות, ופותחים את ההגרלה הגדולה.'],
  ['הרשאות', 'בערב פתוח, ״לתת למישהי לסרוק״: כותבים שם, בוחרים החתמה לערב אחד ולוחצים ״לפתוח כאן״. רואים מה היא רואה, חוזרים לניהול וסוגרים את הערב. הקישור שלה נגמר. כל הקישורים נמצאים ב״עוד״, ״קישורים והרשאות״.'], ['כל המשפחה', 'באפליקציית ההורים, ״להורים״, ״חיבור כרטיס נוסף״: מוסיפים את 1 ואת 2. נפתח ״כולנו״, ולכל בת יש פרופיל.'], ['הרבה מידע', 'בפס הצהוב, ״להוסיף שנה של מפגשים״. עוברים על הדוחות, על ״דוח מפורט״ ועל הדף של בת, ובודקים שנעים לקרוא.'], ['אקסל', 'דוחות, ״ייצוא לאקסל״. כל חומר הגלם: בפס הצהוב, ״הנתונים של הניסוי באקסל״.']];
/* חומר הגלם לאקסל: כל הטבלאות כמו בגיליון של המערכת, ולפניהן הדוחות. קובץ xlsx הוא zip של קובצי XML, וכאן בלי דחיסה */
const Xlsx = {
  crc(b) { const t = this.t = this.t || Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }); let c = ~0; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; },
  zip(files) {
    const E = new TextEncoder(), parts = [], dir = []; let at = 0; const H = (sig, a) => { const b = new DataView(new ArrayBuffer(4 + a.reduce((s, [n]) => s + n, 0))); b.setUint32(0, sig, true); let p = 4; for (const [n, v] of a) { n === 2 ? b.setUint16(p, v, true) : b.setUint32(p, v, true); p += n; } return new Uint8Array(b.buffer); };
    for (const [name, text] of files) { const n = E.encode(name), d = E.encode(text), c = this.crc(d), m = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x5821], [4, c], [4, d.length], [4, d.length], [2, n.length], [2, 0]]; parts.push(H(0x04034b50, m), n, d); dir.push(H(0x02014b50, [[2, 20], ...m, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n); at += 30 + n.length + d.length; }
    const size = dir.reduce((s, x) => s + x.length, 0); return new Blob([...parts, ...dir, H(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },
  col: n => n < 26 ? String.fromCharCode(65 + n) : String.fromCharCode(64 + Math.floor(n / 26)) + String.fromCharCode(65 + n % 26),
  book(sheets) {
    const X = v => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), P = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', PK = 'http://schemas.openxmlformats.org/package/2006/';
    const cell = (v, r, c, s) => typeof v === 'number' ? `<c r="${this.col(c)}${r}" s="${s}"><v>${v}</v></c>` : `<c r="${this.col(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    return this.zip([
      ['[Content_Types].xml', `${P}<Types xmlns="${PK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `${P}<Relationships xmlns="${PK}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${P}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${sheets.map(([n], i) => `<sheet name="${X(n).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${P}<Relationships xmlns="${PK}relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${P}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2446E8"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" fillId="0" borderId="0" xfId="0"/><xf fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ...sheets.map(([, rows], i) => { const w = rows[0].map((_, c) => Math.min(rows[0][c] === 'about' ? 95 : 34, Math.max(9, ...rows.slice(0, 200).map(r => String(r[c] ?? '').length + 3)))); return [`xl/worksheets/sheet${i + 1}.xml`, `${P}<worksheet xmlns="${M}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((x, c) => `<col min="${c + 1}" max="${c + 1}" width="${x}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((v, c) => cell(v, y + 1, c, y ? 0 : 1)).join('')}</row>`).join('')}</sheetData>${rows.length > 1 ? `<autoFilter ref="A1:${this.col(rows[0].length - 1)}${rows.length}"/>` : ''}</worksheet>`]; })]);
  }
};
const TNAMES = { children: 'בנות', cards: 'כרטיסים', sessions: 'ערבים', attendance: 'נוכחות', draws: 'הגרלות', pizzas: 'פיצות', old_cards: 'שוברים ישנים', families: 'משפחות', books: 'ספרים', progress: 'לימוד', grands: 'הגרלות גדולות', grand_entries: 'כרטיסי הגרלה', grand_wins: 'זוכות גדולות', merges: 'איחודים', requests: 'פניות', messages: 'הודעות', subs: 'מנויים', donations: 'תרומות', expenses: 'הוצאות', settings: 'הגדרות', log: 'יומן', access: 'הרשאות' };
ACT.trXls = () => {
  const db = Trial.db(); db.settings.forEach(r => { r.about = Core.ABOUT[r.key] || ''; }); const bi = Core.bi(db, today()), raw = Object.keys(TNAMES).concat(Object.keys(Core.TABLES).filter(t => !TNAMES[t])).filter(t => Core.TABLES[t]).map(t => [`${TNAMES[t] || t} (${t})`, [Core.TABLES[t], ...db[t].map(r => Core.TABLES[t].map(f => r[f] ?? ''))]]);
  const u = URL.createObjectURL(Xlsx.book([...Object.keys(bi).map(n => [n.replace('BI ', 'דוח '), bi[n]]), ...raw])), a = document.createElement('a'); a.href = u; a.download = 'imnisui-' + today() + '.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); closeSheet(true); toast('הקובץ ירד לטלפון');
};
/* הסרגל והכלים */
const trialTools = () => {
  const admin = AP === 'nihul', s = App.db && openSession();
  return `<p>הכול כאן בדוי ונשמר רק בטלפון הזה. המערכת האמיתית לא מושפעת.</p><p class="sm mut">התאריך בניסוי: ${hd(today())}</p><div class="list">
  ${s && isStaff() ? `<button class="li" data-a="trBring">${ic('kids')}<span class="t">להביא 12 בנות לערב</span></button>` : ''}${App.role === 'helper' ? '' : `<button class="li" data-a="trWeek">${ic('cal')}<span class="t">שבוע קדימה</span></button>`}
  ${admin ? `<button class="li" data-a="trGuide">${ic('check')}<span class="t">מה לנסות, לפי הסדר</span></button>${isAdm() && !App.db.sessions.some(s => s.id === 'y1') ? `<button class="li" data-a="trYear">${ic('chart')}<span class="t">להוסיף שנה של מפגשים שכבר היו</span></button>` : ''}${isAdm() ? `<button class="li" data-a="trPrint">${ic('print')}<span class="t">הדפסת דפי הניסוי</span></button>` : ''}<a class="li" href="../horim/" target="_blank" rel="noopener">${ic('heart')}<span class="t">אפליקציית ההורים</span></a>${[['admin', 'מנהלת'], ['helper', 'מי שקיבלה החתמה לערב'], ['pizza', 'אחראית פיצה']].filter(r => r[0] !== App.role).map(([r, l]) => `<button class="li" data-a="trRole" data-v="${r}">${ic('gear')}<span class="t">להיכנס בתור ${l}</span></button>`).join('')}` : `<a class="li" href="../nihul/" target="_blank" rel="noopener">${ic('gear')}<span class="t">אפליקציית הניהול</span></a>`}
  <button class="li" data-a="trXls">${ic('down')}<span class="t">הנתונים של הניסוי באקסל</span></button><button class="li" data-a="trReset">${ic('undo')}<span class="t">התחלה מחדש</span></button></div><p class="sm mut">הספח של כרטיס ניסוי עובד רק בטלפון הזה, כי אין שרת. מהירות השמירה, התראות ושני טלפונים יחד לא נבדקים כאן.</p>`;
};
ACT.trial = () => { closeSheet(true); openSheet({ title: 'סביבת ניסוי', html: trialTools }); };
ACT.trWeek = () => { closeSheet(true); const s = App.db && isStaff() && openSession(); if (s && isAdm()) act('session.close', { id: s.id }, { quiet: 1 }); Trial.week(); toast((s ? 'הערב נסגר. ' : '') + 'עברנו ל-' + dmy(today())); };
ACT.trBring = () => { closeSheet(true); const s = openSession(), here = new Set(Core.present(App.db, s.id).map(a => a.child_id)); active().filter(k => !here.has(k.id)).sort(() => Math.random() - .5).slice(0, 12).forEach(k => act('att.mark', { session_id: s.id, child_id: k.id, method: 'scan' }, { quiet: 1 })); render(1); toast('הגיעו עוד בנות'); };
ACT.trYear = async () => { closeSheet(true); if (App.out.length) await flush(true); if (Trial.year()) { await flush(true); render(1); toast('נוספו 44 ערבים. רואים אותם בדוחות ובדף של כל בת'); } };
/* כניסה ראשונה לניסוי, גם למי שלא היה שותף לבנייה */
addEventListener('load', function hello() {
  if (AP !== 'nihul' || localStorage.getItem('imnisui:hello')) return; if (!App.view || App.sheets.length) return setTimeout(hello, 200); localStorage.setItem('imnisui:hello', '1');
  openSheet({ title: 'ברוכים הבאים לניסוי', html: () => `<p>כאן אפשר ללחוץ על הכול. הבנות בדויות, והכול נשמר רק בטלפון הזה. אף הורה לא מקבל מכאן הודעה.</p><button class="btn p big" data-a="trGuide">מה לנסות, לפי הסדר</button><button class="btn" data-a="trYear">${ic('chart')}להוסיף שנה של מפגשים שכבר היו</button><button class="btn" data-a="closeSheet">להתחיל לבד</button><p class="sm mut">כל הכלים של הניסוי נמצאים בפס הצהוב שלמעלה.</p>` });
});
ACT.trRole = async d => { closeSheet(true); if (App.out.length) await flush(true); if (d.v === 'helper') { Trial.sign(); LS.set('key0', Trial.keys.admin); } LS.set('key', Trial.keys[d.v]); location.hash = ''; App.ui = {}; boot(); };
ACT.trGuide = () => { closeSheet(true); openSheet({ title: 'מה לנסות', html: () => `<ol class="col" style="padding-inline-start:22px">${trialGuide.map(([t, x]) => `<li><b>${t}</b><p>${x}</p></li>`).join('')}</ol>` }); };
ACT.trPrint = () => {
  closeSheet(true); const list = Array.from({ length: 24 }, (_, i) => { const n = i < 16 ? i + 1 : i + 14; return { n, name: Trial.nameOf(n) }; });
  const cases = `<div class="units">${trialCases().map(([n, code, t, want]) => `<div class="u"><div class="c"><div><div class="n">${n}</div><div class="nm">${esc(t)}</div></div>${qr(code, /^\d+$/.test(code))}</div><div class="s" style="grid-template-columns:1fr"><div>אמור להופיע:<br><b>${esc(want)}</b></div></div></div>`).join('')}</div>`;
  const guide = `<div style="padding:16mm 18mm"><h1 style="font-size:11mm">ניסוי מקצה לקצה</h1><ol style="font-size:4.4mm;line-height:1.4;padding-inline-start:9mm;margin-top:7mm;display:grid;gap:3.6mm">${trialGuide.map(([t, x]) => `<li><b>${t}</b><br>${x}</li>`).join('')}</ol></div>`;
  Print.open('דפי ניסוי', [...Print.stubPages(list), cases, guide]);
};
ACT.trReset = () => { closeSheet(true); ask('להתחיל את הניסוי מחדש?', 'כל מה שנעשה בניסוי יימחק מהטלפון. הכרטיסים המודפסים ימשיכו לעבוד.', 'התחלה מחדש', () => Trial.wipe(), 1); };
