// 手动登录 Trip.com 一次（或处理验证码）。开的是普通 Chrome（没有自动控制），用查价专用资料夹。
// 登录完把窗口全部关掉。脚本不碰密码。
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const chrome = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
  .filter(Boolean)
  .map((dir) => path.join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe'))
  .find((file) => fs.existsSync(file));
if (!chrome) throw new Error('找不到 Chrome');

console.log('请在浏览器里登录 Trip.com，完成后关掉窗口。');
spawn(chrome, [
  '--user-data-dir=' + path.join(__dirname, 'profile'),
  '--no-first-run',
  'https://my.trip.com/account/signin?locale=en-MY&curr=MYR',
], { stdio: 'ignore' });
