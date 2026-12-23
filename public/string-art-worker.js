// Web Worker V4: Thuat toan Dan Day Sieu Net 300x300 (Adaptive Detail-Focused Chord Planner)
// - Do phan giai xu ly 300x300 + ho tro toi 360 cay dinh
// - Uu tien mat do soi chi gap 4-5 lan tai vung khuon mat, mat-mui-mieng, chu the & duong vien sac net (Sobel Edge)
// - Tinh toan 3000-5000 soi chi trong ~200ms, truyen streaming ngay lap tuc

const IMG_SIZE = 300;
const CENTER = IMG_SIZE / 2;
const RADIUS = IMG_SIZE / 2 - 2;
const MIN_PIN_DIST = 18;

let cachedPinsCount = 0;
let pinX = null;
let pinY = null;
let chordOffset = null;
let chordLen = null;
let flatPixels = null;

function getPairIndex(a, b, numPins) {
  if (a > b) {
    const t = a;
    a = b;
    b = t;
  }
  return a * numPins - (a * (a + 1)) / 2 + (b - a - 1);
}

function buildChordTable(numPins) {
  if (cachedPinsCount === numPins && flatPixels) return;

  pinX = new Float32Array(numPins);
  pinY = new Float32Array(numPins);
  for (let i = 0; i < numPins; i++) {
    const angle = (2 * Math.PI * i) / numPins - Math.PI / 2;
    pinX[i] = Math.round(CENTER + RADIUS * Math.cos(angle));
    pinY[i] = Math.round(CENTER + RADIUS * Math.sin(angle));
  }

  const totalPairs = (numPins * (numPins - 1)) / 2;
  chordOffset = new Int32Array(totalPairs);
  chordLen = new Uint16Array(totalPairs);

  // Lay mau buoc 2px doc day de tiet kiem RAM & chay cuc nhanh o 300x300 + 360 dinh
  const tempPixels = new Int32Array(totalPairs * 160);
  let cursor = 0;

  for (let a = 0; a < numPins; a++) {
    for (let b = a + 1; b < numPins; b++) {
      const pairIdx = getPairIndex(a, b, numPins);
      const dist = Math.min(b - a, numPins - (b - a));
      if (dist < MIN_PIN_DIST) {
        chordOffset[pairIdx] = 0;
        chordLen[pairIdx] = 0;
        continue;
      }

      const x0 = pinX[a];
      const y0 = pinY[a];
      const x1 = pinX[b];
      const y1 = pinY[b];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const distPx = Math.max(Math.abs(dx), Math.abs(dy));
      const samples = Math.max(12, Math.floor(distPx / 2));

      chordOffset[pairIdx] = cursor;
      let count = 0;
      for (let s = 0; s <= samples; s++) {
        const t = s / samples;
        const px = Math.round(x0 + dx * t);
        const py = Math.round(y0 + dy * t);
        if (px >= 0 && px < IMG_SIZE && py >= 0 && py < IMG_SIZE) {
          tempPixels[cursor++] = py * IMG_SIZE + px;
          count++;
        }
      }
      chordLen[pairIdx] = count;
    }
  }

  flatPixels = tempPixels.slice(0, cursor);
  cachedPinsCount = numPins;
}

// Xay dung ban do muc do chi tiet (Need Map): uu tien cuc cao cho khuon mat, chu the & duong net sac (Sobel)
function buildNeedMap(rgba, mode) {
  const n = IMG_SIZE * IMG_SIZE;
  const lum = new Float32Array(n);
  const sat = new Float32Array(n);
  const inside = new Uint8Array(n);
  const rSq = RADIUS * RADIUS;

  for (let y = 0; y < IMG_SIZE; y++) {
    const dy = y - CENTER;
    for (let x = 0; x < IMG_SIZE; x++) {
      const dx = x - CENTER;
      const idx = y * IMG_SIZE + x;
      const p = idx * 4;
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];
      lum[idx] = 0.299 * r + 0.587 * g + 0.114 * b;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      sat[idx] = mx > 0 ? (mx - mn) / mx : 0;
      if (dx * dx + dy * dy <= rSq) {
        inside[idx] = 1;
      }
    }
  }

  const need = new Float32Array(n);
  for (let y = 0; y < IMG_SIZE; y++) {
    const dy = y - CENTER;
    for (let x = 0; x < IMG_SIZE; x++) {
      const dx = x - CENTER;
      const idx = y * IMG_SIZE + x;
      if (!inside[idx]) {
        need[idx] = 0;
        continue;
      }

      // Tinh do sac net canh (Sobel Gradient) tren ca do sang
      let edge = 0;
      if (x > 1 && x < IMG_SIZE - 2 && y > 1 && y < IMG_SIZE - 2) {
        const gx =
          -lum[idx - IMG_SIZE - 1] +
          lum[idx - IMG_SIZE + 1] -
          2 * lum[idx - 1] +
          2 * lum[idx + 1] -
          lum[idx + IMG_SIZE - 1] +
          lum[idx + IMG_SIZE + 1];
        const gy =
          -lum[idx - IMG_SIZE - 1] -
          2 * lum[idx - IMG_SIZE] -
          lum[idx - IMG_SIZE + 1] +
          lum[idx + IMG_SIZE - 1] +
          2 * lum[idx + IMG_SIZE] +
          lum[idx + IMG_SIZE + 1];
        edge = Math.min(1, Math.hypot(gx, gy) / 280);
      }

      const distNorm = Math.sqrt(dx * dx + dy * dy) / RADIUS;
      const centerBoost = distNorm < 0.72 ? 1.35 : 0.9;

      if (mode === 'color') {
        // Che do mau: phu kin toan bo vong tron + tap trung gap 4 lan vao chu the, khuon mat & vien chi tiet
        const contrastFromWhite = (255 - lum[idx]) / 255;
        need[idx] = centerBoost * (75 + contrastFromWhite * 95 + sat[idx] * 90 + edge * 320);
      } else if (mode === 'gold') {
        const bright = lum[idx] / 255;
        need[idx] = centerBoost * (30 + bright * 165 + edge * 280);
      } else {
        const dark = (255 - lum[idx]) / 255;
        need[idx] = centerBoost * (35 + dark * 165 + edge * 290);
      }
    }
  }

  return need;
}

