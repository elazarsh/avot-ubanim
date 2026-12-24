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
  mark(k, b, refs, on) {
    const a = this.state(k, b), id = k.id + '|' + b.id, w = this.all()[id] = this.all()[id] || {}, l = refs.filter(r => !a.met[r] && !!a.mine[r] !== on); if (!l.length) return; l.forEach(r => { w[r] = on ? 1 : 0; }); this.save();
    const z = this.state(k, b), full = c => c.items.every(i => z.has(i.ref)) && !c.items.every(i => a.has(i.ref)), ch = on && z.p.ch.filter(full);
    render(1); clearTimeout(this.t); this.t = setTimeout(() => this.send(), 1200);
    if (on && !z.left) { confetti(); setTimeout(confetti, 900); closeSheet(true); openSheet({ title: 'סיימתם את הספר!', html: () => `<div class="fin"><b class="num">${z.p.refs.length}</b><p>הלכות של ${esc(b.name)}. ${esc(k.first)}, כל הכבוד!</p><p class="sm">${esc(S('manager') || 'האחראי')} רואה שהשלמתם, ומאשר את הסיום.</p></div><button class="btn y big" data-a="closeSheet">איזה כיף</button>` }); }
    else if (on && ch.length) { confetti(); toast(ch.length > 1 ? `${ch.length} פרקים שלמים!` : `סיימתם את פרק ${Core.heb(ch[0].n)}, ${ch[0].name}!`); }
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
const canMark = b => S('parent_progress') === '1' && b.status === 'active';

/* הלימוד הבא, עם קישור לקריאה מראש */
function nextBox(k) {
  const n = App.view.next, b = n && k.books.find(x => x.id === n.book_id), p = b && Core.plan(b); if (!p) return '';
  return `<section class="nextup col"><p class="sm">${n.open ? 'הערב לומדים' : `הלימוד הבא: ${day(n.date)}, ${dm(n.date)}`}</p><h2>${esc(Core.spanLabel(n.from, n.to))}</h2><ol class="hal">${Core.spanItems(p, n.from, n.to).map(i => `<li><b>${refNum(i, n.from, n.to)}</b><a target="_blank" rel="noopener" href="${esc(i.url)}">${esc(i.title)}</a></li>`).join('')}</ol></section>`;
}
function studyBox(k, b) {
  const s = Study.state(k, b), pos = App.view.next?.book_id === b.id ? s.p.refs.slice(0, s.p.at[App.view.next.from] || 0) : [], behind = pos.filter(r => !s.has(r)).length, q = `data-k="${esc(k.id)}" data-b="${esc(b.id)}"`;
  return `<section class="box col book"><div class="row"><div class="grow"><p class="sm mut">הספר שלנו</p><h2>${esc(b.name)}</h2></div><b class="num pct">${Math.floor(100 * s.done / s.p.refs.length)}%</b></div><div class="track"><i style="width:${100 * s.done / s.p.refs.length}%"></i></div>
  <p>${b.finished ? 'סיימתם את הספר, והסיום אושר. מזל טוב!' : !s.left ? 'סיימתם את כל ההלכות! הסיום מחכה לאישור.' : `למדתם ${s.done} הלכות. ${leftTxt(s.left)} לסיום הספר.`}${b.siyum ? ` חוגגים ב${day(b.siyum)}, ${heb(b.siyum)}.` : ''}</p>
  <div class="chps">${s.p.ch.map(c => { const n = c.items.filter(i => s.has(i.ref)).length, t = c.items.length; return `<button class="${n === t ? 'full' : n ? 'some' : ''}" data-a="stCh" data-v="${c.n}" ${q} aria-label="פרק ${Core.heb(c.n)}, ${esc(c.name)}, ${n} מתוך ${t}"><b>${Core.heb(c.n)}</b><span>${n === t ? ic('check') : `${n}/${t}`}</span></button>`; }).join('')}</div>
  <p class="sm mut">${canMark(b) ? 'לוחצים על פרק כדי לראות מה נשאר בו, ולסמן מה שלמדתם בבית.' : 'לוחצים על פרק כדי לראות מה נשאר בו.'}</p>
  ${canMark(b) && behind > 0 && !Object.keys(s.mine).length ? `<button class="btn" data-a="stTill" ${q}>${ic('check')}למדנו הכול עד ${esc(Core.spanLabel(pos.at(-1), pos.at(-1)))}</button>` : ''}</section>`;
}
ACT.stTill = d => { const [k, b] = stBook(d), p = Core.plan(b), l = p.refs.slice(0, p.at[App.view.next.from]); ask('למדתם הכול עד כאן?', `נסמן ל${k.first} את כל ${l.length} ההלכות מתחילת הספר. אפשר לבטל אחר כך כל הלכה.`, 'כן, לסמן', () => Study.mark(k, b, l, true)); };
ACT.stCh = d => { const c0 = +d.v; openSheet({ live: 1, title: () => { const c = Core.plan(stBook(d)[1]).ch.find(x => x.n === c0); return `פרק ${Core.heb(c.n)}, ${c.name}`; }, html: () => {
  const [k, b] = stBook(d), s = Study.state(k, b), c = s.p.ch.find(x => x.n === c0), left = c.items.filter(i => !s.has(i.ref)).length, on = canMark(b), q = `data-k="${esc(k.id)}" data-b="${esc(b.id)}"`;
  return `<p>${left ? leftTxt(left) + ' בפרק' : 'הפרק הושלם!'}</p>${on && left ? `<button class="btn y" data-a="stAll" data-v="${c0}" ${q}>${ic('check')}למדנו את כל הפרק</button>` : ''}
  <div class="list hl">${c.items.map(i => `<div class="li ${s.has(i.ref) ? 'on' : ''}"><label><input type="checkbox" data-c="stOne" data-v="${i.ref}" ${q} ${s.has(i.ref) ? 'checked' : ''} ${!on || s.met[i.ref] ? 'disabled' : ''}><b>${Core.heb(i.n)}</b><span class="grow">${esc(i.title)}${s.met[i.ref] ? '<br><span class="sm mut">למדנו במפגש</span>' : ''}</span></label><a class="btn s" target="_blank" rel="noopener" href="${esc(i.url)}" aria-label="קריאת ${esc(i.title)}">${ic('book')}</a></div>`).join('')}</div>
  <p class="sm mut">הטקסט נפתח באתר המקור. ${esc(s.p.credit)}.</p>`; } }); };
INP.stOne = (v, el) => { const x = stBook(el.dataset); if (x) Study.mark(x[0], x[1], [el.dataset.v], el.checked); };
ACT.stAll = d => { const [k, b] = stBook(d); Study.mark(k, b, Core.plan(b).ch.find(c => c.n === +d.v).items.map(i => i.ref), true); };
