/* family.js — אפליקציית ההורים: חיבור כרטיס, הדף של הילד, הודעות והתראות. חוץ משם הילד הכול לצפייה בלבד */
'use strict';
const FLAME = '<svg class="flame" viewBox="0 0 100 130" aria-hidden="true"><path fill="#ffc72e" d="M52 4c6 22 34 34 34 72 0 28-17 48-37 48S13 105 13 80c0-19 10-28 16-40 3 8 7 12 12 14C38 34 42 18 52 4z"/><path fill="#ff8a1f" d="M52 44c4 14 19 22 19 45 0 18-10 29-22 29s-21-11-21-26c0-11 6-17 9-25 3 5 5 7 8 8-1-12 1-22 7-31z"/><path fill="#fff3c4" d="M50 80c3 8 9 12 9 22 0 9-4 14-10 14s-10-6-10-13c0-6 3-9 5-13 1 2 2 3 4 4 0-6 0-10 2-14z"/></svg>';
/* דרגות לפי סך הפתקים. רק עולים, אף פעם לא יורדים */
const LEVELS = [0, 4, 12, 25, 45, 80];
const level = n => { const nm = Core.levels(S('levels')); let i = LEVELS.length - 1; while (LEVELS[i] > n) i--; return { i, name: nm[i], next: LEVELS[i + 1] && [LEVELS[i + 1], nm[i + 1]], from: LEVELS[i] }; };
const consent = () => `מסכימים שהשם, מספר החתימות וכל פרט נוסף שכתבתם כאן יישמרו, בשביל ה${esc(S('reward'))} וההגרלה. האחראי על המידע הוא ${esc(S('manager') || 'מנהל התוכנית')}.`;
/* מה נשמר, למה ומי רואה. אותו נוסח בטופס החיבור ובתפריט ההורים. ADR 0006 */
const keepInfo = () => `<p><b>שומרים:</b> שם הילד, מספר הכרטיס, החתימות והתאריך של כל אחת, ה${esc(S('reward'))} והזכיות. טלפון או מייל רק אם בחרתם לתת אותם, כדי לשחזר את הכניסה. מה שמסמנים במפת הספר נשמר גם הוא. כיתה ובן או בת נשמרים לסטטיסטיקה, אם אתם או האחראי כתבתם אותם. אם לא כתבו, הילד נרשם כבן.</p><p><b>לא שומרים:</b> תאריך לידה, תמונות, כתובת או מיקום. אין רשימה של מי שלא הגיע, ולא שולחים על זה הודעות.</p><p><b>למה:</b> כדי לדעת למי מגיעה ${esc(S('reward'))} ומי משתתף בהגרלה. לא חייבים להתחבר לאפליקציה, וגם בלי חיבור הילד צובר ומקבל.</p><p><b>מי רואה:</b> רק ${esc(S('manager') || 'האחראי')} ומי שמפעיל איתו את התוכנית. משפחות אחרות לא רואות, והמידע לא נמסר לאף גורם אחר. הוא נשמר בגיליון פרטי בגוגל.</p><p><b>מחיקה או תיקון:</b> ${S('manager_phone') ? `<a target="_blank" rel="noopener" href="${esc(wa(S('manager_phone'), ''))}">כותבים ל${esc(S('manager') || 'אחראי')}</a>` : 'אומרים לאחראי'}, והפרטים נמחקים. מהגיבויים הם נעלמים תוך חודשיים בערך.</p>`;
const slips = n => plural(n, 'פתק אחד', 'פתקים'), saved = () => DEMO ? null : LS.get('key');
const BADGES = k => [['star', 'הפתק הראשון', k.all >= 1], ['cal', '3 מפגשים ברצף', k.best >= 3], ['pizza', S('reward') + ' ראשונה', k.earned >= 1 || k.all > k.total], ['cal', '6 מפגשים ברצף', k.best >= 6], ['cup', 'זכייה בהגרלה', k.wins >= 1], ['book', 'סיום ספר', k.books.some(b => b.finished && (b.plan || b.status !== 'active'))]];

/* סדר קבוע, לפי הכרטיס. שם פרטי מספיק בתוך המשפחה, אלא אם יש שניים כאלה */
const famKids = () => App.view.kids.slice().sort((a, b) => a.card - b.card), short = (k, ks) => k.first && ks.filter(x => x.first === k.first).length < 2 ? k.first : Core.kidName(k);
const andList = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' ו' + l.at(-1);
const famTabs = (ks, id) => ks.length > 1 ? `<div class="row kidtabs" role="group" aria-label="כל המשפחה או ילד אחד"><button class="btn ${id ? 'g' : 'w'} s" data-a="set" data-k="fk" data-v="" aria-pressed="${!id}">${ic('kids')}כולנו</button>${ks.map(x => `<button class="btn ${x.id === id ? 'w' : 'g'} s" data-a="set" data-k="fk" data-v="${esc(x.id)}" aria-pressed="${x.id === id}">${esc(short(x, ks))}</button>`).join('')}</div>` : '';
/* שלוש הזכיות האחרונות, וכמה היו לפניהן */
const wonTxt = (i, t, l) => l?.length ? `<p>${ic(i)} ${t} ב-${l.slice().sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 3).map(p => dm(p.date) + (p.prize ? ' (' + esc(p.prize) + ')' : '')).join(', ')}${l.length > 3 ? `, ועוד ${plural(l.length - 3, 'פעם אחת', 'פעמים')} לפני כן` : ''}</p>` : '';
const famTop = () => `<div class="top">${swBar() || `<span>${esc(S('program'))}</span>`}<button class="btn g s" data-a="fMore">${ic('gear')}להורים</button></div>`;
const msgBox = msg => msg && LS.get('msg') !== msg.id ? `<button class="box soft row msgnew" data-a="fMsgs">${ic('bell')}<span class="grow"><b>${esc(msg.title)}</b>${msg.body ? `<br><span class="sm">${esc(msg.body)}</span>` : ''}</span></button>` : '';

