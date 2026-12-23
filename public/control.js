// === BANG DIEU KHIEN STREAMER ===

const gameUrl = `${location.protocol}//${location.host}`;
document.getElementById('game-url-text').textContent = gameUrl;

const statusBanner = document.getElementById('status-banner');
const inputUsername = document.getElementById('input-username');
const inputApiKey = document.getElementById('input-apikey');
const chkShowKey = document.getElementById('chk-show-key');
const ctrlQueueCount = document.getElementById('ctrl-queue-count');
const ctrlQueueList = document.getElementById('ctrl-queue-list');
const currentDrawingBox = document.getElementById('current-drawing-box');
const logBox = document.getElementById('log-box');
const volLabel = document.getElementById('vol-label');
const voiceVolLabel = document.getElementById('voice-vol-label');

let ws = null;
let loadedCustomDataUrl = '';

chkShowKey.addEventListener('change', () => {
  inputApiKey.type = chkShowKey.checked ? 'text' : 'password';
});

document.getElementById('btn-copy-url').addEventListener('click', () => {
  navigator.clipboard.writeText(gameUrl).then(() => {
    alert(`Đã copy link: ${gameUrl}\nBạn dán vào mục Link / Browser Source trong TikTok LIVE Studio hoặc OBS nhé!`);
  });
});

document.getElementById('set-soundVolume').addEventListener('input', (e) => {
  volLabel.textContent = `${Math.round(Number(e.target.value) * 100)}%`;
});

document.getElementById('set-voiceVolume').addEventListener('input', (e) => {
  voiceVolLabel.textContent = `${Math.round(Number(e.target.value) * 100)}%`;
});

// Ap dung toc do ngay lap tuc khi go hoac bam nut chon nhanh
document.getElementById('set-drawSpeed').addEventListener('change', (e) => {
  const spd = Math.max(1, Math.min(2000, Number(e.target.value) || 40));
  e.target.value = spd;
  sendWS({ type: 'update_settings', settings: { drawSpeed: spd } });
});

document.querySelectorAll('.speed-preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    const spd = Number(btn.getAttribute('data-speed')) || 40;
    document.getElementById('set-drawSpeed').value = spd;
    sendWS({ type: 'update_settings', settings: { drawSpeed: spd } });
  });
});

// Doc anh tu may tinh de test
document.getElementById('input-custom-file').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    loadedCustomDataUrl = reader.result;
  };
  reader.readAsDataURL(file);
});

