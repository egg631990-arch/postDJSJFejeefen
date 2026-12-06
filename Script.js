const tg = window.Telegram && window.Telegram.WebApp;
const avatar = document.querySelector('.avatar');

const stopSkeleton = () => avatar.classList.remove('skeleton');

if (tg) {
  tg.ready();
  tg.expand();
  const user = tg.initDataUnsafe && tg.initDataUnsafe.user;
  if (user && user.photo_url) {
    const img = new Image();
    img.onload = () => {
      avatar.style.backgroundImage = `url("${user.photo_url}")`;
      stopSkeleton();
    };
    img.onerror = stopSkeleton;
    img.src = user.photo_url;
  } else {
    stopSkeleton();
  }
} else {
  stopSkeleton();
}

const view = document.getElementById('view');
const nav = document.getElementById('nav');
const tabs = Array.from(nav.querySelectorAll('.nav-tab'));
const grid = view.querySelector('.grid');

if (grid) {
  const cards = Array.from(grid.children);
  for (let i = cards.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[k]] = [cards[k], cards[i]];
  }
  cards.forEach((card) => grid.appendChild(card));
}

const cache = { market: view.innerHTML };

const initCards = () => {
  view.querySelectorAll('.card.loading').forEach((card) => {
    const img = card.querySelector('img');
    const done = () => card.classList.remove('loading');
    if (img.complete && img.naturalWidth) {
      done();
    } else {
      img.addEventListener('load', done);
      img.addEventListener('error', done);
    }
  });
};
let current = 'market';
let token = 0;

const loadPage = async (name) => {
  if (cache[name] === undefined) {
    try {
      const res = await fetch(`${name}.html`);
      cache[name] = res.ok ? await res.text() : '';
    } catch (e) {
      cache[name] = '';
    }
  }
  return cache[name];
};

const openPage = async (name) => {
  if (name === current) return;
  current = name;
  const id = ++token;
  const index = tabs.findIndex((t) => t.dataset.page === name);
  nav.style.setProperty('--i', index);
  tabs.forEach((t) => t.classList.toggle('active', t.dataset.page === name));
  view.classList.add('hide');
  const [html] = await Promise.all([loadPage(name), new Promise((r) => setTimeout(r, 180))]);
  if (id !== token) return;
  view.innerHTML = html;
  initCards();
  view.classList.remove('hide');
};

tabs.forEach((t) => t.addEventListener('click', () => openPage(t.dataset.page)));

initCards();

let lastY = Math.max(0, window.scrollY);
document.body.classList.toggle('at-top', lastY < 10);

window.addEventListener('scroll', () => {
  const y = Math.max(0, window.scrollY);
  document.body.classList.toggle('at-top', y < 10);
  const delta = y - lastY;
  if (Math.abs(delta) < 6) return;
  document.body.classList.toggle('nav-hidden', delta > 0 && y > 60);
  lastY = y;
}, { passive: true });

document.getElementById('scrollTop').addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

view.addEventListener('click', (e) => {
  const sort = e.target.closest('.sort');
  if (!sort) return;
  sort.classList.toggle('desc');
  sort.querySelector('.filter-text').textContent = sort.classList.contains('desc') ? 'Дорогие' : 'Дешевые';
});


const sheet = document.getElementById('sheet');
const sheetBackdrop = document.getElementById('sheetBackdrop');
const sheetBody = document.getElementById('sheetBody');
const openSheet = () => {
  refreshBalance();
  sheet.classList.add('open');
  sheetBackdrop.classList.add('open');
};

const closeSheet = () => {
  document.getElementById('walletCard').classList.remove('paying', 'drawing');
  sheet.classList.remove('open');
  sheetBackdrop.classList.remove('open');
};

document.querySelector('.balance').addEventListener('click', openSheet);
sheetBackdrop.addEventListener('click', closeSheet);

const handle = document.getElementById('sheetClose');
let startY = 0;
let dragY = 0;
let dragging = false;

handle.addEventListener('pointerdown', (e) => {
  dragging = true;
  startY = e.clientY;
  dragY = 0;
  handle.setPointerCapture(e.pointerId);
  sheet.classList.add('dragging');
  sheetBackdrop.classList.add('dragging');
});

handle.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  dragY = Math.max(0, e.clientY - startY);
  sheet.style.transform = `translateY(${dragY}px)`;
  sheetBackdrop.style.opacity = Math.max(0, 1 - dragY / sheet.offsetHeight);
});

