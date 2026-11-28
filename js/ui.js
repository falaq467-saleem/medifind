/* Shared UI helpers */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-PK');
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function km(a, b) {
    const R = 6371, toR = (x) => (x * Math.PI) / 180;
    const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const fmtKm = (d) => (d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(1) + ' km');

  function timeAgo(t) {
    const s = Math.floor((Date.now() - t) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    return Math.floor(s / 86400) + ' d ago';
  }
  const fmtTime = (t) => new Date(t).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' });

  function toast(title, body, kind) {
    let box = $('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.innerHTML = `<b>${esc(title)}</b>${body ? esc(body) : ''}`;
    box.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; }, 5200);
    setTimeout(() => el.remove(), 5600);
  }

  // Modal: returns { el, close }
  function modal(title, bodyHtml, footHtml, opts) {
    opts = opts || {};
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="mh"><h3>${esc(title)}</h3><button class="x" aria-label="Close">&times;</button></div>
      <div class="mb">${bodyHtml}</div>
      ${footHtml ? `<div class="mf">${footHtml}</div>` : ''}</div>`;
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
    bg.querySelector('.x').onclick = close;
    document.body.appendChild(bg);
    return { el: bg, close };
  }

  function showImage(src, title) {
    modal(title || 'Prescription', `<img src="${src}" style="width:100%;border-radius:8px" alt="Prescription image">`, '', { wide: true });
  }

  let audioCtx = null;
  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach((delay, i) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = i ? 1046 : 784;
        g.gain.setValueAtTime(0.0001, audioCtx.currentTime + delay);
        g.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + delay + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + delay + 0.25);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(audioCtx.currentTime + delay); o.stop(audioCtx.currentTime + delay + 0.3);
      });
    } catch (e) { /* audio not available */ }
  }

  function desktopNotify(title, body) {
    try {
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
        new Notification(title, { body });
      }
    } catch (e) { /* ignore */ }
  }
  function askDesktopPermission() {
    if (!('Notification' in window)) { toast('Not supported', 'This browser does not support desktop notifications.'); return; }
    Notification.requestPermission().then((p) => {
      toast(p === 'granted' ? 'Desktop alerts on' : 'Desktop alerts blocked', p === 'granted' ? 'You will get a pop-up even when this tab is in the background.' : 'You can enable them from the browser address bar.');
    });
  }

  // Watch the notification feed for one recipient and call onNew for each new item.
  function watchNotifications(to, onNew) {
    const seen = new Set(Store.notifications(to).map((n) => n.id));
    Store.onChange(() => {
      Store.notifications(to).forEach((n) => {
        if (!seen.has(n.id)) { seen.add(n.id); onNew(n); }
      });
    });
  }

  // Shrink an image file to a data URL that fits comfortably in localStorage.
  function fileToDataUrl(file, maxDim, quality) {
    maxDim = maxDim || 1400; quality = quality || 0.8;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Could not read image'));
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function shrinkDataUrl(dataUrl, maxDim, quality) {
    return fetch(dataUrl).then((r) => r.blob()).then((b) => fileToDataUrl(b, maxDim, quality));
  }

  const gmapsLink = (p) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
  const gmapsDirections = (p, from) => `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from.lat},${from.lng}` : ''}&destination=${p.lat},${p.lng}`;
  const gmapsEmbed = (p) => `https://maps.google.com/maps?q=${p.lat},${p.lng}&z=16&output=embed`;

  function stockPill(stock) {
    if (stock == null) return '<span class="pill">Not listed</span>';
    if (stock <= 0) return '<span class="pill bad">Out of stock</span>';
    if (stock < 5) return `<span class="pill warn">Low stock (${stock})</span>`;
    return '<span class="pill ok">In stock</span>';
  }
  const medName = (m) => `${m.brand} ${m.strength !== 'Standard' ? m.strength : ''} ${m.form}`.replace(/\s+/g, ' ').trim();

  function statusPill(s) {
    const cls = { pending: 'warn', accepted: 'info', ready: 'brand', out_for_delivery: 'brand', completed: 'ok', rejected: 'bad', cancelled: '' }[s] || '';
    return `<span class="pill ${cls}">${esc(window.ORDER_LABELS[s] || s)}</span>`;
  }

  window.UI = {
    esc, money, $, $$, km, fmtKm, timeAgo, fmtTime, toast, modal, showImage, beep, desktopNotify,
    askDesktopPermission, watchNotifications, fileToDataUrl, shrinkDataUrl, gmapsLink, gmapsDirections,
    gmapsEmbed, stockPill, medName, statusPill,
  };
})();
