require('dotenv').config();

const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const { WebSocketServer } = require('ws');
const {
  TikTokLiveConnection,
  WebcastEvent,
  ControlEvent,
  SignConfig,
  RoomIdRouteConfig
} = require('tiktok-live-connector');

// Key EulerStream Free khong bao gom route fallback Business -> tat de khong bao nham loi 401
RoomIdRouteConfig.skipFetchRoomIdFromEulerRoute = true;

const PORT = Number(process.env.PORT) || 3000;
const SETTINGS_FILE = path.join(__dirname, 'settings.json');

// Cau hinh mac dinh cua game
const DEFAULT_SETTINGS = {
  username: process.env.TIKTOK_USERNAME || '',
  apiKey: process.env.EULER_API_KEY || '',
  allowComment: true,
  allowGift: true,
  allowFollow: false,
  triggerKeyword: '', // De trong = moi comment deu duoc len tranh
  minGiftCoins: 1,
  vipCoins: 10,
  vipInterrupt: false, // Neu bat: qua VIP ngat luot thuong dang ve de ve ngay
  numPins: 300,
  normalLines: 2200,
  priorityLines: 3200,
  vipLines: 4500,
  drawSpeed: 40, // so soi chi / giay (1 -> 2000)
  styleMode: 'auto', // 'auto' | 'classic' | 'gold' | 'color'
  soundEnabled: true,
  soundVolume: 0.45,
  voiceEnabled: true,
  voiceVolume: 0.9,
  holdFinishedSec: 4.5,
  autoDemoWhenIdle: false
};

let settings = loadSettings();

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const saved = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      const merged = { ...DEFAULT_SETTINGS, ...saved };
      if (!merged.apiKey && process.env.EULER_API_KEY) {
        merged.apiKey = process.env.EULER_API_KEY;
      }
      return merged;
    }
  } catch (err) {
    console.warn('Khong doc duoc settings.json, dung mac dinh:', err.message);
  }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings() {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
  } catch (err) {
    console.warn('Khong luu duoc settings.json:', err.message);
  }
}

// Trang thai he thong
let tiktokConnection = null;
let liveStatus = {
  connected: false,
  connecting: false,
  username: settings.username || '',
  roomId: '',
  viewerCount: 0,
  error: '',
  apiKeySet: Boolean(settings.apiKey)
};

let queue = [];
let currentJob = null;
let recentGallery = [];
let logs = [];
let jobSeq = 1;
let demoIndex = 0;

