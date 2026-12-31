/* family.js — אפליקציית ההורים: חיבור כרטיס, הדף של הילד, הודעות והתראות. חוץ משם הילד הכול לצפייה בלבד */
'use strict';
/* הדרגה: ערימת ספרים שגדלה מדרגה לדרגה, ובאחרונה כתר. במקום הלהבה, שנראתה כמו אזכרה */
const STACK = n => { const W = [84, 74, 80, 66, 76, 62], X = [0, 5, -3, 4, -2, 2], C = ['#ffc72e', '#ff8277', '#9dafff', '#fff', '#ffc72e', '#ff8277']; return `<svg class="stack" viewBox="0 0 100 130" aria-hidden="true">${C.slice(0, n + 1).map((c, i) => { const w = W[i], x = 50 - w / 2 + X[i], y = 112 - i * 17; return `<rect x="${x}" y="${y}" width="${w}" height="15" rx="3" fill="${c}"/><path d="M${x + 9} ${y}v15M${x + w - 9} ${y}v15" stroke="#1b1440" stroke-width="2.500" opacity=".45"/>`; }).join('')}${n > 4 ? '<path d="M34 24l-4-18 11 9 9-13 9 13 11-9-4 18z" fill="#ffc72e"/>' : ''}</svg>`; };
/* דרגות לפי סך הפתקים. רק עולים, אף פעם לא יורדים */
const LEVELS = [0, 4, 12, 25, 45, 80];
const level = n => { const nm = Core.levels(S('levels')); let i = LEVELS.length - 1; while (LEVELS[i] > n) i--; return { i, name: nm[i], next: LEVELS[i + 1] && [LEVELS[i + 1], nm[i + 1]], from: LEVELS[i] }; };
const consent = () => `מסכימים שהשם, מספר החתימות וכל פרט נוסף שכתבתם כאן יישמרו, בשביל ה${esc(S('reward'))} וההגרלה. האחראי על המידע הוא ${esc(S('manager') || 'מנהל התוכנית')}.`;
/* מה נשמר, למה ומי רואה. אותו נוסח בטופס החיבור ובתפריט ההורים. ADR 0006 */
const keepInfo = () => `<p><b>שומרים:</b> שם הילד, מספר הכרטיס, החתימות והתאריך של כל אחת, ה${esc(S('reward'))} והזכיות. מספר טלפון, רק אם נתתם אותו או שהאחראי שלח אליו הזמנה, כדי לצרף ילד נוסף ולעזור כשמחליפים טלפון. מה שמסמנים במפת הספר נשמר גם הוא. כיתה ובן או בת נשמרים לסטטיסטיקה, אם אתם או האחראי כתבתם אותם. אם לא כתבו, הילד נרשם כבן.</p><p><b>לא שומרים:</b> תאריך לידה, תמונות, כתובת או מיקום. ילד שלומד גם עם סבא או עם משפחה אחרת: מי שמחזיק את קבוצת הלימוד רואה רק שם וברקוד, וזה מופיע כאן ב״להורים״. אין רשימה של מי שלא הגיע, ולא שולחים על זה הודעות.</p><p><b>למה:</b> כדי לדעת למי מגיעה ${esc(S('reward'))} ומי משתתף בהגרלה. לא חייבים להתחבר לאפליקציה, וגם בלי חיבור הילד צובר ומקבל.</p><p><b>מי רואה:</b> רק ${esc(S('manager') || 'האחראי')} ומי שמפעיל איתו את התוכנית. משפחות אחרות לא רואות, והמידע לא נמסר לאף גורם אחר. הוא נשמר בגיליון פרטי בגוגל.</p><p><b>מחיקה או תיקון:</b> ${S('manager_phone') ? `<a target="_blank" rel="noopener" href="${esc(wa(S('manager_phone'), ''))}">כותבים ל${esc(S('manager') || 'אחראי')}</a>` : 'אומרים לאחראי'}, והפרטים נמחקים. מהגיבויים הם נעלמים תוך חודשיים בערך.</p>`;
const slips = n => plural(n, 'פתק אחד', 'פתקים'), saved = () => DEMO ? null : LS.get('key');
const BADGES = k => [['star', 'הפתק הראשון', k.all >= 1], ['cal', '3 מפגשים ברצף', k.best >= 3], ['pizza', S('reward') + ' ראשונה', k.earned >= 1 || k.all > k.total], ['cal', '6 מפגשים ברצף', k.best >= 6], ['cup', 'זכייה בהגרלה', k.wins >= 1], ['book', 'סיום ספר', k.books.some(b => b.finished && (b.plan || b.status !== 'active'))]];

/* סדר קבוע, לפי הכרטיס. שם פרטי מספיק בתוך המשפחה, אלא אם יש שניים כאלה */
const famKids = () => App.view.kids.slice().sort((a, b) => a.card - b.card), short = (k, ks) => k.first && ks.filter(x => x.first === k.first).length < 2 ? k.first : Core.kidName(k);
const andList = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' ו' + l.at(-1);
/* 026, FR-2604: ״עוד ילד״ בראש המסך, במקום שבו עוברים בין הילדים */
const addTab = () => `<button class="btn g s addtab" data-a="addCard">${ic('plus')}עוד ילד</button>`;
const famTabs = (ks, id) => ks.length === 1 ? `<div class="row kidtabs"><span class="grow">יש עוד ילדים?</span><button class="btn w s" data-a="addCard">${ic('plus')}חיבור עוד ילד</button></div>` : ks.length > 1 ? `<div class="row kidtabs" role="group" aria-label="כל המשפחה או ילד אחד"><button class="btn ${id ? 'g' : 'w'} s" data-a="set" data-k="fk" data-v="" aria-pressed="${!id}">${ic('kids')}כולנו</button>${ks.map(x => `<button class="btn ${x.id === id ? 'w' : 'g'} s" data-a="set" data-k="fk" data-v="${esc(x.id)}" aria-pressed="${x.id === id}">${esc(short(x, ks))}</button>`).join('')}${id ? addTab() : ''}</div>` : '';
/* שלוש הזכיות האחרונות, וכמה היו לפניהן */
const wonTxt = (i, t, l) => l?.length ? `<p>${ic(i)} ${t} ב-${l.slice().sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 3).map(p => dm(p.date) + (p.prize ? ' (' + esc(p.prize) + ')' : '')).join(', ')}${l.length > 3 ? `, ועוד ${plural(l.length - 3, 'פעם אחת', 'פעמים')} לפני כן` : ''}</p>` : '';
const famTop = () => `<div class="top">${swBar() || `<span>${esc(S('program'))}</span>`}<button class="btn g s" data-a="fMore">${ic('gear')}להורים</button></div>`;
const msgBox = msg => msg && LS.get('msg') !== msg.id ? `<button class="box soft row msgnew" data-a="fMsgs">${ic('bell')}<span class="grow"><b>${esc(msg.title)}</b>${msg.body ? `<br><span class="sm">${esc(msg.body)}</span>` : ''}</span></button>` : '';

/* 008 FR-809: בשבועיים שלפני ההגרלה הגדולה היא עולה לראש המסך */
const soonG = v => v.grand ? soon(v.grand.date) : '';
const soonBox = (v, n, all) => soonG(v) ? `<section class="box row soonbox">${ic('cup')}<div class="grow"><h3>ההגרלה הגדולה ${soonG(v)}!</h3><p class="sm">${hd(v.grand.date)}. ${n ? `${all ? 'יש לכם' : 'יש לך'} ${plural(n, 'כרטיס אחד', 'כרטיסים')} להגרלה. ` : ''}כל כרטיסייה שמשלימים עד אז נותנת ${n ? 'עוד כרטיס' : 'כרטיס להגרלה'}.</p></div></section>` : '';

