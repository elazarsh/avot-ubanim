/* study.js — הספר באפליקציית ההורים: הלימוד הבא, מה כבר למדנו, ומה נשאר לסיום.
   סימון חל מיד, נשמר בטלפון, ונשלח מרוכז כשיש קליטה. נשלח רק מה שהשתנה, כדי ששני הורים לא ידרסו זה את זה */
'use strict';
const Study = {
  t: 0, busy: false,
  all() { return App.mk || (App.mk = (DEMO ? null : LS.get('mk:' + slot())) || {}); },
  save() { if (!DEMO) LS.set('mk:' + slot(), App.mk); },
  /* המצב של ילד בספר: מה למד במפגשים, מה סומן בבית כולל מה שעוד לא נשלח, ומה נשאר */
  state(k, b) {
    const p = Core.plan(b), met = Core.unpack(b.met), mine = Core.unpack(b.done), w = this.all()[k.id + '|' + b.id] || {}; for (const r in w) if (w[r]) mine[r] = 1; else delete mine[r];
    const has = r => !!(met[r] || mine[r]), done = p.refs.filter(has).length; return { p, met, mine, has, done, left: p.refs.length - done };
  },
  mark(k, b, refs, on) { this.many([[k, b]], refs, on); },
  /* ילד אחד או כמה שלמדו יחד: כל אחד נרשם לעצמו, והמסך, החתימה והחגיגה פעם אחת */
  many(rows, refs, on) {
    if (!rows.length) return; const st = () => rows.map(([k, b]) => this.state(k, b)), full = l => l[0].p.ch.filter(c => c.items.every(i => l.every(z => z.has(i.ref)))).map(c => c.n), a = st(), sh = App.sheets.at(-1); let any = 0;
    rows.forEach(([k, b], n) => { const id = k.id + '|' + b.id, w = this.all()[id] = this.all()[id] || {}; refs.forEach(r => { if (!a[n].met[r] && !!a[n].mine[r] !== on) { w[r] = on ? 1 : 0; any = 1; } }); if (!Object.keys(w).length) delete this.all()[id]; }); if (!any) return; this.save(); fx.sign(on ? 4 : 0);
    const z = st(), was = full(a), ch = on ? full(z).filter(n => !was.includes(n)) : []; this.just = on ? new Set(refs.filter(r => !a.every(x => x.has(r)))) : null; if (sh?.snap && ch.length) sh.ch = ch; render(1); this.just = null; clearTimeout(this.t); this.t = setTimeout(() => this.send(), 1200);
    if (on && z.every(x => !x.left) && a.some(x => x.left)) { if (sh) sh.bye = null; confetti(); setTimeout(confetti, 900); closeSheet(true); hadran(rows); } else if (ch.length) confetti();
    if (!sh?.snap) praise(rows, a, ch);
  },
  async send() {
    clearTimeout(this.t); if (this.busy || App.role !== 'family') return; const m = this.all(), id = Object.keys(m).find(x => Object.keys(m[x]).length); if (!id) return; this.busy = true;
    const key = App.key, sent = { ...m[id] }, [child_id, book_id] = id.split('|'), L = v => Object.keys(sent).filter(r => sent[r] === v);
    try {
      const r = await post({ key, actions: [{ id: uid(), type: 'study.mark', data: { child_id, book_id, on: L(1), off: L(0) }, ts: new Date().toISOString(), day: today() }] }); if (key !== App.key) return; if (!r.ok) throw new Error(r.message);
      for (const x in sent) if (m[id][x] === sent[x]) delete m[id][x]; if (!Object.keys(m[id]).length) delete m[id]; this.save();
      if (!r.results[0].ok) toast(r.results[0].error, { err: 1 }); App.net = 'ok'; if (r.view) { setView(r.view); if (!DEMO) LS.set('view:' + slot(), r.view); } render(1); this.t = setTimeout(() => this.send(), 50);
    } catch { if (App.net !== 'off') toast('אין קליטה. הסימון שמור בטלפון ויישלח לבד'); App.net = 'off'; this.t = setTimeout(() => this.send(), 8000); }
    finally { this.busy = false; }
  }
};
addEventListener('online', () => Study.send());
const leftTxt = n => n === 1 ? 'נשארה הלכה אחת' : `נשארו ${n} הלכות`;
const stBook = d => { const k = App.view.kids.find(x => x.id === d.k), b = k?.books.find(x => x.id === d.b); return b && [k, b]; };
const canMark = b => S('parent_progress') === '1' && (b.status === 'active' || !!b.plan); /* ״הסתיים״ הוא של החבורה. משפחה יכולה להשלים גם אחר כך */

