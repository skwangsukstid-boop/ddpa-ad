/* รูปรอยโรค: ถ่ายหรือเลือกไฟล์ ปิดใบหน้า ครอบตัด ย่อ และวาดใหม่บน canvas จึงไม่มีพิกัดหรือข้อมูลกล้องติดไป */
const PH = (() => {
  const SITE = ['ใบหน้า', 'ศีรษะและคอ', 'ลำตัวด้านหน้า', 'ลำตัวด้านหลัง', 'แขนขวา', 'แขนซ้าย', 'แขนทั้งสองข้าง ด้านหน้า', 'แขนทั้งสองข้าง ด้านหลัง', 'มือ', 'ขาขวา', 'ขาซ้าย', 'ขาทั้งสองข้าง ด้านหน้า', 'ขาทั้งสองข้าง ด้านหลัง', 'เท้า', 'อื่น ๆ'], MAX = 2000;
  const urls = new Map(), siteOpt = SITE.map(s => [s, s]), NONE = 'ยังไม่ระบุตำแหน่ง', BATCH = 30;
  const badDate = d => !d || d < '2000' ? 'กรอกวันที่ถ่าย' : d > today() ? 'วันที่ถ่ายอยู่ในอนาคต' : '';
  const live = p => (p.photos || []).filter(x => !x.gone).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : a.added < b.added ? 1 : -1);
  async function url(id) {
    if (urls.has(id)) return urls.get(id); const b = await VT.read('img', id, true); if (!b) return null;
    if (urls.has(id)) return urls.get(id); const u = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })); urls.set(id, u); return u;
  }
  const clear = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); };
  const section = p => {
    const L = live(p), S = [...SITE, ''].filter(s => L.some(x => (x.site || '') === s));
    return `<section style="margin-top:28px"><div class="row sp"><h3>รูปรอยโรค ${L.length ? '(' + L.length + ')' : ''}</h3><div class="row">${L.length > 1 ? '<button data-a="phcmp">เทียบก่อนและหลัง</button>' : ''}<button data-a="phfile"${p.photoOk ? '' : ' disabled'}>เลือกจากไฟล์</button><button class="p" data-a="phcam"${p.photoOk ? '' : ' disabled'}>ถ่ายรูป</button></div></div>
    <label class="ck"><input type="checkbox" id="q-pc" data-q="photoOk"${p.photoOk ? ' checked' : ''}>ผู้ป่วยหรือผู้ปกครองยินยอมให้ถ่ายและเก็บรูปแล้ว</label>
    ${S.map(s => `<h4 class="phs">${s || NONE + ' แตะรูปเพื่อเลือก'}</h4><div class="phg">${L.filter(x => (x.site || '') === s).map(x => `<button class="ph" data-ph="${esc(x._id)}"><img data-img="${esc(x._id)}" alt="${s || NONE} ${T(x.date)}"><span>${T(x.date)}</span></button>`).join('')}</div>`).join('') || '<p class="mut">ยังไม่มีรูป</p>'}</section>`;
  };
  let io = null;
  function paint() {
    io?.disconnect(); io = new IntersectionObserver(E => E.forEach(async e => {
      if (!e.isIntersecting) return; io.unobserve(e.target); let u = null; try { u = await url(e.target.dataset.img); } catch { }
      if (u) e.target.src = u; else e.target.replaceWith(Object.assign(document.createElement('em'), { textContent: 'ยังไม่ได้รับรูป กดซิงก์' }));
    }), { rootMargin: '300px' }); document.querySelectorAll('img[data-img]').forEach(i => io.observe(i));
  }
  const choose = cam => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (cam) i.capture = 'environment'; else i.multiple = true; i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click(); });
  const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
  const jpeg = async c => { const b = await new Promise(z => c.toBlob(z, 'image/jpeg', .88)); if (!b) throw Error('jpeg'); return { b, w: c.width, h: c.height }; };
  async function toCanvas(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, MAX / Math.max(bmp.width, bmp.height)), c = mk(bmp.width * k, bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close(); return c;
  }
  /* ถาดรูป: ถ่ายหรือเลือกได้หลายรูป ตั้งตำแหน่งทีหลังได้ แล้วบันทึกครั้งเดียว */
  async function pick(cam) {
    const first = await choose(cam); if (!first.length || !VT.unlocked) return;
    const D = $('#dlg'), owner = pid, I = []; let date = today(), work = false, open = true; D.oninput = null;
    D.innerHTML = `<h2>เพิ่มรูปเป็นชุด</h2><p class="sm mut">เลือกตำแหน่งได้เลยหรือไว้ทีหลังก็ได้ รูปที่ระบุตำแหน่งแล้วจะแสดงคู่กับคะแนน EASI วันที่ด้านล่างใช้กับทุกรูป ถ้ารูปไหนถ่ายคนละวัน แก้ที่รูปนั้น</p><div class="g" style="margin-block:12px">${inp('date', 'วันที่ถ่ายของรูปชุดนี้', 'date', date)}</div><p class="sm" id="phn" role="status"></p><div id="pht"></div>
    <div class="row" style="margin-top:12px"><button id="pha1">ถ่ายเพิ่ม</button><button id="pha2">เลือกไฟล์เพิ่ม</button></div><label class="ck" style="margin-top:10px"><input type="checkbox" id="phok">ตรวจทุกรูปแล้ว ไม่เห็นชื่อ HN หรือสิ่งที่ระบุตัวคนไข้โดยไม่จำเป็น</label><p id="derr" role="alert" style="color:var(--bad)"></p>
    <div class="row" style="margin-top:8px"><button class="p" id="phs">บันทึก</button><button id="phq">ยกเลิก</button></div>`;
    const er = t => { const e = $('#derr'); if (e) e.textContent = t; };
    const count = () => { const miss = AD.REG.filter(([r]) => !I.some(x => RG[x.site] === r)).map(x => x[1]), n = I.filter(x => !x.site).length; $('#phn').textContent = `${I.length} รูป${n ? ' ยังไม่ระบุตำแหน่ง ' + n : ''} ${miss.length ? 'บริเวณ EASI ที่ยังไม่มีรูปในชุดนี้: ' + miss.join(', ') : 'มีรูปครบ 4 บริเวณของ EASI'}`; $('#phs').textContent = 'บันทึก ' + I.length + ' รูป'; $('#phs').disabled = !I.length || work; };
    const paintTray = () => { $('#pht').innerHTML = I.map((x, i) => `<div class="tr"><img src="${x.u}" alt="รูปที่ ${i + 1}"><div>${sl('s' + i, 'รูปที่ ' + (i + 1) + ' ตำแหน่ง', [['', NONE], ...siteOpt], x.site)}${inp('d' + i, 'วันที่ถ่าย', 'date', x.date)}<label>หมายเหตุ<input id="i-n${i}" type="text" value="${esc(x.note)}"></label><div class="row"><button data-e="${i}">ปิดทับหรือครอบตัด</button><button class="x" data-r="${i}">เอาออก</button></div></div></div>`).join(''); count(); };
    const add = async F => {
      if (!F.length) return; work = true; er(''); count(); let bad = 0; const over = I.length + F.length > BATCH; F = F.slice(0, BATCH - I.length);
      for (const f of F) { if (!open) return; $('#phn').textContent = `กำลังเตรียมรูปที่ ${I.length + 1}`; try { const j = await jpeg(await toCanvas(f)); if (!open) return; I.push({ ...j, u: URL.createObjectURL(j.b), site: '', note: '', date }); } catch { bad++; } }
      work = false; $('#phok').checked = false; paintTray(); er([bad && `เปิดไม่ได้ ${bad} รูป ใช้ไฟล์ JPEG หรือ PNG`, over && `เพิ่มได้ครั้งละไม่เกิน ${BATCH} รูป`].filter(Boolean).join(' '));
    };
    D.oninput = e => { const t = e.target, m = /^i-([snd])(\d+)$/.exec(t.id); if (m) { const x = I[+m[2]]; x[{ s: 'site', n: 'note', d: 'date' }[m[1]]] = t.value; if (m[1] === 'd') x.own = true; count(); } else if (t.dataset.k === 'date') { date = t.value; I.forEach((x, i) => { if (!x.own) { x.date = date; $('#i-d' + i).value = date; } }); } };
    $('#pht').onclick = async e => { const a = e.target.dataset.e, r = e.target.dataset.r; if (work) return; if (r) { URL.revokeObjectURL(I[+r].u); I.splice(+r, 1); paintTray(); } else if (a) { const x = I[+a], n = await edit(x.b); if (n && open) { URL.revokeObjectURL(x.u); Object.assign(x, n, { u: URL.createObjectURL(n.b) }); paintTray(); } } };
    $('#pha1').onclick = async () => !work && add(await choose(true)); $('#pha2').onclick = async () => !work && add(await choose(false)); $('#phq').onclick = () => D.close();
    D.addEventListener('close', () => { open = false; I.forEach(x => URL.revokeObjectURL(x.u)); }, { once: true });
    $('#phs').onclick = async () => {
      if (work) return; const bd = I.findIndex(x => badDate(x.date)); if (bd >= 0) return er(`รูปที่ ${bd + 1} ${badDate(I[bd].date)}`); if (!$('#phok').checked) return er('ตรวจรูปทุกใบ แล้วติ๊กยืนยันก่อนบันทึก');
      work = true; $('#phs').disabled = true; const ids = [];
      try {
        const p = clone(list.find(x => x.id === owner)); p.photos ??= [];
        for (const x of I) { const id = MG.nid(); ids.push(id); await VT.save('img', id, await x.b.arrayBuffer()); p.photos.push({ _id: id, date: x.date, site: x.site, note: x.note, w: x.w, h: x.h, size: x.b.size, added: new Date().toISOString() }); }
        if (!await upd(p)) throw VT.own('ยังไม่ได้บันทึก ตรวจหมายเหตุว่าไม่มีชื่อหรือ HN'); D.close(); draw(); toast(`บันทึกแล้ว ${ids.length} รูป`);
      } catch (e) { for (const id of ids) await VT.del('img', id).catch(() => { }); work = false; if (open) { count(); er(e?.own ? e.message : e?.name === 'QuotaExceededError' ? 'พื้นที่ในเครื่องเต็ม' : 'บันทึกรูปไม่สำเร็จ'); } }
    };
    D.showModal(); add(first);
  }
  /* คืนรูปที่ปรับแล้ว หรือ null ถ้ายกเลิก */
  async function edit(blob) {
    let c = await toCanvas(blob), hist = [], box = null, down = null, out = null; const D = $('#edlg'); D.onchange = D.onclick = null;
    D.innerHTML = `<h2>ปิดทับหรือครอบตัด</h2><p class="sm mut">ลากนิ้วหรือเมาส์คลุมบริเวณที่ต้องการ แล้วกดปิดทับหรือครอบตัด</p>
    <div class="phe"><canvas id="phc" aria-label="รูปที่กำลังปรับ"></canvas></div><div class="row" style="margin-top:10px"><button id="phm">ปิดทับ</button><button id="phx">ครอบตัด</button><button id="phr">หมุน</button><button id="phu">ย้อนกลับ</button></div>
    <div class="row" style="margin-top:14px"><button class="p" id="phy">ใช้รูปนี้</button><button id="phz">ยกเลิก</button></div>`;
    const V = $('#phc'), draw2 = () => { V.width = c.width; V.height = c.height; const g = V.getContext('2d'); g.drawImage(c, 0, 0); if (box) { g.lineWidth = Math.max(3, c.width / 250); g.strokeStyle = '#fff'; g.strokeRect(...box); g.setLineDash([12, 10]); g.strokeStyle = '#0b6470'; g.strokeRect(...box); } };
    const pt = e => { const r = V.getBoundingClientRect(); return [Math.min(c.width, Math.max(0, (e.clientX - r.left) / r.width * c.width)), Math.min(c.height, Math.max(0, (e.clientY - r.top) / r.height * c.height))]; };
    V.onpointerdown = e => { down = pt(e); box = null; V.setPointerCapture(e.pointerId); }; V.onpointermove = e => { if (!down) return; const q = pt(e); box = [Math.min(down[0], q[0]), Math.min(down[1], q[1]), Math.abs(q[0] - down[0]), Math.abs(q[1] - down[1])]; draw2(); };
    V.onpointerup = V.onpointercancel = () => { down = null; if (box && (box[2] < 8 || box[3] < 8)) { box = null; draw2(); } };
    const step = f => { hist.push(c); if (hist.length > 6) hist.shift(); c = f(c); box = null; draw2(); }, need = () => box || (toast('ลากคลุมบริเวณในรูปก่อน'), null);
    $('#phm').onclick = () => { const b = need(); if (b) step(s => { const n = mk(s.width, s.height), g = n.getContext('2d'); g.drawImage(s, 0, 0); g.fillStyle = '#000'; g.fillRect(...b); return n; }); };
    $('#phx').onclick = () => { const b = need(); if (b) step(s => { const n = mk(b[2], b[3]); n.getContext('2d').drawImage(s, ...b, 0, 0, n.width, n.height); return n; }); };
    $('#phr').onclick = () => step(s => { const n = mk(s.height, s.width), g = n.getContext('2d'); g.translate(n.width, 0); g.rotate(Math.PI / 2); g.drawImage(s, 0, 0); return n; });
    $('#phu').onclick = () => { if (hist.length) { c = hist.pop(); box = null; draw2(); } };
    $('#phz').onclick = () => D.close(); $('#phy').onclick = async () => { out = await jpeg(c).catch(() => null); if (!out) toast('ปรับรูปไม่สำเร็จ'); D.close(); };
    draw2(); D.showModal(); return new Promise(ok => D.addEventListener('close', () => ok(out), { once: true }));
  }
  async function show(id) {
    const p = list.find(x => x.id === pid), x = p.photos.find(q => q._id === id), u = await url(id).catch(() => null), D = $('#dlg'); if (!u) return toast('ยังไม่ได้รับรูปนี้ กดซิงก์'); D.oninput = null; let sure = false, chain = Promise.resolve();
    D.innerHTML = `<h2>${esc(p.code)} ${esc(x.site || NONE)}</h2><p class="mut"><span id="phdt">${T(x.date)}</span>${x.note ? ' ' + esc(x.note) : ''}</p><img class="phb" src="${u}" alt="${esc(x.site)}"><div class="g" style="margin-top:12px">${sl('site', 'ตำแหน่ง', [['', NONE], ...siteOpt], x.site)}${inp('pdate', 'วันที่ถ่าย', 'date', x.date)}</div><p id="derr" role="alert" style="color:var(--bad)"></p><div class="row" style="margin-top:14px"><button class="p" id="phq">ปิด</button><button id="phd">ส่งออกเป็น JPEG</button><button class="x" id="phk">ลบรูปนี้</button></div><p class="sm mut" style="margin-top:8px">ไฟล์ที่ส่งออกไม่ได้เข้ารหัส ลบออกจากเครื่องหลังแนบเสร็จ</p>`;
    $('#phq').onclick = () => D.close(); $('#phd').onclick = async () => { D.close(); save(`${p.code}-${list.find(q => q.id === p.id).photos.find(q => q._id === id).date}.jpg`, new Blob([await VT.read('img', id, true)], { type: 'image/jpeg' })); };
    /* บันทึกทีละครั้งตามลำดับ ตัวเลือกวันที่บน iPad ส่งค่าถี่ระหว่างเลื่อน */
    D.oninput = e => {
      const k = { site: 'site', pdate: 'date' }[e.target.dataset.k], v = e.target.value; if (!k) return; const bad = k === 'date' ? badDate(v) : ''; $('#derr').textContent = bad && bad + ' ยังใช้วันเดิม'; if (bad) return;
      chain = chain.then(async () => {
        const n = clone(list.find(q => q.id === p.id)), y = n?.photos.find(q => q._id === id); if (!y || y.gone || y[k] === v) return; y[k] = v; if (!await upd(n)) return; if (pid === p.id && view === 'patient') draw(); toast(k === 'date' ? 'เปลี่ยนวันที่ถ่ายแล้ว' : 'เปลี่ยนตำแหน่งแล้ว');
        if (D.contains(h)) { h.textContent = p.code + ' ' + (y.site || NONE); $('#phdt').textContent = T(y.date); }
      }).catch(() => toast('บันทึกไม่สำเร็จ'));
    }; const h = D.querySelector('h2');
    $('#phk').onclick = async e => { await chain; if (!sure) { sure = true; e.target.textContent = 'กดอีกครั้งเพื่อลบถาวร'; return; } const n = clone(list.find(q => q.id === p.id)); n.photos.find(q => q._id === id).gone = true; if (await upd(n)) { await VT.del('img', id); D.close(); draw(); toast('ลบรูปแล้ว'); } };
    D.showModal();
  }
  function compare() {
    const p = list.find(x => x.id === pid), L = live(p), S = SITE.filter(s => L.some(x => x.site === s)), D = $('#dlg'); if (!S.length) return toast('เลือกตำแหน่งของรูปก่อน โดยแตะที่รูป'); let s = S.find(s => L.filter(x => x.site === s).length > 1) || S[0];
    D.innerHTML = `<h2>เทียบรูป ${esc(p.code)}</h2><div class="g" style="margin-block:12px">${sl('cs', 'ตำแหน่ง', S.map(x => [x, x]), s)}</div><div class="phv">${['a', 'b'].map(k => `<div><select id="ph${k}" aria-label="${k === 'a' ? 'รูปก่อน' : 'รูปหลัง'}"></select><div id="phi${k}"></div></div>`).join('')}</div><button id="phq" style="margin-top:14px">ปิด</button>`;
    const pic = async k => { const id = $('#ph' + k).value, u = await url(id).catch(() => null); if ($('#ph' + k)?.value === id) $('#phi' + k).innerHTML = (u ? `<img class="phb" src="${u}" alt="">` : '<p class="mut">ยังไม่ได้รับรูป</p>') + cap(L.find(x => x._id === id)); };
    /* คะแนนย่อยของบริเวณเดียวกัน จากการประเมินที่ใกล้วันถ่ายที่สุดไม่เกิน 7 วัน */
    const cap = x => { const r = RG[x.site], q = r && [{ date: p.base?.date, parts: p.base?.parts }, ...(p.visits || [])].filter(v => v.date && v.parts && Math.abs(AD.days(v.date, x.date)) <= 7).sort((a, b) => Math.abs(AD.days(a.date, x.date)) - Math.abs(AD.days(b.date, x.date)))[0]; return q ? `<p class="sm" style="margin-top:6px"><b>${AD.REG.find(z => z[0] === r)[1]} ${rscore(q.parts, r, AD.ageM(p.birth, q.date))} คะแนน</b> (ประเมิน ${T(q.date)})<br>${rtext(q.parts[r])}</p>` : '<p class="sm mut" style="margin-top:6px">ไม่มีคะแนนรายบริเวณใกล้วันนี้</p>'; };
    const fill = () => { const q = L.filter(x => x.site === s).reverse(), E = x => { const v = (p.visits || []).find(v => v.date === x.date), e = v?.easi || (p.base?.date === x.date ? p.base.easi : ''); return T(x.date) + (e ? ' EASI ' + e : ''); }, O = q.map(x => [x._id, E(x)]); $('#pha').innerHTML = opt(O, q[0]._id); $('#phb').innerHTML = opt(O, q[q.length - 1]._id); pic('a'); pic('b'); };
    D.oninput = e => { if (e.target.dataset.k === 'cs') { s = e.target.value; fill(); } else if (e.target.id === 'pha') pic('a'); else if (e.target.id === 'phb') pic('b'); }; $('#phq').onclick = () => D.close(); fill(); D.showModal();
  }
  return { section, paint, pick, show, compare, clear, live };
})();