/* כל המשפחה במסך אחד: מה שהורה לכמה ילדים שואל לפני המפגש, בו ואחריו */
function famView(v, ks) {
  const ev = N('every'), f = Core.family(ks, ev), nm = l => esc(andList(l.map(k => short(k, ks)))), last = v.sessions[0], here = last ? ks.filter(k => k.history.some(h => h.id === last.id && h.here)) : [], rw = esc(S('reward')), pend = ks.filter(k => k.pending), withT = ks.filter(k => k.tickets);
  const lead = here.length && last.status === 'open' ? `נסרקו הערב: ${nm(here)}` : f.nights ? `למדתם יחד ${plural(f.nights, 'ערב אחד', 'ערבים')}` : 'הפתקים הראשונים מחכים לכם במפגש הקרוב';
  const wins = ks.flatMap(k => [...k.prizes.map(p => [p.date, k, 'בהגרלה', p.prize]), ...(k.grand_prizes || []).map(p => [p.date, k, 'בהגרלה הגדולה', p.prize])]).sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 5);
  let up = 0; ks.forEach(k => { const was = LS.get('seen:' + k.id); if (was !== k.total) { LS.set('seen:' + k.id, k.total); if (k.total > (was || 0)) up = 1; } }); if (up) setTimeout(() => { if (App.role === 'family') confetti(); }, 350);
  return `<div class="band kidband">${famTop()}${famTabs(ks, '')}<h1>משפחת ${esc(v.family.name)}</h1><p class="lead">${lead}</p>
  <div class="famkids">${ks.map(k => `<button data-a="set" data-k="fk" data-v="${esc(k.id)}" aria-label="הפרופיל של ${esc(Core.kidName(k))}"><span class="row"><b class="grow">${esc(short(k, ks))}</b><span class="num">${esc(k.card)}</span></span>${mini(k.total && !(k.total % ev) && k.owed ? ev : k.total % ev, ev)}<span class="sm">${k.owed ? `<b>מגיעה ${rw}!</b>` : k.pending ? 'הנייר עוד לא נקלט' : `עוד ${slips(k.toNext)} ל${rw}`}</span></button>`).join('')}</div></div>
  <div class="main kidmain">${msgBox(v.messages[0])}
  ${famBooks(ks).map(b => studyFam(ks, b)).join('')}
  ${nextBox(ks[0])}
  ${pend.length ? `<section class="box soft row oldpaper">${ic('card')}<div class="grow"><h3>מביאים את הכרטיסיות הישנות</h3><p class="sm">של ${nm(pend)}. נותנים לאחראי במפגש, והחתימות שעליהן יתווספו לכאן.</p></div></section>` : ''}
  <section class="pzbox ${f.owed.length ? 'yes' : ''}"><div class="slice">${SLICE}</div><div class="grow">${f.owed.length ? `<h2>מגיעה ${rw} ל${nm(f.owed)}!</h2><p>אומרים לאחראי במפגש ומקבלים.</p>` : f.next ? `<h2>ה${rw} הבאה: ${esc(short(f.next, ks))}</h2><p>עוד ${slips(f.next.toNext)}. כל ${ev} פתקים מקבלים ${rw}.</p>` : `<h2>סופרים גם את הנייר</h2><p>כל ${ev} פתקים מקבלים ${rw}.</p>`}</div></section>
  <button class="btn y big full" data-a="showAll">${ic('scan')}שכחתם כרטיס? מראים ברקוד</button>
  ${f.tickets || v.grand ? `<section class="box soft row grandkid">${ic('cup')}<div class="grow"><h3>${f.tickets ? `יש לכם ${plural(f.tickets, 'כרטיס אחד', 'כרטיסים')} להגרלה הגדולה` : 'ההגרלה הגדולה מתקרבת'}</h3><p class="sm">${withT.length ? withT.map(k => `${esc(short(k, ks))}: ${k.tickets}`).join(', ') + '. ' : ''}${v.grand ? `מגרילים ב${hd(v.grand.date)}. ` : ''}כל כרטיסייה מלאה נותנת עוד כרטיס.</p></div></section>` : ''}
  ${shelf(ks)}
  ${fold('fam', 'star', 'ביחד עד היום', `${slips(f.all)}${f.wins ? ', ' + plural(f.wins, 'זכייה אחת', 'זכיות') : ''}`, `${kpis([[f.nights, 'ערבים שלמדנו'], [f.all, 'פתקים של כולם'], [f.wins, 'זכיות']])}${wins.length ? `<h3>הזכיות האחרונות</h3><div class="list">${wins.map(([d, k, t, p]) => `<div class="li">${ic(t === 'בהגרלה' ? 'cup' : 'star')}<span class="grow">${esc(short(k, ks))}, ${t}${p ? ': ' + esc(p) : ''}<br><span class="sm mut">${heb(d)} ${greg(d)}</span></span></div>`).join('')}</div>` : ''}`)}
  ${crew(famBooks(ks)[0])}${iluy()}
  <button class="btn" data-a="addCard">${ic('plus')}חיבור כרטיס של ילד נוסף</button></div>`;
}
ACT.showAll = () => { const ks = famKids(); openSheet({ title: 'הברקודים של כולם', html: () => `<p class="mut">מראים את המסך למי שסורק, ילד אחרי ילד.</p><div class="famqr">${ks.map(k => `<div><b>${esc(short(k, ks))}</b>${kidQR(k.card)}<span class="num">${esc(k.card)}</span></div>`).join('')}</div>` }); };

