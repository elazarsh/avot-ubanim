/* trial.js — סביבת ניסוי: אותו קוד, והמאגר כולו בטלפון. אין שרת ואין שמות אמיתיים. נטען רק ב-dist/nisui */
'use strict';
const Trial = (() => {
  /* מאגר מגרסת ניסוי קודמת מתחיל מחדש, כולל התאריך ומה שחיכה לשמירה */
  const SEED = '3'; try { if (localStorage.getItem('nisui:db') && localStorage.getItem('nisui:seed') !== SEED) Object.keys(localStorage).filter(k => k.startsWith('nisui:')).forEach(k => localStorage.removeItem(k)); localStorage.setItem('nisui:seed', SEED); } catch { }
  const RD = Date, DAYS = 'nisui:days', DB = 'nisui:db', days = () => +localStorage.getItem(DAYS) || 0;
  /* ״שבוע קדימה״: כל השעונים באפליקציה זזים יחד */
  window.Date = class Date extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + days() * 864e5); } static now() { return RD.now() + days() * 864e5; } };
  /* גלויים בכוונה: הנתונים בדויים, וכך כרטיס מודפס עובד גם אחרי התחלה מחדש */
  const key = r => ('nisui' + r + '0'.repeat(32)).slice(0, 32), keys = { admin: key('admin'), helper: key('helper'), pizza: key('pizza') }, CLAIM = 'nisui-cards';
  const FIRST = 'נועם,איתן,יהודה,דוד,אוריה,יאיר,אריאל,נריה,עמיחי,שילה,אביתר,יונתן,אלישע,בניה,מתניה,צבי,תמר,יוסף,נעמה,רועי,ידידיה,שמואל,אסף,חיים'.split(','), LAST = 'כהן,לוי,מזרחי,פרץ,ביטון,דהן,אברהם,פרידמן,שפירא,אזולאי,מלכה,כץ'.split(',');
  const MORE = 'אורי,נתנאל,אליהו,ידידיה,ראם,עילאי,הראל,אביחי,שלמה,מעוז,אלון,יהונתן,ניר'.split(',');
  /* השם שמודפס על כרטיס 1 עד 16, גם אם הילד עוד לא במאגר */
  const nameOf = n => n <= 16 ? FIRST[n - 1] + ' ' + LAST[((n - 1) * 5) % LAST.length] : '';
  const at = n => { const d = new Date(); d.setDate(d.getDate() + n); return today(d); };
  function seed() {
    const db = Core.empty(), put = (t, o) => Core.put(db, {}, t, o); Object.entries({ ...Core.DEFAULTS, program: 'אבות ובנים', when: 'כל יום רביעי בערב', manager: 'האחראי', paper: '1', printed: '37', key_admin: keys.admin, key_helper: keys.helper, key_pizza: keys.pizza, key_claim: CLAIM }).forEach(([key, value]) => put('settings', { key, value }));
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
    [['לוי', -23], ['אביתר מזרחי', -16], ['נחום ברק', -16], ['ליאור', -90]].forEach(([name, d], i) => put('old_cards', { id: 'v_' + (20 + i), date: at(d), src: 'voucher', ts: at(0), name, no: String(20 + i) }));
    return db;
  }
  const load = () => { try { const d = JSON.parse(localStorage.getItem(DB)); if (d && d.children) return Object.assign(Core.empty(), d); } catch { } const d = seed(); save(d); return d; }, save = db => localStorage.setItem(DB, JSON.stringify(db));
  const hex = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  async function call(req) { await new Promise(f => setTimeout(f, 60)); const db = load(), res = Core.handle(db, JSON.parse(JSON.stringify(req)), { now: new Date().toISOString(), token: hex }); if (res.changes && res.changes.length) save(db); delete res.changes; return JSON.parse(JSON.stringify(res)); }
  const move = n => { localStorage.setItem(DAYS, String(days() + n)); App.scrollTop = true; App.ui = {}; App.tab = 'home'; App.sub = ''; render(1); flush(true); };
  const wipe = () => { Object.keys(localStorage).filter(k => k.startsWith('nisui:')).forEach(k => localStorage.removeItem(k)); location.hash = ''; location.reload(); };
  return { call, keys, days, nameOf, week: () => move(7), wipe };
})();
/* דף שלם של מקרים, ומתחת לכל כרטיס מה אמור להופיע במסך הסריקה */
const trialCases = () => { const c5 = Core.code(5); return [
  [25, Core.code(25), 'אותו ילד כמו 3', 'נקלט. בדף הבית תופיע ״כפילות אפשרית״'], [1, Core.code(1), 'עותק של כרטיס 1', 'כבר מסומן הערב'],
  [26, Core.code(26), 'כרטיס שהוחלף', 'כרטיס ישן. הכרטיס החדש שלו: 24'], [27, Core.code(27), 'ילד שנמחק', 'הכרטיס מבוטל'],
  [900, Core.code(900), 'מספר שלא הודפס', 'הכרטיס לא הודפס אצלנו'], [5, c5.slice(0, 7) + (+c5[7] + 1) % 10, 'ברקוד פגום', 'הברקוד משובש'],
  ['?', 'https://example.com/', 'ברקוד ממקום אחר', 'זה לא כרטיס של התוכנית'], [31, claimLink(31), 'ספח במקום כרטיס', 'זה הספח להורים']]; };
