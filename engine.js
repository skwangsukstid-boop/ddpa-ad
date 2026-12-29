/* กฎการเบิกจ่ายยา AD ตาม กค 0416.2/ว 152 ลงวันที่ 3 มี.ค. 2568 — ไม่มี DOM ในไฟล์นี้ ทดสอบได้ด้วย node */
(function (root) {
  const DRUG = {
    abro: { name: 'Abrocitinib', proto: 'AD-ABC', jak: true, minM: 144, dx: 12, unit: 'มก./วัน' },
    bari: { name: 'Baricitinib', proto: 'AD-BARI', jak: true, minM: 24, dx: 12, unit: 'มก./วัน' },
    dupi: { name: 'Dupilumab', proto: 'AD-Dupi', jak: false, minM: 6, dx: 6, unit: 'มก.' }
  };
  const METHOD = {
    cs: 'Systemic corticosteroid', csa: 'Ciclosporin', aza: 'Azathioprine',
    mtx: 'Methotrexate', mmf: 'Mycophenolate mofetil', photo: 'Phototherapy'
  };
  const WHY = { nr: 'ไม่ตอบสนอง', cs: 'หยุดยาไม่ได้', ci: 'มีข้อห้าม', ae: 'มีผลข้างเคียง' };
  const SPEC = {
    derm: 'ตจวิทยา', adall: 'อายุรศาสตร์โรคภูมิแพ้และภูมิคุ้มกัน', pderm: 'กุมารเวชศาสตร์ตจวิทยา',
    pall: 'กุมารเวชศาสตร์โรคภูมิแพ้และภูมิคุ้มกัน', im: 'อายุรแพทย์ทั่วไป', ped: 'กุมารแพทย์ทั่วไป'
  };

  const pad = n => String(n).padStart(2, '0');
  const D = s => { const a = String(s).split('-').map(Number); return new Date(a[0], a[1] - 1, a[2] || 1); };
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
  const addMonths = (s, n) => {
    const d = D(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d);
  };
  const days = (a, b) => Math.round((D(b) - D(a)) / 864e5);
  const num = v => v === '' || v === null || v === undefined || isNaN(+v) ? null : +v;
  /* เดือนเกิดเก็บแค่ ปี-เดือน อายุจึงละเอียดระดับเดือน */
  const ageM = (birth, ref) => {
    if (!birth || !ref) return null; const a = birth.split('-').map(Number), b = ref.split('-').map(Number);
    return (b[0] - a[0]) * 12 + b[1] - a[1];
  };
  const ageText = m => m === null ? '–' : m < 24 ? m + ' เดือน' : Math.floor(m / 12) + ' ปี ' + (m % 12 ? m % 12 + ' เดือน' : '');

  /* ---------- EASI ---------- */
  const REG = [['h', 'ศีรษะและคอ'], ['t', 'ลำตัว'], ['u', 'แขน'], ['l', 'ขา']];
  const weights = months => months !== null && months < 96 ? { h: .2, t: .3, u: .2, l: .3 } : { h: .1, t: .3, u: .2, l: .4 };
  function easi(parts, months) {
    const w = weights(months); let sum = 0;
    for (const [r] of REG) { const x = parts[r] || {}; sum += (+x.e || 0) * 1 * (+x.a || 0) * w[r] + (+x.i || 0) * (+x.a || 0) * w[r] + (+x.x || 0) * (+x.a || 0) * w[r] + (+x.l || 0) * (+x.a || 0) * w[r]; }
    return Math.round(sum * 10) / 10;
  }
  const band = s => s === null ? '' : s === 0 ? 'ไม่มีรอยโรค' : s <= 1 ? 'เกือบไม่มีรอยโรค' : s <= 7 ? 'น้อย' : s <= 21 ? 'ปานกลาง' : s <= 50 ? 'รุนแรง' : 'รุนแรงมาก';
  const drop = (b, e) => { b = num(b); e = num(e); return b === null || e === null || b <= 0 ? null : (b - e) / b * 100; };

  /* ---------- การรักษาเดิม ข้อ 4.3 ---------- */
  function priorRule(m, adult, drug) {
    return {
      cs: { min: .5, u: 'มก./กก./วัน', wk: 2 }, csa: { min: 3, u: 'มก./กก./วัน', wk: 8 }, aza: { min: 1, u: 'มก./กก./วัน', wk: 12 },
      mtx: adult ? { min: 15, u: 'มก./สัปดาห์', wk: 12 } : { min: 15, u: 'มก./ตรม./สัปดาห์', wk: 12 },
      mmf: adult ? { min: 2000, u: 'มก./วัน', wk: 12 } : { min: 600, u: 'มก./ตรม./วัน', wk: 12 },
      photo: { min: null, u: '', wk: 12, sess: 24 }
    }[m];
  }
  function checkPrior(r, months) {
    const adult = months !== null && months >= 216, k = priorRule(r.m, adult); if (!k) return { ok: false, t: 'เลือกวิธีรักษา' };
    if (!r.why) return { ok: false, miss: true, t: 'ระบุเหตุผลที่ล้มเหลว' };
    if (r.why === 'ci') return { ok: true, t: 'มีข้อห้าม นับได้' };
    if (r.why === 'ae') return { ok: true, t: 'มีผลข้างเคียง นับได้' };
    const wk = r.start && r.end ? days(r.start, r.end) / 7 : null, dose = num(r.dose), se = num(r.sess), bad = [], miss = [];
    if (r.m === 'photo') {
      if (wk === null && se === null) miss.push('จำนวนครั้งหรือช่วงเวลา');
      else if (!((se !== null && se >= 24) || (wk !== null && wk >= 12))) bad.push('ต้อง ≥24 ครั้ง หรือ 12 สัปดาห์ต่อเนื่อง');
    } else {
      if (dose === null) miss.push('ขนาดยา'); else if (dose < k.min) bad.push('ขนาดต่ำกว่า ' + k.min + ' ' + k.u);
      if (wk === null) miss.push('วันเริ่มและวันหยุด'); else if (wk < k.wk) bad.push('ให้ยา ' + wk.toFixed(1) + ' สัปดาห์ ต้อง ≥' + k.wk);
    }
    if (wk !== null && wk < 0) bad.push('วันหยุดอยู่ก่อนวันเริ่ม');
    if (r.why === 'nr') {
      const d = drop(r.before, r.after);
      if (d === null) miss.push('EASI ก่อนและหลัง'); else if (d >= 50) bad.push('EASI ลด ' + d.toFixed(0) + '% ถือว่าตอบสนอง');
    }
    if (bad.length) return { ok: false, t: bad.join(', ') };
    if (miss.length) return { ok: false, miss: true, t: 'ยังขาด ' + miss.join(', ') };
    return { ok: true, t: r.why === 'cs' ? 'หยุดยาไม่ได้ นับได้' : 'ขนาดและระยะเวลาครบ นับได้' };
  }

  /* ---------- ขนาดยา ---------- */
  function dose(p, drug, ref) {
    const m = ageM(p.birth, ref), w = num(p.wt), L = p.labs || {}, S = p.safety || {}, g = num(L.egfr), out = { notes: [] };
    if (m === null || w === null) return { text: 'ต้องมีเดือนเกิดและน้ำหนัก', notes: [], none: true };
    const child = m < 216;
    if (drug === 'dupi') {
      let r = null;
      if (m < 72) { if (w >= 5 && w < 15) r = [200, 200, 4]; else if (w >= 15 && w <= 30) r = [300, 300, 4]; }
      else if (m < 156) { if (w >= 15 && w < 30) r = [600, 300, 4]; else if (w >= 30 && w < 60) r = [400, 200, 2]; else if (w >= 60) r = [600, 300, 2]; }
      if (!r) return { text: 'อายุหรือน้ำหนักอยู่นอกตารางในประกาศ', notes: [], none: true };
      return { text: 'เริ่ม ' + r[0] + ' มก. แล้ว ' + r[1] + ' มก. ทุก ' + r[2] + ' สัปดาห์ ฉีดใต้ผิวหนัง', load: r[0], dose: r[1], every: r[2], ref: 'ข้อ 6', notes: ['ต้องใช้ร่วมกับยาทาสเตียรอยด์และสารเพิ่มความชุ่มชื้นผิวหนัง'] };
    }
    let lo, hi;
    if (drug === 'abro') {
      if (m < 144) return { text: 'ใช้ได้ตั้งแต่อายุ 12 ปี', notes: [], none: true };
      if (child) { if (w < 25) return { text: 'น้ำหนักต่ำกว่า 25 กก. อยู่นอกเกณฑ์ขนาดยา', notes: [], none: true }; lo = 100; hi = w > 59 ? 200 : 100; } else { lo = 100; hi = 200; }
      if (hi === 200) out.notes.push('เริ่ม 100 มก. หากไม่ตอบสนองให้เพิ่มเป็น 200 มก. (7.1.1)');
      const cap = (a, b, why) => { lo = Math.min(lo, a); hi = Math.min(hi, b); out.notes = out.notes.filter(x => !/7\.1\.1/.test(x)); out.notes.push(why); };
      if (g !== null && g < 30) cap(50, 50, 'eGFR <30 ให้ 50 มก./วัน (7.1.2)');
      else if (g !== null && g <= 60) cap(50, 100, 'eGFR 30-60 ให้ 50-100 มก./วัน (7.1.2)');
      if (S.cypinh === 'y') child ? cap(50, 50, 'ได้ CYP2C19 inhibitor: เด็กเริ่ม 50 มก./วัน (7.1.3-7.1.4)') : cap(50, 100, 'ได้ CYP2C19 inhibitor: ผู้ใหญ่ 50-100 มก./วัน (7.1.3-7.1.4)');
    } else {
      if (m < 24) return { text: 'ใช้ได้ตั้งแต่อายุ 2 ปี', notes: [], none: true };
      if (g !== null && g < 30) return { text: 'eGFR <30 ไม่ควรให้ Baricitinib (7.2.2)', notes: [], none: true };
      if (child) { if (w < 10) return { text: 'น้ำหนักต่ำกว่า 10 กก. อยู่นอกเกณฑ์ขนาดยา', notes: [], none: true }; if (w < 30) lo = hi = 2; else { lo = 2; hi = 4; } } else lo = hi = 4;
      if (g !== null && g <= 60) { lo /= 2; hi /= 2; out.notes.push('eGFR 30-60 ลดขนาดลงครึ่งหนึ่ง (7.2.2)'); }
      if (child && w < 30 && (S.oat3 === 'y' || (g !== null && g <= 60))) { lo = hi = 1; out.notes.push('เด็ก <30 กก. ที่ได้ OAT3 inhibitor หรือไตบกพร่องปานกลาง ไม่เกิน 1 มก./วัน (7.2.3)'); }
      else if (S.oat3 === 'y') out.notes.push('ได้ OAT3 inhibitor: ประกาศระบุเฉพาะเด็ก <30 กก. ผู้ป่วยรายนี้ให้ตรวจขนาดยากับฉลากยาหรือเภสัชกร');
    }
    out.lo = lo; out.hi = hi; out.ref = drug === 'abro' ? 'ข้อ 7.1' : 'ข้อ 7.2';
    out.text = (lo === hi ? lo : lo + '-' + hi) + ' มก./วัน รับประทาน'; return out;
  }

  /* วันที่ใช้ตรวจเกณฑ์ขึ้นทะเบียน: วันส่งคำขอ IN ล่าสุด หรือวันยื่นที่กรอกในทะเบียน ถ้ายังไม่ยื่น หรือไม่อนุมัติและต้องยื่นใหม่ ใช้วันนี้ */
  const refOf = (p, today) => {
    const c = (p.cycles || []).filter(x => x.type !== 'RE' && x.sent).sort((a, b) => a.sent < b.sent ? -1 : 1).pop(), d = c ? (c.res === 'no' ? '' : c.sent) : p.filed;
    return d && d >= '2015' && d <= today ? d : today;
  };
  /* ---------- ตรวจเกณฑ์อนุมัติ ---------- */
  function evaluate(p, drug, ref) {
    const X = DRUG[drug], it = [], m = ageM(p.birth, ref), S = p.safety || {}, L = p.labs || {}, B = p.base || {}, C = p.comorb || {}, dc = p.docs || {};
    const add = (g, s, rf, t) => it.push({ g, s, ref: rf, t });
    const R = X.jak ? 'สิ่งที่ส่งมาด้วย 2 ' : 'สิ่งที่ส่งมาด้วย 1 ';
    /* อายุ */
    if (m === null) add('c', 'miss', 'ข้อ 4', 'กรอกเดือนและปีเกิด');
    else if (m < X.minM) add('c', 'fail', 'ข้อ 4', 'อายุ ' + ageText(m) + ' ต่ำกว่าเกณฑ์ ' + ageText(X.minM));
    else if (drug === 'dupi' && m >= 156) add('c', 'fail', 'ข้อ 4', 'อายุ ' + ageText(m) + ' เกินเกณฑ์ ประกาศให้เบิกเฉพาะ 6 เดือนถึง 12 ปี');
    else if (drug === 'dupi' && m >= 144) add('c', 'warn', 'ข้อ 4', 'อายุครบ 12 ปีแล้ว ประกาศเขียน "ถึง 12 ปี" แต่เงื่อนไขย่อยเขียน "น้อยกว่า 12 ปี" ควรถามหน่วยตรวจสอบก่อนส่ง');
    else if (m === X.minM) add('c', 'warn', 'ข้อ 4', 'อายุอยู่ที่ขอบเกณฑ์พอดี ตรวจวันเกิดจริงว่าครบ ' + ageText(X.minM) + ' แล้ว');
    else add('c', 'ok', 'ข้อ 4', 'อายุ ' + ageText(m));
    /* แพทย์ */
    const sp = p.spec, kid = m !== null && m < 216;
    if (!sp) add('c', 'miss', 'ข้อ 3', 'เลือกสาขาของแพทย์ผู้สั่งยา');
    else if (m !== null) {
      const good = kid || drug === 'dupi' ? ['pderm', 'pall'] : ['derm', 'adall'], gen = kid || drug === 'dupi' ? 'ped' : 'im';
      if (good.includes(sp)) add('c', 'ok', 'ข้อ 3', 'แพทย์สาขา' + SPEC[sp]);
      else if (sp === gen) add('c', 'warn', 'ข้อ 3', SPEC[sp] + 'สั่งได้เมื่อ รพ. ไม่มีแพทย์เฉพาะทาง และเวชระเบียนมีหลักฐานดูแลร่วมกับการอนุมัติจากแพทย์เฉพาะทาง');
      else add('c', 'fail', 'ข้อ 3', kid || drug === 'dupi' ? 'ผู้ป่วยอายุ <18 ปี ต้องเป็นกุมารตจวิทยาหรือกุมารภูมิแพ้ สาขา' + SPEC[sp] + 'ไม่อยู่ในรายการ' : 'ผู้ป่วยอายุ ≥18 ปี ต้องเป็นตจวิทยาหรืออายุรศาสตร์ภูมิแพ้');
    }
    /* วินิจฉัย */
    const dx = p.dx || {}, ma = num(dx.major), mi = num(dx.minor);
    if (ma === null || mi === null) add('c', 'miss', 'ข้อ 4.1', 'กรอกจำนวนข้อ Hanifin & Rajka');
    else if (ma >= 3 && mi >= 3) add('c', 'ok', 'ข้อ 4.1', 'Hanifin & Rajka: major ' + ma + ' minor ' + mi);
    else add('c', 'fail', 'ข้อ 4.1', 'Hanifin & Rajka ต้องมี major ≥3 และ minor ≥3 (มี ' + ma + ' และ ' + mi + ')');
    if (!dx.date) add('c', 'miss', 'ข้อ 4.1', 'กรอกวันแรกที่วินิจฉัย AD');
    else if (addMonths(dx.date, X.dx) <= ref) add('c', 'ok', 'ข้อ 4.1', 'วินิจฉัยมาแล้ว ≥' + X.dx + ' เดือน');
    else add('c', 'fail', 'ข้อ 4.1', 'วินิจฉัยยังไม่ครบ ' + X.dx + ' เดือน ครบวันที่ ' + thai(addMonths(dx.date, X.dx)));
    /* EASI */
    const e = num(B.easi), relapse = X.jak && p.relapse === 'y';
    if (e === null) add('c', 'miss', 'ข้อ 4.2', 'ประเมิน EASI ก่อนเริ่มยา');
    else if (e >= 20) add('c', 'ok', 'ข้อ 4.2', 'EASI ' + e + ' (เกณฑ์ ≥20)');
    else if (relapse) add('c', 'warn', 'ข้อ 9.1', 'EASI ' + e + ' ต่ำกว่า 20 กรณีกำเริบหลังหยุดยา ประกาศไม่ระบุว่าต้อง ≥20 ซ้ำหรือไม่ ควรถามก่อนส่ง');
    else add('c', 'fail', 'ข้อ 4.2', 'EASI ' + e + ' ต่ำกว่าเกณฑ์ 20');
    if (e !== null) {
      if (!B.date) add('c', 'miss', 'แบบฟอร์ม', 'กรอกวันที่ประเมิน EASI');
      else if (B.date > ref) add('c', 'miss', 'แบบฟอร์ม', 'วันที่ประเมิน EASI อยู่หลังวันที่ยื่น');
      else if (addMonths(B.date, 1) < ref) add('c', 'miss', 'แบบฟอร์ม', 'EASI เก่าเกิน 1 เดือน ต้องประเมินใหม่ก่อนยื่น');
      else add('c', 'ok', 'แบบฟอร์ม', 'EASI ประเมินภายใน 1 เดือนก่อนยื่น');
    }
    if (p.topical === 'y') add('c', 'ok', 'ข้อ 4.2-4.3', 'คุมไม่ได้ด้วยยาทาสเตียรอยด์ medium-high potency ร่วมกับสารเพิ่มความชุ่มชื้น');
    else add('c', p.topical === 'n' ? 'fail' : 'miss', 'ข้อ 4.2-4.3', 'ต้องได้ยาทาสเตียรอยด์ medium-high potency ร่วมกับสารเพิ่มความชุ่มชื้นแล้วยังคุมไม่ได้');
    /* การรักษาเดิม */
    const need = m !== null && m < 72 ? 1 : 2, noPhoto = need === 1;
    if (!X.jak && (C.immuno === 'y' || C.other === 'y')) add('c', 'ok', 'ข้อ 4.3', 'มีโรคประจำตัวตามเงื่อนไข ไม่ต้องผ่านยากดภูมิหรือ phototherapy ก่อน');
    else if (relapse) add('c', 'ok', 'ข้อ 9.1', 'กำเริบหลังหยุดยา เริ่มยาใหม่ได้โดยไม่ต้องผ่านยากดภูมิหรือ phototherapy');
    else {
      const rows = (p.prior || []).filter(r => r.m).map(r => ({ r, c: checkPrior(r, m) }));
      const good = new Set(rows.filter(x => x.c.ok && !(noPhoto && x.r.m === 'photo')).map(x => x.r.m)), n = good.size;
      const t = 'การรักษาเดิมที่นับได้ ' + n + ' จาก ' + need + ' วิธี' + (noPhoto ? ' (อายุ <6 ปี นับเฉพาะยากดภูมิคุ้มกัน)' : '');
      if (n >= need) add('c', 'ok', 'ข้อ 4.3', t);
      else if (!rows.length || rows.some(x => x.c.miss)) add('c', 'miss', 'ข้อ 4.3', t);
      else add('c', 'fail', 'ข้อ 4.3', t);
      if (!X.jak && n < need && rows.some(x => x.c.ok && ['cs', 'ae'].includes(x.r.why))) add('c', 'warn', 'แบบฟอร์ม AD-Dupi', 'แบบฟอร์มมีช่อง "หยุดยาไม่ได้" และ "มีผลข้างเคียง" แยกเป็นเหตุผลเดี่ยว อาจยื่นได้แม้ไม่ครบ ' + need + ' วิธี');
      if (good.has('cs') && n === need) add('c', 'warn', 'ข้อ 4.3', 'นับ systemic corticosteroid เป็น 1 วิธีด้วย ประกาศจัดไว้ใน systemic therapy แต่เงื่อนไขย่อยใช้คำว่า "ยากดภูมิคุ้มกัน"');
    }
    /* ความปลอดภัย */
    const flag = (k, rf, bad, lvl, none) => { const v = S[k]; if (v === 'y') add('s', lvl || 'fail', rf, bad); else if (v !== 'n') add('s', 'miss', rf, 'ยังไม่ระบุ: ' + (none || bad)); };
    flag('alg_' + drug, 'ข้อ 5.1', 'แพ้ยาหรือองค์ประกอบของ ' + X.name);
    if (!X.jak) {
      flag('jaknow', 'ข้อ 5.2', 'กำลังใช้ JAK inhibitor ไม่แนะนำให้ใช้ร่วม', 'fail', 'กำลังใช้ JAK inhibitor');
      flag('worm', 'ข้อ 8.2', 'มีการติดเชื้อหนอนพยาธิ ควรรักษาให้หายก่อน', 'warn', 'การติดเชื้อหนอนพยาธิ');
    } else {
      flag('infect', 'ข้อ 5.2', 'มีการติดเชื้อรุนแรง'); flag('tbact', 'ข้อ 5.3', 'วัณโรคระยะกำเริบ'); flag('liver', 'ข้อ 5.4', 'การทำงานของตับผิดปกติรุนแรง');
      const lab = (v, min, rf, n, u) => { v = num(v); if (v === null) add('s', 'miss', rf, 'กรอกค่า ' + n); else if (v < min) add('s', 'fail', rf, n + ' ' + v.toLocaleString() + ' ต่ำกว่า ' + min.toLocaleString() + ' ' + u); else add('s', 'ok', rf, n + ' ' + v.toLocaleString() + ' ' + u); };
      lab(L.anc, 1200, 'ข้อ 5.5', 'Neutrophil', '/mm³'); lab(L.alc, 500, 'ข้อ 5.6', 'Lymphocyte', '/mm³'); lab(L.hb, 10, 'ข้อ 5.7', 'Hemoglobin', 'g/dL'); lab(L.plt, 150000, 'ข้อ 5.8', 'Platelet', '/mm³');
      if (p.sex !== 'M') flag('preg', 'ข้อ 5.9', 'ตั้งครรภ์หรือให้นมบุตร');
      const g = num(L.egfr);
      if (g === null) add('s', 'miss', 'ข้อ 5.10', 'กรอกค่า eGFR');
      else if (drug === 'bari' && g < 30) add('s', 'fail', 'ข้อ 7.2.2', 'eGFR ' + g + ' ไม่ควรให้ Baricitinib');
      else if (g <= 60) add('s', 'warn', 'ข้อ 5.10 กับข้อ 7', 'eGFR ' + g + ' ประกาศขัดกันเอง: ข้อ 5.10 ห้ามใช้เมื่อไตผิดปกติ แต่ข้อ 7 มีขนาดยาที่ลดแล้วให้ ควรถามก่อนส่ง');
      else add('s', 'ok', 'ข้อ 5.10', 'eGFR ' + g);
      flag('cancer', 'แบบรับทราบความเสี่ยง', 'เคยรักษาด้วยยารักษาโรคมะเร็ง');
      flag('vte', 'ข้อ 6.6', 'มีปัจจัยเสี่ยง venous thromboembolism ต้องชั่งประโยชน์และความเสี่ยง', 'warn', 'ความเสี่ยง VTE');
      flag('cypind', 'ข้อ 6.7', 'ได้ยา CYP2C19/2C9 inducer เช่น rifampicin, phenytoin ไม่ควรให้ร่วม', 'warn', 'ยากลุ่ม CYP2C19/2C9 inducer');
      if (drug === 'abro') {
        flag('cypinh', 'ข้อ 7.1.3-7.1.4', 'ได้ยา CYP2C19 inhibitor ปรับลดขนาดยาแล้วในคำแนะนำ', 'warn', 'ยากลุ่ม CYP2C19 inhibitor');
        flag('pgp', 'ข้อ 7.1.5', 'ได้ dabigatran หรือ digoxin เสี่ยงผลข้างเคียงเพิ่ม', 'warn', 'dabigatran หรือ digoxin');
        flag('esrd', 'ข้อ 6.5', 'ESRD หรือปลูกถ่ายไต ไม่มีข้อมูลการศึกษา', 'warn', 'ESRD หรือปลูกถ่ายไต');
      } else flag('oat3', 'ข้อ 7.2.3', 'ได้ OAT3 inhibitor เช่น probenecid', 'warn', 'ยา OAT3 inhibitor');
      flag('bionow', 'ข้อ 5.2 ของ Dupilumab', 'กำลังใช้ biologic อยู่ ไม่แนะนำให้ใช้ร่วมกับ JAK inhibitor', 'warn', 'กำลังใช้ biologic');
      const scr = (k, rf, n, pos) => { const v = L[k]; if (!v) add('s', 'miss', rf, 'กรอกผล ' + n); else if (v === 'nd') add('s', 'warn', rf, n + ' ยังไม่ได้ตรวจ ควรตรวจก่อนเริ่มยา'); else if (v === 'pos' && pos) add('s', 'warn', rf, n + ' ' + pos); else add('s', 'ok', rf, n + ' ' + ({ pos: 'positive', neg: 'negative', nl: 'ปกติ', ab: 'ผิดปกติ' }[v])); };
      scr('tb', 'ข้อ 6.1', 'TST/IGRA', 'positive ต้องจัดการวัณโรคแฝงก่อน');
      if (L.cxr === 'ab') add('s', 'warn', 'แบบฟอร์ม', 'CXR ผิดปกติ ต้องอธิบายในช่องข้อมูลเพิ่มเติม'); else scr('cxr', 'แบบฟอร์ม', 'CXR');
      scr('hbsag', 'ข้อ 6.2', 'HBsAg', 'positive ปรึกษาอายุรแพทย์โรคตับก่อน'); scr('hbs', 'แบบฟอร์ม', 'Anti-HBs'); scr('hbc', 'แบบฟอร์ม', 'Anti-HBc', 'positive เคยติดเชื้อ HBV ให้ประเมินความเสี่ยง reactivation'); scr('hcv', 'ข้อ 6.2', 'Anti-HCV', 'positive ต้องประเมินต่อ');
    }
    /* ขนาดยาและเอกสาร */
    const ds = dose(p, drug, ref);
    if (ds.none && m !== null && num(p.wt) === null) add('c', 'miss', X.jak ? 'ข้อ 7' : 'ข้อ 6', 'กรอกน้ำหนัก');
    else if (ds.none && m !== null && m >= X.minM && !it.some(x => x.s === 'fail' && /อายุ|eGFR/.test(x.t))) add('c', 'fail', X.jak ? 'ข้อ 7' : 'ข้อ 6', ds.text);
    const doc = (k, t) => add('d', dc[k] ? 'ok' : 'miss', 'แบบฟอร์ม', t);
    doc('face', 'หน้าแรกเวชระเบียนที่ระบุสถานภาพผู้ป่วย'); doc('rec', 'สำเนาเวชระเบียน (clinical record)'); doc('lab', 'ผลตรวจทางห้องปฏิบัติการทั้งหมด'); doc('photo', 'รูปถ่ายรอยโรคตั้งแต่ก่อนรักษา');
    if (X.jak) doc('consent', 'แบบรับทราบความเสี่ยง JAK inhibitor ที่ลงนามแล้ว (PDF)');
    const has = s => it.some(x => x.s === s), clin = s => it.some(x => x.s === s && x.g !== 'd');
    return { drug, items: it, dose: ds, status: has('fail') ? 'fail' : clin('miss') ? 'miss' : has('miss') ? 'docs' : has('warn') ? 'warn' : 'ok', src: R };
  }

  /* ---------- ตัดสินใจระหว่างรักษา ---------- */
  function decide(p, today) {
    if (!p.start || !p.drug) return null;
    const X = DRUG[p.drug], rf = X.jak ? ['ข้อ 8', 'ข้อ 9.1', 'ข้อ 9.2', 'ข้อ 9.3'] : ['ข้อ 7', 'ข้อ 8.1', 'ข้อ 8.3', ''];
    const V = (p.visits || []).filter(v => v.date && v.date >= p.start).sort((a, b) => a.date < b.date ? -1 : 1), last = V[V.length - 1], b = num((p.base || {}).easi);
    const E = V.map(v => ({ ...v, r: drop(b, v.easi), wk: days(p.start, v.date) / 7 })).filter(v => v.r !== null), le = E[E.length - 1], wk = days(p.start, today) / 7, extra = [];
    const res = (lv, head, why, ref) => ({ lv, head, why, ref, wk, red: le ? le.r : null, extra });
    if (last) {
      if (last.ana === 'y') return res('stop', 'หยุดยา: แพ้ยา', 'บันทึกอาการแพ้ยาหรือองค์ประกอบของยาในการตรวจล่าสุด', rf[2]);
      if (X.jak) {
        const c = [['anc', 1000, 'Neutrophil'], ['alc', 500, 'Lymphocyte'], ['hb', 8, 'Hemoglobin'], ['plt', 50000, 'Platelet']].filter(([k, t]) => { for (let i = V.length - 1; i >= 0; i--) { const x = num(V[i][k]); if (x !== null) return x < t; } return false; });
        if (c.length) return res('stop', 'พิจารณาหยุดยา: ค่าเลือดต่ำ', c.map(x => x[2] + ' <' + x[1].toLocaleString()).join(', '), rf[3]);
      } else if (last.worm === 'y') return res('stop', 'พักยาจนกว่าจะหายจากพยาธิ', 'ติดเชื้อหนอนพยาธิและไม่ตอบสนองต่อการรักษา', 'ข้อ 8.2');
    }
    if (days(p.start, today) >= 270 && days(p.start, today) < 366) extra.push('เข้าช่วงทบทวนความจำเป็นก่อนครบ 12 เดือน (' + rf[1] + ')');
    if (!le) return res('wait', wk >= 16 ? 'เลยสัปดาห์ที่ 16 แล้ว ยังไม่มี EASI' : 'อยู่ระหว่างรักษา สัปดาห์ที่ ' + Math.floor(wk), 'ต้องประเมิน EASI ที่ 16 สัปดาห์ คือ ' + thai(addDays(p.start, 112)), rf[0]);
    /* ช่วง EASI-75 ต่อเนื่อง */
    let i = E.length; while (i > 0 && E[i - 1].r >= 75) i--; const run = E.slice(i), span = run.length > 1 ? days(run[0].date, run[run.length - 1].date) : 0;
    const low = v => p.drug === 'dupi' ? num(v.every) >= 8 : num(v.dose) !== null && num(v.dose) > 0 && num(v.dose) <= (p.drug === 'abro' ? 100 : 2);
    let j = run.length; while (j > 0 && low(run[j - 1])) j--; const lr = run.slice(j), ls = lr.length > 1 ? days(lr[0].date, lr[lr.length - 1].date) : 0;
    if (ls >= (p.drug === 'dupi' ? 112 : 84)) return res('taper', 'พิจารณาหยุดยา: โรคสงบบนขนาดต่ำ', p.drug === 'dupi' ? 'EASI ลด ≥75% ขณะฉีดทุก 8 สัปดาห์ ยืนยันว่าฉีดติดต่อกันครบ 3 ครั้ง' : 'EASI ลด ≥75% นาน ' + Math.floor(ls / 7) + ' สัปดาห์ บนขนาด ' + (p.drug === 'abro' ? '50-100' : '1-2') + ' มก.', rf[1]);
    if (span >= 84) return res('taper', p.drug === 'dupi' ? 'พิจารณาเพิ่มระยะห่างการฉีดเป็น 3-8 สัปดาห์' : 'พิจารณาลดขนาดยา', 'EASI ลด ≥75% ต่อเนื่อง ' + Math.floor(span / 7) + ' สัปดาห์ (เกณฑ์ ≥12)', rf[1]);
    if (le.wk < 16) return res('wait', wk >= 16 ? 'ถึงกำหนดประเมิน EASI สัปดาห์ที่ 16' : 'อยู่ระหว่างรักษา สัปดาห์ที่ ' + Math.floor(wk), 'ล่าสุด EASI ลด ' + le.r.toFixed(0) + '% ยังไม่ถึงจุดตัดสินที่ 16 สัปดาห์ (' + thai(addDays(p.start, 112)) + ')', rf[0]);
    if (le.r >= 50) return res('go', 'ให้ยาต่อ', 'EASI ลด ' + le.r.toFixed(0) + '% ที่สัปดาห์ ' + Math.floor(le.wk) + ' (เกณฑ์ ≥50%)', rf[0]);
    return res('stop', 'พิจารณาหยุดยาหรือเปลี่ยนยา', 'EASI ลด ' + le.r.toFixed(0) + '% ที่สัปดาห์ ' + Math.floor(le.wk) + ' ไม่ถึง 50%' + (p.drug === 'abro' && num(last.dose) === 100 ? ' ทบทวนก่อนว่าเพิ่มเป็น 200 มก. ได้หรือไม่ (7.1.1)' : ''), rf[0]);
  }

  /* ---------- งานและแจ้งเตือน ---------- */
  const lastCycle = p => (p.cycles || []).slice().sort((a, b) => (a.sent || a.from || '') < (b.sent || b.from || '') ? -1 : 1).pop();
  function tasks(p, today, lead) {
    const T = [], add = (kind, date, t, from) => T.push({ kind, date, t, id: p.id, code: p.code, lv: date < today ? 'late' : (from || addDays(date, -lead)) <= today ? 'due' : 'later' });
    if (p.stopped) return T;
    const c = lastCycle(p), ok = (p.cycles || []).filter(x => x.res === 'ok' && x.to).sort((a, b) => a.to < b.to ? -1 : 1).pop();
    if (!c && p.filed) add('ข้อมูล', today, 'ยื่น DDPA แล้ว บันทึกคำขอในหน้าผู้ป่วย', today);
    else if (!c && !p.start && p.base && p.base.date) add('ยื่น', addMonths(p.base.date, 1), 'ยื่นขึ้นทะเบียนก่อน EASI หมดอายุ 1 เดือน', p.base.date);
    if (c && c.res === 'wait' && c.sent) add('รอผล', c.sent, 'ติดตามผลคำขอที่ส่งแล้ว ' + days(c.sent, today) + ' วัน', c.sent), T[T.length - 1].lv = 'due';
    if (c && c.res === 'no') add('แก้ไข', c.sent || today, 'คำขอไม่อนุมัติ แก้ไขแล้วส่งใหม่' + (c.note ? ': ' + c.note : '')), T[T.length - 1].lv = 'late';
    if (c && c.res === 'ok' && !p.start) add('เริ่มยา', c.from || today, 'อนุมัติแล้ว บันทึกวันเริ่มยา', c.from || today), T[T.length - 1].lv = 'due';
    if (c && c.res === 'ok' && !c.to) add('ข้อมูล', today, 'กรอกวันหมดอายุสิทธิจากผลอนุมัติ DDPA', today);
    if (ok && !(c && c.res === 'wait' && (c.sent || '') > (ok.sent || ''))) add('ต่ออายุ', ok.to, 'ต่ออายุ ' + DRUG[p.drug].proto + ' ก่อนสิทธิหมด');
    const dc = decide(p, today);
    if (dc && (dc.lv === 'stop' || dc.lv === 'taper')) add('ตัดสินใจ', today, dc.head, today), T[T.length - 1].lv = dc.lv === 'stop' ? 'late' : 'due';
    if (p.start) {
      const w16 = addDays(p.start, 112);
      if (!(p.visits || []).some(v => v.date >= w16 && num(v.easi) !== null)) add('EASI', w16, 'ประเมิน EASI สัปดาห์ที่ 16');
      const y = addMonths(p.start, 12), n = addMonths(p.start, 9);
      if (!p.reviewed) add('ทบทวน', y, 'ทบทวนความจำเป็นก่อนครบ 12 เดือน (เริ่มทำได้ ' + thai(n) + ')', n);
    }
    if (p.nextVisit) add('นัด', p.nextVisit, 'นัดตรวจติดตาม'); if (p.nextLab) add('Lab', p.nextLab, 'ตรวจเลือดติดตาม');
    return T.sort((a, b) => a.date < b.date ? -1 : 1);
  }
  const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  function thai(s) { if (!s) return '–'; const a = s.split('-').map(Number); return (a[2] ? a[2] + ' ' : '') + MON[a[1] - 1] + ' ' + (a[0] + 543); }
  function ics(list, stamp) {
    const f = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'), d = s => s.replace(/-/g, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DDPA AD//TH', 'CALSCALE:GREGORIAN'].concat(...list.map((t, i) => ['BEGIN:VEVENT', 'UID:' + t.id + '-' + i + '-' + d(t.date) + '@ddpa-ad', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + d(t.date), 'DTEND;VALUE=DATE:' + d(addDays(t.date, 1)), 'SUMMARY:' + f('[' + t.kind + '] ' + t.code + ' ' + t.t)].concat(...(t.kind === 'ต่ออายุ' ? [30, 14, 3] : [7, 1]).map(n => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + f(t.t), 'TRIGGER:-P' + n + 'D', 'END:VALARM']), ['END:VEVENT'])), ['END:VCALENDAR']).join('\r\n');
  }
  const api = { DRUG, METHOD, WHY, SPEC, REG, D, iso, addDays, addMonths, days, num, ageM, ageText, weights, easi, band, drop, priorRule, checkPrior, dose, refOf, evaluate, decide, tasks, lastCycle, thai, ics };
  if (typeof module !== 'undefined') module.exports = api; else root.AD = api;
})(typeof self !== 'undefined' ? self : this);
