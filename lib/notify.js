const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'secrets.json'); // 不上传 GitHub

async function notify(text) {
  if (!fs.existsSync(FILE)) { console.log('[没有 secrets.json，Telegram 略过]\n' + text); return false; }
  const { token, chatId } = JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^\uFEFF/, ''));
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) console.log('Telegram 发送失败：HTTP ' + res.status);
    return res.ok;
  } catch (e) {
    console.log('Telegram 发送失败：' + e.name); // 不打印网址，里面有 token
    return false;
  }
}

module.exports = { notify };
