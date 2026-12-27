/* หน้าล็อก ซิงก์ สำรอง กู้คืน นำเข้าข้อมูลเดิม และการติดตั้งแบบออฟไลน์ */
const IDLE = 10 * 60e3, gate = $('#gate');
let busy = false, seen = Date.now(), auto = null;
const box = (id, l, ac) => `<label>${l}<input id="${id}" type="password" autocomplete="${ac}" autocapitalize="off" spellcheck="false"></label>`;
const drawGate = (html, err = '') => { gate.hidden = false; gate.innerHTML = `<div><h1>DDPA ผื่นภูมิแพ้ผิวหนัง</h1>${html}<p id="gerr" role="alert" style="color:var(--bad)">${esc(err)}</p></div>`; gate.querySelector('input')?.focus(); };
const act = (id, fn) => { const b = $('#' + id); if (b) b.onclick = async () => { if (b.disabled) return; b.disabled = true; $('#gerr').textContent = ''; try { await fn(); } catch (e) { const g = $('#gerr'); if (g) g.textContent = why(e); } b.disabled = false; }; gate.onkeydown = e => { if (e.key === 'Enter' && e.target.type === 'password') gate.querySelector('button.p')?.click(); }; };
const pair = () => { const a = $('#p1').value; if (a !== $('#p2').value) throw VT.own('รหัสผ่านสองช่องไม่ตรงกัน'); return a; };

function gateNew(err) {
  drawGate(`<p>ข้อมูลและรูปจะเก็บแบบเข้ารหัสในเครื่องนี้</p><button class="p" id="g1">เริ่มใหม่ที่เครื่องแรก</button><button id="g2">เชื่อมกับข้อมูลที่มีใน Google Drive</button><button id="g3">กู้จากไฟล์สำรอง</button>${GD.ready() ? '' : '<p class="sm mut">ยังไม่ได้ตั้งค่า Google ในแอปนี้ จึงยังเชื่อม Drive ไม่ได้ ใช้ในเครื่องเดียวได้ตามปกติ</p>'}`, err);
  if (!GD.ready()) $('#g2').disabled = true;
  $('#g1').onclick = () => { drawGate(`<p>ตั้งรหัสผ่านอย่างน้อย 10 ตัวอักษร แนะนำให้ใช้คำหลายคำต่อกัน</p><p><b>ไม่มีใครกู้รหัสผ่านนี้ให้ได้ ถ้าลืมจะเปิดข้อมูลไม่ได้เลย</b> จดเก็บไว้ในที่ปลอดภัย</p>${box('p1', 'รหัสผ่าน', 'new-password')}${box('p2', 'พิมพ์อีกครั้ง', 'new-password')}<button class="p" id="go">เริ่มใช้</button><button class="l" id="bk">กลับ</button>`); $('#bk').onclick = () => gateNew(); act('go', async () => { await VT.create(pair()); meta = { topNo: 0, letter: '' }; await saveMeta(); await enter(); }); };
  $('#g2').onclick = () => GD.token() ? gateJoin() : GD.signIn('join');
  $('#g3').onclick = () => { drawGate(`<label>ไฟล์สำรอง (.ddpabak)<input id="bf" type="file"></label>${box('p1', 'รหัสผ่านที่ใช้ตอนสำรอง', 'current-password')}<button class="p" id="go">กู้ข้อมูล</button><button class="l" id="bk">กลับ</button>`); $('#bk').onclick = () => gateNew(); act('go', async () => { const f = $('#bf').files[0]; if (!f) throw VT.own('เลือกไฟล์สำรองก่อน'); const n = await VT.restore(f, $('#p1').value); meta = { topNo: 0, letter: String.fromCharCode(80 + crypto.getRandomValues(new Uint8Array(1))[0] % 11) }; await saveMeta(); await enter(); toast('กู้ข้อมูลแล้ว ' + n + ' รายการ รวมรูป'); }); };
}
function gateJoin(err) {
  drawGate(`<p>พบบัญชี Google แล้ว ใส่รหัสผ่านเดียวกับที่ตั้งไว้ในเครื่องแรก</p>${box('p1', 'รหัสผ่าน', 'current-password')}<button class="p" id="go">เชื่อมและรับข้อมูล</button><button class="l" id="bk">กลับ</button>`, err); $('#bk').onclick = () => gateNew();
  act('go', async () => { const letter = await GD.join($('#p1').value); meta = { topNo: 0, letter, linked: true }; await saveMeta(); await enter(); await runSync(); });
}
function gateLock(err) { drawGate(`<p>แอปล็อกอยู่</p>${box('p1', 'รหัสผ่าน', 'current-password')}<button class="p" id="go">ปลดล็อก</button>`, err); act('go', async () => { await VT.unlock($('#p1').value); await enter(); if (auto === 'sync') { auto = null; await runSync(); } }); }

