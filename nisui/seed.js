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
