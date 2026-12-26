(function () {
  if ((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true) return;

  const APP_SHORT = "NQAS Impact";
  const THEME = "#0f766e";
  const IS_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const IS_MOBILE = IS_IOS || /Android|Mobile/i.test(navigator.userAgent || '');
  const DISMISS_KEY = 'pwa_pill_dismissed_' + APP_SHORT;
  let deferredPrompt = null;

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
  }

  function showPill() {
    if (sessionStorage.getItem(DISMISS_KEY) === '1' || document.getElementById('pwaInstallPill')) return;
    const style = document.createElement('style');
    style.textContent =
      '#pwaInstallPill{position:fixed;right:14px;bottom:14px;z-index:9998;display:inline-flex;align-items:center;gap:6px;background:' + THEME + ';color:#fff;border:0;border-radius:999px;padding:8px 10px 8px 12px;font:700 12.5px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 8px 22px rgba(15,23,42,.28);cursor:pointer}' +
      '#pwaInstallPill .pwa-x{background:rgba(255,255,255,.22);border:0;color:#fff;width:20px;height:20px;border-radius:50%;font-size:13px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;margin-left:2px}' +
      '@media print{#pwaInstallPill,#pwaTipBg{display:none!important}}';
    document.head.appendChild(style);

    const pill = document.createElement('div');
    pill.id = 'pwaInstallPill';
    pill.innerHTML =
      '<button type="button" id="pwaGoBtn" style="background:none;border:0;color:#fff;font:inherit;display:inline-flex;align-items:center;gap:6px;cursor:pointer;padding:0;">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M12 18h.01"/></svg>' +
        '<span>Install App</span>' +
      '</button>' +
      '<button type="button" class="pwa-x" id="pwaDismissBtn" aria-label="Hide">&times;</button>';
    document.body.appendChild(pill);

    document.getElementById('pwaDismissBtn').onclick = function () {
      sessionStorage.setItem(DISMISS_KEY, '1');
      pill.remove();
    };
    document.getElementById('pwaGoBtn').onclick = openInstall;
  }

  function openInstall() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function (c) {
        if (c && c.outcome === 'accepted') {
          var p = document.getElementById('pwaInstallPill');
          if (p) p.remove();
        }
        deferredPrompt = null;
      }).catch(function () {});
      return;
    }
    var old = document.getElementById('pwaTipBg');
    if (old) old.remove();
    var bg = document.createElement('div');
    bg.id = 'pwaTipBg';
    bg.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px;';
    var steps = IS_IOS
      ? '<ol style="margin:0 0 0 18px;padding:0;line-height:1.6;"><li>Tap <strong>Share</strong> (square with ↑ arrow) in Safari.</li><li>Tap <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong> — <strong>' + APP_SHORT + '</strong> appears on your home screen!</li></ol>'
      : '<ol style="margin:0 0 0 18px;padding:0;line-height:1.6;"><li>Tap Chrome menu (<strong>⋮</strong>) at the top-right.</li><li>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</li><li>Tap <strong>Install / Add</strong> — <strong>' + APP_SHORT + '</strong> opens full-screen like an app!</li></ol>';
    bg.innerHTML =
      '<div style="background:#fff;border-radius:16px;max-width:360px;width:100%;padding:20px;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1e293b;box-shadow:0 20px 44px rgba(0,0,0,.28);">' +
        '<div style="text-align:center;margin-bottom:12px;"><img src="./icons/icon-192.png" alt="' + APP_SHORT + '" style="width:62px;height:62px;border-radius:14px;border:1px solid #cbd5e1;"><div style="font-weight:800;font-size:16px;color:' + THEME + ';margin-top:6px;">Install ' + APP_SHORT + '</div></div>' +
        '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:13px;">' + steps + '</div>' +
        '<div style="text-align:right;margin-top:12px;"><button type="button" id="pwaCloseTip" style="background:' + THEME + ';color:#fff;border:0;border-radius:9px;padding:8px 16px;font-weight:700;cursor:pointer;">Got It</button></div>' +
      '</div>';
    document.body.appendChild(bg);
    bg.onclick = function (e) { if (e.target === bg) bg.remove(); };
    document.getElementById('pwaCloseTip').onclick = function () { bg.remove(); };
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    showPill();
  });
  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    var p = document.getElementById('pwaInstallPill');
    if (p) p.remove();
  });

  if (IS_MOBILE) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showPill);
    else showPill();
  }
})();