VIEWS.family = () => {
  if (App.claim) return claimView();
  const v = App.view, ks = famKids(), k = ks.find(x => x.id === App.ui.fk) || (ks.length === 1 ? ks[0] : null); if (!k && ks.length) return famView(v, ks);
  if (!k) return `<div class="band"><h1>משפחת ${esc(v.family.name)}</h1></div><div class="main"><p>עוד לא חיברתם כרטיס.</p><button class="btn p big" data-a="addCard">${ic('plus')}חיבור כרטיס</button></div>`;
  const ev = N('every'), last = v.sessions[0], was = last && k.history.find(h => h.id === last.id && h.here), L = level(k.all), active = k.books.filter(b => b.status === 'active' && !b.plan), study = k.books.filter(b => b.status === 'active' && b.plan);
  const near = study.map(b => Study.state(k, b)).find(z => z.left && Core.road(z.done, z.p.refs.length).step === 5);
  const hi = near ? ['הסיום כבר קרוב!', `${leftTxt(near.left)} עד היעד`] : was ? [last.status === 'open' ? 'ראינו אותך הערב!' : 'שמחנו שבאת!', k.streak >= 3 ? `כבר ${k.streak} מפגשים ברצף. כל הכבוד!` : last.count > 4 ? `למדתם יחד ${last.count} ילדים` : 'כל מפגש נספר'] : k.all ? ['מחכים לך!', v.next && !S('when') ? `ניפגש ב${day(v.next.date)}, ${heb(v.next.date)} (${dm(v.next.date)})` : S('when') || 'הפתק הבא מחכה לך במפגש הקרוב'] : ['כיף שבאת!', 'הפתק הראשון מחכה לך במפגש הקרוב'];
  const prev = LS.get('seen:' + k.id); if (prev !== k.total) { LS.set('seen:' + k.id, k.total); if (k.total > (prev || 0)) setTimeout(() => { if (App.role === 'family') confetti(); }, 350); }
  return `<div class="band kidband">${famTop()}${famTabs(ks, k.id)}
  <h1>${esc(k.first)}, ${hi[0]}</h1><p class="lead">${esc(hi[1])}</p>${punch(k, ev, { under: 'var(--blue)', fresh: 1 })}</div>
  <div class="main kidmain">${msgBox(v.messages[0])}
  ${study.map(b => studyBox(k, b)).join('')}
  ${nextBox(k)}
  ${k.pending ? `<section class="box soft row oldpaper">${ic('card')}<div class="grow"><h3>מביאים את הכרטיסייה הישנה</h3><p class="sm">נותנים אותה לאחראי במפגש, והחתימות שעליה יתווספו לכאן.</p></div></section>` : ''}
  <section class="pzbox ${k.owed ? 'yes' : ''}"><div class="slice">${SLICE}</div><div class="grow">${k.owed ? `<h2>מגיעה לך ${esc(S('reward'))}!</h2><p>${k.owed > 1 ? `מחכות לך ${k.owed}. ` : ''}אומרים לאחראי במפגש ומקבלים.</p>` : `<h2>${k.pending ? 'סופרים גם את הנייר' : `עוד ${slips(k.toNext)} ל${esc(S('reward'))}`}</h2><p>כל ${ev} פתקים מקבלים ${esc(S('reward'))}.</p>`}${k.given ? `<p class="sm">כבר קיבלת ${k.given === 1 ? 'פעם אחת' : k.given + ' פעמים'}${k.pizzas.length ? ', לאחרונה ב-' + dm(k.pizzas.map(p => p.ts).sort().at(-1)) : ''}.</p>` : ''}</div></section>
  <button class="btn y big full" data-a="showCard" data-v="${esc(k.id)}">${ic('scan')}שכחת את הכרטיס? מראים את הברקוד</button>
  ${k.tickets || v.grand ? `<section class="box soft row grandkid">${ic('cup')}<div class="grow"><h3>${k.tickets ? `יש לך ${plural(k.tickets, 'כרטיס אחד', 'כרטיסים')} להגרלה הגדולה!` : 'ההגרלה הגדולה מתקרבת'}</h3><p class="sm">${v.grand ? `מגרילים ב${hd(v.grand.date)}. ` : ''}כל כרטיסייה מלאה נותנת עוד כרטיס.</p></div></section>` : ''}
  ${active.map(b => `<div class="box col"><h3>לומדים עכשיו: ${esc(b.name)}</h3><div class="track"><i style="width:${Math.min(100, b.sessions ? 100 * b.attended / b.sessions : 0)}%"></i></div><p>היית ב-${b.attended} מתוך ${b.sessions} מפגשים${b.siyum ? `. חוגגים סיום ב${hd(b.siyum)}` : ''}</p></div>`).join('')}
  ${shelf([k])}
  ${fold('kid', 'star', 'ההישגים שלך', `${slips(k.all)}, דרגה: ${esc(L.name)}`, `${kpis([[k.all, 'פתקים בסך הכול'], [k.given + (k.all - k.total) / ev, 'כרטיסיות עם ' + S('reward')], [k.wins, 'זכיות בהגרלה']])}
  <section class="lvl l${L.i}"><div class="fl">${FLAME}</div><div class="grow"><p class="sm">הדרגה שלך</p><h2>${esc(L.name)}</h2>${L.next ? `<div class="track"><i style="width:${100 * (k.all - L.from) / (L.next[0] - L.from)}%"></i></div><p class="sm">עוד ${slips(L.next[0] - k.all)} לדרגה הבאה: ${esc(L.next[1])}</p>` : '<p class="sm">הדרגה הכי גבוהה שיש!</p>'}</div></section>
  <div class="badges">${BADGES(k).map(([i, t, on]) => `<div class="${on ? 'on' : ''}"><span>${ic(on ? i : 'lock')}</span>${esc(t)}</div>`).join('')}</div>
  <h3>הפתקים שאספת</h3>${k.stamps.length ? `<div class="stamps">${k.history.filter(h => h.here).slice(0, App.ui.fh ? 1e3 : 10).map(h => `<span title="${esc(h.topic)}">${dm(h.date)}</span>`).join('')}</div>${k.stamps.length > 10 && !App.ui.fh ? '<button class="btn s more" data-a="set" data-k="fh" data-v="1">לכל הפתקים</button>' : ''}` : '<p class="mut">במפגש הראשון מקבלים את הפתק הראשון.</p>'}${wonTxt('star', 'זכית בהגרלה הגדולה', k.grand_prizes)}${wonTxt('cup', 'זכית בהגרלה', k.prizes)}`)}
  ${crew(study[0])}${iluy()}${ks.length === 1 ? `<button class="btn" data-a="addCard">${ic('plus')}לומדים עם עוד ילד? מחברים גם את הכרטיס שלו</button>` : ''}</div>`;
};
ACT.showCard = d => { const k = App.view.kids.find(x => x.id === d.v); openSheet({ title: kidNo(k), html: () => `<div style="background:#fff;border-radius:20px;padding:16px;text-align:center;color:#161b3d"><div style="max-width:300px;margin:auto">${kidQR(k.card)}</div><div class="num" style="font-size:72px;line-height:1;color:#2446e8">${esc(k.card)}</div></div><p class="mut">מראים את המסך למי שסורק.</p>` }); };