// Cac mau demo SVG sac net (CO WIDTH/HEIGHT 220x220 DE KHONG BI CAT LECH HINH)
function makeDemoAvatarSvg(variant) {
  const svgs = [
    // 1. Chan dung kinh mat phong cach pop-art (can giua 100% full vong tron)
    `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
      <rect width="220" height="220" fill="#ffffff"/>
      <circle cx="110" cy="110" r="96" fill="#f1f5f9"/>
      <path d="M44 96 C46 32, 174 32, 176 96 C164 62, 140 54, 110 56 C80 54, 56 62, 44 96 Z" fill="#111111"/>
      <ellipse cx="110" cy="118" rx="54" ry="62" fill="#e2e8f0" stroke="#111111" stroke-width="7"/>
      <rect x="62" y="94" width="40" height="26" rx="8" fill="#111111"/>
      <rect x="118" y="94" width="40" height="26" rx="8" fill="#111111"/>
      <line x1="102" y1="106" x2="118" y2="106" stroke="#111111" stroke-width="6"/>
      <path d="M107 124 L110 138 L116 135" fill="none" stroke="#111111" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M86 150 Q110 170 134 150" fill="none" stroke="#111111" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M46 208 Q110 172 174 208 Z" fill="#111111"/>
    </svg>`,
    // 2. Meo cute can giua
    `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
      <rect width="220" height="220" fill="#ffffff"/>
      <polygon points="46,102 60,34 102,74" fill="#111111"/>
      <polygon points="174,102 160,34 118,74" fill="#111111"/>
      <circle cx="110" cy="122" r="64" fill="#e2e8f0" stroke="#111111" stroke-width="8"/>
      <circle cx="84" cy="112" r="13" fill="#111111"/>
      <circle cx="136" cy="112" r="13" fill="#111111"/>
      <circle cx="80" cy="108" r="3.8" fill="#ffffff"/>
      <circle cx="132" cy="108" r="3.8" fill="#ffffff"/>
      <polygon points="102,130 118,130 110,141" fill="#111111"/>
      <path d="M88 149 Q110 164 132 149" fill="none" stroke="#111111" stroke-width="5.5" stroke-linecap="round"/>
      <line x1="30" y1="126" x2="68" y2="132" stroke="#111111" stroke-width="4.5"/>
      <line x1="30" y1="142" x2="68" y2="140" stroke="#111111" stroke-width="4.5"/>
      <line x1="190" y1="126" x2="152" y2="132" stroke="#111111" stroke-width="4.5"/>
      <line x1="190" y1="142" x2="152" y2="140" stroke="#111111" stroke-width="4.5"/>
    </svg>`,
    // 3. Trai tim nghe thuat can giua
    `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
      <rect width="220" height="220" fill="#ffffff"/>
      <path d="M110 186 C110 186 30 134 30 80 C30 48 56 30 82 30 C98 30 106 40 110 52 C114 40 122 30 138 30 C164 30 190 48 190 80 C190 134 110 186 110 186 Z" fill="#111111"/>
      <path d="M110 162 C110 162 56 122 56 82 C56 64 70 52 84 52 C96 52 104 60 110 70 C116 60 124 52 136 52 C150 52 164 64 164 82 C164 122 110 162 110 162 Z" fill="#f8fafc"/>
      <circle cx="110" cy="102" r="24" fill="#111111"/>
    </svg>`,
    // 4. Vuong mien VIP can giua
    `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
      <rect width="220" height="220" fill="#ffffff"/>
      <polygon points="34,154 26,72 78,108 110,44 142,108 194,72 186,154" fill="#111111"/>
      <rect x="34" y="162" width="152" height="20" rx="6" fill="#111111"/>
      <circle cx="110" cy="118" r="14" fill="#ffffff"/>
      <circle cx="70" cy="130" r="9" fill="#ffffff"/>
      <circle cx="150" cy="130" r="9" fill="#ffffff"/>
    </svg>`
  ];
  const svg = svgs[variant % svgs.length];
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

// === EXPRESS + HTTP SERVER ===
const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Proxy tai anh avatar TikTok (giai quyet 100% loi CORS tren HTML5 Canvas)
app.get('/api/avatar-proxy', async (req, res) => {
  const targetUrl = req.query.url;
  if (!targetUrl || typeof targetUrl !== 'string' || !/^https?:\/\//i.test(targetUrl)) {
    return res.status(400).send('Invalid URL');
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Referer: 'https://www.tiktok.com/'
      }
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return res.status(502).send('Failed to fetch avatar');
    }

    const contentType = response.headers.get('content-type') || 'image/jpeg';
    const arrayBuffer = await response.arrayBuffer();
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    res.status(502).send('Avatar proxy error');
  }
});