async function enter() {
  meta = { topNo: 0, letter: '', ...(await VT.read('kv', 'meta')) }; await load(); seen = Date.now(); let h = null; try { h = await VT.read('kv', 'draft'); } catch { } await VT.del('kv', 'draft');
  view = 'home'; const x = location.hash.slice(1);
  if (h) { ({ sel, pid } = h); alone = h.alone; aloneAge = h.aloneAge; cur = h.cur; view = h.view; if (view === 'patient' && !list.some(p => p.id === pid) || view === 'new' && !cur) view = 'home'; }
  else if (['new', 'easi', 'criteria', 'data'].includes(x)) { view = x; if (x === 'new') cur = blank(); }
  gate.hidden = true; gate.innerHTML = ''; draw(); navigator.storage?.persist?.().catch(() => { }); remind(); autoSync();
}
const old = (d, n) => !d || AD.days(d.slice(0, 10), today()) >= n;
function remind() { if (!list.some(p => !p.demo) || !$('#note').hidden) return; if (old(meta.lastBackup, 14)) say(meta.lastBackup ? 'สำรองข้อมูลครั้งล่าสุด ' + T(meta.lastBackup.slice(0, 10)) + ' ควรสำรองใหม่ในเมนู ซิงก์และสำรอง' : 'ยังไม่เคยสำรองข้อมูล เปิดเมนู ซิงก์และสำรอง'); }
/* เก็บแบบฟอร์มที่กรอกค้างไว้แบบเข้ารหัส แล้วล้างข้อมูลออกจากหน้าจอและหน่วยความจำ */
const keep = () => VT.save('kv', 'draft', { view, cur: view === 'new' ? cur : null, sel, pid, alone, aloneAge });
async function lockApp() {
  if (!VT.unlocked) return; if (busy) { wantLock = quietOn; return; } try { await queue; await keep(); } catch { } VT.lock(); PH.clear(); list = []; cur = null; meta = { topNo: 0, letter: '' }; loaded = false; say('');
  document.querySelectorAll('dialog').forEach(d => { d.close(); d.innerHTML = ''; d.oninput = d.onchange = null; }); $('#main').innerHTML = ''; gateLock();
}
$('#lockb').onclick = lockApp; ['pointerdown', 'keydown', 'input'].forEach(e => addEventListener(e, () => { if (Date.now() - seen < IDLE) seen = Date.now(); }, { capture: true, passive: true }));
const idle = () => { if (VT.unlocked && Date.now() - seen >= IDLE) lockApp(); }; setInterval(idle, 15e3); document.addEventListener('visibilitychange', idle);

/* ---------- ไฟล์ออกจากเครื่อง ---------- */
function save(name, data) {
  const f = new File([data], name, { type: data.type || 'text/calendar' }), touch = matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] });
  if (!touch) { const u = URL.createObjectURL(f), a = Object.assign(document.createElement('a'), { href: u, download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 60e3); return Promise.resolve(true); }
  return new Promise(ok => { const D = $('#dlg'); let done = false; D.oninput = null; D.innerHTML = `<h2>ไฟล์พร้อมแล้ว</h2><p style="margin-block:10px">${esc(name)}</p><div class="row"><button class="p" id="sv">บันทึกหรือส่งไฟล์</button><button id="sc">ปิด</button></div>`; D.addEventListener('close', () => ok(done), { once: true }); $('#sc').onclick = () => D.close(); $('#sv').onclick = async () => { try { await navigator.share({ files: [f] }); done = true; D.close(); } catch { } }; D.showModal(); });
}