/* ---------- תפריט ההורים ---------- */
ACT.fMsgs = () => { const l = App.view.messages; if (l[0]) LS.set('msg', l[0].id); openSheet({ title: 'הודעות', html: () => l.length ? `<div class="col">${l.map(m => `<div class="box"><div class="row"><b class="grow">${esc(m.title)}</b><span class="sm mut">${dm(m.ts)}</span></div>${m.body ? `<p>${esc(m.body)}</p>` : ''}</div>`).join('')}</div>` : '<p class="mut">עוד לא נשלחו הודעות.</p>' }); render(1); };
ACT.fMore = () => openSheet({ title: 'להורים', html: () => { const v = App.view, on = v.topics.find(t => t.id === LS.get('push')); return `<div class="list"><button class="li" data-a="fPush">${ic('bell')}<span class="t grow">התראות לטלפון</span><span class="tag ${on ? 'y' : ''}">${on ? 'פועלות' : 'כבויות'}</span></button><button class="li" data-a="fMsgs">${ic('list')}<span class="t">הודעות קודמות</span></button>${Pwa.can() ? `<button class="li" data-a="install">${ic('down')}<span class="t">התקנה כאפליקציה בטלפון</span></button>` : ''}
  ${v.kids.map(k => `<button class="li" data-a="fName" data-v="${esc(k.id)}">${ic('edit')}<span class="t">השם של ${esc(kidNo(k))}</span></button>`).join('')}<button class="li" data-a="fMail">${ic('lock')}<span class="t grow">מייל לשחזור הכניסה</span><span class="tag ${v.family.email ? 'y' : ''}">${v.family.email ? 'רשום' : 'לא חובה'}</span></button><button class="li" data-a="fKeep">${ic('list')}<span class="t">מה אנחנו שומרים</span></button><button class="li" data-a="addCard">${ic('plus')}<span class="t">חיבור כרטיס נוסף, או במקום כרטיס שאבד</span></button><button class="li" data-a="copy" data-v="${esc(DEMO ? 'https://example.com' : famLink({ token: App.key }))}">${ic('link')}<span class="t grow">העתקת הקישור האישי להורה השני</span></button></div>
  <p class="sm mut">מי שיש לו את הקישור האישי רואה את הילדים שלכם, אז לא מעבירים אותו לקבוצות.${S('manager_phone') ? ` שאלה או טעות? <a target="_blank" rel="noopener" href="${esc(wa(S('manager_phone'), ''))}">כותבים ל${esc(S('manager') || 'אחראי')}</a>.` : ''}</p>`; } });
