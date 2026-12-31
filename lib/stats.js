const { combine } = require('./combine');

// 入手价 =（所有记录的第 25 百分位 + 最近 5 次的中位数）÷ 2
function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  const k = (s.length - 1) * p;
  const i = Math.floor(k);
  return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (k - i);
}

function target(prices) {
  if (!prices.length) return null;
  return Math.round((percentile(prices, 0.25) + percentile(prices.slice(-5), 0.5)) / 2);
}

// 每次查价先拼出每间酒店最便宜的买法（combine），再用那条价格线算入手价
function analyze(records, hotels, buyBy, today, minCount = 1) {
  const runs = combine(records, hotels);
  const list = hotels.map((h) => {
    const mine = runs.filter((r) => r.best[h.key]);
    const prices = mine.filter((r) => r.best[h.key].price != null).map((r) => r.best[h.key].price);
    const last = mine.length ? mine[mine.length - 1].best[h.key] : {};
    const price = last.price ?? null;
    const tg = target(prices);
    return {
      key: h.key, name: h.name, price, how: last.how || null, bag: last.bag || null, target: tg,
      low: prices.length ? Math.min(...prices) : null,
      high: prices.length ? Math.max(...prices) : null,
      count: prices.length,
      go: price != null && prices.length >= minCount && price <= tg,
      wait: Math.max(0, minCount - prices.length),
    };
  });
  const deadline = today >= buyBy;
  return { hotels: list, deadline, go: deadline || list.some((h) => h.go), runs };
}

module.exports = { percentile, target, analyze };
