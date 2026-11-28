/* Data layer. In this prototype everything lives in the browser's localStorage,
   so a customer tab and a pharmacy tab in the same browser see each other's changes
   in real time (via the "storage" event). To make it multi-device, replace the
   load/save functions with a hosted database (e.g. Firebase / Supabase) – the rest
   of the app only talks to the functions exported here. */
(function () {
  // ---- SHA-256 (sync) so passwords are never stored in plain text ----
  const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb,
    0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f,
    0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256(str) {
    const msg = new TextEncoder().encode(String(str));
    const total = Math.ceil((msg.length + 9) / 64) * 64;
    const buf = new Uint8Array(total);
    buf.set(msg); buf[msg.length] = 0x80;
    const dv = new DataView(buf.buffer);
    const bits = msg.length * 8;
    dv.setUint32(total - 8, Math.floor(bits / 4294967296)); dv.setUint32(total - 4, bits >>> 0);
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const W = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return Array.from(H).map((x) => x.toString(16).padStart(8, '0')).join('');
  }
  const newSalt = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  // Returns {passwordSalt, passwordHash} for a new password
  window.makePassword = (pw) => { const salt = newSalt(); return { passwordSalt: salt, passwordHash: sha256(salt + ':' + pw) }; };
  const checkPassword = (obj, pw) => !!(obj && obj.passwordHash && sha256(obj.passwordSalt + ':' + pw) === obj.passwordHash);
  window.sha256 = sha256;

  const KEY = 'medifind_db_v1';
  let cache = null;
  const subs = [];

  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) {
    try { localStorage.setItem(k, v); return true; }
    catch (e) {
      if (window.UI) UI.toast('Storage full', 'Browser storage is full. Try a smaller prescription image or reset demo data.', 'bad');
      return false;
    }
  }

  function load() {
    const raw = safeGet(KEY);
    if (raw) {
      try {
        cache = JSON.parse(raw);
        migrate(cache);
        return cache;
      } catch (e) { /* fall through to reseed */ }
    }
    cache = window.buildSeed();
    safeSet(KEY, JSON.stringify(cache));
    return cache;
  }
  // Bring data saved by older versions of the prototype up to date.
  function migrate(d) {
    let changed = false;
    d.pharmacies.forEach((p, i) => {
      if (p.sample && !p.licenseNo) { p.licenseNo = window.sampleLicense(p.city, i); changed = true; }
      if (!p.status) { p.status = p.sample ? 'approved' : 'pending'; changed = true; }
      if (!p.passwordHash) { Object.assign(p, window.makePassword(p.sample ? 'demo1234' : String(p.pin || newSalt()))); changed = true; }
      if ('pin' in p) { delete p.pin; changed = true; }
      if ('verified' in p) { delete p.verified; changed = true; }
    });
    if (!d.admin) { d.admin = window.makePassword('admin@123'); changed = true; }
    // Add newly catalogued medicines (and sample stock for the sample pharmacies) to saved demo data.
    if ((d.catalogVersion || 1) < window.CATALOG_VERSION) {
      const fresh = window.buildSeed();
      const key = (m) => [m.brand, m.strength, m.form].join('|').toLowerCase();
      const have = new Set(d.medicines.map(key));
      const idMap = {};
      fresh.medicines.forEach((m) => {
        if (have.has(key(m))) return;
        const id = d.medicines.some((x) => x.id === m.id) ? uid('m') : m.id;
        idMap[m.id] = id;
        d.medicines.push(Object.assign({}, m, { id }));
      });
      const sampleIds = new Set(d.pharmacies.filter((p) => p.sample).map((p) => p.id));
      fresh.inventory.forEach((i) => { if (idMap[i.medicineId] && sampleIds.has(i.pharmacyId)) d.inventory.push(Object.assign({}, i, { medicineId: idMap[i.medicineId] })); });
      d.catalogVersion = window.CATALOG_VERSION;
      changed = true;
    }
    if (changed) safeSet(KEY, JSON.stringify(d));
  }
  function db() { return cache || load(); }
  function emit() { subs.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); }

  // Re-read before every write so we never overwrite another tab's changes.
  function mutate(fn) {
    cache = null;
    const d = load();
    const out = fn(d);
    safeSet(KEY, JSON.stringify(d));
    emit();
    return out;
  }

  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) { cache = null; load(); emit(); }
  });

  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const code = (p) => p + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();

  function customerId() {
    let id = safeGet('mf_customer_id');
    if (!id) { id = uid('c'); safeSet('mf_customer_id', id); }
    return id;
  }

  function pushNote(d, to, n) {
    d.notifications.push(Object.assign({ id: uid('n'), to, read: false, createdAt: Date.now() }, n));
    if (d.notifications.length > 300) d.notifications = d.notifications.slice(-300);
  }

  const Store = {
    KEY,
    onChange(f) { subs.push(f); },
    raw: db,
    reset() { cache = window.buildSeed(); safeSet(KEY, JSON.stringify(cache)); emit(); },
    customerId,

    // ---------- Pharmacies ----------
    pharmacies() { return db().pharmacies; },
    // Only approved pharmacies with an unexpired licence are shown to customers or can receive orders.
    isActive(p) {
      if (!p || p.status !== 'approved') return false;
      return !(p.licenseExpiry && new Date(p.licenseExpiry + 'T23:59:59') < new Date());
    },
    activePharmacies() { return db().pharmacies.filter((p) => Store.isActive(p)); },
    findPharmacyByLicense(lic) {
      const k = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      return db().pharmacies.find((p) => p.licenseNo && k(p.licenseNo) === k(lic));
    },
    checkPharmacyPassword(id, pw) { return checkPassword(Store.pharmacy(id), pw); },
    setPharmacyPassword(id, pw) { return Store.updatePharmacy(id, window.makePassword(pw)); },
    checkAdminPassword(pw) { return checkPassword(db().admin, pw); },
    setAdminPassword(pw) { return mutate((d) => { d.admin = window.makePassword(pw); }); },
    // Admin decision on a pharmacy application: approved | rejected | suspended | pending
    setPharmacyStatus(id, status, note) {
      return mutate((d) => {
        const p = d.pharmacies.find((x) => x.id === id);
        if (!p) return null;
        p.status = status; p.reviewNote = note || ''; p.reviewedAt = Date.now();
        (p.statusHistory = p.statusHistory || []).push({ status, note: note || '', at: Date.now() });
        const msg = {
          approved: ['Your pharmacy is approved ✔', 'Customers can now find you and send orders.'],
          rejected: ['Application rejected', note || 'Please check your licence details.'],
          suspended: ['Your pharmacy has been suspended', note || 'Contact the MediFind team.'],
          pending: ['Sent back for review', note || ''],
        }[status];
        if (msg) pushNote(d, 'pharmacy:' + id, { type: 'status', ref: id, title: msg[0], body: msg[1] });
        return p;
      });
    },
    // Pharmacy (re)submits its licence for review
    submitForReview(id, patch) {
      return mutate((d) => {
        const p = d.pharmacies.find((x) => x.id === id);
        if (!p) return null;
        Object.assign(p, patch, { status: 'pending', submittedAt: Date.now() });
        (p.statusHistory = p.statusHistory || []).push({ status: 'pending', note: 'Licence resubmitted', at: Date.now() });
        pushNote(d, 'admin', { type: 'review', ref: id, title: 'Licence resubmitted', body: p.name + ' · ' + p.licenseNo });
        return p;
      });
    },
    pharmacy(id) { return db().pharmacies.find((p) => p.id === id); },
    addPharmacy(p) {
      return mutate((d) => {
        const ph = Object.assign({ id: uid('ph'), sample: false, createdAt: Date.now(), submittedAt: Date.now() }, p, { status: 'pending' });
        d.pharmacies.push(ph);
        pushNote(d, 'admin', { type: 'review', ref: ph.id, title: 'New pharmacy application', body: ph.name + ' · ' + ph.licenseNo });
        return ph;
      });
    },
    updatePharmacy(id, patch) {
      return mutate((d) => { const p = d.pharmacies.find((x) => x.id === id); if (p) Object.assign(p, patch); return p; });
    },

    // Removes a pharmacy and everything tied to it. Open orders are cancelled and customers notified.
    deletePharmacy(id) {
      return mutate((d) => {
        const p = d.pharmacies.find((x) => x.id === id);
        if (!p) return null;
        const open = ['pending', 'accepted', 'ready', 'out_for_delivery'];
        let cancelled = 0;
        d.orders.forEach((o) => {
          if (o.pharmacyId !== id) return;
          o.pharmacyName = o.pharmacyName || p.name;
          if (open.includes(o.status)) {
            o.status = 'cancelled';
            o.statusNote = 'Pharmacy is no longer on MediFind';
            o.history.push({ status: 'cancelled', at: Date.now(), note: o.statusNote });
            pushNote(d, 'customer:' + o.customerId, {
              type: 'order', ref: o.id, title: `${p.name} left MediFind`,
              body: `Order ${o.code} was cancelled. Please request it from another pharmacy.`,
            });
            cancelled++;
          }
        });
        d.inquiries.forEach((q) => {
          if (q.pharmacyIds.includes(id) && !(q.responses || {})[id]) q.pharmacyIds = q.pharmacyIds.filter((x) => x !== id);
        });
        d.inventory = d.inventory.filter((i) => i.pharmacyId !== id);
        d.notifications = d.notifications.filter((n) => n.to !== 'pharmacy:' + id);
        d.pharmacies = d.pharmacies.filter((x) => x.id !== id);
        return { name: p.name, cancelled };
      });
    },

    // ---------- Catalog ----------
    medicines() { return db().medicines; },
    medicine(id) { return db().medicines.find((m) => m.id === id); },
    findMedicine(brand, strength, form) {
      const n = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '');
      return db().medicines.find((m) => n(m.brand) === n(brand) && n(m.strength) === n(strength) && n(m.form) === n(form));
    },
    addMedicine(m) {
      const existing = Store.findMedicine(m.brand, m.strength, m.form);
      if (existing) return existing;
      return mutate((d) => {
        const med = Object.assign({ id: uid('m'), rx: false, category: 'Other', pack: '' }, m);
        d.medicines.push(med);
        return med;
      });
    },

    // ---------- Inventory ----------
    inventory(pharmacyId) { return db().inventory.filter((i) => i.pharmacyId === pharmacyId); },
    stockOf(pharmacyId, medicineId) { return db().inventory.find((i) => i.pharmacyId === pharmacyId && i.medicineId === medicineId); },
    listings(medicineId) { return db().inventory.filter((i) => i.medicineId === medicineId); },
    upsertStock(pharmacyId, medicineId, patch) {
      return mutate((d) => {
        let it = d.inventory.find((i) => i.pharmacyId === pharmacyId && i.medicineId === medicineId);
        if (!it) { it = { pharmacyId, medicineId, price: 0, stock: 0 }; d.inventory.push(it); }
        Object.assign(it, patch, { updatedAt: Date.now() });
        return it;
      });
    },
    bulkUpsert(pharmacyId, rows) { // rows: [{medicineId, price, stock}]
      return mutate((d) => {
        rows.forEach((r) => {
          let it = d.inventory.find((i) => i.pharmacyId === pharmacyId && i.medicineId === r.medicineId);
          if (!it) { it = { pharmacyId, medicineId: r.medicineId }; d.inventory.push(it); }
          it.price = r.price; it.stock = r.stock; it.updatedAt = Date.now();
        });
        return rows.length;
      });
    },
    removeStock(pharmacyId, medicineId) {
      return mutate((d) => { d.inventory = d.inventory.filter((i) => !(i.pharmacyId === pharmacyId && i.medicineId === medicineId)); });
    },

    // ---------- Orders ----------
    orders() { return db().orders; },
    order(id) { return db().orders.find((o) => o.id === id); },
    createOrder(o) {
      if (!Store.isActive(Store.pharmacy(o.pharmacyId))) throw new Error('This pharmacy is not currently accepting orders.');
      return mutate((d) => {
        const order = Object.assign({
          id: uid('o'), code: code('ORD'), status: 'pending', createdAt: Date.now(),
          history: [{ status: 'pending', at: Date.now() }],
        }, o);
        d.orders.push(order);
        const ph = d.pharmacies.find((p) => p.id === order.pharmacyId);
        pushNote(d, 'pharmacy:' + order.pharmacyId, {
          type: 'order', ref: order.id, title: 'New order request ' + order.code,
          body: `${order.customerName} requested ${order.items.length} item(s) · Rs ${order.total} · ${order.fulfilment === 'delivery' ? 'Delivery' : 'Collection'}`,
        });
        order.pharmacyName = ph ? ph.name : '';
        return order;
      });
    },
    setOrderStatus(id, status, note) {
      return mutate((d) => {
        const o = d.orders.find((x) => x.id === id);
        if (!o) return null;
        if (status === 'accepted' && o.status === 'pending') {
          // reserve stock
          o.items.forEach((it) => {
            const inv = d.inventory.find((i) => i.pharmacyId === o.pharmacyId && i.medicineId === it.medicineId);
            if (inv) { inv.stock = Math.max(0, (inv.stock || 0) - it.qty); inv.updatedAt = Date.now(); }
          });
        }
        o.status = status;
        o.history.push({ status, at: Date.now(), note: note || '' });
        if (note) o.statusNote = note;
        const ph = d.pharmacies.find((p) => p.id === o.pharmacyId);
        if (status === 'cancelled') {
          pushNote(d, 'pharmacy:' + o.pharmacyId, { type: 'order', ref: o.id, title: `Order ${o.code} cancelled`, body: `${o.customerName} cancelled the request.` });
        } else {
          const labels = window.ORDER_LABELS || {};
          pushNote(d, 'customer:' + o.customerId, {
            type: 'order', ref: o.id, title: `${ph ? ph.name : 'Pharmacy'}: ${labels[status] || status}`,
            body: `Order ${o.code}${note ? ' – ' + note : ''}`,
          });
        }
        return o;
      });
    },

    // ---------- Inquiries (ask a pharmacy if they have a medicine) ----------
    inquiries() { return db().inquiries; },
    createInquiry(q) {
      q.pharmacyIds = q.pharmacyIds.filter((id) => Store.isActive(Store.pharmacy(id)));
      if (!q.pharmacyIds.length) throw new Error('No active pharmacies to send this to.');
      return mutate((d) => {
        const inq = Object.assign({ id: uid('q'), code: code('ASK'), createdAt: Date.now(), responses: {} }, q);
        d.inquiries.push(inq);
        inq.pharmacyIds.forEach((pid) => pushNote(d, 'pharmacy:' + pid, {
          type: 'inquiry', ref: inq.id, title: 'Customer is asking for a medicine',
          body: `${inq.customerName || 'A customer'} asks: "${inq.medicineText}" (qty ${inq.qty})`,
        }));
        return inq;
      });
    },
    respondInquiry(id, pharmacyId, resp) {
      return mutate((d) => {
        const q = d.inquiries.find((x) => x.id === id);
        if (!q) return null;
        q.responses[pharmacyId] = Object.assign({ at: Date.now() }, resp);
        const ph = d.pharmacies.find((p) => p.id === pharmacyId);
        pushNote(d, 'customer:' + q.customerId, {
          type: 'inquiry', ref: q.id,
          title: `${ph ? ph.name : 'Pharmacy'} replied`,
          body: resp.available ? `"${q.medicineText}" is available${resp.price ? ' · Rs ' + resp.price : ''}` : `"${q.medicineText}" is not available`,
        });
        return q;
      });
    },

    // ---------- Notifications ----------
    notifications(to) { return db().notifications.filter((n) => n.to === to); },
    unread(to) { return db().notifications.filter((n) => n.to === to && !n.read).length; },
    markRead(to, ref) {
      const hit = (n) => n.to === to && !n.read && (!ref || n.ref === ref);
      if (!db().notifications.some(hit)) return; // nothing to do – avoid a needless change event
      return mutate((d) => d.notifications.forEach((n) => { if (hit(n)) n.read = true; }));
    },
  };

  window.Store = Store;
  window.ORDER_LABELS = {
    pending: 'Waiting for pharmacy', accepted: 'Accepted', ready: 'Ready for collection',
    out_for_delivery: 'Out for delivery', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled',
  };
})();
