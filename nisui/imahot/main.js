/* main.js — מצב האפליקציה, סנכרון מול השרת, ניווט */
'use strict';
const HOSTED = !!(window.CONFIG && CONFIG.hosted); /* הגרסה שמתארחת ב-Claude, בלי שרת גוגל */
const TRIAL = !!(window.CONFIG && CONFIG.trial); /* סביבת ניסוי: המאגר בטלפון, src/trial.js */
const SHARED = !!(window.CONFIG && CONFIG.shared); /* הניסוי המשותף: שרת וגיליון משלו, וילדים בדויים. 012, סיפור 5 */
const DEMO = !HOSTED && !TRIAL && !(window.CONFIG && CONFIG.api);
/* FR-1216: הצוות רואה בכל מסך באיזו סביבה הוא. בניסוי יש פס צהוב קבוע, ולכן הסימון שלו מופיע רק במסכים שמכסים אותו */
const envTag = over => TRIAL || SHARED ? over ? '<b class="env t">ניסוי</b>' : '' : DEMO || HOSTED ? '' : '<b class="env">אמיתי</b>';
const ED = Core.ED; /* אבות ובנים, או אמהות ובנות. editions/ */
const AP = window.APP || '', ROOT = window.ROOT || ''; /* horim = הורים, nihul = ניהול. שתי אפליקציות נפרדות מאותו קוד */
const App = { key: '', role: '', view: null, db: null, out: [], tab: 'home', sub: '', sheets: [], ui: {}, net: 'ok', demoRole: 'admin', by: '' };
const LS = { p: (SHARED ? 'yachad' : TRIAL ? ED.trial : ED.id) + ':' + (AP === 'nihul' ? 'n:' : ''), get(k) { try { return JSON.parse(localStorage.getItem(LS.p + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(LS.p + k, JSON.stringify(v)); } catch { } }, del(k) { try { localStorage.removeItem(LS.p + k); } catch { } } };
/* הכתובת הקבועה, CONFIG.home. מי שנכנס מכתובת ישנה עובר אליה לבד, עם הקוד שבקישור או זה ששמור בטלפון. ADR 0008.
   לא עוברים בלי קליטה, כשהכתובת החדשה לא עונה, או כשיש סימון שעוד לא נשלח. עד אז האפליקציה עובדת מהכתובת הישנה כרגיל */
const HOME = window.CONFIG && CONFIG.home || '';
async function moveHome() {
  if (!HOME || DEMO || HOSTED || location.protocol !== 'https:' || new URL(HOME).host === location.host || navigator.onLine === false) return;
  /* נבדק גם אחרי התשובה. מי שכבר נגע במסך, למשל התחיל למלא טופס, נשאר, ויעבור בפתיחה הבאה */
  let used = false; ['pointerdown', 'keydown', 'input'].forEach(e => addEventListener(e, () => { used = true; }, { capture: true, once: true }));
  const wait = () => { try { return Object.keys(localStorage).some(k => new RegExp('^' + ED.id + ':(n:)?(out|mk):').test(k) && !['[]', '{}', 'null'].includes(localStorage.getItem(k))) || used; } catch { return false; } };
  if (wait()) return; /* קוראים את התשובה, כדי לא לשלוח אף אחד לאתר שקיים אבל ריק */ try { if (!(await fetch(HOME + 'icon.svg', { cache: 'no-store' })).ok) return; } catch { return; } if (wait()) return;
  const root = new URL(ROOT || './', location.href.split('#')[0]).pathname, key = !TRIAL && LS.get('key'); location.replace(HOME + location.pathname.slice(root.length) + (location.hash || (key ? '#k=' + key : '')));
}
const S = k => App.db ? Core.setting(App.db, k) : (App.view?.settings?.[k] ?? Core.DEFAULTS[k] ?? '');
const N = k => Core.int(S(k));
const isStaff = () => App.role === 'admin' || App.role === 'helper';
/* מי שקיבל קישור להחתמה רואה רק את הערב שלו */ const openSession = () => App.db?.sessions.find(s => s.status === 'open' && (!App.view.me?.day || App.view.me.day === s.date));
let _st; const st = () => _st || (_st = Core.stats(App.db)); /* מחושב פעם אחת בין שינויים */
const kid = id => Core.get(App.db, 'children', id);
const active = () => App.db.children.filter(k => k.status === 'active');
const byCard = (a, b) => a.card - b.card;

/* ---------- סנכרון: כל פעולה חלה מיד במכשיר, נכנסת לתור, ונשלחת כשיש קליטה ---------- */
const slot = () => App.key.slice(0, 10);
function setView(v) {
  App.view = v; App.role = v.role; App.db = v.db ? Object.assign(Core.empty(), v.db) : null; _st = null;
  if (App.db) App.out = App.out.filter(a => { try { Core.run(App.db, a, lctx()); return true; } catch { return true; } });
}
const lctx = () => ({ role: App.role, by: App.view?.me?.name || App.by || 'אני', pass: App.view?.me, now: new Date().toISOString() });
function act(type, data, opt = {}) {
  const a = { id: uid(), type, data, ts: new Date().toISOString(), day: today() }; let out = {};
  if (App.db) { try { out = Core.run(App.db, a, lctx()) || {}; } catch (e) { fx.bad(); toast(e.message, { err: 1 }); return null; } _st = null; }
  App.out.push(a); if (!DEMO) LS.set('out:' + slot(), App.out); if (type.indexOf('att.') && type.indexOf('draw.') && type.indexOf('pizza.')) App.full = true;
  schedule(opt.now ? 0 : 900); if (!opt.quiet) render(); else paintSync();
  return out;
}
let timer, busy; const schedule = ms => { clearTimeout(timer); timer = setTimeout(flush, ms); };
async function post(req) {
  if (DEMO) return Demo.call(req);
  if (HOSTED) return Store.call(req);
  if (TRIAL) return Trial.call(req);
  const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
  try { const r = await fetch(CONFIG.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), signal: c.signal }); return await r.json(); } finally { clearTimeout(t); }
}
async function flush(force) {
  if (busy) { schedule(700); return; } busy = true; paintSync();
  const batch = App.out.slice(0, 200), o = App.db && openSession(), key = App.key, pulse = isStaff() && o && !App.full && !force && Date.now() - (App.fullAt || 0) < 3e5;
  try {
    const res = await post({ key, by: App.by, actions: batch, pulse: pulse ? o.id : '' });
    if (key !== App.key) return;
    if (!res.ok) { if (res.error === 'auth') return gone(res, res.ended ? App.out.length : 0); if (res.error === 'early') { shut(); App.early = res.day; App.earlyAt = Date.now(); App.net = 'ok'; render(1); return; } throw new Error(res.message); }
    App.early = '';
    App.net = 'ok'; const ids = new Set(batch.map(a => a.id)); App.out = App.out.filter(a => !ids.has(a.id)); if (!DEMO) LS.set('out:' + slot(), App.out);
    const bad = res.results.filter(r => !r.ok); if (res.ended) { App.lost = (App.lost || 0) + bad.length; if (App.out.length) schedule(200); else gone(res, App.lost); return; } if (bad.length) { App.full = true; toast(bad[0].error + (bad.length > 1 ? ' (ועוד ' + (bad.length - 1) + ')' : ''), { err: 1 }); }
    /* FR-013: מישהו אחר כבר רשם את המספר הזה מטלפון אחר, והשרת נתן לילד מספר פנוי. מי שמחזיק את הכרטיס חייב לדעת */
    const moved = batch.map(a => ({ a, r: res.results.find(r => r.id === a.id) })).filter(({ a, r }) => /^child\.(add|card)$/.test(a.type) && +a.data.card && r?.ok && r.out?.card && +r.out.card !== +a.data.card);
    if (res.pulse) {
      const p = res.pulse; if (p.kids !== App.db.children.length || (res.rev || '') !== (App.rev || '') || !p.session || p.session.status !== 'open') { App.full = true; schedule(300); }
      p.attendance.forEach(r => Core.put(App.db, {}, 'attendance', r)); p.draws.forEach(r => Core.put(App.db, {}, 'draws', r));
      App.out.forEach(a => { try { Core.run(App.db, a, lctx()); } catch { } }); _st = null;
    } else { App.full = false; App.fullAt = Date.now(); App.rev = res.rev || ''; setView(res.view); if (!DEMO) LS.set('view:' + slot(), res.view); }
    render(); moved.forEach(({ a, r }) => cardMoved(r.out.id || a.data.id, a.data, r.out.card)); if (res.view && isStaff() && !moved.length) twice(batch, res.results); if (App.out.length) schedule(200);
    return res;
  } catch (e) { App.net = 'off'; if (App.out.length || !App.view) schedule(6000); App.neterr = e.message; if (!App.view) render(1); }
  finally { busy = false; paintSync(); }
}
/* סוגרים כל מה שפתוח, ומוחקים את השמות מהזיכרון ומהטלפון */
function shut(keep) { closeSheet(true); if (Scan.on) Scan.close(); if (Raffle.on) Raffle.close(); if (Print.on) Print.close(); if (!keep) LS.del('view:' + slot()); App.view = App.db = null; App.role = ''; _st = null; }
/* FR-2008: הקישור נגמר, בוטל או הוחלף. lost: סימונים שנעשו בלי קליטה והשרת כבר לא מקבל */
function gone(res, lost) {
  shut(); App.early = ''; App.dead = res.message + (lost ? ' ' + plural(lost, 'סימון אחד שנעשה בלי קליטה לא נשמר', 'סימונים שנעשו בלי קליטה לא נשמרו') + ', וכדאי להגיד לאחראית.' : ''); App.deadT = { over: 'הערב הסתיים', off: 'ההרשאה בוטלה' }[res.ended] || '';
  if (res.ended) { App.out = []; LS.del('out:' + slot()); } if (LS.get('key') === App.key) LS.del('key'); render(1);
}
/* למשפחות, להרשמה ולהרשאות: שולחים ומחכים לתשובה */
async function send(type, data) {
  const a = { id: uid(), type, data, ts: new Date().toISOString(), day: today() };
  try { const r = await post({ key: App.key, by: App.by, actions: [a] }); if (!r.ok) throw new Error(r.message); if (!r.results[0].ok) throw new Error(r.results[0].error); if (r.view) setView(r.view); return r.results[0].out || true; }
  catch (e) { toast(e.name === 'AbortError' || e instanceof TypeError ? 'אין קליטה. לא נשלח, אפשר לנסות שוב' : e.message, { err: 1 }); return false; }
}
/* FR-023: מצב השמירה הוא גם כפתור רענון. לוחצים ומקבלים מה שאחרים סימנו, ואת מאגר הילדים המעודכן */
function syncChip() { const n = App.out.length, off = App.net === 'off', w = !off && (n || busy); return `<button type="button" class="sync ${off ? 'off' : w ? 'wait' : ''}${App.fresh ? ' spin' : ''}" data-a="refresh"><span>${App.fresh ? 'מרענן' : off ? n ? n + ' ממתינים לקליטה' : 'אין קליטה' : w ? 'שומר' : 'נשמר'}</span>${ic('again')}<b>רענון</b></button>`; }
/* FR-022: אותו ילד נרשם באותו זמן משני טלפונים, על שני כרטיסים. מציעים מיד להשוות ולאחד, כדי שלא יישארו לו חתימות בשני מקומות */
function twice(batch, results) {
  for (const a of batch) { const r = a.type === 'child.add' && !a.data.sure && results.find(r => r.id === a.id); if (!r?.ok || r.out?.same) continue; const k = kid(r.out?.id), o = k && active().find(x => x.id !== k.id && Core.sameName(Core.kidName(x), Core.kidName(k))); if (!o) continue;
    if (isAdm() && !App.sheets.length && !Scan.on && !Raffle.on && dupl().some(p => p.some(x => x.id === k.id))) return ACT.dupO({ v: o.id, b: k.id }); return toast(`${Core.kidName(k)} כבר רשומה גם בכרטיס ${o.card}. ${isAdm() ? 'ההשוואה מחכה בדף הבית' : 'להגיד לאחראית'}`, { err: 1 }); }
}
const paintSync = () => document.querySelectorAll('.sync').forEach(e => { e.outerHTML = syncChip(); });

