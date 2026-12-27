/* รวมข้อมูลผู้ป่วยหนึ่งรายจากสองเครื่อง แบบสามทาง (ฉบับที่เคยตรงกัน, เครื่องนี้, Drive) ไม่มี DOM ทดสอบได้ด้วย node */
(function (root) {
  const blank = v => v === undefined || v === null || v === '';
  const isO = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  /* เรียงคีย์ก่อนเทียบ ลำดับคีย์ต่างกันจึงไม่นับว่าแก้ */
  const canon = v => Array.isArray(v) ? v.map(canon) : isO(v) ? Object.fromEntries(Object.keys(v).sort().filter(k => !blank(v[k])).map(k => [k, canon(v[k])])) : typeof v === 'number' ? String(v) : v;
  const same = (a, b) => (blank(a) && blank(b)) || (!blank(a) && !blank(b) && JSON.stringify(canon(a)) === JSON.stringify(canon(b)));
  const LISTS = ['prior', 'visits', 'cycles', 'photos'], ATOM = ['parts', 'hr'], SKIP = ['at'];
  const nid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('');
  /* ทุกรายการในตารางย่อยต้องมีรหัส จึงรวมจากสองเครื่องได้โดยไม่สลับแถว */
  const stamp = p => { for (const k of LISTS) for (const x of p[k] || []) if (!x._id) x._id = nid(); return p; };

  function mergeObj(b, l, r, path, cf) {
    const out = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
      if (SKIP.includes(k)) { out[k] = blank(l[k]) || (!blank(r[k]) && r[k] > l[k]) ? r[k] : l[k]; continue; }
      const B = b ? b[k] : undefined, L = l[k], R = r[k], at = path.concat(k);
      if (!path.length && LISTS.includes(k)) out[k] = mergeList(B, L || [], R || [], at, cf);
      else if (same(L, R)) out[k] = blank(L) ? R : L;
      else if (path[0] === 'dx' && (k === 'major' || k === 'minor') && l.hr && r.hr) out[k] = L; /* นับใหม่จากรายการที่ติ๊กใน count */
      else if (b && same(L, B)) out[k] = R;
      else if (b && same(R, B)) out[k] = L;
      else if (!b && blank(L)) out[k] = R;
      else if (!b && blank(R)) out[k] = L;
      else if (isO(L) && isO(R) && !ATOM.includes(k)) out[k] = mergeObj(isO(B) ? B : b ? {} : null, L, R, at, cf);
      else { out[k] = L; cf.push({ path: at, l: L, r: R, use: v => { out[k] = v; } }); }
      if (out[k] === undefined) delete out[k];
    }
    return out;
  }
  function mergeList(B, L, R, path, cf) {
    const m = a => new Map((a || []).map(x => [x._id, x])), b = m(B), l = m(L), r = m(R), out = [];
    for (const id of new Set([...l.keys(), ...r.keys()])) {
      const x = l.get(id), y = r.get(id), z = b.get(id);
      if (x && y) out.push(mergeObj(z || null, x, y, path.concat(id), cf));
      else {
        const have = x || y; /* อีกฝั่งลบไปแล้ว: ลบตามถ้าฝั่งนี้ไม่ได้แก้ ถ้าแก้ให้เก็บไว้ */
        if (z && same(z, have)) continue;
        out.push(have);
      }
    }
    return out;
  }
  function merge(base, l, r) {
    const cf = [];
    if (l.deleted && r.deleted) return { p: l.photoIds?.length >= (r.photoIds?.length || 0) ? l : r, cf };
    if (l.deleted || r.deleted) {
      const live = l.deleted ? r : l, dead = l.deleted ? l : r;
      if (base && same({ ...base, at: '' }, { ...live, at: '' })) return { p: dead, cf };
      const res = { p: live, cf };
      cf.push({ path: ['deleted'], l: l.deleted ? 'ลบแล้ว' : 'ยังเก็บไว้และมีการแก้', r: r.deleted ? 'ลบแล้ว' : 'ยังเก็บไว้และมีการแก้', side: { l, r }, use: v => { res.p = v; } });
      return res;
    }
    return { p: mergeObj(base && !base.deleted ? base : null, l, r, [], cf), cf };
  }
  /* จำนวนข้อต้องตรงกับรายการที่ติ๊กหลังรวมข้อมูล */
  const count = p => { const h = p.dx?.hr; if (h) { p.dx.major = String(Object.keys(h.ma || {}).length); p.dx.minor = String(Object.keys(h.mi || {}).length); } return p; };
  const api = { count, merge, stamp, same, nid };
  if (typeof module !== 'undefined') module.exports = api; else root.MG = api;
})(typeof self !== 'undefined' ? self : this);
