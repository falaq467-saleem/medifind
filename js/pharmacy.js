/* Pharmacy portal: stock & price upload, order requests, customer questions, notifications. */
(function () {
  const { esc, money, $, $$ } = UI;
  const SESSION = 'mf_ph_session';
  const S = { ph: null, view: 'dash', invQ: '', invFilter: 'all', ordFilter: 'pending', suppress: false, pendingRender: false };
  const ME = () => 'pharmacy:' + S.ph;
  const getSession = () => { try { return localStorage.getItem(SESSION); } catch (e) { return null; } };
  const setSession = (v) => { try { v ? localStorage.setItem(SESSION, v) : localStorage.removeItem(SESSION); } catch (e) { /* ignore */ } };

  // ======================= LOGIN / REGISTER =======================
  let rgMap = null, rgMarker = null, rgLoc = null, rgCert = null;
  function showLogin() {
    $('#login').classList.remove('hidden'); $('#portal').classList.add('hidden');
    ['#bellBtn', '#logoutBtn'].forEach((s) => $(s).classList.add('hidden'));
    $('#whoami').textContent = '';
    if (!rgMap && window.L) {
      rgMap = L.map('rgMap').setView([33.6844, 73.0479], 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(rgMap);
      rgMap.on('click', (e) => setRgLoc(e.latlng.lat, e.latlng.lng));
    }
  }
  function setRgLoc(lat, lng) {
    rgLoc = { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
    if (rgMarker) rgMarker.setLatLng([lat, lng]); else rgMarker = L.marker([lat, lng]).addTo(rgMap);
    $('#rgLatLng').textContent = `Pinned at ${rgLoc.lat}, ${rgLoc.lng}`;
  }
  $('#rgGps').onclick = () => {
    if (!navigator.geolocation) return UI.toast('Not supported', '', 'bad');
    navigator.geolocation.getCurrentPosition((p) => { setRgLoc(p.coords.latitude, p.coords.longitude); rgMap.setView([p.coords.latitude, p.coords.longitude], 16); },
      (e) => UI.toast('Location unavailable', e.message + ' – click on the map instead.', 'bad'), { enableHighAccuracy: true, timeout: 12000 });
  };

  // ---- login with licence number + password, locked for 5 minutes after 5 failed attempts ----
  const LOCK_KEY = 'mf_login_fail';
  const getFails = () => { try { return JSON.parse(localStorage.getItem(LOCK_KEY)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } };
  const setFails = (v) => { try { localStorage.setItem(LOCK_KEY, JSON.stringify(v)); } catch (e) { /* ignore */ } };
  $('#lgBtn').onclick = () => {
    const f = getFails();
    if (f.until > Date.now()) return UI.toast('Too many failed attempts', `Try again in ${Math.ceil((f.until - Date.now()) / 60000)} minute(s).`, 'bad');
    const p = Store.findPharmacyByLicense($('#lgLic').value);
    if (!p || !Store.checkPharmacyPassword(p.id, $('#lgPw').value)) {
      const n = (f.until && f.until <= Date.now() ? 0 : f.n) + 1;
      setFails({ n, until: n >= 5 ? Date.now() + 5 * 60000 : 0 });
      return UI.toast('Login failed', n >= 5 ? 'Login locked for 5 minutes.' : `License number or password is incorrect (${5 - n} attempt(s) left).`, 'bad');
    }
    setFails({ n: 0, until: 0 });
    $('#lgPw').value = '';
    login(p.id);
  };
  $('#lgPw').onkeydown = (e) => { if (e.key === 'Enter') $('#lgBtn').click(); };

  // ---- registration ----
  $('#rgCert').onchange = async () => {
    const file = $('#rgCert').files[0];
    rgCert = null; $('#rgCertPrev').classList.add('hidden');
    if (!file) return;
    if (!file.type.startsWith('image/')) return UI.toast('Upload an image', 'A photo (JPG/PNG) or scan of your license.', 'bad');
    try { rgCert = await UI.fileToDataUrl(file, 1400, 0.75); $('#rgCertPrev').src = rgCert; $('#rgCertPrev').classList.remove('hidden'); }
    catch (e) { UI.toast('Could not read image', e.message, 'bad'); }
  };

  const normLic = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');
  const licKey = (s) => normLic(s).replace(/[^A-Z0-9]/g, '');
  const licenseTaken = (lic, exceptId) => Store.pharmacies().some((p) => p.id !== exceptId && p.licenseNo && licKey(p.licenseNo) === licKey(lic));
  const nameWords = (s) => String(s || '').toLowerCase().replace(/pharmacy|medical|store|chemists?|hall|\(.*?\)/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const namesMatch = (a, b) => { const A = nameWords(a), B = new Set(nameWords(b)); return !A.length || !B.size || A.some((w) => B.has(w)); };

  // Read the certificate with Claude (if the server has it) and compare it with what was typed.
  // Returns { ok, check, problems[] } – check is stored for the admin team to see.
  async function checkCertificate(cert, licNo, name, expiry) {
    let ai = false;
    try { const r = await fetch('api/status', { cache: 'no-store' }); ai = r.ok && (await r.json()).ai === true; } catch (e) { /* static hosting */ }
    if (!ai) return { ok: true, problems: [], check: { ai: false, at: Date.now() } };
    let data;
    try {
      const r = await fetch('api/read-license', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: cert }) });
      data = await r.json();
      if (!r.ok) throw new Error(data.error || 'failed');
    } catch (e) {
      return { ok: true, problems: [], check: { ai: false, error: e.message, at: Date.now() } };
    }
    const problems = [];
    const numberMatch = !!data.license_number && licKey(data.license_number) === licKey(licNo);
    const nameMatch = namesMatch(name, data.pharmacy_name);
    const expiryRead = data.valid_until || '';
    const expiredOnCert = !!expiryRead && new Date(expiryRead + 'T23:59:59') < new Date();
    if (!data.is_drug_sale_license) problems.push('The uploaded document does not look like a drug sale license.');
    if (data.license_number && !numberMatch) problems.push(`The license number on the certificate reads "${data.license_number}", but you entered "${licNo}".`);
    if (!data.license_number) problems.push('The license number could not be read on the certificate.');
    if (expiredOnCert) problems.push(`The certificate shows it expired on ${expiryRead}.`);
    if (data.pharmacy_name && !nameMatch) problems.push(`The pharmacy name on the certificate reads "${data.pharmacy_name}".`);
    const hard = !data.is_drug_sale_license || expiredOnCert;
    return {
      ok: !hard, problems,
      check: { ai: true, at: Date.now(), extracted: data, numberMatch, nameMatch, expiryOnCert: expiryRead, expiryMatches: !expiryRead || !expiry || expiryRead === expiry },
    };
  }

  $('#rgBtn').onclick = async () => {
    const v = (id) => $(id).value.trim();
    if (!v('#rgName') || !v('#rgOwner') || !v('#rgPhone') || !v('#rgAddr') || !v('#rgCity')) return UI.toast('Please fill all required fields', '', 'bad');
    const lic = normLic(v('#rgLic'));
    if (lic.length < 5) return UI.toast('Drug sale license number required', 'Enter the license number exactly as printed on your license.', 'bad');
    if (licenseTaken(lic)) return UI.toast('License already registered', 'This drug sale license is already linked to a pharmacy. Contact the MediFind team if you think this is wrong.', 'bad');
    if (!v('#rgLicExp')) return UI.toast('License expiry date required', '', 'bad');
    if (new Date(v('#rgLicExp') + 'T23:59:59') < new Date()) return UI.toast('License expired', 'Please renew your drug sale license before registering.', 'bad');
    if (!rgCert) return UI.toast('Upload your drug sale license', 'A clear photo or scan of the license certificate is required.', 'bad');
    if (!rgLoc) return UI.toast('Shop location needed', 'Click on the map to place your pharmacy pin.', 'bad');
    if (v('#rgPw').length < 8) return UI.toast('Password must be at least 8 characters', '', 'bad');
    if (v('#rgPw') !== v('#rgPw2')) return UI.toast('Passwords do not match', '', 'bad');
    if (!$('#rgDeclare').checked) return UI.toast('Please confirm the declaration', '', 'bad');

    const btn = $('#rgBtn');
    btn.disabled = true; btn.textContent = 'Checking your license…';
    let res;
    try { res = await checkCertificate(rgCert, lic, v('#rgName'), v('#rgLicExp')); }
    finally { btn.disabled = false; btn.textContent = 'Submit for verification'; }
    if (!res.ok) {
      return UI.modal('License could not be accepted', `<ul>${res.problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        <p class="small muted">Please upload a clear photo of your valid drug sale license.</p>`);
    }
    if (res.problems.length && !confirm('We found possible problems with your license:\n\n• ' + res.problems.join('\n• ') +
      '\n\nPress OK to submit anyway for manual review, or Cancel to fix your details.')) return;

    const p = Store.addPharmacy({
      name: v('#rgName'), owner: v('#rgOwner'), phone: v('#rgPhone'), address: v('#rgAddr'), city: v('#rgCity'),
      hours: v('#rgHours') || '—', deliveryAvailable: $('#rgDel').checked, deliveryCharge: +v('#rgFee') || 0,
      freeDeliveryAbove: +v('#rgFree') || 0, lat: rgLoc.lat, lng: rgLoc.lng,
      licenseNo: lic, licenseExpiry: v('#rgLicExp'), licenseImage: rgCert, licenseCheck: res.check,
      ...window.makePassword(v('#rgPw')),
    });
    $('#rgPw').value = ''; $('#rgPw2').value = '';
    UI.toast('Application submitted', 'The MediFind team will verify your license. You can set up your stock meanwhile.', 'ok');
    login(p.id); setView('inv');
  };

  function login(id) {
    S.ph = id; setSession(id);
    $('#login').classList.add('hidden'); $('#portal').classList.remove('hidden');
    ['#bellBtn', '#logoutBtn'].forEach((s) => $(s).classList.remove('hidden'));
    const p = Store.pharmacy(id);
    $('#whoami').innerHTML = `Logged in as <b>${esc(p.name)}</b>`;
    startWatching();
    renderBadges(); render();
  }
  $('#logoutBtn').onclick = () => { setSession(null); location.reload(); };

  // Status banner shown on every page of the portal until the pharmacy is approved.
  function statusBanner(p) {
    const expired = p.licenseExpiry && new Date(p.licenseExpiry + 'T23:59:59') < new Date();
    const box = (cls, html) => `<div class="card" style="margin-bottom:14px;border-color:${cls}"><div class="card-b">${html}</div></div>`;
    if (p.status === 'pending') return box('#f59e0b', `<b>⏳ Your license is being verified.</b>
      <div class="small">Customers cannot see your pharmacy or send orders yet. The MediFind team checks your drug sale license with the licensing authority, usually within 1–2 working days. Meanwhile you can add your stock and prices.</div>`);
    if (p.status === 'rejected') return box('#ef4444', `<b>❌ Your application was rejected.</b>
      <div class="small">Reason: ${esc(p.reviewNote || 'not given')}. Correct your details and upload your license again in <b>Profile</b> to resubmit.</div>`);
    if (p.status === 'suspended') return box('#ef4444', `<b>⛔ Your pharmacy is suspended.</b>
      <div class="small">Reason: ${esc(p.reviewNote || 'not given')}. Customers cannot see your pharmacy. Contact the MediFind team.</div>`);
    if (expired) return box('#ef4444', `<b>⚠ Your drug sale license has expired.</b>
      <div class="small">Your pharmacy is hidden from customers. Upload your renewed license in <b>Profile</b> to be re-verified.</div>`);
    return '';
  }

  // ======================= NAV =======================
  $$('#side button').forEach((b) => (b.onclick = () => setView(b.dataset.view)));
  function setView(v) {
    S.view = v;
    $$('#side button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function render() {
    if (!S.ph) return;
    S.pendingRender = false;
    ({ dash: renderDash, inv: renderInv, orders: renderOrders, asks: renderAsks, profile: renderProfile })[S.view]();
    const p = Store.pharmacy(S.ph);
    if (p) $('#view').insertAdjacentHTML('afterbegin', statusBanner(p));
  }

  const myOrders = () => Store.orders().filter((o) => o.pharmacyId === S.ph).sort((a, b) => b.createdAt - a.createdAt);
  const myAsks = () => Store.inquiries().filter((q) => q.pharmacyIds.includes(S.ph)).sort((a, b) => {
    const ua = !(a.responses || {})[S.ph], ub = !(b.responses || {})[S.ph];
    return (ub - ua) || b.createdAt - a.createdAt;
  });
  const myInv = () => Store.inventory(S.ph).map((i) => ({ i, m: Store.medicine(i.medicineId) })).filter((x) => x.m);

  function renderBadges() {
    if (!S.ph) return;
    const pend = myOrders().filter((o) => o.status === 'pending').length;
    const asks = myAsks().filter((q) => !(q.responses || {})[S.ph]).length;
    const unread = Store.unread(ME());
    [['#ordBadge', pend], ['#askBadge', asks], ['#bellCount', unread]].forEach(([s, n]) => { $(s).textContent = n; $(s).classList.toggle('hidden', !n); });
    document.title = (pend + asks ? `(${pend + asks}) ` : '') + 'MediFind – Pharmacy Portal';
  }

  // ======================= DASHBOARD =======================
  function renderDash() {
    const p = Store.pharmacy(S.ph);
    const inv = myInv();
    const low = inv.filter((x) => x.i.stock > 0 && x.i.stock < 5), out = inv.filter((x) => x.i.stock <= 0);
    const orders = myOrders();
    const pend = orders.filter((o) => o.status === 'pending');
    const asks = myAsks().filter((q) => !(q.responses || {})[S.ph]);
    const done = orders.filter((o) => ['accepted', 'ready', 'out_for_delivery', 'completed'].includes(o.status));
    const notes = Store.notifications(ME()).slice(-8).reverse();
    $('#view').innerHTML = `
      <div class="welcome"><div class="stat" style="padding:0"><div class="si">🏪</div></div>
        <div class="grow"><div class="tiny muted">Welcome back</div><h2>${esc(p.name)}</h2></div>
        <button class="btn sm" id="deskBtn">🔔 Enable desktop alerts</button></div>
      ${licenseBanner(p)}
      <div class="stats">
        <div class="card stat"><div class="si">💊</div><div><div class="n">${inv.length}</div><div class="l">Medicines listed</div></div></div>
        <div class="card stat c-warn"><div class="si">📦</div><div><div class="n" style="color:var(--warn)">${low.length + out.length}</div><div class="l">Low / out of stock</div></div></div>
        <div class="card stat c-bad"><div class="si">🧾</div><div><div class="n" style="color:${pend.length ? 'var(--bad)' : 'inherit'}">${pend.length}</div><div class="l">New order requests</div></div></div>
        <div class="card stat c-info"><div class="si">❓</div><div><div class="n">${asks.length}</div><div class="l">Unanswered questions</div></div></div>
      </div>
      <div class="grid2">
        <div class="card"><div class="card-h"><h3 class="grow">Latest activity</h3><span class="small muted">${done.length} accepted order(s) · ${money(done.reduce((a, o) => a + o.total, 0))}</span></div>
          <div class="card-b">${notes.length ? notes.map((n) => `<div style="padding:6px 0;border-bottom:1px solid #f1f5f9">
            ${n.read ? '' : '<span class="pill warn">new</span> '}<b>${esc(n.title)}</b><div class="small muted">${esc(n.body)} · ${UI.timeAgo(n.createdAt)}</div></div>`).join('')
            : '<div class="muted small">No activity yet. Customer orders and questions will appear here instantly.</div>'}</div></div>
        <div class="card"><div class="card-h"><h3 class="grow">Needs restocking</h3><button class="btn sm" id="seeLow">Manage stock</button></div>
          <div class="card-b">${[...out, ...low].slice(0, 10).map((x) => `<div class="row between" style="padding:4px 0">
            <span>${esc(UI.medName(x.m))}</span>${UI.stockPill(x.i.stock)}</div>`).join('') || '<div class="muted small">All stock levels look good.</div>'}</div></div>
      </div>`;
    $('#deskBtn').onclick = UI.askDesktopPermission;
    $('#seeLow').onclick = () => { S.invFilter = 'low'; setView('inv'); };
  }

  function licenseBanner(p) {
    const days = p.licenseExpiry ? Math.ceil((new Date(p.licenseExpiry) - new Date()) / 86400000) : null;
    let warn = '';
    if (!p.licenseNo) warn = '<span class="pill bad">License number missing – add it in Profile</span>';
    else if (days !== null && days < 0) warn = '<span class="pill bad">License expired – renew and update your profile</span>';
    else if (days !== null && days <= 30) warn = `<span class="pill warn">License expires in ${days} day(s)</span>`;
    return `<div class="card" style="margin-bottom:14px"><div class="card-b row">
      <span>🪪 Drug sale license: <b>${esc(p.licenseNo || '—')}</b>${p.licenseExpiry ? ` <span class="muted small">· valid until ${esc(new Date(p.licenseExpiry).toLocaleDateString('en-PK', { dateStyle: 'medium' }))}</span>` : ''}</span>
      ${{ approved: '<span class="pill ok">✔ Verified</span>', pending: '<span class="pill warn">⏳ Under review</span>', rejected: '<span class="pill bad">Rejected</span>', suspended: '<span class="pill bad">Suspended</span>' }[p.status] || ''} ${warn}</div></div>`;
  }

  // ======================= INVENTORY =======================
  function renderInv() {
    const q = Match.norm(S.invQ);
    let rows = myInv().sort((a, b) => a.m.brand.localeCompare(b.m.brand) || a.m.strength.localeCompare(b.m.strength));
    const all = rows.length;
    if (q) rows = rows.filter((x) => Match.norm(`${x.m.brand} ${x.m.generic} ${x.m.strength} ${x.m.form}`).includes(q));
    if (S.invFilter === 'low') rows = rows.filter((x) => x.i.stock < 5);
    if (S.invFilter === 'in') rows = rows.filter((x) => x.i.stock >= 5);
    $('#view').innerHTML = `
      <div class="row between" style="margin-bottom:12px"><h2 style="margin:0">Stock &amp; prices <span class="muted small">(${all} medicines)</span></h2>
        <div class="row">
          <button class="btn primary" id="addMed">+ Add medicine</button>
          <button class="btn" id="csvUp">⬆ Upload CSV</button>
          <button class="btn" id="csvDown">⬇ Download stock CSV</button>
          <input type="file" id="csvFile" accept=".csv,text/csv" hidden>
        </div></div>
      <div class="filters">
        <input class="input" id="invQ" placeholder="Search your stock…" value="${esc(S.invQ)}" style="min-width:240px">
        <select id="invF"><option value="all">All</option><option value="in">In stock</option><option value="low">Low / out of stock</option></select>
        <span class="small muted">Edit price or stock and it updates for customers instantly.</span>
      </div>
      <div class="card"><div class="tablewrap"><table class="t stack-sm"><thead><tr><th>Medicine</th><th>Generic</th><th>Price (Rs)</th><th>Stock (packs)</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>
        ${rows.map((x) => `<tr>
          <td class="full"><b>${esc(UI.medName(x.m))}</b> ${x.m.rx ? '<span class="pill rx">Rx</span>' : ''}<div class="tiny muted">${esc(x.m.pack || '')}<span class="sm-only"> · ${esc(x.m.generic)}</span></div></td>
          <td class="small lg-only">${esc(x.m.generic)}</td>
          <td data-l="Price (Rs)"><input class="inv-input" type="number" min="0" value="${x.i.price}" data-price="${x.m.id}"></td>
          <td data-l="Stock (packs)"><input class="inv-input" type="number" min="0" value="${x.i.stock}" data-stock="${x.m.id}"></td>
          <td data-status="${x.m.id}" data-l="Status">${UI.stockPill(x.i.stock)}</td>
          <td class="tiny muted nowrap" data-l="Updated">${x.i.updatedAt ? UI.timeAgo(x.i.updatedAt) : ''}</td>
          <td class="del-cell"><button class="btn sm ghost" data-del="${x.m.id}" title="Remove from my stock">🗑</button></td></tr>`).join('') || '<tr><td colspan="7"><div class="empty">No medicines here yet. Click <b>+ Add medicine</b> or upload a CSV.</div></td></tr>'}
      </tbody></table></div></div>`;
    $('#invF').value = S.invFilter;
    $('#invF').onchange = (e) => { S.invFilter = e.target.value; renderInv(); };
    const qi = $('#invQ');
    qi.oninput = () => { S.invQ = qi.value; renderInv(); const n = $('#invQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
    $$('[data-price],[data-stock]').forEach((inp) => (inp.onchange = () => {
      const medId = inp.dataset.price || inp.dataset.stock;
      const val = Math.max(0, Math.round(+inp.value || 0));
      inp.value = val;
      S.suppress = true;
      Store.upsertStock(S.ph, medId, inp.dataset.price ? { price: val } : { stock: val });
      S.suppress = false;
      if (inp.dataset.stock) $(`[data-status="${medId}"]`).innerHTML = UI.stockPill(val);
      UI.toast('Saved', `${UI.medName(Store.medicine(medId))} ${inp.dataset.price ? 'price → ' + money(val) : 'stock → ' + val}`, 'ok');
    }));
    $$('[data-del]').forEach((b) => (b.onclick = () => {
      const m = Store.medicine(b.dataset.del);
      if (confirm(`Remove ${UI.medName(m)} from your listing?`)) Store.removeStock(S.ph, m.id);
    }));
    $('#addMed').onclick = openAddMedicine;
    $('#csvUp').onclick = () => $('#csvFile').click();
    $('#csvFile').onchange = (e) => { if (e.target.files[0]) importCsv(e.target.files[0]); };
    $('#csvDown').onclick = exportCsv;
  }

  function openAddMedicine() {
    const have = new Set(Store.inventory(S.ph).map((i) => i.medicineId));
    const forms = ['Tablet', 'Capsule', 'Syrup', 'Suspension', 'Injection', 'Inhaler', 'Drops', 'Cream', 'Ointment', 'Sachet', 'Effervescent Tablet', 'Other'];
    const body = `
      <div class="row" style="margin-bottom:12px"><label><input type="radio" name="am" value="cat" checked> From catalogue</label>
        <label><input type="radio" name="am" value="new"> New medicine (not in catalogue)</label></div>
      <div id="amCat">
        <input class="input" id="amQ" placeholder="Search catalogue: brand, generic, strength…">
        <select class="input" id="amSel" size="7" style="margin-top:6px"></select>
      </div>
      <div id="amNew" class="hidden">
        <div class="grid2">
          <label class="field">Brand name *<input class="input" id="amBrand" placeholder="e.g. Xenical"></label>
          <label class="field">Generic / active ingredient *<input class="input" id="amGeneric" placeholder="e.g. Orlistat"></label>
          <label class="field">Strength *<input class="input" id="amStrength" placeholder="e.g. 120mg"></label>
          <label class="field">Form *<select class="input" id="amForm">${forms.map((f) => `<option>${f}</option>`).join('')}</select></label>
          <label class="field">Pack size<input class="input" id="amPack" placeholder="e.g. Pack of 21"></label>
          <label class="field" style="padding-top:26px"><input type="checkbox" id="amRx"> Prescription required</label>
        </div>
      </div>
      <div class="grid2" style="margin-top:12px">
        <label class="field">Your price (Rs) *<input class="input" id="amPrice" type="number" min="1"></label>
        <label class="field">Stock (packs) *<input class="input" id="amStock" type="number" min="0" value="10"></label>
      </div>`;
    const md = UI.modal('Add medicine to your stock', body, '<button class="btn" data-x>Cancel</button><button class="btn primary" id="amSave">Save</button>');
    $('[data-x]', md.el).onclick = md.close;
    const mode = () => $('input[name=am]:checked', md.el).value;
    $$('input[name=am]', md.el).forEach((r) => (r.onchange = () => {
      $('#amCat', md.el).classList.toggle('hidden', mode() !== 'cat'); $('#amNew', md.el).classList.toggle('hidden', mode() !== 'new');
    }));
    const fill = () => {
      const q = $('#amQ', md.el).value;
      const list = (q ? Match.search(q, Store.medicines()) : Store.medicines().slice().sort((a, b) => a.brand.localeCompare(b.brand))).filter((m) => !have.has(m.id));
      $('#amSel', md.el).innerHTML = list.map((m) => `<option value="${m.id}">${esc(UI.medName(m))} — ${esc(m.generic)}</option>`).join('') || '<option disabled>No match – use "New medicine"</option>';
    };
    $('#amQ', md.el).oninput = fill; fill();
    $('#amSave', md.el).onclick = () => {
      const price = Math.round(+$('#amPrice', md.el).value), stock = Math.max(0, Math.round(+$('#amStock', md.el).value || 0));
      if (!(price > 0)) return UI.toast('Enter a valid price', '', 'bad');
      let medId;
      if (mode() === 'cat') {
        medId = $('#amSel', md.el).value;
        if (!medId) return UI.toast('Select a medicine from the list', '', 'bad');
      } else {
        const g = (id) => $(id, md.el).value.trim();
        if (!g('#amBrand') || !g('#amGeneric') || !g('#amStrength')) return UI.toast('Brand, generic and strength are required', '', 'bad');
        medId = Store.addMedicine({ brand: g('#amBrand'), generic: g('#amGeneric'), strength: g('#amStrength'), form: g('#amForm'), pack: g('#amPack'), rx: $('#amRx', md.el).checked }).id;
      }
      Store.upsertStock(S.ph, medId, { price, stock });
      md.close();
      UI.toast('Medicine added', `${UI.medName(Store.medicine(medId))} · ${money(price)} · stock ${stock}`, 'ok');
    };
  }

  // ---- CSV ----
  const CSV_HEAD = ['brand', 'generic', 'strength', 'form', 'pack', 'rx', 'price', 'stock'];
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function exportCsv() {
    const rows = myInv().map((x) => [x.m.brand, x.m.generic, x.m.strength, x.m.form, x.m.pack, x.m.rx ? 'yes' : 'no', x.i.price, x.i.stock]);
    if (!rows.length) rows.push(['Panadol', 'Paracetamol', '500mg', 'Tablet', 'Strip of 10', 'no', 35, 50]);
    const csv = [CSV_HEAD, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = (Store.pharmacy(S.ph).name.replace(/\W+/g, '_') || 'stock') + '_stock.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }
  function importCsv(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCsv(String(reader.result).replace(/^﻿/, ''));
      if (rows.length < 2) return UI.toast('CSV is empty', 'Download the stock CSV to see the expected format.', 'bad');
      const head = rows[0].map((h) => h.trim().toLowerCase());
      const col = (n) => head.indexOf(n === 'brand' && head.indexOf('brand') < 0 ? 'name' : n);
      const need = ['brand', 'strength', 'form', 'price', 'stock'].filter((n) => col(n) < 0);
      if (need.length) return UI.toast('Missing columns', need.join(', ') + '. Expected: ' + CSV_HEAD.join(', '), 'bad');
      const errors = [], ups = []; let created = 0;
      rows.slice(1).forEach((r, idx) => {
        const g = (n) => (col(n) >= 0 ? String(r[col(n)] || '').trim() : '');
        const brand = g('brand'), strength = g('strength'), form = g('form') || 'Tablet';
        const price = Math.round(+g('price')), stock = Math.max(0, Math.round(+g('stock') || 0));
        if (!brand || !strength || !(price > 0)) { errors.push(`Row ${idx + 2}: needs brand, strength and a price`); return; }
        let m = Store.findMedicine(brand, strength, form);
        if (!m) {
          m = Store.addMedicine({ brand, strength, form, generic: g('generic') || brand, pack: g('pack'), rx: /^(y|yes|true|1)$/i.test(g('rx')) });
          created++;
        }
        ups.push({ medicineId: m.id, price, stock });
      });
      if (ups.length) Store.bulkUpsert(S.ph, ups);
      UI.modal('CSV import finished', `<p><b>${ups.length}</b> medicine(s) updated.${created ? ` ${created} new medicine(s) added to the catalogue.` : ''}</p>
        ${errors.length ? `<p class="small" style="color:var(--bad)">${errors.length} row(s) skipped:</p><ul class="small">${errors.slice(0, 20).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}`);
    };
    reader.readAsText(file);
  }

  // ======================= ORDERS =======================
  function renderOrders() {
    const all = myOrders();
    const groups = {
      pending: ['pending'], active: ['accepted', 'ready', 'out_for_delivery'], completed: ['completed'],
      closed: ['rejected', 'cancelled'], all: null,
    };
    const list = all.filter((o) => !groups[S.ordFilter] || groups[S.ordFilter].includes(o.status));
    const cnt = (k) => all.filter((o) => !groups[k] || groups[k].includes(o.status)).length;
    $('#view').innerHTML = `
      <div class="row between" style="margin-bottom:12px"><h2 style="margin:0">Order requests</h2></div>
      <div class="filters">${[['pending', 'New'], ['active', 'In progress'], ['completed', 'Completed'], ['closed', 'Rejected / cancelled'], ['all', 'All']]
        .map(([k, l]) => `<button class="btn sm ${S.ordFilter === k ? 'primary' : ''}" data-of="${k}">${l} (${cnt(k)})</button>`).join('')}</div>
      ${list.map(orderCard).join('') || '<div class="card"><div class="empty"><div class="big">🧾</div>No orders here. New customer requests will pop up with a sound.</div></div>'}`;
    $$('[data-of]').forEach((b) => (b.onclick = () => { S.ordFilter = b.dataset.of; renderOrders(); }));
    $$('[data-act]').forEach((b) => (b.onclick = () => orderAction(b.dataset.id, b.dataset.act)));
    $$('[data-img]').forEach((b) => (b.onclick = () => UI.showImage(Store.order(b.dataset.img).prescription, 'Prescription – ' + Store.order(b.dataset.img).code)));
    Store.markRead(ME());
  }
  function orderCard(o) {
    const actions = {
      pending: `<button class="btn ok" data-act="accepted" data-id="${o.id}">✔ Accept</button><button class="btn danger" data-act="rejected" data-id="${o.id}">✕ Reject</button>`,
      accepted: o.fulfilment === 'delivery'
        ? `<button class="btn primary" data-act="out_for_delivery" data-id="${o.id}">🚚 Out for delivery</button>`
        : `<button class="btn primary" data-act="ready" data-id="${o.id}">🏪 Ready for collection</button>`,
      ready: `<button class="btn ok" data-act="completed" data-id="${o.id}">Mark completed</button>`,
      out_for_delivery: `<button class="btn ok" data-act="completed" data-id="${o.id}">Mark delivered</button>`,
    }[o.status] || '';
    return `<div class="card order ${o.status === 'pending' ? 'new' : ''}">
      <div class="card-h"><div class="grow"><b>${esc(o.code)}</b> · ${esc(o.customerName)} · <a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>
        <div class="tiny muted">${UI.fmtTime(o.createdAt)} (${UI.timeAgo(o.createdAt)}) · ${o.fulfilment === 'delivery' ? '🚚 Delivery to: ' + esc(o.address) : '🏪 Customer will collect'}</div></div>
        ${UI.statusPill(o.status)}</div>
      <div class="card-b">
        <div class="row" style="align-items:flex-start">
          <div class="grow"><table class="t"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Your stock now</th></tr></thead><tbody>
          ${o.items.map((it) => { const inv = it.medicineId ? Store.stockOf(S.ph, it.medicineId) : null; return `<tr>
            <td>${esc(it.name)} ${it.rx ? '<span class="pill rx">Rx</span>' : ''}</td><td>${it.qty}</td><td>${money(it.price * it.qty)}</td>
            <td>${inv ? (inv.stock >= it.qty || o.status !== 'pending' ? UI.stockPill(inv.stock) : `<span class="pill bad">Only ${inv.stock}</span>`) : '<span class="pill">—</span>'}</td></tr>`; }).join('')}
          <tr><td colspan="2">Delivery</td><td colspan="2">${o.fulfilment === 'delivery' ? money(o.deliveryFee) : '—'}</td></tr>
          <tr><td colspan="2"><b>Total</b></td><td colspan="2" class="price">${money(o.total)}</td></tr></tbody></table></div>
          ${o.prescription ? `<div class="right"><img src="${o.prescription}" class="thumb" data-img="${o.id}" alt="Prescription"><div class="tiny muted">Prescription</div></div>`
            : (o.items.some((i) => i.rx) ? '<span class="pill warn">No prescription attached</span>' : '')}
        </div>
        ${o.note ? `<div class="small" style="margin-top:8px"><b>Customer note:</b> ${esc(o.note)}</div>` : ''}
        ${o.statusNote ? `<div class="small" style="margin-top:4px"><b>Status note:</b> ${esc(o.statusNote)}</div>` : ''}
        ${actions ? `<div class="row" style="margin-top:12px">${actions}</div>` : ''}
      </div></div>`;
  }
  function orderAction(id, act) {
    if (act === 'rejected') {
      const reasons = ['Out of stock', 'Valid prescription required', 'Outside our delivery area', 'Price has changed – please call us'];
      const md = UI.modal('Reject order', `<p class="small">Tell the customer why (they will see this):</p>
        ${reasons.map((r, i) => `<label style="display:block;margin:4px 0"><input type="radio" name="rr" value="${esc(r)}" ${i ? '' : 'checked'}> ${esc(r)}</label>`).join('')}
        <input class="input" id="rrOther" placeholder="Or write your own reason" style="margin-top:8px">`,
      '<button class="btn" data-x>Back</button><button class="btn danger" id="rrGo">Reject order</button>');
      $('[data-x]', md.el).onclick = md.close;
      $('#rrGo', md.el).onclick = () => {
        const reason = $('#rrOther', md.el).value.trim() || $('input[name=rr]:checked', md.el).value;
        Store.setOrderStatus(id, 'rejected', reason); md.close(); UI.toast('Order rejected', 'Customer notified.', '');
      };
      return;
    }
    if (act === 'accepted') {
      const o = Store.order(id);
      const short = o.items.filter((it) => { const inv = it.medicineId && Store.stockOf(S.ph, it.medicineId); return inv && inv.stock < it.qty; });
      if (short.length && !confirm('Your recorded stock is lower than requested for: ' + short.map((s) => s.name).join(', ') + '. Accept anyway?')) return;
      const note = prompt('Optional message to the customer (e.g. "Ready in 30 minutes"):', o.fulfilment === 'delivery' ? 'Will be delivered within 2 hours' : 'Ready for pickup in 30 minutes');
      if (note === null) return;
      Store.setOrderStatus(id, 'accepted', note.trim());
      UI.toast('Order accepted', 'Stock updated and customer notified.', 'ok');
      return;
    }
    Store.setOrderStatus(id, act, '');
    UI.toast('Status updated', ORDER_LABELS[act], 'ok');
  }

  // ======================= QUESTIONS =======================
  function renderAsks() {
    const list = myAsks();
    $('#view').innerHTML = `<h2 style="margin:0 0 12px">Customer questions</h2>` + (list.map((q) => {
      const r = (q.responses || {})[S.ph];
      const guess = Match.search(q.medicineText, Store.medicines()).slice(0, 3)
        .map((m) => ({ m, inv: Store.stockOf(S.ph, m.id) })).filter((x) => x.inv);
      return `<div class="card order ${r ? '' : 'new'}"><div class="card-h"><div class="grow">
          <b>"${esc(q.medicineText)}"</b> × ${q.qty}
          <div class="tiny muted">${esc(q.code)} · ${esc(q.customerName)} · <a href="tel:${esc(q.phone)}">${esc(q.phone)}</a> · ${UI.timeAgo(q.createdAt)}</div></div>
          ${r ? (r.available ? '<span class="pill ok">You said: available</span>' : '<span class="pill bad">You said: not available</span>') : '<span class="pill warn">Awaiting your reply</span>'}</div>
        <div class="card-b">
          ${guess.length ? `<div class="small" style="margin-bottom:8px">In your stock: ${guess.map((x) => `<b>${esc(UI.medName(x.m))}</b> ${money(x.inv.price)} ${UI.stockPill(x.inv.stock)}`).join(' · ')}</div>` : ''}
          ${r ? `<div class="small">${r.price ? 'Price quoted: <b>' + money(r.price) + '</b> · ' : ''}${esc(r.note || '')} <span class="muted">(${UI.timeAgo(r.at)})</span></div>` : `
          <div class="row">
            <input class="input" style="width:140px" type="number" min="0" placeholder="Price (Rs)" data-qp="${q.id}" value="${guess[0] && guess[0].inv.stock > 0 ? guess[0].inv.price : ''}">
            <input class="input grow" placeholder="Note (optional) e.g. can arrange by tomorrow" data-qn="${q.id}">
            <button class="btn ok" data-qa="${q.id}" data-v="1">✔ Available</button>
            <button class="btn danger" data-qa="${q.id}" data-v="0">✕ Not available</button>
          </div>`}
        </div></div>`;
    }).join('') || '<div class="card"><div class="empty"><div class="big">❓</div>No questions yet. When a customer asks whether you have a medicine, it appears here.</div></div>');
    $$('[data-qa]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.qa, available = b.dataset.v === '1';
      const price = Math.round(+$(`[data-qp="${id}"]`).value || 0);
      Store.respondInquiry(id, S.ph, { available, price: available ? price : 0, note: $(`[data-qn="${id}"]`).value.trim() });
      UI.toast('Reply sent', 'The customer has been notified.', 'ok');
    }));
    Store.markRead(ME());
  }

  // ======================= PROFILE =======================
  let pfMap = null;
  function renderProfile() {
    const p = Store.pharmacy(S.ph);
    const statusPill = { approved: '<span class="pill ok">✔ Verified</span>', pending: '<span class="pill warn">⏳ Under review</span>',
      rejected: '<span class="pill bad">Rejected</span>', suspended: '<span class="pill bad">Suspended</span>' }[p.status] || '';
    $('#view').innerHTML = `<h2 style="margin:0 0 12px">Pharmacy profile</h2>
      <div class="card"><div class="card-h"><h3 class="grow">Shop details</h3><span class="tiny muted">Changes here are visible to customers straight away</span></div>
      <div class="card-b stack">
        <div class="grid2">
          <label class="field">Phone<input class="input" id="pfPhone" value="${esc(p.phone)}"></label>
          <label class="field">Opening hours<input class="input" id="pfHours" value="${esc(p.hours)}"></label>
          <label class="field">Address<input class="input" id="pfAddr" value="${esc(p.address)}"></label>
          <label class="field">City<input class="input" id="pfCity" value="${esc(p.city)}"></label>
          <label class="field">Delivery charge (Rs)<input class="input" id="pfFee" type="number" min="0" value="${p.deliveryCharge || 0}"></label>
          <label class="field">Free delivery above (Rs, 0 = never)<input class="input" id="pfFree" type="number" min="0" value="${p.freeDeliveryAbove || 0}"></label>
        </div>
        <label><input type="checkbox" id="pfDel" ${p.deliveryAvailable ? 'checked' : ''}> We offer home delivery</label>
        <div class="small"><b>Shop location</b> – drag the pin or click the map to move it.</div>
        <div id="pfMap" class="minimap" style="height:260px"></div>
        <div class="row"><button class="btn primary" id="pfSave">Save shop details</button>
          <a class="btn" target="_blank" rel="noopener" href="${UI.gmapsLink(p)}">View on Google Maps</a></div>
      </div></div>

      <div class="card" style="margin-top:18px"><div class="card-h"><h3 class="grow">Drug sale license</h3>${statusPill}</div>
      <div class="card-b stack">
        <div class="row" style="align-items:flex-start">
          ${p.licenseImage ? `<img src="${p.licenseImage}" class="thumb" id="pfCertView" alt="License certificate" style="width:110px;height:110px">` : '<span class="pill warn">No certificate on file</span>'}
          <div class="small grow"><b>${esc(p.name)}</b><br>License no: <b>${esc(p.licenseNo || '—')}</b><br>Valid until: ${esc(p.licenseExpiry || '—')}
            ${p.reviewNote ? `<br>Review note: ${esc(p.reviewNote)}` : ''}</div>
        </div>
        <details ${p.status === 'rejected' ? 'open' : ''}><summary class="small"><b>Update or renew license</b> (your pharmacy is re-verified and hidden from customers until approved)</summary>
          <div class="stack" style="margin-top:10px">
            <div class="grid2">
              <label class="field">Pharmacy name (as on license)<input class="input" id="pfName" value="${esc(p.name)}"></label>
              <label class="field">Drug sale license number<input class="input" id="pfLic" value="${esc(p.licenseNo || '')}"></label>
              <label class="field">Valid until<input class="input" id="pfLicExp" type="date" value="${esc(p.licenseExpiry || '')}"></label>
              <label class="field">New certificate photo *<input class="input" id="pfCert" type="file" accept="image/*"></label>
            </div>
            <button class="btn" id="pfResubmit">Submit for re-verification</button>
          </div></details>
      </div></div>

      <div class="card" style="margin-top:18px"><div class="card-h"><h3>Change password</h3></div>
      <div class="card-b"><div class="grid3">
        <label class="field">Current password<input class="input" id="pwOld" type="password" autocomplete="current-password"></label>
        <label class="field">New password (8+)<input class="input" id="pwNew" type="password" autocomplete="new-password"></label>
        <label class="field">Confirm new password<input class="input" id="pwNew2" type="password" autocomplete="new-password"></label>
      </div><button class="btn" id="pwSave" style="margin-top:10px">Change password</button></div></div>

      <div class="card" style="margin-top:18px;border-color:#fecaca"><div class="card-h"><h3 style="color:var(--bad)">Danger zone</h3></div>
        <div class="card-b row between">
          <div class="small">Delete this pharmacy from MediFind. Its stock listing is removed, open orders are cancelled
            (customers are notified) and it no longer appears in search or on the map. <b>This cannot be undone.</b></div>
          <button class="btn danger" id="pfDelete">🗑 Delete pharmacy</button>
        </div></div>`;
    $('#pfDelete').onclick = () => openDeletePharmacy(p);
    if ($('#pfCertView')) $('#pfCertView').onclick = () => UI.showImage(p.licenseImage, 'Drug sale license');
    let loc = { lat: p.lat, lng: p.lng };
    if (window.L) {
      pfMap = L.map('pfMap').setView([p.lat, p.lng], 15);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(pfMap);
      const mk = L.marker([p.lat, p.lng], { draggable: true }).addTo(pfMap);
      mk.on('dragend', () => { const ll = mk.getLatLng(); loc = { lat: +ll.lat.toFixed(5), lng: +ll.lng.toFixed(5) }; });
      pfMap.on('click', (e) => { mk.setLatLng(e.latlng); loc = { lat: +e.latlng.lat.toFixed(5), lng: +e.latlng.lng.toFixed(5) }; });
    }
    const v = (id) => $(id).value.trim();

    $('#pfSave').onclick = () => {
      Store.updatePharmacy(S.ph, {
        phone: v('#pfPhone'), address: v('#pfAddr'), city: v('#pfCity'), hours: v('#pfHours'),
        deliveryCharge: +v('#pfFee') || 0, freeDeliveryAbove: +v('#pfFree') || 0, deliveryAvailable: $('#pfDel').checked, lat: loc.lat, lng: loc.lng,
      });
      UI.toast('Shop details saved', 'Customers now see the updated details.', 'ok');
    };

    $('#pfResubmit').onclick = async () => {
      const lic = normLic(v('#pfLic'));
      const file = $('#pfCert').files[0];
      if (!v('#pfName')) return UI.toast('Pharmacy name required', '', 'bad');
      if (lic.length < 5) return UI.toast('Drug sale license number required', '', 'bad');
      if (licenseTaken(lic, S.ph)) return UI.toast('License already registered', 'Another pharmacy uses this license number.', 'bad');
      if (!v('#pfLicExp') || new Date(v('#pfLicExp') + 'T23:59:59') < new Date()) return UI.toast('Enter a valid (unexpired) expiry date', '', 'bad');
      if (!file) return UI.toast('Upload the license certificate', 'A new photo or scan is required for re-verification.', 'bad');
      let cert;
      try { cert = await UI.fileToDataUrl(file, 1400, 0.75); } catch (e) { return UI.toast('Could not read image', e.message, 'bad'); }
      const btn = $('#pfResubmit'); btn.disabled = true; btn.textContent = 'Checking your license…';
      let res;
      try { res = await checkCertificate(cert, lic, v('#pfName'), v('#pfLicExp')); } finally { btn.disabled = false; btn.textContent = 'Submit for re-verification'; }
      if (!res.ok) return UI.modal('License could not be accepted', `<ul>${res.problems.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`);
      if (res.problems.length && !confirm('Possible problems:\n\n• ' + res.problems.join('\n• ') + '\n\nSubmit anyway for manual review?')) return;
      if (!confirm('Your pharmacy will be hidden from customers until the MediFind team approves the updated license. Continue?')) return;
      Store.submitForReview(S.ph, { name: v('#pfName'), licenseNo: lic, licenseExpiry: v('#pfLicExp'), licenseImage: cert, licenseCheck: res.check, reviewNote: '' });
      $('#whoami').innerHTML = `Logged in as <b>${esc(v('#pfName'))}</b>`;
      UI.toast('Submitted for verification', 'You will be notified when it is reviewed.', 'ok');
      renderProfile();
    };

    $('#pwSave').onclick = () => {
      if (!Store.checkPharmacyPassword(S.ph, $('#pwOld').value)) return UI.toast('Current password is incorrect', '', 'bad');
      if ($('#pwNew').value.length < 8) return UI.toast('New password must be at least 8 characters', '', 'bad');
      if ($('#pwNew').value !== $('#pwNew2').value) return UI.toast('New passwords do not match', '', 'bad');
      Store.setPharmacyPassword(S.ph, $('#pwNew').value);
      ['#pwOld', '#pwNew', '#pwNew2'].forEach((s) => ($(s).value = ''));
      UI.toast('Password changed', '', 'ok');
    };
  }

  function openDeletePharmacy(p) {
    const open = myOrders().filter((o) => ['pending', 'accepted', 'ready', 'out_for_delivery'].includes(o.status)).length;
    const listed = Store.inventory(p.id).length;
    const md = UI.modal('Delete pharmacy', `
      <p>You are about to permanently delete <b>${esc(p.name)}</b>.</p>
      <ul class="small">
        <li>${listed} medicine listing(s) will be removed</li>
        <li>${open} open order(s) will be cancelled and the customers notified</li>
        <li>Unanswered customer questions will no longer be shown to this pharmacy</li>
      </ul>
      <label class="field">Enter your password to confirm<input class="input" id="delPin" type="password"></label>
      <label class="field" style="margin-top:10px">Type the pharmacy name <b>${esc(p.name)}</b> to confirm<input class="input" id="delName" autocomplete="off"></label>`,
    '<button class="btn" data-x>Keep my pharmacy</button><button class="btn danger" id="delGo">Delete permanently</button>');
    $('[data-x]', md.el).onclick = md.close;
    $('#delGo', md.el).onclick = () => {
      if (!Store.checkPharmacyPassword(p.id, $('#delPin', md.el).value)) return UI.toast('Wrong password', '', 'bad');
      if ($('#delName', md.el).value.trim().toLowerCase() !== p.name.trim().toLowerCase()) return UI.toast('Name does not match', 'Type the pharmacy name exactly to confirm.', 'bad');
      const res = Store.deletePharmacy(p.id);
      md.close();
      setSession(null);
      S.ph = null;
      UI.toast('Pharmacy deleted', `${res.name} was removed${res.cancelled ? ` and ${res.cancelled} open order(s) were cancelled` : ''}.`, 'ok');
      setTimeout(() => location.reload(), 1500);
    };
  }

  // ======================= NOTIFICATIONS =======================
  $('#bellBtn').onclick = () => {
    const list = Store.notifications(ME()).slice().reverse().slice(0, 30);
    const md = UI.modal('Notifications', list.map((n) => `<div style="padding:8px 0;border-bottom:1px solid #f1f5f9;cursor:pointer" data-go="${n.type}">
        ${n.read ? '' : '<span class="pill warn">new</span> '}<b>${esc(n.title)}</b><div class="small muted">${esc(n.body)} · ${UI.timeAgo(n.createdAt)}</div></div>`).join('')
      || '<div class="muted">No notifications yet.</div>');
    $$('[data-go]', md.el).forEach((d) => (d.onclick = () => { md.close(); setView({ inquiry: 'asks', status: 'profile' }[d.dataset.go] || 'orders'); }));
    Store.markRead(ME());
  };

  let watching = false;
  function startWatching() {
    if (watching) return;
    watching = true;
    UI.watchNotifications(ME(), (n) => {
      UI.toast('🔔 ' + n.title, n.body, 'bell'); UI.beep(); UI.desktopNotify(n.title, n.body);
    });
  }
  Store.onChange(() => {
    if (!S.ph) return;
    renderBadges();
    if (S.suppress) return;
    const a = document.activeElement;
    if (a && a.closest && a.closest('#view') && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { S.pendingRender = true; return; }
    if (S.view !== 'profile') render();
  });
  document.addEventListener('focusout', () => setTimeout(() => {
    const a = document.activeElement;
    if (S.pendingRender && !(a && a.closest && a.closest('#view') && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) render();
  }, 200));

  // ======================= INIT =======================
  const sess = getSession();
  if (sess && Store.pharmacy(sess)) login(sess); else showLogin();
})();
