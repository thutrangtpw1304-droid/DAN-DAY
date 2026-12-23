// === GAME NGHE THUAT DAN DAY (STRING ART) - ENGINE V3 ===
// Cuon chi 3D chay qua chay lai truc tiep theo tung duong dan (Pin A -> Pin B)
// Toc do theo soi/giay (cham muot thay ro cuon chi chay), am thanh keo chi ASMR, giong doc Tieng Viet

const CANVAS_SIZE = 900;
const CANVAS_CENTER = CANVAS_SIZE / 2;
const BOARD_RADIUS = CANVAS_SIZE / 2 - 24;
const WORKER_IMG_SIZE = 300;
const GRADIENT_STOPS = 44;

const IDLE_AVATAR_SVG =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
      <rect width="128" height="128" rx="64" fill="#172033"/>
      <circle cx="64" cy="64" r="44" fill="none" stroke="#25f4ee" stroke-width="3" stroke-dasharray="6 5"/>
      <circle cx="64" cy="64" r="22" fill="#f59e0b" stroke="#fde047" stroke-width="3"/>
      <circle cx="64" cy="64" r="8" fill="#0f172a"/>
    </svg>`
  );

// DOM Elements
const stageEl = document.getElementById('stage');
const demoPillEl = document.getElementById('demo-pill');
const drawnCountEl = document.getElementById('drawn-count');
const ctaRulesEl = document.getElementById('cta-rules');

const currentUserCardEl = document.getElementById('current-user-card');
const currentAvatarEl = document.getElementById('current-avatar');
const currentNicknameEl = document.getElementById('current-nickname');
const currentBadgeEl = document.getElementById('current-badge');
const currentTriggerEl = document.getElementById('current-trigger');
const progressPctEl = document.getElementById('progress-pct');
const progressLinesEl = document.getElementById('progress-lines');

const boardSectionEl = document.getElementById('board-section');
const boardFrameEl = document.getElementById('board-frame');
const boardInnerEl = document.getElementById('board-inner');
const artCanvas = document.getElementById('art-canvas');
const artCtx = artCanvas.getContext('2d');
const needleCanvas = document.getElementById('needle-canvas');
const needleCtx = needleCanvas.getContext('2d');
const orbitBackCanvas = document.getElementById('orbit-back-canvas');
const orbitBackCtx = orbitBackCanvas.getContext('2d');
const spoolCanvas = document.getElementById('spool-canvas');
const spoolCtx = spoolCanvas.getContext('2d');
const fxCanvas = document.getElementById('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');
const offscreenCanvas = document.getElementById('offscreen-canvas');
const offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });

const boardToastEl = document.getElementById('board-toast');
const giftAlertEl = document.getElementById('gift-alert');
const queueCountEl = document.getElementById('queue-count');
const queueStripEl = document.getElementById('queue-strip');
const galleryStripEl = document.getElementById('gallery-strip');
const audioUnlockEl = document.getElementById('audio-unlock');

// Dat anh placeholder dep ngay khi khoi dong (khong bao gio hien icon anh loi)
currentAvatarEl.src = IDLE_AVATAR_SVG;

// State
let ws = null;
let worker = new Worker('string-art-worker.js');
let settings = {
  numPins: 200,
  normalLines: 1400,
  priorityLines: 1900,
  vipLines: 2500,
  drawSpeed: 30, // SO SOI CHI / GIAY (5 -> 200)
  styleMode: 'auto',
  soundEnabled: true,
  soundVolume: 0.45,
  voiceEnabled: true,
  voiceVolume: 0.9,
  holdFinishedSec: 4.5,
  triggerKeyword: '',
  minGiftCoins: 1,
  vipCoins: 10
};

let pinCoords = [];
let activeJob = null;
let pendingLines = [];
let workerDone = false;
let drawnLines = 0;
let targetTotalLines = 1400;
let activeStyle = 'classic';
let holdTimer = null;
let finishTriggered = false;
let totalDrawnSession = 0;
let particles = [];
let toastTimer = null;
let giftAlertTimer = null;

// Trang thai Cuon Chi chay truc tiep theo duong dan (Pin A -> Pin B)
let spoolAngle = 0;
let currentSegment = null; // { line, fromPin, toPin, color, progress }
let pinSpark = null; // { x, y, life }
let boardGeom = { cx: 150, cy: 150, radius: 120, width: 300, height: 300 };
let lastFrameTime = performance.now();
let sharpArtPixels = null; // Mang RGBA 300x300 da lam sac net de nhuom mau chinh xac tung mm soi chi

// Trang thai hieu ung 3D Vanh Dai Anh Sang Sao Tho khi hoan thanh 100%
let saturn3D = {
  active: false,
  elapsed: 0,
  tier: 'normal',
  rings: [],
  sparks: []
};

// === TU DONG CAN KICH THUOC KHUNG TRANH TRON KHONG BAO GIO BI CHE ===
function layoutBoardPerfectly() {
  const secRect = boardSectionEl.getBoundingClientRect();
  if (secRect.width <= 0 || secRect.height <= 0) return;

  const safeSide = Math.max(120, Math.floor(Math.min(secRect.width * 0.91, secRect.height * 0.94)));
  boardFrameEl.style.width = `${safeSide}px`;
  boardFrameEl.style.height = `${safeSide}px`;

  spoolCanvas.width = Math.max(1, Math.round(secRect.width));
  spoolCanvas.height = Math.max(1, Math.round(secRect.height));
  orbitBackCanvas.width = spoolCanvas.width;
  orbitBackCanvas.height = spoolCanvas.height;

  const innerRect = boardInnerEl.getBoundingClientRect();
  boardGeom = {
    cx: innerRect.left - secRect.left + innerRect.width / 2,
    cy: innerRect.top - secRect.top + innerRect.height / 2,
    radius: innerRect.width / 2,
    width: secRect.width,
    height: secRect.height
  };

  const stageRect = stageEl.getBoundingClientRect();
  fxCanvas.width = Math.max(1, Math.round(stageRect.width));
  fxCanvas.height = Math.max(1, Math.round(stageRect.height));

  drawSpoolOnPath();
}

const resizeObserver = new ResizeObserver(() => {
  requestAnimationFrame(layoutBoardPerfectly);
});
resizeObserver.observe(boardSectionEl);
resizeObserver.observe(stageEl);
window.addEventListener('resize', layoutBoardPerfectly);

// === HE THONG GIONG DOC TIENG VIET (TTS QUEUE) ===
const voiceQueue = [];
let isSpeaking = false;

function cleanSpeechName(name) {
  return (
    String(name || 'khán giả')
      .replace(/[_@#]+/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 36) || 'khán giả'
  );
}

function enqueueVoice(text, priority = 'normal') {
  if (!settings.voiceEnabled || !text) return;
  const clean = text.trim();
  if (!clean) return;

  if (priority === 'high') {
    voiceQueue.unshift(clean);
    if (voiceQueue.length > 5) voiceQueue.length = 5;
  } else {
    if (voiceQueue.length >= 4) return;
    voiceQueue.push(clean);
  }
  processVoiceQueue();
}

function processVoiceQueue() {
  if (isSpeaking || voiceQueue.length === 0) return;
  if (!settings.voiceEnabled) {
    voiceQueue.length = 0;
    return;
  }

  const text = voiceQueue.shift();
  isSpeaking = true;

  let finished = false;
  const safeFinish = () => {
    if (finished) return;
    finished = true;
    isSpeaking = false;
    setTimeout(processVoiceQueue, 180);
  };

  const audio = new Audio(`/api/tts?text=${encodeURIComponent(text)}`);
  audio.volume = Math.max(0, Math.min(1, Number(settings.voiceVolume ?? 0.9)));

  audio.onended = safeFinish;
  audio.onerror = () => {
    if (!finished) fallbackBrowserTTS(text, safeFinish);
  };

  const playPromise = audio.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch((err) => {
      if (err && err.name === 'NotAllowedError') {
        audioUnlockEl.style.display = 'block';
        safeFinish();
      } else {
        fallbackBrowserTTS(text, safeFinish);
      }
    });
  }

  setTimeout(safeFinish, 11000);
}

function fallbackBrowserTTS(text, onDone) {
  try {
    if (!('speechSynthesis' in window)) {
      onDone();
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'vi-VN';
    utter.rate = 1.05;
    utter.volume = Math.max(0, Math.min(1, Number(settings.voiceVolume ?? 0.9)));
    const voices = window.speechSynthesis.getVoices();
    const viVoice = voices.find((v) => /vi/i.test(v.lang));
    if (viVoice) utter.voice = viVoice;
    utter.onend = onDone;
    utter.onerror = onDone;
    window.speechSynthesis.speak(utter);
  } catch (_) {
    onDone();
  }
}

// === WEB AUDIO: AM THANH KEO CHI + MOC DINH ASMR ===
let audioCtx = null;
let noiseBuffer = null;
let lastPullSoundTime = 0;

function ensureAudio() {
  if (!settings.soundEnabled) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      audioCtx = new AC();
      const length = Math.floor(audioCtx.sampleRate * 0.14);
      noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {
      audioUnlockEl.style.display = 'block';
    });
  }
  return audioCtx;
}

audioUnlockEl.addEventListener('click', () => {
  const ctx = ensureAudio();
  if (ctx) ctx.resume();
  audioUnlockEl.style.display = 'none';
  enqueueVoice('Đã bật âm thanh kéo chỉ và giọng đọc!', 'high');
});

window.addEventListener(
  'pointerdown',
  () => {
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
      audioUnlockEl.style.display = 'none';
    }
  },
  { passive: true }
);

function playThreadPullSound(chordLengthNorm) {
  if (!settings.soundEnabled) return;
  const nowPerf = performance.now();
  const minGap = Math.max(55, Math.min(130, 1000 / Math.max(6, Number(settings.drawSpeed) || 30)));
  if (nowPerf - lastPullSoundTime < minGap) return;
  lastPullSoundTime = nowPerf;

  const ctx = ensureAudio();
  if (!ctx || ctx.state !== 'running' || !noiseBuffer) return;

  const t = ctx.currentTime;
  const vol = Math.max(0.01, Number(settings.soundVolume ?? 0.45));

  // Tieng ma sat keo soi chi ("xet... vut")
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  const startFreq = 1500 + chordLengthNorm * 1400 + Math.random() * 400;
  filter.frequency.setValueAtTime(startFreq, t);
  filter.frequency.exponentialRampToValueAtTime(startFreq * 1.55, t + 0.055);
  filter.Q.value = 3.2;

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.001, t);
  nGain.gain.linearRampToValueAtTime(0.085 * vol, t + 0.012);
  nGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.068);

  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(ctx.destination);
  noise.start(t);
  noise.stop(t + 0.072);

  // Tieng "tach" nhe khi cuon chi moc day vao dinh kim loai
  const osc = ctx.createOscillator();
  const oGain = ctx.createGain();
  osc.type = 'triangle';
  const pinFreq = 900 + chordLengthNorm * 560 + Math.random() * 140;
  osc.frequency.setValueAtTime(pinFreq, t + 0.03);
  osc.frequency.exponentialRampToValueAtTime(pinFreq * 0.46, t + 0.06);

  oGain.gain.setValueAtTime(0.0001, t + 0.028);
  oGain.gain.linearRampToValueAtTime(0.042 * vol, t + 0.032);
  oGain.gain.exponentialRampToValueAtTime(0.0006, t + 0.065);

  osc.connect(oGain);
  oGain.connect(ctx.destination);
  osc.start(t + 0.028);
  osc.stop(t + 0.068);
}

function playCompleteChime(isVip) {
  if (!settings.soundEnabled) return;
  const ctx = ensureAudio();
  if (!ctx || ctx.state !== 'running') return;

  const notes = isVip ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
  const t0 = ctx.currentTime;
  const vol = 0.1 * (settings.soundVolume ?? 0.45);

  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0 + i * 0.085);
    gain.gain.setValueAtTime(0.001, t0 + i * 0.085);
    gain.gain.linearRampToValueAtTime(vol, t0 + i * 0.085 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + i * 0.085 + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0 + i * 0.085);
    osc.stop(t0 + i * 0.085 + 0.46);
  });
}

function playGiftSound() {
  if (!settings.soundEnabled) return;
  const ctx = ensureAudio();
  if (!ctx || ctx.state !== 'running') return;
  const t0 = ctx.currentTime;
  const vol = 0.11 * (settings.soundVolume ?? 0.45);
  [587.33, 880, 1174.66].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0 + idx * 0.07);
    gain.gain.setValueAtTime(vol, t0 + idx * 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + idx * 0.07 + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0 + idx * 0.07);
    osc.stop(t0 + idx * 0.07 + 0.27);
  });
}

// === HIEU UNG PHAO HOA ===
function spawnCelebration(isVip) {
  const cx = fxCanvas.width * 0.5;
  const cy = fxCanvas.height * 0.46;
  const count = isVip ? 95 : 50;
  const palette = isVip
    ? ['#fde047', '#f59e0b', '#ffffff', '#fb7185', '#fef08a']
    : ['#25f4ee', '#fe2c55', '#fde047', '#ffffff', '#a78bfa'];

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.5 + Math.random() * 8.5;
    particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.5,
      size: 3 + Math.random() * 5,
      color: palette[i % palette.length],
      alpha: 1,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.22
    });
  }
}

function updateAndDrawFx() {
  if (particles.length === 0) return;
  fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.16;
    p.vx *= 0.985;
    p.rot += p.vrot;
    p.alpha -= 0.013;

    if (p.alpha <= 0) {
      particles.splice(i, 1);
      continue;
    }

    fxCtx.save();
    fxCtx.globalAlpha = p.alpha;
    fxCtx.translate(p.x, p.y);
    fxCtx.rotate(p.rot);
    fxCtx.fillStyle = p.color;
    fxCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
    fxCtx.restore();
  }
}

// === VE CUON CHI 3D CHAY TRUC TIEP QUA LAI THEO DUONG DAN (PIN A -> PIN B) ===
function mapArtToSpoolCoords(artX, artY) {
  const scale = (boardGeom.radius * 2) / CANVAS_SIZE;
  return {
    x: boardGeom.cx - boardGeom.radius + artX * scale,
    y: boardGeom.cy - boardGeom.radius + artY * scale
  };
}

function drawSpoolBody(ctx, x, y, r, isGold, threadColor, angle, isMoving) {
  ctx.save();
  ctx.translate(x, y);

  // Bong do mem tren mat tranh tao cam giac cuon chi noi 3D
  ctx.beginPath();
  ctx.arc(3, 5, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.fill();

  // Vanh go / vang cua cuon chi
  const rimGrad = ctx.createLinearGradient(-r, -r, r, r);
  if (isGold) {
    rimGrad.addColorStop(0, '#fef08a');
    rimGrad.addColorStop(0.5, '#b45309');
    rimGrad.addColorStop(1, '#facc15');
  } else {
    rimGrad.addColorStop(0, '#e3b888');
    rimGrad.addColorStop(0.5, '#8c5a2b');
    rimGrad.addColorStop(1, '#c6935f');
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = isMoving ? '#ffffff' : 'rgba(255,255,255,0.45)';
  ctx.stroke();

  // Lop soi chi quan quanh cuon
  const threadR = r * 0.78;
  ctx.beginPath();
  ctx.arc(0, 0, threadR, 0, Math.PI * 2);
  ctx.fillStyle = threadColor;
  ctx.fill();

  // Cac duong van soi chi quay theo chieu chuyen dong
  ctx.save();
  ctx.rotate(angle);
  ctx.strokeStyle = isGold ? 'rgba(255, 255, 255, 0.5)' : 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r * 0.28), Math.sin(a) * (r * 0.28));
    ctx.lineTo(Math.cos(a + 0.38) * (threadR - 1), Math.sin(a + 0.38) * (threadR - 1));
    ctx.stroke();
  }
  ctx.restore();

  // Loi giua cuon chi
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = isGold ? '#fde047' : '#fe2c55';
  ctx.stroke();

  ctx.restore();
}

function drawSpoolOnPath() {
  const w = spoolCanvas.width;
  const h = spoolCanvas.height;
  spoolCtx.clearRect(0, 0, w, h);

  const isGold = activeStyle === 'gold';
  const isColor = activeStyle === 'color';
  // Lay dung mau cua anh tai vi tri cuon chi dang luot qua!
  let dynamicSpoolColor = isGold ? '#facc15' : '#111827';
  if (currentSegment && sharpArtPixels) {
    const { fromPin, toPin, progress } = currentSegment;
    const artX = fromPin.x + (toPin.x - fromPin.x) * progress;
    const artY = fromPin.y + (toPin.y - fromPin.y) * progress;
    const pxCol = sampleArtPixel(artX, artY);
    if (isColor) {
      dynamicSpoolColor = `rgb(${pxCol.r},${pxCol.g},${pxCol.b})`;
    } else if (isGold) {
      dynamicSpoolColor = '#facc15';
    } else {
      dynamicSpoolColor = `rgb(${pxCol.gray},${pxCol.gray},${pxCol.gray})`;
    }
  }
  const threadColor = dynamicSpoolColor;

  // Kich thuoc cuon chi gon dep khi chay tren bang
  const movingR = Math.max(15, Math.min(22, Math.round(boardGeom.radius * 0.115)));

  if (currentSegment && !finishTriggered) {
    const { fromPin, toPin, progress } = currentSegment;
    const pFrom = mapArtToSpoolCoords(fromPin.x, fromPin.y);
    const pTo = mapArtToSpoolCoords(toPin.x, toPin.y);
    const curX = pFrom.x + (pTo.x - pFrom.x) * progress;
    const curY = pFrom.y + (pTo.y - pFrom.y) * progress;

    // 1. Soi chi dang duoc cuon chi keo cang tu Dinh A -> vi tri Cuon Chi hien tai (nhuom dung mau!)
    spoolCtx.save();
    spoolCtx.beginPath();
    spoolCtx.moveTo(pFrom.x, pFrom.y);
    spoolCtx.lineTo(curX, curY);
    spoolCtx.strokeStyle = isColor ? threadColor : (isGold ? 'rgba(254, 240, 138, 0.95)' : 'rgba(254, 44, 85, 0.92)');
    spoolCtx.lineWidth = 2.4;
    spoolCtx.shadowColor = isColor ? threadColor : (isGold ? '#facc15' : '#fe2c55');
    spoolCtx.shadowBlur = 7;
    spoolCtx.stroke();

    // Duong dan mo huong toi Dinh B (de mat thay ro cuon chi dang lao ve cay dinh nao)
    spoolCtx.beginPath();
    spoolCtx.moveTo(curX, curY);
    spoolCtx.lineTo(pTo.x, pTo.y);
    spoolCtx.setLineDash([4, 4]);
    spoolCtx.strokeStyle = isGold ? 'rgba(253, 224, 71, 0.3)' : 'rgba(254, 44, 85, 0.25)';
    spoolCtx.lineWidth = 1.2;
    spoolCtx.stroke();
    spoolCtx.setLineDash([]);

    // Diem moc sang tai Dinh A & Dinh B
    spoolCtx.beginPath();
    spoolCtx.arc(pFrom.x, pFrom.y, 4.2, 0, Math.PI * 2);
    spoolCtx.fillStyle = isGold ? '#fde047' : '#25f4ee';
    spoolCtx.fill();

    spoolCtx.beginPath();
    spoolCtx.arc(pTo.x, pTo.y, 4.2, 0, Math.PI * 2);
    spoolCtx.fillStyle = isGold ? '#f59e0b' : '#fe2c55';
    spoolCtx.fill();
    spoolCtx.restore();

    // 2. Chinh CUON CHI dang luot va xoay tron tren duong dan!
    drawSpoolBody(spoolCtx, curX, curY, movingR, isGold, threadColor, spoolAngle, true);
  } else if (!saturn3D.active) {
    // Khi dang cho (khong trong man trinh dien 3D): cuon chi dau gon o goc duoi ben phai khung
    const restR = Math.max(18, Math.min(26, Math.round(w * 0.058)));
    const rx = Math.min(w - restR - 10, boardGeom.cx + boardGeom.radius * 0.85 + restR * 0.3);
    const ry = Math.min(h - restR - 14, boardGeom.cy + boardGeom.radius * 0.8);
    drawSpoolBody(spoolCtx, rx, ry, restR, isGold, threadColor, spoolAngle, false);
  }
}

// === HIEU UNG 3D VANH DAI ANH SANG SAO THO (TROI NOI 3D + VONG QUAY TRUOC & SAU TRANH) ===
function startSaturn3D(tier) {
  saturn3D.active = true;
  saturn3D.elapsed = 0;
  saturn3D.tier = tier || 'normal';
  saturn3D.sparks = [];

  if (tier === 'vip') {
    saturn3D.rings = [
      { rxMul: 1.24, tiltX: 1.18, rollZ: -0.42, speed: 2.35, phase: 0, color: '#fde047', glow: '#f59e0b', width: 3.2 },
      { rxMul: 1.32, tiltX: 1.24, rollZ: 0.46, speed: -1.95, phase: 2.1, color: '#ffffff', glow: '#fde047', width: 2.5 },
      { rxMul: 1.18, tiltX: 1.08, rollZ: 0.04, speed: 2.8, phase: 4.2, color: '#fb923c', glow: '#facc15', width: 2.2 }
    ];
  } else if (tier === 'priority') {
    saturn3D.rings = [
      { rxMul: 1.24, tiltX: 1.18, rollZ: -0.4, speed: 2.2, phase: 0, color: '#ff5c8a', glow: '#fe2c55', width: 3.0 },
      { rxMul: 1.3, tiltX: 1.22, rollZ: 0.44, speed: -1.85, phase: 2.4, color: '#fde047', glow: '#f59e0b', width: 2.4 }
    ];
  } else {
    saturn3D.rings = [
      { rxMul: 1.22, tiltX: 1.2, rollZ: -0.38, speed: 2.0, phase: 0, color: '#25f4ee', glow: '#25f4ee', width: 2.7 },
      { rxMul: 1.28, tiltX: 1.22, rollZ: 0.4, speed: -1.7, phase: 2.6, color: '#fe2c55', glow: '#fe2c55', width: 2.3 }
    ];
  }

  boardFrameEl.classList.add('celebrating-3d');
}

function stopSaturn3D() {
  saturn3D.active = false;
  saturn3D.elapsed = 0;
  saturn3D.rings = [];
  saturn3D.sparks = [];
  boardFrameEl.classList.remove('celebrating-3d');
  boardFrameEl.style.transform = '';
  orbitBackCtx.clearRect(0, 0, orbitBackCanvas.width, orbitBackCanvas.height);
}

// Chieu 1 diem tren vanh dai 3D sang toa do man hinh (x, y, z, scale)
function projectOrbitPoint(theta, radius3D, tiltX, rollZ, cx, cy) {
  const x0 = Math.cos(theta) * radius3D;
  const z0 = Math.sin(theta) * radius3D;
  const y1 = -z0 * Math.cos(tiltX);
  const z1 = z0 * Math.sin(tiltX);
  const cosR = Math.cos(rollZ);
  const sinR = Math.sin(rollZ);
  const x2 = x0 * cosR - y1 * sinR;
  const y2 = x0 * sinR + y1 * cosR;
  const z2 = z1;

  const focal = 920;
  const persp = focal / (focal - z2);
  return {
    x: cx + x2 * persp,
    y: cy + y2 * persp,
    z: z2,
    persp
  };
}

function updateAndDrawSaturn3D(dt) {
  const w = orbitBackCanvas.width;
  const h = orbitBackCanvas.height;
  orbitBackCtx.clearRect(0, 0, w, h);

  if (!saturn3D.active) return;

  saturn3D.elapsed += dt;
  const t = saturn3D.elapsed;
  const fadeIn = Math.min(1, t / 0.55);

  // 1. Hieu ung khung tranh troi noi & nghieng 3D muot ma trong khong gian
  const floatY = Math.sin(t * 2.4) * 7 * fadeIn;
  const rotY = Math.sin(t * 1.65) * 13 * fadeIn;
  const rotX = Math.cos(t * 1.25) * 7.5 * fadeIn;
  const scale3D = 1 + 0.032 * fadeIn + Math.sin(t * 2.4) * 0.008 * fadeIn;
  boardFrameEl.style.transform = `translate3d(0, ${floatY.toFixed(2)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(${scale3D.toFixed(4)})`;

  // Xoa lop truoc de ve nua truoc cua vanh dai sao tho
  spoolCtx.clearRect(0, 0, spoolCanvas.width, spoolCanvas.height);

  const cx = boardGeom.cx;
  const cy = boardGeom.cy + floatY;
  const baseR = boardGeom.radius;
  const isVip = saturn3D.tier === 'vip';

  // 2. Hao quang phia sau khung tranh (tren orbitBackCtx)
  const haloR = baseR * (1.42 + Math.sin(t * 3) * 0.05);
  const haloGrad = orbitBackCtx.createRadialGradient(cx, cy, baseR * 0.72, cx, cy, haloR);
  if (isVip) {
    haloGrad.addColorStop(0, `rgba(253, 224, 71, ${(0.34 * fadeIn).toFixed(3)})`);
    haloGrad.addColorStop(0.55, `rgba(245, 158, 11, ${(0.14 * fadeIn).toFixed(3)})`);
    haloGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  } else {
    haloGrad.addColorStop(0, `rgba(37, 244, 238, ${(0.28 * fadeIn).toFixed(3)})`);
    haloGrad.addColorStop(0.55, `rgba(254, 44, 85, ${(0.12 * fadeIn).toFixed(3)})`);
    haloGrad.addColorStop(1, 'rgba(254, 44, 85, 0)');
  }
  orbitBackCtx.fillStyle = haloGrad;
  orbitBackCtx.beginPath();
  orbitBackCtx.arc(cx, cy, haloR, 0, Math.PI * 2);
  orbitBackCtx.fill();

  // 3. Ve tung vanh dai 3D: doan z < 0 ve ra SAU khung tranh, doan z >= 0 ve ra TRUOC khung tranh!
  const segments = 110;
  saturn3D.rings.forEach((ring) => {
    const r3D = baseR * ring.rxMul * (0.86 + 0.14 * fadeIn);
    const dynamicRoll = ring.rollZ + Math.sin(t * 0.9 + ring.phase) * 0.07;
    const pts = [];

    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      pts.push(projectOrbitPoint(theta, r3D, ring.tiltX, dynamicRoll, cx, cy));
    }

    for (let i = 0; i < segments; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const avgZ = (p1.z + p2.z) * 0.5;
      const isFront = avgZ >= 0;
      const ctx = isFront ? spoolCtx : orbitBackCtx;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = (isFront ? 0.88 : 0.38) * fadeIn;
      ctx.lineWidth = ring.width * (isFront ? 1.05 : 0.72) * p1.persp;
      ctx.shadowColor = ring.glow;
      ctx.shadowBlur = isFront ? 14 : 6;
      ctx.stroke();
      ctx.restore();
    }

    // 2 hat sao bang sang ruc chay quanh moi vanh dai + tung bui sao lap lanh
    for (let orb = 0; orb < 2; orb++) {
      const orbTheta = t * ring.speed + ring.phase + orb * Math.PI;
      const pos = projectOrbitPoint(orbTheta, r3D, ring.tiltX, dynamicRoll, cx, cy);
      const isFront = pos.z >= 0;
      const ctx = isFront ? spoolCtx : orbitBackCtx;

      for (let tr = 1; tr <= 6; tr++) {
        const backTheta = orbTheta - Math.sign(ring.speed) * tr * 0.085;
        const tp = projectOrbitPoint(backTheta, r3D, ring.tiltX, dynamicRoll, cx, cy);
        const tCtx = tp.z >= 0 ? spoolCtx : orbitBackCtx;
        tCtx.save();
        tCtx.beginPath();
        tCtx.arc(tp.x, tp.y, Math.max(1.2, (5.2 - tr * 0.65) * tp.persp), 0, Math.PI * 2);
        tCtx.fillStyle = ring.color;
        tCtx.globalAlpha = ((1 - tr / 7) * (tp.z >= 0 ? 0.75 : 0.35)) * fadeIn;
        tCtx.fill();
        tCtx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, (isFront ? 5.6 : 3.8) * pos.persp, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = ring.glow;
      ctx.shadowBlur = isFront ? 20 : 9;
      ctx.globalAlpha = (isFront ? 1 : 0.55) * fadeIn;
      ctx.fill();
      ctx.restore();

      if (Math.random() < 0.38 && saturn3D.sparks.length < 70) {
        saturn3D.sparks.push({
          x: pos.x,
          y: pos.y,
          vx: (Math.random() - 0.5) * 42,
          vy: (Math.random() - 0.5) * 42 - 14,
          size: 1.4 + Math.random() * 2.4,
          color: Math.random() < 0.45 ? '#ffffff' : ring.color,
          life: 1,
          isFront
        });
      }
    }
  });

  // 4. Hat sao lap lanh bay toa ra
  for (let i = saturn3D.sparks.length - 1; i >= 0; i--) {
    const sp = saturn3D.sparks[i];
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.life -= dt * 1.45;
    if (sp.life <= 0) {
      saturn3D.sparks.splice(i, 1);
      continue;
    }
    const ctx = sp.isFront ? spoolCtx : orbitBackCtx;
    ctx.save();
    ctx.globalAlpha = sp.life * fadeIn;
    ctx.fillStyle = sp.color;
    ctx.shadowColor = sp.color;
    ctx.shadowBlur = 8;
    ctx.translate(sp.x, sp.y);
    ctx.beginPath();
    ctx.arc(0, 0, sp.size * sp.life, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// === KHOI TAO BANG DINH TRON ===
function buildBoardPins(numPins) {
  pinCoords = [];
  for (let i = 0; i < numPins; i++) {
    const angle = (2 * Math.PI * i) / numPins - Math.PI / 2;
    pinCoords.push({
      x: CANVAS_CENTER + BOARD_RADIUS * Math.cos(angle),
      y: CANVAS_CENTER + BOARD_RADIUS * Math.sin(angle)
    });
  }
}

function resetArtBoard(style, numPins) {
  buildBoardPins(numPins);

  const isDark = style === 'gold';
  const isVipFrame = isDark || (activeJob && activeJob.tier === 'vip');
  boardInnerEl.classList.toggle('dark-board', isDark);
  boardFrameEl.classList.toggle('vip-frame', isVipFrame);
  stageEl.classList.toggle('vip-mode', isVipFrame);

  artCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  const grad = artCtx.createRadialGradient(
    CANVAS_CENTER, CANVAS_CENTER, 30,
    CANVAS_CENTER, CANVAS_CENTER, CANVAS_SIZE / 2
  );
  if (isDark) {
    grad.addColorStop(0, '#141219');
    grad.addColorStop(1, '#07070a');
  } else {
    grad.addColorStop(0, '#fffdf9');
    grad.addColorStop(1, '#efe8da');
  }
  artCtx.fillStyle = grad;
  artCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  artCtx.save();
  for (let i = 0; i < pinCoords.length; i++) {
    const p = pinCoords[i];
    artCtx.beginPath();
    artCtx.arc(p.x, p.y, 3.0, 0, Math.PI * 2);
    artCtx.fillStyle = isDark ? '#f6c453' : '#334155';
    artCtx.fill();
  }
  artCtx.restore();

  needleCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  currentSegment = null;
  pinSpark = null;
  drawSpoolOnPath();
}

function showToast(text, duration = 2600) {
  boardToastEl.textContent = text;
  boardToastEl.classList.add('visible');
  clearTimeout(toastTimer);
  if (duration > 0) {
    toastTimer = setTimeout(() => {
      boardToastEl.classList.remove('visible');
    }, duration);
  }
}

function showGiftAlert(text) {
  giftAlertEl.textContent = text;
  giftAlertEl.classList.add('visible');
  clearTimeout(giftAlertTimer);
  giftAlertTimer = setTimeout(() => {
    giftAlertEl.classList.remove('visible');
  }, 3400);
}

// === TAI ANH AVATAR AN TOAN ===
function loadImageForArt(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Khong tai duoc anh'));

    if (!url) {
      reject(new Error('Thieu URL anh'));
      return;
    }

    if (url.startsWith('data:') || url.startsWith('/')) {
      img.src = url;
    } else {
      img.src = `/api/avatar-proxy?url=${encodeURIComponent(url)}`;
    }
  });
}

function buildFallbackAvatarCanvas(nickname) {
  const c = document.createElement('canvas');
  c.width = WORKER_IMG_SIZE;
  c.height = WORKER_IMG_SIZE;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, WORKER_IMG_SIZE, WORKER_IMG_SIZE);

  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(WORKER_IMG_SIZE / 2, WORKER_IMG_SIZE / 2, 90, 0, Math.PI * 2);
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#111111';
  ctx.stroke();

  const letter = (nickname || 'T').trim().charAt(0).toUpperCase() || 'T';
  ctx.font = 'bold 118px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, WORKER_IMG_SIZE / 2, WORKER_IMG_SIZE / 2 + 8);
  return c;
}

// === BAT DAU VE MOT LUOT MOI ===
async function startJob(job) {
  if (holdTimer) {
    clearTimeout(holdTimer);
    holdTimer = null;
  }
  stopSaturn3D();

  activeJob = job;
  pendingLines = [];
  workerDone = false;
  drawnLines = 0;
  finishTriggered = false;
  currentSegment = null;

  const numPins = Number(settings.numPins) || 200;
  if (job.tier === 'vip') {
    targetTotalLines = Number(settings.vipLines) || 2500;
  } else if (job.tier === 'priority') {
    targetTotalLines = Number(settings.priorityLines) || 1900;
  } else {
    targetTotalLines = Number(settings.normalLines) || 1400;
  }

  if (job.styleOverride && job.styleOverride !== 'auto') {
    activeStyle = job.styleOverride;
  } else if (settings.styleMode === 'auto') {
    // Tu dong: Comment thuong = Chi Den sieu net; Hoa Hong & Qua VIP = Chi Mau giong Avatar that!
    activeStyle = job.tier === 'vip' || job.tier === 'priority' ? 'color' : 'classic';
  } else {
    activeStyle = settings.styleMode;
  }

  currentUserCardEl.className = `current-user-card tier-${job.tier}`;
  currentNicknameEl.textContent = job.nickname || job.uniqueId || 'Khán giả';
  currentTriggerEl.textContent = job.triggerText || 'Đang kéo chỉ đan chân dung';

  const spokenName = cleanSpeechName(job.nickname || job.uniqueId);

  if (job.tier === 'vip') {
    currentBadgeEl.textContent = '👑 VIP SIÊU NÉT';
    currentBadgeEl.className = 'tier-badge badge-vip';
    playGiftSound();
    if (job.triggerType !== 'demo') {
      enqueueVoice(`Bắt đầu kéo chỉ vàng VIP cho ${spokenName}!`, 'normal');
    }
  } else if (job.tier === 'priority') {
    currentBadgeEl.textContent = '🌹 ƯU TIÊN';
    currentBadgeEl.className = 'tier-badge badge-priority';
    playGiftSound();
    if (job.triggerType !== 'demo') {
      enqueueVoice(`Tới lượt ưu tiên của ${spokenName}, bắt đầu đan chân dung!`, 'normal');
    }
  } else if (job.triggerType === 'comment') {
    currentBadgeEl.textContent = '💬 BÌNH LUẬN';
    currentBadgeEl.className = 'tier-badge badge-normal';
    enqueueVoice(`Tiếp theo! Đây là người chơi ${spokenName} đã bình luận! Bắt đầu đan dây!`, 'normal');
  } else if (job.triggerType === 'follow') {
    currentBadgeEl.textContent = '❤️ FOLLOW';
    currentBadgeEl.className = 'tier-badge badge-normal';
    enqueueVoice(`Cảm ơn ${spokenName} đã phô lâu kênh! Bắt đầu đan chân dung!`, 'normal');
  } else {
    currentBadgeEl.textContent = '🧵 ĐAN DÂY';
    currentBadgeEl.className = 'tier-badge badge-normal';
  }

  progressPctEl.textContent = '0%';
  progressLinesEl.textContent = `0 / ${targetTotalLines} sợi`;

  resetArtBoard(activeStyle, numPins);
  showToast(`🧵 Đang kéo chỉ đan cho ${job.nickname}...`, 2000);

  let sourceEl;
  let safeDisplaySrc = IDLE_AVATAR_SVG;
  try {
    sourceEl = await loadImageForArt(job.avatarUrl);
    safeDisplaySrc = sourceEl.src;
  } catch (err) {
    sourceEl = buildFallbackAvatarCanvas(job.nickname);
    safeDisplaySrc = sourceEl.toDataURL('image/png');
  }

  currentAvatarEl.src = safeDisplaySrc;

  // Ve can giua FULL 100% khung 220x220 (khong bi lech goc voi moi loai anh & SVG)
  offscreenCtx.clearRect(0, 0, WORKER_IMG_SIZE, WORKER_IMG_SIZE);
  offscreenCtx.fillStyle = activeStyle === 'gold' ? '#000000' : '#ffffff';
  offscreenCtx.fillRect(0, 0, WORKER_IMG_SIZE, WORKER_IMG_SIZE);

  const sw = sourceEl.naturalWidth || sourceEl.width || WORKER_IMG_SIZE;
  const sh = sourceEl.naturalHeight || sourceEl.height || WORKER_IMG_SIZE;

  if (sw === sh) {
    offscreenCtx.drawImage(sourceEl, 0, 0, WORKER_IMG_SIZE, WORKER_IMG_SIZE);
  } else {
    const side = Math.min(sw, sh);
    const sx = (sw - side) / 2;
    const sy = (sh - side) / 2;
    offscreenCtx.drawImage(sourceEl, sx, sy, side, side, 0, 0, WORKER_IMG_SIZE, WORKER_IMG_SIZE);
  }

  const imgData = offscreenCtx.getImageData(0, 0, WORKER_IMG_SIZE, WORKER_IMG_SIZE);
  // Tao ban sao da tang sac net (Unsharp Mask + Vividness) cho viec nhuom mau 44 diem doc theo soi chi
  sharpArtPixels = buildSharpenedPixels(imgData.data, WORKER_IMG_SIZE);

  // Copy rieng 1 buffer de gui sang Worker (tranh mat sharpArtPixels khi transfer)
  const workerCopy = new Uint8ClampedArray(sharpArtPixels);

  worker.postMessage(
    {
      jobId: job.id,
      rgbaBuffer: workerCopy.buffer,
      numPins,
      maxLines: targetTotalLines,
      mode: activeStyle
    },
    [workerCopy.buffer]
  );
}

// Tang sac net 3x3 (Unsharp Mask) + do tuoi mau cho anh 300x300 de chi tiet nho (mat, nguoi, ao) ro gap 3 lan
function buildSharpenedPixels(src, size) {
  const out = new Uint8ClampedArray(src.length);
  const amount = 0.85;
  const satBoost = 1.16;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      let r = src[idx];
      let g = src[idx + 1];
      let b = src[idx + 2];

      if (x > 0 && x < size - 1 && y > 0 && y < size - 1) {
        const up = idx - size * 4;
        const dn = idx + size * 4;
        const lf = idx - 4;
        const rt = idx + 4;
        const blurR = (src[up] + src[dn] + src[lf] + src[rt] + r * 4) * 0.125;
        const blurG = (src[up + 1] + src[dn + 1] + src[lf + 1] + src[rt + 1] + g * 4) * 0.125;
        const blurB = (src[up + 2] + src[dn + 2] + src[lf + 2] + src[rt + 2] + b * 4) * 0.125;
        r = r + (r - blurR) * amount;
        g = g + (g - blurG) * amount;
        b = b + (b - blurB) * amount;
      }

      const avg = (r + g + b) / 3;
      out[idx] = Math.max(0, Math.min(255, Math.round(avg + (r - avg) * satBoost)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round(avg + (g - avg) * satBoost)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round(avg + (b - avg) * satBoost)));
      out[idx + 3] = 255;
    }
  }
  return out;
}

function sampleArtPixel(artX, artY) {
  if (!sharpArtPixels) return { r: 20, g: 20, b: 20, gray: 20 };
  const ix = Math.max(0, Math.min(WORKER_IMG_SIZE - 1, Math.round((artX / CANVAS_SIZE) * (WORKER_IMG_SIZE - 1))));
  const iy = Math.max(0, Math.min(WORKER_IMG_SIZE - 1, Math.round((artY / CANVAS_SIZE) * (WORKER_IMG_SIZE - 1))));
  const idx = (iy * WORKER_IMG_SIZE + ix) * 4;
  const r = sharpArtPixels[idx];
  const g = sharpArtPixels[idx + 1];
  const b = sharpArtPixels[idx + 2];
  const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  return { r, g, b, gray };
}

worker.onmessage = function (e) {
  const msg = e.data;
  if (!activeJob || msg.jobId !== activeJob.id) return;

  if (msg.type === 'chunk') {
    for (let i = 0; i < msg.lines.length; i++) {
      pendingLines.push(msg.lines[i]);
    }
  } else if (msg.type === 'done') {
    workerDone = true;
    if (msg.totalLines > 0) {
      targetTotalLines = msg.totalLines;
    }
  } else if (msg.type === 'error') {
    workerDone = true;
    console.error('Worker error:', msg.error);
  }
};

// === GHIM SOI CHI NHUOM 44 DIEM MAU CHINH XAC DOC DAY (SANG NET GAP 3-5 LAN, KHONG LEM MAU NEN) ===
function commitThreadLine(line) {
  const fromPin = pinCoords[line[0]];
  const toPin = pinCoords[line[1]];
  if (!fromPin || !toPin) return;

  const x0 = fromPin.x;
  const y0 = fromPin.y;
  const x1 = toPin.x;
  const y1 = toPin.y;

  artCtx.beginPath();
  artCtx.moveTo(x0, y0);
  artCtx.lineTo(x1, y1);

  if (sharpArtPixels) {
    const grad = artCtx.createLinearGradient(x0, y0, x1, y1);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = GRADIENT_STOPS;

    if (activeStyle === 'color') {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = sampleArtPixel(x0 + dx * t, y0 + dy * t);
        // Vung chi tiet toi/dam mau co alpha cao hon nhe de mat, toc, dang nguoi sac net noi bat
        const darkness = (255 - px.gray) / 255;
        const a = (0.28 + darkness * 0.24).toFixed(3);
        grad.addColorStop(t, `rgba(${px.r},${px.g},${px.b},${a})`);
      }
      artCtx.strokeStyle = grad;
      artCtx.lineWidth = 1.18;
    } else if (activeStyle === 'gold') {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = sampleArtPixel(x0 + dx * t, y0 + dy * t);
        const bright = px.gray / 255;
        const a = (0.02 + Math.pow(bright, 1.15) * 0.46).toFixed(3);
        grad.addColorStop(t, `rgba(253,212,92,${a})`);
      }
      artCtx.strokeStyle = grad;
      artCtx.lineWidth = 1.05;
    } else {
      // Classic Den/Trang sieu net: chi dam o vung toi (mat/toc/vien), nhat mem o vung da sang
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = sampleArtPixel(x0 + dx * t, y0 + dy * t);
        const dark = (255 - px.gray) / 255;
        const a = (0.02 + Math.pow(dark, 1.1) * 0.48).toFixed(3);
        grad.addColorStop(t, `rgba(12,15,22,${a})`);
      }
      artCtx.strokeStyle = grad;
      artCtx.lineWidth = 1.02;
    }
  } else {
    artCtx.strokeStyle = 'rgba(12,16,24,0.22)';
    artCtx.lineWidth = 1.0;
  }

  artCtx.stroke();
}

function drawPinSpark() {
  needleCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  if (pinSpark && pinSpark.life > 0) {
    needleCtx.save();
    needleCtx.beginPath();
    needleCtx.arc(pinSpark.x, pinSpark.y, 4 + (1 - pinSpark.life) * 14, 0, Math.PI * 2);
    needleCtx.strokeStyle =
      activeStyle === 'gold'
        ? `rgba(253, 224, 71, ${pinSpark.life})`
        : `rgba(254, 44, 85, ${pinSpark.life})`;
    needleCtx.lineWidth = 2.6;
    needleCtx.stroke();
    needleCtx.restore();
    pinSpark.life -= 0.14;
  }
}

function takeNextSegment() {
  while (pendingLines.length > 0) {
    const line = pendingLines.shift();
    const fromPin = pinCoords[line[0]];
    const toPin = pinCoords[line[1]];
    if (fromPin && toPin) {
      return {
        line,
        fromPin,
        toPin,
        color: line[2] || null,
        progress: 0
      };
    }
  }
  return null;
}

function completeCurrentJob() {
  if (!activeJob || finishTriggered) return;
  finishTriggered = true;
  currentSegment = null;
  needleCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  drawSpoolOnPath();

  totalDrawnSession++;
  drawnCountEl.textContent = String(totalDrawnSession);

  progressPctEl.textContent = '100%';
  progressLinesEl.textContent = `${drawnLines} sợi hoàn tất`;

  const isVip = activeJob.tier === 'vip';
  playCompleteChime(isVip);
  spawnCelebration(isVip);
  startSaturn3D(activeJob.tier);
  showToast(`✨ Hoàn thành chân dung ${activeJob.nickname}!`, 3500);

  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 160;
  thumbCanvas.height = 160;
  const tCtx = thumbCanvas.getContext('2d');
  tCtx.drawImage(artCanvas, 0, 0, 160, 160);
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.82);

  const finishedJobId = activeJob.id;
  const holdMs = Math.max(1500, (Number(settings.holdFinishedSec) || 4.5) * 1000);

  holdTimer = setTimeout(() => {
    holdTimer = null;
    activeJob = null;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'job_finished', jobId: finishedJobId, thumbnailDataUrl }));
    }
  }, holdMs);
}

// === VONG LAP CHUYEN DONG MUOT THEO THOI GIAN THUC (SOI / GIAY) ===
function animationLoop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  if (activeJob && !finishTriggered) {
    // So soi chi can di qua trong frame nay dua tren cai dat drawSpeed (tuy chinh tu do 1 -> 2000 soi/giay)
    const linesPerSec = Math.max(1, Math.min(2000, Number(settings.drawSpeed) || 35));
    let budget = linesPerSec * dt;

    let didUpdate = false;
    while (budget > 0) {
      if (!currentSegment) {
        currentSegment = takeNextSegment();
        if (!currentSegment) break;
      }

      const remaining = 1 - currentSegment.progress;
      if (budget >= remaining) {
        // Cuon chi da chay het tu Dinh A den Dinh B -> ghim soi chi & moc dinh!
        budget -= remaining;
        commitThreadLine(currentSegment.line);
        drawnLines++;
        didUpdate = true;

        const dx = currentSegment.toPin.x - currentSegment.fromPin.x;
        const dy = currentSegment.toPin.y - currentSegment.fromPin.y;
        const chordNorm = Math.min(1, Math.hypot(dx, dy) / (BOARD_RADIUS * 2));
        spoolAngle += 0.45 + chordNorm * 0.4;
        pinSpark = { x: currentSegment.toPin.x, y: currentSegment.toPin.y, life: 1 };
        playThreadPullSound(chordNorm);

        currentSegment = null;
      } else {
        // Cuon chi dang chay doc tren duong dan (0 -> 1)
        currentSegment.progress += budget;
        spoolAngle += budget * 1.8;
        budget = 0;
        didUpdate = true;
      }
    }

    if (didUpdate || currentSegment) {
      const pct = Math.min(99, Math.round((drawnLines / Math.max(1, targetTotalLines)) * 100));
      progressPctEl.textContent = `${pct}%`;
      progressLinesEl.textContent = `${drawnLines} / ${targetTotalLines} sợi`;
      drawPinSpark();
      drawSpoolOnPath();
    } else if (workerDone && pendingLines.length === 0) {
      completeCurrentJob();
    }
  } else {
    drawPinSpark();
  }

  updateAndDrawSaturn3D(dt);
  updateAndDrawFx();
  requestAnimationFrame(animationLoop);
}

requestAnimationFrame(animationLoop);

// === CAP NHAT GIAO DIEN HANG DOI & PHONG TRANH ===
function renderQueue(queue) {
  queueCountEl.textContent = `${queue.length} người`;
  queueStripEl.innerHTML = '';

  if (!queue || queue.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'queue-empty';
    empty.textContent = 'Chưa có ai chờ — Comment ngay để được đan dây!';
    queueStripEl.appendChild(empty);
    return;
  }

  const maxShow = 6;
  queue.slice(0, maxShow).forEach((item) => {
    const chip = document.createElement('div');
    chip.className = `queue-chip tier-${item.tier}`;

    const img = document.createElement('img');
    img.src = item.avatarUrl
      ? item.avatarUrl.startsWith('data:') || item.avatarUrl.startsWith('/')
        ? item.avatarUrl
        : `/api/avatar-proxy?url=${encodeURIComponent(item.avatarUrl)}`
      : IDLE_AVATAR_SVG;
    img.onerror = () => {
      img.src = IDLE_AVATAR_SVG;
    };

    const label = document.createElement('span');
    const prefix = item.tier === 'vip' ? '👑 ' : item.tier === 'priority' ? '🌹 ' : '';
    label.textContent = `${prefix}${item.nickname || item.uniqueId}`;

    chip.appendChild(img);
    chip.appendChild(label);
    queueStripEl.appendChild(chip);
  });
}

function renderGallery(gallery) {
  galleryStripEl.innerHTML = '';
  const slots = 5;
  for (let i = 0; i < slots; i++) {
    const item = gallery && gallery[i];
    const slot = document.createElement('div');
    slot.className = 'gallery-slot';

    const wrap = document.createElement('div');
    wrap.className = `gallery-thumb-wrap${item && item.tier === 'vip' ? ' vip' : ''}`;

    if (item && item.thumbnailDataUrl) {
      const img = document.createElement('img');
      img.src = item.thumbnailDataUrl;
      wrap.appendChild(img);
    } else {
      wrap.textContent = '🧵';
    }

    const name = document.createElement('div');
    name.className = 'gallery-name';
    name.textContent = item ? item.nickname : 'Trống';

    slot.appendChild(wrap);
    slot.appendChild(name);
    galleryStripEl.appendChild(slot);
  }
}

function updateRulesBanner() {
  const kw = (settings.triggerKeyword || '').trim();
  const cmtText = kw ? `💬 Comment "${kw}" để lên tranh` : '💬 Comment bất kỳ để lên tranh';
  const giftText = `🌹 Tặng quà vẽ MÀU NGAY • 👑 ≥${settings.vipCoins || 10} xu VIP Siêu Nét`;
  ctaRulesEl.innerHTML = `<span>${cmtText}</span><span class="rule-vip">${giftText}</span>`;
}

function updateLiveStatus(status) {
  if (!status) return;
  const isLive = Boolean(status.connected);
  demoPillEl.classList.toggle('hidden-on-live', isLive);
}

// === KET NOI WEBSOCKET ===
function connectWS() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${protocol}//${location.host}?role=game`);

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      switch (msg.type) {
        case 'init':
          settings = { ...settings, ...msg.settings };
          updateLiveStatus(msg.status);
          updateRulesBanner();
          renderQueue(msg.queue || []);
          renderGallery(msg.recentGallery || []);
          resetArtBoard(settings.styleMode === 'gold' ? 'gold' : 'classic', settings.numPins || 200);
          layoutBoardPerfectly();
          if (msg.current) {
            startJob(msg.current);
          } else {
            ws.send(JSON.stringify({ type: 'request_next_if_idle' }));
          }
          break;

        case 'status':
          updateLiveStatus(msg.status);
          break;

        case 'settings':
          settings = { ...settings, ...msg.settings };
          updateRulesBanner();
          break;

        case 'queue_update':
          renderQueue(msg.queue || []);
          break;

        case 'gallery_update':
          renderGallery(msg.recentGallery || []);
          break;

        case 'start_job':
          startJob(msg.job);
          break;

        case 'skip_current':
          if (holdTimer) {
            clearTimeout(holdTimer);
            holdTimer = null;
          }
          stopSaturn3D();
          activeJob = null;
          pendingLines = [];
          workerDone = false;
          finishTriggered = false;
          currentSegment = null;
          drawSpoolOnPath();
          ws.send(JSON.stringify({ type: 'request_next_if_idle' }));
          break;

        case 'gift_banner':
          showGiftAlert(msg.text);
          playGiftSound();
          break;

        case 'voice_announce':
          enqueueVoice(msg.text, msg.priority || 'normal');
          break;
      }
    } catch (err) {
      console.error('WS parse error', err);
    }
  };

  ws.onclose = () => {
    setTimeout(connectWS, 2000);
  };
}

resetArtBoard('classic', 200);
renderGallery([]);
layoutBoardPerfectly();
connectWS();