const trialGuide = [
  ['פתיחת הערב', 'הלימוד של השבוע כבר מוכן, ולוחצים ״פתיחה״.'], ['ילדים שבמאגר', 'סורקים את 1 עד 10. בכל סריקה מופיע השם, ותזכורת לקלוט את הכרטיסייה הישנה.'],
  ['ילדים שלא במאגר', 'סורקים את 11, 12, 15 ו-16. מופיע ״ילד חדש נוסף למאגר״, והם מסומנים.'], ['הורה רושם מהבית', 'מצלמת הטלפון על הספח של 11. כותבים את השם שעל הכרטיס, חוזרים לניהול, והשם שם.'],
  ['הצוות רושם במקום', '״קליטת כרטיסיות ישנות״, מספר 12: שם, משפחה וכמה חתימות יש בנייר.'], ['כרטיסייה ישנה', 'באותו מסך, מספר 2, עם 8 חתימות. עם הסריקה של הערב יש 9, ובשבוע הבא פיצה.'],
  ['כרטיסים לא תקינים', 'סורקים את 13 (הוחלף), את 14 (בוטל), ספח במקום הכרטיס, וכל ברקוד מרובע אחר. בכל פעם כתוב מה הבעיה. בדף המקרים יש עוד.'], ['שכח כרטיס', 'במסך הסריקה, ״שכח כרטיס״, ובוחרים ילד לפי השם.'],
  ['הגרלה', 'בפס הצהוב ״להביא 12 ילדים״, ואז מגרילים 4 זוכים וסוגרים את הערב.'], ['של מי השובר?', 'בלשונית ״עוד״. את השובר של אביתר מזרחי מחברים לילד שנרשם בכרטיס 11. על ״לוי״ בוחרים ילד, או ״לא יודע עכשיו״.'], ['כפילות', 'דף הבית, ״כפילות אפשרית״: מאחדים את 3 ו-25, ואז מבטלים.'],
  ['פיצה', 'לוחצים ״שבוע קדימה״ בפס הצהוב, פותחים ערב, סורקים את 2 ומחלקים פיצה.'], ['הגרלה גדולה', 'מתקדמים 3 שבועות, ופותחים את ההגרלה הגדולה.'],
  ['תפקידים', 'בפס הצהוב נכנסים בתור עוזר סריקה ובתור אחראי פיצה, ורואים מה כל אחד רואה.'], ['אקסל', 'דוחות, ״ייצוא לאקסל״.']];