// Proxy giong doc Tieng Viet (Google TTS -> audio/mpeg) de phat muot tren ca OBS / TikTok LIVE Studio
app.get('/api/tts', async (req, res) => {
  const text = String(req.query.text || '').trim().slice(0, 180);
  if (!text) return res.status(400).send('Missing text');

  try {
    const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=${encodeURIComponent(text)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const response = await fetch(ttsUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Referer: 'https://translate.google.com/'
      }
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return res.status(502).send('TTS upstream error');
    }

    const buf = Buffer.from(await response.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  } catch (err) {
    res.status(502).send('TTS proxy error');
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

function broadcast(payload) {
  const raw = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(raw);
    }
  });
}

function addLog(level, text) {
  const now = new Date();
  const time = now.toTimeString().slice(0, 8);
  const entry = { time, level, text };
  logs.unshift(entry);
  if (logs.length > 80) logs.pop();
  console.log(`[${time}] [${level.toUpperCase()}] ${text}`);
  broadcast({ type: 'log', entry });
}

// === QUAN LY HANG DOI THONG MINH (VIP -> UU TIEN -> THUONG) ===
const TIER_WEIGHT = { vip: 3, priority: 2, normal: 1 };

function enqueueJob(jobInput) {
  const job = {
    id: `job_${Date.now()}_${jobSeq++}`,
    uniqueId: jobInput.uniqueId || 'viewer',
    nickname: jobInput.nickname || jobInput.uniqueId || 'Khán giả',
    avatarUrl: jobInput.avatarUrl || '',
    triggerType: jobInput.triggerType || 'comment',
    triggerText: jobInput.triggerText || '',
    giftName: jobInput.giftName || '',
    giftCoins: Number(jobInput.giftCoins) || 0,
    tier: jobInput.tier || 'normal',
    styleOverride: jobInput.styleOverride || 'auto',
    createdAt: Date.now()
  };

  // Neu user da co trong hang doi: nang cap tier neu qua cao hon, khong spam trung
  const existingIdx = queue.findIndex(
    (item) => item.uniqueId === job.uniqueId && !job.uniqueId.startsWith('demo_') && !job.uniqueId.startsWith('custom_')
  );

  if (existingIdx !== -1) {
    const existing = queue[existingIdx];
    if (TIER_WEIGHT[job.tier] > TIER_WEIGHT[existing.tier]) {
      queue.splice(existingIdx, 1);
    } else {
      return; // Da xep hang roi, bo qua tranh spam
    }
  }

  // Chen vao dung vi tri theo muc uu tien (VIP truoc -> Priority -> Normal)
  if (job.tier === 'normal') {
    if (queue.length >= 60) return; // Gioi han hang doi tranh qua tai
    queue.push(job);
  } else {
    let insertAt = queue.length;
    for (let i = 0; i < queue.length; i++) {
      if (TIER_WEIGHT[job.tier] > TIER_WEIGHT[queue[i].tier]) {
        insertAt = i;
        break;
      }
    }
    queue.splice(insertAt, 0, job);
  }

  // Neu bat che do VIP cat ngang luot thuong dang ve
  if (job.tier === 'vip' && settings.vipInterrupt && currentJob && currentJob.tier === 'normal') {
    addLog('vip', `👑 ${job.nickname} chen hàng VIP ngay lập tức!`);
    currentJob = null;
    broadcast({ type: 'queue_update', queue, current: currentJob });
    dispatchNextJob();
    return;
  }

  broadcast({ type: 'queue_update', queue, current: currentJob });
  if (!currentJob) {
    dispatchNextJob();
  }
}

function dispatchNextJob() {
  if (currentJob) return;

  if (queue.length > 0) {
    currentJob = queue.shift();
    broadcast({ type: 'queue_update', queue, current: currentJob });
    broadcast({ type: 'start_job', job: currentJob });
    return;
  }

  // Neu hang doi trong va bat tu dong demo
  if (settings.autoDemoWhenIdle) {
    const demoNames = ['Nghệ Sĩ Đan Dây', 'Mèo May Mắn', 'Trái Tim TikTok', 'Vương Miện VIP'];
    const idx = demoIndex++;
    currentJob = {
      id: `demo_${Date.now()}_${jobSeq++}`,
      uniqueId: `demo_${idx}`,
      nickname: `${demoNames[idx % demoNames.length]} (Demo)`,
      avatarUrl: makeDemoAvatarSvg(idx),
      triggerType: 'demo',
      triggerText: 'Chế độ tự vẽ khi chờ khán giả comment...',
      tier: idx % 4 === 3 ? 'vip' : 'normal',
      styleOverride: 'auto'
    };
    broadcast({ type: 'queue_update', queue, current: currentJob });
    broadcast({ type: 'start_job', job: currentJob });
  }
}

// === TRICH XUAT DU LIEU NGUOI DUNG TU TIKTOK LIVE CONNECTOR v2.6 (PROTOBUF GOC) ===
function pickAvatarUrl(imgModel) {
  if (!imgModel) return '';
  if (Array.isArray(imgModel.urlList) && imgModel.urlList.length > 0) return imgModel.urlList[0];
  if (Array.isArray(imgModel.url) && imgModel.url.length > 0) return imgModel.url[0];
  return '';
}

function extractUserInfo(data) {
  const u = (data && data.user) || data || {};
  const uniqueId = u.displayId || u.uniqueId || data.uniqueId || u.id || data.userId || 'tiktok_user';
  const nickname = u.nickname || data.nickname || uniqueId;

  // Uu tien anh net trung binh/lon de dan day khuon mat cuc ky sac net, fallback ve thumb/jpg
  const avatarUrl =
    pickAvatarUrl(u.avatarMedium) ||
    pickAvatarUrl(u.avatarLarge) ||
    pickAvatarUrl(u.avatarThumb) ||
    pickAvatarUrl(u.avatarJpg) ||
    pickAvatarUrl(u.profilePicture) ||
    (typeof data.profilePictureUrl === 'string' ? data.profilePictureUrl : '') ||
    (typeof u.profilePictureUrl === 'string' ? u.profilePictureUrl : '');

  return { uniqueId: String(uniqueId), nickname: String(nickname), avatarUrl };
}

function extractGiftInfo(data) {
  // v2.6.0 dua thong tin qua trong data.gift (protobuf) va data.extendedGiftInfo (neu fetch duoc)
  const g = data.gift || data.giftDetails || {};
  const ext = data.extendedGiftInfo || {};
  const giftName = g.name || g.giftName || ext.name || data.giftName || `Quà #${data.giftId || ''}`;
  const diamondPerUnit =
    Number(g.diamondCount ?? g.diamond_count ?? ext.diamond_count ?? ext.diamondCount ?? data.diamondCount ?? 1) || 1;
  const repeatCount = Number(data.repeatCount || 1) || 1;
  const totalCoins = diamondPerUnit * repeatCount;
  const giftType = Number(g.type ?? ext.type ?? data.giftType ?? 0);
  const repeatEnd = Boolean(Number(data.repeatEnd || 0));
  return { giftName, diamondPerUnit, repeatCount, totalCoins, giftType, repeatEnd };
}

// === KET NOI TIKTOK LIVE VOI EULERSTREAM API KEY ===
async function disconnectTikTok() {
  if (tiktokConnection) {
    try {
      await tiktokConnection.disconnect();
    } catch (_) {}
    tiktokConnection = null;
  }
  liveStatus.connected = false;
  liveStatus.connecting = false;
  liveStatus.roomId = '';
  liveStatus.viewerCount = 0;
  broadcast({ type: 'status', status: liveStatus });
}

// Lay roomId truc tiep tu TikTok API (xu ly ca truong hop TikTok LIVE Studio tra status:4 khien fetchRoomInfoOnConnect bao offline nham)
async function resolveRoomIdDirect(cleanUser) {
  try {
    const url = `https://www.tiktok.com/api-live/user/room/?aid=1988&uniqueId=${encodeURIComponent(cleanUser)}&sourceType=54`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
      }
    });
    clearTimeout(timeout);
    if (!res.ok) return '';
    const json = await res.json();
    const rid = json?.data?.user?.roomId || json?.data?.liveRoom?.roomId || '';
    return rid && /^\d+$/.test(String(rid)) ? String(rid) : '';
  } catch (_) {
    return '';
  }
}

