(function () {
  const APP_NAME  = "NQAS Impact Dashboard";
  const APP_SHORT = "NQAS Impact";
  const APP_SUB   = "National Quality Assurance Standards Analytics";
  const THEME     = "#0f766e";
  const FALLBACK_URL = "https://sharmaatulaks.github.io/NQAS-Impact-Dashboard/";
  const IS_STANDALONE = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  const IS_IOS    = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  const IS_MOBILE = IS_IOS || /Android|Mobile/i.test(navigator.userAgent || '');
  const DISMISS_KEY = 'pwa_pill_dismissed_' + APP_SHORT;
  let deferredPrompt = null;

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
  }

  function getShareUrl() {
    if (location.protocol === 'https:' || location.protocol === 'http:') {
      return location.origin + location.pathname;
    }
    return FALLBACK_URL || location.href;
  }

  function ensureQrLib(cb) {
    if (typeof window.qrcode === 'function') { cb(); return; }
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
    s.onload = cb;
    s.onerror = cb;
    document.head.appendChild(s);
  }

  function ensureStyles() {
    if (document.getElementById('pwaSharedStyles')) return;
    var style = document.createElement('style');
    style.id = 'pwaSharedStyles';
    style.textContent =
      '#pwaInstallPill{position:fixed;right:14px;bottom:14px;z-index:9998;display:inline-flex;align-items:center;gap:4px;background:' + THEME + ';color:#fff;border:0;border-radius:999px;padding:6px 7px 6px 8px;font:700 12.5px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 8px 22px rgba(15,23,42,.28)}' +
      '#pwaInstallPill .pwa-act{background:none;border:0;color:#fff;font:inherit;display:inline-flex;align-items:center;gap:5px;cursor:pointer;padding:4px 8px;border-radius:999px;transition:background .15s}' +
      '#pwaInstallPill .pwa-act:hover{background:rgba(255,255,255,.16)}' +
      '#pwaInstallPill .pwa-sep{width:1px;height:16px;background:rgba(255,255,255,.28)}' +
      '#pwaInstallPill .pwa-x{background:rgba(255,255,255,.2);border:0;color:#fff;width:22px;height:22px;border-radius:50%;font-size:14px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;margin-left:2px}' +
      '#pwaQrPrintOnly{display:none}' +
      '@media print{body.pwa-printing-qr > *:not(#pwaQrPrintOnly){display:none!important}body.pwa-printing-qr #pwaQrPrintOnly{display:block!important;padding:28px;text-align:center}#pwaInstallPill,#pwaTipBg,#pwaQrBg{display:none!important}}';
    document.head.appendChild(style);
  }

  function showPill() {
    if (sessionStorage.getItem(DISMISS_KEY) === '1' || document.getElementById('pwaInstallPill')) return;
    ensureStyles();
    var showInstall = !IS_STANDALONE && (IS_MOBILE || Boolean(deferredPrompt));
    var pill = document.createElement('div');
    pill.id = 'pwaInstallPill';
    pill.innerHTML =
      (showInstall
        ? '<button type="button" class="pwa-act" id="pwaGoBtn" title="Save ' + APP_SHORT + ' to Home Screen">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M12 18h.01"/></svg>' +
            '<span>Install App</span>' +
          '</button><span class="pwa-sep"></span>'
        : '') +
      '<button type="button" class="pwa-act" id="pwaQrBtn" title="Share / Print QR Code for ' + APP_SHORT + '">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM17 17h4v4h-4zM14 20h1M20 14h1"/></svg>' +
        '<span>QR</span>' +
      '</button>' +
      '<button type="button" class="pwa-x" id="pwaDismissBtn" aria-label="Hide">&times;</button>';
    document.body.appendChild(pill);

    document.getElementById('pwaDismissBtn').onclick = function () {
      sessionStorage.setItem(DISMISS_KEY, '1');
      pill.remove();
    };
    var go = document.getElementById('pwaGoBtn');
    if (go) go.onclick = openInstall;
    document.getElementById('pwaQrBtn').onclick = openQrModal;
  }

  function refreshPill() {
    var old = document.getElementById('pwaInstallPill');
    if (old) old.remove();
    showPill();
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

  function openQrModal() {
    ensureStyles();
    var shareUrl = getShareUrl();
    var old = document.getElementById('pwaQrBg');
    if (old) old.remove();
    var bg = document.createElement('div');
    bg.id = 'pwaQrBg';
    bg.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px;';
    bg.innerHTML =
      '<div style="background:#fff;border-radius:18px;max-width:390px;width:100%;padding:22px;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1e293b;box-shadow:0 22px 48px rgba(0,0,0,.3);text-align:center;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">' +
          '<span style="font-weight:800;font-size:15px;color:' + THEME + ';">Share App QR Code</span>' +
          '<button type="button" id="pwaQrClose" style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;width:28px;height:28px;cursor:pointer;font-weight:700;color:#334155;">&times;</button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin:8px 0 4px;">' +
          '<img src="./icons/icon-192.png" alt="' + APP_SHORT + '" style="width:40px;height:40px;border-radius:10px;border:1px solid #cbd5e1;">' +
          '<div style="text-align:left;"><div style="font-weight:800;font-size:15px;color:#0f172a;">' + APP_NAME + '</div><div style="font-size:11.5px;color:#64748b;">' + APP_SUB + '</div></div>' +
        '</div>' +
        '<div id="pwaQrBox" style="width:220px;height:220px;margin:14px auto;padding:10px;border:2px solid #cbd5e1;border-radius:14px;background:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;color:#64748b;">Generating QR...</div>' +
        '<div style="font-size:11.5px;color:#475569;word-break:break-all;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:6px 8px;">' + shareUrl + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:12px;">' +
          '<button type="button" id="pwaQrCopy" style="background:#eff6ff;color:' + THEME + ';border:1px solid #bfdbfe;border-radius:9px;padding:8px 12px;font-weight:700;font-size:12.5px;cursor:pointer;">Copy Link</button>' +
          '<button type="button" id="pwaQrPrint" style="background:' + THEME + ';color:#fff;border:0;border-radius:9px;padding:8px 12px;font-weight:700;font-size:12.5px;cursor:pointer;">Print Poster</button>' +
          '<button type="button" id="pwaQrDl" style="background:#059669;color:#fff;border:0;border-radius:9px;padding:8px 12px;font-weight:700;font-size:12.5px;cursor:pointer;">Download PNG</button>' +
        '</div>' +
        '<div id="pwaQrMsg" style="font-size:12px;font-weight:700;color:#059669;min-height:18px;margin-top:6px;"></div>' +
      '</div>';
    document.body.appendChild(bg);
    bg.onclick = function (e) { if (e.target === bg) bg.remove(); };
    document.getElementById('pwaQrClose').onclick = function () { bg.remove(); };

    var qrSvgStr = '';
    ensureQrLib(function () {
      var box = document.getElementById('pwaQrBox');
      if (!box) return;
      if (typeof window.qrcode === 'function') {
        var qr = window.qrcode(0, 'M');
        qr.addData(shareUrl);
        qr.make();
        qrSvgStr = qr.createSvgTag({ scalable: true, margin: 2 });
        box.innerHTML = qrSvgStr;
        var sv = box.querySelector('svg');
        if (sv) { sv.style.width = '100%'; sv.style.height = '100%'; }
      } else {
        box.textContent = 'Connect to internet to render QR code.';
      }
    });

    document.getElementById('pwaQrCopy').onclick = function () {
      var msg = document.getElementById('pwaQrMsg');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareUrl).then(function () { if (msg) msg.textContent = 'Link copied!'; }).catch(function () {});
      } else {
        var t = document.createElement('textarea'); t.value = shareUrl; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
        if (msg) msg.textContent = 'Link copied!';
      }
    };

    document.getElementById('pwaQrPrint').onclick = function () {
      if (!qrSvgStr) return;
      var holder = document.getElementById('pwaQrPrintOnly');
      if (!holder) {
        holder = document.createElement('div');
        holder.id = 'pwaQrPrintOnly';
        document.body.appendChild(holder);
      }
      holder.innerHTML =
        '<div style="max-width:480px;margin:30px auto;border:4px solid ' + THEME + ';border-radius:22px;padding:34px 28px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">' +
          '<img src="./icons/icon-192.png" alt="' + APP_SHORT + '" style="width:74px;height:74px;border-radius:16px;border:1px solid #cbd5e1;margin-bottom:10px;">' +
          '<h1 style="margin:0;font-size:24px;color:' + THEME + ';">' + APP_NAME + '</h1>' +
          '<div style="font-size:13.5px;font-weight:700;color:#475569;margin-top:4px;">' + APP_SUB + '</div>' +
          '<div style="width:270px;height:270px;margin:22px auto;padding:12px;border:2px solid #cbd5e1;border-radius:16px;background:#fff;">' + qrSvgStr + '</div>' +
          '<div style="font-size:18px;font-weight:800;color:' + THEME + ';">Scan to Open &amp; Save to Phone</div>' +
          '<div style="font-size:11.5px;color:#64748b;margin-top:8px;word-break:break-all;">' + shareUrl + '</div>' +
        '</div>';
      var prSvg = holder.querySelector('svg');
      if (prSvg) { prSvg.style.width = '100%'; prSvg.style.height = '100%'; }
      document.body.classList.add('pwa-printing-qr');
      window.print();
      setTimeout(function () { document.body.classList.remove('pwa-printing-qr'); }, 500);
    };

    document.getElementById('pwaQrDl').onclick = function () {
      if (!qrSvgStr) return;
      var msg = document.getElementById('pwaQrMsg');
      var img = new Image();
      var svgBlob = new Blob([qrSvgStr.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="520" height="520" ')], { type: 'image/svg+xml;charset=utf-8' });
      var blobUrl = URL.createObjectURL(svgBlob);
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = 620; c.height = 740;
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.strokeStyle = THEME; ctx.lineWidth = 10; ctx.strokeRect(16, 16, c.width - 32, c.height - 32);
        ctx.fillStyle = THEME; ctx.font = 'bold 28px system-ui, Segoe UI, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(APP_NAME, 310, 74);
        ctx.fillStyle = '#475569'; ctx.font = '600 17px system-ui, Segoe UI, sans-serif';
        ctx.fillText(APP_SUB, 310, 108);
        ctx.drawImage(img, 70, 134, 480, 480);
        ctx.fillStyle = THEME; ctx.font = 'bold 22px system-ui, Segoe UI, sans-serif';
        ctx.fillText('Scan to Open & Add to Home Screen', 310, 654);
        ctx.fillStyle = '#64748b'; ctx.font = '14px system-ui, Segoe UI, sans-serif';
        ctx.fillText(shareUrl.slice(0, 68), 310, 690);
        URL.revokeObjectURL(blobUrl);
        var a = document.createElement('a');
        a.download = APP_SHORT.replace(/[^a-zA-Z0-9]+/g, '_') + '_QR.png';
        a.href = c.toDataURL('image/png');
        a.click();
        if (msg) msg.textContent = 'QR PNG downloaded!';
      };
      img.src = blobUrl;
    };
  }

  window.openAppQrModal = openQrModal;

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    refreshPill();
  });
  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    refreshPill();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showPill);
  else showPill();
})();