/* הסרגל והכלים */
const trialTools = () => {
  const admin = AP === 'nihul', s = App.db && openSession();
  return `<p>הכול כאן בדוי ונשמר רק בטלפון הזה. המערכת האמיתית לא מושפעת.</p><p class="sm mut">התאריך בניסוי: ${hd(today())}</p><div class="list">
  ${s && isStaff() ? `<button class="li" data-a="trBring">${ic('kids')}<span class="t">להביא 12 ילדים לערב</span></button>` : ''}<button class="li" data-a="trWeek">${ic('cal')}<span class="t">שבוע קדימה</span></button>
  ${admin ? `<button class="li" data-a="trGuide">${ic('check')}<span class="t">מה לנסות, לפי הסדר</span></button>${isAdm() ? `<button class="li" data-a="trPrint">${ic('print')}<span class="t">הדפסת דפי הניסוי</span></button>` : ''}<a class="li" href="../horim/" target="_blank" rel="noopener">${ic('heart')}<span class="t">אפליקציית ההורים</span></a>${[['admin', 'מנהל'], ['helper', 'עוזר סריקה'], ['pizza', 'אחראי פיצה']].filter(r => r[0] !== App.role).map(([r, l]) => `<button class="li" data-a="trRole" data-v="${r}">${ic('gear')}<span class="t">להיכנס בתור ${l}</span></button>`).join('')}` : `<a class="li" href="../nihul/" target="_blank" rel="noopener">${ic('gear')}<span class="t">אפליקציית הניהול</span></a>`}
  <button class="li" data-a="trReset">${ic('undo')}<span class="t">התחלה מחדש</span></button></div><p class="sm mut">הספח של כרטיס ניסוי עובד רק בטלפון הזה, כי אין שרת. מהירות השמירה, התראות ושני טלפונים יחד לא נבדקים כאן.</p>`;
};
ACT.trial = () => { closeSheet(true); openSheet({ title: 'סביבת ניסוי', html: trialTools }); };
ACT.trWeek = () => { closeSheet(true); const s = App.db && isStaff() && openSession(); if (s) act('session.close', { id: s.id }, { quiet: 1 }); Trial.week(); toast((s ? 'הערב נסגר. ' : '') + 'עברנו ל-' + dmy(today())); };
ACT.trBring = () => { closeSheet(true); const s = openSession(), here = new Set(Core.present(App.db, s.id).map(a => a.child_id)); active().filter(k => !here.has(k.id)).sort(() => Math.random() - .5).slice(0, 12).forEach(k => act('att.mark', { session_id: s.id, child_id: k.id, method: 'scan' }, { quiet: 1 })); render(1); toast('הגיעו עוד ילדים'); };
ACT.trRole = d => { closeSheet(true); LS.set('key', Trial.keys[d.v]); location.hash = ''; App.ui = {}; boot(); };
ACT.trGuide = () => { closeSheet(true); openSheet({ title: 'מה לנסות', html: () => `<ol class="col" style="padding-inline-start:22px">${trialGuide.map(([t, x]) => `<li><b>${t}</b><p>${x}</p></li>`).join('')}</ol>` }); };
ACT.trPrint = () => {
  closeSheet(true); const list = Array.from({ length: 24 }, (_, i) => { const n = i < 16 ? i + 1 : i + 14; return { n, name: Trial.nameOf(n) }; });
  const cases = `<div class="units">${trialCases().map(([n, code, t, want]) => `<div class="u"><div class="c"><div><div class="n">${n}</div><div class="nm">${esc(t)}</div></div>${qr(code, /^\d+$/.test(code))}</div><div class="s" style="grid-template-columns:1fr"><div>אמור להופיע:<br><b>${esc(want)}</b></div></div></div>`).join('')}</div>`;
  const guide = `<div style="padding:16mm 18mm"><h1 style="font-size:11mm">ניסוי מקצה לקצה</h1><ol style="font-size:4.4mm;line-height:1.4;padding-inline-start:9mm;margin-top:7mm;display:grid;gap:3.6mm">${trialGuide.map(([t, x]) => `<li><b>${t}</b><br>${x}</li>`).join('')}</ol></div>`;
  Print.open('דפי ניסוי', [...Print.stubPages(list), cases, guide]);
};
ACT.trReset = () => { closeSheet(true); ask('להתחיל את הניסוי מחדש?', 'כל מה שנעשה בניסוי יימחק מהטלפון. הכרטיסים המודפסים ימשיכו לעבוד.', 'התחלה מחדש', () => Trial.wipe(), 1); };
