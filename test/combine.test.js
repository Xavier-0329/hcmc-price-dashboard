const test = require('node:test');
const assert = require('node:assert');
const { combine } = require('../lib/combine');

const hotels = [{ key: 'a' }];
const rec = (t, kind, site, price, hotel = null) => ({ t, kind, site, price, hotel });

test('分开买更便宜时选分开买（跨平台）', () => {
  const [run] = combine([
    rec('2027-01-01 09:00', 'package', 'trip', 800, 'a'),
    rec('2027-01-01 09:02', 'flight', 'traveloka', 640),
    rec('2027-01-01 09:03', 'flight', 'trip', 650),
    rec('2027-01-01 09:05', 'hotel', 'agoda', 150, 'a'),
  ], hotels);
  assert.deepStrictEqual([run.best.a.price, run.best.a.how], [790, 'Traveloka 机票 + Agoda 酒店']);
});

test('不同次查价的机票和酒店不能拼在一起', () => {
  const runs = combine([
    rec('2027-01-01 09:00', 'flight', 'trip', 100),
    rec('2027-01-01 21:00', 'hotel', 'trip', 100, 'a'),
  ], hotels);
  assert.strictEqual(runs.length, 2);
  assert.strictEqual(runs[1].best.a.price, null);
});

test('全部失败 = 查不到', () => {
  const [run] = combine([rec('2027-01-01 09:00', 'package', 'trip', null, 'a')], hotels);
  assert.strictEqual(run.best.a.price, null);
});

test('手动价不算进最便宜和入手价', () => {
  const runs = combine([
    { t: '2027-01-01 09:00', kind: 'package', site: 'trip', hotel: 'a', price: 800 },
    { t: '2027-01-01 09:05', kind: 'package', site: 'traveloka', hotel: 'a', price: 1, manual: true },
  ], [{ key: 'a' }]);
  assert.strictEqual(runs[0].best.a.price, 800);
});