/* ---------- הדרך לסיום ---------- */
const STEP = ['המסע לסיום מתחיל כאן', 'יצאנו לדרך!', 'רבע ספר כבר אצלנו', 'עברנו את חצי הדרך!', 'הסיום כבר באופק', 'ממש לפני הסיום!', 'הדרן עלך!'];
const roadBar = (pct, who) => `<div class="road" style="--p:${pct}" role="img" aria-label="${pct}% מהדרך לסיום"><div class="ln"><i></i>${[25, 50, 75].map(m => `<span style="--at:${m}" class="${pct >= m ? 'on' : ''}"></span>`).join('')}<b>${esc(who || pct + '%')}</b></div><span class="end ${pct >= 100 ? 'on' : ''}">${ic('star')}<small>סיום</small></span></div>`;
/* אירוע סיום מוזכר רק אם המנהל קבע לו תאריך או טקסט */
function fest(b) { const d = b.siyum && b.siyum >= today() ? Math.round((toD(b.siyum) - toD(today())) / 864e5) : -1, x = S('siyum_text'); if (d < 0 && !x) return ''; return `<div class="fest">${ic('cup')}<div><b>${d < 0 ? 'כשמסיימים' : d === 0 ? 'הסיום היום!' : d === 1 ? 'הסיום מחר!' : `הסיום בעוד ${d} ימים`}</b><p>${d < 0 ? '' : hd(b.siyum) + '. '}${esc(x)}</p></div></div>`; }
/* למה זה שווה: מסר אחד, מתחלף כל שבוע. לחיצה מציגה עוד אחד */
function valueCard() { const l = Core.values(S('values')), v = l[(Math.floor(toD(today()) / 6048e5) + (App.ui.vi || 0)) % l.length]; return `<button class="val" data-a="valNext" ${l.length > 1 ? 'aria-label="עוד מסר"' : ''}>${v.t ? `<b>${esc(v.t)}</b>` : ''}<span>${esc(v.x)}</span>${v.q ? `<span class="src">״${esc(v.q)}״${v.s ? `<small>${esc(v.s)}</small>` : ''}</span>` : ''}</button>`; }
ACT.valNext = () => { App.ui.vi = (App.ui.vi || 0) + 1; render(1); };
const iluy = () => S('iluy') ? `<p class="iluy">הלימוד לעילוי נשמת <b>${esc(S('iluy'))}</b></p>` : '';
/* יעד משותף: מה צברנו ביחד ואיפה כולם בספר. סכומים בלבד */
function crew(b) {
  const g = App.view.group, n = App.view.next, p = b && Core.plan(b), at = p && n?.book_id === b.id ? p.at[n.from] || 0 : 0;
  return g ? fold('crew', 'kids', 'החבורה שלנו', `${g.slips} פתקים שצברנו ביחד`, `<p>${g.kids} בנות והמשפחות שלהן לומדות יחד את אותו הספר. ב-${plural(g.nights, 'ערב אחד', 'ערבים')} כבר צברנו ביחד <b>${g.slips} פתקים</b>.</p>${at ? `<p class="sm">היעד המשותף: לסיים את הספר. החבורה כבר עברה ${at} מתוך ${p.refs.length} הלכות.</p><div class="track"><i style="width:${100 * at / p.refs.length}%"></i></div>` : ''}`) : '';
}
function hadran(rows) { const [k, b] = rows[0], n = Core.plan(b).refs.length, who = andList(rows.map(([x]) => x.first)); openSheet({ title: 'הדרן עלך!', html: () => `<div class="fin"><b class="num">${n}</b><h2>${esc(b.name)}</h2><p>${esc(who)}, השלמתם את כל ${n} ההלכות של הספר. מזל טוב!</p>${iluy()}</div>${fest(b)}<p class="sm mut">${esc(S('manager') || 'האחראית')} רואה שהשלמתם, ומאשרת את הסיום.</p><button class="btn y big" data-a="closeSheet">איזו שמחה</button>` }); }
/* מילה טובה אחת אחרי סימון. קונפטי רק בציון דרך */
function praise(rows, was, ch) {
  const z = rows.map(([k, b]) => Study.state(k, b)), T = z[0].p.refs.length, i = z.reduce((m, x, n) => x.done - was[n].done > z[m].done - was[m].done ? n : m, 0), who = esc_(rows), add = z[i].done - was[i].done; if (z.some(x => !x.left) && add) return; if (add <= 0) return toast('נשמר');
  const x = Math.max(...z.map((y, n) => Core.road(y.done, T, was[n].done).crossed)), left = leftTxt(z[i].left), c = ch?.length && z[0].p.ch.find(q => q.n === ch.at(-1)), n = (LS.get('pr') || 0) + 1; LS.set('pr', n % 60); if (x) confetti();
  toast('נשמר. ' + (x === 90 ? `כמעט סיום, ${who}! ${left} בלבד` : x === 75 ? `שלושה רבעים מהספר! הסיום מתקרב, ${who}` : x === 50 ? `חצי ספר! כל הכבוד, ${who}` : x === 25 ? `רבע ספר כבר אצלכם. איזו התמדה, ${who}` : c ? `סיימתם את פרק ${Core.heb(c.n)}! כל הכבוד, ${who}` : z[i].left <= 10 ? `${left} לסיום הספר, ${who}!` : [`כל הכבוד, ${who}! ${left} לסיום`, `עוד צעד לסיום. ${plural(z[i].done, 'הלכה אחת כבר אצלכם', 'הלכות כבר אצלכם')}`, `ככה נראית התמדה. יפה מאוד, ${who}!`, `לומדות גם בבית. איזה יופי, ${who}!`, `צעד אחרי צעד מגיעים ליעד. חזק, ${who}!`][n % 5]));
}
const esc_ = rows => andList(rows.map(([k]) => k.first));
/* סרגל קבוע בתחתית חלון הסימון: כמה סומנו, שזה נשמר, וכפתור אישור. גם איקס שומר */
const snap = rows => rows.map(([k, b]) => [k.id, b.id, Study.state(k, b)]);
const snapNow = sh => sh.snap.map(([k, b, was]) => { const x = stBook({ k, b }); return x && { x, was, now: Study.state(...x) }; }).filter(Boolean);
function saveBar(sh) {
  const l = snapNow(sh), add = new Set(), rm = new Set(); l.forEach(({ was, now }) => now.p.refs.forEach(r => { if (now.has(r) && !was.has(r)) add.add(r); else if (!now.has(r) && was.has(r)) rm.add(r); })); const n = add.size, off = App.net === 'off' && Object.keys(Study.all()).length;
  return `<div class="savebar ${n || rm.size ? 'on' : ''}" role="status"><span class="grow">${n || rm.size ? `<b>${ic('check')}${n ? (n === 1 ? 'סומנה הלכה אחת' : `סומנו ${n} הלכות`) : 'הסימון הוסר'}${sh.ch ? '. הפרק הושלם!' : ''}</b><span class="sm">${off ? 'נשמר בטלפון, ויישלח לבד כשתהיה קליטה' : 'נשמר'}</span>` : '<span class="sm">כל סימון נשמר מיד</span>'}</span><button class="btn ${n || rm.size ? 'y' : ''}" data-a="closeSheet">${n || rm.size ? 'אישור' : 'סגירה'}</button></div>`;
}
const bye = sh => () => { const l = snapNow(sh).filter(({ was, now }) => now.p.refs.some(r => now.has(r) !== was.has(r))); if (!l.length) return; Study.send(); praise(l.map(q => q.x), l.map(q => q.was), sh.ch); };
const signed = ref => `<svg class="sg ${Study.just?.has(ref) ? 'ink' : ''}" viewBox="0 0 30 24" aria-hidden="true"><path pathLength="1" d="${SIGN[ref.split(':')[1] % 4]}"/></svg>`;

