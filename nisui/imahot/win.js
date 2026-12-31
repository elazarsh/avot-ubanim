/* win.js — ילד זכה: קופסה סגורה עם השם שלו, קוראים לו ופותחים ביחד. רק אחרי החגיגה יש מקום להיות שותפים. 027, ADR 0022 */
'use strict';
/* פיצה מצוירת, משולש לכל ערב. זית, תירס, עגבנייה ובזיליקום */
const pizzaArt = n => {
  const a = Math.PI / n, pt = (r, t) => `${(r * Math.sin(t)).toFixed(1)} ${(-r * Math.cos(t)).toFixed(1)}`, wedge = (r, g = 0) => `M${pt(g, 0)}L${pt(r, -a)}A${r} ${r} 0 0 1 ${pt(r, a)}z`, z = n > 12 ? .7 : 1;
  const olive = (r, t) => `<circle cx="${(r * Math.sin(t)).toFixed(1)}" cy="${(-r * Math.cos(t)).toFixed(1)}" r="${5 * z}" fill="none" stroke="#3c4a2a" stroke-width="${3.6 * z}"/>`, corn = (r, t) => `<circle cx="${(r * Math.sin(t)).toFixed(1)}" cy="${(-r * Math.cos(t)).toFixed(1)}" r="${3.2 * z}" fill="#ffb300"/>`, leaf = (r, t) => `<ellipse cx="${(r * Math.sin(t)).toFixed(1)}" cy="${(-r * Math.cos(t)).toFixed(1)}" rx="${3.6 * z}" ry="${8 * z}" fill="#2f8f46"/>`, tom = r => `<circle cy="${-r}" r="${9 * z}" fill="#e2483a"/><circle cy="${-r}" r="${6 * z}" fill="#f5907f"/><path d="M${-5 * z} ${-r}H${5 * z}M0 ${-r - 5 * z}V${-r + 5 * z}" stroke="#e2483a" stroke-width="2"/>`;
  const top = i => [olive(68, -a / 2) + corn(74, a / 2.2) + leaf(46, 0), tom(64) + corn(40, 0) + corn(80, a / 1.8), leaf(70, a / 3) + olive(52, 0) + corn(76, -a / 2)][i % 3];
  return `<svg viewBox="-104 -104 208 208" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 * i / n).toFixed(2)})"><g class="sl"><path d="${wedge(100)}" fill="#cf8534"/><path d="${wedge(88)}" fill="#ffd970"/><path d="M${pt(100, a)}L0 0L${pt(100, -a)}" fill="none" stroke="#f0b84a" stroke-width="1.500"/>${top(i)}</g></g>`).join('')}</svg>`;
};
const Win = {
  nm: k => k.first || 'כרטיס ' + k.card,
  prizes: k => [...k.prizes.map(p => ['p', p]), ...(k.grand_prizes || []).map(p => ['g', p])].map(([t, p]) => ({ k, t, p, id: t + p.date + p.prize })),
  /* מה הטלפון הזה כבר חגג. בפעם הראשונה: פיצה שעוד מחכה, והגרלה מהשבוע האחרון, הן חדשות */
  seen(k) {
    let s = LS.get('won:' + k.id); const w = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    if (!s) LS.set('won:' + k.id, s = { p: k.earned - k.owed, d: this.prizes(k).filter(x => x.p.date < w).map(x => x.id) }); else if (s.p > k.earned) LS.set('won:' + k.id, s = { ...s, p: k.earned }); return s;
  },
  news() { return App.role !== 'family' || !App.view ? [] : famKids().flatMap(k => { const s = this.seen(k); return [...(k.earned > s.p ? [{ k, t: 'z', n: k.earned - s.p, id: 'z' + k.earned }] : []), ...this.prizes(k).filter(x => !s.d.includes(x.id))]; }); },
  key: e => e.k.id + e.id, later: () => LS.get('wonlater') || [],
  /* לא באמצע חיבור, הקלדה או חלון פתוח. מי שדחה לא מקבל את החלון שוב, והקופסה מחכה לו בראש המסך */
  check() { if (App.role !== 'family' || !App.view || App.ui.inv || App.ui.rg || App.claim || App.sheets.length || document.hidden) return; const l = this.later(), e = this.news().find(e => !l.includes(this.key(e))); if (e) this.open(e); },
  open(e, again) { const s = openSheet({ title: `הפתעה ל${this.nm(e.k)}`, cls: 'winsheet', tall: 1, e, again, html: () => this.html(e), bye: () => { if (!s.done && !again) /* ״אחר כך״ חל על כל מה שמחכה, ולא קופצת מיד הבאה */ LS.set('wonlater', [...new Set([...this.later(), ...this.news().map(this.key)])]); if (s.demo === undefined) setTimeout(() => render(1), 0); } }); return s; },
  html(e) {
    const n = N('every'), nm = esc(this.nm(e.k)), rw = esc(S('reward')), z = e.t === 'z', pz = z && /פיצה/.test(S('reward'));
    const head = z ? `${rw} ל${nm}!` : `פרס ל${nm}!`, sub = z ? `${pz ? 'כל משולש הוא ערב שלמדתם ביחד.' : `${n} ערבים שלמדתם ביחד.`}${e.n > 1 ? ` מחכות ${e.n}!` : ''}${e.k.owed ? ' אומרים לאחראית במפגש ומקבלים.' : ''}` : `השם עלה ${e.t === 'g' ? 'בהגרלה הגדולה' : 'בהגרלה'}${e.p.date ? ` ב-${dm(e.p.date)}` : ''}.${e.p.prize ? ` הפרס: ${esc(e.p.prize)}.` : ''}`;
    return `<div class="wn" data-n="${pz ? n : 0}"><div class="wbox"><div class="wbase">${pz ? pizzaArt(n) : `<div class="wcup">${ic(z ? 'star' : 'cup')}</div>`}</div><div class="wlid"><span>בשביל</span><b>${nm}</b><i>${ic('heart')}</i></div></div>
    <div class="wshut col"><p class="lead">קוראים ל${nm}, ופותחים ביחד.</p><button class="btn y big" data-a="winGo">פותחים!</button><button class="btn g" data-a="closeSheet">אחר כך</button></div>
    <div class="wopen col"><p class="wcnt" aria-hidden="true">&nbsp;</p><div class="wend col"><h1>${head}</h1><p class="lead">${sub}</p><div class="wask"></div><div class="two"><a class="btn g" target="_blank" rel="noopener" href="${esc(wa('', z ? `${S('reward')} ל${this.nm(e.k)}! ${n} ערבים של לימוד ביחד ב${S('program')}.` : `${this.nm(e.k)} עם פרס בהגרלה של ${S('program')}!`))}">${ic('wa')}לספר למשפחה</a><button class="btn w" data-a="closeSheet">סיימנו</button></div></div></div></div>`;
  },
  mark(e) { const s = this.seen(e.k); LS.set('won:' + e.k.id, e.t === 'z' ? { ...s, p: e.k.earned } : { ...s, d: [...s.d, e.id] }); LS.set('wonlater', this.later().filter(x => x !== this.key(e))); },
  /* FR-2703: אחרי פיצה בלבד, פעם אחת ביום, ולא למי שהסתיר את כפתור התרומה. מי שכבר תרם מקבל תודה, ולא בקשה */
  ask(s) {
    if (s.demo !== undefined) return s.demo ? this.part(s.demo) : '';
    if (s.again || s.e.t !== 'z' || !canGive() || !S('win_ask') || LS.get('nogive') || LS.get('winask') === today() || this.news().some(x => x.t === 'z')) return ''; LS.set('winask', today()); const y = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    return App.view.donations.some(d => d.status === 'confirmed' && d.date > y) ? `<section><span class="hh">${ic('heart')}</span><p>תודה שאתם שותפים!</p></section>` : this.part(S('win_ask'));
  },
  part: t => `<section><span class="hh">${ic('heart')}</span><p>${esc(t)}</p><button class="btn" data-a="winGive" aria-label="להיות שותפים, תרומה ל${esc(S('program'))}">להיות שותפים</button></section>`,
  box() { const l = this.later(); return this.news().filter(e => l.includes(this.key(e))).map(e => `<button class="box row winbox" data-a="winBox" data-v="${esc(this.key(e))}"><span class="wmini">${ic('heart')}</span><span class="grow"><b>הפתעה מחכה ל${esc(this.nm(e.k))}</b><br><span class="sm">קוראים ל${esc(this.nm(e.k))}, ופותחים ביחד</span></span></button>`).join(''); },
  again(ks) { const w = this.news().map(e => e.k.id); return ks.filter(k => k.owed && !w.includes(k.id)).map(k => `<button class="btn s" data-a="winAgain" data-v="${esc(k.id)}">לחגוג עם ${esc(this.nm(k))}</button>`).join(''); }
};
ACT.winBox = d => { const e = Win.news().find(e => Win.key(e) === d.v); if (e) Win.open(e); };
ACT.winAgain = d => { const k = App.view.kids.find(x => x.id === d.v); if (k) Win.open({ k, t: 'z', n: 1, id: '' }, 1); };
ACT.winGive = () => { const demo = App.sheets.at(-1)?.demo !== undefined; closeSheet(true); demo ? toast('אצל ההורים נפתח כאן דף התרומה') : ACT.fGive(); };
/* דוגמה למנהל, עם ילד בדוי ועם הטקסט שהוא מקליד עכשיו */
ACT.winDemo = () => { const t = ($('[name=win_ask]')?.value ?? S('win_ask')).trim(); closeSheet(true); Win.open({ k: { id: '', first: 'נועם', card: 1, owed: 1, earned: 1, prizes: [] }, t: 'z', n: 1, id: '' }, 1).demo = t; };
ACT.winGo = () => {
  const s = App.sheets.at(-1), w = s?.el.querySelector('.wn'); if (!w || s.done) return; s.done = 1; if (!s.again) Win.mark(s.e); s.el.firstElementChild.scrollTop = 0; w.classList.add('on');
  const n = +w.dataset.n, sl = [...w.querySelectorAll('.sl')], cnt = w.querySelector('.wcnt'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, step = calm ? 0 : Math.min(170, 1900 / Math.max(1, n)), on = f => s.el.isConnected && f();
  sl.forEach((x, i) => setTimeout(() => on(() => { x.classList.add('in'); cnt.textContent = i ? `${i + 1} ערבים` : 'ערב אחד'; if (!calm) fx.sign(i); }), calm ? 0 : 520 + i * step));
  setTimeout(() => on(() => { w.classList.add('end'); fx.win(); confetti(); w.querySelector('.wend .btn')?.focus({ preventScroll: true }); setTimeout(() => on(() => { const h = Win.ask(s); if (h) { w.querySelector('.wask').innerHTML = h; } }), calm ? 0 : 1800); }), calm ? 0 : 700 + n * step);
};
