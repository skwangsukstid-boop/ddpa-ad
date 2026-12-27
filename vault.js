/* ที่เก็บในเครื่องแบบเข้ารหัส: IndexedDB + AES-GCM 256 กุญแจข้อมูลสุ่ม ห่อด้วยกุญแจจากรหัสผ่าน (PBKDF2-SHA256) */
const VT = (() => {
  const ITER = 600000, enc = new TextEncoder(), dec = new TextDecoder();
  let db = null, key = null, vault = null;
  const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const own = m => Object.assign(Error(m), { own: true });
  const open = () => new Promise((ok, no) => {
    const q = indexedDB.open('ddpa-ad', 1);
    q.onupgradeneeded = () => ['kv', 'rec', 'img'].forEach(s => q.result.createObjectStore(s));
    q.onsuccess = () => { db = q.result; db.onversionchange = () => db.close(); ok(); }; q.onerror = () => no(q.error);
  });
  const tx = (s, mode, fn) => new Promise((ok, no) => { const t = db.transaction(s, mode), q = fn(t.objectStore(s)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); });
  const get = (s, k) => tx(s, 'readonly', o => o.get(k)), put = (s, k, v) => tx(s, 'readwrite', o => o.put(v, k)), del = (s, k) => tx(s, 'readwrite', o => o.delete(k)), keys = s => tx(s, 'readonly', o => o.getAllKeys());

  async function wrapKey(pass, salt, iter) {
    const m = await crypto.subtle.importKey('raw', enc.encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function wrap(raw, pass, id) {
    const salt = rnd(16), iv = rnd(12), k = await wrapKey(pass, salt, ITER);
    return { salt: b64(salt), iv: b64(iv), iter: ITER, key: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, k, raw)) };
  }
  async function unwrap(v, pass) {
    if (!(v?.wrap?.iter >= 100000 && v.wrap.iter <= 1e7)) throw own('ไฟล์กุญแจไม่ถูกต้อง');
    const k = await wrapKey(pass, un64(v.wrap.salt), v.wrap.iter);
    try { return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(v.wrap.iv), additionalData: enc.encode(v.id) }, k, un64(v.wrap.key)); } catch { throw own('รหัสผ่านไม่ถูกต้อง'); }
  }
  const use = async raw => { key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); };

  /* name ผูกกับเนื้อหา สลับไฟล์กันแล้วจะเปิดไม่ได้ */
  async function seal(name, data) {
    const iv = rnd(12), body = data instanceof ArrayBuffer || ArrayBuffer.isView(data) ? data : enc.encode(JSON.stringify(data)), c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(name) }, key, body);
    const o = new Uint8Array(12 + c.byteLength); o.set(iv); o.set(new Uint8Array(c), 12); return o.buffer;
  }
  async function unseal(name, buf, raw) {
    const u = new Uint8Array(buf); let p;
    try { p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: enc.encode(name) }, key, u.subarray(12)); } catch { throw own('ถอดรหัสข้อมูลไม่ได้'); }
    return raw ? p : JSON.parse(dec.decode(p));
  }
  const save = async (s, k, d) => put(s, k, await seal(s + ':' + k, d));
  const read = async (s, k, raw) => { const b = await get(s, k); return b === undefined ? null : unseal(s + ':' + k, b, raw); };
  const strong = p => { if ([...p].length < 10) throw own('รหัสผ่านต้องยาวอย่างน้อย 10 ตัวอักษร'); };

  return {
    open, get, put, del, keys, save, read, seal, unseal, own,
    get vault() { return vault; }, get unlocked() { return !!key; },
    load: async () => (vault = await get('kv', 'vault') || null),
    async create(pass) {
      strong(pass); const raw = rnd(32), id = MG.nid(); vault = { v: 1, id, at: new Date().toISOString(), devs: 1, wrap: await wrap(raw, pass, id) };
      await use(raw); await put('kv', 'vault', vault);
    },
    async adopt(v, pass) { const raw = await unwrap(v, pass); vault = v; await use(raw); await put('kv', 'vault', v); },
    async unlock(pass) { await use(await unwrap(vault, pass)); },
    async setVault(v) { vault = v; await put('kv', 'vault', v); },
    async change(old, pass) { strong(pass); const raw = await unwrap(vault, old); await this.setVault({ ...vault, at: new Date().toISOString(), wrap: await wrap(raw, pass, vault.id) }); },
    check: (v, pass) => unwrap(v, pass),
    lock() { key = null; },
    async wipe() { key = null; db.close(); await new Promise((ok, no) => { const q = indexedDB.deleteDatabase('ddpa-ad'); q.onsuccess = ok; q.onerror = () => no(q.error); q.onblocked = () => no(own('ปิดหน้าต่างอื่นของแอปนี้ก่อน')); }); },

    /* ไฟล์สำรอง: DDPABK1 แล้วตามด้วย [ความยาวหัว 4 ไบต์][หัว JSON][เนื้อหาเข้ารหัส] ต่อกันไป ไม่ต้องโหลดรูปทั้งหมดพร้อมกันตอนกู้ */
    async backup() {
      const parts = [enc.encode('DDPABK1')], add = (h, body) => { const j = enc.encode(JSON.stringify({ ...h, n: body.byteLength })), l = new Uint8Array(4); new DataView(l.buffer).setUint32(0, j.length); parts.push(l, j, new Blob([body])); };
      let n = 0; add({ s: 'vault' }, enc.encode(JSON.stringify(vault)));
      for (const s of ['rec', 'img']) for (const k of await keys(s)) { add({ s, k }, await get(s, k)); n++; }
      add({ s: 'end', count: n }, new Uint8Array(0)); return new Blob(parts, { type: 'application/octet-stream' });
    },
    async restore(file, pass) {
      const bad = () => own('ไฟล์สำรองไม่ถูกต้องหรือไม่ครบ'), sl = (a, n) => file.slice(a, a + n).arrayBuffer();
      if (dec.decode(await sl(0, 7)) !== 'DDPABK1') throw bad();
      const idx = []; let o = 7, end = null, v = null;
      while (o < file.size && !end) {
        const hl = await sl(o, 4); if (hl.byteLength < 4) throw bad(); const n = new DataView(hl).getUint32(0); if (n > 5000) throw bad();
        let h; try { h = JSON.parse(dec.decode(await sl(o + 4, n))); } catch { throw bad(); } const at = o + 4 + n; o = at + h.n; if (o > file.size) throw bad();
        if (h.s === 'vault') v = JSON.parse(dec.decode(await sl(at, h.n))); else if (h.s === 'end') end = h; else if (h.s === 'rec' || h.s === 'img') idx.push({ ...h, at }); else throw bad();
      }
      if (!v || !end || end.count !== idx.length) throw bad();
      await use(await unwrap(v, pass));
      try {
        for (const h of idx) { const b = await sl(h.at, h.n); await unseal(h.s + ':' + h.k, b, true); await put(h.s, h.k, b); }
        vault = v; await put('kv', 'vault', v);
      } catch (e) { for (const h of idx) await del(h.s, h.k); key = null; vault = null; throw e; }
      return idx.length;
    }
  };
})();