/* הלימוד הבא, עם קישור לקריאה מראש */
function nextBox(k) {
  const n = App.view.next, b = n && k.books.find(x => x.id === n.book_id), p = b && Core.plan(b); if (!p) return '';
  return `<section class="nextup col"><p class="sm">${n.open ? 'הערב לומדים' : `הלימוד הבא: ${hd(n.date)}`}</p><h2>${esc(Core.spanLabel(n.from, n.to))}</h2><ol class="hal">${Core.spanItems(p, n.from, n.to).map(i => `<li><b>${refNum(i, n.from, n.to)}</b><a target="_blank" rel="noopener" href="${esc(i.url)}">${esc(i.title)}</a></li>`).join('')}</ol></section>`;
}
/* FR-1808: במסך הראשי ארבעה פרקים סביב הלימוד הקרוב, ובלחיצה כולם. בחלון של ספר תמיד כולם */
function chNear(b, p, full, open) {
  const L = p.ch.length, n = App.view.next; if (full || L <= 8 || App.ui['ch_' + b.id]) return [p.ch, '']; const i = n?.book_id === b.id ? p.ch.findIndex(c => c.n === +String(n.from).split(':')[0]) : p.ch.findIndex(open), a = Math.max(0, Math.min((i < 0 ? L : i) - 1, L - 4));
  return [p.ch.slice(a, a + 4), `<button class="btn s more" data-a="set" data-k="ch_${esc(b.id)}" data-v="1">לכל ${L} הפרקים</button>`];
}
const chGrid = ([k, b], full) => { const s = Study.state(k, b), [ch, more] = chNear(b, s.p, full, c => c.items.some(i => !s.has(i.ref))), q = `data-k="${esc(k.id)}" data-b="${esc(b.id)}"`; return `<div class="chps">${ch.map(c => { const n = c.items.filter(i => s.has(i.ref)).length, t = c.items.length; return `<button class="${n === t ? 'full' : n ? 'some' : ''}" data-a="stCh" data-v="${c.n}" ${q} aria-label="פרק ${Core.heb(c.n)}, ${esc(c.name)}, ${n} מתוך ${t}"><b>${Core.heb(c.n)}</b><span>${n === t ? ic('check') : `${n}/${t}`}</span></button>`; }).join('')}</div>${more}`; };
function studyBox(k, b) {
  const s = Study.state(k, b), pos = App.view.next?.book_id === b.id ? s.p.refs.slice(0, s.p.at[App.view.next.from] || 0) : [], behind = pos.filter(r => !s.has(r)).length, q = `data-k="${esc(k.id)}" data-b="${esc(b.id)}"`;
  const w = Core.road(s.done, s.p.refs.length);
  return `<section class="box col book way s${w.step}"><div><p class="sm">הדרך לסיום, ${esc(b.name)}</p><h2>${b.finished ? 'מזל טוב! סיימתם את הספר' : STEP[w.step]}</h2></div>${roadBar(w.pct)}
  <p>${b.finished ? 'הסיום אושר. איזה הישג!' : !s.left ? 'סיימתם את כל ההלכות! הסיום מחכה לאישור.' : !s.done ? `${s.left} הלכות עד הסיום. כל ערב יחד וכל לימוד בבית מקרבים ליעד.` : `למדתם ${s.done} הלכות. ${leftTxt(s.left)} לסיום הספר.`}</p>${fest(b)}${valueCard()}
  ${chGrid([k, b])}
  <p class="sm mut">${canMark(b) ? 'לוחצים על פרק כדי לראות מה נשאר בו, ולסמן מה שלמדתם בבית.' : 'לוחצים על פרק כדי לראות מה נשאר בו.'}</p>
  ${canMark(b) && behind > 0 && !Object.keys(s.mine).length ? `<button class="btn" data-a="stTill" ${q}>${ic('check')}למדנו הכול עד ${esc(Core.spanLabel(pos.at(-1), pos.at(-1)))}</button>` : ''}</section>`;
}
ACT.stTill = d => { const [k, b] = stBook(d), p = Core.plan(b), l = p.refs.slice(0, p.at[App.view.next.from]); ask('למדתם הכול עד כאן?', `נסמן ל${k.first} את כל ${l.length} ההלכות מתחילת הספר. אפשר לבטל אחר כך כל הלכה.`, 'כן, לסמן', () => Study.mark(k, b, l, true)); };
ACT.stCh = d => { const c0 = +d.v, sh = { live: 1, snap: snap([stBook(d)]), title: () => { const c = Core.plan(stBook(d)[1]).ch.find(x => x.n === c0); return `פרק ${Core.heb(c.n)}, ${c.name}`; }, html: () => {
  const [k, b] = stBook(d), s = Study.state(k, b), c = s.p.ch.find(x => x.n === c0), left = c.items.filter(i => !s.has(i.ref)).length, on = canMark(b), q = `data-k="${esc(k.id)}" data-b="${esc(b.id)}"`;
  return `<p>${left ? leftTxt(left) + ' בפרק' : 'הפרק הושלם!'}</p>${on && left ? `<button class="btn" data-a="stAll" data-v="${c0}" ${q}>${ic('check')}למדנו את כל הפרק</button>` : ''}
  <div class="list hl">${c.items.map(i => `<div class="li ${s.has(i.ref) ? 'on' : ''}"><label><input type="checkbox" data-c="stOne" data-v="${i.ref}" ${q} ${s.has(i.ref) ? 'checked' : ''} ${!on || s.met[i.ref] ? 'disabled' : ''}><b>${Core.heb(i.n)}</b><span class="grow">${esc(i.title)}${s.met[i.ref] ? '<br><span class="sm mut">למדנו במפגש</span>' : ''}</span>${s.has(i.ref) ? signed(i.ref) : ''}</label><a class="btn s" target="_blank" rel="noopener" href="${esc(i.url)}" aria-label="קריאת ${esc(i.title)}">${ic('book')}</a></div>`).join('')}</div>
  <p class="sm mut">הטקסט נפתח באתר המקור. ${esc(s.p.credit)}.</p>${on ? saveBar(sh) : ''}`; } }; sh.bye = bye(sh); openSheet(sh); };