/* כל המשפחה במסך אחד: מה שהורה לכמה ילדים שואל לפני המפגש, בו ואחריו */
function famView(v, ks) {
  const ev = N('every'), f = Core.family(ks, ev), nm = l => esc(andList(l.map(k => short(k, ks)))), last = v.sessions[0], here = last ? ks.filter(k => k.history.some(h => h.id === last.id && h.here)) : [], rw = esc(S('reward')), pend = ks.filter(k => k.pending), withT = ks.filter(k => k.tickets);
  const lead = here.length && last.status === 'open' ? `נסרקו הערב: ${nm(here)}` : f.nights ? `למדתם יחד ${plural(f.nights, 'ערב אחד', 'ערבים')}` : 'הפתקים הראשונים מחכים לכם במפגש הקרוב';
  const wins = ks.flatMap(k => [...k.prizes.map(p => [p.date, k, 'בהגרלה', p.prize]), ...(k.grand_prizes || []).map(p => [p.date, k, 'בהגרלה הגדולה', p.prize])]).sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 5);
  let up = 0; ks.forEach(k => { const was = LS.get('seen:' + k.id); if (was !== k.total) { LS.set('seen:' + k.id, k.total); if (k.total > (was || 0)) up = 1; } }); if (up) setTimeout(() => { if (App.role === 'family' && !App.sheets.length) confetti(); }, 350);
  return `<div class="band kidband">${famTop()}${famTabs(ks, '')}<button class="btn y full forgot" data-a="showAll">${ic('scan')}שכחתם כרטיס? מראים ברקוד</button><h1>משפחת ${esc(v.family.name)}</h1><p class="lead">${lead}</p>
  <div class="famkids">${ks.map(k => `<button data-a="set" data-k="fk" data-v="${esc(k.id)}" aria-label="הפרופיל של ${esc(Core.kidName(k))}"><span class="row"><b class="grow">${esc(short(k, ks))}</b><span class="num">${esc(k.card)}</span></span>${mini(k.total && !(k.total % ev) && k.owed ? ev : k.total % ev, ev)}<span class="sm">${k.owed ? `<b>מגיעה ${rw}!</b>` : k.pending ? 'הנייר עוד לא נקלט' : `עוד ${slips(k.toNext)} ל${rw}`}</span></button>`).join('')}<button class="addkid" data-a="addCard">${ic('plus')}<b>חיבור עוד ילד</b></button></div></div>
  <div class="main kidmain">${Win.box()}${soonBox(v, f.tickets, 1)}${startBox()}${msgBox(v.messages[0])}${circBox(v)}
  ${famBooks(ks).map(b => studyFam(ks, b)).join('')}
  ${nextBox(ks[0])}
  ${pend.length ? `<section class="box soft row oldpaper">${ic('card')}<div class="grow"><h3>מביאים את הכרטיסיות הישנות</h3><p class="sm">של ${nm(pend)}. נותנים לאחראי במפגש, והחתימות שעליהן יתווספו לכאן.</p></div></section>` : ''}
  <section class="pzbox ${f.owed.length ? 'yes' : ''}"><div class="slice">${SLICE}</div><div class="grow">${f.owed.length ? `<h2>מגיעה ${rw} ל${nm(f.owed)}!</h2><p>אומרים לאחראי במפגש ומקבלים.</p><div class="row wrap">${Win.again(f.owed)}</div>` : f.next ? `<h2>ה${rw} הבאה: ${esc(short(f.next, ks))}</h2><p>עוד ${slips(f.next.toNext)}. כל ${ev} פתקים מקבלים ${rw}.</p>` : `<h2>סופרים גם את הנייר</h2><p>כל ${ev} פתקים מקבלים ${rw}.</p>`}</div></section>
  ${(f.tickets || v.grand) && !soonG(v) ? `<section class="box soft row grandkid">${ic('cup')}<div class="grow"><h3>${f.tickets ? `יש לכם ${plural(f.tickets, 'כרטיס אחד', 'כרטיסים')} להגרלה הגדולה` : 'ההגרלה הגדולה מתקרבת'}</h3><p class="sm">${withT.length ? withT.map(k => `${esc(short(k, ks))}: ${k.tickets}`).join(', ') + '. ' : ''}${v.grand ? `מגרילים ב${hd(v.grand.date)}. ` : ''}כל כרטיסייה מלאה נותנת עוד כרטיס.</p></div></section>` : ''}
  ${shelf(ks)}
  ${fold('fam', 'star', 'ביחד עד היום', `${slips(f.all)}${f.wins ? ', ' + plural(f.wins, 'זכייה אחת', 'זכיות') : ''}`, `${kpis([[f.nights, 'ערבים שלמדנו'], [f.all, 'פתקים של כולם'], [f.wins, 'זכיות']])}${wins.length ? `<h3>הזכיות האחרונות</h3><div class="list">${wins.map(([d, k, t, p]) => `<div class="li">${ic(t === 'בהגרלה' ? 'cup' : 'star')}<span class="grow">${esc(short(k, ks))}, ${t}${p ? ': ' + esc(p) : ''}<br><span class="sm mut">${heb(d)} ${greg(d)}</span></span></div>`).join('')}</div>` : ''}`)}
  ${crew(famBooks(ks)[0])}${iluy()}${newsLn()}</div>`;
}
/* 025, FR-2502: קבוצת לימוד. שם וברקוד של כל ילד, ושום דבר אחר. עובד גם בלי קליטה */
const circQR = c => `<div class="famqr">${c.kids.map(k => `<div><b>${esc(k.name)}</b>${kidQR(k.card)}<span class="num">${esc(k.card)}</span></div>`).join('')}</div>`, cirName = n => /^קבוצ/.test(n) ? n : 'קבוצת ' + n;
const circBox = v => (v.circles || []).map(c => `<section class="box col circ"><h3>${esc(cirName(c.name))}</h3>${c.kids.length ? `<p class="sm">מראים את הברקוד למי שסורק.</p><div class="list">${c.kids.map(k => `<button class="li" data-a="circ" data-v="${esc(c.id)}" data-k="${esc(k.card)}"><span class="tick">${esc(k.card)}</span><span class="grow t">${esc(k.name)}</span>${ic('scan')}</button>`).join('')}</div><button class="btn" data-a="circ" data-v="${esc(c.id)}">כל הברקודים</button>` : '<p class="sm">אין עכשיו ילדים בקבוצה.</p>'}</section>`).join('');
ACT.circ = d => { const c = (App.view.circles || []).find(x => x.id === d.v), one = c?.kids.find(k => String(k.card) === d.k); if (!c) return; openSheet({ title: cirName(c.name), html: () => `<p class="mut">מראים את המסך למי שסורק${one ? '' : ', ילד אחרי ילד'}.</p>${circQR({ kids: one ? [one] : c.kids })}` }); };
const heldLn = v => { const l = v.kids.flatMap(k => (k.held || []).map(g => ({ k, g }))); return l.length ? `<h3>מי עוד מחזיק ברקוד</h3><div class="list">${l.map(({ k, g }) => `<div class="li"><span class="grow"><span class="t">${esc(k.first || 'כרטיס ' + k.card)}</span><br><span class="sm mut">${esc(cirName(g.name))}: רואים שם וברקוד</span></span><button class="btn s r" data-a="heldX" data-v="${esc(g.id)}" data-k="${esc(k.id)}">הוצאה</button></div>`).join('')}</div>` : ''; };
ACT.heldX = d => ask('להוציא מהקבוצה?', 'הברקוד שלו ייעלם מהטלפון של מי שמחזיק את הקבוצה.', 'הוצאה', async () => { if (await send('group.leave', { id: d.v, child_id: d.k })) { closeSheet(true); toast('הוצא מהקבוצה'); render(1); } }, 1);
ACT.showAll = () => { const ks = famKids(); openSheet({ title: 'הברקודים של כולם', html: () => `<p class="mut">מראים את המסך למי שסורק, ילד אחרי ילד.</p><div class="famqr">${ks.map(k => `<div><b>${esc(short(k, ks))}</b>${kidQR(k.card)}<span class="num">${esc(k.card)}</span></div>`).join('')}</div>` }); };