ACT.fKeep = () => openSheet({ title: 'מה אנחנו שומרים', html: keepInfo });
ACT.fName = d => { const k = App.view.kids.find(x => x.id === d.v); closeSheet(true); openSheet({ title: 'השם', html: () => `<form class="col" data-f="fName"><input type="hidden" name="id" value="${esc(k.id)}"><div class="two"><label class="f">שם פרטי<input name="first" value="${esc(k.first)}" required maxlength="40"></label><label class="f">שם משפחה<input name="last" value="${esc(k.last)}" required maxlength="40"></label></div><button class="btn p" type="submit">שמירה</button></form>` }); };
FORM.fName = async o => { if (await send('child.rename', o)) { closeSheet(true); render(1); toast('נשמר'); } };

ACT.fMail = () => { closeSheet(true); openSheet({ title: 'מייל לשחזור הכניסה', html: () => `<form class="col" data-f="fMail"><p>אם הטלפון יוחלף או שהקישור יאבד, נשלח קישור חדש למייל הזה. לא נשלח אליו שום דבר אחר.</p><input name="email" type="email" dir="ltr" aria-label="מייל" autocomplete="email" value="${esc(App.view.family.email)}"><button class="btn p" type="submit">שמירה</button></form>` }); };
FORM.fMail = async o => { if (await send('family.email', o)) { closeSheet(true); render(1); toast('נשמר'); } };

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
    sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
    const r = await send('push.on', { endpoint: sub.endpoint, topics }); if (r) { LS.set('push', r.id); closeSheet(true); render(1); toast('ההתראות פועלות'); }
  } catch { toast('ההפעלה לא הצליחה. מנסים שוב', { err: 1 }); }
};
ACT.pushOff = async () => { if (await send('push.off', { id: LS.get('push') })) { LS.del('push'); try { (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); } catch { } closeSheet(true); toast('ההתראות כבויות'); } };

