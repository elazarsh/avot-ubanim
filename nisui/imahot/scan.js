/* scan.js — סריקה רציפה בלי ללחוץ, כרטיס אחד בכל פעם. מנוע מובנה באנדרואיד, ZXing בשאר */
'use strict';
/* חידוד תמונה שיצאה ממוקד: מסנן וינר למטושטש בצורת עיגול, כמו שעדשה מטשטשת מקרוב. ריבוע 256 על 256, ארבעה רדיוסים */
const Sharp = {
  N: 256, R: [3, 4.2, 5.6, 7.2],
  fft(re, im, inv) {
    const N = this.N, { cos, sin, rev } = this.t; const line = (o, st) => {
      for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { const a = o + i * st, b = o + j * st; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
      for (let s = 2; s <= N; s <<= 1) { const h = s >> 1, q = N / s; for (let i = 0; i < N; i += s) for (let k = 0; k < h; k++) { const wr = cos[k * q], wi = inv ? sin[k * q] : -sin[k * q], a = o + (i + k) * st, b = a + h * st, xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } }
    }; for (let y = 0; y < N; y++) line(y * N, 1); for (let x = 0; x < N; x++) line(x, N);
  },
  init() {
    const N = this.N; this.t = { cos: new Float64Array(N / 2), sin: new Float64Array(N / 2), rev: new Uint16Array(N) }; for (let i = 0; i < N / 2; i++) { this.t.cos[i] = Math.cos(2 * Math.PI * i / N); this.t.sin[i] = Math.sin(2 * Math.PI * i / N); } for (let i = 0; i < N; i++) { let r = 0; for (let b = 1, c = N >> 1; b < N; b <<= 1, c >>= 1) if (i & b) r |= c; this.t.rev[i] = r; }
    /* עיגול סימטרי: הספקטרום שלו ממשי. מנכים גם את הצל, תדרים נמוכים מאוד */
    this.W = this.R.map(r => { const re = new Float32Array(N * N), im = new Float32Array(N * N), q = Math.ceil(r); let s = 0; for (let y = -q; y <= q; y++) for (let x = -q; x <= q; x++) { const v = Math.min(1, Math.max(0, r + .5 - Math.hypot(x, y))); re[((y + N) % N) * N + (x + N) % N] = v; s += v; } this.fft(re, im);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, h = re[i] / s, u = Math.min(x, N - x), w = Math.min(y, N - y); re[i] = h / (h * h + .01) * (1 - Math.exp(-(u * u + w * w) / 5)); } return re; });
  },
  /* אפור 256x256 ← ארבע תמונות מחודדות. שתיים בכל היפוך, אחת בחלק הממשי ואחת במדומה */
  run(px) {
    if (!this.W) this.init(); const N = this.N, M = N * N, re = Float32Array.from(px), im = new Float32Array(M), out = []; let m = 0; for (let i = 0; i < M; i++) m += re[i]; m /= M; for (let i = 0; i < M; i++) re[i] -= m; this.fft(re, im);
    for (let p = 0; p < this.R.length; p += 2) { const A = this.W[p], B = this.W[p + 1], a = new Float32Array(M), b = new Float32Array(M); for (let i = 0; i < M; i++) { a[i] = re[i] * A[i] - im[i] * B[i]; b[i] = im[i] * A[i] + re[i] * B[i]; } this.fft(a, b, 1); for (const v of [a, b]) { let s = 0; for (let i = 0; i < M; i++) s += v[i] * v[i]; s = 52 / (Math.sqrt(s / M) || 1); const o = new Uint8ClampedArray(M); for (let i = 0; i < M; i++) o[i] = 128 + v[i] * s; out.push(o); } }
    return out;
  },
  gray(d) { const o = new Uint8ClampedArray(d.length / 4); for (let i = 0; i < o.length; i++) o[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8; return o; },
  /* יש ניגודיות של שחור על לבן, אבל אין אף קצה חד: התמונה לא ממוקדת */
  look(px) {
    const N = this.N, h = new Uint32Array(256), e = new Uint32Array(256); let m = 0; for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; h[px[i]]++; m += px[i]; e[Math.max(Math.abs(px[i + 1] - px[i - 1]), Math.abs(px[i + N] - px[i - N])) >> 1]++; }
    const n = (N - 2) ** 2, at = (a, p) => { let s = 0; for (let i = 0; i < 256; i++) if ((s += a[i]) >= n * p) return i; return 255; }, range = at(h, .98) - at(h, .02); return { mean: m / n, range, edge: at(e, .995) / (range || 1), blur: range > 70 && at(e, .995) / range < .2 };
  }
};
const Scan = {
  on: false, seen: new Map(), fresh: 0, last: null, marks: [], pad: '', /* swap: הילד שמקבל עכשיו כרטיס במקום זה שאבד */ swap: '',
  async open() {
    const s = openSession(); if (!s) return toast('קודם פותחים ערב', { err: 1 });
    this.on = true; this.last = null; this.fresh = 0; this.marks = []; this.swap = ''; this.hold = null; this.free = 0; this.spot = []; this.seen.clear(); this.bads = new Map(); this.good = 0; this.padOn = false; this.pad = ''; fullView(); tone(1, .01, 0, 'sine', .001);
    const e = this.el = document.createElement('div'); e.className = 'scan'; e.innerHTML = `<div class="hd"><button class="x" data-a="scanClose" aria-label="סיום סריקה">${ic('x')}</button><div style="text-align:center"><b id="scN"></b><div class="sm"><span id="scT"></span> ${envTag(1)}</div></div><button class="x hide" id="scL" data-a="scanTorch" aria-label="פנס">${ic('torch')}</button><button class="x" data-a="refresh" aria-label="רענון, מה שאחרות סימנו">${ic('again')}</button></div><div class="view"><video playsinline muted></video><div class="fr"></div><div class="empty hide" id="scE" style="position:absolute;inset:0;display:grid;place-content:center;gap:12px;color:#fff"></div></div><div class="ft"></div>`;
    document.body.append(e); this.paint();
    if (DEMO) return Sim.start($('.view', e));
    try { await this.camera(); } catch (x) { const b = $('#scE'); if (!b) return; b.classList.remove('hide'); b.textContent = x.name === 'NotAllowedError' && HOSTED ? 'המצלמה חסומה. מאשרים אותה כשהדפדפן שואל. בתוך אפליקציית Claude היא לא עובדת: פותחים את הקישור ב-Chrome או בספארי. בינתיים מסמנים כאן לפי מספר.' : x.name === 'NotAllowedError' ? 'אין הרשאה למצלמה. מאשרים בהגדרות הדפדפן, או מסמנים כאן לפי מספר.' : 'המצלמה לא נפתחה. אפשר לסמן לפי מספר.'; this.padOn = true; this.paint(); }
  },
  async camera() {
    const v = $('video', this.el), st = this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } });
    if (!this.on) return st.getTracks().forEach(t => t.stop());
    v.srcObject = st; await v.play(); const tr = st.getVideoTracks()[0], cap = tr.getCapabilities?.() || {};
    if (cap.focusMode?.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => { });
    if (cap.torch) $('#scL').classList.remove('hide');
    const read = await this.engine(); const loop = async () => {
      if (!this.on) return; const t = performance.now();
      if (v.readyState > 1) try { await read(v); this.see(v); } catch (x) { this.err = x; }
      setTimeout(loop, Math.max(0, 45 - (performance.now() - t)));
    }; loop();
  },
  /* רק מה שבתוך הריבוע שעל המסך נשלח לזיהוי, ולכן ברקוד שמחוץ לו לא יכול להיקלט. הווידאו מוצג ב-cover, ומתרגמים את הריבוע לפיקסלים שלו */
  area(v) {
    const W = v.videoWidth, H = v.videoHeight, f = v.parentElement?.querySelector('.fr'); if (!f || !W || !H) return [0, 0, W, H]; const r = v.getBoundingClientRect(), q = f.getBoundingClientRect(), k = Math.max(r.width / W, r.height / H), x0 = r.left + (r.width - W * k) / 2, y0 = r.top + (r.height - H * k) / 2;
    const x = Math.max(0, (q.left - x0) / k), y = Math.max(0, (q.top - y0) / k), w = Math.min(W, (q.right - x0) / k) - x, h = Math.min(H, (q.bottom - y0) / k) - y; return w > 0 && h > 0 ? [x, y, w, h].map(Math.round) : [0, 0, W, H];
  },
  /* שלושה שלבים: קריאה רגילה בכל פריים. ברקוד שנראה ולא נקרא מקבל ניקוי רעש ואז חידוד. ואם גם זה לא עזר, הכוונה קצרה על המסך.
     כמה כרטיסים יחד מבלבלים את המנוע, ולפעמים אחד מהם לא נקרא באף פריים. לכן מה שנקרא נמחק מהתמונה וקוראים שוב, והגודל מתחלף מפריים לפריים
     small: מחפשים את הברקוד הקטן של הספח, ולא את הגדול שלידו */
  async engine(small) {
    const mk = () => { const c = document.createElement('canvas'); return [c, c.getContext('2d', { willReadFrequently: true })]; }, [c, g] = mk(), [c2, g2] = mk(); c2.width = c2.height = Sharp.N;
    const cut = (v, z) => { const [x, y, w, h] = this.area(v), k = z * Math.min(1, 1440 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); g.drawImage(v, x, y, w, h, 0, 0, c.width, c.height); };
    const pts = q => [q.topLeft, q.topRight, q.bottomRight, q.bottomLeft], side = p => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), mid = (p, k) => p.reduce((s, q) => s + q[k], 0) / 4, wipe = l => l.forEach(({ p }) => { const x = mid(p, 'x'), y = mid(p, 'y'); g.fillStyle = '#ccc'; g.beginPath(); p.forEach(q => g.lineTo(x + (q.x - x) * 1.12, y + (q.y - y) * 1.12)); g.fill(); });
    let zx; const zxing = async (img, o) => { if (!zx) { zx = 1; ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => f.endsWith('.wasm') ? ROOT + 'vendor/zxing_reader.wasm' : f } }); } return ZXingWASM.readBarcodes(img, { formats: ['QRCode'], maxNumberOfSymbols: 16, tryHarder: true, tryInvert: false, tryDownscale: true, ...o }); }, whole = () => g.getImageData(0, 0, c.width, c.height);
    let read = async () => (await zxing(whole())).filter(r => r.isValid).map(r => ({ t: r.text, p: pts(r.position) })); this.kind = 'zxing';
    try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) { const d = new BarcodeDetector({ formats: ['qr_code'] }); this.kind = 'native'; read = async () => (await d.detect(c)).map(x => ({ t: x.rawValue, p: x.cornerPoints })); } } catch { }
    const sharpen = async (cx, cy, s) => {
      s = Math.min(s, c.width, c.height); const N = Sharp.N, x = Math.min(c.width - s, Math.max(0, cx - s / 2)), y = Math.min(c.height - s, Math.max(0, cy - s / 2)); g2.imageSmoothingQuality = 'high'; g2.drawImage(c, x, y, s, s, 0, 0, N, N); const im = g2.getImageData(0, 0, N, N), px = Sharp.gray(im.data);
      for (const o of Sharp.run(px)) { for (let i = 0; i < o.length; i++) im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = o[i]; const r = (await zxing(im)).filter(r => r.isValid).map(r => r.text); if (r.length) return r; } return [];
    };
    let good = performance.now(), next = 0, stuck = 0, turn = 0;
    const help = async (v, big) => {
      const all = (await zxing(whole(), { tryDenoise: true, returnErrors: true })).filter(r => r.position).map(r => ({ ok: r.isValid, t: r.text, p: pts(r.position) })), out = all.filter(r => r.ok); big = Math.max(big, ...all.filter(r => r.ok).map(r => side(r.p)));
      const miss = all.filter(r => !r.ok && side(r.p) > 50 && (small || side(r.p) > big * .7)).sort((a, b) => side(b.p) - side(a.p)).slice(0, 2); for (const r of miss) out.push(...(await sharpen(mid(r.p, 'x'), mid(r.p, 'y'), side(r.p) * (small ? 1.6 : 1.9))).map(t => ({ t, p: r.p })));
      if (out.length || big) return out; if (!miss.length) out.push(...(await sharpen(c.width / 2, c.height / 2, 1e9)).map(t => ({ t }))); if (out.length) return out;
      /* לא נקרא: מה להגיד */
      const N = Sharp.N; g2.drawImage(c, 0, 0, N, N); const q = Sharp.look(Sharp.gray(g2.getImageData(0, 0, N, N).data)), s = miss.length ? side(miss[0].p) / Math.min(c.width, c.height) : 0;
      const t = q.mean < 38 ? 'חשוך כאן. ' + (this.on && this.stream?.getVideoTracks()[0].getCapabilities?.().torch ? 'למעלה יש פנס' : 'צריך עוד אור') : s && s < .13 ? 'רחוק מדי. להתקרב קצת' : s > .5 || q.blur ? 'לא ממוקד. להרחיק קצת את הטלפון' : s ? 'להחזיק רגע בלי לזוז, או להרחיק קצת' : '';
      if (!t) stuck = 0; else if (!stuck) stuck = performance.now(); else if (performance.now() - stuck > 900) this.tip(v, t); if (!t) this.tip(v, ''); return out;
    };
    return async v => {
      cut(v, turn++ % 2 ? .75 : 1); const got = await read(), far = x => x.p ? Math.hypot(mid(x.p, 'x') - c.width / 2, mid(x.p, 'y') - c.height / 2) / side(x.p) : 0, aimed = !small && got.some(x => far(x) <= this.NEAR); if (got.length && !aimed) { wipe(got); const more = await read(); wipe(more); got.push(...more); } const t = performance.now(), r = new Set(got.map(x => x.t)); if (r.size) { good = t; stuck = 0; this.tip(v, ''); }
      if (t > next && !aimed && (r.size || t - good > 350)) { try { const x = await help(v, Math.max(0, ...got.map(x => side(x.p)))); if (x.length) { x.forEach(q => { if (!r.has(q.t)) { r.add(q.t); got.push({ ...q, slow: 1 }); } }); good = performance.now(); stuck = 0; this.tip(v, ''); } } catch (e) { this.err = e; } const n = performance.now(); next = n + Math.max(r.size ? 450 : 120, 3 * (n - t)); } this.spot = got.map(x => ({ t: x.t, d: far(x), slow: x.slow })).sort((a, b) => a.d - b.d); return [...r];
    };
  },
  tip(v, t) { const w = v.closest('.view'); if (!w) return; let e = $('.tip', w); if (!e) { if (!t) return; e = document.createElement('div'); e.className = 'tip'; e.setAttribute('role', 'status'); w.append(e); } if (e.textContent !== t) e.textContent = t; },
  /* FR-1408: סריקה רגועה. נקלט רק הכרטיס שבאמצע הריבוע, אחרי שהוחזק שם רגע, ואז יש הפסקה קצרה שבה רואים בגדול מי נסרק. כך מי שעובר מעל כרטיסים בדרך לא מסמן אף אחד בטעות.
     NEAR: כמה הברקוד קרוב למרכז, ביחס לגודל שלו. HOLD: כמה מחזיקים, ויותר כשהוא לבד בצד הריבוע. GAP: ההפסקה אחרי קליטה */
  NEAR: .65, HOLD: [250, 600], GAP: 1200, hold: null, free: 0, two: 0, spot: [],
  see(v) {
    /* חלון פתוח מכסה את המצלמה, ולכן לא נסרק מתחתיו אף אחד */ if (App.sheets.length) { this.hold = null; return; }
    const t = Date.now(), ok = this.spot.filter(x => Core.readCode(x.t).n), c = ok[0]; if (!c) { if (this.spot[0] && t > this.free) this.code(this.spot[0].t); return; }
    this.good = t; if (ok.length > 1) this.two = t; /* בטלפון איטי הכרטיס השני נקרא רק מדי פעם, ולכן זוכרים אותו יותר משתי שניות */ if (c.d > this.NEAR && t - this.two < 2500) { this.hold = null; return this.tip(v, 'כרטיס אחד בכל פעם. מביאים אותו לאמצע הריבוע'); }
    const n = Core.readCode(c.t).n, h = this.hold; if (t - (this.seen.get(n) || 0) < 4000) { this.seen.set(n, t); this.hold = null; return; }
    /* ברקוד מטושטש שנקרא רק אחרי חידוד: עצם הקריאה לקחה זמן, ולא מחכים לקריאה שנייה */
    if (t < this.free) return; if (!c.slow) { if (!h || h.n !== n || t - h.last > 400) { this.hold = { n, from: t, last: t }; return; } h.last = t; if (t - h.from < this.HOLD[c.d > this.NEAR ? 1 : 0]) return; }
    this.hold = null; this.code(c.t); if (App.sheets.length) return; this.free = Date.now() + this.GAP; this.show();
  },
  /* מי נסרק, בגדול ובאמצע המצלמה, לאורך ההפסקה */
  show() { const l = this.last, w = this.on && $('.view', this.el); if (!l || !w) return; $('.got', w)?.remove(); const e = document.createElement('div'); e.className = 'got ' + l.c; e.setAttribute('aria-hidden', 'true'); e.innerHTML = `<span class="num">${esc(l.n)}</span><b>${esc(l.a)}</b><span>${esc(l.b)}</span><i style="animation-duration:${this.GAP}ms"></i>`; w.append(e); setTimeout(() => e.remove(), this.GAP); },
  code(txt) { const r = Core.readCode(txt), n = r.n, t = Date.now(); if (r.bad) return this.wrong(txt, r, t); this.good = t; const p = this.seen.get(n) || 0; this.seen.set(n, t); if (t - p < 4000) return; this.mark(n, 'scan'); },
  /* לכרטיס שהספח עוד מחובר אליו יש שני ברקודים, ולכן מזהירים רק כשלא נקרא כרטיס תקין באותו זמן */
  why(r) { return r.bad === 'env' ? [TRIAL || SHARED ? 'זה כרטיס אמיתי' : 'זה כרטיס ניסיון', TRIAL || SHARED ? 'כאן אתר הניסוי. לא נרשם כלום' : 'כאן המערכת האמיתית. לא נרשם כלום'] : r.bad === 'sister' ? ['זה כרטיס של ' + ED.other.name, 'לא נרשם כאן. לכל תוכנית יש כרטיסים משלה'] : r.bad === 'stub' ? ['זה הספח להורים', 'סורקים את הברקוד הגדול שעל הכרטיס'] : r.bad === 'broken' ? ['הברקוד משובש', 'לוחצים ״לפי מספר״ ומקלידים את מה שכתוב על הכרטיס'] : ['זה לא כרטיס של התוכנית', 'הברקוד לא שלנו, ואף אחת לא סומנה']; },
  wrong(txt, r, t) {
    const w = this.bads.get(txt) || { said: 0, last: 0 }; if (t - w.last > 1000) w.from = t; w.last = t; this.bads.set(txt, w); if (t - w.from < 700 || t - this.good < 1500 || t - w.said < 6000) return; w.said = t; fx.bad();
    this.say('bad', r.n || '!', ...this.why(r));
  },
  /* sure: כבר ענו שזה ילד חדש, והשם יושלם אחר כך */
  mark(n, method, sure) {
    const s = openSession(); if (!s) return; if (this.swap && kid(this.swap)) return this.trade(n, method); const r = Core.childByCard(App.db, n), k = r.child;
    if (r.state === 'free' && method === 'scan' && Core.unprinted(App.db, n)) { fx.bad(); return this.say('bad', n, 'הכרטיס לא הודפס אצלנו', 'אף אחת לא סומנה. אם הוא אמיתי, לוחצים ״לפי מספר״ ומקלידים'); }
    const fresh = r.state === 'free'; if (fresh && !sure) return this.askNew(n, method);
    if (r.state === 'void' || (r.state === 'replaced' && (!k || k.status === 'erased'))) { fx.bad(); return this.say('bad', n, 'הכרטיס מבוטל', 'נותנים לבת כרטיס חדש'); }
    if (r.state === 'replaced') { fx.bad(); return this.say('bad', n, 'כרטיס ישן של ' + Core.kidName(k), 'הכרטיס החדש שלה: ' + k.card); }
    const o = act('card.scan', { session_id: s.id, card: n, method }, { quiet: 1 }); if (!o) return; const k2 = kid(o.child_id); if (fresh) { this.marks.push(k2.id); fx.ok(); App.dirty = true; return this.fresh++, this.say('new', n, 'בת חדשה נוספה למאגר', 'מסומנת. ״חיבור הורה״, וההורים כותבים את השם', k2.id); }
    const x = st().by.get(k.id), pz = !o.dup && filled(x), nr = nearly(x);
    if (o.dup) { fx.dup(); return this.say('', k.card, Core.kidName(k), 'כבר מסומן הערב', k.id); }
    this.marks.push(k.id); pz ? fx.pizza() : nr ? fx.near() : fx.ok(); this.say(pz ? 'pizza' : nr ? 'near' : 'ok', k.card, Core.kidName(k), stampMsg(x), k.id);
    const w = $('.view', this.el); w.classList.add('hit'); clearTimeout(this.ht); this.ht = setTimeout(() => w.classList.remove('hit'), 160); App.dirty = true;
  },
  /* 002 FR-216: הכרטיס הבא שנסרק הוא הכרטיס החדש. עד אז לא נסרק אף ילד אחר */
  trade(n, method) {
    const id = this.swap, same = +kid(id).card === n, no = !same && swapNo(id, n, method); if (no) { fx.bad(); return this.say('bad', n, ...no); }
    this.swap = ''; Nav.soon(); if (same) return this.mark(n, method); const w = swapCard(id, n, method); w ? this.traded(w) : this.paint();
  },
  traded(w) {
    const k = kid(w.id), x = st().by.get(w.id), pz = w.marked && filled(x); this.marks.push(w); this.seen.set(w.card, Date.now()); App.dirty = true; pz ? fx.pizza() : fx.ok();
    this.say(pz ? 'pizza' : 'new', w.card, Core.kidName(k), 'הכרטיס הוחלף. ' + (w.marked ? stampMsg(x) : 'כבר מסומן הערב'), w.id);
  },
  /* FR-024: הכרטיס לא שייך לאף ילד. שואלים אם להקים ילד חדש, ועד התשובה לא נסרק אף אחד */
  askNew(n, method) {
    fx.near(); openSheet({ title: 'כרטיס ' + n, o: { card: n, method }, bye: () => this.seen.set(n, Date.now()), html: () => `<p class="lead">הכרטיס הזה עוד לא שייך לאף בת. לרשום בת חדשה?</p><button class="btn p big" data-a="newKid">${ic('plus')}כן, וכותבים את השם עכשיו</button>${S('auto_card') === '1' ? '<button class="btn" data-a="newAnon">כן, וההורה ישלים את השם מהבית</button>' : ''}<button class="btn" data-a="attach" data-v="${n}">${ic('card')}לא, זה במקום כרטיס שאבד</button><button class="btn" data-a="closeSheet">לא להקים</button>` });
  },
  /* id: הילד שנסרק עכשיו. לפיו מוצע לקלוט את הכרטיסייה הישנה שלו */
  say(c, n, a, b, id) { this.last = { c, n, a, b, id }; this.paint(); },
  paint() {
    if (!this.on) return; const s = openSession(); if (!s) return this.close(); const n = Core.present(App.db, s.id).length;
    $('#scN').textContent = n; $('#scT').textContent = 'הגיעו הערב' + (this.fresh ? ', ' + plural(this.fresh, 'אחת חדשה', 'חדשות') : '');
    const l = this.last, p = this.pad && Core.childByCard(App.db, this.pad), sw = this.swap && kid(this.swap); if (!sw) this.swap = '';
    $('.ft', this.el).innerHTML = `${sw ? `<div class="last swap" role="status"><div class="grow"><b>כרטיס חדש: ${esc(Core.kidName(sw))}</b><span class="sm">סורקים כרטיס ריק מהערימה. כרטיס ${esc(sw.card)} יפסיק לעבוד</span></div><button class="btn s" data-a="lostX">ביטול</button></div>` : ''}${sw && l?.c !== 'bad' ? '' : `<div class="last ${l ? l.c : ''}" role="status">${l ? `<span class="num">${esc(l.n)}</span><div class="grow"><b>${esc(l.a)}</b><span class="sm">${esc(l.b)}</span></div>` : '<span>כרטיס אחד באמצע הריבוע. רואים את השם, ועוברים לבא</span>'}</div>${sw ? '' : this.also(l?.id)}`}
    ${tonightStrip()}${this.padOn ? `<div class="last"><span class="num">${esc(this.pad || '־')}</span><b>${p ? esc(p.state === 'free' ? 'כרטיס חדש' : p.child && p.state !== 'void' ? Core.kidName(p.child) : 'כרטיס מבוטל') : 'הקלדת מספר'}</b></div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button data-a="padKey" data-v="${d}">${d}</button>`).join('')}<button data-a="padKey" data-v="del" aria-label="מחיקה">${ic('x')}</button><button data-a="padKey" data-v="0">0</button><button data-a="padGo" style="background:var(--sun);color:var(--sunInk)" aria-label="סימון">${ic('check')}</button></div>` : ''}
    <div class="${sw ? 'row' : 'two'} tools">${sw ? '' : `<button class="btn y s" data-a="forgot">${ic('search')}שכחה כרטיס</button><button class="btn y s" data-a="lostCard">${ic('card')}איבדה כרטיס</button>`}<button class="btn g s" data-a="padToggle">${ic('pad')}${this.padOn ? 'הסתרת מקלדת' : 'לפי מספר'}</button>${sw ? '' : `<button class="btn g s" data-a="scanUndo" ${this.marks.length ? '' : 'disabled'}>${ic('undo')}ביטול אחרון</button>`}</div>`;
  },
  /* מה עוד אפשר לעשות לילד שנסרק עכשיו. לא חייבים: אפשר פשוט לסרוק את הבא. השורה תמיד באותו גובה, כדי שהריבוע של המצלמה לא יזוז מסריקה לסריקה */
  also(id) { const k = id && kid(id), l = !k ? [] : [canInv(k) && !linked(k) && !(S('reg_open') >= today()) /* כשהרישום פתוח ההורים נרשמים לבד ליד הדף, והסורק לא נעצר */ ? `<button class="btn y s" data-a="invK" data-v="${esc(id)}">${ic('link')}חיבור הורה</button>` : '', oldAsk(id) ? `<button class="btn y s" data-a="oldNow" data-v="${esc(id)}">${ic('plus')}כרטיסייה ישנה</button>` : ''].filter(Boolean); /* 024: רק במכשיר שכבר הדפיס מדבקות, ורק למי שהכרטיס שלו בלי שם */ if (k && Label.used() && Label.wait().includes(k)) { if (l.length > 1) l.pop(); l.unshift(`<button class="btn y s" data-a="label" data-v="${esc(id)}">${ic('print')}מדבקת שם</button>`); } return HOSTED && !l.length ? '' : `<div class="${l.length > 1 ? 'two' : 'row'} also">${l.join('') || (linked(k) ? `<span class="sm">${ic('check')}הורה מחובר</span>` : '')}</div>`; },
  close() { if (!this.on) return; this.on = false; this.swap = ''; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; Sim.stop(); this.el.remove(); fullView(); render(1); }
};
ACT.newKid = () => { const { card } = App.sheets.at(-1).o; closeSheet(); kidForm({ card }); };
ACT.newAnon = () => { const { card, method } = App.sheets.at(-1).o; closeSheet(); Scan.mark(card, method, 1); Scan.free = Date.now() + Scan.GAP; Scan.show(); };
/* FR-024: סורקים כרטיס אחד לתוך טופס, במקום להקליד את המספר. אותו כלל של כרטיס אחד באמצע הריבוע, ואף אחד לא מסומן */
const CardCam = {
  on: false, stream: null,
  async open(done) {
    if (this.on) return; this.on = true; Nav.soon(); const e = this.el = document.createElement('div'); e.className = 'scan cardcam'; e.innerHTML = `<div class="hd"><button class="x" data-a="cardCamX" aria-label="סגירה">${ic('x')}</button><b class="sm">סריקת הכרטיס</b><span style="width:44px"></span></div><div class="view"><video playsinline muted></video><div class="fr"></div></div><div class="ft"><div class="last" role="status"><span>מביאים את הכרטיס לאמצע הריבוע</span></div><button class="btn g" data-a="cardCamX">כתיבת המספר ביד</button></div>`; document.body.append(e);
    const say = (a, b = '') => { const l = this.on && $('.last', e); if (l && l.textContent !== a + b) { l.className = 'last bad'; l.innerHTML = `<div class="grow"><b>${esc(a)}</b><span class="sm">${esc(b)}</span></div>`; } };
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); if (!this.on) return st.getTracks().forEach(t => t.stop()); this.stream = st;
      const v = $('video', e); v.srcObject = st; await v.play(); const read = await Scan.engine(); let was = 0, bad = 0;
      const loop = async () => {
        if (!this.on) return; if (v.readyState > 1) try { await read(v); const l = Scan.spot, ok = l.filter(x => Core.readCode(x.t).n), c = ok[0], n = c && (ok.length < 2 || c.d <= Scan.NEAR) ? Core.readCode(c.t).n : 0;
          if (n && (c.slow || was === n)) { fx.ok(); this.close(); return done(n); } was = n; if (!n && l[0] && !ok.length) { if (++bad > 6) say(...Scan.why(Core.readCode(l[0].t))); } else bad = 0; } catch { } setTimeout(loop, 90);
      }; loop();
    } catch (x) { say(x.name === 'NotAllowedError' ? 'אין הרשאה למצלמה' : 'המצלמה לא נפתחה', 'אפשר לכתוב את המספר ביד'); }
  },
  close() { if (!this.on) return; this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.el?.remove(); Nav.soon(); }
};
ACT.cardCamX = () => CardCam.close(); ACT.cardCam = () => CardCam.open(n => { const i = $('#n_card'); if (!i) return; i.value = n; INP.nCard(String(n)); });
/* שכח כרטיס: בוחרים לפי שם. בזמן שהחלון פתוח לא נסרק אף כרטיס */
ACT.forgot = () => pickKid('מי שכחה את הכרטיס?', id => { if (Scan.on) Scan.mark(+kid(id).card, 'forgot'); });
/* ---------- כרטיס שאבד: מחליפים במקום. 002 FR-215 עד FR-218 ---------- */
/* למה הכרטיס הזה לא מתאים. ריק: מתאים. הכרטיס הישן של אותו ילד, אם נמצא, מתאים גם הוא */
const swapNo = (id, n, method) => {
  const r = Core.childByCard(App.db, n); if (r.state === 'free') return method === 'scan' && Core.unprinted(App.db, n) ? ['הכרטיס לא הודפס אצלנו', 'אם הוא אמיתי, כותבים את המספר ביד'] : null;
  return r.child?.id === id ? null : r.state === 'ok' ? ['הכרטיס של ' + Core.kidName(r.child), 'לוקחים כרטיס ריק מהערימה'] : ['כרטיס ' + n + ' כבר לא בשימוש', 'לוקחים כרטיס אחר מהערימה'];
};
/* בערב הילד גם מסומן, אם עוד לא סומן. מה שחוזר מספיק כדי לבטל */
function swapCard(id, n, method) {
  const s = openSession(), was = +kid(id).card, back = Core.childByCard(App.db, n).state !== 'free'; if (!act('child.card', { id, card: n }, { quiet: 1, now: 1 })) return null;
  const m = s && act('att.mark', { session_id: s.id, child_id: id, method }, { quiet: 1 }); return { id, card: n, was, back, marked: m && !m.dup ? s.id : '' };
}
const swapX = w => { if (!(w.back ? act('child.card', { id: w.id, card: w.was }, { quiet: 1 }) : act('card.back', { card: w.card }, { quiet: 1, now: 1 }))) return false; if (w.marked) act('att.unmark', { session_id: w.marked, child_id: w.id }, { quiet: 1 }); return true; };
function swapDone(id, n, method) {
  const no = +kid(id).card === n ? ['זה הכרטיס שכבר רשום על שם ' + Core.kidName(kid(id))] : swapNo(id, n, method); if (no) { fx.bad(); toast(no.join('. '), { err: 1 }); return false; } const w = swapCard(id, n, method); if (!w) return false;
  if (Scan.on) { Scan.traded(w); Scan.free = Date.now() + Scan.GAP; Scan.show(); return true; } fx.ok(); render(1); toast(`${Core.kidName(kid(id))}: כרטיס ${n}. כרטיס ${w.was} כבר לא נקלט`, { undo: () => { if (swapX(w)) render(1); }, ...lbToast(id) }); return true;
}
ACT.lostCard = () => pickKid('מי איבדה את הכרטיס?', id => { if (!Scan.on) return ACT.newCard({ v: id }); Scan.swap = id; Scan.last = null; Scan.hold = null; Scan.paint(); Nav.soon(); });
ACT.lostX = () => { Scan.swap = ''; Scan.last = null; Scan.paint(); Nav.soon(); };
ACT.scan = () => Scan.open(); ACT.scanClose = () => Scan.close();
ACT.scanTorch = async () => { try { Scan.torch = !Scan.torch; await Scan.stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: Scan.torch }] }); } catch { } };
ACT.scanUndo = () => { const id = Scan.marks.pop(), s = openSession(); if (!id || !s) return; if (id.card) { if (!swapX(id)) return Scan.paint(); Scan.seen.set(id.card, Date.now()); return Scan.say('', id.was, Core.kidName(kid(id.id)), 'ההחלפה בוטלה. הכרטיס הקודם שוב עובד'); } act('att.unmark', { session_id: s.id, child_id: id }, { quiet: 1 }); Scan.seen.set(+kid(id).card, Date.now()); Scan.say('', kid(id).card, Core.kidName(kid(id)), 'הסימון בוטל'); };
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
    const s = !g && (openSession() || st().sessions.at(-1)); if (!g && !s) return toast('עוד לא היה ערב', { err: 1 }); this.on = true; this.g = g || ''; this.sid = s ? s.id : ''; this.cur = null; this.all = null; this.busy = false; this.skip = N('raffle_skip');
    const e = this.el = document.createElement('div'); e.className = 'raf' + (g ? ' grand' : ''); document.body.append(e); fullView(); this.paint(); Awake.set();
    /* רק במחשב מול מקרן. במסך מגע, גם ב״אתר למחשב״ ובטאבלט, הדפדפן מודיע על מסך מלא בדיוק מעל הכפתור */ if (matchMedia('(min-width:900px) and (pointer:fine)').matches) document.documentElement.requestFullscreen?.()?.catch(() => { });
  },
  pool() { return this.g ? Core.grandPool(App.db, this.g) : Core.raffle(App.db, this.sid, this.skip).map(child => ({ child, tickets: 1 })); },
  wins() { return this.g ? Core.grandWins(App.db, this.g) : App.db.draws.filter(d => d.session_id === this.sid && Core.live(d)).sort((a, b) => a.ts < b.ts ? -1 : 1); },
  /* FR-018: המספר מגיע מההגדרות, ואפשר לשנות אותו כאן להגרלה הזאת בלבד */
  count() { const m = LS.get('rafn'), id = this.g || this.sid; return m && m.id === id ? m.n : N(this.g ? 'grand_winners' : 'winners') || 1; },
  /* FR-019: למה אי אפשר להגריל עוד, או שיהיו פחות זוכים ממה שביקשו */
  why(pool, left) {
    if (pool.length >= left && pool.length) return ''; const few = this.g ? plural(pool.length, 'נשארה רק בת אחת עם כרטיס להגרלה', 'בנות עם כרטיס להגרלה') : plural(pool.length, 'נשארה רק בת אחת שיכולה לזכות', 'בנות יכולות לזכות'); if (pool.length) return pool.length > 1 ? 'נשארו רק ' + few : few;
    if (this.g) return 'אין עוד בנות עם כרטיס להגרלה. כרטיס מקבלים על כל כרטיסייה מלאה, ומי שזכתה כבר לא משתתפת.';
    const here = Core.present(App.db, this.sid).length; return !here ? 'עוד לא סומנה אף בת הערב.' : this.skip && Core.raffle(App.db, this.sid, 0).length ? 'כל מי שנשארה זכתה לאחרונה. כדי לצרף גם אותן לוחצים למעלה, ואז ״כולן משתתפות״.' : 'כל מי שהגיעה הערב כבר זכתה.';
  },
  /* 008 FR-810: מה להגיד לכל מי שנמצא, בשבועיים שלפני ההגרלה הגדולה */
  tell() { const g = !this.g && Core.nextGrand(App.db, today()), t = g && g.status === 'planned' && soon(g.date); return t ? `<p class="say" role="note">${ic('bell')}<span><b>להגיד לכולן:</b> ההגרלה הגדולה ${t}, ב${day(g.date)} (${dm(g.date)})</span></p>` : ''; },
  paint() {
    if (!this.on || this.busy) return; if (!App.db) return this.close(); const pool = this.pool(), w = this.wins(), n = Math.max(this.count(), 1), left = n - w.length, why = this.why(pool, left), many = this.g ? 0 : Math.min(left, pool.length), c = this.cur && kid(this.cur), s = isAdm() && openSession(), end = s && (this.g ? Core.grandOn(App.db, s)?.id === this.g : s.id === this.sid), fin = end && w.length && (w.length >= n || !pool.length), tk = pool.reduce((a, x) => a + x.tickets, 0);
    this.el.innerHTML = `<div class="hd"><button class="x" data-a="rafClose" aria-label="סגירה">${ic('x')}</button><span>${envTag(1)} ${this.g ? '<b class="num">ההגרלה הגדולה</b><br>' : ''}${plural(pool.length, 'בת אחת', 'בנות')}${this.g ? ', ' + plural(tk, 'כרטיס הגרלה אחד', 'כרטיסי הגרלה') : ' בהגרלה'}</span>${this.g ? `<button class="btn g s" data-a="grandDone" ${w.length ? '' : 'disabled'}>סיום</button>` : `<button class="btn g s" data-a="rafSkip" aria-pressed="${this.skip > 0}">${this.skip > 1 ? `בלי הזוכות של ${this.skip} השבועות האחרונים` : this.skip ? 'בלי הזוכות של השבוע שעבר' : 'כולן משתתפות'}</button>`}</div>
    <div class="reel${this.pop ? ' win' : ''}">${this.tell()}${this.all ? `<div class="nn">${this.all.map(id => `<div class="n">${esc(kid(id)?.card)}</div>`).join('')}</div>` : `<div class="n">${c ? esc(c.card) : '?'}</div>`}<div class="nm">${c ? esc(Core.kidName(c)) : this.all || w.length >= n ? 'מזל טוב לזוכות!' : 'מוכנות?'}</div>${c && this.g && w.at(-1)?.prize ? `<p class="lead">${esc(w.at(-1).prize)}</p>` : ''}</div>
    <div class="ft"><div class="row wrap opts"><div class="step"><span>כמה זוכות</span><button class="btn g s" data-a="rafN" data-v="-1" aria-label="זוכה אחת פחות" ${n <= Math.max(1, w.length) ? 'disabled' : ''}>−</button><b class="num">${n}</b><button class="btn g s" data-a="rafN" data-v="1" aria-label="עוד זוכה" ${n >= 40 ? 'disabled' : ''}>+</button></div>${many > 1 ? `<button class="btn g s" data-a="rafAll">${w.length ? `${many} הנותרים ביחד` : `כל ה-${many} ביחד`}</button>` : ''}</div>${why ? `<p class="why" role="status">${esc(why)}</p>` : ''}
    <div class="winners">${w.map(d => { const k = kid(d.child_id); return `<div><span class="num">${esc(k?.card)}</span><div class="grow"><b>${esc(Core.kidName(k))}</b>${d.prize ? `<br><span class="sm">${esc(d.prize)}</span>` : ''}<br><button data-a="rafVoid" data-v="${esc(d.id)}">לא כאן, להגריל אחר</button></div></div>`; }).join('')}${Array.from({ length: Math.max(0, n - w.length) }, () => '<div><span class="num">?</span></div>').join('')}</div>
    <div class="acts${end ? ' duo' : ''}"><button class="btn ${fin ? 'g' : 'y'} big" data-a="rafGo" ${pool.length ? '' : 'disabled'}>${w.length ? w.length >= n ? 'זוכה נוספת' : 'הזוכה הבא' : 'הגרלה'}</button>${end ? `<button class="btn ${fin ? 'y' : 'g'} big" data-a="endS">סיום הערב</button>` : ''}</div></div>`; this.pop = false;
  },
  pick(pool) { let i = rnd(pool.reduce((a, x) => a + x.tickets, 0)); return pool.find(x => (i -= x.tickets) < 0).child; },
  /* k: כמה זוכים מגרילים ביחד, רק בהגרלה השבועית. בלי מספר: זוכה אחד */
  async go(k = 1) {
    const pool = this.pool(); if (!pool.length || this.busy) return; k = this.g ? 1 : Math.min(k, pool.length); const all = pool.map(x => x.child), wins = [], rest = pool.slice(); while (wins.length < k) { const x = this.pick(rest); wins.push(x); rest.splice(rest.findIndex(r => r.child === x), 1); } this.busy = true;
    $('.reel', this.el).classList.remove('win'); this.el.querySelectorAll('.ft button').forEach(b => { b.disabled = true; }); if (k > 1 || this.all) { ($('.nn', this.el) || $('.n', this.el)).outerHTML = k > 1 ? `<div class="nn">${wins.map(() => '<div class="n">?</div>').join('')}</div>` : '<div class="n">?</div>'; } const ns = [...this.el.querySelectorAll('.reel .n')], m = $('.nm', this.el); m.textContent = '';
    const fast = matchMedia('(prefers-reduced-motion:reduce)').matches; for (let i = 0, d = 45; !fast && i < 26; i++, d *= 1.105) { ns.forEach(n => { n.textContent = all[rnd(all.length)].card; }); fx.tick(); await new Promise(f => setTimeout(f, d)); if (!this.on) { this.busy = false; return; } }
    this.busy = false; const done = wins.filter(x => this.g ? act('grand.win', { grand_id: this.g, child_id: x.id }, { quiet: 1 }) : act('draw.win', { session_id: this.sid, child_id: x.id }, { quiet: 1 })).map(x => x.id); this.cur = k > 1 ? null : done[0] || null; this.all = k > 1 && done.length ? done : null; if (!done.length) return this.paint(); this.pop = true; this.paint(); fx.win(); confetti();
  },
  close() { if (!this.on) return; this.on = false; document.fullscreenElement && document.exitFullscreen().catch(() => { }); this.el.remove(); fullView(); render(1); }
};
ACT.raffle = () => { const g = Core.grandOn(App.db, openSession() || st().sessions.at(-1)); if (!g) return Raffle.open(); if (isAdm()) return ACT.tab({ v: 'more', sub: 'grand' }); toast('הערב ההגרלה הגדולה, במקום ההגרלה הרגילה. המנהלת עורכת אותה'); }; ACT.rafClose = () => Raffle.close(); ACT.rafGo = () => Raffle.go(); ACT.rafAll = () => Raffle.go(Raffle.count() - Raffle.wins().length); ACT.rafN = d => { LS.set('rafn', { id: Raffle.g || Raffle.sid, n: Math.min(40, Math.max(1, Raffle.wins().length, Raffle.count() + +d.v)) }); Raffle.paint(); }; ACT.rafSkip = () => { Raffle.skip = Raffle.skip ? 0 : N('raffle_skip') || 1; Raffle.paint(); };
ACT.rafVoid = d => { act(Raffle.g ? 'grand.void' : 'draw.void', { id: d.v }, { quiet: 1 }); Raffle.cur = Raffle.all = null; Raffle.paint(); };
ACT.grandDone = () => { if (act('grand.close', { id: Raffle.g }, { now: 1 })) { Raffle.close(); toast('ההגרלה הסתיימה ונשמרה'); } };
