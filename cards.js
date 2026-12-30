/* cards.js — כרטיסים לבית דפוס. 002 FR-220 עד FR-223. כל המידות במילימטרים.
   אותו ציור יוצא לתצוגה על המסך (SVG) ולקובץ שנשלח לבית הדפוס (PDF), ולכן מה שרואים הוא מה שמודפס. הטקסט יוצא כצורות, בלי פונטים בקובץ */
'use strict';
const Press = {
  /* גודל ארנק: ISO 7810 ID-1, כמו כרטיס אשראי. הכרטיסים צמודים, וכל חיתוך הוא קו ישר אחד לרוחב הדף */
  ONE: [85.6, 54], GRID: { 10: { w: 85.6, h: 54, cols: 2, rows: 5, t: 'גודל ארנק' }, 18: { w: 64, h: 46, cols: 3, rows: 6, t: 'בינוני' }, 24: { w: 64, h: 34, cols: 3, rows: 8, t: 'קטן' } },
  BLUE: '#2446e8', INK: '#161b3d', K: '#000000', DIG: .55,
  /* סדר התווים כמו שרואים אותם משמאל לימין. מספרים ולועזית נשארים בכיוון שלהם */
  visual(s) { return (String(s).replace(/[\u0591-\u05c7]/g, '').match(/[A-Za-z0-9]+(?:[.,:\/-][A-Za-z0-9]+)*|[^A-Za-z0-9]/g) || []).reverse().map(r => r === '(' ? ')' : r === ')' ? '(' : r).join('').split('').filter(c => GLYPHS[c]); },
  width: (s, em) => Press.visual(s).reduce((n, c) => n + GLYPHS[c][0], 0) * em / 1000,
  /* x הוא הקצה הימני. טקסט ארוך מ-max קטן עד שהוא נכנס */
  text(out, s, x, y, em, color, max = 0, mid = 0) { const w = Press.width(s, em), k = max && w > max ? em * max / w : em; let p = mid ? x - w * k / em / 2 : x - w * k / em; for (const c of Press.visual(s)) { if (GLYPHS[c][1]) out.push({ g: c, x: p, y, s: k / 1000, c: color }); p += GLYPHS[c][0] * k / 1000; } },
  qr(out, n, x, y, size) { const q = qrcode(1, 'H'); q.addData(Core.code(n), 'Numeric'); q.make(); const m = q.getModuleCount(), u = size / m, r = []; for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) if (q.isDark(b, a)) { let w = 1; while (a + w < m && q.isDark(b, a + w)) w++; r.push([x + a * u, y + b * u, w * u, u]); a += w; } out.push({ r, c: Press.K }); },
  /* שם ארוך יורד לשורה שנייה */
  name(out, s, x, y, em, max, color) { const w = s.split(' '), at = w.length > 1 && Press.width(s, em) > max ? Math.ceil(w.length / 2) : 0, L = at ? [w.slice(0, at).join(' '), w.slice(at).join(' ')] : [s]; L.forEach((t, i) => Press.text(out, t, x, y + i * em * .95, em, color, max)); },
  card(out, c, x, y, w, h, o) {
    const pad = h > 50 ? 4.5 : 3, q = Math.min(h - 2 * pad - 2, w / 2 - pad), gap = 3.5, r = x + w - pad, tw = w - 2 * pad - q - gap - 1, ink = o.bw ? Press.K : Press.INK, em = Math.min((h - 2 * pad) * .24 / Press.DIG, tw / 1.9), sm = h > 40 ? 3.1 : 2.6, foot = y + h - pad - .8, /* הספרות לא באותו גובה: 6 ו-8 עולות, 4 ו-7 יורדות */ top = y + pad + em * .69, low = top + em * .15;
    Press.qr(out, c.n, x + pad + 1, y + (h - q) / 2, q); Press.text(out, c.n, r, top, em, o.bw ? Press.K : Press.BLUE, tw);
    if (c.name) Press.name(out, c.name, r, low + (foot - sm - low) * .5, h > 40 ? 5.4 : 4.6, tw, ink); else { Press.text(out, 'שם הילד', r, low + sm + .2, sm, ink, tw); out.push({ r: [[r - tw, foot - sm - 1.6, tw, .25]], c: ink }); }
    Press.text(out, o.trial ? 'כרטיס ניסוי' : S('program'), r, foot, sm, ink, tw);
  },
  /* דף אחרי דף, לפי הסדר, כדי שאפשר יהיה להדפיס בשלבים. FR-222 */
  a4(list, per, o) {
    const g = Press.GRID[per], x0 = (210 - g.cols * g.w) / 2, y0 = (297 - g.rows * g.h) / 2, pages = chunk(list, per);
    return pages.map((p, i) => {
      const out = [], mark = (x, y, w, h) => out.push({ r: [[x, y, w, h]], c: Press.K }); p.forEach((c, k) => Press.card(out, c, 210 - x0 - (k % g.cols + 1) * g.w, y0 + (k / g.cols | 0) * g.h, g.w, g.h, o));
      for (let a = 0; a <= g.cols; a++) for (const y of [y0 - 6, 297 - y0 + 2]) mark(x0 + a * g.w - .05, y, .1, 4); for (let b = 0; b <= g.rows; b++) for (const x of [x0 - 6, 210 - x0 + 2]) mark(x, y0 + b * g.h - .05, 4, .1);
      Press.text(out, `דף ${i + 1} מתוך ${pages.length}, כרטיסים ${p[0].n} עד ${p.at(-1).n}. גודל אמיתי, 100 אחוז`, 210 - x0 - g.w / 2, 297 - y0 + 5, 2.4, Press.K, g.w - 4, 1); return { w: 210, h: 297, out };
    });
  },
  one: (list, o) => list.map(c => { const out = [], [w, h] = Press.ONE; Press.card(out, c, 0, 0, w, h, o); return { w, h, out }; }),
  /* ---------- מסך ---------- */
  defs: () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(GLYPHS).filter(([, g]) => g[1]).map(([c, g]) => `<path id="gl${c.charCodeAt(0)}" d="${g[1]}"/>`).join('')}</defs></svg>`,
  svg: p => { const f = v => +v.toFixed(3); return `<svg viewBox="0 0 ${p.w} ${p.h}" style="display:block;width:${p.w}mm;height:${p.h}mm" aria-hidden="true">${p.out.map(e => e.g ? `<use href="#gl${e.g.charCodeAt(0)}" fill="${e.c}" transform="translate(${f(e.x)} ${f(e.y)}) scale(${e.s.toFixed(6)} ${(-e.s).toFixed(6)})"/>` : `<path fill="${e.c}"${e.r.length > 9 ? ' shape-rendering="crispEdges"' : ''} d="${e.r.map(([x, y, w, h]) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`).join('')}"/>`).join('')}</svg>`; },
  /* ---------- קובץ ---------- */
  /* שחור הוא דיו שחור בלבד, כדי שהברקוד יישאר חד גם אם הצבעים זזים בדפוס */
  cmyk(hex) { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), k = 1 - Math.max(r, g, b); return (k === 1 ? [0, 0, 0, 1] : [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k]).map(v => v.toFixed(2)).join(' ') + ' k'; },
  async pdf(pages, title) {
    const enc = new TextEncoder(), parts = [], at = []; let len = 0; const put = v => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); len += b.length; }, obj = (n, head, body) => { at[n] = len; put(`${n} 0 obj\n`); if (body) { put(`<<${head}/Length ${body.length}>>\nstream\n`); put(body); put('\nendstream'); } else put(head); put('\nendobj\n'); };
    const zip = async s => { const b = enc.encode(s); if (typeof CompressionStream === 'undefined') return ['', b]; return ['/Filter/FlateDecode', new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())]; };
    const f = v => +v.toFixed(4), MM = 72 / 25.4, used = [...new Set(pages.flatMap(p => p.out.filter(e => e.g).map(e => e.g)))], gid = Object.fromEntries(used.map((c, i) => [c, 4 + i])), first = 4 + used.length, hex = [...title].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    put('%PDF-1.6\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10])); obj(1, '<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>'); obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => first + i * 2 + ' 0 R').join(' ')}]>>`); obj(3, `<</Title<FEFF${hex}>>>`);
    for (const c of used) { const [flt, b] = await zip(GLYPHS[c][1].replace(/([MLCZ])([^MLCZ]*)/g, (_, o, a) => o === 'Z' ? 'h ' : a.trim() + ' ' + o.toLowerCase() + ' ') + 'f'); obj(gid[c], `/Type/XObject/Subtype/Form/BBox[-200 -400 1400 1200]${flt}`, b); }
    for (const [i, p] of pages.entries()) {
      let col = ''; const s = p.out.map(e => { const k = Press.cmyk(e.c), set = k === col ? '' : k + '\n'; col = k; return set + (e.g ? `q ${e.s.toFixed(6)} 0 0 ${(-e.s).toFixed(6)} ${f(e.x)} ${f(e.y)} cm /g${gid[e.g]} Do Q` : e.r.map(r => r.map(f).join(' ') + ' re').join('\n') + ' f'); }).join('\n'), [flt, b] = await zip(`${f(MM)} 0 0 ${f(-MM)} 0 ${f(p.h * MM)} cm\n${s}`), box = `[0 0 ${f(p.w * MM)} ${f(p.h * MM)}]`;
      obj(first + i * 2, `<</Type/Page/Parent 2 0 R/MediaBox${box}/TrimBox${box}/Resources<</XObject<<${used.map(c => `/g${gid[c]} ${gid[c]} 0 R`).join('')}>>>>/Contents ${first + i * 2 + 1} 0 R>>`); obj(first + i * 2 + 1, flt, b);
    }
    const n = first + pages.length * 2, x = len; put(`xref\n0 ${n}\n0000000000 65535 f \n${Array.from({ length: n - 1 }, (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${n}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF\n`); return new Blob(parts, { type: 'application/pdf' });
  }
};
