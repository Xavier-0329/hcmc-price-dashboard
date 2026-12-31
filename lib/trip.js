// 读一间酒店的 Trip.com 机酒配套实价。只点「选航班 / 选房」，停在订票资料页读总价，之后什么都不点。
const config = require('../config.json');

// reason 会写进公开的 data.json，所以只用固定短语
class Fail extends Error {
  constructor(reason) { super(reason); this.reason = reason; }
}
class Stop extends Fail {} // 验证码 / 要重新登录：整次停下

function listUrl(h) {
  const q = new URLSearchParams({
    adult: 2, child: 0, infants: 0, aCityCode: 'SGN', dCityCode: 'KUL', tripWay: 'round-trip', classType: 'ys',
    dDate: config.depart, rDate: config.return, hCity: 301, iDate: config.depart, oDate: config.return, room: 1,
    sourceFrom: 'IBUdefault', destinationName: h.tripName, isOversea: true, locale: 'en-MY', curr: 'MYR',
    includeBaggage: true, htlProvinceId: 0, htlDistrictId: 0, htlCountryId: 111,
    searchWord: `31~${h.tripId}*${h.tripName}`, listFilters: `31~${h.tripId}*31*${h.tripId}`,
  });
  return 'https://my.trip.com/packages/list?' + q;
}

async function guard(page) {
  for (const frame of page.frames()) {
    const url = frame.url();
    if (/captcha|verifycode|risk-?control/i.test(url)) throw new Stop('遇到验证码');
    if (/\/account\/signin/i.test(url)) throw new Stop('要重新登录');
    const text = await frame.locator('body').innerText({ timeout: 2000 }).catch(() => '');
    if (/slide to (verify|complete)|verify (that )?you('re| are) (a )?human|complete the security check|drag the slider/i.test(text)) throw new Stop('遇到验证码');
  }
}

// 等某个画面出现（可能在子框架里），回传那个框架
async function waitFrame(page, pattern, reason, ms = 45000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await guard(page);
    for (const frame of page.frames()) {
      if (await frame.getByText(pattern).first().isVisible().catch(() => false)) return frame;
    }
    await page.waitForTimeout(1000);
  }
  throw new Fail(reason);
}

// 从上往下找第一行「起飞时间 + 航空公司」都对的航班
async function pickFlight(frame, time, airline, reason, label = 'Select') {
  const buttons = frame.getByText(label, { exact: true });
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    for (let i = 0, n = await buttons.count(); i < n; i++) {
      const row = await buttons.nth(i).evaluate((el) => {
        let e = el;
        while (e && !/\d\d:\d\d[\s\S]*\d\d:\d\d/.test(e.innerText)) e = e.parentElement;
        return e ? e.innerText : '';
      }).catch(() => '');
      if ((row.match(/\d\d:\d\d/) || [])[0] === time && row.includes(airline)) return buttons.nth(i).click();
    }
    await frame.waitForTimeout(1000);
  }
  throw new Fail(reason);
}

// 选完航班会弹出票价类型，默认那个不含托运：点第一个（最便宜的）含托运的
async function pickFare(page) {
  const popup = await waitFrame(page, /Checked baggage:/, '票价类型打不开');
  await page.waitForTimeout(2000);
  await popup.getByText(/Loading the latest prices/).first().waitFor({ state: 'hidden', timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(6000);
  const card = popup.locator('.J_brandedFarePolicy').filter({ hasText: /Checked baggage:\s*\d/ }).first();
  await card.locator('[data-testid^="policy_select"]').click({ timeout: 20000 }).catch(() => { throw new Fail('没有含托运的票价'); });
  const bag = ((await card.innerText()).match(/Checked baggage:\s*(.+)/) || [])[1];
  await page.waitForTimeout(3000);
  await popup.getByText('Continue', { exact: true }).last().click({ timeout: 20000 }).catch(() => { throw new Fail('票价类型确认不了'); });
  return kg(bag);
}

// 房型名称完全一样的那张卡里的第一个 Select（即这个房型最便宜的选项）
async function pickRoom(frame, room) {
  const card = frame.locator('div')
    .filter({ has: frame.getByText(room, { exact: true }) })
    .filter({ has: frame.getByText('Room Details') })
    .filter({ has: frame.getByText('Select', { exact: true }) }).last();
  await card.getByText('Select', { exact: true }).first().click({ timeout: 20000 }).catch(() => { throw new Fail('指定房型订不到'); });
}

// 订票页文字 -> 每人价；任何一项对不上就算查不到
function parseBooking(text, h) {
  const need = (ok, reason) => { if (!ok) throw new Fail(reason); };
  need(text.includes(h.tripName) || text.toLowerCase().includes(h.tripName.toLowerCase()), '订票页酒店不对');
  need(text.includes(h.room), '订票页房型不对');
  need(text.includes(`${config.flightOut} –`) && text.includes(`${config.flightBack} –`), '订票页航班不对');
  need(/Checked\s+baggage\s*(Free|Included)/i.test(text), '订票页没有确认含托运');
  const total = text.match(/Flight \+ Hotel\s*[（(]\s*2 adults\s*[)）]\s*RM\s*([\d,]+(?:\.\d+)?)/i);
  need(total, '订票页读不到总价');
  return money(total[1]);
}

// "20 kg (departure), 15 kg (return)" -> "20+15kg"
const kg = (bag) => (bag.match(/\d+(?=\s*kg)/g) || []).join('+') + 'kg';

const money = (m) => Math.round(Number(m.replace(/,/g, '')) * 50) / 100; // 两人总价 -> 每人

// Trip.com 的航班列表偶尔载不全，查不到就整个流程再来一次
async function retry(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Stop) throw e;
    return fn();
  }
}

