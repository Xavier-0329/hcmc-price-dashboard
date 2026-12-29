// 用法：node telegram-setup.js
// 先在 Telegram 找 @BotFather 建机器人，给你的机器人发一句话，再跑这个。token 只存在本机 secrets.json。
const fs = require('fs');
const path = require('path');
const readline = require('readline/promises');
const { notify } = require('./lib/notify');

(async () => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const token = (await rl.question('贴上 bot token：')).trim();
  rl.close();
  const res = await (await fetch(`https://api.telegram.org/bot${token}/getUpdates`)).json();
  const chat = res.ok && res.result.map((u) => u.message && u.message.chat).filter(Boolean).pop();
  if (!chat) return console.log('找不到对话。请先给机器人发一句话，再跑一次。');
  fs.writeFileSync(path.join(__dirname, 'secrets.json'), JSON.stringify({ token, chatId: chat.id }));
  console.log((await notify('查价机器人连接成功')) ? '成功，去看 Telegram。' : '发送失败。');
})();
