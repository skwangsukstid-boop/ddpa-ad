/* รายงาน PDF: วาดหน้า A4 บน canvas ให้เบราว์เซอร์จัดอักษรไทย แล้วห่อเป็น PDF เอง ทำในเครื่องทั้งหมด ไม่ใช้ไลบรารีภายนอก */
const RP = (() => {
  const W = 794, H = 1123, M = 46, IN = W - 2 * M, K = 2, INK = '#10272c', MUT = '#4d6469', DEEP = '#0b4a53', LINE = '#c3d6d6', SOFT = '#e3f1ef';
  const seg = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('th', { granularity: 'word' }) : null, words = t => seg ? Array.from(seg.segment(t), x => x.segment) : t.match(/[^\u0E31\u0E34-\u0E3A\u0E47-\u0E4E][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*/gu) || [];
  const has = v => v !== undefined && v !== null && v !== '';

  /* dry: รอบแรกนับจำนวนหน้า รอบสองวาดจริง */
  async function build(p, photos, total, say) {
    const dry = !total, c = Object.assign(document.createElement('canvas'), { width: W * K, height: H * K }), g = c.getContext('2d', { alpha: false }), out = []; let y = M, n = 1; g.scale(K, K);
    const font = (s, b) => { g.font = `${b ? 700 : 400} ${s}px Anuphan,"Noto Sans Thai",sans-serif`; };
    const wrap = (t, w, s, b) => { font(s, b); const L = []; for (const para of String(t).split('\n')) { let l = ''; for (const x of words(para)) { if (l && g.measureText(l + x).width > w) { L.push(l.trimEnd()); l = x.trimStart(); } else l += x; } L.push(l); } return L; };
    const put = (L, x, y0, s, b, col) => { if (dry) return; font(s, b); g.fillStyle = col || INK; g.textBaseline = 'top'; L.forEach((l, i) => g.fillText(l, x, y0 + i * s * 1.55)); };
    const start = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); y = M; };
    const end = async () => { if (dry) return; g.strokeStyle = LINE; g.lineWidth = 1; g.beginPath(); g.moveTo(M, H - 44); g.lineTo(W - M, H - 44); g.stroke(); put([p.code + '  สรุปจากแอปส่วนตัว ตรวจกับเวชระเบียนก่อนใช้'], M, H - 36, 11, 0, MUT); font(11); const t = `หน้า ${n} จาก ${total}`; put([t], W - M - g.measureText(t).width, H - 36, 11, 0, MUT); const b = await new Promise(z => c.toBlob(z, 'image/jpeg', .9)); if (!b) throw Error('page'); out.push(b); };
    const room = async h => { if (y + h <= H - 56) return false; await end(); n++; start(); return true; };
    const text = async (t, o = {}) => { const s = o.s || 13, L = wrap(t, o.w || IN, s, o.b); for (const l of L) { await room(s * 1.55); put([l], M, y, s, o.b, o.col); y += s * 1.55; } y += o.gap ?? 4; };
    const head = async (t, keep = 60) => { await room(34 + keep); y += 10; if (!dry) { g.fillStyle = DEEP; g.fillRect(M, y, IN, 2); } y += 8; put([t], M, y, 16, 1, DEEP); y += 28; };
    const kv = async R => { R = R.filter(r => has(r[1])); const cw = IN / 2; for (let i = 0; i < R.length; i += 2) { const pair = R.slice(i, i + 2).map(([k, v]) => [k, wrap(v, cw - 140, 12.5, 1)]), h = Math.max(...pair.map(q => Math.max(q[1].length, wrap(q[0], 122, 12.5).length))) * 19.4 + 4; await room(h); pair.forEach(([k, L], j) => { put(wrap(k, 122, 12.5), M + j * cw, y, 12.5, 0, MUT); put(L, M + j * cw + 128, y, 12.5, 1); }); y += h; } };
    const table = async (hd, R, wd) => {
      const sum = wd.reduce((a, b) => a + b, 0), X = wd.map((_, i) => M + wd.slice(0, i).reduce((a, b) => a + b, 0) / sum * IN), cw = wd.map(w => w / sum * IN - 10), row = r => { const C = r.map((t, i) => wrap(has(t) ? t : '–', cw[i], 11.5)); return { C, h: Math.max(...C.map(x => x.length)) * 17.8 + 9 }; };
      const top = () => { const C = hd.map((t, i) => wrap(t, cw[i], 11.5, 1)), h = Math.max(...C.map(x => x.length)) * 17.8 + 8; if (!dry) { g.fillStyle = SOFT; g.fillRect(M, y, IN, h); } C.forEach((L, i) => put(L, X[i] + 5, y + 4, 11.5, 1)); y += h; };
      const Q = R.map(row); await room(40 + (Q[0]?.h || 0)); top(); for (const q of Q) { if (await room(q.h)) top(); q.C.forEach((L, i) => put(L, X[i] + 5, y + 5, 11.5)); y += q.h; if (!dry) { g.fillStyle = LINE; g.fillRect(M, y - 1, IN, 1); } } y += 6;
    };
    start();
    const x = p.drug && AD.DRUG[p.drug], t0 = today(), L = p.labs || {}, B = p.base || {}, vs = [...(p.visits || [])].sort((a, b) => a.date < b.date ? -1 : 1), D = AD.decide(p, t0), pc = e => { const r = AD.drop(B.easi, e); return r === null ? '–' : (r >= 0 ? 'ลด ' : 'เพิ่ม ') + Math.abs(r).toFixed(0) + '%'; }, sv = v => has(v) ? VL[v] || String(v) : '';
    await text('สรุปผลการตรวจและรักษาผื่นภูมิแพ้ผิวหนัง', { s: 21, b: 1, col: DEEP, gap: 0 }); await text(`รหัส ${p.code}   ออกรายงาน ${T(t0)}`, { col: MUT, gap: 8 });
    if (!dry) { g.strokeStyle = LINE; g.strokeRect(M + .5, y + .5, IN - 1, 40); } put(['ชื่อ ................................................................   HN ................................'], M + 12, y + 11, 13, 0, MUT); y += 50;
    await kv([['เกิด', T(p.birth)], ['อายุ', AD.ageText(AD.ageM(p.birth, t0))], ['เพศ', sv(p.sex)], ['น้ำหนัก / ส่วนสูง', [p.wt && p.wt + ' กก.', p.ht && p.ht + ' ซม.'].filter(Boolean).join(' / ')], ['สิทธิการรักษา', p.right], ['ยา', x ? x.name + ' (' + x.proto + ')' : 'ยังไม่เลือก'], ['วันเริ่มยา', p.start && T(p.start)], ['วันหยุดยา', p.stopped && T(p.stopped)]]);
    if (D && !p.stopped) { await head('ผลประเมินล่าสุดตามเกณฑ์ ว 152'); await text(D.head, { s: 15, b: 1, gap: 0 }); await text(D.why + ' [' + D.ref + '] ใช้ประกอบการตัดสินใจ แพทย์เป็นผู้ตัดสินใจ', { col: MUT }); }
    await head('วินิจฉัยและความรุนแรงก่อนเริ่มยา'); await kv([['วันแรกที่วินิจฉัย', p.dx?.date && T(p.dx.date)], ['EASI ตอนวินิจฉัย', p.dx?.easi], ['Hanifin & Rajka', has(p.dx?.major) ? `major ${p.dx.major} minor ${sv(p.dx.minor) || '–'}` : ''], ['EASI ก่อนเริ่มยา', has(B.easi) ? `${B.easi} (${T(B.date)})` : '']]);
    if (p.dx?.hr) for (const [k, l] of [['ma', 'Major'], ['mi', 'Minor']]) { const q = HR[k].filter(([z]) => p.dx.hr[k]?.[z]).map(z => z[1]); if (q.length) await text(l + ': ' + q.join(', '), { s: 12 }); }
    const pr = (p.prior || []).filter(r => r.m); if (pr.length) { await head('การรักษาเดิม'); const m = AD.ageM(p.birth, t0); await table(['วิธี', 'ขนาด', 'ช่วงเวลา', 'เหตุผล', 'EASI ก่อน / หลัง'], pr.map(r => [AD.METHOD[r.m], r.m === 'photo' ? [r.pt, r.sess && r.sess + ' ครั้ง'].filter(Boolean).join(' ') : r.dose && r.dose + ' ' + AD.priorRule(r.m, m === null || m >= 216).u, T(r.start) + ' ถึง ' + T(r.end), AD.WHY[r.why], has(r.before) || has(r.after) ? (r.before || '–') + ' / ' + (r.after || '–') : '']), [3, 2.4, 3.2, 2, 1.8]); }
    const lab = [['วันที่ตรวจเลือด', L.date && T(L.date)], ['Neutrophil', L.anc], ['Lymphocyte', L.alc], ['Hemoglobin', L.hb], ['Platelet', L.plt], ['eGFR', L.egfr], ...[['cbc', 'CBC'], ['bun', 'BUN'], ['cr', 'Creatinine'], ['lft', 'LFT'], ['lip', 'Lipid profile'], ['cpk', 'CPK'], ['cxr', 'Chest X-ray'], ['tb', 'TST/IGRA'], ['hbsag', 'HBsAg'], ['hbs', 'Anti-HBs'], ['hbc', 'Anti-HBc'], ['hcv', 'Anti-HCV']].map(([k, l]) => [l, sv(L[k])]), ['วันที่ CXR', L.cxrd && T(L.cxrd)], ['วันที่ตรวจ TB และตับอักเสบ', L.vird && T(L.vird)]]; if (lab.some(r => has(r[1]))) { await head('ผลตรวจก่อนเริ่มยา'); await kv(lab); }
    /* กราฟ EASI */
    const P = [B.date && AD.num(B.easi) !== null ? { d: p.start || B.date, e: +B.easi } : null, ...vs.filter(v => AD.num(v.easi) !== null).map(v => ({ d: v.date, e: +v.easi }))].filter(Boolean);
    if (P.length > 1) { await head('EASI ตามเวลา', 190); if (!dry) { const d0 = P[0].d, mx = Math.max(112, ...P.map(q => AD.days(d0, q.d))), my = Math.max(...P.map(q => q.e)) * 1.15 || 1, gx = d => M + 30 + AD.days(d0, d) / mx * (IN - 110), gy = e => y + 14 + (1 - e / my) * 126; for (const [f, l] of [[.5, 'ลด 50%'], [.25, 'ลด 75%']]) { const e = P[0].e * f; g.setLineDash([4, 4]); g.strokeStyle = MUT; g.lineWidth = 1; g.beginPath(); g.moveTo(M + 30, gy(e)); g.lineTo(W - M - 70, gy(e)); g.stroke(); g.setLineDash([]); put([l], W - M - 62, gy(e) - 8, 11, 0, MUT); } g.strokeStyle = '#0b6470'; g.lineWidth = 2.5; g.beginPath(); P.forEach((q, i) => i ? g.lineTo(gx(q.d), gy(q.e)) : g.moveTo(gx(q.d), gy(q.e))); g.stroke(); P.forEach(q => { g.fillStyle = '#0b6470'; g.beginPath(); g.arc(gx(q.d), gy(q.e), 4, 0, 7); g.fill(); put([String(q.e)], gx(q.d) - 8, gy(q.e) - 24, 12, 1); font(10.5); const l = T(q.d); put([l], gx(q.d) - Math.min(30, g.measureText(l).width / 2), y + 146, 10.5, 0, MUT); }); } y += 172; }
    if (vs.length) {
      await head('ประวัติการตรวจ'); await table(['วันที่', 'EASI', 'เทียบก่อนเริ่มยา', 'ขนาดยา', 'น้ำหนัก', 'หมายเหตุ'], vs.map(v => [T(v.date), v.easi, pc(v.easi), has(v.dose) ? v.dose + (v.every ? ' ทุก ' + v.every + ' สัปดาห์' : '') : '', v.wt, [v.ana === 'y' && 'แพ้ยา', v.worm === 'y' && 'ติดพยาธิ', has(v.sys) && 'ยาร่วม: ' + v.sys, has(v.sae) && 'SAE: ' + v.sae, v.note].filter(Boolean).join(' / ')]), [2, 1, 1.8, 2, 1.2, 4]);
      const lv = vs.filter(v => ['anc', 'alc', 'hb', 'plt'].some(k => has(v[k]))); if (lv.length) { await head('ผลเลือดระหว่างรักษา'); await table(['วันที่', 'Neutrophil', 'Lymphocyte', 'Hemoglobin', 'Platelet'], lv.map(v => [T(v.date), v.anc, v.alc, v.hb, v.plt]), [1, 1, 1, 1, 1]); }
    }
    const ev = [{ ...B, first: 1 }, ...vs], ep = ev.filter(v => v.parts); if (ep.length) { await head('EASI รายบริเวณ'); await table(['วันที่', ...AD.REG.map(r => r[1])], ep.map(v => [T(v.date) + (v.first ? ' (ก่อนเริ่มยา)' : ''), ...AD.REG.map(([r]) => rscore(v.parts, r, AD.ageM(p.birth, v.date)) + ' คะแนน\n' + rtext(v.parts[r]))]), [1.5, 2, 2, 2, 2]); }
    const xs = XS.filter(([k]) => ev.some(v => has(v[k]))); if (xs.length) { await head('คะแนนเสริม'); await table(['วันที่', ...xs.map(q => q[1])], ev.filter(v => xs.some(([k]) => has(v[k]))).map(v => [T(v.date) + (v.first ? ' (ก่อนเริ่มยา)' : ''), ...xs.map(([k]) => v[k])]), [2, ...xs.map(() => 1)]); }
    if (p.cycles?.length) { await head('คำขอ DDPA'); await table(['ส่ง', 'แบบ', 'ผล', 'สิทธิ', 'หมายเหตุ'], p.cycles.map(q => [T(q.sent), sv(q.type), RS[q.res], q.res === 'ok' ? T(q.from) + ' ถึง ' + T(q.to) : '', q.note]), [1.6, 1.4, 1.3, 3, 3]); }
    if (has(p.memo)) { await head('ข้อมูลเพิ่มเติม'); await text(p.memo); }
    if (photos.length) {
      const S = [...photos].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : AD.REG.findIndex(r => r[0] === RG[a.site]) - AD.REG.findIndex(r => r[0] === RG[b.site])), cw = (IN - 16) / 2, ih = 240; let k = 0;
      for (const d of [...new Set(S.map(q => q.date))]) {
        const Q = S.filter(q => q.date === d); await head('รูปรอยโรค ' + T(d), ih + 50);
        for (let i = 0; i < Q.length; i += 2) {
          const pair = Q.slice(i, i + 2), cap = pair.map(q => wrap((q.site || 'ยังไม่ระบุตำแหน่ง') + (q.note ? ': ' + q.note : ''), cw, 12, 1)), h = ih + Math.max(...cap.map(z => z.length)) * 18.6 + 18; await room(h);
          for (const [j, q] of pair.entries()) { const px = M + j * (cw + 16); if (!dry) { say?.(`กำลังใส่รูป ${++k} จาก ${S.length}`); g.fillStyle = '#f1f6f6'; g.fillRect(px, y, cw, ih); const raw = await VT.read('img', q._id, true).catch(() => null); if (raw) { const bm = await createImageBitmap(new Blob([raw], { type: 'image/jpeg' })), f = Math.min(cw / bm.width, ih / bm.height); g.drawImage(bm, px + (cw - bm.width * f) / 2, y + (ih - bm.height * f) / 2, bm.width * f, bm.height * f); bm.close(); } else put(['ยังไม่ได้รับรูปนี้ กดซิงก์ก่อน'], px + 12, y + 12, 12, 0, MUT); } put(cap[j], px, y + ih + 5, 12, 1); } y += h;
        }
      }
    }
    await end(); return dry ? n : out;
  }

  async function pdf(pages) {
    const e = s => new TextEncoder().encode(s), parts = [e('%PDF-1.4\n%\xff\xff\n')], off = []; let len = parts[0].length; const add = b => { parts.push(b); len += b.size ?? b.length; }, obj = (i, ...b) => { off[i] = len; add(e(i + ' 0 obj\n')); b.forEach(add); add(e('\nendobj\n')); }, N = pages.length;
    obj(1, e('<</Type/Catalog/Pages 2 0 R>>')); obj(2, e(`<</Type/Pages/Count ${N}/Kids[${pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`));
    pages.forEach((b, i) => { const a = 3 + i * 3, s = 'q 595.28 0 0 841.89 0 0 cm /I Do Q'; obj(a, e(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${a + 2} 0 R>>>>/Contents ${a + 1} 0 R>>`)); obj(a + 1, e(`<</Length ${s.length}>>\nstream\n${s}\nendstream`)); obj(a + 2, e(`<</Type/XObject/Subtype/Image/Width ${W * K}/Height ${H * K}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${b.size}>>\nstream\n`), b, e('\nendstream')); });
    const at = len, n = 3 + N * 3; add(e(`xref\n0 ${n}\n0000000000 65535 f \n${off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${at}\n%%EOF`)); return new Blob(parts, { type: 'application/pdf' });
  }
  async function make(p, photos, say) { await Promise.all([document.fonts.load('400 14px Anuphan', 'กA'), document.fonts.load('700 14px Anuphan', 'กA')]); const pages = await build(p, photos, await build(p, photos, 0), say); return { pages, file: await pdf(pages) }; }

  function open() {
    const p = list.find(x => x.id === pid), D = $('#dlg'), L = PH.live(p), off = new Set(); let alive = true, urls = []; D.onchange = null;
    D.innerHTML = `<h2>รายงาน PDF ${esc(p.code)}</h2><p class="sm mut" style="margin-block:6px 10px">รวมข้อมูลวินิจฉัย การรักษาเดิม ผลเลือด EASI ประวัติการตรวจ คำขอ DDPA และรูปที่เลือก</p>${L.length ? `<p><b>เลือกรูปที่จะใส่</b></p><div class="rpg">${L.map(x => `<label class="ph"><img data-img="${esc(x._id)}" alt=""><span><input type="checkbox" data-rp="${esc(x._id)}" checked> ${esc(x.site || 'ยังไม่ระบุตำแหน่ง')}<br>${T(x.date)}</span></label>`).join('')}</div>` : '<p class="mut">เคสนี้ยังไม่มีรูป</p>'}<p id="rps" role="status" style="margin-block:12px"></p><div class="row"><button class="p" id="rpm">สร้างรายงาน</button><button id="rpc">ปิด</button></div><div id="rpv"></div>`;
    D.oninput = e => { const i = e.target.dataset.rp; if (i) e.target.checked ? off.delete(i) : off.add(i); }; $('#rpc').onclick = () => D.close(); D.addEventListener('close', () => { alive = false; urls.forEach(u => URL.revokeObjectURL(u)); }, { once: true });
    $('#rpm').onclick = async () => {
      const b = $('#rpm'), s = $('#rps'); b.disabled = true; s.textContent = 'กำลังสร้างรายงาน';
      try {
        const r = await make(p, L.filter(x => !off.has(x._id)), t => { if (alive) s.textContent = t; }); if (!alive) return; urls.forEach(u => URL.revokeObjectURL(u)); urls = r.pages.map(q => URL.createObjectURL(q));
        s.innerHTML = `<b>${r.pages.length} หน้า ${(r.file.size / 1048576).toFixed(1)} MB</b> ตรวจตัวอย่างด้านล่างก่อนบันทึก ไฟล์นี้ไม่ได้เข้ารหัส ลบออกจากเครื่องหลังใช้เสร็จ`; $('#rpv').innerHTML = `<button class="p" id="rpd" style="margin-block:12px">บันทึกเป็น PDF</button>${urls.map((u, i) => `<img class="rpp" src="${u}" alt="หน้า ${i + 1}">`).join('')}`; b.textContent = 'สร้างใหม่';
        $('#rpd').onclick = () => { D.close(); save(`${p.code}-${today()}.pdf`, r.file); };
      } catch (e) { if (alive) s.textContent = 'สร้างรายงานไม่สำเร็จ ลองเลือกรูปให้น้อยลง'; } b.disabled = false;
    };
    D.showModal(); PH.paint();
  }
  DA.rep = open; return { make };
})();