async function connectTikTok(rawUsername, rawApiKey) {
  const cleanUser = (rawUsername || '').trim().replace(/^@+/, '').replace(/^https?:\/\/(www\.)?tiktok\.com\/@/i, '').split(/[/?]/)[0];
  if (!cleanUser) {
    liveStatus.error = 'Vui lòng nhập tên kênh TikTok (ID không gồm @)';
    broadcast({ type: 'status', status: liveStatus });
    addLog('error', liveStatus.error);
    return;
  }

  const apiKey = (rawApiKey !== undefined ? rawApiKey : settings.apiKey || '').trim();
  settings.username = cleanUser;
  if (apiKey) settings.apiKey = apiKey;
  saveSettings();

  await disconnectTikTok();

  liveStatus.username = cleanUser;
  liveStatus.connecting = true;
  liveStatus.error = '';
  liveStatus.apiKeySet = Boolean(settings.apiKey);
  broadcast({ type: 'status', status: liveStatus });

  addLog('info', `Đang kết nối tới TikTok Live @${cleanUser}...`);

  try {
    // Ap dung EulerStream API Key (xoa cache cu neu user doi key luc dang chay)
    if (settings.apiKey) {
      SignConfig.apiKey = settings.apiKey;
      SignConfig.cachedInstances = undefined;
    }

    const directRoomId = await resolveRoomIdDirect(cleanUser);
    if (directRoomId) {
      addLog('info', `Đã tìm thấy phòng Live Room ID: ${directRoomId}`);
    }

    const connOptions = {
      processInitialData: false,
      enableExtendedGiftInfo: true,
      fetchRoomInfoOnConnect: !directRoomId
    };
    if (settings.apiKey) {
      connOptions.apiKey = settings.apiKey;
    }

    const seenMsgIds = new Set();
    const markSeen = (key) => {
      if (!key) return false;
      if (seenMsgIds.has(key)) return true;
      seenMsgIds.add(key);
      if (seenMsgIds.size > 400) {
        const first = seenMsgIds.values().next().value;
        seenMsgIds.delete(first);
      }
      return false;
    };

    const conn = new TikTokLiveConnection(cleanUser, connOptions);
    tiktokConnection = conn;

    conn.on(ControlEvent.CONNECTED, (state) => {
      liveStatus.connected = true;
      liveStatus.connecting = false;
      liveStatus.roomId = state?.roomId || conn.roomId || '';
      liveStatus.error = '';
      broadcast({ type: 'status', status: liveStatus });
      addLog('success', `✅ Đã kết nối Live @${cleanUser} (Room: ${liveStatus.roomId})`);
    });

    conn.on(ControlEvent.DISCONNECTED, () => {
      if (tiktokConnection !== conn) return;
      liveStatus.connected = false;
      liveStatus.connecting = false;
      broadcast({ type: 'status', status: liveStatus });
      addLog('warn', `⚠️ Đã ngắt kết nối khỏi @${cleanUser}`);
    });

    conn.on(ControlEvent.ERROR, (err) => {
      const msg = err?.info || err?.message || String(err);
      addLog('error', `Lỗi TikTok: ${msg}`);
    });

    conn.on(WebcastEvent.ROOM_USER, (data) => {
      liveStatus.viewerCount = Number(data.total ?? data.viewerCount ?? data.totalUser ?? 0);
      broadcast({ type: 'status', status: liveStatus });
    });

    conn.on(WebcastEvent.STREAM_END, (data) => {
      // Khong tu huy khi moi dang khoi tao ket noi
      if (liveStatus.connecting) return;
      addLog('warn', `Phiên Live @${cleanUser} đã kết thúc (action=${data?.action ?? '?'}).`);
      disconnectTikTok();
    });

    // Su kien COMMENT (v2.6.0 dung data.content, giu fallback data.comment)
    conn.on(WebcastEvent.CHAT, (data) => {
      if (!settings.allowComment) return;
      const msgKey = data.common?.msgId ? `chat_${data.common.msgId}` : '';
      if (markSeen(msgKey)) return;
      const comment = String(data.content ?? data.comment ?? '').trim();
      if (!comment) return;
      const kw = (settings.triggerKeyword || '').trim().toLowerCase();
      if (kw && !comment.toLowerCase().includes(kw)) return;

      const user = extractUserInfo(data);
      addLog('chat', `💬 ${user.nickname}: ${comment}`);
      enqueueJob({
        ...user,
        triggerType: 'comment',
        triggerText: `💬 "${comment.slice(0, 48)}"`,
        tier: 'normal'
      });
    });

    // Su kien TANG QUA
    conn.on(WebcastEvent.GIFT, (data) => {
      if (!settings.allowGift) return;
      const gift = extractGiftInfo(data);
      // Voi qua combo (giftType === 1), doi het chuoi combo (repeatEnd) de khong lap lai nhieu lan
      if (gift.giftType === 1 && !gift.repeatEnd) return;
      const msgKey = data.common?.msgId ? `gift_${data.common.msgId}` : '';
      if (markSeen(msgKey)) return;
      if (gift.totalCoins < (Number(settings.minGiftCoins) || 1)) return;

      const user = extractUserInfo(data);
      const isVip = gift.totalCoins >= (Number(settings.vipCoins) || 10);
      const tier = isVip ? 'vip' : 'priority';

      addLog(
        isVip ? 'vip' : 'gift',
        `${isVip ? '👑' : '🌹'} ${user.nickname} tặng ${gift.repeatCount}x ${gift.giftName} (${gift.totalCoins} xu)`
      );

      if (isVip) {
        broadcast({
          type: 'gift_banner',
          text: `👑 ${user.nickname} vừa tặng ${gift.repeatCount}x ${gift.giftName} (${gift.totalCoins} xu) — ƯU TIÊN VIP!`
        });
      }

      // Phat giong doc cam on ngay khi co nguoi tang qua
      const qtyText = gift.repeatCount > 1 ? `${gift.repeatCount} ` : '';
      broadcast({
        type: 'voice_announce',
        priority: 'high',
        text: isVip
          ? `Cảm ơn đại gia ${user.nickname} đã tặng ${qtyText}${gift.giftName}! Lên tranh đan chỉ màu VIP siêu nét ngay lập tức!`
          : `Cảm ơn ${user.nickname} đã tặng ${qtyText}${gift.giftName}! Tranh đan chỉ màu của bạn đã được ưu tiên lên hàng đầu!`
      });

      enqueueJob({
        ...user,
        triggerType: 'gift',
        giftName: gift.giftName,
        giftCoins: gift.totalCoins,
        triggerText: `🎁 Tặng ${gift.repeatCount}x ${gift.giftName} (${gift.totalCoins} xu)`,
        tier
      });
    });

    // Su kien FOLLOW
    conn.on(WebcastEvent.FOLLOW, (data) => {
      if (!settings.allowFollow) return;
      const user = extractUserInfo(data);
      addLog('info', `➕ ${user.nickname} vừa Follow kênh!`);
      enqueueJob({
        ...user,
        triggerType: 'follow',
        triggerText: '❤️ Cảm ơn đã Follow kênh!',
        tier: 'normal'
      });
    });

    const state = directRoomId ? await conn.connect(directRoomId) : await conn.connect();
    liveStatus.connected = true;
    liveStatus.connecting = false;
    liveStatus.roomId = state?.roomId || conn.roomId || directRoomId || '';
    broadcast({ type: 'status', status: liveStatus });
  } catch (err) {
    liveStatus.connected = false;
    liveStatus.connecting = false;
    const rawMsg = err?.message || String(err);
    let friendlyMsg = rawMsg;
    if (/DEVICE_BLOCKED/i.test(rawMsg)) {
      friendlyMsg = `TikTok tạm giới hạn kết nối nhanh (DEVICE_BLOCKED). Đợi 1–2 phút rồi bấm Kết nối lại 1 lần nhé!`;
    } else if (/offline|not live|UserOffline|user_not_found|19881007|Failed to retrieve Room ID/i.test(rawMsg)) {
      friendlyMsg = `Kênh @${cleanUser} hiện CHƯA BẬT LIVESTREAM (chưa thấy phòng Live mở). Hãy bấm "Phát LIVE (Go Live)" trên TikTok LIVE Studio trước, đợi vài giây rồi bấm Kết nối lại!`;
    } else if (/401|403|api key|unauthorized/i.test(rawMsg)) {
      friendlyMsg = `EulerStream API Key không hợp lệ hoặc đã hết lượt (${rawMsg})`;
    }
    liveStatus.error = friendlyMsg;
    broadcast({ type: 'status', status: liveStatus });
    addLog('error', `Kết nối thất bại: ${friendlyMsg}`);
  }
}