VIEWS.family = () => {
  if (App.ui.inv) return invView(); if (App.ui.rg) return regView(); if (App.claim) return claimView();
  const v = App.view, ks = famKids(), k = ks.find(x => x.id === App.ui.fk) || (ks.length === 1 ? ks[0] : null); if (!k && ks.length) return famView(v, ks);
  if (!k && v.circles) return `<div class="band kidband">${famTop()}<h1>${esc(v.circles.length > 1 ? 'קבוצות הלימוד שלך' : cirName(v.circles[0].name))}</h1><p class="lead">שם וברקוד של כל ילד, למפגש</p></div><div class="main kidmain">${msgBox(v.messages[0])}${circBox(v)}<button class="btn" data-a="addCard">${ic('plus')}חיבור הילד שלי</button>${newsLn()}</div>`;
  if (!k) return `<div class="band"><h1>משפחת ${esc(v.family.name)}</h1></div><div class="main"><p>עוד לא חיברתם כרטיס.</p><button class="btn p big" data-a="addCard">${ic('plus')}חיבור כרטיס</button></div>`;
  const ev = N('every'), last = v.sessions[0], was = last && k.history.find(h => h.id === last.id && h.here), L = level(k.all), active = k.books.filter(b => b.status === 'active' && !b.plan), study = k.books.filter(b => b.status === 'active' && b.plan);
  const near = study.map(b => Study.state(k, b)).find(z => z.left && Core.road(z.done, z.p.refs.length).step === 5);
  const hi = near ? ['הסיום כבר קרוב!', `${leftTxt(near.left)} עד היעד`] : was ? [last.status === 'open' ? 'ראינו אותך הערב!' : 'שמחנו שבאת!', k.streak >= 3 ? `כבר ${k.streak} מפגשים ברצף. כל הכבוד!` : last.count > 4 ? `למדתם יחד ${last.count} ילדים` : 'כל מפגש נספר'] : k.all ? ['מחכים לך!', v.next && !S('when') ? `ניפגש ב${day(v.next.date)}, ${heb(v.next.date)} (${dm(v.next.date)})` : S('when') || 'הפתק הבא מחכה לך במפגש הקרוב'] : ['כיף שבאת!', 'הפתק הראשון מחכה לך במפגש הקרוב'];
  const prev = LS.get('seen:' + k.id); if (prev !== k.total) { LS.set('seen:' + k.id, k.total); if (k.total > (prev || 0)) setTimeout(() => { if (App.role === 'family' && !App.sheets.length) confetti(); }, 350); }
  return `<div class="band kidband">${famTop()}${famTabs(ks, k.id)}
  <button class="btn y full forgot" data-a="showCard" data-v="${esc(k.id)}">${ic('scan')}שכחת את הכרטיס? מראים את הברקוד</button><h1>${esc(k.first)}, ${hi[0]}</h1><p class="lead">${esc(hi[1])}</p>${punch(k, ev, { under: 'var(--blue)', fresh: 1 })}</div>
  <div class="main kidmain">${Win.box()}${soonBox(v, k.tickets)}${startBox()}${msgBox(v.messages[0])}${ks.length === 1 ? circBox(v) : ''}
  ${study.map(b => studyBox(k, b)).join('')}
  ${nextBox(k)}
  ${k.pending ? `<section class="box soft row oldpaper">${ic('card')}<div class="grow"><h3>מביאים את הכרטיסייה הישנה</h3><p class="sm">נותנים אותה לאחראי במפגש, והחתימות שעליה יתווספו לכאן.</p></div></section>` : ''}
  <section class="pzbox ${k.owed ? 'yes' : ''}"><div class="slice">${SLICE}</div><div class="grow">${k.owed ? `<h2>מגיעה לך ${esc(S('reward'))}!</h2><p>${k.owed > 1 ? `מחכות לך ${k.owed}. ` : ''}אומרים לאחראי במפגש ומקבלים.</p>${Win.again([k])}` : `<h2>${k.pending ? 'סופרים גם את הנייר' : `עוד ${slips(k.toNext)} ל${esc(S('reward'))}`}</h2><p>כל ${ev} פתקים מקבלים ${esc(S('reward'))}.</p>`}${k.given ? `<p class="sm">כבר קיבלת ${k.given === 1 ? 'פעם אחת' : k.given + ' פעמים'}${k.pizzas.length ? ', לאחרונה ב-' + dm(k.pizzas.map(p => p.ts).sort().at(-1)) : ''}.</p>` : ''}</div></section>
  ${(k.tickets || v.grand) && !soonG(v) ? `<section class="box soft row grandkid">${ic('cup')}<div class="grow"><h3>${k.tickets ? `יש לך ${plural(k.tickets, 'כרטיס אחד', 'כרטיסים')} להגרלה הגדולה!` : 'ההגרלה הגדולה מתקרבת'}</h3><p class="sm">${v.grand ? `מגרילים ב${hd(v.grand.date)}. ` : ''}כל כרטיסייה מלאה נותנת עוד כרטיס.</p></div></section>` : ''}
  ${active.map(b => `<div class="box col"><h3>לומדים עכשיו: ${esc(b.name)}</h3><div class="track"><i style="width:${Math.min(100, b.sessions ? 100 * b.attended / b.sessions : 0)}%"></i></div><p>היית ב-${b.attended} מתוך ${b.sessions} מפגשים${b.siyum ? `. חוגגים סיום ב${hd(b.siyum)}` : ''}</p></div>`).join('')}
  ${shelf([k])}
  ${fold('kid', 'star', 'ההישגים שלך', `${slips(k.all)}, דרגה: ${esc(L.name)}`, `${kpis([[k.all, 'פתקים בסך הכול'], [k.given + (k.all - k.total) / ev, 'כרטיסיות עם ' + S('reward')], [k.wins, 'זכיות בהגרלה']])}
  <section class="lvl l${L.i}"><div class="fl">${STACK(L.i)}</div><div class="grow"><p class="sm">הדרגה שלך</p><h2>${esc(L.name)}</h2>${L.next ? `<div class="track"><i style="width:${100 * (k.all - L.from) / (L.next[0] - L.from)}%"></i></div><p class="sm">עוד ${slips(L.next[0] - k.all)} לדרגה הבאה: ${esc(L.next[1])}</p>` : '<p class="sm">הדרגה הכי גבוהה שיש!</p>'}</div></section>
  <div class="badges">${BADGES(k).map(([i, t, on]) => `<div class="${on ? 'on' : ''}"><span>${ic(on ? i : 'lock')}</span>${esc(t)}</div>`).join('')}</div>
  <h3>הפתקים שאספת</h3>${k.stamps.length ? `<div class="stamps">${k.history.filter(h => h.here).slice(0, App.ui.fh ? 1e3 : 10).map(h => `<span title="${esc(h.topic)}">${dm(h.date)}</span>`).join('')}</div>${k.stamps.length > 10 && !App.ui.fh ? '<button class="btn s more" data-a="set" data-k="fh" data-v="1">לכל הפתקים</button>' : ''}` : '<p class="mut">במפגש הראשון מקבלים את הפתק הראשון.</p>'}${wonTxt('star', 'זכית בהגרלה הגדולה', k.grand_prizes)}${wonTxt('cup', 'זכית בהגרלה', k.prizes)}`)}
  ${crew(study[0])}${iluy()}${newsLn()}</div>`;
};
ACT.showCard = d => { const k = App.view.kids.find(x => x.id === d.v); openSheet({ title: kidNo(k), html: () => `<div style="background:#fff;border-radius:20px;padding:16px;text-align:center;color:#161b3d"><div style="max-width:300px;margin:auto">${kidQR(k.card)}</div><div class="num" style="font-size:72px;line-height:1;color:#2446e8">${esc(k.card)}</div></div><p class="mut">מראים את המסך למי שסורק.</p>` }); };

/* ---------- תפריט ההורים ---------- */
ACT.fMsgs = () => { const l = App.view.messages; if (l[0]) LS.set('msg', l[0].id); openSheet({ title: 'הודעות', html: () => l.length ? `<div class="col">${l.map(m => `<div class="box"><div class="row"><b class="grow">${esc(m.title)}</b><span class="sm mut">${dm(m.ts)}</span></div>${m.body ? `<p>${esc(m.body)}</p>` : ''}${m.ask === '1' && canGive() ? `<button class="btn p s" data-a="fGive">${ic('heart')}לתרומה</button>` : ''}</div>`).join('')}</div>` : '<p class="mut">עוד לא נשלחו הודעות.</p>' }); render(1); };
ACT.fMore = () => openSheet({ title: 'להורים', html: () => { const v = App.view, on = v.topics.find(t => t.id === LS.get('push')); return `<div class="list"><button class="li" data-a="fPhones">${ic('link')}<span class="grow"><span class="t">חיבור עוד טלפון</span>${v.phones?.length ? `<br><span class="sm mut">מחוברים: ${esc(v.phones.map(phoneName).join(', '))}</span>` : ''}</span></button><button class="li" data-a="fPush">${ic('bell')}<span class="t grow">התראות לטלפון</span><span class="tag ${on ? 'y' : ''}">${on ? 'פועלות' : 'כבויות'}</span></button><button class="li" data-a="fMsgs">${ic('list')}<span class="t">הודעות קודמות</span></button>${canGive() ? `<button class="li" data-a="fGive">${ic('heart')}<span class="t">תרומה ל${esc(S('program'))}</span></button>` : ''}${Pwa.can() ? `<button class="li" data-a="install">${ic('down')}<span class="t">התקנה כאפליקציה בטלפון</span></button>` : ''}
  ${v.kids.map(k => `<button class="li" data-a="fName" data-v="${esc(k.id)}">${ic('edit')}<span class="t">השם של ${esc(kidNo(k))}</span></button>`).join('')}<button class="li" data-a="fKeep">${ic('list')}<span class="t">מה אנחנו שומרים</span></button><button class="li" data-a="news">${ic('book')}<span class="t">מה חדש, ומדריך קצר</span></button><button class="li" data-a="addCard">${ic('plus')}<span class="t">חיבור עוד ילד</span></button></div>${heldLn(v)}
  <p class="sm mut">רק הטלפונים שחיברתם רואים את הילדים שלכם.${S('manager_phone') ? ` שאלה או טעות? <a target="_blank" rel="noopener" href="${esc(wa(S('manager_phone'), ''))}">כותבים ל${esc(S('manager') || 'אחראי')}</a>.` : ''}</p>`; } });
