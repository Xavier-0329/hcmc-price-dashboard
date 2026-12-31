// 把一次查价的原始价钱，拼成每间酒店「最便宜的订得到买法」（每人，含托运）
// record: {t, kind:'package'|'flight'|'hotel', site, hotel, price, bag?, reason?}
const RUN_MINUTES = 30;
const SITE = { trip: 'Trip.com', traveloka: 'Traveloka', agoda: 'Agoda' };
const time = (t) => new Date(t.replace(' ', 'T')).getTime();
const cheapest = (list) => list.reduce((a, b) => (!a || b.price < a.price ? b : a), null);

function combine(records, hotels) {
  const runs = [];
  // manual = 手动看的价，只放进组合表，不算进历史和入手价
  for (const r of records.filter((r) => !r.manual).sort((a, b) => a.t.localeCompare(b.t))) {
    let run = runs[runs.length - 1];
    if (!run || time(r.t) - time(run.t) > RUN_MINUTES * 60000) runs.push((run = { t: r.t, rows: [] }));
    run.rows.push(r);
  }
  return runs.map(({ t, rows }) => {
    const ok = rows.filter((r) => r.price != null);
    const flight = cheapest(ok.filter((r) => r.kind === 'flight'));
    const best = {};
    for (const { key } of hotels) {
      const options = [];
      const pkg = cheapest(ok.filter((r) => r.kind === 'package' && r.hotel === key));
      if (pkg) options.push({ price: pkg.price, how: `${SITE[pkg.site]} 配套`, bag: pkg.bag });
      const stay = cheapest(ok.filter((r) => r.kind === 'hotel' && r.hotel === key));
      if (flight && stay) {
        options.push({
          price: Math.round((flight.price + stay.price) * 100) / 100,
          how: `${SITE[flight.site]} 机票 + ${SITE[stay.site]} 酒店`,
          bag: flight.bag,
        });
      }
      // 这次查过这间酒店但拼不出来 = 查不到；完全没查 = 不放
      if (options.length) best[key] = cheapest(options);
      else if (rows.some((r) => r.hotel === key)) best[key] = { price: null };
    }
    return { t, best };
  });
}

module.exports = { combine, SITE };
