/* print.js — כל מה שיוצא לנייר. תצוגה מקדימה זהה להדפסה */
'use strict';
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const Print = {
  on: false,
  open(title, pages) {
    if (!pages.length) return toast('אין מה להדפיס עדיין', { err: 1 }); this.close(); this.on = true; Nav.soon(); this.to = 0; const e = this.el = document.createElement('div'); e.className = 'pr';
    e.innerHTML = `<div class="bar"><button class="x" data-a="prClose" aria-label="סגירה">${ic('x')}</button><b class="grow">${esc(title)}, ${plural(pages.length, 'דף אחד', 'דפים')}</b><button class="btn p s" data-a="prGo">${ic('print')}הדפסה</button></div><div class="pgs">${pages.map(p => `<div class="pg">${p}</div>`).join('')}</div>`;
    document.body.append(e); e.style.setProperty('--z', Math.min(1, (e.clientWidth - 28) / 794));
  },
  /* בגרסה המתארחת אין חלון הדפסה: שומרים דף מוכן, פותחים אותו ומדפיסים */
  async file() {
    const b64 = async u => { const a = new Uint8Array(await (await fetch(u)).arrayBuffer()); let s = ''; a.forEach(x => { s += String.fromCharCode(x); }); return 'data:font/woff2;base64,' + btoa(s); };
    const css = await (await fetch('style.css')).text(); let ff = await (await fetch('fonts.css')).text(); for (const u of new Set(ff.match(/vendor\/[\w-]+\.woff2/g))) ff = ff.replaceAll(u, await b64(u));
    const t = $('.bar b', this.el).textContent, w = '<p class="noprint">תפריט הדפדפן, שיתוף, הדפסה. גודל 100%, בלי שוליים.</p>';
    saveFile(t.split(',')[0] + '.html', `<!DOCTYPE html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(t)}</title><style>${ff}${css}.noprint{padding:12px;font-size:18px}@media print{.noprint{display:none!important}}</style><body>${w}<div class="pr" style="position:static">${$('.pgs', this.el).outerHTML}</div>`);
  },
  close() { if (!this.on) return; this.on = false; this.el.remove(); Nav.soon(); },
  /* to: המספר האחרון בערימה ריקה. נשמר רק כשלוחצים הדפסה */
  stubPages: list => chunk(list, 8).map(p => `<div class="units">${p.map(c => `<div class="u"><div class="c"><div><div class="n">${esc(c.n)}</div>${c.name ? `<div class="nm">${esc(c.name)}</div>` : '<div class="l">שם הבת</div><div class="w"></div>'}</div>${kidQR(c.n)}</div><div class="s"><div><b>להורים: כמה פתקים אספתי?</b><br>סורקים, כותבים את הקוד, ${c.name ? 'מחברים את כרטיס' : 'נותנים שם לכרטיס'} ${esc(c.n)}, ורואים מתי מגיעה ${esc(S('reward'))}. הקוד הסודי: <span class="k">${Core.claimCode(S('key_claim'), c.n)}</span></div>${qr(claimLink(c.n))}</div></div>`).join('')}</div>`),
  cards(list, to = 0) { this.open('כרטיסים', stubs() ? this.stubPages(list) : chunk(list, 10).map(p => `<div class="cards">${p.map(c => `<div class="kc"><div><div class="n">${esc(c.n)}</div>${c.name ? `<div class="nm">${esc(c.name)}</div>` : '<div class="nm bl"></div>'}<div class="pn">${esc(S('program'))}</div></div>${kidQR(c.n)}</div>`).join('')}</div>`)); this.to = to; },
  families() { this.open('מכתבים למשפחות', chunk(App.db.families.filter(f => f.status === 'active' && f.token && App.db.children.some(k => k.family_id === f.id && k.status === 'active')).sort((a, b) => a.name.localeCompare(b.name, 'he')), 4).map(p => `<div class="lets">${p.map(f => `<div><h2>משפחת ${esc(f.name)}</h2><span>סורקים ורואים את הכרטיסייה, הנוכחות והסיומים של ${esc(App.db.children.filter(k => k.family_id === f.id && k.status === 'active').map(k => k.first).join(', '))}</span>${qr(famLink(f))}<span>הקישור אישי. לא מעבירים הלאה</span></div>`).join('')}</div>`)); },
  poster() { this.open('שלט הרשמה', [`<div class="post"><h1>${esc(S('program'))}</h1><p>${esc(S('when'))}</p>${qr(BASE() + 'horim/#join')}<p>סורקים, נרשמים, ומקבלים כרטיס</p></div>`]); },
  paper() { const k = active().sort(byCard); this.open('דף סימון לגיבוי', chunk(k, 128).map(p => `<div class="paper"><h2>${esc(S('program'))}, דף סימון</h2><p>תאריך: ____________ מקיפים את המספר של מי שהגיעה, ואחר כך מקלידים במערכת.</p><div class="g">${p.map(x => `<div><b>${esc(x.card)}</b>${esc(Core.kidName(x))}</div>`).join('')}</div></div>`)); },
  certs(id) { const r = Core.bookReport(App.db, id, st()), b = r.book, d = b.siyum || today(); this.open('תעודות סיום', r.rows.filter(x => x.finished).map(x => `<div class="cert"><div><h1>תעודת סיום</h1><span>מוענקת בשמחה ל</span><div class="who">${esc(Core.kidName(x.child))}</div><span>על התמדה בלימוד עם אמא ועל סיום</span><div class="bk">${esc(b.name)}</div><span>${esc(S('program'))}, ${heb(d)} ${greg(d)}</span><div class="seal">סיימנו<br>${x.attended ? x.attended + ' לימודים' : 'את הספר'}</div><div class="sg"><span>האחראית</span><span>ההורים</span></div></div></div>`)); }
};
ACT.prClose = () => Print.close(); ACT.prGo = () => { if (Print.to > Core.int(S('printed'))) act('settings.set', { values: { printed: String(Print.to) } }, { quiet: 1, now: 1 }); if (HOSTED) return Print.file(); if (window.claude?.use) return toast('בהדגמה רואים רק תצוגה. באתר עצמו נפתח כאן חלון ההדפסה'); print(); };