/* 022, FR-2204 ו-FR-2205: הטלפונים של המשפחה. מי שמחובר מזמין ומנתק, בלי לעבור דרך המנהל */
const phoneName = (p, i) => p.name || 'טלפון ' + (i + 1), invUrl = k => BASE() + 'horim/#j=' + k;
ACT.fPhones = () => { closeSheet(true); openSheet({ title: 'הטלפונים של המשפחה', live: 1, html: () => { const l = App.view.phones || []; return `<button class="btn p big" data-a="fInv">${ic('plus')}חיבור עוד טלפון</button><p class="sm">לבן הזוג או לילד. הם רואים בדיוק מה שרואים כאן.</p>${l.length ? `<h3>מחוברים עכשיו</h3><div class="list">${l.map((p, i) => `<div class="li"><span class="grow"><span class="t">${esc(phoneName(p, i))}</span><br><span class="sm mut">${p.me ? 'הטלפון הזה' : 'מאז ' + dm(p.created)}</span></span>${p.me ? '' : `<button class="btn s r" data-a="fOff" data-v="${esc(p.id)}">ניתוק</button>`}</div>`).join('')}</div>` : ''}`; } }); };
ACT.fInv = async (d, el) => { if (el) el.disabled = true; const r = await send('phone.invite', {}); if (el?.isConnected) el.disabled = false; if (!r) return; const u = invUrl(r.invite); openSheet({ title: 'הזמנה לטלפון אחד', html: () => `<div class="invq">${qr(u)}</div><p><b>הטלפון השני כאן?</b> פותחים בו את המצלמה ומכוונים לברקוד.</p><p><b>הוא לא כאן?</b> שולחים לו את ההזמנה:</p><div class="row wrap"><a class="btn p" target="_blank" rel="noopener" href="${esc(wa('', `הזמנה לאפליקציה של ${S('program')}, ${App.view.kids.length ? `לראות את הפתקים של ${App.view.kids.map(k => k.first).join(' ו')}` : `להחזיק את הברקודים של ${(App.view.circles || []).map(c => cirName(c.name)).join(' ו')}`}. פותחים בטלפון שרוצים לחבר:\n${u}`))}">${ic('wa')}שליחה בווטסאפ</a><button class="btn" data-a="copy" data-v="${esc(u)}">העתקה</button></div><p class="sm mut">ההזמנה עובדת פעם אחת, במשך יום. שולחים אותה רק למי שצריך, ולא לקבוצה.${TRIAL ? ' באתר הניסוי הזה הנתונים נשמרים בכל טלפון לחוד, ולכן פותחים אותה באותו טלפון. עם שני טלפונים בודקים בניסוי המשותף.' : ''}</p>` }); };
ACT.fOff = d => { const p = App.view.phones.find(x => x.id === d.v); ask('לנתק את הטלפון?', `${phoneName(p, App.view.phones.indexOf(p))}: הטלפון הזה כבר לא יראה את הילדים שלכם. תמיד אפשר להזמין אותו שוב.`, 'ניתוק', async () => { if (await send('phone.off', { id: d.v })) toast('הטלפון נותק'); }, 1); };
/* FR-025: תרומה, רק למי שרוצה. כפתור צף קטן בכל המסכים, ועוד אחד בתפריט ההורים. בלי סכום מוצע ובלי מי תרם */
const canGive = () => S('donate_on') === '1' && !!(S('pay_link') || S('card_link') || S('bank_text'));
/* FR-028: עומד במקום אחד, בלי תנועה ובלי סימון. בראש המסך עם המילה, וכשגוללים נשאר רק הלב. לא מופיע בחיבור, בהקלדה, מול הסורק ובחלונות, ובדף הספר הלב נמצא בכותרת, כדי לא לכסות פרק שמסמנים. מי שלא רוצה אותו מסתיר בלחיצה */
const Give = {
  may: () => App.role === 'family' && !!App.view && canGive() && !LS.get('nogive'), on() { return this.may() && !App.ui.inv && !App.ui.rg && !App.claim && !App.sheets.length; },
  paint() {
    let b = $('#give'); const on = this.on(); document.documentElement.classList.toggle('hasgive', on); if (!on) return b?.remove();
    if (!b) { b = document.createElement('button'); b.id = 'give'; b.dataset.a = 'fGive'; b.setAttribute('aria-label', 'תרומה ל' + S('program')); b.innerHTML = `${ic('heart')}<span>תרומה</span>`; document.body.append(b); } this.fit();
  },
  fit() { $('#give')?.classList.toggle('min', scrollY > 120); }
};
addEventListener('scroll', () => Give.fit(), { passive: true });
ACT.giveHide = () => { const h = LS.get('nogive'); h ? LS.del('nogive') : LS.set('nogive', 1); closeSheet(true); render(1); toast(h ? 'הכפתור חזר' : 'הכפתור הוסתר. התרומה נשארת ב״להורים״'); };
const HOWF = () => [S('pay_link') && S('pay_name'), S('card_link') && 'אשראי או ביט', S('bank_text') && 'העברה בנקאית', 'מזומן'].filter(Boolean);
ACT.fGive = () => { if (!App.sheets.at(-1)?.give) closeSheet(true); openSheet({ title: 'תרומה ל' + S('program'), html: () => `<p class="pre">${esc(S('donate_text') || 'תודה רבה על הנכונות לתרום!')}</p>
  ${S('pay_link') ? `<a class="btn p big" target="_blank" rel="noopener" href="${esc(S('pay_link'))}">${ic('heart')}${esc(S('pay_name'))}</a>` : ''}${S('card_link') ? `<a class="btn p big" target="_blank" rel="noopener" href="${esc(S('card_link'))}">${ic('card')}${esc(S('card_name'))}</a>` : ''}
  ${S('bank_text') ? `<div class="box soft col"><h3>העברה בנקאית</h3><p class="pre">${esc(S('bank_text'))}</p><button class="btn s" data-a="copy" data-v="${esc(S('bank_text'))}">העתקת הפרטים</button></div>` : ''}
  <section class="box col"><h3>תרמתם? ספרו לנו</h3><p class="sm mut">כדי שנדע לשייך את התרומה. רק האחראי רואה את זה.</p><form class="col" data-f="give"><div class="two"><label class="f">סכום<input name="amount" inputmode="decimal" required></label><label class="f">איך<select name="method">${HOWF().map(x => `<option>${esc(x)}</option>`).join('')}</select></label></div><label class="f">הערה, לא חובה<input name="note" maxlength="200"></label><button class="btn" type="submit">תרמתי</button></form>${S('manager_phone') ? `<a class="btn s" target="_blank" rel="noopener" href="${esc(wa(S('manager_phone'), `שלום, כאן משפחת ${App.view.family.name}. תרמנו ל${S('program')}, ומצרפים צילום מסך.`))}">${ic('wa')}שליחת צילום מסך</a>` : ''}</section>
  ${App.view.donations.length ? `<h3>התרומות שלכם</h3><div class="list">${App.view.donations.slice().reverse().map(d => `<div class="li"><span class="grow">${esc(d.method)}<br><span class="sm mut">${dmy(d.date)}, ${d.status === 'confirmed' ? 'התקבלה, תודה!' : d.status === 'canceled' ? 'לא התקבלה' : 'ממתינה לאישור'}</span></span><b class="num ltr">${nis(d.amount)}</b></div>`).join('')}</div>` : ''}
  <button class="btn s ghost" data-a="giveHide">${LS.get('nogive') ? 'להחזיר את כפתור התרומה למסך' : 'להסתיר את כפתור התרומה מהמסך'}</button>` }); };
FORM.give = async o => { if (await send('donation.add', o)) { closeSheet(); ACT.fGive(); fx.win(); toast('תודה רבה! האחראי יאשר כשהתרומה תגיע'); } };
ACT.fKeep = () => openSheet({ title: 'מה אנחנו שומרים', html: keepInfo });
ACT.fName = d => { const k = App.view.kids.find(x => x.id === d.v); closeSheet(true); openSheet({ title: 'השם', html: () => `<form class="col" data-f="fName"><input type="hidden" name="id" value="${esc(k.id)}"><div class="two"><label class="f">שם פרטי<input name="first" value="${esc(k.first)}" required maxlength="40"></label><label class="f">שם משפחה<input name="last" value="${esc(k.last)}" required maxlength="40"></label></div><button class="btn p" type="submit">שמירה</button></form>` }); };
FORM.fName = async o => { if (await send('child.rename', o)) { closeSheet(true); render(1); toast('נשמר'); } };


/* ---------- התראות. ההתראה ריקה, והטלפון מושך את התוכן מהשרת ---------- */
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
ACT.fPush = () => { closeSheet(true); const id = LS.get('push'), cur = App.view.topics.find(t => t.id === id), on = cur ? cur.topics.split(',') : S('topics').split(',');
  openSheet({ title: 'התראות לטלפון', html: () => Pwa.push() || DEMO ? `<form class="col" data-f="fPush"><p>על מה להודיע?</p>${S('topics').split(',').map(t => t.trim()).filter(Boolean).map(t => `<label class="ck"><input type="checkbox" name="${esc(t)}" value="1" ${on.includes(t) ? 'checked' : ''}>${esc(t)}</label>`).join('')}<button class="btn p big" type="submit">${ic('bell')}${cur ? 'שמירה' : 'הפעלת התראות'}</button>${cur ? '<button type="button" class="btn r" data-a="pushOff">כיבוי התראות בטלפון הזה</button>' : ''}</form>` : Pwa.ios ? `<p>באייפון התראות עובדות רק אחרי שמתקינים את האפליקציה.</p>${Pwa.steps()}` : '<p>הדפדפן הזה לא תומך בהתראות. ההודעות מופיעות גם כאן באפליקציה.</p>' }); };