// === WEBSOCKET GIAO TIEP GIUA SERVER <-> GAME & BANG DIEU KHIEN ===
wss.on('connection', (socket) => {
  socket.send(
    JSON.stringify({
      type: 'init',
      status: liveStatus,
      settings,
      queue,
      current: currentJob,
      recentGallery,
      logs
    })
  );

  socket.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      switch (msg.type) {
        case 'connect_tiktok':
          await connectTikTok(msg.username, msg.apiKey);
          break;

        case 'disconnect_tiktok':
          await disconnectTikTok();
          addLog('info', 'Đã ngắt kết nối TikTok Live.');
          break;

        case 'update_settings':
          settings = { ...settings, ...(msg.settings || {}) };
          liveStatus.apiKeySet = Boolean(settings.apiKey);
          saveSettings();
          broadcast({ type: 'settings', settings });
          if (settings.autoDemoWhenIdle && !currentJob && queue.length === 0) {
            dispatchNextJob();
          }
          break;

        case 'job_finished':
          if (currentJob && currentJob.id === msg.jobId) {
            if (msg.thumbnailDataUrl) {
              recentGallery.unshift({
                id: currentJob.id,
                nickname: currentJob.nickname,
                tier: currentJob.tier,
                thumbnailDataUrl: msg.thumbnailDataUrl
              });
              if (recentGallery.length > 5) recentGallery.pop();
              broadcast({ type: 'gallery_update', recentGallery });
            }
            currentJob = null;
            broadcast({ type: 'queue_update', queue, current: currentJob });
            dispatchNextJob();
          }
          break;

        case 'request_next_if_idle':
          if (!currentJob) {
            dispatchNextJob();
          }
          break;

        case 'skip_current':
          currentJob = null;
          broadcast({ type: 'skip_current' });
          broadcast({ type: 'queue_update', queue, current: currentJob });
          addLog('info', '⏭️ Đã bỏ qua lượt vẽ hiện tại.');
          break;

        case 'clear_queue':
          queue = [];
          broadcast({ type: 'queue_update', queue, current: currentJob });
          addLog('info', '🗑️ Đã xóa toàn bộ hàng đợi.');
          break;

        case 'remove_queue_item':
          queue = queue.filter((q) => q.id !== msg.jobId);
          broadcast({ type: 'queue_update', queue, current: currentJob });
          break;

        case 'simulate_event': {
          const mode = msg.mode || 'comment';
          const idx = demoIndex++;
          if (mode === 'custom_image' && msg.customData?.imageDataUrl) {
            const tier = msg.customData.tier || 'vip';
            const name = (msg.customData.nickname || 'Ảnh Test').trim();
            addLog('info', `🧪 Test ảnh tùy chỉnh: ${name} (${tier.toUpperCase()})`);
            enqueueJob({
              uniqueId: `custom_${idx}`,
              nickname: name,
              avatarUrl: msg.customData.imageDataUrl,
              triggerType: 'custom',
              triggerText: tier === 'vip' ? '👑 Test chế độ VIP Siêu Nét' : '🧪 Test đan dây ảnh từ máy',
              tier
            });
          } else if (mode === 'vip_gift') {
            addLog('vip', '🧪 Giả lập Quà VIP (Vương Miện VIP 100 xu)');
            const nick = `Đại Gia ${idx + 1}`;
            broadcast({
              type: 'gift_banner',
              text: `👑 ${nick} vừa tặng 1x Vương Miện VIP (100 xu) — ƯU TIÊN VIP!`
            });
            broadcast({
              type: 'voice_announce',
              priority: 'high',
              text: `Cảm ơn đại gia ${nick} đã tặng Vương Miện VIP! Lên tranh chỉ vàng ngay lập tức!`
            });
            enqueueJob({
              uniqueId: `demo_vip_${idx}`,
              nickname: nick,
              avatarUrl: makeDemoAvatarSvg(idx),
              triggerType: 'gift',
              giftName: 'Vương Miện VIP',
              giftCoins: 100,
              triggerText: '🎁 Tặng 1x Vương Miện VIP (100 xu)',
              tier: 'vip'
            });
          } else if (mode === 'rose') {
            addLog('gift', '🧪 Giả lập Quà Hoa Hồng (1 xu)');
            const nick = `Fan Cứng ${idx + 1}`;
            broadcast({
              type: 'voice_announce',
              priority: 'high',
              text: `Cảm ơn ${nick} đã tặng Hoa Hồng! Tranh của bạn đã được ưu tiên lên hàng đầu!`
            });
            enqueueJob({
              uniqueId: `demo_rose_${idx}`,
              nickname: nick,
              avatarUrl: makeDemoAvatarSvg(idx),
              triggerType: 'gift',
              giftName: 'Hoa Hồng',
              giftCoins: 1,
              triggerText: '🌹 Tặng 1x Hoa Hồng (1 xu)',
              tier: 'priority'
            });
          } else if (mode === 'test_voice') {
            broadcast({
              type: 'voice_announce',
              priority: 'high',
              text: 'Xin chào cả nhà! Comment để lên tranh đan dây, tặng quà sẽ được ưu tiên vẽ ngay lập tức!'
            });
          } else {
            addLog('chat', '🧪 Giả lập Comment người xem');
            enqueueJob({
              uniqueId: `demo_cmt_${idx}`,
              nickname: `Khán Giả ${idx + 1}`,
              avatarUrl: makeDemoAvatarSvg(idx),
              triggerType: 'comment',
              triggerText: '💬 "Vẽ mặt mình với shop ơi!!"',
              tier: 'normal'
            });
          }
          break;
        }
      }
    } catch (err) {
      console.error('WS message error:', err);
    }
  });
});

server.listen(PORT, () => {
  console.log('===============================================================');
  console.log('   GAME NGHE THUAT DAN DAY (STRING ART) - TIKTOK LIVESTREAM');
  console.log('===============================================================');
  console.log(`-> Man hinh Game (nhung vao TikTok LIVE Studio / OBS):`);
  console.log(`   http://localhost:${PORT}`);
  console.log(`-> Bang Dieu Khien Streamer (mo tren trinh duyet):`);
  console.log(`   http://localhost:${PORT}/control.html`);
  console.log('===============================================================');
  addLog('success', `Server đã khởi chạy tại cổng ${PORT}. EulerStream API Key: ${settings.apiKey ? 'ĐÃ NẠP' : 'CHƯA CÓ'}`);
});

process.on('unhandledRejection', (reason) => {
  addLog('warn', `Cảnh báo mạng/kết nối: ${reason?.message || String(reason)}`);
});

process.on('uncaughtException', (err) => {
  addLog('error', `Lỗi hệ thống đã được bắt an toàn: ${err?.message || String(err)}`);
});