const endDrag = () => {
  if (!dragging) return;
  dragging = false;
  const shouldClose = dragY > 100 || dragY < 6;
  sheet.classList.remove('dragging');
  sheetBackdrop.classList.remove('dragging');
  sheet.style.transform = '';
  sheetBackdrop.style.opacity = '';
  if (shouldClose) closeSheet();
};

handle.addEventListener('pointerup', endDrag);
handle.addEventListener('pointercancel', endDrag);


const RECEIVER_ADDRESS = 'UQBrvEzm39MDWjDLO0vPvggq-pLLEGw454V0UzIDjbJmMfVQ';
const API_URL = '';
const TWA_RETURN_URL = '';
const MIN_TOPUP = 0.1;
const MIN_WITHDRAW = 0.1;

const connectBox = document.getElementById('walletConnect');
const walletCard = document.getElementById('walletCard');
const walletAddress = document.getElementById('walletAddress');
const walletBalance = document.getElementById('walletBalance');
const topupAmount = document.getElementById('topupAmount');
const withdrawAmount = document.getElementById('withdrawAmount');
const topupStatus = document.getElementById('topupStatus');

const crc16 = (bytes) => {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc;
};

const toFriendly = (raw, testOnly) => {
  const [workchain, hex] = raw.split(':');
  const bytes = new Uint8Array(36);
  bytes[0] = testOnly ? 0xd1 : 0x51;
  bytes[1] = parseInt(workchain, 10) & 0xff;
  for (let i = 0; i < 32; i++) {
    bytes[2 + i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  const crc = crc16(bytes.subarray(0, 34));
  bytes[34] = crc >> 8;
  bytes[35] = crc & 0xff;
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_');
};

const shorten = (address) => `${address.slice(0, 4)}...${address.slice(-4)}`;

const commentPayload = (text) => {
  const body = new TextEncoder().encode(text);
  const data = new Uint8Array(4 + body.length);
  data.set(body, 4);
  const cell = [0, data.length * 2, ...data];
  const bytes = [0xb5, 0xee, 0x9c, 0x72, 0x01, 0x01, 0x01, 0x01, 0x00, cell.length, 0x00, ...cell];
  return btoa(String.fromCharCode(...bytes));
};

const setStatus = (text) => {
  topupStatus.textContent = text;
};

let currentBalance = 0;

const setBalance = (value) => {
  currentBalance = Number(value) || 0;
  const text = String(parseFloat(currentBalance.toFixed(4)));
  walletBalance.textContent = text;
  document.querySelector('.balance-text').textContent = `${text} GRAM`;
};

const decodeComment = (msg) => {
  if (msg.message) return msg.message;
  if (msg.msg_data && msg.msg_data.text) {
    try {
      const raw = atob(msg.msg_data.text);
      return new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
    } catch (e) {
      return '';
    }
  }
  return '';
};

const fetchChainBalance = async (userId) => {
  let total = 0;
  let lt = '';
  let hash = '';
  const seen = new Set();
  for (let page = 0; page < 10; page++) {
    const query = `address=${encodeURIComponent(RECEIVER_ADDRESS)}&limit=100${lt ? `&lt=${lt}&hash=${encodeURIComponent(hash)}` : ''}`;
    const res = await fetch(`https://toncenter.com/api/v2/getTransactions?${query}`);
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.result)) return null;
    let added = 0;
    for (const tx of data.result) {
      const id = tx.transaction_id.hash;
      if (seen.has(id)) continue;
      seen.add(id);
      added++;
      const msg = tx.in_msg;
      if (!msg || !msg.source) continue;
      const match = /^topup:(\d+)(?::[A-Za-z0-9]+)?$/.exec(decodeComment(msg).trim());
      if (match && match[1] === String(userId)) total += Number(msg.value) || 0;
    }
    if (data.result.length < 100 || added === 0) break;
    const last = data.result[data.result.length - 1].transaction_id;
    lt = last.lt;
    hash = last.hash;
    await new Promise((r) => setTimeout(r, 1100));
  }
  return total / 1e9;
};

const refreshBalance = async () => {
  try {
    if (API_URL) {
      const res = await fetch(`${API_URL}/api/balance`, {
        headers: { 'X-Telegram-Init-Data': tg ? tg.initData : '' }
      });
      if (!res.ok) return null;
      const data = await res.json();
      setBalance(data.balance);
      return currentBalance;
    }
    const user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
    if (!user) return null;
    const value = await fetchChainBalance(user.id);
    if (value === null) return null;
    setBalance(value);
    return currentBalance;
  } catch (e) {
    return null;
  }
};