/* ---------- ซิงก์ ---------- */
const LB = { code: 'รหัส', birth: 'เดือนปีเกิด', sex: 'เพศ', wt: 'น้ำหนัก', ht: 'ส่วนสูง', right: 'สิทธิการรักษา', spec: 'สาขาแพทย์', drug: 'ยา', start: 'วันเริ่มยา', stopped: 'วันหยุดยา', nextVisit: 'นัดตรวจ', nextLab: 'นัดตรวจเลือด', reviewed: 'ทบทวน 12 เดือน', memo: 'ข้อมูลเพิ่มเติม', deleted: 'ผู้ป่วยรายนี้', topical: 'ยาทาคุมไม่ได้', relapse: 'กำเริบหลังหยุด JAK inhibitor', bio: 'เคยได้ biologic', bioh: 'ประวัติ biologic', photoOk: 'ยินยอมเก็บรูป', base: 'ก่อนเริ่มยา', dx: 'วินิจฉัย', hr: 'รายการ Hanifin & Rajka', major: 'จำนวน major', minor: 'จำนวน minor', labs: 'ผลตรวจ', safety: 'ความปลอดภัย', docs: 'เอกสาร', comorb: 'โรคร่วม', prior: 'การรักษาเดิม', visits: 'การตรวจ', cycles: 'คำขอ DDPA', photos: 'รูป', date: 'วันที่', easi: 'EASI', parts: 'คะแนน EASI รายบริเวณ', dose: 'ขนาดยา', iga: 'IGA', bsa: 'BSA', nrs: 'Itch NRS', dlqi: 'DLQI', poem: 'POEM', every: 'ระยะห่างการฉีด', note: 'หมายเหตุ', sent: 'วันที่ส่ง', res: 'ผล', from: 'เริ่มเบิกจ่าย', to: 'วันหมดอายุสิทธิ', type: 'แบบคำขอ', m: 'วิธีรักษา', end: 'วันหยุด', why: 'เหตุผล', before: 'EASI ก่อนให้ยา', after: 'EASI หลังให้ยา', site: 'ตำแหน่ง', gone: 'การลบรูป', worm: 'หนอนพยาธิ', ana: 'แพ้ยา', preg: 'ตั้งครรภ์หรือให้นมบุตร', sys: 'Systemic therapy ที่ใช้ร่วม', sae: 'Serious adverse reaction', infect: 'ติดเชื้อรุนแรง', tbact: 'วัณโรคระยะกำเริบ', liver: 'ตับผิดปกติรุนแรง', cancer: 'เคยได้ยารักษามะเร็ง', vte: 'ความเสี่ยง VTE', alg_abro: 'แพ้ Abrocitinib', alg_bari: 'แพ้ Baricitinib', alg_dupi: 'แพ้ Dupilumab' };
const VL = { y: 'มี / ใช่', n: 'ไม่มี / ไม่ใช่', M: 'ชาย', F: 'หญิง', pos: 'Positive', neg: 'Negative', nd: 'ยังไม่ตรวจ', nl: 'ปกติ', ab: 'ผิดปกติ', ok: 'อนุมัติ', no: 'ไม่อนุมัติ', wait: 'รอผล', IN: 'ขึ้นทะเบียน', RE: 'ต่ออายุ', true: 'ใช่', false: 'ไม่ใช่', ...Object.fromEntries(Object.entries(AD.DRUG).map(([k, x]) => [k, x.name])), ...AD.METHOD, ...AD.SPEC };
const val = v => v === undefined || v === null || v === '' ? 'ว่าง' : typeof v === 'object' && v.mi ? ['ma', 'mi'].map(g => HR[g].filter(([k]) => v[g][k]).map(x => x[1]).join(', ') || 'ไม่มี').join(' | ') : typeof v === 'object' ? 'คะแนนรวม ' + ['h', 't', 'u', 'l'].map(r => r + ':' + ['a', 'e', 'i', 'x', 'l'].map(k => v[r]?.[k] ?? 0).join('/')).join(' ') : /^\d{4}-\d\d(-\d\d)?$/.test(v) ? T(v) : VL[v] || String(v);
function ask(l, r, cf) {
  return new Promise(ok => {
    const D = $('#dlg'), name = c => { const q = c.path; let s = q.map((k, i) => i === 1 && ['prior', 'visits', 'cycles', 'photos'].includes(q[0]) ? (() => { const x = (l[q[0]] || []).find(x => x._id === k) || {}; return T(x.date || x.sent || x.start); })() : LB[k] || k); return s.join(' › '); }; let res = null;
    D.oninput = null; D.innerHTML = `<h2>${esc(l.code || r.code)} แก้ไม่ตรงกันสองเครื่อง</h2><p class="mut" style="margin-block:8px">เลือกค่าที่ถูกต้อง เทียบกับเวชระเบียนก่อนเลือก</p>${cf.map((c, i) => `<fieldset class="cf"><legend>${esc(name(c))}</legend><label><input type="radio" name="c${i}" value="l"><span>เครื่องนี้: <b>${esc(val(c.l))}</b></span></label><label><input type="radio" name="c${i}" value="r"><span>จาก Drive: <b>${esc(val(c.r))}</b></span></label></fieldset>`).join('')}<p id="derr" role="alert" style="color:var(--bad)"></p><div class="row"><button class="p" id="ck">ใช้ค่าที่เลือก</button><button id="cx">ข้ามรายนี้ไปก่อน</button></div>`;
    $('#ck').onclick = () => { const a = cf.map((c, i) => D.querySelector(`[name=c${i}]:checked`)?.value); if (a.some(x => !x)) return $('#derr').textContent = 'เลือกให้ครบทุกข้อ'; res = a; D.close(); }; $('#cx').onclick = () => D.close();
    D.addEventListener('close', () => ok(res), { once: true }); D.showModal();
  });
}
$('#sdlg').addEventListener('cancel', e => e.preventDefault());
async function runSync() {
  if (!GD.ready()) return toast('ยังไม่ได้ตั้งค่า Google ดูขั้นตอนในไฟล์ INSTALL.md'); if (view === 'new') return toast('บันทึกหรือยกเลิกแบบฟอร์มก่อนซิงก์'); if (busy) return toast('กำลังซิงก์อยู่ รอสักครู่');
  if (!navigator.onLine) return toast('ยังไม่ได้ต่ออินเทอร์เน็ต'); if (!GD.token()) { await keep(); return GD.signIn('sync', meta.linked); }
  busy = true; const S = $('#sdlg'); S.innerHTML = '<h2>กำลังซิงก์</h2><p id="sp" role="status" style="margin-top:10px"></p><p class="sm mut">อย่าปิดแอปจนกว่าจะเสร็จ</p>'; S.showModal();
  try {
    const s = await lock(() => GD.sync(meta, t => { $('#sp').textContent = t; }, ask)); meta.lastSync = new Date().toISOString(); await saveMeta(); await load(); draw();
    const w = [s.skip && `ข้าม ${s.skip} รายที่ข้อมูลไม่ตรงกัน`, s.wait && `รูป ${s.wait} รูปยังไม่ได้ส่งจากอีกเครื่อง`, s.bad && `ไฟล์ ${s.bad} รายการถอดรหัสไม่ได้`].filter(Boolean); if (w.length) say('ซิงก์แล้ว แต่ยังมีเรื่องค้าง: ' + w.join(', ')); else remind();
    toast(`ซิงก์แล้ว ส่ง ${s.up} ราย ${s.pu} รูป รับ ${s.down} ราย ${s.pd} รูป`);
  } catch (e) { await load(); draw(); if (e.acct) GD.forget(); if (e.auth) { await keep(); GD.signIn('sync', meta.linked); } else say('ซิงก์ไม่สำเร็จ: ' + (e?.own ? e.message : 'เกิดข้อผิดพลาด ' + (e?.message || ''))); } finally { busy = false; seen = lastPull = Date.now(); S.close(); }
}
/* ซิงก์ให้เองเฉพาะช่วงที่สิทธิ์ Google ยังใช้ได้ ไม่พาออกจากหน้าแอป ไม่เลือกแทนเมื่อข้อมูลชนกัน และหยุดทันทีที่ผู้ใช้จะบันทึกหรือล็อก */
const AUTO = 3000; let autoT = 0, lastPull = 0, quietOn = false, wantLock = false;
const free = () => !busy && ['home', 'patient'].includes(view) && !document.querySelector('dialog[open]') && !$('#q')?.value && !document.activeElement?.matches('input:not([type=checkbox]),textarea,select');
function autoSync() { clearTimeout(autoT); if (GD.ready() && meta.linked) autoT = setTimeout(quietSync, AUTO); }
async function quietSync() {
  if (!VT.unlocked || !meta.linked || !navigator.onLine || !GD.token()) return; if (!free()) return autoSync();
  busy = quietOn = true; let s = null, again = false;
  try {
    s = await lock(async () => { const r = await GD.sync(meta, () => { if (waiting || wantLock) throw Object.assign(Error('stop'), { stop: true }); }, async () => null); meta.lastSync = new Date().toISOString(); await saveMeta(); await load(); return r; }); lastPull = Date.now();
  } catch (e) { again = e.stop; if (e.acct) GD.forget(); if (!wantLock) await lock(load).catch(() => { }); if (!e.stop && !e.auth && navigator.onLine) say(e.acct ? 'ซิงก์ไม่สำเร็จ: ' + e.message : 'ซิงก์ให้เองไม่สำเร็จ กดปุ่มซิงก์อีกครั้ง'); }
  busy = quietOn = false; if (wantLock) { wantLock = false; return lockApp(); } if (again) return autoSync(); if (!s) return;
  if (s.skip) say(`มี ${s.skip} รายที่แก้ไม่ตรงกันสองเครื่อง กดปุ่มซิงก์เพื่อเลือกค่าที่ถูกต้อง`); else remind();
  if (s.up + s.down + s.pu + s.pd) { toast(`ซิงก์ให้แล้ว ส่ง ${s.up} ราย รับ ${s.down} ราย`); repaint(); }
}
function repaint() { if (!VT.unlocked) return; if (free()) draw(); else if (['home', 'patient'].includes(view)) setTimeout(repaint, AUTO); }
const pull = () => { if (!document.hidden && VT.unlocked && Date.now() - lastPull > 20 * AUTO) autoSync(); };
addEventListener('focus', pull); addEventListener('online', autoSync); document.addEventListener('visibilitychange', pull);