INP.stOne = (v, el) => { const x = stBook(el.dataset); if (x) Study.mark(x[0], x[1], [el.dataset.v], el.checked); };
ACT.stAll = d => { const [k, b] = stBook(d); Study.mark(k, b, Core.plan(b).ch.find(c => c.n === +d.v).items.map(i => i.ref), true); };

/* ---------- הספרים שלנו: הספר של המפגשים פתוח, וכל האחרים כריכות על מדף ---------- */
/* מצב של ספר לכמה ילדים יחד. rows: [[ילד, ספר]] */
const bkOf = rows => {
  const p = Core.plan(rows[0][1]), st = rows.map(([k, b]) => { const z = p && Study.state(k, b), T = p ? p.refs.length : b.sessions, d = p ? z.done : b.attended; return { k, b, d, T, full: b.finished || !!(p && !z.left), on: b.on }; }), full = st.filter(x => x.full), any = st.some(x => x.d);
  return { b: rows[0][1], p, st, full, all: full.length === st.length, any, s: full.length ? 0 : any ? 1 : 2, pct: p ? Core.road(Math.max(...st.map(x => x.d)), p.refs.length).pct : 0 };
};
function cover(x, ks) {
  const i = x.b.name.lastIndexOf(','), [sup, t] = i > 0 ? [x.b.name.slice(0, i), x.b.name.slice(i + 1).trim()] : ['', x.b.name], c = x.full.length ? 'done' : x.any ? 'part' : 'none';
  const st = x.all ? (ks.length > 1 ? 'כולנו סיימנו' : 'סיימנו!') : x.full.length ? 'הושלם: ' + andList(x.full.map(y => short(y.k, ks))) : x.any ? (x.p && ks.length < 2 ? x.pct + '%' : 'בתהליך') : x.p && canMark(x.b) ? 'למדנו? מסמנים' : 'של החבורה';
  return `<button class="cover ${c}" data-a="bk" data-v="${esc(x.b.id)}"><small>${esc(sup)}</small><b>${esc(t)}</b>${x.full.length ? ic('star') : x.any && x.p ? `<i style="--p:${x.pct}"></i>` : ''}<span>${esc(st)}</span></button>`;
}
/* ks: ילד אחד בפרופיל שלו, או כל המשפחה */
function shelf(ks) {
  const ids = [...new Set(ks.flatMap(k => k.books.filter(b => b.status !== 'active').map(b => b.id)))]; if (!ids.length) return ''; const l = ids.map(id => bkOf(ks.map(k => [k, k.books.find(b => b.id === id)]).filter(r => r[1]))).map((x, i) => [x, i]).sort(([a, i], [b, j]) => (a.s === 1 ? 0 : a.s === 0 ? 1 : 2) - (b.s === 1 ? 0 : b.s === 0 ? 1 : 2) || j - i).map(x => x[0]);
  const T = ks.map(k => Core.shelf(k.books.map(b => b.plan ? { ...b, done: Core.pack(Object.fromEntries(Core.plan(b).refs.filter(Study.state(k, b).has).map(r => [r, 1]))) } : b))), refs = T.reduce((s, x) => s + x.refs, 0), dn = l.filter(x => x.full.length).length, m = App.ui.shall ? l.length : 6;
  return `<section class="col shelf"><h3>${ks.length > 1 ? 'הספרים שלנו' : `הספרים של ${esc(ks[0].first || 'הכרטיס')}`}</h3>${refs ? `<p>${dn ? plural(dn, 'ספר אחד הושלם', 'ספרים הושלמו') + ', ו' : ''}${dn ? '' : 'כבר '}${plural(refs, 'הלכה אחת', 'הלכות')} ${ks.length > 1 ? 'של כולנו יחד' : 'בכל הספרים'}.</p>` : ''}<div class="covers">${l.slice(0, m).map(x => cover(x, ks)).join('')}</div>${l.length > m ? `<button class="btn s" data-a="set" data-k="shall" data-v="1">לכל ${l.length} הספרים</button>` : ''}</section>`;
}
/* אישור הסיום הוא של כל ילד לעצמו. לא כותבים ״אושר״ לכולם כשאחד עוד מחכה */
function okd(x, ks) { const y = x.st.filter(z => z.b.finished), n = x.st.filter(z => !z.b.finished), nm = l => esc(andList(l.map(z => short(z.k, ks)))), on = y.map(z => z.on).filter(Boolean).sort().at(-1), w = `לאישור של ${esc(S('manager') || 'האחראית')}`; return !y.length ? `כל ההלכות של הספר אצלכם. הסיום מחכה ${w}.` : `הסיום ${n.length ? `של ${nm(y)} ` : ''}אושר${on ? ` ב${hd(on)}` : ''}.${n.length ? ` של ${nm(n)} עוד מחכה ${w}.` : ''}`; }
const curKids = () => { const ks = famKids(), k = ks.find(x => x.id === App.ui.fk) || (ks.length === 1 ? ks[0] : null); return k ? [k] : ks; }, bkRows = id => curKids().map(k => [k, k.books.find(b => b.id === id)]).filter(r => r[1]);
ACT.bk = d => openSheet({ live: 1, give: 1, title: () => bkRows(d.v)[0][1].name, html: () => {
  const rows = bkRows(d.v), ks = rows.map(r => r[0]), x = bkOf(rows), b = x.b, on = canMark(b), solo = rows.length === 1;
  if (!x.p) return `${x.full.length ? `<div class="fin"><h2>${solo ? 'מזל טוב! סיימתם את הספר' : 'סיימו: ' + esc(andList(x.full.map(y => short(y.k, ks))))}</h2></div>` : ''}<div class="list">${x.st.map(y => `<div class="li"><b class="grow">${esc(short(y.k, ks))}</b><span class="sm">${y.b.rule === 'units' && +y.b.units ? `${y.b.units} ${esc(y.b.unit)}` : plural(y.d, 'מפגש אחד', 'מפגשים')}</span></div>`).join('')}</div>`;
  return `${x.all ? `<div class="fin"><b class="num">${x.p.refs.length}</b><h2>${solo ? 'סיימתם את הספר!' : 'כולכם סיימתם את הספר!'}</h2><p>${okd(x, ks)}</p></div>` : `<p>${x.any ? 'החבורה כבר סיימה את הספר הזה, ואפשר להשלים אותו בבית בקצב שלכם.' : 'החבורה כבר סיימה את הספר הזה. למדתם אותו? מסמנים כאן, וגם הוא נכנס לספרים שלכם.'}</p>`}
  ${on && !x.all ? `<button class="btn y big" data-a="bkAll" data-v="${esc(b.id)}">${ic('check')}למדנו את כל הספר</button>` : ''}
  ${x.all && solo ? '' : `<div class="col famst">${x.st.map(y => `<div>${solo ? '' : `<span class="row"><b class="grow">${esc(short(y.k, ks))}</b><span class="sm">${y.full ? 'הספר הושלם' : leftTxt(y.T - y.d)}</span></span>`}${roadBar(Core.road(y.d, y.T).pct)}</div>`).join('')}</div>`}
  ${solo ? chGrid(rows[0], 1) : famGrid(rows, 1)}<p class="sm mut">${on && !x.all ? 'או לוחצים על פרק ומסמנים מה למדתם.' : 'לוחצים על פרק כדי לראות מה למדתם בו.'}</p>`; } });
