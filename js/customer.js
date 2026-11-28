/* Customer side: search, map, prescription OCR, comparison, order requests. */
(function () {
  const { esc, money, $, $$, km, fmtKm } = UI;
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };
  const CID = Store.customerId();
  const ME = 'customer:' + CID;

  const S = {
    tab: 'search',
    loc: LS.get('mf_loc', Object.assign({}, AREAS[0])),
    radius: LS.get('mf_radius', 10),
    cart: LS.get('mf_cart', []),
    profile: LS.get('mf_profile', { name: '', phone: '', address: '' }),
    query: '',
    focusMed: null,
    rxImage: null,
    rxItems: [],
  };
  const saveCart = () => { LS.set('mf_cart', S.cart); renderCartFab(); };

  // ---------------- Helpers ----------------
  function nearbyMap() {
    const out = {};
    Store.activePharmacies().forEach((p) => {
      const d = km(S.loc, p);
      if (d <= S.radius) out[p.id] = { p, dist: d };
    });
    return out;
  }
  function deliveryFee(p, subtotal) {
    if (!p.deliveryAvailable) return null;
    if (p.freeDeliveryAbove && subtotal >= p.freeDeliveryAbove) return 0;
    return p.deliveryCharge || 0;
  }
  function offers(medId, near) {
    near = near || nearbyMap();
    return Store.listings(medId).filter((i) => near[i.pharmacyId]).map((i) => {
      const { p, dist } = near[i.pharmacyId];
      const fee = deliveryFee(p, i.price);
      return { p, inv: i, dist, fee, total: i.price + (fee || 0) };
    });
  }
  const feeText = (fee) => (fee == null ? '<span class="muted">Pickup only</span>' : fee === 0 ? '<span class="pill ok">Free</span>' : money(fee));

  function formIcon(form) {
    const f = String(form || '').toLowerCase();
    if (/syrup|suspension|solution/.test(f)) return '🧴';
    if (/injection|infusion|vial/.test(f)) return '💉';
    if (/inhaler|nebuli|spray/.test(f)) return '🌬️';
    if (/drop/.test(f)) return '💧';
    if (/cream|ointment|gel|shampoo/.test(f)) return '🧪';
    if (/sachet|granule|powder|effervescent/.test(f)) return '🥤';
    return '💊';
  }
  function renderHeroStats() {
    const el = $('#heroStats');
    if (!el) return;
    const near = Object.keys(nearbyMap()).length;
    el.innerHTML = `<div><b>${Store.medicines().length}</b>medicines</div><div><b>${Store.activePharmacies().length}</b>verified pharmacies</div><div><b>${near}</b>within ${S.radius} km of you</div>`;
  }

  // ---------------- Tabs ----------------
  function setTab(t) {
    S.tab = t;
    $$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    ['search', 'rx', 'requests'].forEach((x) => $('#tab-' + x).classList.toggle('hidden', x !== t));
    if (t === 'requests') { renderRequests(); Store.markRead(ME); }
    if (t === 'search' && map) setTimeout(() => map.invalidateSize(), 50);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $$('#tabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (g) setTab(g.dataset.goto);
    const o = e.target.closest('[data-open-ph]');
    if (o) openPharmacy(o.dataset.openPh);
    const f = e.target.closest('[data-focus-ph]');
    if (f) focusPharmacy(f.dataset.focusPh);
    const a = e.target.closest('[data-add]');
    if (a) { const [ph, m] = a.dataset.add.split('::'); addToCart(ph, m, 1); }
    const s = e.target.closest('[data-search]');
    if (s) { $('#q').value = s.dataset.search; doSearch(); setTab('search'); }
  });

  // ---------------- Location ----------------
  function setLocation(loc, silent) {
    S.loc = loc; LS.set('mf_loc', loc);
    $('#locLabel').textContent = loc.label;
    if (map) { map.setView([loc.lat, loc.lng], map.getZoom() < 11 ? 12 : map.getZoom()); }
    renderMap(); renderResults();
    if (!silent) UI.toast('Location updated', loc.label, 'ok');
  }
  const areaSel = $('#areaSel');
  areaSel.innerHTML = '<option value="">Choose area…</option>' + AREAS.map((a, i) => `<option value="${i}">${esc(a.label)}</option>`).join('');
  areaSel.onchange = () => { if (areaSel.value !== '') setLocation(Object.assign({}, AREAS[+areaSel.value])); areaSel.value = ''; };
  $('#radiusSel').value = String(S.radius);
  $('#radiusSel').onchange = (e) => { S.radius = +e.target.value; LS.set('mf_radius', S.radius); renderMap(); renderResults(); };
  $('#gpsBtn').onclick = () => {
    if (!navigator.geolocation) return UI.toast('Not supported', 'Your browser does not support location.', 'bad');
    $('#gpsBtn').textContent = 'Locating…';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        $('#gpsBtn').textContent = 'Use my live location';
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'My live location' });
        const nearest = Store.activePharmacies().map((p) => km(S.loc, p)).sort((a, b) => a - b)[0];
        if (nearest > S.radius) UI.toast('No sample pharmacies near you', `The demo pharmacies are in Islamabad/Rawalpindi (nearest is ${fmtKm(nearest)} away). Choose an area from the list to try the demo.`);
      },
      (err) => {
        $('#gpsBtn').textContent = 'Use my live location';
        UI.toast('Location unavailable', err.message + ' – choose an area instead or click on the map.', 'bad');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  // ---------------- Map ----------------
  let map = null, layer = null, meLayer = null;
  const markers = {};
  function initMap() {
    if (!window.L) { $('#map').innerHTML = '<div class="empty">Map could not load (are you offline?)</div>'; return; }
    map = L.map('map', { zoomControl: true }).setView([S.loc.lat, S.loc.lng], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
    meLayer = L.layerGroup().addTo(map);
    map.on('click', (e) => setLocation({ lat: +e.latlng.lat.toFixed(5), lng: +e.latlng.lng.toFixed(5), label: 'Pinned location' }));
    renderMap();
  }
  function renderMap() {
    if (!map) return;
    layer.clearLayers(); meLayer.clearLayers();
    L.marker([S.loc.lat, S.loc.lng], { icon: L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 1000 })
      .bindTooltip('You are here').addTo(meLayer);
    L.circle([S.loc.lat, S.loc.lng], { radius: S.radius * 1000, color: '#0d9488', weight: 1, fillOpacity: 0.05 }).addTo(meLayer);
    const med = S.focusMed ? Store.medicine(S.focusMed) : null;
    Store.activePharmacies().forEach((p) => {
      const dist = km(S.loc, p);
      let cls = 'base', line = '';
      if (med) {
        const inv = Store.stockOf(p.id, med.id);
        cls = !inv || inv.stock <= 0 ? 'none' : inv.stock < 5 ? 'low' : 'ok';
        line = inv ? `<div style="margin:6px 0">${esc(UI.medName(med))}: <b>${money(inv.price)}</b> ${UI.stockPill(inv.stock)}</div>` : `<div style="margin:6px 0" class="muted">${esc(UI.medName(med))} not listed</div>`;
      }
      const m = L.marker([p.lat, p.lng], {
        icon: L.divIcon({ className: '', html: `<div class="pin ${cls}"><span>+</span></div>`, iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] }),
        opacity: dist <= S.radius ? 1 : 0.45,
      }).bindPopup(`<b>${esc(p.name)}</b><br><span class="muted">${esc(p.address)}, ${esc(p.city)}</span><br>
          ${fmtKm(dist)} away · ${esc(p.hours)}${line}
          <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn sm" data-open-ph="${p.id}">Details</button>
          <a class="btn sm primary" target="_blank" rel="noopener" href="${UI.gmapsDirections(p, S.loc)}">Directions</a></div>`);
      m.addTo(layer);
      markers[p.id] = m;
    });
  }
  function focusPharmacy(id) {
    const p = Store.pharmacy(id);
    if (!map || !p) return;
    if (S.tab !== 'search') setTab('search');
    map.setView([p.lat, p.lng], 15);
    if (markers[id]) markers[id].openPopup();
    if (window.innerWidth < 1000) $('#map').scrollIntoView({ behavior: 'smooth' });
  }

  // ---------------- Search ----------------
  const forms = [...new Set(Store.medicines().map((m) => m.form))].sort();
  $('#fForm').innerHTML += forms.map((f) => `<option>${esc(f)}</option>`).join('');
  ['#fForm', '#fSort', '#fStock', '#fDelivery'].forEach((s) => ($(s).onchange = renderResults));
  $('#quick').innerHTML = '<span style="opacity:.8;font-size:13px">Try:</span> ' +
    ['Panadol', 'Augmentin 625', 'Metformin', 'Risek', 'Syrup', 'Insulin'].map((q) => `<button data-search="${q}">${q}</button>`).join('');

  const qInput = $('#q'), sug = $('#suggest');
  let sugIdx = -1;
  qInput.addEventListener('input', () => {
    const list = Match.search(qInput.value, Store.medicines()).slice(0, 8);
    sugIdx = -1;
    if (!qInput.value.trim() || !list.length) { sug.classList.add('hidden'); return; }
    sug.innerHTML = list.map((m) => `<div data-v="${esc(m.brand + ' ' + m.strength)}"><b>${esc(UI.medName(m))}</b> <span class="muted small">· ${esc(m.generic)}</span></div>`).join('');
    sug.classList.remove('hidden');
  });
  qInput.addEventListener('keydown', (e) => {
    const items = $$('div', sug);
    if (e.key === 'ArrowDown' && items.length) { sugIdx = Math.min(items.length - 1, sugIdx + 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp' && items.length) { sugIdx = Math.max(0, sugIdx - 1); e.preventDefault(); }
    else if (e.key === 'Enter') {
      if (sugIdx >= 0 && items[sugIdx]) qInput.value = items[sugIdx].dataset.v;
      doSearch(); return;
    } else if (e.key === 'Escape') { sug.classList.add('hidden'); return; } else return;
    items.forEach((el, i) => el.classList.toggle('on', i === sugIdx));
  });
  sug.addEventListener('mousedown', (e) => {
    const d = e.target.closest('[data-v]');
    if (d) { e.preventDefault(); qInput.value = d.dataset.v; doSearch(); }
  });
  qInput.addEventListener('blur', () => setTimeout(() => sug.classList.add('hidden'), 150));
  $('#qBtn').onclick = doSearch;

  function doSearch() {
    sug.classList.add('hidden');
    S.query = qInput.value.trim();
    const meds = Match.search(S.query, Store.medicines());
    S.focusMed = meds.length ? meds[0].id : null;
    renderMap(); renderResults();
    $('.hero').classList.toggle('searching', !!S.query);
    // on phones, jump straight to the results instead of leaving the user on the banner
    if (S.query && window.innerWidth <= 640) {
      qInput.blur();
      setTimeout(() => window.scrollTo({ top: $('#results').getBoundingClientRect().top + window.scrollY - 130, behavior: 'smooth' }), 60);
    }
  }

  function renderResults() {
    renderHeroStats();
    $('#filters').classList.toggle('hidden', !S.query); // filters only matter once there is a search
    const box = $('#results');
    const near = nearbyMap();
    const nearList = Object.values(near).sort((a, b) => a.dist - b.dist);
    if (!S.query) {
      box.innerHTML = `<div class="how">
        <div class="card step"><div class="n">🔍</div><b>Search or upload</b><span>Type a medicine name or upload a photo of your prescription.</span></div>
        <div class="card step"><div class="n">⚖️</div><b>Compare</b><span>See price, stock, delivery charge and distance at every nearby pharmacy.</span></div>
        <div class="card step"><div class="n">🧾</div><b>Send a request</b><span>Choose delivery or collection. The pharmacy confirms your order.</span></div>
        <div class="card step"><div class="n">✅</div><b>Verified pharmacies</b><span>Every pharmacy's drug sale license is checked before it appears.</span></div>
      </div>
      <div class="card"><div class="card-h"><h3>Pharmacies near you (${nearList.length})</h3>
        <span class="muted small">within ${S.radius} km of ${esc(S.loc.label)}</span></div>
        ${nearList.length ? `<div class="tablewrap"><table class="t stack-sm"><thead><tr><th>Pharmacy</th><th>Distance</th><th>Delivery</th><th>Hours</th><th>Medicines listed</th><th></th></tr></thead><tbody>
        ${nearList.map(({ p, dist }) => `<tr>
          <td class="full"><button class="linkish" data-open-ph="${p.id}">${esc(p.name)}</button><div class="tiny muted">${esc(p.address)}</div></td>
          <td class="nowrap" data-l="Distance">${fmtKm(dist)}</td>
          <td data-l="Delivery">${p.deliveryAvailable ? money(p.deliveryCharge) : '<span class="muted">Pickup only</span>'}</td>
          <td class="small" data-l="Hours">${esc(p.hours)}</td>
          <td data-l="In stock">${Store.inventory(p.id).filter((i) => i.stock > 0).length} medicines</td>
          <td class="nowrap full"><button class="btn sm" data-focus-ph="${p.id}">📍 Show on map</button></td></tr>`).join('')}
        </tbody></table></div>` : `<div class="empty"><div class="big">📍</div>No pharmacies within ${S.radius} km. Increase the radius or choose another area.</div>`}</div>`;
      return;
    }

    const form = $('#fForm').value, sort = $('#fSort').value, onlyStock = $('#fStock').checked, onlyDel = $('#fDelivery').checked;
    let meds = Match.search(S.query, Store.medicines());
    if (form) meds = meds.filter((m) => m.form === form);
    if (!meds.length) {
      box.innerHTML = `<div class="card"><div class="empty"><div class="big">🔍</div>
        <p>No medicine matching "<b>${esc(S.query)}</b>" in our catalogue.</p>
        <button class="btn primary" id="askEmpty">Ask nearby pharmacies if they have it</button></div></div>`;
      $('#askEmpty').onclick = () => openAsk(S.query);
      return;
    }
    box.innerHTML = `<div class="small muted" style="margin-bottom:8px">${meds.length} medicine(s) found · showing pharmacies within ${S.radius} km</div>` +
      meds.slice(0, 15).map((m) => medCard(m, near, { sort, onlyStock, onlyDel })).join('');
    $$('[data-focus-med]', box).forEach((b) => (b.onclick = () => { S.focusMed = b.dataset.focusMed; renderMap(); UI.toast('Map updated', 'Pins now show availability of ' + UI.medName(Store.medicine(S.focusMed))); if (window.innerWidth < 1000) $('#map').scrollIntoView({ behavior: 'smooth' }); }));
    $$('[data-ask]', box).forEach((b) => (b.onclick = () => openAsk(b.dataset.ask)));
  }

  function medCard(m, near, f) {
    let list = offers(m.id, near);
    const total = list.length;
    const inStock = list.filter((o) => o.inv.stock > 0);
    if (f.onlyStock) list = inStock;
    if (f.onlyDel) list = list.filter((o) => o.p.deliveryAvailable);
    list.sort((a, b) => (f.sort === 'price' ? a.inv.price - b.inv.price : f.sort === 'distance' ? a.dist - b.dist : a.total - b.total) || a.dist - b.dist);
    const prices = inStock.map((o) => o.inv.price);
    const cheapest = inStock.length ? Math.min(...prices) : null;
    const nearestId = inStock.length ? inStock.slice().sort((a, b) => a.dist - b.dist)[0].p.id : null;

    const alts = Store.medicines().filter((x) => x.generic === m.generic && x.id !== m.id && x.strength === m.strength);
    const altHtml = alts.length ? `<div class="alts">💊 <b>Same active ingredient (${esc(m.generic)} ${esc(m.strength)}):</b> ${alts.map((a) => {
      const os = offers(a.id, near).filter((o) => o.inv.stock > 0);
      const min = os.length ? Math.min(...os.map((o) => o.inv.price)) : null;
      return `<button class="linkish" data-search="${esc(a.brand + ' ' + a.strength)}">${esc(UI.medName(a))}</button>${min != null ? ` <span class="muted">from ${money(min)}</span>` : ' <span class="muted">(not nearby)</span>'}`;
    }).join(' · ')}<div class="tiny muted">Only switch brands after checking with your doctor or pharmacist.</div></div>` : '';

    return `<div class="card med">
      <div class="card-h">
        <div class="med-icon" title="${esc(m.form)}">${formIcon(m.form)}</div>
        <div class="grow"><div class="title">${esc(UI.medName(m))} ${m.rx ? '<span class="pill rx" title="Prescription required">Rx</span>' : ''}</div>
          <div class="sub">${esc(m.generic)} · ${esc(m.pack || '')} · ${esc(m.category || '')}</div></div>
        <div class="summary">${inStock.length ? `<span class="tiny">from</span> <span class="from">${money(cheapest)}</span><br><span class="pill ok">${inStock.length} of ${Object.keys(near).length} nearby in stock</span>` : '<span class="pill bad">Not in stock nearby</span>'}</div>
        <button class="btn sm" data-focus-med="${m.id}">Show on map</button>
      </div>
      ${list.length ? `<div class="tablewrap"><table class="t stack-sm"><thead><tr><th>Pharmacy</th><th>Price</th><th>Stock</th><th>Delivery</th><th>Total*</th><th></th></tr></thead><tbody>
        ${list.map((o) => `<tr class="${o.inv.price === cheapest && o.inv.stock > 0 ? 'best' : ''}">
          <td class="full"><button class="linkish" data-open-ph="${o.p.id}">${esc(o.p.name)}</button>
            <div class="tiny muted">${fmtKm(o.dist)} · ${esc(o.p.address)}
            ${o.inv.price === cheapest && o.inv.stock > 0 ? ' <span class="pill ok">Cheapest</span>' : ''}${o.p.id === nearestId ? ' <span class="pill info">Nearest</span>' : ''}</div></td>
          <td class="price nowrap" data-l="Price">${money(o.inv.price)}</td>
          <td data-l="Stock">${UI.stockPill(o.inv.stock)}</td>
          <td class="nowrap" data-l="Delivery">${feeText(o.fee)}</td>
          <td class="price nowrap" data-l="Total">${money(o.total)}</td>
          <td class="nowrap full actions"><button class="btn sm primary" data-add="${o.p.id}::${m.id}" ${o.inv.stock > 0 ? '' : 'disabled'}>+ Request</button>
            <button class="btn sm icon-only" data-focus-ph="${o.p.id}" title="Show on map">📍</button></td></tr>`).join('')}
        </tbody></table></div><div class="tiny muted" style="padding:6px 16px">*Total = price + delivery charge for 1 pack. Prices are set by each pharmacy.</div>`
        : `<div class="card-b muted small">No pharmacy within ${S.radius} km matches your filters${total ? ` (${total} listing(s) hidden by filters)` : ''}.
           <button class="btn sm" data-ask="${esc(UI.medName(m))}">Ask pharmacies</button></div>`}
      ${altHtml}</div>`;
  }

  // ---------------- Pharmacy details ----------------
  function openPharmacy(id) {
    const p = Store.pharmacy(id);
    if (!p) return;
    const dist = km(S.loc, p);
    const inv = Store.inventory(id).map((i) => ({ i, m: Store.medicine(i.medicineId) })).filter((x) => x.m)
      .sort((a, b) => a.m.brand.localeCompare(b.m.brand));
    const body = `
      <div class="row" style="margin-bottom:10px">${Store.isActive(p) ? '<span class="pill ok">✔ License verified</span>' : '<span class="pill bad">Not currently accepting orders</span>'}
        ${p.sample ? '<span class="pill">Sample pharmacy</span>' : ''}<span class="pill">${fmtKm(dist)} away</span></div>
      <div class="grid2 small">
        <div><b>Address</b><br>${esc(p.address)}, ${esc(p.city)}</div>
        <div><b>Hours</b><br>${esc(p.hours)}</div>
        <div><b>Drug sale license</b><br>${esc(p.licenseNo || 'Not provided')}</div>
        <div><b>License valid until</b><br>${p.licenseExpiry ? esc(new Date(p.licenseExpiry).toLocaleDateString('en-PK', { dateStyle: 'medium' })) : '—'}</div>
        <div><b>Phone</b><br><a href="tel:${esc(p.phone)}">${esc(p.phone)}</a></div>
        <div><b>Delivery</b><br>${p.deliveryAvailable ? `${money(p.deliveryCharge)}${p.freeDeliveryAbove ? ` · free above ${money(p.freeDeliveryAbove)}` : ''}` : 'Pickup only'}</div>
      </div>
      <iframe title="Google Map of ${esc(p.name)}" src="${UI.gmapsEmbed(p)}" style="width:100%;height:240px;border:0;border-radius:10px;margin:14px 0" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
      <div class="row" style="margin-bottom:12px"><a class="btn primary sm" target="_blank" rel="noopener" href="${UI.gmapsDirections(p, S.loc)}">🧭 Directions in Google Maps</a>
        <a class="btn sm" target="_blank" rel="noopener" href="${UI.gmapsLink(p)}">Open in Google Maps</a>
        <button class="btn sm" id="phAsk">❓ Ask this pharmacy</button></div>
      <input class="input" id="phInvQ" placeholder="Search this pharmacy's medicines…">
      <div class="tablewrap" style="max-height:300px;overflow:auto;margin-top:8px"><table class="t"><thead><tr><th>Medicine</th><th>Price</th><th>Stock</th><th></th></tr></thead><tbody id="phInv"></tbody></table></div>`;
    const md = UI.modal(p.name, body, '', { wide: true });
    const draw = () => {
      const q = Match.norm($('#phInvQ', md.el).value);
      $('#phInv', md.el).innerHTML = inv.filter((x) => !q || Match.norm(`${x.m.brand} ${x.m.generic} ${x.m.strength} ${x.m.form}`).includes(q)).map((x) => `<tr>
        <td><b>${esc(UI.medName(x.m))}</b> ${x.m.rx ? '<span class="pill rx">Rx</span>' : ''}<div class="tiny muted">${esc(x.m.generic)}</div></td>
        <td class="price">${money(x.i.price)}</td><td>${UI.stockPill(x.i.stock)}</td>
        <td><button class="btn sm primary" data-add="${p.id}::${x.m.id}" ${x.i.stock > 0 ? '' : 'disabled'}>+ Request</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No medicines found.</td></tr>';
    };
    $('#phInvQ', md.el).oninput = draw;
    $('#phAsk', md.el).onclick = () => { md.close(); openAsk('', p.id); };
    draw();
  }

  // ---------------- Cart / request list ----------------
  function addToCart(phId, medId, qty) {
    if (!Store.isActive(Store.pharmacy(phId))) return UI.toast('Not available', 'This pharmacy is not currently accepting orders.', 'bad');
    const ex = S.cart.find((c) => c.pharmacyId === phId && c.medicineId === medId);
    if (ex) ex.qty += qty; else S.cart.push({ pharmacyId: phId, medicineId: medId, qty });
    saveCart();
    const m = Store.medicine(medId), p = Store.pharmacy(phId);
    UI.toast('Added to request list', `${UI.medName(m)} from ${p.name}`, 'ok');
  }
  function renderCartFab() {
    const n = S.cart.reduce((a, c) => a + c.qty, 0);
    $('#cartCount').textContent = n;
    $('#cartFab').classList.toggle('hidden', !n);
  }
  $('#cartFab').onclick = openCart;

  function cartGroups() {
    const g = {};
    S.cart.forEach((c) => {
      const p = Store.pharmacy(c.pharmacyId), m = Store.medicine(c.medicineId), inv = Store.stockOf(c.pharmacyId, c.medicineId);
      if (!p || !m) return;
      (g[p.id] = g[p.id] || { p, items: [] }).items.push({ c, m, inv, price: inv ? inv.price : 0 });
    });
    return Object.values(g);
  }

  function openCart() {
    const groups = cartGroups();
    const body = groups.length ? groups.map(({ p, items }) => {
      const sub = items.reduce((a, x) => a + x.price * x.c.qty, 0);
      return `<div class="card" style="margin-bottom:12px;box-shadow:none">
        <div class="card-h"><h3 class="grow">${esc(p.name)}</h3><span class="muted small">${fmtKm(km(S.loc, p))}</span></div>
        <div class="tablewrap"><table class="t stack-sm cart-t"><tbody>${items.map((x) => `<tr>
          <td class="full"><b>${esc(UI.medName(x.m))}</b>${x.m.rx ? ' <span class="pill rx">Rx</span>' : ''}<div class="tiny">${UI.stockPill(x.inv ? x.inv.stock : null)}</div></td>
          <td data-l="Price">${money(x.price)}</td>
          <td data-l="Qty"><input type="number" min="1" max="99" value="${x.c.qty}" class="inv-input" style="width:64px" data-qty="${p.id}::${x.m.id}"></td>
          <td class="price" data-l="Total">${money(x.price * x.c.qty)}</td>
          <td class="del-cell"><button class="btn sm ghost" data-rm="${p.id}::${x.m.id}" title="Remove">✕</button></td></tr>`).join('')}</tbody></table></div>
        <div class="card-b row between"><span>Subtotal <b>${money(sub)}</b></span>
          <button class="btn primary" data-checkout="${p.id}">Send request to ${esc(p.name)} &rarr;</button></div></div>`;
    }).join('') + '<p class="tiny muted">Each pharmacy receives its own request and confirms availability and final price.</p>'
      : '<div class="empty"><div class="big">🧾</div>Your request list is empty.</div>';
    const md = UI.modal('Request list', body, '', { wide: true });
    $$('[data-qty]', md.el).forEach((inp) => (inp.onchange = () => {
      const [ph, m] = inp.dataset.qty.split('::');
      const c = S.cart.find((x) => x.pharmacyId === ph && x.medicineId === m);
      if (c) c.qty = Math.max(1, Math.min(99, +inp.value || 1));
      saveCart(); md.close(); openCart();
    }));
    $$('[data-rm]', md.el).forEach((b) => (b.onclick = () => {
      const [ph, m] = b.dataset.rm.split('::');
      S.cart = S.cart.filter((x) => !(x.pharmacyId === ph && x.medicineId === m));
      saveCart(); md.close(); openCart();
    }));
    $$('[data-checkout]', md.el).forEach((b) => (b.onclick = () => { md.close(); openCheckout(b.dataset.checkout); }));
  }

  function openCheckout(phId) {
    const g = cartGroups().find((x) => x.p.id === phId);
    if (!g) return;
    const p = g.p;
    const sub = g.items.reduce((a, x) => a + x.price * x.c.qty, 0);
    const hasRx = g.items.some((x) => x.m.rx);
    const pr = S.profile;
    const body = `
      <div class="small muted" style="margin-bottom:10px">Sending to <b>${esc(p.name)}</b> · ${esc(p.address)}</div>
      <div class="grid2">
        <label class="field">Your name *<input class="input" id="coName" value="${esc(pr.name)}" required></label>
        <label class="field">Mobile number *<input class="input" id="coPhone" value="${esc(pr.phone)}" placeholder="03xx-xxxxxxx" required></label>
      </div>
      <div style="margin:12px 0" class="row">
        <label><input type="radio" name="ful" value="collection" ${p.deliveryAvailable ? '' : 'checked'}> Collect from pharmacy</label>
        <label><input type="radio" name="ful" value="delivery" ${p.deliveryAvailable ? 'checked' : 'disabled'}> Home delivery ${p.deliveryAvailable ? '' : '<span class="muted small">(not offered)</span>'}</label>
      </div>
      <label class="field" id="coAddrWrap">Delivery address *<textarea class="input" id="coAddr" rows="2">${esc(pr.address)}</textarea></label>
      <label class="field" style="margin-top:10px">Note to pharmacy (optional)<input class="input" id="coNote" placeholder="e.g. call before delivery"></label>
      <div class="card" style="margin-top:12px;box-shadow:none"><div class="card-b">
        <b>Prescription</b> ${hasRx ? '<span class="pill rx">Required for Rx items</span>' : '<span class="muted small">(optional)</span>'}
        ${S.rxImage ? `<label class="row" style="margin-top:6px"><input type="checkbox" id="coUseRx" checked> Attach the prescription I uploaded <img src="${S.rxImage}" class="thumb" alt="prescription"></label>` : ''}
        <div style="margin-top:6px"><input type="file" id="coRxFile" accept="image/*"></div>
        <div class="tiny muted">The pharmacy checks the prescription before dispensing prescription-only medicines.</div>
      </div></div>
      <div id="coSummary" style="margin-top:12px"></div>`;
    const md = UI.modal('Confirm order request', body, '<button class="btn" data-x>Cancel</button><button class="btn primary" id="coSend">Send request</button>');
    $('[data-x]', md.el).onclick = md.close;
    const ful = () => ($('input[name=ful]:checked', md.el) || {}).value || 'collection';
    const summary = () => {
      const fee = ful() === 'delivery' ? deliveryFee(p, sub) || 0 : 0;
      $('#coAddrWrap', md.el).classList.toggle('hidden', ful() !== 'delivery');
      $('#coSummary', md.el).innerHTML = `<table class="t">${g.items.map((x) => `<tr><td>${esc(UI.medName(x.m))} × ${x.c.qty}</td><td class="right">${money(x.price * x.c.qty)}</td></tr>`).join('')}
        <tr><td>Delivery</td><td class="right">${ful() === 'delivery' ? (fee ? money(fee) : 'Free') : '—'}</td></tr>
        <tr><td><b>Estimated total</b></td><td class="right price">${money(sub + fee)}</td></tr></table>`;
      return fee;
    };
    $$('input[name=ful]', md.el).forEach((r) => (r.onchange = summary));
    summary();
    $('#coSend', md.el).onclick = async () => {
      const name = $('#coName', md.el).value.trim(), phone = $('#coPhone', md.el).value.trim(), address = $('#coAddr', md.el).value.trim();
      if (!name) return UI.toast('Name required', '', 'bad');
      if ((phone.match(/\d/g) || []).length < 10) return UI.toast('Valid mobile number required', 'e.g. 0300-1234567', 'bad');
      if (ful() === 'delivery' && !address) return UI.toast('Delivery address required', '', 'bad');
      let prescription = null;
      const file = $('#coRxFile', md.el).files[0];
      try {
        if (file) prescription = await UI.fileToDataUrl(file, 1000, 0.7);
        else if (S.rxImage && $('#coUseRx', md.el) && $('#coUseRx', md.el).checked) prescription = await UI.shrinkDataUrl(S.rxImage, 1000, 0.7);
      } catch (e) { return UI.toast('Could not read image', e.message, 'bad'); }
      if (hasRx && !prescription && !confirm('Some items need a prescription. Send without one? The pharmacy may reject the request.')) return;
      const fee = summary();
      S.profile = { name, phone, address }; LS.set('mf_profile', S.profile);
      let order;
      try {
      order = Store.createOrder({
        customerId: CID, customerName: name, phone, address: ful() === 'delivery' ? address : '',
        fulfilment: ful(), note: $('#coNote', md.el).value.trim(), pharmacyId: p.id,
        items: g.items.map((x) => ({ medicineId: x.m.id, name: UI.medName(x.m), qty: x.c.qty, price: x.price, rx: x.m.rx })),
        subtotal: sub, deliveryFee: fee, total: sub + fee, prescription,
      });
      } catch (e) { return UI.toast('Request not sent', e.message, 'bad'); }
      S.cart = S.cart.filter((c) => c.pharmacyId !== p.id); saveCart();
      md.close();
      UI.toast('Request sent ✔', `${order.code} sent to ${p.name}. You'll be notified when they respond.`, 'ok');
      setTab('requests');
    };
  }

  // ---------------- Ask pharmacies (inquiry) ----------------
  function openAsk(text, onlyPh) {
    const near = Object.values(nearbyMap());
    const pr = S.profile;
    const body = `
      <p class="small muted" style="margin-top:0">Can't find a medicine? Ask pharmacies directly &mdash; they'll reply with availability and price.</p>
      <label class="field">Medicine name, strength &amp; form *<input class="input" id="akMed" value="${esc(text || '')}" placeholder="e.g. Xenical 120mg capsules"></label>
      <div class="grid3" style="margin-top:10px">
        <label class="field">Quantity<input class="input" id="akQty" type="number" min="1" value="1"></label>
        <label class="field">Your name *<input class="input" id="akName" value="${esc(pr.name)}"></label>
        <label class="field">Mobile *<input class="input" id="akPhone" value="${esc(pr.phone)}" placeholder="03xx-xxxxxxx"></label>
      </div>
      <label class="field" style="margin-top:10px">Send to
        <select class="input" id="akTo">
          <option value="__all">All ${near.length} pharmacies within ${S.radius} km</option>
          ${Store.activePharmacies().map((p) => `<option value="${p.id}" ${p.id === onlyPh ? 'selected' : ''}>${esc(p.name)} (${fmtKm(km(S.loc, p))})</option>`).join('')}
        </select></label>`;
    const md = UI.modal('Ask pharmacies', body, '<button class="btn" data-x>Cancel</button><button class="btn primary" id="akSend">Send question</button>');
    $('[data-x]', md.el).onclick = md.close;
    $('#akSend', md.el).onclick = () => {
      const med = $('#akMed', md.el).value.trim(), name = $('#akName', md.el).value.trim(), phone = $('#akPhone', md.el).value.trim();
      if (!med || !name || (phone.match(/\d/g) || []).length < 10) return UI.toast('Please fill all required fields', 'Medicine, name and a valid mobile number.', 'bad');
      const to = $('#akTo', md.el).value;
      const ids = to === '__all' ? near.map((x) => x.p.id) : [to];
      if (!ids.length) return UI.toast('No pharmacies nearby', 'Increase the search radius first.', 'bad');
      S.profile = Object.assign({}, S.profile, { name, phone }); LS.set('mf_profile', S.profile);
      try {
        Store.createInquiry({ customerId: CID, customerName: name, phone, medicineText: med, qty: Math.max(1, +$('#akQty', md.el).value || 1), pharmacyIds: ids });
      } catch (e) { return UI.toast('Question not sent', e.message, 'bad'); }
      md.close();
      UI.toast('Question sent', `Sent to ${ids.length} pharmac${ids.length > 1 ? 'ies' : 'y'}.`, 'ok');
      setTab('requests');
    };
  }
  $('#askBtn').onclick = () => openAsk('');
  $('#notifyBtn').onclick = UI.askDesktopPermission;

  // ---------------- Requests tab ----------------
  function timeline(o) {
    if (['rejected', 'cancelled'].includes(o.status)) return '';
    const last = o.fulfilment === 'delivery' ? 'out_for_delivery' : 'ready';
    const steps = ['pending', 'accepted', last, 'completed'];
    const idx = steps.indexOf(o.status);
    return `<div class="timeline">${steps.map((s, i) => `<div class="st ${i <= idx ? 'on' : ''}">${i ? '<span class="bar"></span>' : ''}<span class="dot"></span>${esc(ORDER_LABELS[s])}</div>`).join('')}</div>`;
  }
  function renderRequests() {
    const orders = Store.orders().filter((o) => o.customerId === CID).sort((a, b) => b.createdAt - a.createdAt);
    const inqs = Store.inquiries().filter((q) => q.customerId === CID).sort((a, b) => b.createdAt - a.createdAt);
    const box = $('#requests');
    if (!orders.length && !inqs.length) {
      box.innerHTML = '<div class="card"><div class="empty"><div class="big">📭</div>No requests yet. Search for a medicine or upload a prescription to get started.<br><br><button class="btn primary" data-goto="search">Search medicines</button></div></div>';
      return;
    }
    box.innerHTML = (orders.length ? '<h3>Order requests</h3>' : '') + orders.map((o) => {
      const live = Store.pharmacy(o.pharmacyId);
      const p = live || { name: (o.pharmacyName || 'Pharmacy') + ' (no longer listed)' };
      return `<div class="card order"><div class="card-h">
          <div class="grow"><b>${esc(o.code)}</b> · ${live ? `<button class="linkish" data-open-ph="${o.pharmacyId}">${esc(p.name)}</button>` : esc(p.name)}
          <div class="tiny muted">${UI.fmtTime(o.createdAt)} · ${o.fulfilment === 'delivery' ? '🚚 Delivery' : '🏪 Collection'}</div></div>
          ${UI.statusPill(o.status)}</div>
        <div class="card-b">${timeline(o)}
          ${o.statusNote ? `<div class="small" style="margin:6px 0"><b>Pharmacy note:</b> ${esc(o.statusNote)}</div>` : ''}
          <table class="t">${o.items.map((it) => `<tr><td>${esc(it.name)} × ${it.qty}</td><td class="right">${money(it.price * it.qty)}</td></tr>`).join('')}
          <tr><td>Delivery</td><td class="right">${o.fulfilment === 'delivery' ? (o.deliveryFee ? money(o.deliveryFee) : 'Free') : '—'}</td></tr>
          <tr><td><b>Total</b></td><td class="right price">${money(o.total)}</td></tr></table>
          <div class="row" style="margin-top:10px">
            ${o.status === 'pending' ? `<button class="btn sm danger" data-cancel="${o.id}">Cancel request</button>` : ''}
            ${live ? `<a class="btn sm" target="_blank" rel="noopener" href="${UI.gmapsDirections(p, S.loc)}">🧭 Directions</a>` : ''}
            ${p.phone ? `<a class="btn sm" href="tel:${esc(p.phone)}">📞 Call pharmacy</a>` : ''}
            ${o.prescription ? `<button class="btn sm" data-img="${o.id}">View prescription</button>` : ''}
          </div></div></div>`;
    }).join('') + (inqs.length ? '<h3>Questions to pharmacies</h3>' : '') + inqs.map((q) => {
      const resp = q.responses || {};
      const waiting = q.pharmacyIds.filter((id) => !resp[id]).length;
      return `<div class="card order"><div class="card-h"><div class="grow"><b>"${esc(q.medicineText)}"</b> × ${q.qty}
          <div class="tiny muted">${esc(q.code)} · ${UI.fmtTime(q.createdAt)} · sent to ${q.pharmacyIds.length} pharmac${q.pharmacyIds.length > 1 ? 'ies' : 'y'}</div></div>
          ${waiting ? `<span class="pill warn">Waiting for ${waiting}</span>` : '<span class="pill ok">All replied</span>'}</div>
        <div class="card-b">${Object.keys(resp).length ? `<table class="t">${Object.entries(resp).sort((a, b) => (b[1].available - a[1].available) || ((a[1].price || 0) - (b[1].price || 0))).map(([pid, r]) => {
          const p = Store.pharmacy(pid) || { name: 'Pharmacy' };
          return `<tr><td><button class="linkish" data-open-ph="${pid}">${esc(p.name)}</button><div class="tiny muted">${UI.timeAgo(r.at)}${p.lat ? ' · ' + fmtKm(km(S.loc, p)) : ''}</div></td>
            <td>${r.available ? '<span class="pill ok">Available</span>' : '<span class="pill bad">Not available</span>'}</td>
            <td class="price">${r.available && r.price ? money(r.price) : ''}</td><td class="small">${esc(r.note || '')}</td>
            <td>${r.available ? `<button class="btn sm" data-focus-ph="${pid}">📍 Map</button>` : ''}</td></tr>`;
        }).join('')}</table>` : '<span class="muted small">No replies yet &mdash; you will be notified.</span>'}</div></div>`;
    }).join('');
    $$('[data-cancel]', box).forEach((b) => (b.onclick = () => { if (confirm('Cancel this request?')) Store.setOrderStatus(b.dataset.cancel, 'cancelled', 'Cancelled by customer'); }));
    $$('[data-img]', box).forEach((b) => (b.onclick = () => UI.showImage(Store.order(b.dataset.img).prescription)));
  }
  function renderBadge() {
    const n = Store.unread(ME);
    $('#reqBadge').textContent = n;
    $('#reqBadge').classList.toggle('hidden', !n);
  }

  // ---------------- Prescription / OCR ----------------
  function setStep(n) {
    $$('#rxSteps span').forEach((s) => { const k = +s.dataset.s; s.className = k < n ? 'done' : k === n ? 'on' : ''; });
  }
  const drop = $('#drop'), rxFile = $('#rxFile');
  drop.onclick = () => rxFile.click();
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) handleRxFile(e.dataTransfer.files[0]); };
  rxFile.onchange = () => { if (rxFile.files[0]) handleRxFile(rxFile.files[0]); rxFile.value = ''; };
  $('#rxSample').onclick = () => startOcr(samplePrescription());
  $('#rxText').oninput = () => { $('#rxFind').disabled = !$('#rxText').value.trim(); };
  $('#rxFind').onclick = findRxMedicines;

  async function handleRxFile(file) {
    if (!file.type.startsWith('image/')) return UI.toast('Please upload an image', 'JPG or PNG photo of the prescription.', 'bad');
    try { startOcr(await UI.fileToDataUrl(file, 1800, 0.9)); } catch (e) { UI.toast('Could not read image', e.message, 'bad'); }
  }

  // ---- Reading the prescription: Claude AI first (if the server has a key), then in-browser OCR ----
  let aiStatus = null;
  async function aiAvailable() {
    if (aiStatus === null) {
      try { const r = await fetch('api/status', { cache: 'no-store' }); aiStatus = r.ok && (await r.json()).ai === true; } catch (e) { aiStatus = false; }
    }
    return aiStatus;
  }
  function progress(label, pct) {
    $('#rxProg').classList.remove('hidden');
    $('#rxProgLabel').textContent = label;
    $('#rxProgPct').textContent = pct == null ? '' : pct + '%';
    $('#rxProgBar').style.width = (pct == null ? 100 : pct) + '%';
    $('#rxProgBar').style.opacity = pct == null ? '.5' : '1';
  }

  async function readWithAI(dataUrl) {
    progress('Claude AI is reading your prescription…', null);
    const image = await UI.shrinkDataUrl(dataUrl, 1568, 0.85);
    const r = await fetch('api/read-prescription', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'AI reading failed');
    return data;
  }

  // Simple clean-up for photos: grayscale, stretch contrast, upscale small images.
  function preprocess(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.max(1, Math.min(2.5, 2000 / Math.max(img.width, img.height)));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0, c.width, c.height);
        const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
        let lo = 255, hi = 0;
        for (let i = 0; i < p.length; i += 4) { const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; p[i] = g; if (g < lo) lo = g; if (g > hi) hi = g; }
        const span = Math.max(1, hi - lo);
        for (let i = 0; i < p.length; i += 4) { const v = Math.max(0, Math.min(255, ((p[i] - lo) / span) * 255 * 1.15 - 10)); p[i] = p[i + 1] = p[i + 2] = v; }
        x.putImageData(d, 0, 0);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  async function tesseractPass(image, psm, label) {
    const worker = await Tesseract.createWorker('eng', 1, {
      logger: (m) => { if (m.status === 'recognizing text') progress(label, Math.round((m.progress || 0) * 100)); },
    });
    try {
      if (psm) await worker.setParameters({ tessedit_pageseg_mode: psm });
      const res = await worker.recognize(image);
      return { text: res.data.text.trim(), confidence: res.data.confidence };
    } finally { await worker.terminate(); }
  }

  async function readWithTesseract(dataUrl) {
    if (!window.Tesseract) throw new Error('OCR engine not loaded – check your internet connection.');
    progress('Loading OCR engine…', 0);
    const a = await tesseractPass(dataUrl, null, 'Reading text (pass 1 of 2)…');
    const countA = Match.fromText(a.text, Store.medicines()).items.length;
    if (countA >= 2) return a;
    // Few medicines found: try again on an enhanced image, reading it as one column of lines.
    const b = await tesseractPass(await preprocess(dataUrl), '4', 'Enhancing photo and re-reading (pass 2 of 2)…');
    return Match.fromText(b.text, Store.medicines()).items.length > countA ? b : a;
  }

  async function startOcr(dataUrl) {
    S.rxImage = dataUrl;
    $('#rxImg').src = dataUrl; $('#rxImg').classList.remove('hidden');
    $('#rxItems').innerHTML = ''; $('#rxCompare').innerHTML = '';
    $('#rxText').value = '';
    setStep(2);
    $('#rxFind').disabled = true;
    S.rxFromAI = false;
    try {
      if (await aiAvailable()) {
        try {
          const data = await readWithAI(dataUrl);
          if (!data.is_prescription && !data.medicines.length) {
            UI.toast('This does not look like a prescription', 'Please upload a clear photo of the prescription, or type the medicine names.', 'bad');
            return;
          }
          // one medicine per line, so every medicine is searched
          $('#rxText').value = data.medicines.map((m) =>
            [m.name, m.strength, m.form].filter(Boolean).join(' ') + (m.legible ? '' : ' (unclear)') + (m.directions ? ' — ' + m.directions : '')).join('\n');
          S.rxFromAI = true;
          const unclear = data.medicines.filter((m) => !m.legible).length;
          UI.toast(`Claude AI found ${data.medicines.length} medicine(s)`, unclear ? `${unclear} could not be read clearly – please check them.` : 'Please review the list before searching.', 'ok');
        } catch (e) {
          console.warn('AI reading failed, falling back to OCR:', e);
          UI.toast('AI reading unavailable', e.message + ' Using basic OCR instead.', 'bad');
        }
      }
      if (!S.rxFromAI) {
        const res = await readWithTesseract(dataUrl);
        $('#rxText').value = res.text;
        UI.toast('Text extracted (basic OCR)', `Confidence ${Math.round(res.confidence)}%. Handwriting is often misread – please check and correct the text.`, 'ok');
      }
      $('#rxFind').disabled = !$('#rxText').value.trim();
      findRxMedicines();
    } catch (e) {
      console.error(e);
      UI.toast('Could not read the prescription', (e.message || '') + ' Type the medicine names in the box instead (one per line).', 'bad');
      $('#rxText').focus();
    } finally { $('#rxProg').classList.add('hidden'); }
  }

  function findRxMedicines() {
    const text = $('#rxText').value;
    const res = Match.fromText(text, Store.medicines(), { everyLineIsMedicine: S.rxFromAI });
    S.rxItems = res.items.map((it) => Object.assign(it, { on: true, qty: 1 }));
    S.rxUnmatched = res.unmatched;
    setStep(3);
    renderRxItems();
  }

  // Detected-medicine list (state lives in S.rxItems so manual additions survive re-renders)
  function renderRxItems() {
    const box = $('#rxItems');
    const un = S.rxUnmatched || [];
    box.innerHTML = `<div class="card"><div class="card-h"><h3 class="grow">Medicines from your prescription (${S.rxItems.length})</h3>
        <span class="small muted">Untick anything wrong · choose the right strength · set quantity</span></div>
      ${S.rxItems.length ? `<div class="tablewrap"><table class="t stack-sm rxitems"><thead><tr><th></th><th>Medicine</th><th>Read from</th><th>Qty (packs)</th><th></th></tr></thead><tbody>
      ${S.rxItems.map((it, i) => `<tr><td><input type="checkbox" data-rx-on="${i}" ${it.on ? 'checked' : ''}></td>
        <td class="grow-cell"><select class="input" data-rx-sel="${i}" style="min-width:180px">${it.options.map((m) => `<option value="${m.id}" ${m.id === it.selectedId ? 'selected' : ''}>${esc(UI.medName(m))}</option>`).join('')}</select></td>
        <td class="small muted full" data-l="Read from">${esc(it.line)}</td>
        <td data-l="Qty (packs)"><input type="number" class="inv-input" style="width:64px" min="1" max="20" value="${it.qty}" data-rx-qty="${i}"></td>
        <td><button class="btn sm ghost" data-rx-rm="${i}" title="Remove">✕</button></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="card-b small muted">No known medicine names were recognised automatically. Fix the text above or add them below.</div>'}
      ${un.length ? `<div class="card-b" style="border-top:1px solid var(--line)"><b class="small">⚠ Lines we couldn't match to a medicine (${un.length})</b>
        <div class="tiny muted">The AI may have misread these, or the medicine isn't in our catalogue. Correct the text above, add the medicine below, or ask pharmacies.</div>
        ${un.map((l) => `<div class="row small" style="margin-top:6px"><span class="grow">“${esc(l)}”</span><button class="btn sm" data-ask="${esc(l)}">Ask pharmacies</button></div>`).join('')}</div>` : ''}
      <div class="card-b" style="border-top:1px solid var(--line);position:relative">
        <div class="row"><input class="input grow" id="rxAddQ" placeholder="➕ Add a missing medicine (type name, e.g. Lipitor)" autocomplete="off">
        <button class="btn primary" id="rxCmp">Compare pharmacies &rarr;</button></div>
        <div id="rxAddSug" class="suggest hidden" style="top:58px;left:16px;right:16px"></div>
        <div class="tiny muted" style="margin-top:6px">AI only reads text. It does not check doses or approve prescriptions.</div>
      </div></div>`;
    $$('[data-rx-on]', box).forEach((el) => (el.onchange = () => { S.rxItems[+el.dataset.rxOn].on = el.checked; compareRx(); }));
    $$('[data-rx-sel]', box).forEach((el) => (el.onchange = () => { S.rxItems[+el.dataset.rxSel].selectedId = el.value; compareRx(); }));
    $$('[data-rx-qty]', box).forEach((el) => (el.onchange = () => { S.rxItems[+el.dataset.rxQty].qty = Math.max(1, Math.min(20, +el.value || 1)); compareRx(); }));
    $$('[data-rx-rm]', box).forEach((el) => (el.onclick = () => { S.rxItems.splice(+el.dataset.rxRm, 1); renderRxItems(); }));
    $$('[data-ask]', box).forEach((b) => (b.onclick = () => openAsk(b.dataset.ask)));
    $('#rxCmp').onclick = () => { compareRx(); $('#rxCompare').scrollIntoView({ behavior: 'smooth' }); };
    const addQ = $('#rxAddQ'), addSug = $('#rxAddSug');
    addQ.oninput = () => {
      const list = Match.search(addQ.value, Store.medicines()).slice(0, 8);
      addSug.innerHTML = list.map((m) => `<div data-addmed="${m.id}"><b>${esc(UI.medName(m))}</b> <span class="muted small">· ${esc(m.generic)}</span></div>`).join('');
      addSug.classList.toggle('hidden', !addQ.value.trim() || !list.length);
    };
    addQ.onblur = () => setTimeout(() => addSug.classList.add('hidden'), 150);
    addSug.onmousedown = (e) => {
      const d = e.target.closest('[data-addmed]');
      if (!d) return;
      e.preventDefault();
      const m = Store.medicine(d.dataset.addmed);
      if (S.rxItems.some((x) => x.selectedId === m.id)) return UI.toast('Already in the list', UI.medName(m));
      S.rxItems.push({ key: 'manual:' + m.id, label: m.brand, line: 'Added by you', options: Store.medicines().filter((x) => x.brand === m.brand), selectedId: m.id, on: true, qty: 1 });
      renderRxItems();
    };
    compareRx();
  }

  function selectedRx() {
    return S.rxItems.filter((x) => x.on).map((x) => ({ medId: x.selectedId, qty: x.qty }));
  }

  // Rank every nearby pharmacy: most prescription medicines available first, then cheapest total.
  function compareRx() {
    const sel = selectedRx();
    const box = $('#rxCompare');
    if (!sel.length) { box.innerHTML = ''; return; }
    setStep(4);
    const near = nearbyMap();
    const all = Object.values(near).map(({ p, dist }) => {
      const lines = sel.map((s) => {
        const inv = Store.stockOf(p.id, s.medId);
        const ok = !!(inv && inv.stock >= 1);
        return { s, m: Store.medicine(s.medId), inv, ok, cost: ok ? inv.price * s.qty : 0 };
      });
      const have = lines.filter((l) => l.ok);
      const sub = have.reduce((a, l) => a + l.cost, 0);
      const fee = deliveryFee(p, sub);
      return { p, dist, lines, have, sub, fee, total: sub + (fee || 0) };
    });
    const rows = all.filter((r) => r.have.length)
      .sort((a, b) => b.have.length - a.have.length || a.total - b.total || a.dist - b.dist);
    const none = all.length - rows.length;
    const fullCount = rows.filter((r) => r.have.length === sel.length).length;

    // cheapest source per medicine (to buy each item separately)
    const per = sel.map((s) => {
      const os = offers(s.medId, near).filter((o) => o.inv.stock > 0).sort((a, b) => a.inv.price - b.inv.price);
      return { s, m: Store.medicine(s.medId), best: os[0] };
    });

    const card = (r, i) => `<div class="card" style="margin-bottom:12px;${i === 0 ? 'border-color:#16a34a;box-shadow:0 0 0 2px #bbf7d0' : ''}">
      <div class="card-h">
        <span class="pill ${i === 0 ? 'ok' : ''}" style="font-size:14px">#${i + 1}</span>
        <div class="grow"><button class="linkish" style="font-size:16px" data-open-ph="${r.p.id}">${esc(r.p.name)}</button>
          <div class="tiny muted">${fmtKm(r.dist)} · ${esc(r.p.address)} · ${esc(r.p.hours)}</div></div>
        <span class="pill ${r.have.length === sel.length ? 'ok' : 'warn'}" style="font-size:13px">${r.have.length} of ${sel.length} medicines available</span>
        ${i === 0 ? '<span class="pill ok">⭐ Best match</span>' : ''}
      </div>
      <div class="tablewrap"><table class="t"><tbody>
        ${r.lines.map((l) => `<tr>
          <td style="width:28px">${l.ok ? '<span style="color:var(--ok);font-weight:800">✓</span>' : '<span style="color:var(--bad);font-weight:800">✗</span>'}</td>
          <td>${esc(UI.medName(l.m))} <span class="muted">× ${l.s.qty}</span></td>
          <td>${l.ok ? UI.stockPill(l.inv.stock) : `<span class="pill bad">${l.inv ? 'Out of stock' : 'Not available'}</span>`}</td>
          <td class="right price nowrap">${l.ok ? money(l.cost) : '—'}</td></tr>`).join('')}
        <tr><td></td><td>Medicines subtotal</td><td></td><td class="right price">${money(r.sub)}</td></tr>
        <tr><td></td><td>Delivery</td><td></td><td class="right nowrap">${feeText(r.fee)}</td></tr>
        <tr><td></td><td><b>Total</b></td><td></td><td class="right price" style="font-size:16px">${money(r.total)}</td></tr>
      </tbody></table></div>
      <div class="card-b row">
        <button class="btn primary" data-rx-req="${r.p.id}">Request ${r.have.length === sel.length ? 'all' : r.have.length} medicine${r.have.length > 1 ? 's' : ''} from here</button>
        <button class="btn" data-focus-ph="${r.p.id}">📍 Show on map</button>
        <a class="btn" target="_blank" rel="noopener" href="${UI.gmapsDirections(r.p, S.loc)}">🧭 Directions</a>
      </div></div>`;

    box.innerHTML = `<div style="margin-top:16px">
      <div class="row between" style="margin-bottom:10px"><h3 style="margin:0">Pharmacies ranked for your prescription</h3>
        <span class="small muted">${sel.length} medicine(s) · within ${S.radius} km · most medicines first, then cheapest total</span></div>
      <div class="small" style="margin-bottom:10px">${fullCount ? `<span class="pill ok">${fullCount} pharmac${fullCount > 1 ? 'ies have' : 'y has'} everything</span>` : '<span class="pill warn">No single pharmacy has every medicine</span>'}
        ${none ? ` <span class="muted">· ${none} nearby pharmac${none > 1 ? 'ies have' : 'y has'} none of these</span>` : ''}</div>
      ${rows.length ? rows.map(card).join('') : `<div class="card"><div class="card-b muted">None of these medicines are in stock within ${S.radius} km. Try a larger radius or ask pharmacies.</div></div>`}
      <div class="card"><div class="card-h"><h3 class="grow">Or buy each medicine where it's cheapest</h3></div>
        <div class="tablewrap"><table class="t">${per.map((x) => `<tr><td>${esc(UI.medName(x.m))} × ${x.s.qty}</td>
          <td>${x.best ? `<button class="linkish" data-open-ph="${x.best.p.id}">${esc(x.best.p.name)}</button> <span class="tiny muted">${fmtKm(x.best.dist)}</span>` : '<span class="pill bad">Not available nearby</span>'}</td>
          <td class="right price">${x.best ? money(x.best.inv.price * x.s.qty) : ''}</td>
          <td>${x.best ? `<button class="btn sm" data-add="${x.best.p.id}::${x.m.id}">+ Add</button>` : `<button class="btn sm" data-ask="${esc(UI.medName(x.m))}">Ask</button>`}</td></tr>`).join('')}</table></div></div></div>`;
    $$('[data-rx-req]', box).forEach((b) => (b.onclick = () => {
      const r = rows.find((x) => x.p.id === b.dataset.rxReq);
      r.have.forEach(({ s }) => {
        const ex = S.cart.find((c) => c.pharmacyId === r.p.id && c.medicineId === s.medId);
        if (ex) ex.qty = s.qty; else S.cart.push({ pharmacyId: r.p.id, medicineId: s.medId, qty: s.qty });
      });
      saveCart();
      openCheckout(r.p.id);
    }));
    $$('[data-ask]', box).forEach((b) => (b.onclick = () => openAsk(b.dataset.ask)));
  }

  // Generates a clean printed sample prescription so the OCR flow can be demoed.
  function samplePrescription() {
    const c = document.createElement('canvas');
    c.width = 1000; c.height = 1200;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#0f766e'; x.fillRect(0, 0, c.width, 14);
    x.fillStyle = '#111';
    x.font = 'bold 40px Arial'; x.fillText('Dr. Ayesha Khan (Sample)', 60, 90);
    x.font = '26px Arial'; x.fillText('MBBS, FCPS - General Physician', 60, 130);
    x.fillText('City Clinic, Islamabad', 60, 166);
    x.fillText('Date: 28-11-2026', 700, 166);
    x.fillRect(60, 195, 880, 3);
    x.fillText('Patient: Sample Patient        Age: 45', 60, 245);
    x.font = 'bold 64px Georgia'; x.fillText('Rx', 60, 340);
    x.font = '32px Arial';
    const lines = [
      '1. Tab. Augmentin 625mg    1+0+1 for 5 days',
      '2. Tab. Panadol 500mg    when needed',
      '3. Cap. Risek 20mg    before breakfast',
      '4. Tab. Glucophage 500mg    1+0+1 with meals',
      '5. Syp. Brufen 100mg/5ml    5ml three times',
    ];
    lines.forEach((l, i) => x.fillText(l, 80, 420 + i * 80));
    x.font = 'italic 26px Arial'; x.fillText('Signature: ________________', 560, 1100);
    return c.toDataURL('image/png');
  }

  // ---------------- Live updates ----------------
  UI.watchNotifications(ME, (n) => {
    UI.toast(n.title, n.body, 'bell'); UI.beep(); UI.desktopNotify(n.title, n.body);
    if (S.tab === 'requests') Store.markRead(ME);
  });
  Store.onChange(() => {
    renderBadge();
    if (S.tab === 'requests') renderRequests();
    if (S.tab === 'search') { renderResults(); renderMap(); }
    if (S.tab === 'rx' && S.rxItems.length) compareRx(); // live stock/price changes re-rank pharmacies
  });

  $('#resetBtn').onclick = () => {
    if (!confirm('Reset all demo data (pharmacies, stock, orders, questions)?')) return;
    Store.reset(); S.cart = []; saveCart(); UI.toast('Demo data reset', '', 'ok');
  };

  // ---------------- Init ----------------
  $('#locLabel').textContent = S.loc.label;
  initMap();
  renderResults(); renderCartFab(); renderBadge();
  window.MF = { openPharmacy, focusPharmacy };
  // direct demo link: index.html#sample opens the prescription tab with the sample prescription
  const openSampleFromHash = () => { if (location.hash === '#sample') { setTab('rx'); startOcr(samplePrescription()); } };
  window.addEventListener('hashchange', openSampleFromHash);
  openSampleFromHash();
})();