/* ---------- תצוגה ---------- */
const VIEWS = {}, ACT = {}, FORM = {}, INP = {};
const snap0 = () => { const s = openSession(); return { kids: new Map(App.db.children.filter(k => k.status !== 'merged' && k.status !== 'erased').map(k => [k.id, [k.first, k.last, k.card, k.status].join('|')])), here: new Set(s ? Core.present(App.db, s.id).map(a => a.child_id) : []) }; };
ACT.refresh = async () => {
  if (App.fresh || !App.db) return; App.fresh = 1; paintSync(); const a = snap0(), t0 = Date.now(); try { do { while (busy && Date.now() - t0 < 35000) await new Promise(f => setTimeout(f, 80)); App.full = true; await flush(true); } while (App.out.length && App.net === 'ok' && Date.now() - t0 < 35000); } finally { App.fresh = 0; paintSync(); } if (!App.db) return;
  if (App.net === 'off') return toast(App.out.length ? 'אין קליטה. הסימונים שלך שמורים כאן, ויישלחו כשתחזור' : 'אין קליטה. מנסים שוב בעוד רגע', { err: 1 });
  const b = snap0(), h = [...b.here].filter(x => !a.here.has(x)).length, k = [...b.kids.keys()].filter(x => !a.kids.has(x)).length, u = [...b.kids].filter(([x, v]) => a.kids.has(x) && a.kids.get(x) !== v).length, l = [h && plural(h, 'חתימה אחת', 'חתימות'), k && plural(k, 'בת חדשה אחת', 'בנות חדשות'), u && plural(u, 'עדכון לבת אחת', 'עדכונים לבנות')].filter(Boolean);
  toast(l.length ? 'התקבלו: ' + l.join(', ') : openSession() ? `הכול מעודכן. הגיעו הערב ${b.here.size}` : `הכול מעודכן. ${plural(active().length, 'בת אחת', 'בנות')} במאגר`);
};
/* הורה שהתחיל למלא את טופס החיבור: רענון מהרקע לא מוחק לו את מה שהקליד, ולא מחליף את הכפתור מתחת לאצבע */
const filling = () => [...document.querySelectorAll('#app form:is([data-f=cfind],[data-f=claim],[data-f=inv],[data-f=regN],[data-f=regP]) :is(input,textarea):not([type=hidden])')].some(x => x.type === 'checkbox' || x.type === 'radio' ? x.checked !== x.defaultChecked : x.value !== x.defaultValue);
function render(force) {
  const app = $('#app'), a = document.activeElement; if (!force && !App.dead && filling()) { App.dirty = true; return; }
  if (!force && a && app.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { App.dirty = true; liveList(); return; }
  App.dirty = false; const y = scrollY;
  app.classList.toggle('nonav', App.role !== 'admin'); document.documentElement.classList.toggle('staff', AP === 'nihul' || isStaff() || App.role === 'pizza');
  app.innerHTML = App.dead ? deadView() : !App.view ? loadView() : App.role === 'admin' || App.role === 'helper' ? VIEWS.shell() : VIEWS[App.role]();
  if (App.scrollTop) { App.scrollTop = false; scrollTo(0, 0); } else scrollTo(0, y);
  /* מי שמקליד בחלון לא מאבד את המקלדת ברענון מהרקע. החלון מתעדכן כשיוצאים מהשדה */ const typing = !force && a?.matches('input:not([type=checkbox]):not([type=radio]), textarea, select') && a;
  App.sheets.forEach(s => { if (typing && s.el?.contains(typing)) { App.dirty = true; return; } if (s.live && s.el) sheetDraw(s, !force); });
  Give.paint(); Win.check(); Scan.paint(); Raffle.paint(); Awake.set(); $('#demo') && demoBar(); Nav.soon();
}
/* FR-014: אצל הצוות המסך לא נכבה כל עוד יש ערב פתוח מהיום. הטלפון משחרר לבד כשעוברים לאפליקציה אחרת, ולכן מבקשים שוב כשחוזרים. אחרי סירוב, למשל בחיסכון בסוללה, מחכים ולא מנסים בלולאה */
const Awake = {
  lock: null, busy: 0, wait: 0,
  want() { const s = !document.hidden && App.db && isStaff() && openSession(); return !!s && (s.date === today() || Scan.on || Raffle.on); },
  async set() {
    if (!this.want()) { const l = this.lock; this.lock = null; return l?.release().catch(() => { }); } if (this.lock || this.busy || !navigator.wakeLock || Date.now() < this.wait) return; this.busy = 1;
    try { const l = await navigator.wakeLock.request('screen'); this.lock = l; l.addEventListener('release', () => { if (this.lock === l) this.lock = null; }); } catch { this.wait = Date.now() + 2e4; } this.busy = 0; if (this.lock && !this.want()) this.set();
  }
};
document.addEventListener('visibilitychange', () => { Awake.wait = 0; Awake.set(); });
/* FR-015: מסך שתופס הכול. ההודעות עוברות למעלה, כי הכפתורים שלו למטה */
const fullView = () => { document.documentElement.classList.toggle('full', Scan.on || Raffle.on); Nav.soon(); };
function liveList() { const l = $('#list'); if (l && VIEWS['list_' + App.tab]) l.innerHTML = VIEWS['list_' + App.tab](); }
document.addEventListener('focusout', () => setTimeout(() => { if (App.dirty) render(); }, 60));
/* FR-2106: מעבר בין שתי התוכניות באפליקציית ההורים. כל אחת זוכרת את הכניסה שלה, ולכן אחרי הפעם הראשונה זו לחיצה אחת. הסדר קבוע, כמו לשוניות */
const swBar = () => { const o = ED.other; if (!o || AP === 'nihul') return ''; const me = `<b aria-current="page">${ED.name}</b>`, he = `<a href="${esc(ROOT + o.url)}horim/" style="--sis:${o.color}">${o.name}</a>`; return `<div class="sw" role="navigation" aria-label="מעבר בין התוכניות">${o.first ? he + me : me + he}</div>`; };
/* מי שכבר מחובר בתוכנית השנייה ונכנס לכאן בפעם הראשונה */
const swNew = () => { try { return ED.other && AP !== 'nihul' && localStorage.getItem((TRIAL ? ED.other.trial : ED.other.id) + ':key') ? `<p class="box soft">אתם כבר מחוברים ל${ED.other.name}. כאן מחברים פעם אחת את הכרטיס של ${ED.name}, ומאז עוברים ביניהן בלחיצה למעלה.</p>` : ''; } catch { return ''; } };
/* FR-2310: בכל המתנה לשרת רואים גלגל, ומה קורה עכשיו */
const spin = '<i class="wt" aria-hidden="true"></i>', waitBox = (t = 'זה לוקח כמה שניות') => `<div class="waitbox" role="status">${spin}<b>${t}</b></div>`;
const loadView = () => App.early ? `<div class="band"><h1>עוד לא הגיע הערב</h1></div><div class="main"><p>הקישור הזה יעבוד ב${hd(App.early)}. שומרים אותו, ופותחים אותו שוב באותו ערב.</p>${backBtn()}</div>` : `<div class="band">${swBar()}<h1>אמהות ובנות</h1></div><div class="main">${App.net !== 'off' ? waitBox('טוען את הנתונים') : `<div class="empty">${App.net === 'off' ? HOSTED ? esc(App.neterr) + '. מנסה שוב מעצמו.' : 'אין קליטה כרגע. מנסה שוב מעצמו.' : ''}</div>`}</div>`;
/* המנהל שפתח בטלפון שלו קישור ששלח למישהו אחר חוזר לכניסה שלו */
const backBtn = () => LS.get('key0') ? `<button class="btn p" data-a="back0">${ic('back')}חזרה לניהול</button>` : '';
/* 022: טלפון של הורה שנותק. חוזרים מכאן ישר למסך החיבור */
ACT.rejoin = () => { LS.del('key'); location.hash = ''; boot(); };
const deadView = () => AP === 'horim' && !HOSTED ? `<div class="band">${swBar()}<h1>הטלפון הזה לא מחובר</h1></div><div class="main"><p>החתימות שמורות, וצריך רק לחבר את הטלפון שוב. מבקשים הזמנה מטלפון אחר במשפחה, או מהאחראית.</p><button class="btn p big" data-a="rejoin">חיבור הטלפון</button>${backBtn()}</div>` : `<div class="band">${swBar()}<h1>${esc(HOSTED ? 'אין גישה' : App.deadT || 'הקישור לא פעיל')}</h1></div><div class="main"><p>${esc(App.dead)}</p>${backBtn()}</div>`;
const noKey = () => `<div class="band"><div class="top"><span>${envTag()}</span></div><h1>ניהול אמהות ובנות</h1></div><div class="main"><p>פותחים את קישור הניהול, או מדביקים אותו כאן פעם אחת.</p><form class="col" data-f="paste"><input name="u" id="pasteU" class="ltr" required aria-label="קישור ניהול" autocomplete="off"><button class="btn p big" type="submit">כניסה</button></form></div>`;
FORM.paste = o => { const m = /k=([\w-]{12,})/.exec(o.u) || /(?:^|[^0-9a-f])([0-9a-f]{32})(?![0-9a-f])/i.exec(o.u); if (!m) return toast('זה לא קישור ניהול', { err: 1 }); LS.set('key', m[1].toLowerCase()); location.hash = '#k=' + m[1].toLowerCase(); boot(); };

/* גיליונות תחתונים */
const sheetInner = s => `<header><h2>${esc(typeof s.title === 'function' ? s.title() : s.title)}</h2>${s.give && Give.may() ? `<button class="x givex" data-a="fGive" aria-label="תרומה ל${esc(S('program'))}">${ic('heart')}</button>` : ''}<button class="x" data-a="closeSheet" aria-label="סגירה">${ic('x')}</button></header>${s.html()}`;
/* רענון ברקע לא מצייר מחדש חלון שלא השתנה בו כלום: אחרת לחיצה שנופלת באותו רגע הולכת לאיבוד, ומה שנפתח בו נסגר */
const sheetDraw = (s, quiet) => { const h = sheetInner(s), p = s.el.firstElementChild; if (quiet && h === s.drawn) return; s.drawn = h; const t = p.scrollTop; p.innerHTML = h; p.scrollTop = t; };
function openSheet(s) { const o = document.createElement('div'); o.className = 'ov'; o.innerHTML = `<div class="sheet ${s.tall ? 'tall' : ''} ${s.cls || ''}" role="dialog" aria-modal="true" tabindex="-1"></div>`; s.el = o; s.back = document.activeElement; App.sheets.push(s); sheetDraw(s); document.body.append(o); o.addEventListener('pointerdown', e => { if (e.target === o) closeSheet(); }); o.firstElementChild.focus({ preventScroll: true }); Give.paint(); Nav.soon(); return s; }
/* מקלדת פתוחה מקצרת את האזור הנראה, לא את הדף. החלוניות יושבות רק באזור הנראה, והתוצאות של חיפוש לא מוסתרות */
{ const vv = window.visualViewport, fit = () => { const r = document.documentElement.style; r.setProperty('--vh', Math.round(vv.height * vv.scale) + 'px'); r.setProperty('--vt', Math.round(vv.offsetTop) + 'px'); }; if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit(); } }
document.addEventListener('focusin', e => { if (e.target.dataset?.sel) e.target.fresh = 1; /* נגיעה ראשונה בשדה מסמנת את מה שכתוב בו, וההקלדה מחליפה */ const s = e.target.closest?.('.main .search, .band .search'); if (s) setTimeout(() => s.isConnected && s.scrollIntoView({ block: 'start', behavior: 'smooth' }), 260); });
function closeSheet(all) { do { const s = App.sheets.pop(); if (!s) break; s.el.remove(); s.bye?.(); s.back?.isConnected && s.back.focus({ preventScroll: true }); } while (all === true); Give.paint(); Nav.soon(); }
function ask(title, text, yes, fn, danger) { openSheet({ title, html: () => `<p>${esc(text)}</p><div class="two"><button class="btn" data-a="closeSheet">חזרה</button><button class="btn ${danger ? 'r' : 'p'}" data-a="yes">${esc(yes)}</button></div>`, yes: fn }); }
ACT.yes = () => { const s = App.sheets.at(-1); closeSheet(); s.yes(); };
ACT.closeSheet = () => closeSheet();
ACT.tab = d => { App.tab = d.v; App.sub = d.sub || ''; App.scrollTop = true; closeSheet(true); render(1); };
ACT.sub = d => { App.sub = d.v; App.scrollTop = true; render(1); if (d.v === 'log') flush(true); };
ACT.set = d => { App.ui[d.k] = d.v; render(1); }; ACT.moreL = d => { App.ui['n_' + d.v] = +d.n; render(1); };
ACT.copy = d => copy(d.v);

