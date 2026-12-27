const M = require('../merge.js'), as = require('assert'), c = o => JSON.parse(JSON.stringify(o));
const B = { id: 'x', code: 'AD-001', wt: '60', at: '1', labs: { hb: '12', plt: '250000' }, visits: [{ _id: 'a', date: '2026-01-01', easi: '20' }, { _id: 'b', date: '2026-02-01', easi: '15' }] };
const go = (l, r, b = B) => { const x = c(B), y = c(B); l(x); r(y); return M.merge(b, x, y); }, no = () => { };
let m = go(x => { x.wt = '61'; x.at = '3'; }, y => { y.labs.hb = '11'; y.at = '2'; }); as.equal(m.cf.length, 0); as.equal(m.p.wt, '61'); as.equal(m.p.labs.hb, '11'); as.equal(m.p.at, '3');
m = go(x => x.visits.push({ _id: 'c', easi: '9' }), y => y.visits.push({ _id: 'd', easi: '8' })); as.equal(m.cf.length, 0); as.deepEqual(m.p.visits.map(v => v._id), ['a', 'b', 'c', 'd']);
m = go(x => x.wt = '61', y => y.wt = '62'); as.equal(m.cf.length, 1); m.cf[0].use(m.cf[0].r); as.equal(m.p.wt, '62');
m = go(x => x.visits.splice(0, 1), no); as.deepEqual(m.p.visits.map(v => v._id), ['b']);
m = go(x => x.visits.splice(0, 1), y => y.visits[0].easi = '18'); as.equal(m.p.visits.find(v => v._id === 'a').easi, '18'); // ลบชนกับแก้ เก็บฉบับที่แก้
m = go(x => delete x.wt, no); as.equal(m.p.wt, undefined); m = go(x => x.wt = 60, no); as.equal(m.cf.length, 0);
m = go(x => x.wt = '61', no, null); as.equal(m.cf.length, 1); // ไม่มีฉบับฐาน ต้องถาม ไม่เดา
m = go(x => x.visits.push({ _id: 'c' }), y => y.visits.splice(0, 1), null); as.deepEqual(m.p.visits.map(v => v._id).sort(), ['a', 'b', 'c']);
const dead = { id: 'x', deleted: '2026-03-01', at: '9', photoIds: [] };
m = M.merge(B, dead, { ...c(B), at: '5' }); as.equal(m.cf.length, 0); as(m.p.deleted); m = M.merge(B, { ...c(B), wt: '70' }, dead); as.equal(m.cf.length, 1); as.equal(m.p.wt, '70'); m.cf[0].use(m.cf[0].side.r); as(m.p.deleted);
as(M.same({ a: 1, b: '' }, { b: null, a: '1' })); as(!M.same({ a: 1 }, { a: 2 }));
const H = (ma, mi) => ({ id: 'h', dx: { major: String(ma.length), minor: String(mi.length), hr: { ma: Object.fromEntries(ma.map(k => [k, true])), mi: Object.fromEntries(mi.map(k => [k, true])) } } });
m = M.merge(H(['a'], []), H(['a', 'b'], []), H(['a', 'c', 'd'], [])); as.deepEqual(m.cf.map(x => x.path.join('.')), ['dx.hr']); m.cf[0].use(m.cf[0].r); as.equal(M.count(m.p).dx.major, '3');
console.log('all pass');
