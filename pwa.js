/* pwa.js — התקנה כאפליקציה והתראות. משותף לאפליקציית ההורים ולאפליקציית הניהול */
'use strict';
const Pwa = {
  ev: null, ios: /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  installed: () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true,
  can() { return !HOSTED && !this.installed() && (DEMO || this.ios || !!this.ev); },
  push: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!S('push_pub'),
  steps: () => `<ol class="steps"><li>לוחצים על כפתור השיתוף בתחתית ספארי</li><li>בוחרים ״הוספה למסך הבית״</li><li>פותחים את האפליקציה מהאייקון החדש</li></ol><p class="sm mut">אם היא מבקשת להתחבר שוב, כותבים את מספר הכרטיס, הקוד והטלפון.</p>`,
  /* ל-service worker אין גישה ל-localStorage, ולכן המפתח נשמר גם כאן, במכשיר בלבד */
  keep(key) { try { const o = indexedDB.open('avot', 1); o.onupgradeneeded = () => o.result.createObjectStore('kv'); o.onsuccess = () => { const t = o.result.transaction('kv', 'readwrite').objectStore('kv'); t.put(key, 'key'); t.put(CONFIG.api, 'api'); }; } catch { } }
};
addEventListener('beforeinstallprompt', e => { e.preventDefault(); Pwa.ev = e; if (window.App && App.view) render(); });
addEventListener('appinstalled', () => { Pwa.ev = null; toast('האפליקציה הותקנה'); });
ACT.install = async () => { closeSheet(true); if (DEMO) return toast('בהדגמה אין התקנה'); if (Pwa.ev) { Pwa.ev.prompt(); await Pwa.ev.userChoice; Pwa.ev = null; return render(1); } openSheet({ title: 'התקנה באייפון', html: Pwa.steps }); };