function sendWS(obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

document.getElementById('btn-connect').addEventListener('click', () => {
  sendWS({
    type: 'connect_tiktok',
    username: inputUsername.value.trim(),
    apiKey: inputApiKey.value.trim()
  });
});

document.getElementById('btn-disconnect').addEventListener('click', () => {
  sendWS({ type: 'disconnect_tiktok' });
});

document.getElementById('btn-sim-cmt').addEventListener('click', () => {
  sendWS({ type: 'simulate_event', mode: 'comment' });
});

document.getElementById('btn-sim-rose').addEventListener('click', () => {
  sendWS({ type: 'simulate_event', mode: 'rose' });
});

document.getElementById('btn-sim-vip').addEventListener('click', () => {
  sendWS({ type: 'simulate_event', mode: 'vip_gift' });
});

document.getElementById('btn-sim-voice').addEventListener('click', () => {
  sendWS({ type: 'simulate_event', mode: 'test_voice' });
});

function sendCustomImage(tier) {
  if (!loadedCustomDataUrl) {
    alert('Vui lòng chọn 1 file ảnh từ máy tính trước!');
    return;
  }
  sendWS({
    type: 'simulate_event',
    mode: 'custom_image',
    customData: {
      imageDataUrl: loadedCustomDataUrl,
      nickname: document.getElementById('input-custom-name').value.trim() || 'Ảnh Test',
      tier
    }
  });
}

document.getElementById('btn-send-custom-normal').addEventListener('click', () => sendCustomImage('normal'));
document.getElementById('btn-send-custom-vip').addEventListener('click', () => sendCustomImage('vip'));

document.getElementById('btn-skip').addEventListener('click', () => {
  sendWS({ type: 'skip_current' });
});

document.getElementById('btn-clear-queue').addEventListener('click', () => {
  sendWS({ type: 'clear_queue' });
});

document.getElementById('btn-save-settings').addEventListener('click', () => {
  const newSettings = {
    allowComment: document.getElementById('set-allowComment').checked,
    allowGift: document.getElementById('set-allowGift').checked,
    allowFollow: document.getElementById('set-allowFollow').checked,
    triggerKeyword: document.getElementById('set-triggerKeyword').value.trim(),
    minGiftCoins: Number(document.getElementById('set-minGiftCoins').value) || 1,
    vipCoins: Number(document.getElementById('set-vipCoins').value) || 10,
    styleMode: document.getElementById('set-styleMode').value,
    numPins: Number(document.getElementById('set-numPins').value) || 200,
    drawSpeed: Number(document.getElementById('set-drawSpeed').value) || 28,
    normalLines: Number(document.getElementById('set-normalLines').value) || 1600,
    priorityLines: Number(document.getElementById('set-priorityLines').value) || 2200,
    vipLines: Number(document.getElementById('set-vipLines').value) || 3000,
    holdFinishedSec: Number(document.getElementById('set-holdFinishedSec').value) || 4.5,
    soundEnabled: document.getElementById('set-soundEnabled').checked,
    soundVolume: Number(document.getElementById('set-soundVolume').value),
    voiceEnabled: document.getElementById('set-voiceEnabled').checked,
    voiceVolume: Number(document.getElementById('set-voiceVolume').value),
    vipInterrupt: document.getElementById('set-vipInterrupt').checked,
    autoDemoWhenIdle: document.getElementById('set-autoDemoWhenIdle').checked
  };
  sendWS({ type: 'update_settings', settings: newSettings });
  const btn = document.getElementById('btn-save-settings');
  const old = btn.textContent;
  btn.textContent = '✅ Đã lưu & áp dụng!';
  setTimeout(() => { btn.textContent = old; }, 1400);
});

function fillSettings(s) {
  if (!s) return;
  if (s.username !== undefined && !inputUsername.value) inputUsername.value = s.username;
  if (s.apiKey !== undefined && !inputApiKey.value) inputApiKey.value = s.apiKey;

  document.getElementById('set-allowComment').checked = Boolean(s.allowComment);
  document.getElementById('set-allowGift').checked = Boolean(s.allowGift);
  document.getElementById('set-allowFollow').checked = Boolean(s.allowFollow);
  document.getElementById('set-triggerKeyword').value = s.triggerKeyword || '';
  document.getElementById('set-minGiftCoins').value = s.minGiftCoins ?? 1;
  document.getElementById('set-vipCoins').value = s.vipCoins ?? 10;
  document.getElementById('set-styleMode').value = s.styleMode || 'auto';
  document.getElementById('set-numPins').value = String(s.numPins || 240);
  document.getElementById('set-drawSpeed').value = s.drawSpeed ?? 40;
  document.getElementById('set-normalLines').value = s.normalLines ?? 2000;
  document.getElementById('set-priorityLines').value = s.priorityLines ?? 2800;
  document.getElementById('set-vipLines').value = s.vipLines ?? 3800;
  document.getElementById('set-holdFinishedSec').value = s.holdFinishedSec ?? 4.5;
  document.getElementById('set-soundEnabled').checked = Boolean(s.soundEnabled);
  document.getElementById('set-soundVolume').value = s.soundVolume ?? 0.45;
  volLabel.textContent = `${Math.round((s.soundVolume ?? 0.45) * 100)}%`;
  document.getElementById('set-voiceEnabled').checked = s.voiceEnabled !== false;
  document.getElementById('set-voiceVolume').value = s.voiceVolume ?? 0.9;
  voiceVolLabel.textContent = `${Math.round((s.voiceVolume ?? 0.9) * 100)}%`;
  document.getElementById('set-vipInterrupt').checked = Boolean(s.vipInterrupt);
  document.getElementById('set-autoDemoWhenIdle').checked = Boolean(s.autoDemoWhenIdle);
}

function renderStatus(st) {
  if (!st) return;
  statusBanner.className = 'status-banner';
  if (st.connected) {
    statusBanner.classList.add('online');
    statusBanner.textContent = `🟢 ĐANG KẾT NỐI LIVE: @${st.username} | Room: ${st.roomId} | 👁️ ${st.viewerCount || 0} người xem`;
  } else if (st.connecting) {
    statusBanner.textContent = `🟡 Đang kết nối tới @${st.username}...`;
  } else if (st.error) {
    statusBanner.classList.add('error');
    statusBanner.textContent = `🔴 ${st.error}`;
  } else {
    statusBanner.textContent = `⚪ Chưa kết nối TikTok Live (EulerStream API Key: ${st.apiKeySet ? 'Đã sẵn sàng ✅' : 'Chưa nhập'})`;
  }
}

function renderQueueControl(queue, current) {
  ctrlQueueCount.textContent = String((queue || []).length);
  if (current) {
    const icon = current.tier === 'vip' ? '👑' : current.tier === 'priority' ? '🌹' : '💬';
    currentDrawingBox.textContent = `🎨 Đang đan: ${icon} ${current.nickname} — ${current.triggerText || ''}`;
  } else {
    currentDrawingBox.textContent = '🎨 Đang rảnh (chưa có lượt nào)';
  }

  ctrlQueueList.innerHTML = '';
  if (!queue || queue.length === 0) {
    ctrlQueueList.innerHTML = '<div class="hint" style="padding:8px;">Hàng đợi hiện đang trống.</div>';
    return;
  }

  queue.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = `queue-item ${item.tier}`;
    const icon = item.tier === 'vip' ? '👑' : item.tier === 'priority' ? '🌹' : '💬';
    row.innerHTML = `
      <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
        <strong>#${idx + 1}</strong> ${icon} ${item.nickname} <small style="color:#94a3b8;">(${item.triggerText || item.tier})</small>
      </span>
      <button class="btn btn-slate" style="padding:4px 8px; font-size:11px;">Xóa</button>
    `;
    row.querySelector('button').addEventListener('click', () => {
      sendWS({ type: 'remove_queue_item', jobId: item.id });
    });
    ctrlQueueList.appendChild(row);
  });
}

