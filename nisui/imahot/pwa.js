/* pwa.js — התקנה כאפליקציה והתראות. משותף לאפליקציית ההורים ולאפליקציית הניהול */
'use strict';
const Pwa = {
  ev: null, ios: /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  installed: () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true,
  can() { return !HOSTED && !this.installed() && (DEMO || this.ios || !!this.ev); },
  push: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!S('push_pub'),
  steps: () => `<ol class="steps"><li>לוחצים על כפתור השיתוף בתחתית ספארי</li><li>בוחרים ״הוספה למסך הבית״</li><li>פותחים את האפליקציה מהאייקון החדש</li></ol><p class="sm mut">אם היא מבקשת להתחבר שוב, מבקשים ממי שכבר מחובר: ״להורים״, ואז ״חיבור עוד טלפון״.</p>`,
  /* ל-service worker אין גישה ל-localStorage, ולכן המפתח נשמר גם כאן, במכשיר בלבד */
  keep(key) { try { const o = indexedDB.open(ED.id, 1); o.onupgradeneeded = () => o.result.createObjectStore('kv'); o.onsuccess = () => { const t = o.result.transaction('kv', 'readwrite').objectStore('kv'); t.put(key, 'key'); t.put(CONFIG.api, 'api'); }; } catch { } }
};
/* גרסה חדשה מגיעה לבד: עובד הרקע מוריד אותה, והדף נטען מחדש ברגע שקט. לא באמצע הקלדה, סריקה, הגרלה, חלון פתוח או שמירה */
Object.assign(Pwa, {
  quiet: TRIAL ? 4000 : 15000, tap: Date.now(), fresh: false, looked: Date.now(),
  swap() {
    if (!this.fresh || App.sheets.length || Scan.on || StubCam.on || CardCam.on || Raffle.on || Print.on || App.out.length || App.claim || App.ui.inv || App.ui.rg || busy || Object.keys(App.mk || {}).length || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    if (document.hidden || Date.now() - this.tap >= this.quiet) { this.fresh = false; location.reload(); }
  },
  /* אפליקציה מותקנת יכולה להישאר פתוחה ימים. בכל חזרה אליה בודקים אם יש גרסה, לכל היותר פעם בעשר דקות */
  async look() { if (Date.now() - this.looked < 6e5) return; this.looked = Date.now(); try { await (await navigator.serviceWorker.getRegistration())?.update(); } catch { } }
});
if ('serviceWorker' in navigator && !DEMO && !HOSTED) {
  /* בניסוי עובד הרקע שואל אם הדף יודע להתחלף לבד, כדי לא לרענן באמצע סריקה */ navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'new') { Pwa.fresh = true; e.ports[0]?.postMessage(1); } });
  const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) Pwa.fresh = true; });
  document.addEventListener('visibilitychange', () => { document.hidden ? Pwa.swap() : Pwa.look(); }); ['pointerdown', 'keydown'].forEach(e => document.addEventListener(e, () => { Pwa.tap = Date.now(); }, true)); setInterval(() => Pwa.swap(), 3000);
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); Pwa.ev = e; if (window.App && App.view) render(); });
addEventListener('appinstalled', () => { Pwa.ev = null; toast('האפליקציה הותקנה'); });
ACT.install = async () => { closeSheet(true); if (DEMO) return toast('בהדגמה אין התקנה'); if (Pwa.ev) { Pwa.ev.prompt(); await Pwa.ev.userChoice; Pwa.ev = null; return render(1); } openSheet({ title: 'התקנה באייפון', html: Pwa.steps }); };
