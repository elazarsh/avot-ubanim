/* scan.js — סריקה רציפה: כמה כרטיסים בפריים אחד, בלי ללחוץ. מנוע מובנה באנדרואיד, ZXing בשאר */
'use strict';
const Scan = {
  on: false, seen: new Map(), fresh: 0, last: null, marks: [], pad: '',
  async open() {
    const s = openSession(); if (!s) return toast('קודם פותחים ערב', { err: 1 });
    this.on = true; this.last = null; this.ask = 0; this.fresh = 0; this.marks = []; this.seen.clear(); this.bads = new Map(); this.good = 0; this.padOn = false; this.pad = ''; tone(1, .01, 0, 'sine', .001);
    const e = this.el = document.createElement('div'); e.className = 'scan'; e.innerHTML = `<div class="hd"><button class="x" data-a="scanClose" aria-label="סיום סריקה">${ic('x')}</button><div style="text-align:center"><b id="scN"></b><div class="sm" id="scT"></div></div><button class="x hide" id="scL" data-a="scanTorch" aria-label="פנס">${ic('torch')}</button><span id="scS" style="width:44px"></span></div><div class="view"><video playsinline muted></video><div class="fr"></div><div class="empty hide" id="scE" style="position:absolute;inset:0;display:grid;place-content:center;gap:12px;color:#fff"></div></div><div class="ft"></div>`;
    document.body.append(e); this.paint();
    if (DEMO) return Sim.start($('.view', e));
    try { await this.camera(); } catch (x) { const b = $('#scE'); if (!b) return; b.classList.remove('hide'); b.textContent = x.name === 'NotAllowedError' && HOSTED ? 'המצלמה חסומה. מאשרים אותה כשהדפדפן שואל. בתוך אפליקציית Claude היא לא עובדת: פותחים את הקישור ב-Chrome או בספארי. בינתיים מסמנים כאן לפי מספר.' : x.name === 'NotAllowedError' ? 'אין הרשאה למצלמה. מאשרים בהגדרות הדפדפן, או מסמנים כאן לפי מספר.' : 'המצלמה לא נפתחה. אפשר לסמן לפי מספר.'; this.padOn = true; this.paint(); }
  },
  async camera() {
    const v = $('video', this.el), st = this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } });
    if (!this.on) return st.getTracks().forEach(t => t.stop());
    v.srcObject = st; await v.play(); const tr = st.getVideoTracks()[0], cap = tr.getCapabilities?.() || {};
    if (cap.focusMode?.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => { });
    if (cap.torch) { $('#scL').classList.remove('hide'); $('#scS').classList.add('hide'); }
    navigator.wakeLock?.request('screen').then(w => { this.wake = w; }).catch(() => { });
    const read = await this.engine(); const loop = async () => {
      if (!this.on) return; const t = performance.now();
      if (v.readyState > 1) try { (await read(v)).forEach(c => this.code(c)); } catch (x) { this.err = x; }
      setTimeout(loop, Math.max(0, 45 - (performance.now() - t)));
    }; loop();
  },
  /* רק מה שבתוך הריבוע שעל המסך נשלח לזיהוי, ולכן ברקוד שמחוץ לו לא יכול להיקלט. הווידאו מוצג ב-cover, ומתרגמים את הריבוע לפיקסלים שלו */
  area(v) {
    const W = v.videoWidth, H = v.videoHeight, f = v.parentElement?.querySelector('.fr'); if (!f || !W || !H) return [0, 0, W, H]; const r = v.getBoundingClientRect(), q = f.getBoundingClientRect(), k = Math.max(r.width / W, r.height / H), x0 = r.left + (r.width - W * k) / 2, y0 = r.top + (r.height - H * k) / 2;
    const x = Math.max(0, (q.left - x0) / k), y = Math.max(0, (q.top - y0) / k), w = Math.min(W, (q.right - x0) / k) - x, h = Math.min(H, (q.bottom - y0) / k) - y; return w > 0 && h > 0 ? [x, y, w, h].map(Math.round) : [0, 0, W, H];
  },
  async engine() {
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), cut = v => { const [x, y, w, h] = this.area(v), k = Math.min(1, 1440 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); g.drawImage(v, x, y, w, h, 0, 0, c.width, c.height); return c; };
    try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) { const d = new BarcodeDetector({ formats: ['qr_code'] }); this.kind = 'native'; return async v => (await d.detect(cut(v))).map(x => x.rawValue); } } catch { }
    this.kind = 'zxing'; ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => f.endsWith('.wasm') ? ROOT + 'vendor/zxing_reader.wasm' : f } });
    return async v => { cut(v); return (await ZXingWASM.readBarcodes(g.getImageData(0, 0, c.width, c.height), { formats: ['QRCode'], maxNumberOfSymbols: 16, tryHarder: true, tryInvert: false, tryDownscale: true })).filter(r => r.isValid).map(r => r.text); };
  },
  code(txt) { const r = Core.readCode(txt), n = r.n, t = Date.now(); if (r.bad) return this.wrong(txt, r, t); this.good = t; const p = this.seen.get(n) || 0; this.seen.set(n, t); if (t - p < 4000) return; this.mark(n, 'scan'); },
  /* לכרטיס שהספח עוד מחובר אליו יש שני ברקודים, ולכן מזהירים רק כשלא נקרא כרטיס תקין באותו זמן */
  wrong(txt, r, t) {
    const w = this.bads.get(txt) || { said: 0, last: 0 }; if (t - w.last > 1000) w.from = t; w.last = t; this.bads.set(txt, w); if (t - w.from < 700 || t - this.good < 1500 || t - w.said < 6000) return; w.said = t; fx.bad();
    if (r.bad === 'stub') this.say('bad', r.n, 'זה הספח להורים', 'סורקים את הברקוד הגדול שעל הכרטיס'); else if (r.bad === 'broken') this.say('bad', '!', 'הברקוד משובש', 'לוחצים ״לפי מספר״ ומקלידים את מה שכתוב על הכרטיס'); else this.say('bad', '!', 'זה לא כרטיס של התוכנית', 'הברקוד לא שלנו, ואף אחד לא סומן');
  },
  mark(n, method) {
    const s = openSession(); if (!s) return; const r = Core.childByCard(App.db, n), k = r.child;
    if (r.state === 'free' && method === 'number' && this.ask !== n) { this.ask = n; this.pad = String(n); fx.bad(); return this.say('bad', n, 'המספר לא מוכר', 'כרטיס חדש? לוחצים שוב על האישור'); }
    if (r.state === 'free' && method === 'scan' && Core.unprinted(App.db, n)) { fx.bad(); return this.say('bad', n, 'הכרטיס לא הודפס אצלנו', 'אף אחד לא סומן. אם הוא אמיתי, לוחצים ״לפי מספר״ ומקלידים'); }
    const fresh = r.state === 'free'; this.ask = 0;
    if (r.state === 'void' || (r.state === 'replaced' && (!k || k.status === 'erased'))) { fx.bad(); return this.say('bad', n, 'הכרטיס מבוטל', 'נותנים לילד כרטיס חדש'); }
    if (r.state === 'replaced') { fx.bad(); return this.say('bad', n, 'כרטיס ישן של ' + Core.kidName(k), 'הכרטיס החדש שלו: ' + k.card); }
    const o = act('card.scan', { session_id: s.id, card: n, method }, { quiet: 1 }); if (!o) return; const k2 = kid(o.child_id); if (fresh) { this.marks.push(k2.id); fx.ok(); App.dirty = true; return this.fresh++, this.say('new', n, 'ילד חדש נוסף למאגר', 'מסומן. להגיד להורה לתת לו שם באפליקציה'); }
    const x = st().by.get(k.id), pz = !o.dup && filled(x), nr = nearly(x);
    if (o.dup) { fx.dup(); return this.say('', k.card, Core.kidName(k), 'כבר מסומן הערב'); }
    this.marks.push(k.id); pz ? fx.pizza() : nr ? fx.near() : fx.ok(); this.say(pz ? 'pizza' : nr ? 'near' : 'ok', k.card, Core.kidName(k), stampMsg(x));
    const w = $('.view', this.el); w.classList.add('hit'); clearTimeout(this.ht); this.ht = setTimeout(() => w.classList.remove('hit'), 160); App.dirty = true;
  },
  say(c, n, a, b) { this.last = { c, n, a, b }; this.paint(); },
  paint() {
    if (!this.on) return; const s = openSession(); if (!s) return this.close(); const n = Core.present(App.db, s.id).length;
    $('#scN').textContent = n; $('#scT').textContent = 'הגיעו הערב' + (this.fresh ? ', ' + plural(this.fresh, 'אחד חדש', 'חדשים') : '');
    const l = this.last, p = this.pad && Core.childByCard(App.db, this.pad);
    $('.ft', this.el).innerHTML = `<div class="last ${l ? l.c : ''}" role="status">${l ? `<span class="num">${esc(l.n)}</span><div><b>${esc(l.a)}</b><span class="sm">${esc(l.b)}</span></div>` : '<span>עוברים לאט מעל הכרטיסים, בגובה 40 ס״מ בערך. חשוך? עוצרים לרגע מעל כל זוג</span>'}</div>
    ${tonightStrip()}${this.padOn ? `<div class="last"><span class="num">${esc(this.pad || '־')}</span><b>${p ? esc(p.state === 'free' ? 'כרטיס חדש' : p.child && p.state !== 'void' ? Core.kidName(p.child) : 'כרטיס מבוטל') : 'הקלדת מספר'}</b></div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button data-a="padKey" data-v="${d}">${d}</button>`).join('')}<button data-a="padKey" data-v="del" aria-label="מחיקה">${ic('x')}</button><button data-a="padKey" data-v="0">0</button><button data-a="padGo" style="background:var(--sun);color:var(--sunInk)" aria-label="סימון">${ic('check')}</button></div>` : ''}
    <div class="row wrap"><button class="btn y s" data-a="forgot">${ic('search')}שכח כרטיס</button><button class="btn g s" data-a="padToggle">${ic('pad')}${this.padOn ? 'הסתרת מקלדת' : 'לפי מספר'}</button><button class="btn g s" data-a="scanUndo" ${this.marks.length ? '' : 'disabled'}>${ic('undo')}ביטול אחרון</button></div>`;
  },
  close() { if (!this.on) return; this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.wake?.release?.().catch(() => { }); Sim.stop(); this.el.remove(); render(1); }
};
/* שכח כרטיס: בוחרים לפי שם, והמצלמה ממשיכה לעבוד מתחת */
ACT.forgot = () => pickKid('מי שכח את הכרטיס?', id => { if (Scan.on) Scan.mark(+kid(id).card, 'forgot'); });
ACT.scan = () => Scan.open(); ACT.scanClose = () => Scan.close();
ACT.scanTorch = async () => { try { Scan.torch = !Scan.torch; await Scan.stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: Scan.torch }] }); } catch { } };
ACT.scanUndo = () => { const id = Scan.marks.pop(), s = openSession(); if (!id || !s) return; act('att.unmark', { session_id: s.id, child_id: id }, { quiet: 1 }); Scan.seen.set(+kid(id).card, Date.now()); Scan.say('', kid(id).card, Core.kidName(kid(id)), 'הסימון בוטל'); };
ACT.padToggle = () => { Scan.padOn = !Scan.padOn; Scan.pad = ''; Scan.paint(); };
ACT.padKey = d => { Scan.pad = d.v === 'del' ? Scan.pad.slice(0, -1) : (Scan.pad + d.v).replace(/^0+/, '').slice(0, 4); Scan.paint(); };
ACT.padGo = () => { if (!Scan.pad) return; const n = +Scan.pad; Scan.pad = ''; Scan.mark(n, 'number'); Scan.paint(); };

/* בהדגמה אין מצלמה: שולחן עם כרטיסים שעובר מתחת למסגרת */
const Sim = {
  start(view) {
    const s = openSession(), here = new Set(Core.present(App.db, s.id).map(a => a.child_id)), q = active().filter(k => !here.has(k.id)).sort(byCard).slice(0, 14).map(k => +k.card); q.splice(5, 0, Core.nextCard(App.db));
    const t = document.createElement('div'); t.className = 'sim'; view.prepend(t); const W = view.clientWidth || 390, H = view.clientHeight || 400, els = q.map((n, i) => { const c = document.createElement('div'); c.className = 'c'; c.innerHTML = `<span>${n}</span>${kidQR(n)}`; c.x0 = (i % 2 ? .56 : .06) * W + (i * 37) % 22; c.y0 = -110 - Math.floor(i / 2) * 118 - (i % 2) * 34; c.n = n; c.style.rotate = ((i * 53) % 17 - 8) + 'deg'; t.append(c); return c; });
    let t0 = performance.now(); const step = now => { if (!Scan.on) return; const dy = (now - t0) * .14; els.forEach(c => { const y = c.y0 + dy; c.style.translate = c.x0 + 'px ' + y + 'px'; if (!c.hit && y > H * .32) { c.hit = 1; Scan.code(Core.code(c.n)); } }); if (els.at(-1).y0 + dy < H + 60) this.r = requestAnimationFrame(step); }; this.r = requestAnimationFrame(step);
  }, stop() { cancelAnimationFrame(this.r); }
};

/* ---------- הגרלה ---------- */
const Raffle = {
  on: false, /* g: מזהה ההגרלה הגדולה, או ריק בהגרלה של הערב */
  open(g) {
    const s = !g && (openSession() || st().sessions.at(-1)); if (!g && !s) return toast('עוד לא היה ערב', { err: 1 }); this.on = true; this.g = g || ''; this.sid = s ? s.id : ''; this.cur = null; this.busy = false; this.skip = N('raffle_skip');
    const e = this.el = document.createElement('div'); e.className = 'raf' + (g ? ' grand' : ''); document.body.append(e); this.paint(); e.requestFullscreen?.().catch(() => { });
  },
  pool() { return this.g ? Core.grandPool(App.db, this.g) : Core.raffle(App.db, this.sid, this.skip).map(child => ({ child, tickets: 1 })); },
  wins() { return this.g ? Core.grandWins(App.db, this.g) : App.db.draws.filter(d => d.session_id === this.sid && Core.live(d)).sort((a, b) => a.ts < b.ts ? -1 : 1); },
  paint() {
    if (!this.on || this.busy) return; const pool = this.pool(), w = this.wins(), n = N(this.g ? 'grand_winners' : 'winners'), c = this.cur && kid(this.cur), tk = pool.reduce((a, x) => a + x.tickets, 0);
    this.el.innerHTML = `<div class="hd"><button class="x" data-a="rafClose" aria-label="סגירה">${ic('x')}</button><span>${this.g ? '<b class="num">ההגרלה הגדולה</b><br>' : ''}${plural(pool.length, 'ילד אחד', 'ילדים')}${this.g ? ', ' + plural(tk, 'כרטיס הגרלה אחד', 'כרטיסי הגרלה') : ' בהגרלה'}</span>${this.g ? `<button class="btn g s" data-a="grandDone" ${w.length ? '' : 'disabled'}>סיום</button>` : `<button class="btn g s" data-a="rafSkip" aria-pressed="${this.skip > 0}">${this.skip ? 'בלי זוכי השבוע שעבר' : 'כולם משתתפים'}</button>`}</div>
    <div class="reel${this.pop ? ' win' : ''}"><div class="n">${c ? esc(c.card) : '?'}</div><div class="nm">${c ? esc(Core.kidName(c)) : w.length >= n ? 'מזל טוב לזוכים!' : 'מוכנים?'}</div>${c && this.g && w.at(-1)?.prize ? `<p class="lead">${esc(w.at(-1).prize)}</p>` : ''}</div>
    <div class="ft"><div class="winners">${w.map(d => { const k = kid(d.child_id); return `<div><span class="num">${esc(k?.card)}</span><div class="grow"><b>${esc(Core.kidName(k))}</b>${d.prize ? `<br><span class="sm">${esc(d.prize)}</span>` : ''}<br><button data-a="rafVoid" data-v="${esc(d.id)}">לא כאן, להגריל אחר</button></div></div>`; }).join('')}${Array.from({ length: Math.max(0, n - w.length) }, () => '<div><span class="num">?</span></div>').join('')}</div>
    <button class="btn y big" style="min-width:min(320px,80vw)" data-a="rafGo" ${pool.length ? '' : 'disabled'}>${w.length ? w.length >= n ? 'זוכה נוסף' : 'הזוכה הבא' : 'הגרלה'}</button></div>`; this.pop = false;
  },
  async go() {
    const pool = this.pool(); if (!pool.length || this.busy) return; let i = rnd(pool.reduce((a, x) => a + x.tickets, 0)); const win = pool.find(x => (i -= x.tickets) < 0).child, all = pool.map(x => x.child); this.busy = true;
    $('.reel', this.el).classList.remove('win'); $('[data-a=rafGo]', this.el).disabled = true; const n = $('.n', this.el), m = $('.nm', this.el); m.textContent = '';
    const fast = matchMedia('(prefers-reduced-motion:reduce)').matches; for (let i = 0, d = 45; !fast && i < 26; i++, d *= 1.105) { n.textContent = all[rnd(all.length)].card; fx.tick(); await new Promise(f => setTimeout(f, d)); if (!this.on) { this.busy = false; return; } }
    this.busy = false; if (!(this.g ? act('grand.win', { grand_id: this.g, child_id: win.id }, { quiet: 1 }) : act('draw.win', { session_id: this.sid, child_id: win.id }, { quiet: 1 }))) return this.paint(); this.cur = win.id; this.pop = true; this.paint(); fx.win(); confetti();
  },
  close() { if (!this.on) return; this.on = false; document.fullscreenElement && document.exitFullscreen().catch(() => { }); this.el.remove(); render(1); }
};
ACT.raffle = () => Raffle.open(); ACT.rafClose = () => Raffle.close(); ACT.rafGo = () => Raffle.go(); ACT.rafSkip = () => { Raffle.skip = Raffle.skip ? 0 : 1; Raffle.paint(); };
ACT.rafVoid = d => { act(Raffle.g ? 'grand.void' : 'draw.void', { id: d.v }, { quiet: 1 }); Raffle.cur = null; Raffle.paint(); };
ACT.grandDone = () => { if (act('grand.close', { id: Raffle.g }, { now: 1 })) { Raffle.close(); toast('ההגרלה הסתיימה ונשמרה'); } };
