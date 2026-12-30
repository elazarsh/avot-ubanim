/* label.js — מדבקת שם במדפסת תוויות P15, דרך בלוטות׳. 024, ADR 0018.
   המדבקה מצוירת בשחור לבן, ואותו ציור יוצא לתצוגה ולמדפסת. השרת לא יודע על זה: גודל הגליל, הכיול ומי שכבר הודפס נשמרים רק במכשיר שמחובר למדפסת */
'use strict';
const oops = (t, far) => Object.assign(new Error(t), { he: 1, far }), nap = ms => new Promise(r => setTimeout(r, ms));
/* ---------- המדפסת ---------- */
const P15 = {
  NAMES: ['P15', 'LP15', 'P12', 'S15'], dev: null, tx: null, size: 20, credits: 0, flow: false, oks: 0, err: '', mute: 0, wake: [], WAIT: 10000,
  can: () => { try { return typeof navigator.bluetooth?.requestDevice === 'function'; } catch { return false; } }, uuid: n => `0000${n}-0000-1000-8000-00805f9b34fb`,
  /* מה שהמדפסת אומרת: כמה חבילות מותר לשלוח, מה הגודל שלהן, שהמדבקה יצאה, או מה התקלה */
  hear(v) {
    const [a, b, c] = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    if (a === 1 && b) { this.credits += b; this.flow = true; } else if (a === 2 && c !== undefined) this.size = Math.max(20, Math.min(95, (b | c << 8) - 3)); else if (a === 0xaa || a === 0x4f) this.oks++;
    else if (a === 0xff) this.err = { 1: 'נגמרו המדבקות. מכניסים גליל ומנסים שוב', 2: 'המכסה של המדפסת פתוח', 3: 'המדפסת חמה מדי. מחכים דקה ומנסים שוב' }[b] || this.err; this.ring();
  },
  ring() { this.wake.splice(0).forEach(f => f()); },
  async until(ok, ms) { const end = Date.now() + ms; while (!ok()) { const left = end - Date.now(); if (left <= 0) return false; await new Promise(r => { this.wake.push(r); setTimeout(r, Math.min(left, 250)); }); } return true; },
  drop() { const g = this.dev?.gatt; this.tx = null; try { g?.disconnect(); } catch { } },
  /* הכפתור לוחץ, הדפדפן שואל איזו מדפסת. מדפסת שכבר נבחרה חוזרת לבד, אם הדפדפן זוכר */
  async pick(any) {
    const B = navigator.bluetooth, svc = [this.uuid('ff00')], mine = d => this.NAMES.some(n => (d.name || '').startsWith(n));
    if (!any && !this.lost) { const d = (await Promise.resolve(B.getDevices?.()).catch(() => 0) || []).find(mine); if (d) return d; }
    try { return await B.requestDevice(any ? { acceptAllDevices: true, optionalServices: svc } : { filters: this.NAMES.map(namePrefix => ({ namePrefix })), optionalServices: svc }); }
    catch (e) { throw oops(e.name === 'NotFoundError' ? 'לא נבחרה מדפסת. היא דלוקה וקרובה?' : e.name === 'SecurityError' || e.name === 'NotAllowedError' ? 'הדפדפן לא קיבל אישור לבלוטות׳. מאשרים אותו בהגדרות הטלפון' : 'הבלוטות׳ כבוי, או שהדפדפן לא מצליח להשתמש בו', e.name === 'NotFoundError'); }
  },
  async open(any) {
    this.err = ''; if (any) { this.drop(); this.dev = null; } if (this.tx && this.dev?.gatt.connected) return;
    if (!this.dev) { const d = this.dev = await this.pick(any); d.addEventListener('gattserverdisconnected', () => { if (this.dev === d) { this.tx = null; this.ring(); } }); }
    try {
      const all = (async () => {
        const s = await (await this.dev.gatt.connect()).getPrimaryService(this.uuid('ff00')), hear = e => this.hear(e.target.value), on = async n => { const c = await s.getCharacteristic(this.uuid(n)); c.addEventListener('characteristicvaluechanged', hear); await c.startNotifications(); }, tx = await s.getCharacteristic(this.uuid('ff02'));
        this.credits = 0; this.flow = false; this.size = 20; for (const n of ['ff03', 'ff01']) await on(n).catch(() => { }); await this.until(() => this.credits > 0, 1500); return tx;
      })(); all.catch(() => { }); this.tx = await Promise.race([all, nap(15000).then(() => { throw 0; })]); this.lost = 0;
    } catch { this.drop(); this.dev = null; this.lost = 1; throw oops('המדפסת לא ענתה. בודקים שהיא דלוקה, קרובה, ולא מחוברת לאפליקציה אחרת, ולוחצים שוב', true); }
  },
  /* חבילה אחרי חבילה, בקצב שהמדפסת מרשה. מדפסת שלא מנהלת קצב מקבלת הפסקה קבועה */
  async send(b) {
    let dry = 0; for (let i = 0; i < b.length;) {
      if (this.flow && this.credits < 1 && !await this.until(() => this.credits > 0 || this.err || !this.tx, 1000)) { if (++dry > 8) throw oops('המדפסת הפסיקה לענות. מכבים ומדליקים אותה, ומנסים שוב'); this.credits = 1; }
      if (this.err) throw oops(this.err); if (!this.tx) throw oops('המדפסת התנתקה. מקרבים את הטלפון ומנסים שוב'); const c = b.slice(i, i + this.size); i += c.length; this.credits--;
      try { await (this.tx.writeValueWithoutResponse ? this.tx.writeValueWithoutResponse(c) : this.tx.writeValue(c)); } catch { throw oops('השליחה למדפסת נקטעה. מנסים שוב'); } await nap(20);
    }
  },
  /* מחזיר true כשהמדפסת אישרה שהמדבקה יצאה. יש מדפסות שלא מאשרות */
  async print(job) { const want = this.oks + 1; this.err = ''; await this.send(job); await this.until(() => this.oks >= want || this.err || !this.tx, this.mute ? 2500 : this.WAIT); if (this.err) throw oops(this.err); if (this.oks < want) { this.mute = 1; return false; } this.mute = 0; return true; }
};
/* ---------- המדבקה ---------- */
const Label = {
  SIZES: ['40x12', '40x14', '40x15', '30x12', '30x14', '30x15', '50x15', '26x15', '22x14', '22x12'], DOT: 8, busy: 0, stop: 0, msg: '', bad: 0, fin: 0,
  /* sz: אורך על רוחב, במ״מ. dx, dy: הכיול, במ״מ. no: בלי המספר */
  opt() { const o = { sz: '40x12', no: 1, dark: 0, dx: 0, dy: 0, ...LS.get('lbl') }; if (!this.SIZES.includes(o.sz)) o.sz = '40x12'; [o.w, o.h] = o.sz.split('x').map(Number); return o; },
  set(k, v) { const { w, h, ...o } = this.opt(); o[k] = v; LS.set('lbl', o); },
  /* השם גדול ככל שנכנס, בשורה אחת או בשתיים. המספר בצד, כדי להתאים מדבקה לכרטיס */
  face(out, k, o) {
    const u = Math.min(o.h, 12) - 1.6, cy = o.h / 2, pad = 1.4, n = o.no ? String(k.card) : '', nw = n && Press.width(n, 4), x0 = n ? pad + nw + 2.2 : pad, tw = o.w - pad - x0, mid = x0 + tw / 2, wd = (s, em = 1) => Press.width(s, em), name = Core.kidName(k), w = name.split(' ');
    let two = null; for (let i = 1; i < w.length; i++) { const l = [w.slice(0, i).join(' '), w.slice(i).join(' ')], m = Math.max(...l.map(s => wd(s))); if (!two || m < two.m) two = { l, m }; }
    const e1 = Math.min(6.5, u / .95, tw / wd(name)), e2 = two ? Math.min(6.5, u / 1.9, tw / two.m) : 0, L = e2 > e1 ? two.l : [name], em = Math.max(e1, e2);
    L.forEach((s, i) => Press.text(out, s, mid, cy + (i - (L.length - 1) / 2) * em * .95 + em * .27, em, Press.K, 0, 1));
    if (n) { Press.text(out, n, pad + nw, cy + 4 * .275, 4, Press.K); out.push({ r: [[pad + nw + 1, cy - u / 2 + .6, .25, u - 1.2]], c: Press.K }); }
  },
  /* מדבקת בדיקה: מסגרת במרחק מ״מ אחד מכל קצה, וצלב באמצע */
  test(out, o) { const { w, h } = o, t = .25; out.push({ r: [[1, 1, w - 2, t], [1, h - 1 - t, w - 2, t], [1, 1, t, h - 2], [w - 1 - t, 1, t, h - 2], [w / 2 - 2, h / 2, 4, t], [w / 2, h / 2 - 2, t, 4]], c: Press.K }); Press.text(out, 'ימין', w - 3, h / 2 + 1, 3.6, Press.K); Press.text(out, 'שמאל', 3 + Press.width('שמאל', 3.6), h / 2 + 1, 3.6, Press.K); },
  /* d: נקודות למ״מ. 8 הן הנקודות של המדפסת עצמה, ואז אין אפור */
  draw(k, d = this.DOT) {
    const o = this.opt(), c = document.createElement('canvas'), out = [], raw = d === this.DOT; c.width = o.w * d; c.height = o.h * d; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; k ? this.face(out, k, o) : this.test(out, o);
    g.setTransform(d, 0, 0, d, raw ? o.dx * d : 0, raw ? o.dy * d : 0); for (const e of out) if (e.g) { g.save(); g.transform(e.s, 0, 0, -e.s, e.x, e.y); g.fill(new Path2D(GLYPHS[e.g][1])); g.restore(); } else e.r.forEach(r => g.fillRect(...r));
    if (raw) { const m = g.getImageData(0, 0, c.width, c.height), p = m.data; for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = p[i] < 140 ? 0 : 255; g.putImageData(m, 0, 0); } return c;
  },
  /* הראש מדפיס לרוחב הגליל, ולכן המדבקה מסתובבת: עמודה בציור היא שורה במדפסת */
  job(c) {
    const W = c.width, H = c.height, p = c.getContext('2d').getImageData(0, 0, W, H).data, bw = Math.ceil(H / 8), r = new Uint8Array(bw * W); for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (p[(y * W + x) * 4] < 128) { const q = H - 1 - y; r[x * bw + (q >> 3)] |= 128 >> (q & 7); }
    /* עוצמה, השכמה, התחלה, תמונה, עד המדבקה הבאה, סיום */ return new Uint8Array([0x10, 0xff, 0x10, 0, this.opt().dark ? 3 : 2, ...Array(15).fill(0), 0x10, 0xff, 0xf1, 2, 0x1d, 0x76, 0x30, 0, bw & 255, bw >> 8, W & 255, W >> 8, ...r, 0x1d, 0x0c, 0x10, 0xff, 0xf1, 0x45]);
  },
  sig: k => k.card + '|' + Core.kidName(k), done(k) { return (LS.get('lbd') || {})[k.id] === this.sig(k); }, mark(k) { const d = LS.get('lbd') || {}; delete d[k.id]; d[k.id] = this.sig(k); LS.set('lbd', Object.fromEntries(Object.entries(d).slice(-600))); }, used: () => !!LS.get('lbd'),
  named: k => !!k && !!(k.first || k.last),
  /* מי שקיבל כרטיס ריק מהערימה בשבועיים האחרונים: ילד חדש, או כרטיס שהוחלף. מי שבא מרשימה, השם כבר מודפס לו על הכרטיס */
  fresh() { const from = Core.dayPlus(today(), -14), swap = new Set(App.db.cards.map(c => c.replaced_by).filter(Boolean)), c = new Map(App.db.cards.map(x => [String(x.id), x.issued])); return active().filter(k => this.named(k) && String(c.get(String(k.card)) || '').slice(0, 10) >= from && (!/_\d+$/.test(k.id) || swap.has(String(k.card)))).sort(byCard); },
  wait() { return this.fresh().filter(k => !this.done(k)); },
  /* bad 2: לא הגענו למדפסת, ואז מציעים לבחור מכל המכשירים */
  say(t, bad) { this.msg = t; this.bad = bad || 0; const s = App.sheets.at(-1); if (s?.o?.lb) sheetDraw(s); },
  async run(list, any) {
    if (this.busy) return; this.busy = 1; this.stop = this.fin = 0; this.say('מתחברים למדפסת'); let n = 0, sure = 1;
    try {
      await P15.open(any); for (const k of list) { if (this.stop) break; this.say(!k ? 'מדבקת הבדיקה בדרך' : list.length > 1 ? `מדבקה ${n + 1} מתוך ${list.length}: ${Core.kidName(k)}` : 'המדבקה בדרך'); if (!await P15.print(this.job(this.draw(k)))) sure = 0; if (k) this.mark(k); n++; }
      fx.ok(); const t = !list[0] ? 'מדבקת הבדיקה נשלחה' : n === 1 ? 'המדבקה הודפסה' : `הודפסו ${n} מדבקות`; this.busy = 0; this.fin = list[0] && !this.stop ? 1 : 0; this.say(sure ? t : `${n === 1 ? 'המדבקה נשלחה' : `${n} מדבקות נשלחו`}. המדפסת לא אישרה, אז בודקים שיצאו`);
    } catch (e) { fx.bad(); P15.drop(); this.busy = 0; this.say((n ? plural(n, 'מדבקה אחת הודפסה', 'מדבקות הודפסו') + '. ' : '') + (e.he ? e.message : 'משהו השתבש בדרך למדפסת. מנסים שוב'), e.far ? 2 : 1); }
    render();
  }
};
/* ---------- מסכים ---------- */
const mmSay = o => { const f = v => { const a = Math.abs(v), w = Math.floor(a); return a === .5 ? 'חצי מ״מ' : (w === 1 ? 'מ״מ אחד' : w + ' מ״מ') + (a > w ? ' וחצי' : ''); }, l = [o.dx && f(o.dx) + (o.dx > 0 ? ' ימינה' : ' שמאלה'), o.dy && f(o.dy) + (o.dy > 0 ? ' למטה' : ' למעלה')].filter(Boolean); return l.length ? 'מוזז ' + l.join(/^\d/.test(l[1]) ? ' ו-' : ' ו') : 'בלי הזזה'; };
const lbSheet = ids => {
  const o = Label.opt(), all = ids.map(kid).filter(Label.named), left = all.length > 1 ? all.filter(k => !Label.done(k)) : all, l = left.length ? left : all, bt = P15.can(), pic = k => `<img class="lbl" style="aspect-ratio:${o.w}/${o.h}" alt="${esc('מדבקה: ' + kidNo(k))}" src="${Label.draw(k).toDataURL()}">`; if (!l.length) return '<p>אין כאן שם להדפיס.</p>';
  return `<div class="lbs">${l.slice(0, 3).map(pic).join('')}</div>${l.length > 3 ? `<p class="sm mut">ועוד ${l.length - 3}</p>` : ''}
  <label class="f">גודל המדבקה, במ״מ. כתוב על הגליל<select name="sz" data-c="lbSet" data-v="sz" ${Label.busy ? 'disabled' : ''}>${Label.SIZES.map(s => `<option value="${s}" ${s === o.sz ? 'selected' : ''}>${s.replace('x', ' על ')}</option>`).join('')}</select></label>
  ${Label.msg ? `<p class="lbm ${Label.bad ? 'no' : ''}" role="status">${esc(Label.msg)}</p>` : ''}
  ${Label.fin ? `<button class="btn p big" data-a="closeSheet">${ic('check')}סיום</button><button class="btn" data-a="${bt ? 'lbGo' : 'lbPng'}">${ic('print')}${all.length > 1 ? 'להדפיס את כולן שוב' : 'עוד מדבקה אחת'}</button>` : bt ? Label.busy ? l.length > 1 && all.length > 1 ? `<button class="btn big" data-a="lbStop">עצירה אחרי המדבקה הזאת</button>` : `<button class="btn p big" disabled>${ic('print')}מדפיסים</button>` : `<button class="btn p big" data-a="lbGo">${ic('print')}${l.length > 1 ? `הדפסת ${l.length} מדבקות` : 'הדפסה'}</button>${Label.bad === 2 ? '<button class="btn" data-a="lbGo" data-v="any">לא רואים אותה? לבחור מכל המכשירים</button>' : ''}`
    : `<button class="btn p big" data-a="lbPng">${ic('down')}תמונה לאפליקציה של המדפסת</button><p class="sm mut">בדפדפן הזה אין הדפסה ישירה. היא עובדת בכרום, באנדרואיד או במחשב. כאן שומרים תמונה, ומדפיסים אותה מהאפליקציה של המדפסת.</p>`}
  ${fold('lb', 'gear', 'כיול והתאמה', mmSay(o), `<label class="ck"><input type="checkbox" data-c="lbSet" data-v="no" ${o.no ? 'checked' : ''}>מספר הכרטיס ליד השם</label><label class="ck"><input type="checkbox" data-c="lbSet" data-v="dark" ${o.dark ? 'checked' : ''}>הדפסה כהה יותר</label>
  ${bt ? `<h3>כיול</h3><p>מדפיסים מדבקת בדיקה. המסגרת צריכה להיות באותו מרחק מכל הקצוות. אם היא לא, מזיזים ומדפיסים שוב.</p><button class="btn" data-a="lbTest" ${Label.busy ? 'disabled' : ''}>${ic('print')}מדבקת בדיקה</button><div class="two">${[['dx', .5, 'ימינה'], ['dx', -.5, 'שמאלה'], ['dy', -.5, 'למעלה'], ['dy', .5, 'למטה']].map(([k, v, t]) => `<button class="btn" data-a="lbMove" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div><p class="row sm"><span class="grow">${mmSay(o)}. כל לחיצה היא חצי מ״מ</span>${o.dx || o.dy ? '<button class="btn s" data-a="lbZero">איפוס</button>' : ''}</p><button class="btn" data-a="lbPng">${ic('down')}תמונה לאפליקציה של המדפסת</button>` : ''}`)}`;
};
const lbOpen = ids => { if (!Label.busy) { Label.msg = ''; Label.bad = Label.fin = 0; } openSheet({ title: ids.length > 1 ? 'מדבקות שם' : 'מדבקת שם', o: { lb: 1, ids }, html: () => lbSheet(ids) }); }, lbIds = () => { const { ids } = App.sheets.at(-1).o, l = ids.map(kid).filter(Label.named), w = l.length > 1 ? l.filter(k => !Label.done(k)) : l; return w.length ? w : l; };
ACT.label = d => lbOpen([d.v]); ACT.labelAll = () => { const l = Label.wait(); if (l.length) lbOpen(l.map(k => k.id)); }; ACT.labelPick = () => pickKid('למי מדפיסים מדבקה?', id => lbOpen([id]));
ACT.lbGo = d => { Label.run(lbIds(), d.v === 'any'); }; ACT.lbTest = () => { Label.run([null]); }; ACT.lbStop = () => { Label.stop = 1; Label.say('עוצרים אחרי המדבקה הזאת'); };
INP.lbSet = (v, el) => { Label.set(el.dataset.v, el.type === 'checkbox' ? el.checked ? 1 : 0 : v); reSheet(); }; ACT.lbMove = d => { Label.set(d.k, Math.max(-4, Math.min(4, Label.opt()[d.k] + +d.v))); reSheet(); }; ACT.lbZero = () => { Label.set('dx', 0); Label.set('dy', 0); reSheet(); };
/* בלי בלוטות׳: תמונה חדה, בגודל של המדבקה, לאפליקציה של המדפסת */
ACT.lbPng = async () => {
  const l = lbIds(), ok = t => { l.forEach(k => Label.mark(k)); Label.fin = 1; Label.say(t); render(); }, fs = await Promise.all(l.map(async k => new File([await new Promise(r => Label.draw(k, 24).toBlob(r, 'image/png'))], `מדבקה ${k.card}.png`, { type: 'image/png' })));
  try { if (navigator.canShare?.({ files: fs })) { await navigator.share({ files: fs }); return ok('התמונה נשלחה. מדפיסים אותה מהאפליקציה של המדפסת'); } } catch (e) { if (e.name === 'AbortError') return; } for (const f of fs) { saveBlob(f.name, f); await nap(200); } ok((fs.length > 1 ? 'התמונות נשמרו' : 'התמונה נשמרה') + '. מדפיסים מהאפליקציה של המדפסת');
};
/* אחרי רישום או החלפה: רק במכשיר שכבר הדפיס, כדי שלא להציע למי שאין לו מדפסת */
const lbToast = id => Label.used() && Label.named(kid(id)) ? { go: ['מדבקת שם', () => lbOpen([id])] } : {};
VIEWS.a_more_labels = () => {
  const l = Label.fresh(), w = l.filter(k => !Label.done(k)); return { band: `<h1>מדבקות שם</h1><p class="mut" style="margin-top:6px">${w.length ? plural(w.length, 'מדבקה אחת מחכה', 'מדבקות מחכות') : 'אין מדבקות שמחכות'}</p>`,
    main: `<p>מדפיסים שם ומדביקים על כרטיס ריק. כאן מופיעה מי שקיבלה כרטיס כזה בשבועיים האחרונים.</p>${w.length ? `<button class="btn p big" data-a="labelAll">${ic('print')}${w.length > 1 ? `הדפסת ${w.length} מדבקות` : 'הדפסת מדבקה'}</button>` : ''}<button class="btn" data-a="labelPick">${ic('search')}מדבקה לבת אחרת</button>${l.length ? `<div class="list">${[...w, ...l.filter(k => Label.done(k))].map(k => `<button class="li" data-a="label" data-v="${esc(k.id)}"><span class="tick">${esc(k.card)}</span><span class="grow t">${esc(Core.kidName(k))}</span>${Label.done(k) ? '<span class="tag">הודפסה</span>' : ic('print')}</button>`).join('')}</div>` : ''}<p class="sm mut">מדפסת P15, מחוברת בבלוטות׳ לטלפון הזה או למחשב. ״הודפסה״ נרשם רק במכשיר שהדפיס.</p>` };
};