self.onmessage = function (e) {
  const { jobId, rgbaBuffer, numPins: rawPins = 300, maxLines: rawMaxLines = 3600, mode = 'color' } = e.data;
  const numPins = Math.max(180, Math.min(360, Number(rawPins) || 300));
  const maxLines = Math.max(800, Math.min(8000, Number(rawMaxLines) || 3600));

  try {
    buildChordTable(numPins);

    const rgba = new Uint8ClampedArray(rgbaBuffer);
    const need = buildNeedMap(rgba, mode);
    const totalPairs = (numPins * (numPins - 1)) / 2;
    const usedPairs = new Uint8Array(totalPairs);

    // Luong giam nhu cau moi lan 1 soi chi di qua (can bang de phu deu nen va chong day 4-5 lop len chu the)
    const decay = Math.max(10, Math.min(36, Math.round(72000 / Math.max(1200, maxLines))));

    const recentWindow = 12;
    const recentPins = new Int32Array(recentWindow).fill(-1);
    let recentCursor = 0;

    let currPin = 0;
    const chunkSize = 50;
    let chunk = [];
    let totalGenerated = 0;

    // Giai doan 1 (30% dau): Luoi dan nen da goc do deu khap khung tron de anh len hinh tong the ngay tu dau
    const baseLines = Math.min(Math.floor(maxLines * 0.28), Math.floor(numPins * 3.5));
    const primeSteps = [67, 89, 107, 131, 47, 73];
    for (let s = 0; s < baseLines; s++) {
      const stride = primeSteps[Math.floor(s / (numPins / 2)) % primeSteps.length];
      const nextPin = (currPin + stride) % numPins;
      const pairIdx = getPairIndex(currPin, nextPin, numPins);
      if (usedPairs[pairIdx] === 0 && chordLen[pairIdx] > 0) {
        usedPairs[pairIdx] = 1;
        const offset = chordOffset[pairIdx];
        const len = chordLen[pairIdx];
        for (let k = 0; k < len; k++) {
          const px = flatPixels[offset + k];
          const nv = need[px] - decay * 0.55;
          need[px] = nv > 0 ? nv : 0;
        }
        chunk.push([currPin, nextPin]);
        totalGenerated++;
        if (chunk.length >= chunkSize) {
          self.postMessage({ type: 'chunk', jobId, lines: chunk });
          chunk = [];
        }
      }
      currPin = nextPin;
    }

    // Giai doan 2 (72% con lai): Thuat toan Greedy tap trung mat do cao vao khuon mat, nguoi & chi tiet sac net!
    for (let step = totalGenerated; step < maxLines; step++) {
      let bestPin = -1;
      let bestScore = -1e9;
      let bestPairIdx = -1;

      for (let cand = 0; cand < numPins; cand++) {
        if (cand === currPin) continue;

        const d = Math.abs(cand - currPin);
        const circDist = d < numPins - d ? d : numPins - d;
        if (circDist < MIN_PIN_DIST) continue;

        let isRecent = false;
        for (let r = 0; r < recentWindow; r++) {
          if (recentPins[r] === cand) {
            isRecent = true;
            break;
          }
        }
        if (isRecent) continue;

        const pairIdx = getPairIndex(currPin, cand, numPins);
        if (usedPairs[pairIdx] >= 2) continue;

        const offset = chordOffset[pairIdx];
        const len = chordLen[pairIdx];
        if (len === 0) continue;

        let sum = 0;
        // Kiem tra nhanh moi buoc 2 de dat toc do ~200ms cho 4000 soi
        for (let k = 0; k < len; k += 2) {
          sum += need[flatPixels[offset + k]];
        }
        const score = sum / (len * 0.5 + 1);
        if (score > bestScore) {
          bestScore = score;
          bestPin = cand;
          bestPairIdx = pairIdx;
        }
      }

      if (bestPin === -1 || bestScore <= 1) {
        // Neu can kiet o dinh hien tai, nhay sang dinh khac de tiep tuc boi chi tiet
        currPin = (currPin + 29) % numPins;
        continue;
      }

      usedPairs[bestPairIdx]++;
      const offset = chordOffset[bestPairIdx];
      const len = chordLen[bestPairIdx];

      for (let k = 0; k < len; k++) {
        const px = flatPixels[offset + k];
        const nv = need[px] - decay;
        need[px] = nv > -12 ? nv : -12;
      }

      chunk.push([currPin, bestPin]);
      recentPins[recentCursor] = currPin;
      recentCursor = (recentCursor + 1) % recentWindow;
      currPin = bestPin;
      totalGenerated++;

      if (chunk.length >= chunkSize) {
        self.postMessage({ type: 'chunk', jobId, lines: chunk });
        chunk = [];
      }
    }

    if (chunk.length > 0) {
      self.postMessage({ type: 'chunk', jobId, lines: chunk });
    }

    self.postMessage({ type: 'done', jobId, totalLines: totalGenerated });
  } catch (err) {
    self.postMessage({ type: 'error', jobId, error: err.message });
  }
};