let processing = false;
let pollTimer = null;

const setProcessing = (on) => {
  processing = on;
  setStatus(on ? 'В обработке' : '');
};

const pollBalance = (before, startedAt = Date.now()) => {
  clearInterval(pollTimer);
  setProcessing(true);
  try {
    localStorage.setItem('pendingTopup', JSON.stringify({ before, startedAt }));
  } catch (e) {
    return;
  }
  pollTimer = setInterval(async () => {
    const value = await refreshBalance();
    if ((value !== null && value > before) || Date.now() - startedAt > 600000) {
      clearInterval(pollTimer);
      setProcessing(false);
      try {
        localStorage.removeItem('pendingTopup');
      } catch (e) {
        return;
      }
    }
  }, 5000);
};

const shake = (selector = '.slot-left') => {
  const el = document.querySelector(selector);
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
  if (tg && tg.HapticFeedback) {
    tg.HapticFeedback.notificationOccurred('error');
  } else if (navigator.vibrate) {
    navigator.vibrate(120);
  }
};

const render = (wallet) => {
  connectBox.hidden = !!wallet;
  walletCard.hidden = !wallet;
  if (wallet) {
    walletAddress.textContent = shorten(toFriendly(wallet.account.address, wallet.account.chain === '-3'));
  } else {
    walletCard.classList.remove('paying', 'drawing');
    setStatus(processing ? 'В обработке' : '');
  }
};

let tonConnectUI = null;

if (window.TON_CONNECT_UI) {
  tonConnectUI = new TON_CONNECT_UI.TonConnectUI({
    manifestUrl: new URL('tonconnect-manifest.json', location.href).href,
    ...(TWA_RETURN_URL ? { actionsConfiguration: { twaReturnUrl: TWA_RETURN_URL } } : {})
  });
  tonConnectUI.onStatusChange(render);
}

render(tonConnectUI ? tonConnectUI.wallet : null);
refreshBalance();
setInterval(refreshBalance, 15000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshBalance();
});

const withdraw = () => {
  const amount = parseFloat(withdrawAmount.value);
  if (!(amount >= MIN_WITHDRAW)) {
    shake('.slot-right');
  }
};

const pay = async () => {
  if (!tonConnectUI || !tonConnectUI.wallet) return;
  if (processing) {
    shake();
    return;
  }
  if (!RECEIVER_ADDRESS) {
    setStatus('Не указан адрес получателя');
    return;
  }
  const amount = parseFloat(topupAmount.value);
  if (!(amount >= MIN_TOPUP)) {
    shake();
    return;
  }
  const user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
  const depositId = Date.now().toString(36).toUpperCase().slice(-5) + Math.random().toString(36).slice(2, 5).toUpperCase();
  try {
    await tonConnectUI.sendTransaction({
      validUntil: Math.floor(Date.now() / 1000) + 600,
      messages: [
        {
          address: RECEIVER_ADDRESS,
          amount: String(Math.round(amount * 1e9)),
          payload: commentPayload(`topup:${user ? user.id : 0}:${depositId}`)
        }
      ]
    });
    topupAmount.value = '';
    walletCard.classList.remove('paying');
    pollBalance(currentBalance);
  } catch (e) {
    setStatus('Платёж отменён');
  }
};

sheetBody.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]');
  if (action) {
    const name = action.dataset.action;
    if (name === 'connect' && tonConnectUI) tonConnectUI.openModal();
    if (name === 'disconnect' && tonConnectUI) tonConnectUI.disconnect();
    if (name === 'open-topup') {
      if (processing) {
        shake();
        return;
      }
      walletCard.classList.add('paying');
      setTimeout(() => topupAmount.focus(), 400);
    }
    if (name === 'open-withdraw') {
      walletCard.classList.add('drawing');
      setTimeout(() => withdrawAmount.focus(), 400);
    }
    if (name === 'confirm-topup') pay();
    if (name === 'confirm-withdraw') withdraw();
    return;
  }
  const goto = e.target.closest('[data-goto]');
  if (goto) {
    closeSheet();
    openPage(goto.dataset.goto);
  }
});

topupAmount.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') pay();
});

withdrawAmount.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') withdraw();
});

try {
  const pending = JSON.parse(localStorage.getItem('pendingTopup'));
  if (pending && Date.now() - pending.startedAt < 600000) {
    pollBalance(pending.before, pending.startedAt);
  }
} catch (e) {
  localStorage.removeItem('pendingTopup');
}
