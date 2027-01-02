const fs = require('fs');
const path = require('path');
const { analyze } = require('./stats');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'docs', 'data.json'); // 公开文件：只放时间和价钱
const config = require('../config.json');

function now() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function load() {
  return fs.existsSync(DATA) ? JSON.parse(fs.readFileSync(DATA, 'utf8')).records : [];
}

function save(records) {
  const t = now();
  const out = {
    updated: records.filter((r) => !r.manual).at(-1)?.t || t, // 最后一次自动查价的时间
    buyBy: config.buyBy,
    trip: { depart: config.depart, return: config.return, flightOut: config.flightOut, flightBack: config.flightBack },
    ...analyze(records.filter((r) => r.t >= config.since), config.hotels, config.buyBy, t.slice(0, 10), config.minCount,
      records.filter((r) => r.t < config.since), config.priorOffset),
    priorOffset: config.priorOffset,
    records,
  };
  fs.mkdirSync(path.dirname(DATA), { recursive: true });
  fs.writeFileSync(DATA, JSON.stringify(out));
  return out;
}

module.exports = { ROOT, DATA, config, now, load, save };