async function packageOnce(page, h) {
  await page.goto(listUrl(h), { waitUntil: 'domcontentloaded' });
  const list = await waitFrame(page, 'View more flights', '搜索页打不开');
  await page.waitForTimeout(3000);
  await list.getByText('View more flights').last().click();
  const out = await waitFrame(page, 'Select departure flight', '航班列表打不开');
  await page.waitForTimeout(3000);
  await pickFlight(out, config.flightOut, config.flightOutAirline, '去程航班订不到');
  const back = await waitFrame(page, 'Select return flight', '回程列表打不开');
  await page.waitForTimeout(3000);
  await pickFlight(back, config.flightBack, config.flightBackAirline, '回程航班订不到');
  const bag = await pickFare(page);
  await page.waitForTimeout(8000);
  const results = await waitFrame(page, h.tripName, '找不到这间酒店');
  await results.getByText('Select', { exact: true }).first().click({ timeout: 20000 }).catch(() => { throw new Fail('酒店订不到'); });
  const rooms = await waitFrame(page, 'Room Details', '房型列表打不开');
  await page.waitForTimeout(3000);
  await pickRoom(rooms, h.room);
  const booking = await waitFrame(page, 'Price details', '订票页打不开');
  await page.waitForTimeout(5000);
  return { price: parseBooking(await booking.locator('body').innerText(), h), bag };
}

async function flightOnce(page) {
  const q = new URLSearchParams({
    dcity: 'kul', acity: 'sgn', ddate: config.depart, rdate: config.return, triptype: 'rt', class: 'y',
    quantity: 2, locale: 'en-MY', curr: 'MYR',
  });
  await page.goto('https://my.trip.com/flights/showfarefirst?' + q, { waitUntil: 'domcontentloaded' });
  const out = await waitFrame(page, 'Departures to', '机票搜索打不开');
  await page.waitForTimeout(3000);
  await pickFlight(out, config.flightOut, config.flightOutAirline, '去程航班订不到');
  const back = await waitFrame(page, 'Returning to', '回程列表打不开');
  await page.waitForTimeout(3000);
  await pickFlight(back, config.flightBack, config.flightBackAirline, '回程航班订不到', 'View Details');
  const popup = await waitFrame(page, /Checked baggage:/, '票价类型打不开');
  // 折扣价比原价晚载入：连续两次读到一样的最低价才算数
  let last = null;
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(6000);
    const fare = cheapestFare(await popup.locator('.J_brandedFarePolicy').allInnerTexts());
    if (fare && last && fare.price === last.price) return fare; // 还在载入时读不到，继续等
    last = fare;
  }
  throw new Fail(last ? '机票价一直在跳' : '没有含托运的票价');
}

// 票价卡文字 -> 含托运里最便宜的每人价
function cheapestFare(cards) {
  return cards
    .filter((text) => /Checked baggage:\s*\d/.test(text))
    .map((text) => ({ total: text.match(/Total\s+RM\s*([\d,]+(?:\.\d+)?)/), bag: text.match(/Checked baggage:\s*(.+)/)[1] }))
    .filter((c) => c.total)
    .map((c) => ({ price: money(c.total[1]), bag: kg(c.bag) }))
    .sort((a, b) => a.price - b.price)[0] || null;
}

async function hotelOnce(page, h) {
  const q = new URLSearchParams({
    hotelId: h.tripId, checkIn: config.depart, checkOut: config.return, adult: 2, children: 0, crn: 1,
    curr: 'MYR', locale: 'en-MY',
  });
  await page.goto('https://my.trip.com/hotels/detail/?' + q, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 900); await page.waitForTimeout(700); } // 房型列表滚到才载入
  const rooms = await waitFrame(page, 'Choose your room', '酒店页打不开');
  await page.waitForTimeout(6000); // 会员折扣比房型晚一点出来
  const card = rooms.locator('div')
    .filter({ has: rooms.getByText(h.room, { exact: true }) })
    .filter({ hasText: 'Total price' })
    .filter({ hasText: '2 adults' })
    .filter({ hasNotText: 'We recommend' }).last(); // 排除「订两间房」那一栏
  const text = await card.innerText({ timeout: 10000 }).catch(() => { throw new Fail('指定房型订不到'); });
  if (/shared bathroom|no window|windowless/i.test(text)) throw new Fail('房型没窗或共用卫浴');
  const total = text.match(/Total price:\s*RM\s*([\d,]+(?:\.\d+)?)/);
  if (!total) throw new Fail('读不到酒店总价');
  return { price: money(total[1]) };
}

const readPackage = (page, h) => retry(() => packageOnce(page, h));
const readFlight = (page) => retry(() => flightOnce(page));
const readHotel = (page, h) => retry(() => hotelOnce(page, h));

module.exports = { readPackage, readFlight, readHotel, waitFrame, parseBooking, cheapestFare, listUrl, money, kg, retry, Fail, Stop };
