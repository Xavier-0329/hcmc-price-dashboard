// Agoda 单订酒店：房型页只有税前价，所以点到订房资料页读含税总价。不填任何资料、不往下点。
const config = require('../config.json');
const { money, retry, Fail, Stop } = require('./trip');

const NIGHTS = Math.round((Date.parse(config.return) - Date.parse(config.depart)) / 864e5);

async function guard(page) {
  if (/captcha|challenge/i.test(page.url())) throw new Stop('遇到验证码');
  for (const frame of page.frames()) {
    const text = await frame.locator('body').innerText({ timeout: 2000 }).catch(() => '');
    if (/access is temporarily restricted|verify (that )?you('re| are) (a )?human|slide to (verify|complete)|complete the security check/i.test(text)) throw new Stop('遇到验证码');
  }
}

const closeAd = (page) => page.evaluate(() => document.querySelector('#cusco-popup-container')?.remove()).catch(() => {});

async function hotelOnce(page, h) {
  const q = new URLSearchParams({
    checkIn: config.depart, los: NIGHTS, rooms: 1, adults: 2, children: 0, currencyCode: 'MYR', priceCur: 'MYR', locale: 'en-us',
  });
  await page.goto(`https://www.agoda.com/${h.agodaSlug}/hotel/ho-chi-minh-city-vn.html?${q}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(8000);
  await guard(page);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 900); await page.waitForTimeout(900); }
  await closeAd(page);
  const button = page.locator(`button[aria-label="Book ${h.agodaRoom} Offer 1"]`);
  const opened = page.waitForEvent('popup', { timeout: 15000 }).catch(() => null);
  await button.click({ timeout: 20000 }).catch(() => { throw new Fail('指定房型订不到'); });
  const booking = (await opened) || page;
  try {
    await booking.getByText('Taxes and fees').first().waitFor({ timeout: 45000 }).catch(async () => {
      await guard(booking);
      throw new Fail('订房页打不开');
    });
    await booking.waitForTimeout(3000);
    const text = await booking.locator('body').innerText();
    if (!text.toLowerCase().includes(h.name.toLowerCase())) throw new Fail('订房页酒店不对');
    if (!text.includes(`1 room x ${NIGHTS} nights`)) throw new Fail('订房页晚数不对');
    const total = text.match(/\n\s*Price\s*\n\s*RM\s*([\d,]+(?:\.\d+)?)/);
    if (!total) throw new Fail('读不到含税总价');
    return { price: money(total[1]) };
  } finally {
    if (booking !== page) await booking.close().catch(() => {});
  }
}

module.exports = { readHotel: (page, h) => retry(() => hotelOnce(page, h)) };
