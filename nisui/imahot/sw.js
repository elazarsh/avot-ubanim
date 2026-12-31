/* שומר את האפליקציות במכשיר, כדי שייפתחו גם בלי קליטה, ומציג התראות. הנתונים עצמם לא נשמרים כאן */
const V = 'imnisui-7a327d06a2', F = ["books.js","core.js","ui.js","main.js","pwa.js","scan.js","glyphs.js","cards.js","print.js","label.js","admin.js","connect.js","family.js","win.js","study.js","news.js","style.css","vendor/suez-he.woff2","vendor/suez-la.woff2","vendor/rubik-he-400.woff2","vendor/rubik-la-400.woff2","vendor/rubik-he-500.woff2","vendor/rubik-la-500.woff2","vendor/rubik-he-600.woff2","vendor/rubik-la-600.woff2","fonts.css","horim-nisui-192.png","horim-nisui-512.png","nihul-nisui-192.png","nihul-nisui-512.png","badge.png","icon.png","config.js","vendor/qrcode.js","vendor/zxing.js","vendor/zxing_reader.wasm","./","horim/","nihul/","seed.js","trial.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(async k => { const old = k.filter(x => x.startsWith('imnisui-') && x !== V); await Promise.all(old.map(x => caches.delete(x))); await self.clients.claim(); if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) { const h = new MessageChannel(), ok = new Promise(f => { h.port1.onmessage = () => f(1); setTimeout(f, 1500); }); c.postMessage('new', [h.port2]); ok.then(y => y || c.navigate(c.url).catch(() => {})); } })));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.origin !== location.origin) return;
  if (['/nisui/', '/imahot/'].some(d => u.pathname.includes(d) && !self.registration.scope.includes(d))) return; /* סביבת הניסוי והמערכת השנייה מנהלות מטמון משלהן */
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(h => { const n = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; }); if (h) { n.catch(() => {}); return h; } return n; }));
});
const kv = () => new Promise(ok => { const o = indexedDB.open('imahot', 1); o.onupgradeneeded = () => o.result.createObjectStore('kv'); o.onerror = () => ok({}); o.onsuccess = () => { const s = o.result.transaction('kv').objectStore('kv'), a = s.get('key'), d = s.get('shown'), b = s.get('api'); b.onsuccess = () => ok({ key: a.result, api: b.result, shown: d.result }); b.onerror = () => ok({}); }; });
const kvPut = (k, v) => new Promise(ok => { const o = indexedDB.open('imahot', 1); o.onupgradeneeded = () => o.result.createObjectStore('kv'); o.onerror = () => ok(); o.onsuccess = () => { const t = o.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = t.onerror = () => ok(); }; });
self.addEventListener('push', e => e.waitUntil((async () => {
  let l = [], seen = []; try {
    const { key, api, shown } = await kv(), c = new AbortController(), p = await self.registration.pushManager.getSubscription(); seen = shown || []; setTimeout(() => c.abort(), 15000);
    const r = await (await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key, inbox: 1, sub: p ? p.endpoint : '' }), signal: c.signal })).json(); if (r.ok) l = r.messages;
  } catch { }
  const fresh = l.filter(m => !seen.includes(m.id)).reverse(), list = fresh.length ? fresh : [l[0] || null]; /* הדפדפן מחייב להציג משהו על כל התראה */
  for (const m of list) await self.registration.showNotification(m ? m.title : 'אמהות ובנות', { body: m ? m.body : 'יש הודעה חדשה', icon: 'horim-192.png', badge: 'badge.png', dir: 'rtl', lang: 'he', tag: m ? m.id : 'imahot' });
  if (fresh.length) await kvPut('shown', [...seen, ...fresh.map(m => m.id)].slice(-30));
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); const u = new URL('horim/', self.registration.scope).href; e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(w => { const x = w.find(c => c.url.startsWith(u)); return x ? x.focus() : self.clients.openWindow(u); })); });
