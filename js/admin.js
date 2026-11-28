/* Admin: review pharmacy applications and verify drug sale licences. */
(function () {
  const { esc, $, $$ } = UI;
  const SESSION = 'mf_admin_session';
  const S = { tab: 'pending' };
  const inSession = () => { try { return sessionStorage.getItem(SESSION) === '1'; } catch (e) { return false; } };
  const setSession = (on) => { try { on ? sessionStorage.setItem(SESSION, '1') : sessionStorage.removeItem(SESSION); } catch (e) { /* ignore */ } };

  // Where an admin can confirm a licence with the issuing authority
  function authorityLinks(p) {
    const city = (p.city || '').toLowerCase();
    const ict = /islamabad/.test(city);
    const punjab = /rawalpindi|lahore|faisalabad|multan|gujranwala|sialkot|sargodha|bahawalpur|sahiwal|punjab|jhelum|attock|chakwal/.test(city);
    const links = [];
    if (ict || !punjab) links.push('<a target="_blank" rel="noopener" href="https://e.dhoisb.gov.pk/">PS&amp;DC Islamabad portal</a>');
    if (punjab || !ict) links.push('<a target="_blank" rel="noopener" href="https://pshealthpunjab.gov.pk/Unit/CDSL">Punjab CDSL</a>');
    return links.join(' · ');
  }

  const STATUS = {
    pending: ['warn', '⏳ Pending review'], approved: ['ok', '✔ Approved'],
    rejected: ['bad', '✕ Rejected'], suspended: ['bad', '⛔ Suspended'],
  };

  function aiCheckHtml(c) {
    if (!c) return '<span class="pill">No automatic check</span>';
    if (!c.ai) return `<span class="pill">AI check not available${c.error ? ' (' + esc(c.error) + ')' : ''}</span> <span class="tiny muted">Compare the certificate manually.</span>`;
    const x = c.extracted || {};
    const yes = (b, t) => `<span class="pill ${b ? 'ok' : 'bad'}">${b ? '✓' : '✗'} ${t}</span>`;
    return `<div class="row" style="gap:6px">${yes(x.is_drug_sale_license, 'Looks like a drug sale license')} ${yes(c.numberMatch, 'License no. matches')}
        ${yes(c.nameMatch, 'Name matches')} ${yes(c.expiryMatches, 'Expiry matches')}</div>
      <table class="t small" style="margin-top:6px">
        <tr><td class="muted">Read from certificate</td><td>No: <b>${esc(x.license_number || '—')}</b> · ${esc(x.pharmacy_name || '—')} · valid until ${esc(x.valid_until || '—')}</td></tr>
        <tr><td class="muted">Authority / person</td><td>${esc(x.issuing_authority || '—')} · ${esc(x.proprietor_or_pharmacist || '—')}</td></tr>
        <tr><td class="muted">Address on certificate</td><td>${esc(x.address || '—')}</td></tr>
        ${(x.concerns || []).length ? `<tr><td class="muted">AI concerns</td><td style="color:var(--bad)">${x.concerns.map(esc).join('; ')}</td></tr>` : ''}
      </table>`;
  }

  function card(p) {
    const [cls, label] = STATUS[p.status] || ['', p.status];
    const expired = p.licenseExpiry && new Date(p.licenseExpiry + 'T23:59:59') < new Date();
    const listed = Store.inventory(p.id).length;
    const actions = {
      pending: `<label class="small"><input type="checkbox" data-chk1="${p.id}"> I confirmed this license with the issuing authority</label>
        <label class="small"><input type="checkbox" data-chk2="${p.id}"> Certificate details match the application</label>
        <div class="row"><button class="btn ok" data-act="approve" data-id="${p.id}">✔ Approve</button>
        <button class="btn danger" data-act="reject" data-id="${p.id}">✕ Reject</button></div>`,
      approved: `<div class="row"><button class="btn danger" data-act="suspend" data-id="${p.id}">⛔ Suspend</button></div>`,
      rejected: `<div class="row"><button class="btn" data-act="review" data-id="${p.id}">↺ Move back to review</button></div>`,
      suspended: `<div class="row"><button class="btn ok" data-act="reinstate" data-id="${p.id}">✔ Reinstate</button></div>`,
    }[p.status] || '';
    return `<div class="card order ${p.status === 'pending' ? 'new' : ''}">
      <div class="card-h"><div class="grow"><b style="font-size:16px">${esc(p.name)}</b> ${p.sample ? '<span class="pill">Sample</span>' : ''}
        <div class="tiny muted">${esc(p.address)}, ${esc(p.city)} · ${esc(p.owner || '')} · <a href="tel:${esc(p.phone)}">${esc(p.phone)}</a>
          · applied ${p.submittedAt || p.createdAt ? UI.timeAgo(p.submittedAt || p.createdAt) : '—'}</div></div>
        <span class="pill ${cls}">${label}</span></div>
      <div class="card-b">
        <div class="row" style="align-items:flex-start;gap:16px">
          ${p.licenseImage ? `<img src="${p.licenseImage}" class="thumb" style="width:140px;height:140px" data-img="${p.id}" alt="License certificate">`
            : '<div class="thumb" style="width:140px;height:140px;display:grid;place-items:center;font-size:12px;text-align:center">No certificate uploaded</div>'}
          <div class="grow stack">
            <div><b>License no:</b> ${esc(p.licenseNo || '—')} · <b>Valid until:</b> ${esc(p.licenseExpiry || '—')}
              ${expired ? '<span class="pill bad">Expired</span>' : ''}</div>
            <div class="small"><b>Automatic certificate check:</b><br>${aiCheckHtml(p.licenseCheck)}</div>
            <div class="small"><b>Verify with authority:</b> ${authorityLinks(p)} <span class="muted">(or call the district drug inspector)</span></div>
            <div class="small muted">${listed} medicine(s) listed · <a target="_blank" rel="noopener" href="${UI.gmapsLink(p)}">Shop location on Google Maps</a>
              ${p.reviewNote ? ` · Last note: ${esc(p.reviewNote)}` : ''}</div>
          </div>
        </div>
        <div class="stack" style="margin-top:12px">${actions}</div>
        <div class="row" style="margin-top:8px"><button class="btn sm ghost danger" data-act="delete" data-id="${p.id}">🗑 Delete pharmacy</button></div>
      </div></div>`;
  }

  function render() {
    const all = Store.pharmacies();
    const count = (s) => all.filter((p) => !s || p.status === s).length;
    $('#adStats').innerHTML = [['pending', 'Waiting for review'], ['approved', 'Approved (visible)'], ['rejected', 'Rejected'], ['suspended', 'Suspended']]
      .map(([s, l]) => `<div class="card stat ${{ pending: 'c-warn', approved: '', rejected: 'c-bad', suspended: 'c-bad' }[s]}">
        <div class="si">${{ pending: '⏳', approved: '✅', rejected: '✕', suspended: '⛔' }[s]}</div>
        <div><div class="n" ${s === 'pending' && count(s) ? 'style="color:var(--warn)"' : ''}>${count(s)}</div><div class="l">${l}</div></div></div>`).join('');
    $('#adTabs').innerHTML = [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['suspended', 'Suspended'], ['', 'All']]
      .map(([s, l]) => `<button class="btn sm ${S.tab === s ? 'primary' : ''}" data-tab="${s}">${l} (${count(s)})</button>`).join('');
    const list = all.filter((p) => !S.tab || p.status === S.tab)
      .sort((a, b) => (b.submittedAt || b.createdAt || 0) - (a.submittedAt || a.createdAt || 0));
    $('#adList').innerHTML = list.map(card).join('') || '<div class="card"><div class="empty">Nothing here.</div></div>';
    $$('[data-tab]').forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; render(); }));
    $$('[data-img]').forEach((i) => (i.onclick = () => UI.showImage(Store.pharmacy(i.dataset.img).licenseImage, 'Drug sale license')));
    $$('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act, b.dataset.id)));
    Store.markRead('admin');
  }

  function askReason(title, reasons, cb) {
    const md = UI.modal(title, `${reasons.map((r, i) => `<label style="display:block;margin:4px 0"><input type="radio" name="rs" value="${esc(r)}" ${i ? '' : 'checked'}> ${esc(r)}</label>`).join('')}
      <input class="input" id="rsOther" placeholder="Or write a reason (shown to the pharmacy)" style="margin-top:8px">`,
    '<button class="btn" data-x>Cancel</button><button class="btn danger" id="rsGo">Confirm</button>');
    $('[data-x]', md.el).onclick = md.close;
    $('#rsGo', md.el).onclick = () => { cb($('#rsOther', md.el).value.trim() || $('input[name=rs]:checked', md.el).value); md.close(); };
  }

  function act(a, id) {
    const p = Store.pharmacy(id);
    if (!p) return;
    if (a === 'approve') {
      if (!$(`[data-chk1="${id}"]`).checked || !$(`[data-chk2="${id}"]`).checked) return UI.toast('Complete both checks first', 'Confirm the license with the authority and compare the certificate.', 'bad');
      if (p.licenseExpiry && new Date(p.licenseExpiry + 'T23:59:59') < new Date()) return UI.toast('License has expired', 'Ask the pharmacy to upload its renewed license.', 'bad');
      Store.setPharmacyStatus(id, 'approved', 'License verified');
      return UI.toast('Approved', p.name + ' is now visible to customers.', 'ok');
    }
    if (a === 'reject') return askReason('Reject application', ['License number could not be verified with the authority', 'Certificate is unclear or incomplete', 'Details do not match the certificate', 'License has expired'], (r) => { Store.setPharmacyStatus(id, 'rejected', r); UI.toast('Rejected', p.name, ''); });
    if (a === 'suspend') return askReason('Suspend pharmacy', ['License expired or cancelled by the authority', 'Customer complaints', 'Selling without valid prescriptions'], (r) => { Store.setPharmacyStatus(id, 'suspended', r); UI.toast('Suspended', p.name + ' is hidden from customers.', ''); });
    if (a === 'reinstate') { Store.setPharmacyStatus(id, 'approved', 'Reinstated'); return UI.toast('Reinstated', p.name, 'ok'); }
    if (a === 'review') { Store.setPharmacyStatus(id, 'pending', 'Moved back to review'); return UI.toast('Moved to pending', p.name, ''); }
    if (a === 'delete') {
      if (!confirm(`Permanently delete ${p.name}? Its listings are removed and open orders cancelled.`)) return;
      Store.deletePharmacy(id);
      UI.toast('Deleted', p.name, '');
    }
  }

  function start() {
    $('#adLogin').classList.add('hidden'); $('#adMain').classList.remove('hidden');
    ['#adPwBtn', '#adLogout'].forEach((s) => $(s).classList.remove('hidden'));
    render();
    Store.onChange(render);
    UI.watchNotifications('admin', (n) => { UI.toast('🔔 ' + n.title, n.body, 'bell'); UI.beep(); UI.desktopNotify(n.title, n.body); });
  }

  $('#adLoginBtn').onclick = () => {
    if (!Store.checkAdminPassword($('#adPw').value)) return UI.toast('Wrong password', '', 'bad');
    $('#adPw').value = '';
    setSession(true); start();
  };
  $('#adPw').onkeydown = (e) => { if (e.key === 'Enter') $('#adLoginBtn').click(); };
  $('#adLogout').onclick = () => { setSession(false); location.reload(); };
  $('#adPwBtn').onclick = () => {
    const md = UI.modal('Change admin password', `<div class="stack">
      <label class="field">Current password<input class="input" id="apOld" type="password"></label>
      <label class="field">New password (8+)<input class="input" id="apNew" type="password"></label>
      <label class="field">Confirm<input class="input" id="apNew2" type="password"></label></div>`,
    '<button class="btn" data-x>Cancel</button><button class="btn primary" id="apGo">Change</button>');
    $('[data-x]', md.el).onclick = md.close;
    $('#apGo', md.el).onclick = () => {
      if (!Store.checkAdminPassword($('#apOld', md.el).value)) return UI.toast('Current password is wrong', '', 'bad');
      if ($('#apNew', md.el).value.length < 8 || $('#apNew', md.el).value !== $('#apNew2', md.el).value) return UI.toast('New passwords must match and be 8+ characters', '', 'bad');
      Store.setAdminPassword($('#apNew', md.el).value); md.close(); UI.toast('Admin password changed', '', 'ok');
    };
  };

  if (inSession()) start(); else $('#adLogin').classList.remove('hidden');
})();