FORM.fPush = async o => {
  const topics = Object.keys(o); if (!topics.length) return toast('בוחרים לפחות נושא אחד', { err: 1 }); if (DEMO) { closeSheet(true); return toast('בהדגמה לא נרשמים להתראות'); }
  try {
    if (await Notification.requestPermission() !== 'granted') return toast('ההתראות חסומות. מאשרים אותן בהגדרות הדפדפן', { err: 1 });
    const reg = await navigator.serviceWorker.ready, k = b64u(S('push_pub')); let sub = await reg.pushManager.getSubscription();
    if (sub && String(new Uint8Array(sub.options.applicationServerKey || [])) !== String(k)) { await sub.unsubscribe(); sub = null; }
    /* שירות ההתראות של הטלפון נכשל לפעמים בפעם הראשונה, או כשיש רישום ישן. מוחקים, מחכים ומנסים שוב */
    for (let i = 0; !sub; i++) try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }); } catch (e) { if (i === 2) throw e; try { await (await reg.pushManager.getSubscription())?.unsubscribe(); } catch { } await new Promise(r => setTimeout(r, 700 * (i + 1))); }
    const r = await send('push.on', { endpoint: sub.endpoint, topics }); if (r) { LS.set('push', r.id); closeSheet(true); render(1); toast('ההתראות פועלות'); }
  } catch (e) { LS.set('pusherr', String(e?.name) + ': ' + String(e?.message).slice(0, 120)); pushNo(); }
};
/* הדפדפן סירב. אומרים מה עושים, והסיבה המדויקת כתובה בקטן, כדי שאפשר יהיה לטפל לפי צילום מסך */
const pushNo = () => openSheet({ title: 'התזכורות לא נפתחו', html: () => `<p><b>הטלפון מחובר, ורואים הכול.</b> רק התזכורות לא נפתחו במכשיר הזה.</p><p>בהגדרות הטלפון, ״אפליקציות״, ״Chrome״, ״התראות״: מאשרים, ומנסים שוב. אפשר גם אחר כך, ב״להורים״.</p><button class="btn p" data-a="closeSheet">הבנתי</button><p class="sm mut ltr">${esc(LS.get('pusherr') || '')}</p>` });
ACT.pushOff = async () => { if (await send('push.off', { id: LS.get('push') })) { LS.del('push'); try { (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); } catch { } closeSheet(true); toast('ההתראות כבויות'); } };

