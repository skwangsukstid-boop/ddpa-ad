/* ซิงก์กับ Google Drive ส่วนตัว (พื้นที่ซ่อนของแอป appDataFolder) ทุกไฟล์เข้ารหัสในเครื่องก่อนส่ง ไม่โหลดสคริปต์จาก Google */
const GD = (() => {
  const API = 'https://www.googleapis.com/', SCOPE = 'https://www.googleapis.com/auth/drive.appdata', own = VT.own, HIST = 300;
  const here = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const token = () => { try { const t = JSON.parse(sessionStorage.getItem('gd')); return t && t.exp > Date.now() ? t.t : null; } catch { return null; } };
  /* known: เครื่องที่เคยซิงก์แล้วไม่ถามบัญชีซ้ำ เว้นแต่ครั้งก่อนเข้าผิดบัญชี */
  const forget = () => { sessionStorage.removeItem('gd'); sessionStorage.setItem('gd-pick', '1'); };
  function signIn(intent, known) {
    const pick = !known || sessionStorage.getItem('gd-pick'); sessionStorage.removeItem('gd-pick');
    const st = MG.nid() + MG.nid(); sessionStorage.setItem('gd-st', JSON.stringify({ st, intent }));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: here(), response_type: 'token', scope: SCOPE, state: st, ...(pick && { prompt: 'select_account' }) }));
  }
  /* เรียกก่อนอย่างอื่นตอนเปิดหน้า ลบโทเคนออกจากแถบที่อยู่ทันที */
  function back() {
    const h = new URLSearchParams(location.hash.slice(1)); if (!h.has('state')) return null;
    history.replaceState(null, '', here()); let s = null; try { s = JSON.parse(sessionStorage.getItem('gd-st')); } catch { } sessionStorage.removeItem('gd-st');
    if (!s || s.st !== h.get('state')) return { err: 'การเข้าสู่ระบบ Google ไม่สมบูรณ์ ลองใหม่' };
    if (h.has('error')) forget();
    if (h.has('error')) return { err: h.get('error') === 'access_denied' ? 'ยังไม่ได้อนุญาตให้ใช้ Google Drive' : 'เข้าสู่ระบบ Google ไม่สำเร็จ' };
    if (h.has('scope') && !h.get('scope').split(' ').includes(SCOPE)) return { err: 'ยังไม่ได้ติ๊กอนุญาตให้แอปเก็บข้อมูลใน Google Drive' };
    sessionStorage.setItem('gd', JSON.stringify({ t: h.get('access_token'), exp: Date.now() + (+h.get('expires_in') - 60) * 1000 })); return { intent: s.intent };
  }
  async function rq(path, o = {}, tries = 4) {
    const t = token(); if (!t) throw Object.assign(own('ต้องเข้าสู่ระบบ Google อีกครั้ง'), { auth: true });
    let r; try { r = await fetch(API + path, { ...o, cache: 'no-store', headers: { ...o.headers, Authorization: 'Bearer ' + t } }); } catch { throw own('ต่ออินเทอร์เน็ตไม่ได้ ข้อมูลในเครื่องยังอยู่ครบ ซิงก์ใหม่ภายหลังได้'); }
    if (r.ok) return r; if (r.status === 401) { sessionStorage.removeItem('gd'); throw Object.assign(own('ต้องเข้าสู่ระบบ Google อีกครั้ง'), { auth: true }); }
    let why = ''; try { why = (await r.json()).error.errors[0].reason; } catch { }
    if (why === 'storageQuotaExceeded') throw own('พื้นที่ Google Drive เต็ม');
    if (tries > 1 && (r.status === 429 || r.status >= 500 || /rateLimit/i.test(why))) { await new Promise(z => setTimeout(z, 2 ** (4 - tries) * 800)); return rq(path, o, tries - 1); }
    throw Object.assign(own('Google Drive ตอบกลับผิดพลาด (' + r.status + (why ? ' ' + why : '') + ')'), { status: r.status });
  }
  async function ls() {
    const m = new Map(); let pt = '';
    do {
      const j = await (await rq('drive/v3/files?' + new URLSearchParams({ spaces: 'appDataFolder', pageSize: '1000', orderBy: 'createdTime', fields: 'nextPageToken,files(id,name,md5Checksum)', ...(pt && { pageToken: pt }) }))).json();
      for (const f of j.files) if (!m.has(f.name)) m.set(f.name, f); pt = j.nextPageToken || '';
    } while (pt); return m;
  }
  const down = async id => (await rq('drive/v3/files/' + id + '?alt=media')).arrayBuffer(), stat = async id => (await rq('drive/v3/files/' + id + '?fields=id,name,md5Checksum')).json();
  const drop = id => rq('drive/v3/files/' + id, { method: 'DELETE' }).catch(e => { if (e.status !== 404) throw e; });
  async function up(name, body, id) {
    if (id) return (await rq('upload/drive/v3/files/' + id + '?uploadType=media&fields=id,name,md5Checksum', { method: 'PATCH', headers: { 'Content-Type': 'application/octet-stream' }, body })).json();
    const B = 'b' + MG.nid(), meta = JSON.stringify({ name, parents: ['appDataFolder'] });
    return (await rq('upload/drive/v3/files?uploadType=multipart&fields=id,name,md5Checksum', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + B }, body: new Blob([`--${B}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${B}\r\nContent-Type: application/octet-stream\r\n\r\n`, body, `\r\n--${B}--`]) })).json();
  }
  const js = o => new TextEncoder().encode(JSON.stringify(o)), un = b => JSON.parse(new TextDecoder().decode(b));

  async function join(pass) {
    const f = (await ls()).get('vault.json'); if (!f) throw own('ไม่พบคลังข้อมูลในบัญชี Google นี้ ซิงก์จากเครื่องแรกก่อน หรือเลือกบัญชีให้ตรงกัน');
    const v = un(await down(f.id)); await VT.check(v, pass); v.devs = (v.devs || 1) + 1; await up('vault.json', js(v), f.id); await VT.adopt(v, pass);
    return String.fromCharCode(66 + (v.devs - 2) % 14);
  }
  async function vaultSync(files, meta) {
    const f = files.get('vault.json'), v = VT.vault;
    if (!f) { if (meta.linked) throw Object.assign(own('ไม่พบคลังข้อมูลเดิมในบัญชี Google นี้ กดซิงก์อีกครั้งเพื่อเลือกบัญชีเดิม'), { acct: true }); await up('vault.json', js(v)); return; }
    const r = un(await down(f.id)); if (r.id !== v.id) throw Object.assign(own('บัญชี Google นี้มีคลังข้อมูลอีกชุดอยู่แล้ว กดซิงก์อีกครั้งเพื่อเลือกบัญชีอื่น หรือถ้าต้องการใช้ชุดนั้น ให้ล้างข้อมูลในเครื่องนี้ แล้วเลือกเชื่อมกับข้อมูลใน Drive'), { acct: true });
    const devs = Math.max(r.devs || 1, v.devs || 1), w = { ...(r.at > v.at ? r : v), devs };
    if (JSON.stringify(w) !== JSON.stringify(v)) await VT.setVault(w); if (w.at !== r.at || devs !== r.devs) await up('vault.json', js(w), f.id);
  }

  /* คืนค่า true เมื่อข้อมูลรายนี้ตรงกับ Drive แล้ว */
  async function one(id, f, ask, st) {
    const name = 'r_' + id;
    for (let go = 0; go < 4; go++) {
      const rec = await VT.read('rec', id); f = f && go ? await stat(f.id) : f;
      const put = async (p, rev, hist, md5, fid) => { await VT.save('rec', id, { p, base: p, rev, hist, md5, fid, dirty: false }); };
      const push = async (p, R) => {
        if (f && (await stat(f.id)).md5Checksum !== f.md5Checksum) return false; /* อีกเครื่องเพิ่งส่งขึ้นมา เริ่มรายนี้ใหม่ */
        const rev = MG.nid(), hist = [...new Set([...(R?.hist || []), R?.rev, ...(rec?.hist || []), rec?.rev].filter(Boolean))].slice(-HIST);
        const g = await up(name, await VT.seal(name, { p, rev, hist }), f?.id); await put(p, rev, hist, g.md5Checksum, g.id); st.up++; return true;
      };
      if (!f) { if (await push(rec.p, null)) return true; continue; }
      if (rec && rec.md5 === f.md5Checksum) { if (!rec.dirty) return true; if (await push(rec.p, null)) return true; continue; }
      const R = await VT.unseal(name, await down(f.id));
      if (!rec) { await put(R.p, R.rev, R.hist, f.md5Checksum, f.id); st.down++; return true; }
      const follows = rec.rev && (R.rev === rec.rev || R.hist.includes(rec.rev));
      if (!rec.dirty && follows) { await put(R.p, R.rev, R.hist, f.md5Checksum, f.id); st.down++; return true; }
      /* ถ้าฉบับบน Drive ไม่ได้ต่อจากฉบับที่เครื่องนี้เคยเห็น จะไม่เชื่อฉบับฐาน และถามทุกช่องที่ต่างกัน */
      const m = MG.merge(follows ? rec.base : null, rec.p, R.p);
      if (m.cf.length) { const c = await ask(rec.p, R.p, m.cf); if (!c) { st.skip++; return false; } m.cf.forEach((x, i) => x.use(x.side ? x.side[c[i]] : x[c[i]])); }
      const p = MG.count(m.p);
      if (MG.same({ ...p, at: '' }, { ...R.p, at: '' })) { await put(R.p, R.rev, [...new Set([...R.hist, rec.rev].filter(Boolean))].slice(-HIST), f.md5Checksum, f.id); st.down++; return true; }
      p.at = new Date().toISOString(); if (await push(p, R)) { st.down++; return true; }
    }
    throw own('มีอีกเครื่องกำลังซิงก์อยู่ รอสักครู่แล้วลองใหม่');
  }

  async function sync(meta, say, ask) {
    const st = { up: 0, down: 0, pu: 0, pd: 0, skip: 0, wait: 0, bad: 0 }; say('กำลังเปิด Google Drive');
    const files = await ls(); await vaultSync(files, meta); meta.linked = true;
    const local = await VT.keys('rec'), ids = [...new Set([...local, ...[...files.keys()].filter(n => n.startsWith('r_')).map(n => n.slice(2))])];
    const have = new Set(await VT.keys('img'));
    /* ส่งรูปก่อนข้อมูล อีกเครื่องจึงไม่เห็นรายการรูปที่ยังไม่มีไฟล์ */
    const need = []; for (const id of local) { const p = (await VT.read('rec', id)).p; for (const x of p.deleted ? [] : p.photos || []) if (!x.gone && have.has(x._id) && !files.has('f_' + x._id)) need.push(x._id); }
    for (let i = 0; i < need.length; i++) { say(`กำลังส่งรูป ${i + 1} จาก ${need.length}`); const n = 'f_' + need[i], g = await up(n, await VT.get('img', need[i])); files.set(n, g); st.pu++; }
    for (let i = 0; i < ids.length; i++) { say(`กำลังเทียบข้อมูล ${i + 1} จาก ${ids.length} ราย`); try { await one(ids[i], files.get('r_' + ids[i]), ask, st); } catch (e) { if (e.message !== 'ถอดรหัสข้อมูลไม่ได้') throw e; st.bad++; } }
    const get = [], kill = []; for (const id of await VT.keys('rec')) { const r = await VT.read('rec', id), p = r.p; for (const x of p.deleted ? [] : p.photos || []) (x.gone ? (r.dirty ? [] : kill) : have.has(x._id) ? [] : get).push(x._id); if (p.deleted && !r.dirty) kill.push(...(p.photoIds || [])); }
    for (let i = 0; i < get.length; i++) { say(`กำลังรับรูป ${i + 1} จาก ${get.length}`); const f = files.get('f_' + get[i]); if (!f) { st.wait++; continue; } const b = await down(f.id); try { await VT.unseal('img:' + get[i], b, true); } catch { st.bad++; continue; } await VT.put('img', get[i], b); st.pd++; }
    for (const id of kill) { await VT.del('img', id); const f = files.get('f_' + id); if (f) await drop(f.id); }
    return st;
  }
  /* ใช้เมื่อข้อมูลบน Drive ถูกลบไป แล้วต้องการส่งจากเครื่องนี้ขึ้นใหม่ทั้งหมด */
  async function relink() { for (const id of await VT.keys('rec')) { const r = await VT.read('rec', id); delete r.md5; delete r.fid; r.dirty = true; await VT.save('rec', id, r); } }
  return { ready: () => /\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID), token, signIn, forget, back, join, sync, relink };
})();
