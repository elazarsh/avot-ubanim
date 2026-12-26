/* main.js — מצב האפליקציה, סנכרון מול השרת, ניווט */
'use strict';
const HOSTED = !!(window.CONFIG && CONFIG.hosted); /* הגרסה שמתארחת ב-Claude, בלי שרת גוגל */
const TRIAL = !!(window.CONFIG && CONFIG.trial); /* סביבת ניסוי: המאגר בטלפון, src/trial.js */
const DEMO = !HOSTED && !TRIAL && !(window.CONFIG && CONFIG.api);
const ED = Core.ED; /* אבות ובנים, או אמהות ובנות. editions/ */
const AP = window.APP || '', ROOT = window.ROOT || ''; /* horim = הורים, nihul = ניהול. שתי אפליקציות נפרדות מאותו קוד */
const App = { key: '', role: '', view: null, db: null, out: [], tab: 'home', sub: '', sheets: [], ui: {}, net: 'ok', demoRole: 'admin', by: '' };
const LS = { p: (TRIAL ? ED.trial : ED.id) + ':' + (AP === 'nihul' ? 'n:' : ''), get(k) { try { return JSON.parse(localStorage.getItem(LS.p + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(LS.p + k, JSON.stringify(v)); } catch { } }, del(k) { try { localStorage.removeItem(LS.p + k); } catch { } } };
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
      const p = res.pulse; if (p.kids !== App.db.children.length || !p.session || p.session.status !== 'open') { App.full = true; schedule(300); }
      p.attendance.forEach(r => Core.put(App.db, {}, 'attendance', r)); p.draws.forEach(r => Core.put(App.db, {}, 'draws', r));
      App.out.forEach(a => { try { Core.run(App.db, a, lctx()); } catch { } }); _st = null;
    } else { App.full = false; App.fullAt = Date.now(); setView(res.view); if (!DEMO) LS.set('view:' + slot(), res.view); }
    render(); moved.forEach(({ a, r }) => cardMoved(r.out.id || a.data.id, a.data, r.out.card)); if (App.out.length) schedule(200);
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
function syncChip() { const n = App.out.length; return App.net === 'off' ? `<span class="sync off">${n ? n + ' ממתינים לקליטה' : 'אין קליטה'}</span>` : n || busy ? `<span class="sync wait">שומר</span>` : `<span class="sync">נשמר</span>`; }
const paintSync = () => document.querySelectorAll('.sync').forEach(e => { e.outerHTML = syncChip(); });

/* ---------- תצוגה ---------- */
const VIEWS = {}, ACT = {}, FORM = {}, INP = {};
function render(force) {
  const app = $('#app'), a = document.activeElement;
  if (!force && a && app.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { App.dirty = true; liveList(); return; }
  App.dirty = false; const y = scrollY;
  app.classList.toggle('nonav', App.role !== 'admin'); document.documentElement.classList.toggle('staff', AP === 'nihul' || isStaff() || App.role === 'pizza');
  app.innerHTML = App.dead ? deadView() : !App.view ? loadView() : App.role === 'admin' || App.role === 'helper' ? VIEWS.shell() : VIEWS[App.role]();
  if (App.scrollTop) { App.scrollTop = false; scrollTo(0, 0); } else scrollTo(0, y);
  /* מי שמקליד בחלון לא מאבד את המקלדת ברענון מהרקע. החלון מתעדכן כשיוצאים מהשדה */ const typing = !force && a?.matches('input:not([type=checkbox]):not([type=radio]), textarea, select') && a;
  App.sheets.forEach(s => { if (typing && s.el?.contains(typing)) { App.dirty = true; return; } if (s.live && s.el) { const p = s.el.firstElementChild, t = p.scrollTop; p.innerHTML = sheetInner(s); p.scrollTop = t; } });
  Scan.paint(); Raffle.paint(); Awake.set(); $('#demo') && demoBar();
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
const fullView = () => document.documentElement.classList.toggle('full', Scan.on || Raffle.on);
function liveList() { const l = $('#list'); if (l && VIEWS['list_' + App.tab]) l.innerHTML = VIEWS['list_' + App.tab](); }
document.addEventListener('focusout', () => setTimeout(() => { if (App.dirty) render(); }, 60));
/* FR-2106: מעבר בין שתי התוכניות באפליקציית ההורים. כל אחת זוכרת את הכניסה שלה, ולכן אחרי הפעם הראשונה זו לחיצה אחת. הסדר קבוע, כמו לשוניות */
const swBar = () => { const o = ED.other; if (!o || AP === 'nihul') return ''; const me = `<b aria-current="page">${ED.name}</b>`, he = `<a href="${esc(ROOT + o.url)}horim/" style="--sis:${o.color}">${o.name}</a>`; return `<div class="sw" role="navigation" aria-label="מעבר בין התוכניות">${o.first ? he + me : me + he}</div>`; };
/* מי שכבר מחובר בתוכנית השנייה ונכנס לכאן בפעם הראשונה */
const swNew = () => { try { return ED.other && AP !== 'nihul' && localStorage.getItem((TRIAL ? ED.other.trial : ED.other.id) + ':key') ? `<p class="box soft">אתם כבר מחוברים ל${ED.other.name}. כאן מחברים פעם אחת את הכרטיס של ${ED.name}, ומאז עוברים ביניהן בלחיצה למעלה.</p>` : ''; } catch { return ''; } };
const loadView = () => App.early ? `<div class="band"><h1>עוד לא הגיע הערב</h1></div><div class="main"><p>הקישור הזה יעבוד ב${hd(App.early)}. שומרים אותו, ופותחים אותו שוב באותו ערב.</p>${backBtn()}</div>` : `<div class="band">${swBar()}<h1>אמהות ובנות</h1></div><div class="main"><div class="empty">${App.net === 'off' ? HOSTED ? esc(App.neterr) + '. מנסה שוב מעצמו.' : 'אין קליטה כרגע. מנסה שוב מעצמו.' : 'טוען את הנתונים'}</div></div>`;
/* המנהל שפתח בטלפון שלו קישור ששלח למישהו אחר חוזר לכניסה שלו */
const backBtn = () => LS.get('key0') ? `<button class="btn p" data-a="back0">${ic('back')}חזרה לניהול</button>` : '';
const deadView = () => `<div class="band">${swBar()}<h1>${esc(HOSTED ? 'אין גישה' : App.deadT || 'הקישור לא פעיל')}</h1></div><div class="main"><p>${esc(App.dead)}</p>${backBtn()}</div>`;
const noKey = () => `<div class="band"><h1>ניהול אמהות ובנות</h1></div><div class="main"><p>פותחים את קישור הניהול, או מדביקים אותו כאן פעם אחת.</p><form class="col" data-f="paste"><input name="u" id="pasteU" class="ltr" required aria-label="קישור ניהול" autocomplete="off"><button class="btn p big" type="submit">כניסה</button></form></div>`;
FORM.paste = o => { const m = /k=([\w-]{12,})/.exec(o.u) || /(?:^|[^0-9a-f])([0-9a-f]{32})(?![0-9a-f])/i.exec(o.u); if (!m) return toast('זה לא קישור ניהול', { err: 1 }); LS.set('key', m[1].toLowerCase()); location.hash = '#k=' + m[1].toLowerCase(); boot(); };

/* גיליונות תחתונים */
const sheetInner = s => `<header><h2>${esc(typeof s.title === 'function' ? s.title() : s.title)}</h2><button class="x" data-a="closeSheet" aria-label="סגירה">${ic('x')}</button></header>${s.html()}`;
function openSheet(s) { const o = document.createElement('div'); o.className = 'ov'; o.innerHTML = `<div class="sheet ${s.tall ? 'tall' : ''} ${s.cls || ''}" role="dialog" aria-modal="true" tabindex="-1"></div>`; s.el = o; s.back = document.activeElement; App.sheets.push(s); o.firstElementChild.innerHTML = sheetInner(s); document.body.append(o); o.addEventListener('pointerdown', e => { if (e.target === o) closeSheet(); }); o.firstElementChild.focus({ preventScroll: true }); return s; }
/* מקלדת פתוחה מקצרת את האזור הנראה, לא את הדף. החלוניות יושבות רק באזור הנראה, והתוצאות של חיפוש לא מוסתרות */
{ const vv = window.visualViewport, fit = () => { const r = document.documentElement.style; r.setProperty('--vh', Math.round(vv.height * vv.scale) + 'px'); r.setProperty('--vt', Math.round(vv.offsetTop) + 'px'); }; if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit(); } }
document.addEventListener('focusin', e => { if (e.target.dataset?.sel) e.target.fresh = 1; /* נגיעה ראשונה בשדה מסמנת את מה שכתוב בו, וההקלדה מחליפה */ const s = e.target.closest?.('.main .search, .band .search'); if (s) setTimeout(() => s.isConnected && s.scrollIntoView({ block: 'start', behavior: 'smooth' }), 260); });
function closeSheet(all) { do { const s = App.sheets.pop(); if (!s) break; s.el.remove(); s.bye?.(); s.back?.isConnected && s.back.focus({ preventScroll: true }); } while (all === true); }
function ask(title, text, yes, fn, danger) { openSheet({ title, html: () => `<p>${esc(text)}</p><div class="two"><button class="btn" data-a="closeSheet">חזרה</button><button class="btn ${danger ? 'r' : 'p'}" data-a="yes">${esc(yes)}</button></div>`, yes: fn }); }
ACT.yes = () => { const s = App.sheets.at(-1); closeSheet(); s.yes(); };
ACT.closeSheet = () => closeSheet();
ACT.tab = d => { App.tab = d.v; App.sub = d.sub || ''; App.scrollTop = true; closeSheet(true); render(1); };
ACT.sub = d => { App.sub = d.v; App.scrollTop = true; render(1); if (d.v === 'log') flush(true); };
ACT.set = d => { App.ui[d.k] = d.v; render(1); }; ACT.moreL = d => { App.ui['n_' + d.v] = +d.n; render(1); };
ACT.copy = d => copy(d.v);

document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (!el || el.disabled) return; if (el.tagName !== 'A' || el.getAttribute('href')?.startsWith('#')) e.preventDefault(); ACT[el.dataset.a]?.(el.dataset, el, e); });
document.addEventListener('submit', async e => { e.preventDefault(); const f = e.target, b = f.querySelector('[type=submit]'), o = {}; new FormData(f).forEach((v, k) => { o[k] = v; }); if (b) b.disabled = true; try { document.activeElement?.blur(); await FORM[f.dataset.f]?.(o, f); } finally { if (b) b.disabled = false; } });
document.addEventListener('click', e => { if (e.target.fresh) { e.target.fresh = 0; e.target.select?.(); } });
document.addEventListener('input', e => { const k = e.target.dataset?.i; if (k) INP[k]?.(e.target.value, e.target); });
document.addEventListener('change', e => { const k = e.target.dataset?.c; if (k) INP[k]?.(e.target.value, e.target); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (App.sheets.length) closeSheet(); else if (Print.on) Print.close(); else if (Scan.on) Scan.close(); else if (Raffle.on) Raffle.close(); } });