document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || el.disabled) return; if (el.tagName !== 'A' || el.getAttribute('href')?.startsWith('#')) e.preventDefault(); ACT[el.dataset.a]?.(el.dataset, el, e); });
document.addEventListener('submit', async e => { e.preventDefault(); const f = e.target, b = f.querySelector('[type=submit]'), o = {}; new FormData(f).forEach((v, k) => { o[k] = v; }); if (b) b.disabled = true; try { document.activeElement?.blur(); await FORM[f.dataset.f]?.(o, f, e); } finally { if (b) b.disabled = false; } });
document.addEventListener('click', e => { if (e.target.fresh) { e.target.fresh = 0; e.target.select?.(); } });
document.addEventListener('input', e => { const k = e.target.dataset?.i; if (k) INP[k]?.(e.target.value, e.target); });
document.addEventListener('change', e => { const k = e.target.dataset?.c; if (k) INP[k]?.(e.target.value, e.target); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (CardCam.on) CardCam.close(); else if (App.sheets.length) closeSheet(); else if (Print.on) Print.close(); else if (Scan.on) Scan.close(); else if (Raffle.on) Raffle.close(); } });

/* FR-714: ״אחורה״ של הטלפון חוזר צעד אחד בתוך האפליקציה, ולא סוגר אותה. כל מסך, חלון, סריקה או הדפסה שנפתחים מוסיפים צעד אחד להיסטוריה של הדפדפן.
   מהמסך הראשון לחיצה אחת רק מודיעה, ורק השנייה יוצאת. הצעד נוסף תמיד אחרי נגיעה, כי הדפדפן מדלג על צעדים שדף הוסיף לבד */