/* ---------- חיבור הורה: רישום עם הדף המודפס (ADR 0017), או הזמנה אישית (ADR 0016) ---------- */
const regOn = () => S('reg_open') >= today(), passOf = () => String(LS.get('pass') || '');
/* עוד ילד: כשהרישום פתוח, אותו מסך כמו בפעם הראשונה, והדף כבר מוכר. אחרת מצלמים הזמנה מתוך האפליקציה. כך הילד נכנס למשפחה הקיימת, גם באייפון שבו הדפדפן והאפליקציה המותקנת לא מכירים זה את זה */
ACT.addCard = () => { closeSheet(true); if (regOn()) { App.ui.rg = {}; App.scrollTop = true; return render(1); } openSheet({ title: 'חיבור עוד ילד', html: () => `<ol class="steps"><li>אומרים לאחראי במפגש איזה ילד לצרף.</li><li>הוא מצרף אותו, והילד מופיע כאן לבד. אם הוא מראה לכם ברקוד, מצלמים אותו מכאן.</li></ol><button class="btn p big" data-a="stubCam">${ic('scan')}צילום הברקוד</button><p class="sm mut">קיבלתם הזמנה בווטסאפ? פשוט לוחצים עליה.</p>` }); };
ACT.invX = () => { App.ui.inv = ''; App.ui.invp = null; App.ui.cerr = ''; history.replaceState(history.state, '', location.pathname); if (App.role === 'family') return render(1); location.hash = ''; boot(); };
ACT.claimX = () => { App.claim = null; App.ui.cs = App.ui.cerr = ''; App.ui.cnew = 0; if (!DEMO) history.replaceState(history.state, '', location.pathname); App.scrollTop = true; render(1); };
ACT.claimStep = d => { App.ui.cs = d.v; App.ui.cknown = 0; App.ui.cerr = ''; App.scrollTop = true; render(1); };
ACT.claimFix = () => { App.ui.cfix = 1; render(1); $('#c_f')?.focus(); };
const claimErr = () => App.ui.cerr ? `<div class="box cerr" role="alert"><b>${esc(App.ui.cerr)}</b><p>מעתיקים את הקוד בדיוק כמו שהוא כתוב. קיבלתם כמה הודעות? עובד רק הקוד מהאחרונה.</p></div>` : '';
/* המצלמה של ההורה. card: הכרטיס של הילד, ואחריו הדף שבמפגש, באותה פתיחה. page: רק הדף. inv: הזמנה מהמסך של האחראי */
const StubCam = {
  stream: null, on: false,
  ASK: { inv: 'מכוונים לברקוד שעל המסך של האחראי', card: 'מכוונים לברקוד שעל הכרטיס של הילד', page: 'עכשיו מכוונים לדף שבמפגש' },
  async open(mode = 'inv') {
    if (this.on) return; closeSheet(true); this.on = true; this.mode = mode; this.was = ''; Nav.soon(); const e = this.el = document.createElement('div'); e.className = 'scan stubcam'; e.innerHTML = `<div class="hd"><button class="x" data-a="stubClose" aria-label="סגירה">${ic('x')}</button><b>חיבור הורה</b><span style="width:44px"></span></div><div class="view"><video playsinline muted></video><div class="fr"></div></div><div class="ft"><div class="last" role="status"><span>${this.ASK[mode]}</span></div><button class="btn g" data-a="stubClose">${mode === 'inv' ? 'ביטול' : 'להקליד במקום לסרוק'}</button></div>`; document.body.append(e);
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); if (!this.on) return st.getTracks().forEach(t => t.stop()); this.stream = st;
      const v = $('video', e), tr = st.getVideoTracks()[0]; v.srcObject = st; await v.play(); if (tr.getCapabilities?.().focusMode?.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => { }); const read = await Scan.engine(1);
      const loop = async () => { if (!this.on) return; if (v.readyState > 1) try { if (this.got([...await read(v)])) return; } catch { } setTimeout(loop, 90); }; loop();
    } catch (x) { this.say((x.name === 'NotAllowedError' ? 'אין הרשאה למצלמה. מאשרים אותה בהגדרות הדפדפן, או ' : 'המצלמה לא נפתחה. ') + (this.mode === 'inv' ? 'מבקשים הזמנה בווטסאפ' : 'מקלידים במקום לסרוק')); }
  },
  say(t, good) { const l = this.on && $('.last', this.el); if (l && l.textContent !== t) { l.className = 'last ' + (good ? 'ok' : 'bad'); l.textContent = t; } },
  got(l) {
    l = l.map(x => String(x).trim()); const u = l.map(x => /^(.*?)#([jp])=(\w{24,64}|\d{6})$/.exec(x)).find(Boolean);
    if (u) {
      /* מהתוכנית השנייה, או מאתר אחר: ההמשך שם */ if (u[1] !== BASE() + 'horim/') { let mine = 0; try { mine = new URL(u[1]).origin === location.origin; } catch { } if (!mine) { this.say('הברקוד הזה הוא של אתר אחר'); return false; } this.close(); location.href = u[0]; return true; }
      if (u[2] === 'j') { fx.ok(); this.close(); invOpen(u[3]); return true; }
      LS.set('pass', u[3]); if (!App.ui.rg?.card) { if (this.mode !== 'card') fx.ok(); this.mode = 'card'; this.say('הדף נקלט. עכשיו הכרטיס של הילד', 1); return false; } fx.ok(); this.close(); regGo({}); return true;
    }
    const c = [...new Set(l.map(x => Core.readCode(x)).filter(r => r.n && (!r.bad || r.bad === 'stub')).map(r => r.n))];
    if (this.mode === 'inv' || !c.length) { if (l.length) this.say(c.length ? 'זה הכרטיס של הילד. צריך את הברקוד שעל המסך של האחראי' : l.some(x => Core.readCode(x).bad === 'env') ? TRIAL || SHARED ? 'זה כרטיס אמיתי, וכאן זה אתר הניסוי' : 'זה כרטיס ניסיון. כאן סורקים את הכרטיס האמיתי' : l.some(x => Core.readCode(x).bad === 'sister') ? `זה כרטיס של ${ED.other.name}` : 'הברקוד הזה לא שלנו'); return false; }
    if (this.mode === 'page') { if (c[0] !== App.ui.rg?.card) this.say('זה כרטיס של ילד. עכשיו צריך את הדף'); return false; }
    if (c.length > 1) { this.was = ''; this.say('רואים כמה כרטיסים. משאירים בריבוע רק אחד'); return false; } if (this.was !== c[0]) { this.was = c[0]; return false; } /* טעות כאן מחברת ילד לא נכון, ולכן אותה קריאה פעמיים, ואחר כך ההורה מאשר לפי השם */
    fx.ok(); App.ui.rg = { card: c[0] }; if (passOf()) { this.close(); regGo({}); return true; } this.mode = 'page'; this.say(`כרטיס ${c[0]} נקלט. ` + this.ASK.page, 1); render(1); return false;
  },
  close() { this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.el?.remove(); Nav.soon(); }
};
ACT.stubCam = d => StubCam.open(d?.v || 'inv'); ACT.stubClose = () => StubCam.close();
const codeFocus = () => setTimeout(() => { if (!document.activeElement?.matches('input, textarea, select')) $('#c_c')?.focus(); }, 80); /* מי שכבר נגע בשדה נשאר בו */
/* 022: המפתח של הטלפון נוצר כאן, ונשמר עד שהשרת אישר. אם התשובה אבדה בדרך, אותו מפתח נשלח שוב והחיבור לא כפול */
const devKey = () => { let k = LS.get('dev'); if (!/^\w{32}$/.test(k || '')) { k = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); LS.set('dev', k); } return k; };
const WHOSE = ['אבא', 'אמא', 'הילד', 'אחר'];
function claimView() {
  const c = App.claim || {}, s = App.ui.cs || '', fam_ = App.role === 'family', kids = fam_ ? App.view.kids : [];
  const B = (h, p) => `<div class="band kidband"><div class="top">${fam_ ? `<span>${esc(S('program'))}</span>` : swBar() || `<span>${esc(S('program'))}</span>`}${fam_ ? `<button class="btn g s" data-a="claimX">${ic('back')}חזרה</button>` : ''}</div><h1>${h}</h1><p class="lead">${p}</p></div>`;
  if (s === 'form') return B(c.stamps ? `כבר יש כאן ${slips(c.stamps)}!` : `כרטיס ${esc(c.card)} מוכן`, (c.stamps ? `כרטיס ${esc(c.card)}. ` : '') + (c.first ? `זה הכרטיס של ${esc(c.first)}. נשאר רק לאשר` : 'כותבים את שם הילד, וזהו')) + `<div class="main">${c.pending ? '<p class="box soft">החתימות מהכרטיסייה הישנה יתווספו אחרי שמוסרים אותה לאחראי במפגש.</p>' : ''}<form class="col" data-f="claim">
    ${kids.length ? `<label class="f">של מי הכרטיס?<select name="child_id" data-c="cwho" id="c_w"><option value="">ילד נוסף</option>${kids.map(k => `<option value="${esc(k.id)}" ${App.ui.cw === k.id ? 'selected' : ''}>${esc(Core.kidName(k))}, במקום כרטיס ${esc(k.card)} שאבד</option>`).join('')}</select></label>` : ''}
    ${App.ui.cw && kids.length ? '<p>כל הפתקים הקודמים נשמרים ועוברים לכרטיס החדש.</p>' : c.first && c.last && !App.ui.cfix ? /* השם כבר במאגר: מציגים, ולא מבקשים להקליד. FR-715 */ `<div class="box row known"><div class="grow"><p class="sm mut">רשום אצלנו</p><h2>${esc(c.first)} ${esc(c.last)}</h2></div><button type="button" class="btn s" data-a="claimFix">${ic('edit')}תיקון השם</button></div><input type="hidden" name="first" value="${esc(c.first)}"><input type="hidden" name="last" value="${esc(c.last)}">` : `<div class="two"><label class="f">שם פרטי של הילד<input name="first" id="c_f" required maxlength="40" autocomplete="off" value="${esc(c.first)}"></label><label class="f">שם משפחה<input name="last" id="c_l" required maxlength="40" autocomplete="family-name" value="${esc(c.last || (fam_ ? App.view.family.name : ''))}"></label></div>`}
    ${App.ui.cw && kids.length ? '' : `<section class="box soft col extra"><div class="row"><h3 class="grow">נשמח לעוד כמה פרטים</h3><span class="tag">לא חובה</span></div><p class="sm">${fam_ ? 'זה עוזר לנו להכיר את החבורה ולתכנן את הערבים.' : 'זה עוזר לנו להכיר את החבורה, ולהחזיר לכם את הכניסה אם הטלפון יוחלף. מה שלא רוצים, משאירים ריק.'}</p><div class="two"><label class="f">כיתה<select name="grade">${gradeOpts('', 'לא לכתוב')}</select></label>${sexPick(c.girl ? 'f' : '')}</div>${fam_ ? '' : `<label class="f">טלפון של ההורה<input name="phone1" id="c_p" type="tel" autocomplete="tel" value="${esc(c.phone)}"></label>`}</section>`}
    ${fam_ ? '' : `<label class="f">של מי הטלפון הזה?<select name="phone_name" id="c_ph">${WHOSE.map(w => `<option>${w}</option>`).join('')}</select></label><label class="ck"><input type="checkbox" name="consent" value="1" id="c_ok" required><span>${consent()}</span></label><button type="button" class="btn s" data-a="fKeep">מה בדיוק נשמר?</button>`}
    <button class="btn p big" type="submit">חיבור כרטיס ${esc(c.card)}</button></form></div>`;
  /* קוד אישי מהודעה ישנה או מספח. מי שהגיע מהקישור שבהודעה כותב רק אותו */
  if (s === 'code' || c.card) return B(c.card ? `כרטיס ${esc(c.card)}` : 'חיבור עם קוד', 'כותבים את הקוד האישי שקיבלתם, וזהו') + `<div class="main">${claimErr()}<form class="col" data-f="cfind">${App.ui.cnew ? `<input type="hidden" name="card" id="c_n" value="${esc(c.card)}">` : `<label class="f">מספר הכרטיס<input name="card" id="c_n" inputmode="numeric" required value="${esc(c.card)}"></label>`}<label class="f">הקוד האישי<input name="code" id="c_c" required maxlength="9" class="code" autocomplete="off" autocapitalize="characters" value="${esc(c.code)}"></label><button class="btn p big" type="submit">חיבור</button></form><button class="btn" data-a="claimX">אין לי קוד</button></div>`;
  if (regOn()) return regView();
  return B('כמה פתקים כבר אספת?', 'מחברים את הטלפון פעם אחת, ורואים הכול') + `<div class="main">${swNew()}${passOf() ? '<p class="box soft"><b>הרישום עם הדף סגור עכשיו.</b> אפשר לבקש מהאחראי לפתוח אותו, או להתחבר עם הזמנה:</p>' : ''}${App.ui.cknown ? '<p class="box soft">מספר הטלפון שכתבתם כבר רשום אצלנו. מבקשים הזמנה מהטלפון שמחובר, או מהאחראי.</p>' : ''}<div class="box col"><h2>איך מתחברים?</h2><ol class="steps"><li>במפגש, אומרים לאחראי: ״חיבור הורה״.</li><li>מצלמים את הברקוד שעל המסך שלו.</li></ol><button class="btn p big" data-a="stubCam">${ic('scan')}צילום הברקוד</button></div>
  <p>לא הייתם במפגש? מבקשים מהאחראי הזמנה בווטסאפ, ולוחצים עליה.</p><p>טלפון אחר במשפחה כבר מחובר? לוחצים בו ״להורים״, ואז ״חיבור עוד טלפון״.</p>
  <button class="btn s" data-a="claimStep" data-v="code">יש לי קוד אישי</button>${S('join_open') === '1' ? `<button class="btn" data-a="regStep">אין עדיין כרטיס? הרשמה מראש</button>` : ''}</div>`;
}
INP.cwho = v => { App.ui.cw = v; render(1); };
/* קוד אישי: נכנסים לכרטיס שכבר חובר, או מחברים אותו בפעם הראשונה. מי שאין לו פרטים נכונים מקבל תמיד אותה תשובה */
async function claimAsk(o, f) {
  const c = App.claim = { card: String(o.card || '').trim(), code: String(o.code || '').trim() }, fam_ = App.role === 'family', b = f?.querySelector?.('[type=submit]'), was = b?.textContent; if (b) { b.disabled = true; b.textContent = 'בודקים...'; }
  const back = m => { if (b?.isConnected) { b.disabled = false; b.textContent = was; } toast(m, { err: 1 }); }; let r;
  try { r = await post({ key: App.key, actions: fam_ ? [] : [{ id: uid(), type: 'card.login', data: { card: c.card, code: c.code, dev: devKey() }, ts: new Date().toISOString(), day: today() }], claim: { card: c.card, code: c.code } }); } catch { return back('אין קליטה. מנסים שוב'); }
  if (!r.ok) return back(r.message); const q = r.view.claim, l = r.results?.[0]; App.scrollTop = true; App.ui.cerr = '';
  if (l?.ok) { fx.ok(); return enter(l.out.token || devKey()); }
  if (q.ok) { Object.assign(c, { stamps: q.stamps, pending: q.pending, first: q.first || '', last: q.last || '', girl: q.girl }); App.ui.cs = 'form'; App.ui.cfix = 0; fx.ok(); return render(1); }
  /* התשובה לחיבור אבדה בדרך, והשרת כבר חיבר את הטלפון הזה */ if (!fam_ && LS.get('devc') === c.card) { try { if ((await post({ key: devKey(), actions: [] })).role === 'family') return enter(devKey()); } catch { } }
  fx.bad(); App.ui.cerr = 'הקוד לא תואם למספר הכרטיס'; App.ui.cs = 'code'; render(1);
}
FORM.cfind = (o, f) => claimAsk(o, f);
function enter(token) { App.claim = null; App.ui = {}; LS.del('dev'); LS.del('devc'); if (DEMO) { Demo.keys.family = token; return ACT.demoRole({ v: 'family' }); } LS.set('key', token); history.replaceState(null, '', location.pathname + '#k=' + token); boot(); }
FORM.claim = async o => {
  const pub = App.role !== 'family', dev = pub ? devKey() : ''; if (pub) LS.set('devc', App.claim.card);
  const r = await send('card.claim', { card: App.claim.card, code: App.claim.code, ...(pub ? { dev, phone_name: o.phone_name || '' } : {}), first: o.first, last: o.last, child_id: o.child_id || '', ...(o.grade ? { grade: o.grade } : {}), ...(o.sex ? { sex: o.sex } : {}), ...(App.role === 'family' ? {} : { family: { name: o.last, phone1: o.phone1 }, consent: o.consent === '1' }) }); if (!r) return;
  if (r.known) { App.ui.cs = ''; App.ui.cknown = 1; App.claim = {}; App.scrollTop = true; return render(1); }
  fx.win(); const said = `כרטיס ${App.claim.card} חובר ל${o.child_id ? App.view.kids.find(k => k.id === o.child_id)?.first || 'ילד' : o.first}`; setTimeout(() => toast(said), 900); if (pub) return enter(r.token || dev); App.claim = null; App.ui = { fk: r.child_id }; if (!DEMO) history.replaceState(history.state, '', location.pathname); App.scrollTop = true; render(1);
};

