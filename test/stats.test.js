const test = require('node:test');
const assert = require('node:assert');
const { percentile, target, analyze } = require('../lib/stats');

test('第25百分位用线性插值', () => {
  assert.strictEqual(percentile([4, 1, 3, 2], 0.25), 1.75);
});

test('入手价 = (p25 + 最近5次中位数) / 2', () => {
  // p25=825, 最近5次=[850,900,950,1000,800] 中位数=900
  assert.strictEqual(target([850, 900, 950, 1000, 800]), 875);
  assert.strictEqual(target([]), null);
});

test('查不到的记录不算进价钱，也不当作到价', () => {
  const r = analyze(
    [{ t: '2027-01-01 09:00', hotel: 'a', price: 800, kind: 'package', site: 'trip' }, { t: '2027-01-02 09:00', hotel: 'a', price: null, kind: 'package', site: 'trip' }],
    [{ key: 'a', name: 'A' }], '2027-02-15', '2027-01-02');
  assert.strictEqual(r.hotels[0].price, null);
  assert.strictEqual(r.hotels[0].count, 1);
  assert.strictEqual(r.go, false);
});

test('过了最后期限一定提醒', () => {
  assert.strictEqual(analyze([], [{ key: 'a', name: 'A' }], '2027-02-15', '2027-02-15').go, true);
});

test('记录不够时不喊到价', () => {
  const r = analyze(
    [{ t: '2027-01-01 09:00', hotel: 'a', price: 800, kind: 'package', site: 'trip' }],
    [{ key: 'a', name: 'A' }], '2027-02-15', '2027-01-01', 12);
  assert.strictEqual(r.go, false);
  assert.strictEqual(r.hotels[0].wait, 11);
});

test('旧记录加差价后只影响入手价', () => {
  const rec = (t, price) => ({ t, hotel: 'a', price, kind: 'package', site: 'trip' });
  const r = analyze([rec('2027-01-02 09:00', 900)], [{ key: 'a', name: 'A' }], '2027-02-15', '2027-01-02', 1,
    [rec('2027-01-01 09:00', 800)], 50);
  assert.strictEqual(r.hotels[0].target, 869); // [850, 900]: p25=862.5，最近5次中位数=875，平均 868.75
  assert.strictEqual(r.hotels[0].low, 900);
  assert.strictEqual(r.hotels[0].count, 1);
  assert.strictEqual(r.go, false);
});
