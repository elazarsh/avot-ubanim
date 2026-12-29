/* print.js — כל מה שיוצא לנייר. תצוגה מקדימה זהה להדפסה */
'use strict';
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const Print = {
  on: false,
  open(title, pages, o = {}) {
    if (!pages.length) return toast('אין מה להדפיס עדיין', { err: 1 }); this.close(); this.on = true; Nav.soon(); this.to = 0; this.press = o.press || null; const [w, h] = o.size || [210, 297], e = this.el = document.createElement('div'); e.className = 'pr';
    e.innerHTML = `<div class="bar${o.press ? ' press' : ''}"><button class="x" data-a="prClose" aria-label="סגירה">${ic('x')}</button><b class="grow">${esc(title)}, ${o.count || plural(pages.length, 'דף אחד', 'דפים')}</b>${o.press ? `<button class="btn p s" data-a="prPdf">${ic('down')}שמירת PDF</button>${canSend() ? `<button class="btn s" data-a="prSend">${ic('link')}שליחה</button>` : ''}` : ''}${o.size ? '' : `<button class="btn ${o.press ? '' : 'p '}s" data-a="prGo">${ic('print')}הדפסה</button>`}${o.note ? `<p class="sm mut">${o.note}</p>` : ''}</div><div class="pgs">${o.press ? Press.defs() : ''}${pages.map(p => `<div class="pg"${o.size ? ` style="width:${w}mm;height:${h}mm"` : ''}>${p}</div>`).join('')}</div>`;
    document.body.append(e); e.style.setProperty('--z', Math.min(1, (e.clientWidth - 28) / (w * 794 / 210)));
  },
  /* בגרסה המתארחת אין חלון הדפסה: שומרים דף מוכן, פותחים אותו ומדפיסים */
  async file() {
    const b64 = async u => { const a = new Uint8Array(await (await fetch(u)).arrayBuffer()); let s = ''; a.forEach(x => { s += String.fromCharCode(x); }); return 'data:font/woff2;base64,' + btoa(s); };
    const css = await (await fetch('style.css')).text(); let ff = await (await fetch('fonts.css')).text(); for (const u of new Set(ff.match(/vendor\/[\w-]+\.woff2/g))) ff = ff.replaceAll(u, await b64(u));
    const t = $('.bar b', this.el).textContent, w = '<p class="noprint">תפריט הדפדפן, שיתוף, הדפסה. גודל 100%, בלי שוליים.</p>';
    saveFile(t.split(',')[0] + '.html', `<!DOCTYPE html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(t)}</title><style>${ff}${css}.noprint{padding:12px;font-size:18px}@media print{.noprint{display:none!important}}</style><body>${w}<div class="pr" style="position:static">${$('.pgs', this.el).outerHTML}</div>`);
  },
  close() { if (!this.on) return; this.on = false; this.el.remove(); Nav.soon(); },
  /* FR-220, FR-221: רק כרטיסים, בלי הקוד של ההורים. per: כמה בדף A4, או 0 לכרטיס אחד בכל עמוד */
  shop(list, per, o, to = 0) {
    const kidsTo = list.filter(c => c.kid).length, pages = per ? Press.a4(list, per, o) : Press.one(list, o), n = plural(list.length, 'כרטיס אחד', 'כרטיסים'), SHOW = 12;
    this.open(per ? 'דפי A4 לבית דפוס' : 'כרטיסי ארנק', (per ? pages : pages.slice(0, SHOW)).map(Press.svg), { press: { pages, name: `${per ? `כרטיסים ${per} בדף` : 'כרטיסים בגודל ארנק'}, ${list[0].n} עד ${Math.max(...list.map(c => +c.n))}` }, size: per ? null : Press.ONE, count: per ? `${n}, ${plural(pages.length, 'דף אחד', 'דפים')}` : n, note: per ? `נייר A4, גודל אמיתי. חותכים לפי הסימנים שבשוליים. ${kidsTo ? `הכרטיסים של הילדים בדפים 1 עד ${Math.ceil(kidsTo / per)}, ואחריהם הריקים.` : 'הכרטיסים לפי הסדר, דף אחרי דף.'}` : `כל עמוד בקובץ הוא כרטיס אחד, 85.6 על 54 מ״מ.${pages.length > SHOW ? ` כאן רואים ${SHOW} ראשונים, ובקובץ יש ${pages.length}.` : ''}` }); this.to = to;
  },
  /* FR-223: הקודים בנפרד מהכרטיסים, באותו סדר */
  parents(list, to = 0) { this.open('ספחים להורים', chunk(list, 24).map(p => `<div class="stbs">${p.map(c => `<div><div class="tx"><div class="n">${esc(c.n)}</div>${c.name ? `<b>${esc(c.name)}</b>` : ''}<span>להורים: סורקים ומקלידים את הקוד</span><span class="k">${Core.cardCode(App.db, c.n)}</span></div>${qr(claimLink(c.n))}</div>`).join('')}</div>`), { note: 'יש כאן קודים סודיים. מדפיסים בבית או במזכירות, ולא שולחים לבית הדפוס.' }); this.to = to; },
  /* to: המספר האחרון בערימה ריקה. נשמר רק כשלוחצים הדפסה */
  stubPages: list => chunk(list, 8).map(p => `<div class="units">${p.map(c => `<div class="u"><div class="c"><div><div class="n">${esc(c.n)}</div>${c.name ? `<div class="nm">${esc(c.name)}</div>` : '<div class="l">שם הילד</div><div class="w"></div>'}</div>${kidQR(c.n)}</div><div class="s"><div><b>להורים: כמה פתקים אספתי?</b><br>סורקים, כותבים את הקוד, ${c.name ? 'מחברים את כרטיס' : 'נותנים שם לכרטיס'} ${esc(c.n)}, ורואים מתי מגיעה ${esc(S('reward'))}. הקוד הסודי: <span class="k">${Core.cardCode(App.db, c.n)}</span></div>${qr(claimLink(c.n))}</div></div>`).join('')}</div>`),
  cards(list, to = 0) { this.open('כרטיסים', stubs() ? this.stubPages(list) : chunk(list, 10).map(p => `<div class="cards">${p.map(c => `<div class="kc"><div><div class="n">${esc(c.n)}</div>${c.name ? `<div class="nm">${esc(c.name)}</div>` : '<div class="nm bl"></div>'}<div class="pn">${esc(S('program'))}</div></div>${kidQR(c.n)}</div>`).join('')}</div>`)); this.to = to; },
  families() { this.open('מכתבים למשפחות', chunk(App.db.families.filter(f => f.status === 'active' && f.token && App.db.children.some(k => k.family_id === f.id && k.status === 'active')).sort((a, b) => a.name.localeCompare(b.name, 'he')), 4).map(p => `<div class="lets">${p.map(f => `<div><h2>משפחת ${esc(f.name)}</h2><span>סורקים ורואים את הכרטיסייה, הנוכחות והסיומים של ${esc(App.db.children.filter(k => k.family_id === f.id && k.status === 'active').map(k => k.first).join(', '))}</span>${qr(famLink(f))}<span>הקישור אישי. לא מעבירים הלאה</span></div>`).join('')}</div>`)); },
  /* 022, FR-2203: השלט קבוע, והקוד נכתב ביד בכל ערב על הלוח. הוא אף פעם לא בתוך הברקוד */
  poster() { this.open('שלט לחיבור הורים', [`<div class="post join"><h1>הפתקים של הילד, אצלכם בטלפון</h1>${qr(BASE() + 'horim/')}<ol><li>מצלמים את הברקוד הזה</li><li>סורקים את הכרטיס של הילד</li><li>כותבים את שם הילד ואת הקוד שעל הלוח</li></ol><p>${esc(S('program'))}. עושים את זה פעם אחת, אחרי שהילד נסרק הערב.</p></div>`]); },
  paper() { const k = active().sort(byCard); this.open('דף סימון לגיבוי', chunk(k, 128).map(p => `<div class="paper"><h2>${esc(S('program'))}, דף סימון</h2><p>תאריך: ____________ מקיפים את המספר של מי שהגיע, ואחר כך מקלידים במערכת.</p><div class="g">${p.map(x => `<div><b>${esc(x.card)}</b>${esc(Core.kidName(x))}</div>`).join('')}</div></div>`)); },
  certs(id) { const r = Core.bookReport(App.db, id, st()), b = r.book, d = b.siyum || today(); this.open('תעודות סיום', r.rows.filter(x => x.finished).map(x => `<div class="cert"><div><h1>תעודת סיום</h1><span>מוענקת בשמחה ל</span><div class="who">${esc(Core.kidName(x.child))}</div><span>על התמדה בלימוד עם אבא ועל סיום</span><div class="bk">${esc(b.name)}</div><span>${esc(S('program'))}, ${heb(d)} ${greg(d)}</span><div class="seal">סיימנו<br>${x.attended ? x.attended + ' לימודים' : 'את הספר'}</div><div class="sg"><span>האחראי</span><span>ההורים</span></div></div></div>`)); }
};
ACT.prClose = () => Print.close(); const canSend = () => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] }); } catch { return false; } };
const prMark = () => { if (Print.to > Core.int(S('printed'))) act('settings.set', { values: { printed: String(Print.to) } }, { quiet: 1, now: 1 }); };
const prFile = async () => { const p = Print.press; return [p.name + '.pdf', p.blob ||= await Press.pdf(p.pages, p.name)]; };
ACT.prPdf = async () => { const [n, b] = await prFile(); saveBlob(n, b); prMark(); toast('הקובץ נשמר בתיקיית ההורדות. שולחים אותו לבית הדפוס'); };
ACT.prSend = async () => { const [n, b] = await prFile(); try { await navigator.share({ files: [new File([b], n, { type: 'application/pdf' })], title: n }); prMark(); } catch (e) { if (e.name !== 'AbortError') ACT.prPdf(); } };
ACT.prGo = () => { prMark(); if (HOSTED) return Print.file(); if (window.claude?.use) return toast('בהדגמה רואים רק תצוגה. באתר עצמו נפתח כאן חלון ההדפסה'); print(); };
