// 只跑一次：把旧 price-log.csv 里胡志明三间酒店的 Trip.com 配套实价导入看板
const fs = require('fs');
const path = require('path');
const { ROOT, config, load, save } = require('./lib/store');

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift().map((h) => h.replace(/^\uFEFF/, ''));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
}

const KIND = { package: 'package', flight_only: 'flight', hotel_only: 'hotel' };
const SITES = { 'trip.com': 'trip', traveloka: 'traveloka', agoda: 'agoda' };

const old = parseCsv(fs.readFileSync(path.join(ROOT, 'price-log.csv'), 'utf8'))
  .filter((r) => r.city === 'HCMC' && KIND[r.option] && SITES[r.source] && /^bookable/.test(r.note))
  .map((r) => {
    const kind = KIND[r.option];
    const h = config.hotels.find((x) => x.history === r.hotel);
    if (kind !== 'flight' && !h) return null;
    const rec = { t: r.checked_at_myt, kind, site: SITES[r.source], hotel: h ? h.key : null, price: Number(r.price_per_person_rm) };
    // 旧记录里订得到的机票价都是含托运的 AirAsia 去 20kg／Batik 回 15kg
    if (kind !== 'hotel') rec.bag = '20+15kg';
    return rec;
  })
  .filter(Boolean);

const id = (r) => [r.t, r.kind, r.site, r.hotel].join('|');
const seen = new Set(old.map(id));
const out = save([...old, ...load().filter((r) => !seen.has(id(r)))].sort((a, b) => a.t.localeCompare(b.t)));
console.log(`导入 ${old.length} 笔`);
console.table(out.hotels);
