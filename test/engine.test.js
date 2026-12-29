const A = require('../engine.js'), as = require('assert'), T = '2026-12-26';
const S = {}; ['alg_abro','alg_bari','alg_dupi','jaknow','worm','infect','tbact','liver','preg','cancer','vte','cypind','cypinh','pgp','esrd','oat3','bionow'].forEach(k => S[k] = 'n');
const mk = o => ({ id: 'x', code: 'X', birth: '1990-01', sex: 'F', wt: 60, spec: 'derm', topical: 'y', dx: { date: '2020-01-01', major: 3, minor: 3 }, base: { date: '2026-12-10', easi: 24 },
  prior: [{ m: 'csa', dose: 3, start: '2026-01-01', end: '2026-03-01', why: 'nr', before: 30, after: 24 }, { m: 'mtx', dose: 15, start: '2026-04-01', end: '2026-07-01', why: 'nr', before: 30, after: 20 }],
  safety: { ...S }, labs: { anc: 4000, alc: 1500, hb: 13, plt: 250000, egfr: 95, tb: 'neg', cxr: 'nl', hbsag: 'neg', hbs: 'pos', hbc: 'neg', hcv: 'neg' }, docs: { face: 1, rec: 1, lab: 1, photo: 1, consent: 1 }, ...o });
