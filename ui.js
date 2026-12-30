/* ui.js — עזרים משותפים: תצוגה בטוחה, תאריכים, אייקונים, רכיבים, צלילים */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return Array.from(a, b => (b % 36).toString(36)).join('') + Date.now().toString(36); };
const rnd = n => { const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; }; /* הגרלה בלי הטיה */
const today = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const toD = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
const dm = s => s ? toD(s).getDate() + '.' + (toD(s).getMonth() + 1) : '';
const dmy = s => s ? dm(s) + '.' + toD(s).getFullYear() : '';
const day = s => s ? 'יום ' + ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'][toD(s).getDay()] : '';
const gem = n => { if (n === 15) return 'ט״ו'; if (n === 16) return 'ט״ז'; const t = ['', 'י', 'כ', 'ל'][Math.floor(n / 10)] + ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'][n % 10]; return t.length > 1 ? t[0] + '״' + t[1] : t + '׳'; };
const heb = s => { try { const p = new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long' }).formatToParts(toD(s)), g = t => p.find(x => x.type === t).value; return gem(+g('day')) + ' ב' + g('month'); } catch { return ''; } };
/* מועד בכותרת או בהזמנה: יום ותאריך עברי, ולידו הלועזי בקטן. ברשימות צפופות, ביומן ובנתונים מהאקסל נשאר לועזי קצר */
const greg = s => `<small class="greg">${dmy(s)}</small>`, hd = s => s ? `${day(s)}, ${heb(s)} ${greg(s)}` : '';
const hm = ts => { const d = new Date(ts); return isNaN(d) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
/* 008 FR-809: כמה זמן נשאר להגרלה הגדולה. רק בשבועיים שלפניה, ולא ביום עצמו */
const soon = d => { const n = d ? Math.round((toD(d) - toD(today())) / 864e5) : 0; return n > 0 && n < 15 ? n === 1 ? 'מחר' : n === 2 ? 'מחרתיים' : n === 7 ? 'בעוד שבוע' : n === 14 ? 'בעוד שבועיים' : `בעוד ${n} ימים` : ''; }, hdT = s => `${day(s)}, ${heb(s)} (${dm(s)})`;
const nis = n => '₪' + Math.round(n).toLocaleString('he-IL');
/* חתימות בכתב יד: בכרטיסייה הישנה, ועל הלכה שסומנה */
const SIGN = ['M3 17c4-11 8-13 8-7s-4 10-1 8 6-12 9-9-3 9 0 8 5-5 8-8', 'M2 12c5-6 9-8 10-3s-5 9-3 9 8-13 11-10-4 9-1 9 4-3 8-5', 'M3 9c3 8 4 10 6 5s4-9 6-5-1 10 2 8 4-10 7-8 1 5 4 4', 'M2 15c6-1 7-11 10-9s-5 11-2 11 7-9 9-8-2 6 0 7 6-3 9-7'];
/* שם ומספר יחד, בכל מקום שמחברים, מוסיפים או מתקנים משהו של ילד. ככה ברור איזה ילד ואיזה כרטיס */
const kidNo = k => !k ? '' : k.first || k.last ? `${Core.kidName(k)}, כרטיס ${k.card}` : Core.kidName(k);
const plural = (n, one, many) => n === 1 ? one : n + ' ' + many;
const ph = p => p ? p.slice(0, 3) + '-' + p.slice(3) : '';

const I = {
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 8h3v3H8zM14 14h2v2h-2zM14 8h2M8 14v2', home: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z', kids: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 11a3 3 0 1 0-1-5.800M17 14.300c2.400.5 4 2.700 4 5.700',
  pizza: 'M3 7c5.500-4 12.500-4 18 0L12 21zM5 10c4.500-3 9.500-3 14 0M10 13h.01M14 12h.01M12 16.500h.01', chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.500l4.500 4.500L19 7.500',
  undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3', again: 'M20 5v5h-5M19.500 10a8 8 0 1 0 .5 5', cup: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 3 1.500 5 4 5M16 6h4c0 3-1.500 5-4 5M12 14v3M8 20h8', print: 'M7 9V4h10v5M7 17H4v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6h-3M7 14h10v6H7z', link: 'M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 6 6l1-1', torch: 'M13 3L6 13h5l-1 8 8-11h-5z',
  pad: 'M6 6h.01M12 6h.01M18 6h.01M6 12h.01M12 12h.01M18 12h.01M12 18h.01', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100', heart: 'M12 20S4 15 4 9.500A4.200 4.200 0 0 1 12 7a4.200 4.200 0 0 1 8 2.500C20 15 12 20 12 20z', wa: 'M4 20l1.300-4A8 8 0 1 1 8 18.700zM9 9.500c.5 3 2.500 5 5.500 5.500',
  book: 'M12 6c-2-1.500-5-2-8-1.500V18c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V4.500C17 4 14 4.500 12 6zM12 6v13.500', bell: 'M6 16V11a6 6 0 1 1 12 0v5l1.500 2h-15zM10 21h4', list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', card: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM9 6v12', edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', back: 'M9 5l7 7-7 7', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', star: 'M12 4l2.500 5 5.500.8-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.8z' };
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
const SLICE = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M3 10C13 2 27 2 37 10L20 38z" fill="#e8a13a"/><path d="M6 13c9-6 19-6 28 0L20 36z" fill="#fff0b3"/><circle cx="15" cy="15" r="3.300" fill="#cf2f24"/><circle cx="25" cy="16" r="3.300" fill="#cf2f24"/><circle cx="20" cy="25" r="3" fill="#cf2f24"/></svg>';

/* QR כנתיב SVG אחד. כרטיס ילד: גרסה 1, ספרות בלבד, תיקון שגיאות מרבי */
function qr(text, numeric) {
  const q = qrcode(numeric ? 1 : 0, numeric ? 'H' : 'M'); q.addData(text, numeric ? 'Numeric' : 'Byte'); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += `M${x + 2} ${y + 2}h${w}v1h-${w}z`; x += w; }
  return `<svg class="q" viewBox="0 0 ${n + 4} ${n + 4}" shape-rendering="crispEdges" role="img" aria-label="ברקוד"><path fill="#fff" d="M0 0h${n + 4}v${n + 4}H0z"/><path fill="#000" d="${d}"/></svg>`;
}
const kidQR = card => qr(Core.code(card), true);

function punch(k, every, opt = {}) {
  /* k: {first,last,card,total,opening,stamps[]} */
  const full = k.total > 0 && k.total % every === 0 && k.owed > 0, base = full ? k.total - every : k.total - k.total % every, n = k.total - base, slots = [];
  for (let i = 0; i < every; i++) {
    const idx = base + i, on = i < n, dt = idx < k.opening ? '' : k.stamps[idx - k.opening];
    if (on) slots.push(`<div class="st${opt.fresh && i === n - 1 ? ' new' : ''}" style="--r:${[-11, 7, -4, 13, -8][(idx * 3) % 5]}deg">${dt ? dm(dt) : '<svg class="i" viewBox="0 0 24 24"><path d="' + I.check + '"/></svg>'}</div>`);
    else slots.push(i === every - 1 ? `<div class="pz" title="${esc(S('reward'))}">${SLICE}</div>` : `<div>${i + 1}</div>`);
  }
  const left = every - k.total % every;
  return `<div class="punch" style="--under:${opt.under || 'var(--bg)'}"><header><div><b>${esc(k.first + ' ' + k.last)}</b><div class="sm mut">${k.pending ? 'הכרטיסייה הישנה עוד לא נקלטה' : full ? 'כרטיסייה מלאה!' : 'עוד ' + plural(left, 'מפגש אחד', 'מפגשים') + ' ל' + esc(S('reward'))}</div></div><span class="num">${esc(k.card)}</span></header><div class="slots">${slots.join('')}</div></div>`;
}
const pips = (n, every) => `<i class="pips" style="--e:${every};--n:${n}" aria-hidden="true"></i>`; /* שורת חורים קטנה, אלמנט אחד לילד, כדי שהקיר יישאר מהיר */
const mini = (n, every) => `<span class="mini" aria-hidden="true">${Array.from({ length: every }, (_, i) => `<i${i < n ? ' class="x"' : ''}></i>`).join('')}</span>`;
/* מסך רגוע, FR-1809: מה שלא צריך עכשיו מקופל בשורה אחת עם סיכום, ורשימה ארוכה נפתחת בהדרגה. מה שנפתח נשאר פתוח כשהמסך מצויר שוב */
const fold = (id, icon, title, sum, html) => `<details class="fold" data-fold="${id}" ${App.ui['f_' + id] ? 'open' : ''}><summary>${ic(icon)}<span class="grow"><b>${title}</b>${sum ? `<span class="sm mut">${sum}</span>` : ''}</span></summary><div class="col">${html}</div></details>`;
document.addEventListener('toggle', e => { const k = e.target.dataset?.fold; if (k) App.ui['f_' + k] = e.target.open; }, true);
const upTo = (id, l, n, row, none) => { const m = App.ui['n_' + id] || n, left = l.length - m; return `<div class="list">${l.slice(0, m).map(row).join('') || `<div class="empty">${none}</div>`}</div>${left > 0 ? `<button class="btn s more" data-a="moreL" data-v="${id}" data-n="${m + 30}">להציג עוד (נשארו ${left})</button>` : ''}`; };
const kpis = a => `<div class="kp k${a.length}">${a.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>`;
const bars = (a, hi) => { const m = Math.max(1, ...a.map(x => x.v)); const W = a.length > 14; if (W) requestAnimationFrame(() => document.querySelectorAll('.scroll.wide').forEach(e => { e.scrollLeft = -e.scrollWidth; })); /* הרבה עמודות: גוללים, ומתחילים מהאחרונות */ return `<div class="scroll ${W ? 'wide' : ''}" ${W ? `style="--n:${a.length}"` : ''}><div class="bars">${a.map((x, i) => `<div class="${i === hi ? 'hi' : ''}" title="${esc(x.l + ': ' + x.v)}">${x.v}<i style="height:${100 * x.v / m}%"></i></div>`).join('')}</div><div class="xs">${a.map((x, i) => `<span>${(a.length - 1 - i) % Math.ceil(a.length / 6) ? '' : esc(x.l)}</span>`).join('')}</div></div>`; };
const hbars = (a, fmt = v => v) => { const m = Math.max(1, ...a.map(x => x.v)); return `<div class="hb">${a.map(x => `<span>${esc(x.l)}</span><i style="width:${Math.max(1, 100 * x.v / m)}%" title="${esc(x.l + ': ' + fmt(x.v))}"></i><b class="num">${esc(fmt(x.v))}</b>`).join('')}</div>`; };

/* הודעות קופצות */
function toast(msg, opt = {}) {
  const t = $('#toast'), d = document.createElement('div'); if (opt.err) d.className = 'e'; d.setAttribute('role', 'status'); d.append(msg);
  if (opt.undo) { const b = document.createElement('button'); b.textContent = 'ביטול'; b.onclick = () => { d.remove(); opt.undo(); }; d.append(b); }
  if (opt.go) { const b = document.createElement('button'); b.textContent = opt.go[0]; b.onclick = () => { d.remove(); opt.go[1](); }; d.append(b); }
  while (t.children.length > 1) t.firstChild.remove(); t.append(d); setTimeout(() => d.remove(), opt.err ? 5500 : opt.go ? 9000 : opt.undo ? 5000 : 2600);
}
/* צלילים */
let actx; const tone = (f, len = .09, at = 0, type = 'square', vol = .12) => { try { actx = actx || new (window.AudioContext || webkitAudioContext)(); actx.resume(); const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + len); } catch { } };
const fx = { sign(i) { tone(520 + i * 38, .045, 0, 'triangle', .05); navigator.vibrate?.(12); }, ok() { tone(1320); navigator.vibrate?.(50); }, pizza() { [880, 1175, 1568].forEach((f, i) => tone(f, .16, i * .1)); navigator.vibrate?.([50, 40, 120]); }, near() { [988, 1319].forEach((f, i) => tone(f, .13, i * .12, 'triangle', .16)); navigator.vibrate?.([40, 60, 40]); }, dup() { tone(420, .06, 0, 'sine'); }, bad() { tone(170, .25); navigator.vibrate?.([120, 60, 120]); }, tick() { tone(700 + rnd(300), .03, 0, 'triangle', .07); }, win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .3, i * .12, 'triangle', .2)); } };
function confetti() { if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; for (let i = 0; i < 46; i++) { const e = document.createElement('i'); e.className = 'cf'; e.style.cssText = `left:${rnd(100)}%;background:${['#ffc72e', '#fff', '#ff8277', '#9dafff'][i % 4]};--dx:${rnd(160) - 80}px;animation-delay:${rnd(700)}ms`; document.body.append(e); setTimeout(() => e.remove(), 3400); } }

/* קבצים, העתקה, ווטסאפ */
async function saveFile(name, text) {
  if (window.claude?.use) { const d = await claude.use('downloads'); if (!d) return toast('הורדת קבצים לא זמינה כאן', { err: 1 }); try { await d.save({ filename: name, data: text }); } catch (e) { if (e.code !== 'declined') toast(e.code === 'host_unavailable' ? 'באפליקציה אי אפשר לשמור קבצים. פותחים את הדף בדפדפן' : 'הקובץ לא נשמר', { err: 1 }); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
/* קובץ מוכן: נשמר בטלפון, או נשלח ישר דרך ״שיתוף״ */
function saveBlob(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
const csv = rows => '\ufeff' + rows.map(r => r.map(c => { let s = String(c ?? ''); if (/^[=+@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('הועתק'); } catch { openSheet({ title: 'העתקה ידנית', html: () => `<textarea readonly>${esc(t)}</textarea>` }); } }
const wa = (p, text) => `https://wa.me/${p ? '972' + p.replace(/^0/, '') : ''}?text=${encodeURIComponent(text)}`;
