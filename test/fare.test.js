const test = require('node:test');
const assert = require('node:assert');
const { cheapestFare } = require('../lib/trip');

test('只算含托运的票价，取最便宜的', () => {
  const fare = cheapestFare([
    'Total RM 1,048\nChecked baggage: Not included',
    'Total RM 1,460\nChecked baggage: 25 kg',
    'Total RM 1,295\nChecked baggage: 20 kg (departure), 15 kg (return)',
  ]);
  assert.deepStrictEqual(fare, { price: 647.5, bag: '20+15kg' });
});
test('全部不含托运 = 没有', () => assert.strictEqual(cheapestFare(['Total RM 1,048\nChecked baggage: Not included']), null));