/* ---------- หน้าซิงก์และสำรอง ---------- */
const dataView = () => `<h2 style="margin-bottom:14px">ซิงก์และสำรองข้อมูล</h2>
<section class="set"><h3>ซิงก์ผ่าน Google Drive</h3><p id="di" class="mut">กำลังนับ</p><p class="sm mut">ใช้แอปได้ตามปกติตอนไม่มีเน็ต แล้วกดซิงก์ที่แต่ละเครื่องเมื่อต่อเน็ต ข้อมูลเข้ารหัสในเครื่องก่อนส่ง</p><div class="row"><button class="p" data-a="sync">ซิงก์ตอนนี้</button></div></section>
<section class="set"><h3>ไฟล์สำรอง</h3><p class="mut">สำรองล่าสุด ${meta.lastBackup ? T(meta.lastBackup.slice(0, 10)) : 'ยังไม่เคย'}</p><p class="sm mut">ไฟล์เข้ารหัสและรวมรูปทั้งหมด เปิดได้ด้วยรหัสผ่านของแอปที่ใช้ในวันที่สำรอง ควรเก็บไว้คนละที่กับเครื่องนี้</p><div class="row"><button data-a="backup">สร้างไฟล์สำรอง</button></div></section>
<section class="set"><h3>นำเข้าจาก Google Sheet ของแอปเดิม</h3><p class="sm mut">ทำที่เครื่องแรกเท่านั้น เปิดชีตเดิม เลือก ไฟล์ แล้วดาวน์โหลดเป็น CSV รหัสเดิมจะคงไว้</p><input id="csv" type="file" accept=".csv,text/csv" aria-label="ไฟล์ CSV"><div class="row"><button data-a="csv">นำเข้า</button></div></section>
<section class="set"><h3>เปลี่ยนรหัสผ่าน</h3>${box('o1', 'รหัสผ่านเดิม', 'current-password')}${box('p1', 'รหัสผ่านใหม่', 'new-password')}${box('p2', 'พิมพ์รหัสผ่านใหม่อีกครั้ง', 'new-password')}<p class="sm mut">เปลี่ยนแล้วให้ซิงก์ทุกเครื่อง เครื่องอื่นใช้รหัสเดิมจนกว่าจะซิงก์</p><div class="row"><button data-a="pass">เปลี่ยนรหัสผ่าน</button></div></section>
<section class="set"><h3>แก้ปัญหา</h3><p class="sm mut">ใช้ปุ่มแรกเมื่อข้อมูลของแอปใน Drive ถูกลบไป ส่วนปุ่มล้างจะลบเฉพาะในเครื่องนี้ ข้อมูลที่ยังไม่ได้ซิงก์หรือสำรองจะหายถาวร</p><div class="row"><button data-a="relink">ส่งข้อมูลขึ้น Drive ใหม่ทั้งหมด</button><button class="x" data-a="wipe">ล้างข้อมูลในเครื่องนี้</button></div></section>`;
async function dataInfo() { let d = 0; for (const id of await VT.keys('rec')) try { if ((await VT.read('rec', id)).dirty) d++; } catch { } const e = await navigator.storage?.estimate?.().catch(() => null), n = $('#di'); if (n) n.textContent = `ซิงก์ล่าสุด ${meta.lastSync ? T(meta.lastSync.slice(0, 10)) : 'ยังไม่เคย'} รอส่ง ${d} ราย รูปในเครื่อง ${(await VT.keys('img')).length} รูป${e ? ' ใช้พื้นที่ ' + (e.usage / 1048576).toFixed(0) + ' MB' : ''}`; }
const twice = (b, t) => { if (b.dataset.sure) return true; b.dataset.sure = 1; b.textContent = t; return false; };
function parseCsv(t) { const R = [[]]; let c = '', q = false; for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += x; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === ',') { R[R.length - 1].push(c); c = ''; } else if (x === '\n') { R[R.length - 1].push(c); c = ''; R.push([]); } else if (x !== '\r') c += x; } R[R.length - 1].push(c); return R; }
const DA = {
  sync: () => runSync(),
  async backup(b) { b.disabled = true; try { const f = await lock(() => VT.backup()); if (await save('DDPA-AD-' + today() + '.ddpabak', f)) { meta.lastBackup = new Date().toISOString(); await saveMeta(); say(''); draw(); } } catch (e) { toast('สำรองไม่สำเร็จ: ' + why(e)); } b.disabled = false; },
  async csv() {
    const f = $('#csv').files[0]; if (!f) return toast('เลือกไฟล์ CSV ก่อน'); const R = parseCsv((await f.text()).replace(/^\ufeff/, '')); if (R[0][0] !== 'id') return toast('ไฟล์นี้ไม่ใช่ชีตของแอปเดิม'); let n = 0, dup = 0, bad = 0;
    if (!meta.letter && +R[0][11] > meta.topNo) { meta.topNo = +R[0][11]; await saveMeta(); }
    for (const r of R.slice(1)) { if (!r[0]) continue; let p; try { p = JSON.parse(r[10]); if (p.id !== r[0] || !p.code) throw 0; } catch { bad++; continue; } if (await VT.get('rec', p.id) || list.some(x => x.code === p.code)) { dup++; continue; } if (await upd({ ...blank(), ...p })) n++; else bad++; }
    draw(); toast(`นำเข้า ${n} ราย${dup ? ' มีอยู่แล้ว ' + dup : ''}${bad ? ' นำเข้าไม่ได้ ' + bad : ''}`);
  },
  async pass(b) { b.disabled = true; try { const o = $('#o1').value, n = pair(); await lock(() => VT.change(o, n)); autoSync(); draw(); toast('เปลี่ยนรหัสผ่านแล้ว ซิงก์ทุกเครื่องและสร้างไฟล์สำรองใหม่'); } catch (e) { toast(why(e)); } b.disabled = false; },
  async relink(b) { if (!twice(b, 'กดอีกครั้งเพื่อส่งใหม่ทั้งหมด')) return; await lock(() => GD.relink()); meta.linked = false; await saveMeta(); runSync(); },
  async wipe(b) { if (!twice(b, 'กดอีกครั้งเพื่อล้างถาวร')) return; try { await lock(() => VT.wipe()); sessionStorage.clear(); location.replace(location.pathname); } catch (e) { toast(why(e)); } }
};

/* ---------- เริ่มทำงาน ---------- */
(async () => {
  const g = GD.back(); if (g?.intent) auto = g.intent;
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  try { if (!crypto.subtle) throw VT.own('ต้องเปิดผ่าน https:// เท่านั้น'); await VT.open(); await VT.load(); } catch (e) { return drawGate('<p>เปิดแอปไม่ได้</p>', why(e)); }
  if (VT.vault) gateLock(g?.err); else if (auto === 'join') gateJoin(); else gateNew(g?.err);
})();