const Nav = {
  ok: !DEMO && !HOSTED && window.top === window, e: '', at: 0, st: [], pend: 0, more: 0, touch: 0, leave: 0, moved: 0, t: 0, url: '',
  layers: () => App.sheets.length + Print.on + StubCam.on + CardCam.on + Scan.on + !!Scan.swap + Raffle.on,
  here() { const u = App.ui; return { t: App.tab, s: App.sub, k: u.fk || '', c: u.inv ? 'i' : u.rg ? 'w' + (u.rg.card || '') : App.claim || u.cs ? 'c' + (u.cs || '') : u.reg ? 'r' : '', n: this.layers(), y: Math.round(scrollY) }; },
  same: (a, b) => a.t === b.t && a.s === b.s && a.k === b.k && a.c === b.c && a.n === b.n,
  start() { if (!this.ok) return; try { history.scrollRestoration = 'manual'; } catch { } this.e = uid(); this.at = this.pend = this.more = this.touch = this.leave = 0; this.url = location.href; this.st = [this.here()]; history.replaceState({ nav: this.e, i: 0 }, ''); },
  soon() { if (this.ok && !this.t) this.t = setTimeout(() => { this.t = 0; this.sync(); }); },
  sync() {
    if (!this.e || this.leave) return; if (history.state?.nav !== this.e) return; /* נפתח קישור חדש, והאפליקציה מתחילה ממנו מיד */ if (this.pend) { this.more = 1; return; } const p = this.here(), cur = this.st[this.at]; this.url = location.href;
    /* חלון שנפתח לבד, בלי נגיעה, שייך לצעד הקיים */ if (!this.touch) { this.st[this.at] = p; return; }
    if (this.same(p, cur)) return this.at ? undefined : this.push(p);
    let i = this.at - 1; while (i > 0 && !this.same(this.st[i], p)) i--;
    /* חזר בעצמו למסך שכבר היה: מקצרים את ההיסטוריה, כדי ש״אחורה״ לא יעבור דרך חלונות שנסגרו */
    if (i > 0) { const d = i - this.at; this.pend = 1; this.at = i; this.st.length = i + 1; history.go(d); } else this.push(p);
  },
  push(p) { this.st.length = ++this.at; this.st.push(p); history.pushState({ nav: this.e, i: this.at }, ''); },
  peel() { if (CardCam.on) CardCam.close(); else if (App.sheets.length) closeSheet(); else if (Print.on) Print.close(); else if (StubCam.on) StubCam.close(); else if (Scan.swap) ACT.lostX(); else if (Scan.on) Scan.close(); else Raffle.close(); },
  go(p) {
    for (let n = 0; n < 12 && this.layers() > p.n; n++) this.peel(); const c = this.here(); if (c.t === p.t && c.s === p.s && c.k === p.k && c.c === p.c) return;
    App.tab = p.t; App.sub = p.s; App.ui.fk = p.k; if (p.c !== 'i') App.ui.inv = ''; App.ui.rg = p.c[0] === 'w' ? p.c.length > 1 ? { card: +p.c.slice(1) } : {} : null; if (p.c[0] === 'c') { const s = p.c.slice(1); App.ui.cs = App.claim || s !== 'form' ? s : ''; } else { App.claim = null; App.ui.cs = ''; App.ui.reg = p.c === 'r' ? 1 : 0; } render(1); scrollTo(0, p.y || 0);
  },
  pop(e) {
    const s = e.state; if (s && s.nav === this.e && location.href !== this.url) this.moved = Date.now(); if (this.pend) { this.pend = 0; if (this.more) { this.more = 0; this.sync(); } return; } if (!s || !s.nav) return;
    if (s.nav !== this.e) { /* נשאר מכניסה קודמת באותה לשונית. ממשיכים הלאה, ואם אין לאן, נשארים כאן */ this.leave = 1; if (s.i) history.go(-s.i); else history.back(); clearTimeout(this.t2); this.t2 = setTimeout(() => { this.leave = this.at = 0; this.st.length = 1; history.replaceState({ nav: this.e, i: 0 }, '', this.url); }, 500); return; }
    if (s.i > this.at) { this.pend = 1; history.go(this.at - s.i); return; }
    if (location.href !== this.url) history.replaceState(s, '', this.url); const was = this.here(); this.at = s.i; this.st.length = s.i + 1; this.go(this.st[s.i]); this.st[s.i] = this.here(); this.touch = 0;
    if (!s.i) toast('לחיצה נוספת על ״אחורה״ תצא'); else if (this.same(was, this.st[s.i])) history.back(); /* חלון שכבר נסגר: אין מה לראות, ממשיכים */
  }
};
if (Nav.ok) { addEventListener('popstate', e => Nav.pop(e)); addEventListener('pageshow', e => { if (e.persisted) { Nav.leave = Nav.pend = 0; Nav.at = history.state?.nav === Nav.e ? history.state.i : 0; } }); ['click', 'keyup'].forEach(k => document.addEventListener(k, () => { Nav.touch = 1; Nav.soon(); }, true)); }