/* ---------- כניסה וחיבור כרטיס ---------- */
ACT.addCard = () => { closeSheet(true); App.claim = {}; App.ui.cs = ''; App.scrollTop = true; render(1); };
ACT.claimX = () => { App.claim = null; App.ui.cs = ''; if (App.role === 'family') { if (!DEMO) history.replaceState(null, '', location.pathname); } render(1); };
ACT.claimStep = d => { App.ui.cs = d.v; App.ui.crec = 0; App.ui.cerr = ''; App.scrollTop = true; render(1); };
ACT.claimNew = () => { App.claim = {}; ACT.claimStep({ v: 'login' }); };
const claimErr = () => App.ui.cerr ? `<div class="box cerr" role="alert"><b>${esc(App.ui.cerr)}</b><p>הקוד הוא 6 אותיות וספרות באנגלית, והוא מודפס על הספח של אותו כרטיס.${App.role === 'family' ? '' : ' <b>פעם ראשונה שלכם כאן?</b> מתקנים את הפרטים ולוחצים שוב. אם הם נכונים, נעביר אתכם ישר להרשמה.'}</p></div>` : '';
/* סריקת הספח מתוך האפליקציה. טעות כאן מחברת ילד למשפחה לא נכונה, ולכן: ריבוע קטן, רק ספח אחד בתוכו, אותה קריאה פעמיים, ואישור של המספר */
const StubCam = {
  stream: null, on: false,
  async open() {
    if (this.on) return; this.on = true; this.was = this.ft = ''; this.pick = null; const e = this.el = document.createElement('div'); e.className = 'scan stubcam'; e.innerHTML = `<div class="hd"><button class="x" data-a="stubClose" aria-label="סגירה">${ic('x')}</button><b>סריקת הספח</b><span style="width:44px"></span></div><div class="view"><video playsinline muted></video><div class="fr"></div></div><div class="ft"><div class="last" role="status"><span>מכוונים לברקוד הקטן שעל הספח, מתחת לכרטיס</span></div><button class="btn g" data-a="stubClose">כתיבת המספר והקוד במקום</button></div>`; document.body.append(e);
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); if (!this.on) return st.getTracks().forEach(t => t.stop()); this.stream = st;
      const v = $('video', e), tr = st.getVideoTracks()[0]; v.srcObject = st; await v.play(); if (tr.getCapabilities?.().focusMode?.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => { }); const read = await Scan.engine(1);
      const loop = this.loop = async () => { if (!this.on || this.pick) return; if (v.readyState > 1) try { if (this.got([...await read(v)])) return; } catch { } setTimeout(loop, 90); }; loop();
    } catch (x) { this.say(x.name === 'NotAllowedError' ? 'אין הרשאה למצלמה. מאשרים אותה בהגדרות הדפדפן, או כותבים את המספר והקוד' : 'המצלמה לא נפתחה. אפשר לכתוב את המספר והקוד'); }
  },
  say(t) { const l = this.on && $('.last', this.el); if (l && l.textContent !== t) { l.className = 'last bad'; l.textContent = t; } },
  got(l) {
    const sis = ED.other && l.some(x => Core.readCode(x).bad === 'sister'); if (sis) { this.was = ''; this.say(`זה של ${ED.other.name}. עוברים לשם בלחיצה למעלה`); return false; }
    const c = [...new Set(l.map(x => /#c=(\d{1,4}-[A-Za-z0-9]{6})$/.exec(String(x).trim())?.[1]).filter(Boolean))], x = l[0];
    if (c.length !== 1) { this.was = ''; if (c.length) this.say('רואים כמה ספחים. משאירים בריבוע רק את שלכם'); else if (x) this.say(Core.readCode(x).n ? 'זה הברקוד של הילד. סורקים את הברקוד הקטן שעל הספח' : 'הברקוד הזה לא מהספח שלנו'); return false; }
    if (this.was !== c[0]) { this.was = c[0]; return false; }
    const [card, code] = c[0].split('-'); this.pick = { card, code }; fx.ok(); $('video', this.el).pause(); this.tipless(); const f = $('.ft', this.el); this.ft = this.ft || f.innerHTML; f.innerHTML = `<div class="ask" role="status"><b class="num">${esc(card)}</b><p>זה המספר שכתוב על הכרטיס שלכם?</p></div><button class="btn y big" data-a="stubYes">כן, זה הכרטיס שלנו</button><button class="btn g" data-a="stubNo">לא, לסרוק שוב</button>`; return true;
  },
  tipless() { $('.tip', this.el)?.remove(); },
  again() { this.was = ''; this.pick = null; $('.ft', this.el).innerHTML = this.ft; $('video', this.el).play(); this.loop(); },
  close() { this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.el?.remove(); }
};
ACT.stubYes = () => { const p = StubCam.pick; StubCam.close(); FORM.cfind(p); }; ACT.stubNo = () => StubCam.again(); ACT.stubCam = () => StubCam.open(); ACT.stubClose = () => StubCam.close();
const camBtn = () => `<button class="btn y big" data-a="stubCam">${ic('scan')}סריקת הספח במצלמה</button><p class="orline">או כותבים ביד</p>`;
function claimView() {
  const c = App.claim || {}, s = App.ui.cs || '', fam_ = App.role === 'family', kids = fam_ ? App.view.kids : [];
  const num = `<div class="two"><label class="f">מספר הכרטיס<input name="card" id="c_n" inputmode="numeric" required value="${esc(c.card)}"></label><label class="f">קוד מהספח<input name="code" id="c_c" required maxlength="9" class="code" autocomplete="off" autocapitalize="characters" value="${esc(c.code)}"></label></div>`;
  const B = (h, p) => `<div class="band kidband"><div class="top">${fam_ ? `<span>${esc(S('program'))}</span>` : swBar() || `<span>${esc(S('program'))}</span>`}${fam_ ? `<button class="btn g s" data-a="claimX">${ic('back')}חזרה</button>` : ''}</div><h1>${h}</h1><p class="lead">${p}</p></div>`;
  if (s === 'form') return B(c.stamps ? `כבר יש כאן ${slips(c.stamps)}!` : `כרטיס ${esc(c.card)} מוכן`, (c.stamps ? `כרטיס ${esc(c.card)}. ` : '') + (c.first ? `זה הכרטיס של ${esc(c.first)}. בודקים שהשם נכון, וזהו` : 'כותבים את שם הילד, וזהו')) + `<div class="main">${c.pending ? '<p class="box soft">החתימות מהכרטיסייה הישנה יתווספו אחרי שמוסרים אותה לאחראי במפגש.</p>' : ''}<form class="col" data-f="claim">
    ${kids.length ? `<label class="f">של מי הכרטיס?<select name="child_id" data-c="cwho" id="c_w"><option value="">ילד נוסף</option>${kids.map(k => `<option value="${esc(k.id)}" ${App.ui.cw === k.id ? 'selected' : ''}>${esc(Core.kidName(k))}, במקום כרטיס ${esc(k.card)} שאבד</option>`).join('')}</select></label>` : ''}
    ${App.ui.cw && kids.length ? '<p>כל הפתקים הקודמים נשמרים ועוברים לכרטיס החדש.</p>' : `<div class="two"><label class="f">שם פרטי של הילד<input name="first" id="c_f" required maxlength="40" autocomplete="off" value="${esc(c.first)}"></label><label class="f">שם משפחה<input name="last" id="c_l" required maxlength="40" autocomplete="family-name" value="${esc(c.last || (fam_ ? App.view.family.name : ''))}"></label></div>`}
    ${App.ui.cw && kids.length ? '' : `<details class="more"><summary style="min-height:44px;cursor:pointer">כיתה, בן או בת. לא חובה</summary><div class="two"><label class="f">כיתה<select name="grade">${gradeOpts('', 'לא לכתוב')}</select></label>${sexPick(c.girl ? 'f' : '')}</div></details>`}
    ${fam_ ? '' : `<details ${c.phone ? 'open' : ''}><summary style="min-height:44px;cursor:pointer">טלפון או מייל, לא חובה</summary><div class="col"><p class="sm mut">רק כדי שנוכל להחזיר לכם את הכניסה אם תאבד.</p><label class="f">טלפון<input name="phone1" id="c_p" type="tel" autocomplete="tel" value="${esc(c.phone)}"></label><label class="f">מייל<input name="email" id="c_m" type="email" dir="ltr" autocomplete="email"></label></div></details><label class="ck"><input type="checkbox" name="consent" value="1" id="c_ok" required><span>${consent()}</span></label><button type="button" class="btn s" data-a="fKeep">מה בדיוק נשמר?</button>`}
    <button class="btn p big" type="submit">חיבור כרטיס ${esc(c.card)}</button></form></div>`;
  if (s === 'first') return B('זו הפעם הראשונה שלכם כאן?', c.first ? `המספר והקוד נכונים. כרטיס ${esc(c.card)} הוא של ${esc(c.first)}, ועוד אף הורה לא נרשם איתו` : `המספר והקוד נכונים, אבל עוד לא נרשמתם עם כרטיס ${esc(c.card)}`) + `<div class="main"><button class="btn p big" data-a="claimStep" data-v="form">כן, להירשם עכשיו</button><p class="sm mut">לא צריך להקליד שוב. ${c.first ? 'נשאר רק לאשר את השם' : 'נשאר רק לכתוב את שם הילד'}.</p><button class="btn" data-a="claimStep" data-v="was">לא, כבר נרשמתי</button></div>`;
  if (s === 'was') return B('כנראה נרשמתם עם כרטיס אחר', `כרטיס ${esc(c.card)} עוד לא מחובר לאף משפחה`) + `<div class="main"><p>זה קורה כשהילד קיבל כרטיס חדש במקום כרטיס שאבד, או כשיש לכם עוד ילד. נכנסים עם הכרטיס שכבר חיברתם, ומוסיפים את הכרטיס הזה מתוך האפליקציה, ב״להורים״.</p><button class="btn p big" data-a="claimNew">כניסה עם הכרטיס הקודם</button><button class="btn" data-a="claimStep" data-v="lost">אין לי את הקוד שלו</button><button class="btn" data-a="claimStep" data-v="form">בכל זאת להירשם עם כרטיס ${esc(c.card)}</button></div>`;
  if (s === 'login') return B('כניסה לכרטיס שכבר חובר', 'צריך את המספר ואת הקוד שעל הספח') + `<div class="main">${claimErr()}${camBtn()}${App.ui.cknown ? '<p class="box soft">הטלפון הזה כבר רשום. נכנסים עם כרטיס שכבר חיברתם, ואז מוסיפים את הכרטיס החדש מתוך האפליקציה.</p>' : ''}<form class="col" data-f="clogin">${num}<label class="f">טלפון, רק אם רשמתם אותו בחיבור<input name="phone" id="c_t" type="tel" autocomplete="tel" value="${esc(c.phone)}"></label><button class="btn p big" type="submit">כניסה</button></form><button class="btn" data-a="claimStep" data-v="lost">איבדתי את הקוד</button><button class="btn" data-a="claimStep" data-v="">כרטיס חדש, עוד לא חיברתי</button></div>`;
  if (s === 'lost') return B('איבדתם את הקוד?', 'אם רשמתם טלפון, כותבים אותו ומקבלים קישור חדש') + `<div class="main">${App.ui.crec ? '<div class="box soft"><b>קיבלנו.</b> אם הטלפון רשום: מי שנתן מייל יקבל אליו קישור בדקות הקרובות, ומי שלא, יקבל אותו מהאחראי בווטסאפ. כדאי לבדוק גם בספאם.</div>' : `<form class="col" data-f="crec"><label class="f">הטלפון שנרשם<input name="phone" id="c_r" type="tel" required autocomplete="tel"></label><button class="btn p big" type="submit">שליחת קישור</button></form>`}<button class="btn" data-a="claimStep" data-v="">חזרה</button><p class="sm mut">לא רשמתם טלפון, או שאיבדתם את הספח? האחראי מראה ברקוד מהטלפון שלו, ואתם סורקים.</p></div>`;
  return B(fam_ ? 'חיבור כרטיס' : 'כמה פתקים כבר אספת?', 'סורקים את הספח שקיבלתם עם הכרטיס') + `<div class="main">${fam_ ? '' : swNew()}${claimErr()}${camBtn()}<form class="col" data-f="cfind">${num}<button class="btn p big" type="submit">המשך</button></form>${fam_ ? '' : `<button class="btn" data-a="claimStep" data-v="login">כבר חיברתי את הכרטיס, כניסה</button><button class="btn" data-a="claimStep" data-v="lost">איבדתי את הקוד</button>${S('join_open') === '1' ? `<button class="btn" data-a="regStep">אין עדיין כרטיס? הרשמה מראש</button>` : ''}`}<p class="sm mut">הקוד הסודי נמצא רק על הספח שלכם. בלעדיו אי אפשר לראות את הילד, גם אם יודעים את המספר.</p></div>`;
}
INP.cwho = v => { App.ui.cw = v; render(1); };
/* בקשה אחת שמבחינה בין שלושה מצבים: מחובר, נכון ועוד לא חובר, או שגוי. מי שאין לו קוד נכון מקבל תמיד אותה תשובה */
async function claimAsk(o, f, login) {
  const c = App.claim = { card: String(o.card || '').trim(), code: String(o.code || '').trim(), phone: String(o.phone || '').trim() }, fam_ = App.role === 'family', b = f?.querySelector?.('[type=submit]'), was = b?.textContent; if (b) { b.disabled = true; b.textContent = 'בודקים...'; }
  const back = m => { if (b?.isConnected) { b.disabled = false; b.textContent = was; } toast(m, { err: 1 }); }; let r;
  try { r = await post({ key: App.key, actions: fam_ ? [] : [{ id: uid(), type: 'card.login', data: c, ts: new Date().toISOString(), day: today() }], claim: { card: c.card, code: c.code } }); } catch { return back('אין קליטה. מנסים שוב'); }
  if (!r.ok) return back(r.message); const q = r.view.claim, l = r.results?.[0]; App.scrollTop = true; App.ui.cerr = '';
  if (l?.ok) { fx.ok(); return enter(l.out.token); }
  if (q.ok) { Object.assign(c, { stamps: q.stamps, pending: q.pending, first: q.first || '', last: q.last || '', girl: q.girl }); App.ui.cs = login ? 'first' : 'form'; fx.ok(); return render(1); }
  fx.bad(); App.ui.cerr = fam_ ? 'המספר והקוד לא מתאימים, או שהכרטיס כבר מחובר' : login || c.phone ? 'המספר, הקוד או הטלפון לא מתאימים' : 'המספר והקוד לא מתאימים, או שנרשם גם טלפון'; if (!fam_) App.ui.cs = 'login'; render(1);
}
FORM.cfind = (o, f) => claimAsk(o, f, 0); FORM.clogin = (o, f) => claimAsk(o, f, 1);
function enter(token) { App.claim = null; App.ui = {}; if (DEMO) { Demo.keys.family = token; return ACT.demoRole({ v: 'family' }); } LS.set('key', token); history.replaceState(null, '', location.pathname + '#k=' + token); boot(); }
FORM.claim = async o => {
  const r = await send('card.claim', { card: App.claim.card, code: App.claim.code, first: o.first, last: o.last, child_id: o.child_id || '', ...(o.grade ? { grade: o.grade } : {}), ...(o.sex ? { sex: o.sex } : {}), ...(App.role === 'family' ? {} : { family: { name: o.last, phone1: o.phone1, email: o.email }, consent: o.consent === '1' }) }); if (!r) return;
  if (r.known) { App.ui.cs = 'login'; App.ui.cknown = 1; App.claim = {}; return render(1); }
  fx.win(); const said = `כרטיס ${App.claim.card} חובר ל${o.child_id ? App.view.kids.find(k => k.id === o.child_id)?.first || 'ילד' : o.first}`; setTimeout(() => toast(said), 900); if (r.token) return enter(r.token); App.claim = null; App.ui = { fk: r.child_id }; if (!DEMO) history.replaceState(null, '', location.pathname); App.scrollTop = true; render(1);
};
FORM.crec = async o => { if (await send('family.recover', o)) { App.ui.crec = 1; render(1); } };

/* ---------- הרשמה מראש ---------- */
ACT.regStep = () => { App.ui.reg = 1; App.scrollTop = true; render(1); };
const jKid = i => `<div class="row" data-kid><label class="f grow">שם פרטי של הילד<input name="k_first" id="j_f${i}" required maxlength="40"></label>${i ? '<button type="button" class="btn s r" data-a="jDel" style="align-self:end">הסרה</button>' : ''}</div>`;
VIEWS.public = () => !App.ui.reg ? claimView() : App.ui.joined ? `<div class="band"><h1>נרשמתם!</h1></div><div class="main"><p>האחראי יאשר ותקבלו קישור לדף האישי. במפגש הקרוב הילדים יקבלו כרטיס.</p><p class="mut">${esc(S('when'))}</p></div>`
  : `<div class="band">${swBar()}<h1>הרשמה ל${esc(S('program'))}</h1><p style="margin-top:6px">${esc(S('when'))}</p></div><div class="main">${S('join_open') !== '1' ? '<p>ההרשמה סגורה כרגע.</p>' : `<form class="col" data-f="join"><div class="two"><label class="f">שם משפחה<input name="name" id="j_name" required maxlength="40" autocomplete="family-name"></label><label class="f">טלפון, לקבלת הקישור<input name="phone1" id="j_ph1" type="tel" required autocomplete="tel"></label></div><div class="col" id="jk">${jKid(0)}</div><button type="button" class="btn" data-a="jAdd">${ic('plus')}עוד ילד</button><label class="ck"><input type="checkbox" name="consent" id="j_c" value="1" required><span>${consent()}</span></label><button type="button" class="btn s" data-a="fKeep">מה בדיוק נשמר?</button><button class="btn p big" type="submit">הרשמה</button></form>`}</div>`;
let jn = 0; ACT.jAdd = () => $('#jk').insertAdjacentHTML('beforeend', jKid(++jn)); ACT.jDel = (d, el) => el.closest('[data-kid]').remove();
FORM.join = async (o, f) => { const kids = [...f.querySelectorAll('[data-kid]')].map(r => ({ first: $('[name=k_first]', r).value })); if (await send('request.create', { type: 'join', payload: { family: { name: o.name, phone1: o.phone1 }, kids, consent: o.consent === '1' } })) { App.ui.joined = 1; render(1); scrollTo(0, 0); } };