/* ---------- הפעלה ---------- */
function boot() {
  /* הקישור הקצר שעל הספח, ומי שמקליד רק את הכתובת */ if (!AP && !DEMO && !HOSTED && /^(#c=.*|#join)?$/.test(location.hash)) return location.replace('horim/' + location.hash);
  moveHome(); if (App.view) shut(1);
  const h = location.hash, m = /[#&]k=([\w-]+)/.exec(h), c = /^#c=(\d{1,4})-(\w{6})$/.exec(h);
  if (DEMO) { App.key = Demo.keys[App.demoRole]; }
  else if (HOSTED) App.key = 'hosted-admin';
  else { const was = LS.get('key'); if (m && m[1] === LS.get('key0')) LS.del('key0'); else if (m && was && was !== m[1] && LS.get('view:' + was.slice(0, 10))?.role === 'admin') LS.set('key0', was); App.key = h === '#join' ? 'join' : m ? m[1] : LS.get('key') || (AP === 'nihul' ? TRIAL ? Trial.keys.admin : '' : 'join'); if (m) LS.set('key', m[1]); }
  if (App.key && App.key === LS.get('key0')) LS.del('key0'); App.by = LS.get('by') || ''; App.dead = App.deadT = App.early = ''; App.lost = 0; App.view = App.db = null; App.mk = null; App.role = ''; App.out = DEMO ? [] : LS.get('out:' + slot()) || []; App.tab = 'home'; App.sub = ''; App.full = true; App.claim = c ? { card: c[1], code: c[2] } : null; App.ui.cs = ''; if (h === '#join') App.ui.reg = 1;
  if (!App.key) { $('#app').innerHTML = noKey(); return; }
  const v = !DEMO && LS.get('view:' + slot()); if (v) setView(v);
  render(1); flush(true).then(() => { if (App.role === 'family' && !DEMO && !HOSTED && !TRIAL) Pwa.keep(App.key); if (App.role === 'family') Study.send(); if (c && App.role && !isStaff()) FORM.cfind(App.claim); if (DEMO && App.role === 'public' && !App.claim && Demo.sample) { App.claim = Demo.sample(); render(1); } });
}
ACT.back0 = () => { const k = LS.get('key0'); LS.del('key0'); LS.set('key', k); if (location.hash) location.hash = ''; else boot(); };
ACT.goJoin = () => { if (DEMO) ACT.demoRole({ v: 'join' }); else { location.hash = '#join'; } };
if (!DEMO) addEventListener('hashchange', boot);
addEventListener('online', () => schedule(100));
document.addEventListener('visibilitychange', () => { if (!document.hidden && App.key && !DEMO) schedule(100); });
if (!DEMO) setInterval(() => { if (App.early && !document.hidden && Date.now() - App.earlyAt > 3e5) return flush(true); if (document.hidden || !App.view) return; if (isStaff() && (openSession() || App.role === 'helper')) schedule(0); else if (Date.now() - (App.fullAt || 0) > 3e5) flush(true); }, 15000);

/* סרגל הדגמה */
function demoBar() { const R = { admin: 'מנהלת', helper: 'החתמה לערב אחד', pizza: 'אחראית פיצה', family: 'משפחה', join: 'כניסת הורה' }; $('#demo').innerHTML = '<b>הדגמה, שמות בדויים</b>' + Object.entries(R).map(([k, v]) => `<button data-a="demoRole" data-v="${k}" aria-pressed="${App.demoRole === k}">${v}</button>`).join(''); }
ACT.demoRole = d => { App.demoRole = d.v; closeSheet(true); App.ui = {}; boot(); demoBar(); scrollTo(0, 0); };