/* ---------- הרשמה מראש ---------- */
ACT.regStep = () => { App.ui.reg = 1; App.scrollTop = true; render(1); };
const jKid = i => `<div class="row" data-kid><label class="f grow">שם פרטי של הילד<input name="k_first" id="j_f${i}" required maxlength="40"></label>${i ? '<button type="button" class="btn s r" data-a="jDel" style="align-self:end">הסרה</button>' : ''}</div>`;
VIEWS.public = () => App.ui.inv ? invView() : !App.ui.reg ? claimView() : App.ui.joined ? `<div class="band"><h1>נרשמתם!</h1></div><div class="main"><p>האחראי יאשר ותקבלו קישור לדף האישי. במפגש הקרוב הילדים יקבלו כרטיס.</p><p class="mut">${esc(S('when'))}</p></div>`
  : `<div class="band">${swBar()}<h1>הרשמה ל${esc(S('program'))}</h1><p style="margin-top:6px">${esc(S('when'))}</p></div><div class="main">${S('join_open') !== '1' ? '<p>ההרשמה סגורה כרגע.</p>' : `<form class="col" data-f="join"><div class="two"><label class="f">שם משפחה<input name="name" id="j_name" required maxlength="40" autocomplete="family-name"></label><label class="f">טלפון, לקבלת הקישור<input name="phone1" id="j_ph1" type="tel" required autocomplete="tel"></label></div><div class="col" id="jk">${jKid(0)}</div><button type="button" class="btn" data-a="jAdd">${ic('plus')}עוד ילד</button><label class="ck"><input type="checkbox" name="consent" id="j_c" value="1" required><span>${consent()}</span></label><button type="button" class="btn s" data-a="fKeep">מה בדיוק נשמר?</button><button class="btn p big" type="submit">הרשמה</button></form>`}</div>`;