ACT.bkAll = d => { const rows = bkRows(d.v).filter(([k, b]) => Study.state(k, b).left), n = Core.plan(rows[0][1]).refs.length; if (rows.length === 1) return ask('למדתם את כל הספר?', `נסמן ל${short(rows[0][0], famKids())} את כל ${n} ההלכות של ${rows[0][1].name}. אפשר לבטל אחר כך כל הלכה.`, 'כן, לסמן', () => { const r = bkRows(d.v).filter(([k]) => k.id === rows[0][0].id); Study.mark(r[0][0], r[0][1], Core.plan(r[0][1]).refs, true); });
  const who = Object.fromEntries(rows.map(([k]) => [k.id, 1])), sh = { live: 1, bid: d.v, who, title: 'מי למדה את כל הספר?', html: () => { const ks = famKids(), l = bkRows(d.v).filter(([k]) => rows.some(([q]) => q.id === k.id)), sel = l.filter(([k]) => who[k.id]); return `<div class="chips">${l.map(([k]) => `<button data-a="sfWho" data-v="${esc(k.id)}" aria-pressed="${!!who[k.id]}">${who[k.id] ? ic('check') : ''}${esc(short(k, ks))}</button>`).join('')}</div><p class="sm mut">נסמן את כל ${n} ההלכות. אפשר לבטל אחר כך כל הלכה, גם לבת אחת.</p><button class="btn y big" data-a="bkAllGo" ${sel.length ? '' : 'disabled'}>${sel.length ? 'לסמן ל' + esc(andList(sel.map(([k]) => short(k, ks)))) : 'בוחרים מי למדה'}</button>`; } }; openSheet(sh); };
