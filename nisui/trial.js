/* trial.js — סביבת ניסוי: אותו קוד, והמאגר כולו בטלפון. אין שרת ואין שמות אמיתיים. נטען רק ב-dist/nisui */
'use strict';
const Trial = (() => {
  const RD = Date, DAYS = 'nisui:days', DB = 'nisui:db', days = () => +localStorage.getItem(DAYS) || 0;
  /* ״שבוע קדימה״: כל השעונים באפליקציה זזים יחד */
  window.Date = class Date extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + days() * 864e5); } static now() { return RD.now() + days() * 864e5; } };
  /* גלויים בכוונה: הנתונים בדויים, וכך כרטיס מודפס עובד גם אחרי התחלה מחדש */
  const key = r => ('nisui' + r + '0'.repeat(32)).slice(0, 32), keys = { admin: key('admin'), helper: key('helper'), pizza: key('pizza') }, CLAIM = 'nisui-cards';
  const FIRST = 'נועם,איתן,יהודה,דוד,אוריה,יאיר,אריאל,נריה,עמיחי,שילה,אביתר,יונתן,אלישע,בניה,מתניה,צבי,תמר,יוסף,נעמה,רועי,ידידיה,שמואל,אסף,חיים'.split(','), LAST = 'כהן,לוי,מזרחי,פרץ,ביטון,דהן,אברהם,פרידמן,שפירא,אזולאי,מלכה,כץ'.split(',');
  const at = n => { const d = new Date(); d.setDate(d.getDate() + n); return today(d); };
  function seed() {
    const db = Core.empty(), put = (t, o) => Core.put(db, {}, t, o); Object.entries({ ...Core.DEFAULTS, program: 'אבות ובנים', when: 'כל יום רביעי בערב', manager: 'האחראי', paper: '1', key_admin: keys.admin, key_helper: keys.helper, key_pizza: keys.pizza, key_claim: CLAIM }).forEach(([key, value]) => put('settings', { key, value }));
    put('books', { id: 'b1', name: 'פניני הלכה, שבת ב׳', plan: 'ph-shabbat-2', first: '15', pos: '20:9', pace: '4', day: '3', unit: 'הלכות', units: String(Core.plan({ plan: 'ph-shabbat-2', first: '15' }).refs.length), start: at(-60), rule: 'plan', threshold: '75', status: 'active' });
    FIRST.forEach((first, i) => { const id = 'n' + (i + 1), n = String(i + 1); put('children', { id, first, last: LAST[(i * 5) % LAST.length], card: n, opening: '0', joined: at(0), status: 'active', created: at(0), grade: i % 5 ? 'אבגדהוז'[i % 7] : '', grade_on: i % 5 ? at(0) : '', sex: first === 'תמר' || first === 'נעמה' ? 'f' : '' }); put('cards', { id: n, child_id: id, status: 'active', issued: at(0) }); });
    /* אותו ילד פעמיים, כדי לנסות איחוד */
    put('children', { id: 'n25', first: FIRST[2], last: LAST[10], card: '25', opening: '0', joined: at(0), status: 'active', created: at(0) }); put('cards', { id: '25', child_id: 'n25', status: 'active', issued: at(0) });
    put('grands', { id: 'g_old', date: at(-78), status: 'done' }); put('grands', { id: 'g1', date: at(20), prizes: 'אופניים, אוהל, רמקול, משחק קופסה', status: 'planned' });
    [[1, -120], [1, -30], [2, -45], [4, -16], [5, -60], [7, -9], [9, -23], [11, -100], [12, -37], [15, -16], [18, -51]].forEach(([k, d], i) => { const c = db.children[k - 1]; put('old_cards', { id: 'v_' + (i + 1), child_id: c.id, date: at(d), src: 'voucher', ts: at(0), name: c.first + ' ' + c.last, no: String(i + 1) }); });
    [['לוי', -23], ['אביתר', -16], ['נחום ברק', -16], ['ליאור', -90]].forEach(([name, d], i) => put('old_cards', { id: 'v_' + (20 + i), date: at(d), src: 'voucher', ts: at(0), name, no: String(20 + i) }));
    return db;
  }
  const load = () => { try { const d = JSON.parse(localStorage.getItem(DB)); if (d && d.children) return Object.assign(Core.empty(), d); } catch { } const d = seed(); save(d); return d; }, save = db => localStorage.setItem(DB, JSON.stringify(db));
  const hex = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  async function call(req) { await new Promise(f => setTimeout(f, 60)); const db = load(), res = Core.handle(db, JSON.parse(JSON.stringify(req)), { now: new Date().toISOString(), token: hex }); if (res.changes && res.changes.length) save(db); delete res.changes; return JSON.parse(JSON.stringify(res)); }
  const move = n => { localStorage.setItem(DAYS, String(days() + n)); App.scrollTop = true; App.ui = {}; App.tab = 'home'; App.sub = ''; render(1); flush(true); };
  const wipe = () => { Object.keys(localStorage).filter(k => k.startsWith('nisui:')).forEach(k => localStorage.removeItem(k)); location.hash = ''; location.reload(); };
  return { call, keys, days, week: () => move(7), wipe };
})();
/* הסרגל והכלים */
const trialTools = () => {
  const admin = AP === 'nihul', s = App.db && openSession();
  return `<p>הכול כאן בדוי ונשמר רק בטלפון הזה. המערכת האמיתית לא מושפעת.</p><p class="sm mut">התאריך בניסוי: ${day(today())}, ${dmy(today())}</p><div class="list">
  ${s && isStaff() ? `<button class="li" data-a="trBring">${ic('kids')}<span class="t">להביא 12 ילדים לערב</span></button>` : ''}<button class="li" data-a="trWeek">${ic('cal')}<span class="t">שבוע קדימה</span></button>
  ${admin ? `<button class="li" data-a="trPrint">${ic('print')}<span class="t">הדפסת כרטיסי ניסוי</span></button><a class="li" href="../horim/" target="_blank" rel="noopener">${ic('heart')}<span class="t">אפליקציית ההורים</span></a>${[['admin', 'מנהל'], ['helper', 'עוזר סריקה'], ['pizza', 'אחראי פיצה']].filter(r => r[0] !== App.role).map(([r, l]) => `<button class="li" data-a="trRole" data-v="${r}">${ic('gear')}<span class="t">להיכנס בתור ${l}</span></button>`).join('')}` : `<a class="li" href="../nihul/" target="_blank" rel="noopener">${ic('gear')}<span class="t">אפליקציית הניהול</span></a>`}
  <button class="li" data-a="trReset">${ic('undo')}<span class="t">התחלה מחדש</span></button></div><p class="sm mut">הספח של כרטיס ניסוי עובד רק בטלפון הזה, כי אין שרת. מהירות השמירה, התראות ושני טלפונים יחד לא נבדקים כאן.</p>`;
};
ACT.trial = () => { closeSheet(true); openSheet({ title: 'סביבת ניסוי', html: trialTools }); };
ACT.trWeek = () => { closeSheet(true); if (App.db && openSession()) return toast('קודם סוגרים את הערב', { err: 1 }); Trial.week(); toast('עברנו ל-' + dmy(today())); };
ACT.trBring = () => { closeSheet(true); const s = openSession(), here = new Set(Core.present(App.db, s.id).map(a => a.child_id)); active().filter(k => !here.has(k.id)).sort(() => Math.random() - .5).slice(0, 12).forEach(k => act('att.mark', { session_id: s.id, child_id: k.id, method: 'scan' }, { quiet: 1 })); render(1); toast('הגיעו עוד ילדים'); };
ACT.trRole = d => { closeSheet(true); LS.set('key', Trial.keys[d.v]); location.hash = ''; App.ui = {}; boot(); };
ACT.trPrint = () => { closeSheet(true); Print.cards(Array.from({ length: 16 }, (_, i) => { const n = i < 8 ? i + 1 : i + 22, k = App.db.children.find(x => x.card === String(n)); return { n, name: k ? Core.kidName(k) : '' }; })); };
ACT.trReset = () => { closeSheet(true); ask('להתחיל את הניסוי מחדש?', 'כל מה שנעשה בניסוי יימחק מהטלפון. הכרטיסים המודפסים ימשיכו לעבוד.', 'התחלה מחדש', () => Trial.wipe(), 1); };
