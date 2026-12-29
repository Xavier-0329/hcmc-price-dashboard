// 查价 → 记录 → 更新看板 → Telegram → 推上 GitHub。任务计划每天跑 3 次。
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ROOT, config, now, load, save } = require('./lib/store');
const trip = require('./lib/trip');
const agoda = require('./lib/agoda');
const { SITE } = require('./lib/combine');
const { Fail, Stop } = trip;
const { notify } = require('./lib/notify');

const LOGS = path.join(ROOT, 'logs');
fs.mkdirSync(LOGS, { recursive: true });
const log = (msg) => { console.log(msg); fs.appendFileSync(path.join(LOGS, 'check.log'), `${now()} ${msg}\n`); };

const KIND = { package: '配套', flight: '机票', hotel: '酒店' };
const PARALLEL = 3; // 同时开几个分页

// 这次要查的每一项
const TASKS = [
  { kind: 'flight', site: 'trip', hotel: null, read: (p) => trip.readFlight(p) },
  ...config.hotels.map((h) => ({ kind: 'package', site: 'trip', hotel: h.key, read: (p) => trip.readPackage(p, h) })),
  ...config.hotels.map((h) => ({ kind: 'hotel', site: 'trip', hotel: h.key, read: (p) => trip.readHotel(p, h) })),
  ...config.hotels.map((h) => ({ kind: 'hotel', site: 'agoda', hotel: h.key, read: (p) => agoda.readHotel(p, h) })),
];
const label = (r) => `${SITE[r.site]} ${KIND[r.kind]}${r.hotel ? ' ' + config.hotels.find((h) => h.key === r.hotel).name : ''}`;

function message(data, results) {
  // 只报这次查到的价钱
  const run = data.runs[data.runs.length - 1];
  const lines = data.hotels.map((h) => {
    const best = run && run.best[h.key];
    if (!best || best.price == null) return `${h.name}：查不到`;
    return `${h.name}：RM${best.price}（${best.how}${best.bag ? '，托运 ' + best.bag : ''}；入手价 ${h.target}${h.go ? '，到价' : ''}）`;
  });
  const failed = results.filter((r) => r.price == null);
  if (failed.length) lines.push('查不到的项目：' + failed.map((r) => `${label(r)}（${r.reason}）`).join('、'));
  const fresh = run && Object.values(run.best).some((b) => b.price != null);
  return [data.go && fresh ? '是时候了' : null, `胡志明机+酒+托运 每人价 ${data.updated}`, ...lines].filter(Boolean).join('\n');
}

function publish() {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' });
  let remote = '';
  try { remote = git('remote').trim(); } catch { return; } // 还没建 repo
  if (!remote) return;
  git('add', 'docs/data.json');
  try { git('diff', '--cached', '--quiet'); } catch { git('commit', '-m', 'data: update prices'); }
  git('push');
}

async function main() {
  const ctx = await chromium.launchPersistentContext(path.join(ROOT, 'profile'), {
    channel: 'chrome', headless: false, viewport: { width: 1360, height: 900 },
  });
  const t = now();
  let stop = null;
  const results = [];
  const queue = [...TASKS];
  async function worker() {
    while (queue.length && !stop) {
      const { read, ...task } = queue.shift();
      let page;
      try {
        page = await ctx.newPage();
        results.push({ t, ...task, ...(await read(page)) });
        log(`${label(task)} ${results[results.length - 1].price}`);
      } catch (e) {
        if (e instanceof Stop) stop = stop || e.reason;
        const reason = stop || (e instanceof Fail ? e.reason : '页面出错');
        log(`${label(task)} 失败：${reason} ${e instanceof Fail ? '' : e.message.split('\n')[0]}`);
        if (page) await page.screenshot({ path: path.join(LOGS, `fail-${task.site}-${task.kind}-${task.hotel || 'all'}.png`) }).catch(() => {});
        results.push({ t, ...task, price: null, reason });
        if (e instanceof Stop) await ctx.close().catch(() => {}); // 停下，不绕过
      }
      if (page) await page.close().catch(() => {});
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  await ctx.close().catch(() => {});

  const data = save([...load(), ...results]);
  let text = message(data, results);
  if (stop) text = `⚠️ ${stop}，已停下。请在电脑跑 node login.js 处理。\n${text}`;
  try { publish(); } catch (e) { log('推上 GitHub 失败 ' + e.message.split('\n')[0]); text += '\n看板没有推上 GitHub'; }
  log(text.replace(/\n/g, ' | '));
  await notify(text);
}

main().catch(async (e) => {
  log('整次失败 ' + e.message.split('\n')[0]);
  await notify('⚠️ 查价脚本这次跑不起来，看 logs/check.log（浏览器资料夹可能正被占用）');
  process.exitCode = 1;
});