ACT.bkAllGo = () => { const sh = App.sheets.at(-1), rows = bkRows(sh.bid).filter(([k]) => sh.who[k.id]); Study.many(rows, Core.plan(rows[0][1]).refs, true); };

/* ---------- למדנו יחד: אותו ספר לכמה ילדים. מסמנים פעם אחת, ובוחרים מי למד ---------- */
const famRows = (ks, id) => ks.map(k => [k, k.books.find(b => b.id === id && b.plan)]).filter(x => x[1]);
const famBooks = ks => { const o = {}; ks.forEach(k => k.books.forEach(b => { if (b.status === 'active' && b.plan) o[b.id] = b; })); return Object.values(o); };
const famGrid = (rows, full) => { const b = rows[0][1], st = rows.map(([k, x]) => Study.state(k, x)), p = st[0].p, [ch, more] = chNear(b, p, full, c => c.items.some(i => st.some(z => !z.has(i.ref)))); return `<div class="chps">${ch.map(c => { const n = c.items.filter(i => st.every(z => z.has(i.ref))).length, some = c.items.some(i => st.some(z => z.has(i.ref))), t = c.items.length; return `<button class="${n === t ? 'full' : some ? 'some' : ''}" data-a="sfCh" data-v="${c.n}" data-b="${esc(b.id)}" aria-label="פרק ${Core.heb(c.n)}, ${esc(c.name)}, ${n} מתוך ${t} שכולן למדו"><b>${Core.heb(c.n)}</b><span>${n === t ? ic('check') : `${n}/${t}`}</span></button>`; }).join('')}</div>${more}`; };
function studyFam(ks, b) {
  const rows = famRows(ks, b.id), st = rows.map(([k, x]) => Study.state(k, x)), p = st[0].p, T = p.refs.length, pos = App.view.next?.book_id === b.id ? p.refs.slice(0, p.at[App.view.next.from] || 0) : [], behind = rows.filter((_, i) => pos.some(r => !st[i].has(r)) && !Object.keys(st[i].mine).length);
  const low = Core.road(Math.min(...st.map(z => z.done)), T).step; /* הכותרת והצבע לפי כולם יחד, בלי לסמן מי מוביל */
  return `<section class="box col book way s${low}"><div><p class="sm">הדרך שלנו לסיום</p><h2>${low === 6 ? 'הדרן עלך! ' : ''}${esc(b.name)}</h2></div>
  <div class="col famst">${rows.map(([k], i) => `<div><span class="row"><b class="grow">${esc(short(k, ks))}</b><span class="sm">${!st[i].left ? 'הספר הושלם' : leftTxt(st[i].left)}</span></span>${roadBar(Core.road(st[i].done, T).pct)}</div>`).join('')}</div>${fest(b)}${valueCard()}
  ${famGrid(rows)}
  <p class="sm mut">המספרים הם הלכות שכולן למדו. ${canMark(b) ? 'לוחצים על פרק ומסמנים פעם אחת לכל מי שלמדה.' : 'לוחצים על פרק כדי לראות מי למדה מה.'}</p>
  ${canMark(b) && behind.length ? `<button class="btn" data-a="sfTill" data-b="${esc(b.id)}">${ic('check')}למדנו הכול עד ${esc(Core.spanLabel(pos.at(-1), pos.at(-1)))}</button>` : ''}</section>`;
}
ACT.sfTill = d => { const ks = famKids(), rows = famRows(ks, d.b), p = Core.plan(rows[0][1]), l = p.refs.slice(0, p.at[App.view.next.from]); ask('למדתם הכול עד כאן?', `נסמן ל${andList(rows.map(([k]) => short(k, ks)))} את כל ${l.length} ההלכות מתחילת הספר. אפשר לבטל אחר כך כל הלכה, גם לבת אחת.`, 'כן, לסמן', () => Study.many(rows, l, true)); };
const sfSel = s => famRows(famKids(), s.bid).filter(([k]) => s.who[k.id]);
ACT.sfCh = d => { const c0 = +d.v, ks0 = famKids(), who = Object.fromEntries(famRows(ks0, d.b).map(([k]) => [k.id, 1])), sh = { live: 1, bid: d.b, who, snap: snap(famRows(ks0, d.b)), title: () => { const c = Core.plan(famRows(famKids(), d.b)[0][1]).ch.find(x => x.n === c0); return `פרק ${Core.heb(c.n)}, ${c.name}`; }, html: () => {
  const ks = famKids(), rows = famRows(ks, d.b), sel = sfSel(sh), st = rows.map(([k, b]) => [k, Study.state(k, b)]), on = canMark(rows[0][1]), p = st[0][1].p, c = p.ch.find(x => x.n === c0), pick = st.filter(([k]) => who[k.id]);
  return `<div class="col" style="gap:8px"><b>${on ? 'מי למדה?' : 'של מי?'}</b><div class="chips">${rows.map(([k]) => `<button data-a="sfWho" data-v="${esc(k.id)}" aria-pressed="${!!who[k.id]}">${who[k.id] ? ic('check') : ''}${esc(short(k, ks))}</button>`).join('')}</div></div>
  ${on && sel.length && pick.some(([, z]) => c.items.some(i => !z.has(i.ref))) ? `<button class="btn" data-a="sfAll" data-v="${c0}">${ic('check')}למדו את כל הפרק</button>` : ''}
  <div class="list hl">${c.items.map(i => { const has = st.filter(([, z]) => z.has(i.ref)).map(([k]) => k), all = pick.length && pick.every(([, z]) => z.has(i.ref)), met = pick.length && pick.every(([, z]) => z.met[i.ref]); return `<div class="li ${all ? 'on' : ''}"><label><input type="checkbox" data-c="sfOne" data-v="${i.ref}" ${all ? 'checked' : ''} ${!on || !pick.length || met ? 'disabled' : ''}><b>${Core.heb(i.n)}</b><span class="grow">${esc(i.title)}${has.length === st.length ? `<br><span class="sm mut">${met ? 'למדו במפגש' : 'כולן למדו'}</span>` : has.length ? `<br><span class="sm mut">בינתיים: ${esc(andList(has.map(k => short(k, ks))))}</span>` : ''}</span>${all ? signed(i.ref) : ''}</label><a class="btn s" target="_blank" rel="noopener" href="${esc(i.url)}" aria-label="קריאת ${esc(i.title)}">${ic('book')}</a></div>`; }).join('')}</div>
  <p class="sm mut">הטקסט נפתח באתר המקור. ${esc(p.credit)}.</p>${on ? saveBar(sh) : ''}`; } }; sh.bye = bye(sh); openSheet(sh); };
ACT.sfWho = d => { const s = App.sheets.at(-1); s.who[d.v] = !s.who[d.v]; render(1); };
INP.sfOne = (v, el) => { const s = App.sheets.at(-1); if (s?.who) Study.many(sfSel(s), [el.dataset.v], el.checked); };
ACT.sfAll = d => { const s = App.sheets.at(-1), rows = sfSel(s); if (rows.length) Study.many(rows, Core.plan(rows[0][1]).ch.find(c => c.n === +d.v).items.map(i => i.ref), true); };