function appendLog(entry, prepend = true) {
  const div = document.createElement('div');
  div.className = `log-entry ${entry.level || 'info'}`;
  div.textContent = `[${entry.time}] ${entry.text}`;
  if (prepend) {
    logBox.prepend(div);
  } else {
    logBox.appendChild(div);
  }
  while (logBox.children.length > 80) {
    logBox.removeChild(logBox.lastChild);
  }
}

function connectWS() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${protocol}//${location.host}?role=control`);

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      switch (msg.type) {
        case 'init':
          fillSettings(msg.settings);
          renderStatus(msg.status);
          renderQueueControl(msg.queue, msg.current);
          logBox.innerHTML = '';
          (msg.logs || []).forEach((l) => appendLog(l, false));
          break;
        case 'status':
          renderStatus(msg.status);
          break;
        case 'settings':
          fillSettings(msg.settings);
          break;
        case 'queue_update':
          renderQueueControl(msg.queue, msg.current);
          break;
        case 'log':
          appendLog(msg.entry, true);
          break;
      }
    } catch (err) {
      console.error(err);
    }
  };

  ws.onclose = () => {
    statusBanner.className = 'status-banner error';
    statusBanner.textContent = '🔴 Mất kết nối tới Server Local! Hãy kiểm tra cửa sổ CHAY_GAME.bat.';
    setTimeout(connectWS, 2000);
  };
}

connectWS();