/* ---------- הפעלה ---------- */
function boot() {
  /* הקישור הקצר שעל הספח, ומי שמקליד רק את הכתובת */ if (!AP && !DEMO && !HOSTED && /^(#c=.*|#join|#j=\w+|#p=\d{6})?$/.test(location.hash)) return location.replace('horim/' + location.hash);
  moveHome(); if (App.view) shut(1);
  /* הדף המודפס: הסיסמה נשמרת בטלפון, ולא נשארת בכתובת. מי שכבר מחובר פשוט נכנס לאפליקציה */ const pg = /^#p=(\d{6})$/.exec(location.hash); if (pg && AP !== 'nihul') { LS.set('pass', pg[1]); history.replaceState(history.state, '', location.pathname); }
  const h = location.hash, inv = /^#j=(\w{24,64})$/.exec(h) /* הזמנה לעוד טלפון, 022 */, m = /[#&]k=([\w-]+)/.exec(h), c = /^#c=(\d{1,4})(?:-\w{6})?([nt])?$/.exec(h); /* n, t: קישור שנשלח עם קוד חדש, לכרטיס שעוד לא חובר או שכבר חובר. FR-718 */ /* גם אם הקוד בתוך הקישור, מכרטיס שהודפס קודם, לא ממלאים אותו. ההורה מקליד. FR-713 */
  if (DEMO) { App.key = Demo.keys[App.demoRole]; }
  else if (HOSTED) App.key = 'hosted-admin';
  else { const was = LS.get('key'); if (m && m[1] === LS.get('key0')) LS.del('key0'); else if (m && was && was !== m[1] && LS.get('view:' + was.slice(0, 10))?.role === 'admin') LS.set('key0', was); App.key = h === '#join' || inv ? 'join' : m ? m[1] : LS.get('key') || (AP === 'nihul' ? TRIAL ? Trial.keys.admin : '' : 'join'); if (m) LS.set('key', m[1]); }
  if (App.key && App.key === LS.get('key0')) LS.del('key0'); App.by = LS.get('by') || ''; App.dead = App.deadT = App.early = ''; App.lost = 0; App.view = App.db = null; App.mk = null; App.role = ''; App.out = DEMO ? [] : LS.get('out:' + slot()) || []; App.tab = 'home'; App.sub = ''; App.full = true; App.claim = c ? { card: c[1], code: '' } : null; App.ui.cs = ''; App.ui.cnew = c && c[2] ? 1 : 0; App.ui.inv = inv ? inv[1] : ''; if (h === '#join') App.ui.reg = 1;
  Nav.start(); if (!App.key) { $('#app').innerHTML = noKey(); return; }
  const v = !DEMO && LS.get('view:' + slot()); if (v) setView(v);
  render(1); flush(true).then(() => { if (App.role === 'family' && !DEMO && !HOSTED && !TRIAL) Pwa.keep(App.key); if (App.role === 'family') Study.send(); if (c && App.role && !isStaff()) codeFocus(); if (DEMO && App.role === 'public' && !App.claim && Demo.sample) { App.claim = Demo.sample(); render(1); } });
}
ACT.back0 = () => { const k = LS.get('key0'); LS.del('key0'); LS.set('key', k); if (location.hash) location.hash = ''; else boot(); };
ACT.goJoin = () => { if (DEMO) ACT.demoRole({ v: 'join' }); else { location.hash = '#join'; } };
if (!DEMO) addEventListener('hashchange', () => { if (!Nav.leave && Date.now() - Nav.moved > 300) boot(); }); /* צעד אחורה בתוך האפליקציה אינו קישור חדש */
addEventListener('online', () => schedule(100));
document.addEventListener('visibilitychange', () => { if (!document.hidden && App.key && !DEMO) schedule(100); });
if (!DEMO) setInterval(() => { if (App.early && !document.hidden && Date.now() - App.earlyAt > 3e5) return flush(true); if (document.hidden || !App.view) return; if (isStaff() && (openSession() || App.role === 'helper')) schedule(0); else if (Date.now() - (App.fullAt || 0) > 3e5) flush(true); }, 15000);

/* סרגל הדגמה */
function demoBar() { const R = { admin: 'מנהלת', helper: 'החתמה לערב אחד', pizza: 'אחראית פיצה', family: 'משפחה', join: 'כניסת הורה' }; $('#demo').innerHTML = '<b>הדגמה, שמות בדויים</b>' + Object.entries(R).map(([k, v]) => `<button data-a="demoRole" data-v="${k}" aria-pressed="${App.demoRole === k}">${v}</button>`).join(''); }
ACT.demoRole = d => { App.demoRole = d.v; closeSheet(true); App.ui = {}; boot(); demoBar(); scrollTo(0, 0); };
