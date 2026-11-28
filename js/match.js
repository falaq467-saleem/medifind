/* Medicine search + prescription text matching (tolerant to typos / OCR errors). */
(function () {
  // lower-case, split letters from digits ("500mg" -> "500 mg"), drop punctuation
  function norm(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/(\d)([a-z])/g, '$1 $2')
      .replace(/([a-z])(\d)/g, '$1 $2')
      .replace(/[^a-z0-9.]+/g, ' ')
      .replace(/(^|\s)\.+|\.+(\s|$)/g, ' ')
      .trim();
  }
  const words = (s) => norm(s).split(' ').filter(Boolean);
  const isNum = (w) => /^\d+(\.\d+)?$/.test(w);

  function lev(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  // Is OCR/typed word `w` close enough to dictionary word `target`?
  function close(w, target) {
    if (w === target) return true;
    if (isNum(target) || target.length <= 3 || isNum(w)) return false;
    // OCR often cuts words short ("Glucoph") – accept a long-enough prefix
    if (w.length >= 5 && target.startsWith(w) && target.length - w.length <= 3) return true;
    const tol = target.length <= 4 ? 0 : target.length <= 6 ? 1 : target.length <= 9 ? 2 : 3;
    return tol > 0 && Math.abs(w.length - target.length) <= tol && lev(w, target) <= tol;
  }
  // Fix common OCR digit/letter swaps inside words: "Aug0mentin" -> "augomentin", "F1agyl" -> "flagyl"
  function ocrClean(line) {
    let s = String(line).toLowerCase();
    for (let k = 0; k < 2; k++) {
      s = s.replace(/([a-z])0(?=[a-z])/g, '$1o').replace(/([a-z])[1|](?=[a-z])/g, '$1l').replace(/([a-z])5(?=[a-z])/g, '$1s');
    }
    return s;
  }
  const looksLikeMedLine = (l) =>
    /^\s*(\d+\s*[.)-]|tab|cap|syp|syr|inj|susp|drop|cream|oint|sachet|inh)/i.test(l) || /\d\s*(mg|ml|mcg|g|iu)\b/i.test(l);

  // ---------- Search box ----------
  function search(query, catalog) {
    const toks = words(query);
    if (!toks.length) return [];
    const out = [];
    for (const m of catalog) {
      const hay = words(`${m.brand} ${m.generic} ${m.strength} ${m.form} ${m.category || ''}`);
      let score = 0, ok = true;
      for (const t of toks) {
        let best = 0;
        for (const w of hay) {
          if (w === t) best = Math.max(best, 3);
          else if (w.startsWith(t)) best = Math.max(best, 2);
          else if (t.length >= 4 && close(t, w)) best = Math.max(best, 1);
        }
        if (!best) { ok = false; break; }
        score += best;
      }
      if (ok) {
        if (words(m.brand)[0] && words(m.brand)[0].startsWith(toks[0])) score += 3;
        out.push({ m, score });
      }
    }
    out.sort((a, b) => b.score - a.score || a.m.brand.localeCompare(b.m.brand));
    return out.map((x) => x.m);
  }

  // ---------- Prescription text -> medicines ----------
  // Returns [{ key, label, line, options: [medicine], selectedId }]
  // opts.everyLineIsMedicine: lines came from the AI reader, so report every unmatched line
  function fromText(text, catalog, opts) {
    opts = opts || {};
    const lines = String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const brands = [...new Set(catalog.map((m) => m.brand))]
      .map((b) => ({ b, w: words(b) }))
      .sort((x, y) => y.w.length - x.w.length || y.b.length - x.b.length);
    const generics = [...new Set(catalog.map((m) => m.generic))]
      .map((g) => ({ g, w: words(g).filter((x) => x.length > 2) }))
      .filter((x) => x.w.length)
      .sort((x, y) => y.w.length - x.w.length);

    const found = [];
    const seenKeys = new Set();

    const pickByStrength = (cands, nums) => {
      const hit = cands.filter((m) => {
        const sn = words(m.strength).filter(isNum);
        return sn.length && nums.includes(sn[0]);
      });
      return hit.length ? hit : cands;
    };

    const unmatched = [];
    for (const line of lines) {
      const ws = words(ocrClean(line));
      const before = found.length;
      const nums = ws.filter(isNum);
      const used = new Set();
      let matchedInLine = false;

      const tryMatch = (pattern) => {
        for (let i = 0; i + pattern.length <= ws.length; i++) {
          let ok = true;
          for (let j = 0; j < pattern.length; j++) {
            if (used.has(i + j) || !close(ws[i + j], pattern[j])) { ok = false; break; }
          }
          if (ok) { for (let j = 0; j < pattern.length; j++) used.add(i + j); return true; }
        }
        // OCR sometimes splits one word in two ("Aug mentin")
        if (pattern.length === 1 && pattern[0].length >= 6) {
          for (let i = 0; i + 1 < ws.length; i++) {
            if (used.has(i) || used.has(i + 1) || isNum(ws[i]) || isNum(ws[i + 1])) continue;
            if (close(ws[i] + ws[i + 1], pattern[0])) { used.add(i); used.add(i + 1); return true; }
          }
        }
        return false;
      };

      for (const { b, w } of brands) {
        if (!tryMatch(w)) continue;
        matchedInLine = true;
        const opts = pickByStrength(catalog.filter((m) => m.brand === b), nums);
        const key = opts.map((m) => m.id).join('|');
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        found.push({ key, label: b, line, options: catalog.filter((m) => m.brand === b), selectedId: opts[0].id });
      }
      if (!matchedInLine) {
        for (const { g, w } of generics) {
          if (!tryMatch(w)) continue;
          matchedInLine = true;
          const all = catalog.filter((m) => m.generic === g);
          const opts = pickByStrength(all, nums);
          const key = 'g:' + opts.map((m) => m.id).join('|');
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          found.push({ key, label: g + ' (generic)', line, options: all, selectedId: opts[0].id });
        }
      }
      if (!matchedInLine && found.length === before && (opts.everyLineIsMedicine || looksLikeMedLine(line))) unmatched.push(line);
    }
    return { items: found, unmatched };
  }

  window.Match = { norm, lev, search, fromText };
})();