/* FR-2204, FR-2212: הטלפון הזה הוזמן. רואים את מי מחברים, ולוחצים פעם אחת. מי שכבר מחובר רק מאשר להוסיף */
const famKey = () => { if (App.role === 'family') return App.key; const k = !DEMO && LS.get('key'); return k && LS.get('view:' + k.slice(0, 10))?.role === 'family' ? k : ''; };
function invOpen(k) { closeSheet(true); App.ui.inv = k; App.ui.invp = null; App.ui.cerr = ''; App.claim = null; App.scrollTop = true; render(1); }
async function invPeek() { const k = App.ui.inv; App.ui.invw = k; let q = null; try { const r = await post({ key: 'join', actions: [], claim: { invite: k } }); if (r.ok) q = r.view.claim || { ok: false }; } catch { } if (App.ui.inv !== k) return; App.ui.invw = ''; App.ui.invp = q || { off: 1 }; render(1); }
const flowTop = (h, p, m, back = '') => `<div class="band kidband"><div class="top">${back || App.ui.inv ? `<span>${esc(S('program'))}</span>` : swBar() || `<span>${esc(S('program'))}</span>`}${back}</div><h1>${h}</h1><p class="lead">${p}</p></div><div class="main">${m}</div>`, errBox = () => App.ui.cerr ? `<div class="box cerr" role="alert"><b>${esc(App.ui.cerr)}</b></div>` : '';
/* המסך שבו מאשרים. אותו מסך להזמנה ולרישום עם הדף. foot: מה עושים אם זה לא הילד הנכון */
function okView(q, foot = '', back) {
  if (q.group) return flowTop(esc(cirName(q.group)), 'רואים שם וברקוד של כל ילד, כדי להראות למי שסורק', `${errBox()}<p><b>${esc(andList(q.kids))}</b></p><form class="col" data-f="inv"><button class="btn p big" type="submit">${ic('check')}אישור</button></form>${foot}<p class="sm mut">פתקים וזכיות רואים רק ההורים של כל ילד.</p>`, back);
  const mine = famKey(), who = q.card ? andList([q.first || 'כרטיס ' + q.card, ...(q.more || [])]) : andList(q.kids) || 'הילדים', head = q.card ? (q.stamps ? `כבר ${q.stamps === 1 ? 'יש פתק אחד' : `יש ${q.stamps} פתקים`}` : 'הפתקים מחכים לכם') + `. כרטיס ${esc(q.card)}` : 'רואים את הפתקים בטלפון', name = q.card && !(q.named || (q.first && q.last));
  const names = name ? `<div class="two"><label class="f">שם פרטי של הילד<input name="first" id="i_f" required maxlength="40" autocomplete="off" value="${esc(q.first)}"></label><label class="f">שם משפחה<input name="last" id="i_l" required maxlength="40" autocomplete="family-name" value="${esc(q.last || (mine && App.view?.family?.name) || '')}"></label></div>` : '';
  if (mine) return flowTop(`מחברים גם את ${esc(who)}?`, head, `${errBox()}<form class="col" data-f="inv">${names}<button class="btn p big" type="submit">כן, לחבר</button></form>${foot}`, back);
  return flowTop(name ? 'הכרטיס מחכה לשם' : `הפתקים של ${esc(who)}`, head, `${errBox()}<form class="col" data-f="inv">${names}<h2>של מי הטלפון הזה?</h2><fieldset class="seg whose" aria-label="של מי הטלפון הזה">${WHOSE.map((w, i) => `<label><input type="radio" name="who" value="${w}" data-c="who" ${(App.ui.who || WHOSE[0]) === w ? 'checked' : ''}><span><b>${w}</b></span></label>`).join('')}</fieldset><button class="btn p big" type="submit">${ic('check')}אישור</button></form>${foot}${q.card && !q.linked ? `<p class="sm mut">באישור אתם ${consent()}</p>` : ''}<button class="btn s" data-a="fKeep">מה בדיוק נשמר?</button>${q.linked || !q.card ? '' : '<p class="sm mut">כבר מחוברים עם ילד אחר? פותחים את האפליקציה שלכם, ושם: ״להורים״, ״חיבור עוד ילד״.</p>'}`, back);
}
const invView = () => {
  const q = App.ui.invp, home = famKey() ? `<button class="btn" data-a="invX">לדף שלנו</button>` : '';
  if (!q) { if (App.ui.invw !== App.ui.inv) setTimeout(invPeek); return flowTop('רגע אחד', 'בודקים את ההזמנה', waitBox()); }
  if (q.off) return flowTop('אין קליטה', 'ההזמנה שמורה. מנסים שוב כשיש קליטה', `<button class="btn p big" data-a="invRe">לנסות שוב</button>`);
  if (!q.ok) return flowTop('ההזמנה כבר לא פעילה', 'כל הזמנה מחברת טלפון אחד, פעם אחת', `<p>מבקשים הזמנה חדשה מהאחראי, או מטלפון אחר במשפחה שכבר מחובר. החתימות שמורות.</p>${home || `<button class="btn" data-a="invX">לדף הכניסה</button>`}`);
  return okView(q, home);
};
/* 023, FR-2302: הרישום. קודם הכרטיס של הילד, אחריו הדף שבמפגש, ואז רואים את השם ומאשרים. מי שנכנס בצילום של הדף כבר עבר את השלב השני */
function regView() {
  const r = App.ui.rg || {}, fam_ = App.role === 'family', back = fam_ ? `<button class="btn g s" data-a="regX">${ic('back')}חזרה</button>` : '';
  if (r.q) return okView(r.q, `<button class="btn" data-a="regNo">זה לא הילד שלי</button>`, back);
  if (r.card && r.off) return flowTop('אין קליטה', `כרטיס ${esc(r.card)}`, `<button class="btn p big" data-a="regRe">לנסות שוב</button>`, back);
  if (r.card && passOf()) { if (!r.wait) setTimeout(regPeek); return flowTop('רגע אחד', `בודקים את כרטיס ${esc(r.card)}`, waitBox(), back); }
  if (r.card) return flowTop('עכשיו הדף שבמפגש', `כרטיס ${esc(r.card)}. סורקים את הברקוד הגדול שעל הדף`, `${errBox()}<button class="btn y big" data-a="stubCam" data-v="page">${ic('scan')}סריקת הדף</button><p class="orline">או מקלידים את הסיסמה שכתובה עליו</p><form class="col" data-f="regP"><label class="f">סיסמה<input name="pass" id="r_p" inputmode="numeric" autocomplete="off" required maxlength="9" class="code"></label><button class="btn p big" type="submit">המשך</button></form><button class="btn" data-a="regNo">מספר אחר</button>`, back);
  return flowTop(fam_ ? 'חיבור עוד ילד' : 'כמה פתקים כבר אספת?', fam_ ? 'סורקים את הכרטיס שלו' : 'מחברים את הטלפון פעם אחת, ורואים הכול', `${fam_ ? '' : swNew()}${errBox()}<button class="btn y big" data-a="stubCam" data-v="card">${ic('scan')}סריקת הכרטיס של הילד</button><p class="orline">או מקלידים את המספר שעליו</p><form class="col" data-f="regN"><label class="f">מספר הכרטיס<input name="card" id="r_n" inputmode="numeric" autocomplete="off" required maxlength="4" class="code"></label><button class="btn p big" type="submit">המשך</button></form>${fam_ ? '' : `<p class="sm mut">טלפון אחר במשפחה כבר מחובר? לוחצים בו ״להורים״, ואז ״חיבור עוד טלפון״.</p><button class="btn s" data-a="claimStep" data-v="code">יש לי קוד אישי</button>`}`, back);
}
function regGo(x) { App.ui.rg = { card: App.ui.rg?.card, ...x }; App.ui.cerr = ''; App.scrollTop = true; render(1); }
async function regPeek() {
  const r = App.ui.rg; if (!r || r.wait || r.q) return; r.wait = 1; let a = null; try { a = await post({ key: 'join', actions: [], claim: { card: r.card, pass: passOf() } }); } catch { } if (App.ui.rg !== r) return; r.wait = 0;
  if (!a) r.off = 1; else if (!a.ok) { App.ui.rg = {}; App.ui.cerr = a.message; } else { const q = a.view.claim; if (q.ok) { fx.ok(); r.q = q; } else { regBad(q); } } App.scrollTop = true; render(1);
}
/* סיסמה שלא מתאימה: נשארים עם הכרטיס, וסורקים שוב את הדף. כל דבר אחר: מתחילים מהכרטיס */
function regBad(q) { fx.bad(); App.ui.cerr = q.text; if (q.why === 'pass') LS.del('pass'); App.ui.rg = q.why === 'pass' ? { card: App.ui.rg.card } : {}; if (q.why === 'closed' && App.view) App.view.settings.reg_open = ''; }
FORM.regN = o => { const n = Core.int(o.card); if (n < 1) return toast('מקלידים את המספר שעל הכרטיס', { err: 1 }); App.ui.rg = {}; regGo({ card: n }); };
FORM.regP = o => { const p = o.pass.replace(/\D/g, ''); if (p.length !== 6) return toast('בסיסמה יש 6 ספרות', { err: 1 }); LS.set('pass', p); regGo({}); };
ACT.regNo = () => { App.ui.rg = App.role === 'family' ? {} : null; App.ui.cerr = ''; App.scrollTop = true; render(1); }; ACT.regX = () => { App.ui.rg = null; App.ui.cerr = ''; App.scrollTop = true; render(1); }; ACT.regRe = () => regGo({});
ACT.invRe = () => { App.ui.invp = null; render(1); };
/* FR-2310: בוחרים, ואז לוחצים אישור. מהלחיצה ועד הסוף רואים שמשהו קורה */
INP.who = v => { App.ui.who = v; };
FORM.inv = async (o, f, e) => {
  const by = e?.submitter || f.querySelector('[type=submit]'), was = by?.innerHTML, mine = famKey(), dev = mine || devKey(), r0 = App.ui.rg, q = App.ui.inv ? App.ui.invp : r0?.q, B = [...f.querySelectorAll('button')]; B.forEach(b => { b.disabled = true; }); if (by) by.innerHTML = spin + 'מחברים את הטלפון'; App.ui.cerr = '';
  try {
    const r = await post({ key: 'join', actions: [{ id: uid(), type: App.ui.inv ? 'phone.join' : 'card.join', data: { ...(App.ui.inv ? { invite: App.ui.inv } : { card: r0.card, pass: passOf() }), dev, name: o.who || '', first: o.first || '', last: o.last || '', consent: true }, ts: new Date().toISOString(), day: today() }] });
    if (r.ok && r.results[0].ok) { fx.win(); setTimeout(() => toast(mine ? 'מחובר' : 'הטלפון מחובר'), 900); return enter(dev); } App.ui.cerr = r.ok ? r.results[0].error : r.message;
  } catch { toast('אין קליטה. מנסים שוב', { err: 1 }); } B.forEach(b => { b.disabled = false; }); if (by) by.innerHTML = was; if (App.ui.cerr) { if (q?.card) q.first = q.first || o.first || '', q.last = q.last || o.last || ''; render(1); }
};
/* FR-2306: מיד אחרי החיבור, עוד שתי לחיצות: אייקון במסך הבית ותזכורות. נעלם כששתיהן נעשו, או ב״לא עכשיו״. באייפון תזכורות נפתחות רק אחרי ההתקנה */
const startBox = () => {
  if (DEMO || HOSTED || LS.get('start')) return ''; const put = Pwa.can(), on = App.view.topics?.some(t => t.id === LS.get('push')), ring = Pwa.push() && !on && Notification.permission !== 'denied' && !(Pwa.ios && !Pwa.installed()); if (!put && !ring) return '';
  return `<section class="box col startbox"><div class="row"><h3 class="grow">עוד רגע, וזה מוכן</h3><button class="btn s" data-a="startX">לא עכשיו</button></div>${put ? `<button class="btn p" data-a="install">${ic('down')}לשים במסך הבית</button>` : ''}${ring ? `<button class="btn ${put ? '' : 'p'}" data-a="ringOn">${ic('bell')}לקבל תזכורות לטלפון</button><p class="sm mut">הודעות מהאחראי, ותזכורת לפני ההגרלה הגדולה. אפשר לכבות בכל רגע.</p>` : put && Pwa.ios ? '<p class="sm mut">באייפון, תזכורות מפעילים אחרי שפותחים את האפליקציה ממסך הבית.</p>' : ''}</section>`;
};
ACT.startX = () => { LS.set('start', 1); render(1); }; ACT.ringOn = async () => { const b = $('[data-a=ringOn]'), was = b?.innerHTML; if (b) { b.disabled = true; b.innerHTML = spin + 'מפעילים תזכורות'; } await FORM.fPush(Object.fromEntries(S('topics').split(',').map(t => t.trim()).filter(Boolean).map(t => [t, '1']))); if (b?.isConnected) { b.disabled = false; b.innerHTML = was; } };
let jn = 0; ACT.jAdd = () => $('#jk').insertAdjacentHTML('beforeend', jKid(++jn)); ACT.jDel = (d, el) => el.closest('[data-kid]').remove();
FORM.join = async (o, f) => { const kids = [...f.querySelectorAll('[data-kid]')].map(r => ({ first: $('[name=k_first]', r).value })); if (await send('request.create', { type: 'join', payload: { family: { name: o.name, phone1: o.phone1 }, kids, consent: o.consent === '1' } })) { App.ui.joined = 1; render(1); scrollTo(0, 0); } };