const st = (o, d) => A.evaluate(mk(o), d, T).status, fails = (o, d) => A.evaluate(mk(o), d, T).items.filter(x => x.s === 'fail').map(x => x.t);
as.equal(st({}, 'abro'), 'ok'); as.equal(st({}, 'bari'), 'ok'); as.equal(st({}, 'dupi'), 'fail');
as.equal(st({ base: { date: '2026-12-10', easi: 19.9 } }, 'abro'), 'fail'); as.equal(st({ base: { date: '2026-12-10', easi: 20 } }, 'abro'), 'ok');
as.equal(st({ base: { date: '2026-11-25', easi: 24 } }, 'abro'), 'miss');
as.equal(st({ docs: {} }, 'abro'), 'docs');
as.equal(st({ safety: { ...S, preg: undefined } }, 'abro'), 'miss'); as.equal(st({ sex: 'M', safety: { ...S, preg: undefined } }, 'abro'), 'ok');
const L = mk({}).labs;
for (const [k, v] of [['anc', 1199], ['alc', 499], ['hb', 9.9], ['plt', 149999]]) as.equal(st({ labs: { ...L, [k]: v } }, 'abro'), 'fail', k);
for (const [k, v] of [['anc', 1200], ['alc', 500], ['hb', 10], ['plt', 150000]]) as.equal(st({ labs: { ...L, [k]: v } }, 'abro'), 'ok', k);
as.equal(st({ labs: { ...L, egfr: 45 } }, 'bari'), 'warn'); as.equal(st({ labs: { ...L, egfr: 25 } }, 'bari'), 'fail');
as.equal(st({ prior: mk({}).prior.slice(0, 1) }, 'abro'), 'fail'); as.equal(st({ prior: [], relapse: 'y' }, 'abro'), 'ok');
// เด็ก 8 ปี: ตจแพทย์ไม่ผ่าน / กุมารตจผ่าน
as(fails({ birth: '2018-06', wt: 25 }, 'dupi').some(t => /<18/.test(t)));
as.equal(st({ birth: '2018-06', wt: 25, spec: 'pderm' }, 'dupi'), 'ok');
as.equal(st({ birth: '2018-06', wt: 25, spec: 'pderm', prior: [], comorb: { other: 'y' } }, 'dupi'), 'ok');
as.equal(st({ birth: '2014-06', wt: 40, spec: 'pderm' }, 'dupi'), 'warn'); as.equal(st({ birth: '2013-11', wt: 40, spec: 'pderm' }, 'dupi'), 'fail');
// <6 ปี 1 วิธี และไม่นับ photo
as.equal(st({ birth: '2022-06', wt: 14, spec: 'pall', prior: [{ m: 'photo', sess: 30, why: 'nr', before: 30, after: 25 }] }, 'dupi'), 'fail');
as.equal(st({ birth: '2022-06', wt: 14, spec: 'pall', prior: mk({}).prior.slice(0, 1) }, 'dupi'), 'ok');
as.equal(st({ dx: { date: '2026-04-01', major: 3, minor: 3 } }, 'abro'), 'fail');
// ขนาดยา
const d = (o, g) => A.dose(mk(o), g, T);
const dq = (b, w) => { const r = d({ birth: b, wt: w }, 'dupi'); return [r.load, r.dose, r.every].join(); };
as.equal(dq('2023-01', 10), '200,200,4'); as.equal(dq('2023-01', 15), '300,300,4'); as.equal(dq('2018-01', 20), '600,300,4'); as.equal(dq('2018-01', 30), '400,200,2'); as.equal(dq('2016-01', 60), '600,300,2');
const r = (o, g) => { const q = d(o, g); return q.lo + '-' + q.hi; };
as.equal(r({}, 'abro'), '100-200'); as.equal(r({ birth: '2011-01', wt: 50 }, 'abro'), '100-100'); as.equal(r({ birth: '2011-01', wt: 65 }, 'abro'), '100-200');
as.equal(r({ labs: { egfr: 45 } }, 'abro'), '50-100'); as.equal(r({ labs: { egfr: 20 } }, 'abro'), '50-50'); as.equal(r({ safety: { cypinh: 'y' } }, 'abro'), '50-100'); as.equal(r({ birth: '2011-01', safety: { cypinh: 'y' } }, 'abro'), '50-50');
as.equal(r({}, 'bari'), '4-4'); as.equal(r({ labs: { egfr: 60 } }, 'bari'), '2-2'); as.equal(r({ birth: '2020-01', wt: 20 }, 'bari'), '2-2'); as.equal(r({ birth: '2020-01', wt: 20, safety: { oat3: 'y' } }, 'bari'), '1-1'); as.equal(r({ birth: '2015-01', wt: 35 }, 'bari'), '2-4');
// EASI
const mx = {}; for (const k of 'htul') mx[k] = { a: 6, e: 3, i: 3, x: 3, l: 3 }; as.equal(A.easi(mx, 400), 72); as.equal(A.easi(mx, 60), 72);
as.equal(A.easi({ h: { a: 2, e: 2, i: 1, x: 1, l: 1 } }, 400), 1); as.equal(A.easi({ h: { a: 2, e: 2, i: 1, x: 1, l: 1 } }, 60), 2);
// ตัดสินใจ
const go = (drug, start, v) => A.decide(mk({ drug, start, visits: v }), T);
as.equal(go('abro', '2026-08-01', [{ date: '2026-11-22', easi: 12 }]).lv, 'go'); as.equal(go('abro', '2026-08-01', [{ date: '2026-11-22', easi: 12.1 }]).lv, 'stop');
as.equal(go('abro', '2026-08-01', [{ date: '2026-11-20', easi: 12 }]).lv, 'wait'); as.equal(go('abro', '2026-11-01', []).lv, 'wait');
as.match(go('abro', '2026-02-01', [{ date: '2026-06-01', easi: 5, dose: 200 }, { date: '2026-09-01', easi: 4, dose: 200 }]).head, /ลดขนาด/);
as.match(go('abro', '2026-02-01', [{ date: '2026-06-01', easi: 5, dose: 100 }, { date: '2026-09-01', easi: 4, dose: 100 }]).head, /หยุดยา/);
as.match(go('dupi', '2026-02-01', [{ date: '2026-06-01', easi: 5, every: 4 }, { date: '2026-09-01', easi: 4, every: 4 }]).head, /ระยะห่าง/);
as.equal(go('bari', '2026-08-01', [{ date: '2026-11-22', easi: 2, plt: 49000 }]).lv, 'stop');
// ตรวจเกณฑ์ ณ วันที่ยื่น
as.equal(A.refOf({}, T), T); as.equal(A.refOf({ filed: '2026-03-10' }, T), '2026-03-10'); as.equal(A.refOf({ filed: '2999-01-01' }, T), T); as.equal(A.refOf({ filed: '0202-01-01' }, T), T);
as.equal(A.refOf({ filed: '2026-03-10', cycles: [{ type: 'IN', sent: '2026-03-12', res: 'wait' }, { type: 'RE', sent: '2026-09-01', res: 'ok' }] }, T), '2026-03-12'); as.equal(A.refOf({ filed: '2026-03-10', cycles: [{ type: 'IN', sent: '2026-03-12', res: 'no' }] }, T), T);
{ const o = mk({ base: { date: '2026-03-01', easi: 25 }, filed: '2026-03-10' }), has = ref => A.evaluate(o, 'abro', ref).items.some(x => /เก่าเกิน 1 เดือน/.test(x.t)); as.deepEqual([has(T), has(A.refOf(o, T))], [true, false]); as.deepEqual(A.tasks({ ...o, start: '', cycles: [] }, T, 30).map(x => x.kind), ['ข้อมูล']); }
// งานเตือน
const tk = A.tasks(mk({ drug: 'abro', start: '2026-08-01', cycles: [{ sent: '2026-07-20', res: 'ok', from: '2026-08-01', to: '2027-01-20' }] }), T, 30);
as.deepEqual(tk.map(t => t.kind + t.lv), ['EASIlate', 'ต่ออายุdue', 'ทบทวนlater']);
as.equal(A.addMonths('2026-01-31', 1), '2026-02-28'); as.equal(A.thai('2026-12-26'), '26 ธ.ค. 2569');
as.match(A.ics(tk, '20261226T000000Z'), /DTSTART;VALUE=DATE:20270120/);
console.log('all pass');
