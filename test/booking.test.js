const test = require('node:test');
const assert = require('node:assert');
const { parseBooking } = require('../lib/trip');

const hotel = { tripName: 'Luckin Hotel', room: 'Standard Room with Window' };
const page = (bag) => `07:05 – 08:05 (Direct)\n16:10 – 19:10 (Direct)\nLuckin Hotel\nStandard Room with Window\nFlight + Hotel (2 adults)\nRM 1,626.00\nChecked\u00a0baggage\n${bag}\n`;

test('订票页总价换成每人价', () => assert.strictEqual(parseBooking(page('Free'), hotel), 813));
test('不含托运的价不收', () => assert.throws(() => parseBooking(page('Not included'), hotel), /含托运/));
test('房型不对不收', () => assert.throws(() => parseBooking(page('Free'), { ...hotel, room: 'Deluxe Room' }), /房型/));
