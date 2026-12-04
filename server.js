const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const RECEIVER = process.env.RECEIVER_ADDRESS || 'UQBrvEzm39MDWjDLO0vPvggq-pLLEGw454V0UzIDjbJmMfVQ';
const ORIGIN = process.env.ALLOWED_ORIGIN || 'https://egg631990-arch.github.io';
const API_KEY = process.env.TONCENTER_API_KEY || '';
const RATE = Number(process.env.RATE || 1);
const DB_FILE = path.join(__dirname, 'db.json');

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN is not set');
  process.exit(1);
}

let db = { balances: {}, processed: [], deposits: [] };

try {
  db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
} catch (e) {
  db = { balances: {}, processed: [], deposits: [] };
}

db.deposits = db.deposits || [];

const processed = new Set(db.processed);

const saveDb = () => {
  db.processed = Array.from(processed);
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
};

const verifyInitData = (initData) => {
  if (!initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const dataCheckString = Array.from(params.entries())
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const calculated = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex');
  const a = Buffer.from(calculated);
  const b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const authDate = Number(params.get('auth_date'));
  if (!authDate || Date.now() / 1000 - authDate > 86400) return null;
  try {
    const user = JSON.parse(params.get('user'));
    return String(user.id);
  } catch (e) {
    return null;
  }
};

const checkDeposits = async () => {
  try {
    const url = `https://toncenter.com/api/v2/getTransactions?address=${encodeURIComponent(RECEIVER)}&limit=50`;
    const res = await fetch(url, { headers: API_KEY ? { 'X-API-Key': API_KEY } : {} });
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.result)) return;
    let changed = false;
    for (const tx of data.result.slice().reverse()) {
      const hash = tx.transaction_id && tx.transaction_id.hash;
      if (!hash || processed.has(hash)) continue;
      const msg = tx.in_msg;
      processed.add(hash);
      changed = true;
      if (!msg || !msg.source) continue;
      const comment = msg.message || (msg.msg_data && msg.msg_data.text ? Buffer.from(msg.msg_data.text, 'base64').toString('utf8') : '');
      const match = /^topup:(\d+)(?::([A-Za-z0-9]+))?$/.exec(comment.trim());
      const value = Number(msg.value);
      if (!match || !(value > 0)) continue;
      const id = match[1];
      db.balances[id] = (db.balances[id] || 0) + value * RATE;
      db.deposits.push({ depositId: match[2] || null, user: id, amount: value / 1e9, hash, time: new Date().toISOString() });
    }
    if (changed) saveDb();
  } catch (e) {
    return;
  }
};

const send = (res, status, body) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Headers': 'X-Telegram-Init-Data, Content-Type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Vary': 'Origin'
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (req.method === 'OPTIONS') {
    send(res, 204);
    return;
  }
  if (req.method === 'GET' && pathname === '/api/balance') {
    const id = verifyInitData(req.headers['x-telegram-init-data']);
    if (!id) {
      send(res, 401, { error: 'unauthorized' });
      return;
    }
    send(res, 200, { balance: (db.balances[id] || 0) / 1e9 });
    return;
  }
  send(res, 404, { error: 'not found' });
});

server.listen(PORT, () => {
  console.log(`Server started on ${PORT}`);
});

checkDeposits();
setInterval(checkDeposits, 10000);
