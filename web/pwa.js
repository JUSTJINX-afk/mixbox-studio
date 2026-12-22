// Web-app extras: offline support and an "Add to Home Screen" tip for iPhone/iPad.
'use strict';
// Skipped inside the iPhone app build (Capacitor), which is already installed and offline.
if (!window.Capacitor) {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let seen = false; try { seen = localStorage.getItem('mixbox.a2hs') === '1'; } catch { }
  if (ios && !standalone && !seen) {
    const tip = document.createElement('div');
    tip.className = 'a2hs';
    const t = document.createElement('span');
    t.textContent = 'Install Mixbox: tap the Share button, then “Add to Home Screen”.';
    const x = document.createElement('button');
    x.textContent = 'Got it'; x.className = 'btn';
    x.onclick = () => { tip.remove(); try { localStorage.setItem('mixbox.a2hs', '1'); } catch { } };
    tip.append(t, x); document.body.append(tip);
    const css = document.createElement('style');
    css.textContent = '.a2hs{position:fixed;z-index:30;left:12px;right:12px;bottom:calc(76px + env(safe-area-inset-bottom));display:flex;gap:10px;align-items:center;background:#262932;border:1px solid #45b8ff;border-radius:12px;padding:12px 14px;box-shadow:0 10px 30px #000a}.a2hs span{flex:1;font-size:14px}';
    document.head.append(css);
  }
}
