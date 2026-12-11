(function () {
'use strict';

// ---------- 状态 ----------
const LS_KEY = 'mengyouzhe_v1';
const DREAM_DEFAULTS = { length: 130, chain: 60, clauses: 3, fragment: 12, personal: 2 };
const DREAM_LOG_CAP = 200;

let state = loadState();
let chain = buildEngine();
let typing = false;
let typeTimers = [];
let autoOn = false;
let autoTimer = null;
let lastDream = '';
let speaking = false;
let confirmAction = null;
let historyTab = 'dreams';
let toastTimer = null;

// ---------- 基础工具 ----------
function byId(id) { return document.getElementById(id); }
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function isToday(ts) {
  const d = new Date(ts), n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}
function fmtTime(ts) {
  const d = new Date(ts);
  const p = function (x) { return String(x).padStart(2, '0'); };
  return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function toast(msg) {
  const t = byId('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove('on'); }, 1800);
}

// ---------- 状态存取 ----------
function defaultState() {
  return {
    dreamers: [{ id: 'u_me', name: '我', personal: PERSONAL_SEED_TEXT, inputs: [], dreamLog: [] }],
    currentId: 'u_me',
    settings: { sound: true, dream: Object.assign({}, DREAM_DEFAULTS) }
  };
}
function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.dreamers) || s.dreamers.length === 0) return defaultState();
    if (!s.settings) s.settings = { sound: true };
    s.settings.dream = Object.assign({}, DREAM_DEFAULTS, s.settings.dream || {});
    return s;
  } catch (e) { return defaultState(); }
}
function saveState() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
function cur() {
  return state.dreamers.find(function (d) { return d.id === state.currentId; }) || state.dreamers[0];
}
function dreamParams() { return state.settings.dream; }
function buildEngine() { return buildChain(BASE_CORPUS_TEXT, cur().personal, dreamParams()); }

// ---------- 做梦 ----------
function dreamLength() {
  const len = dreamParams().length || 130;
  return Math.round(len * (0.8 + Math.random() * 0.4)); // 目标字数 ±20%
}

function splitDream(s) {
  return String(s).split('\n').map(function (x) { return x.trim(); }).filter(function (x) { return x; });
}

function highlightLine(line) {
  const chars = [];
  for (let i = 0; i < line.length; i++) if (!/[,.;?!]/.test(line[i])) chars.push(i);
  if (chars.length < 4) return line;
  const n = 1 + Math.floor(Math.random() * 3); // 1–3 个字
  const picks = new Set();
  const limit = Math.min(n, chars.length - 2);
  while (picks.size < limit) {
    picks.add(chars[1 + Math.floor(Math.random() * (chars.length - 2))]);
  }
  let out = '';
  for (let i = 0; i < line.length; i++) {
    out += picks.has(i) ? '<span class="hl">' + line[i] + '</span>' : line[i];
  }
  return out;
}

function logDream(text) {
  const c = cur();
  c.dreamLog.push({ text: text, time: Date.now() });
  if (c.dreamLog.length > DREAM_LOG_CAP) c.dreamLog = c.dreamLog.slice(-DREAM_LOG_CAP);
  saveState();
  updateCounts();
}

function clearTypeTimers() {
  typeTimers.forEach(function (t) { clearTimeout(t); });
  typeTimers = [];
}
function clearAutoTimer() {
  if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
}


function presentDream(text) {
  clearTypeTimers();
  typing = true;
  const box = byId('dream');
  box.innerHTML = '';
  byId('empty-hint').style.display = 'none';
  const wrap0 = byId('dream-wrap');
  if (wrap0) wrap0.scrollTop = 0;
  lastDream = text;
  stopSpeak();
  const lines = splitDream(text);
  const hlAt = lines.length > 1 ? Math.floor(Math.random() * lines.length) : 0;
  let i = 0;
  function next() {
    if (i >= lines.length) { finish(); return; }
    const p = document.createElement('p');
    p.innerHTML = i === hlAt ? highlightLine(lines[i]) : lines[i];
    box.appendChild(p);
    requestAnimationFrame(function () { p.classList.add('show'); });
    const wrap = byId('dream-wrap');
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
    i++;
    typeTimers.push(setTimeout(next, 420 + Math.random() * 500));
  }
  function finish() {
    typing = false;
    logDream(text);
    if (autoOn) {
      autoTimer = setTimeout(function () {
        if (document.hidden) return;
        startDream();
      }, 5000 + Math.random() * 5000);
    }
  }
  next();
}
function startDream(seedText) {
  if (typing) { toast('还在梦里'); return; }
  presentDream(dreamOnce(chain, dreamLength(), seedText, dreamParams()));
}

function feedPersonal(text) {
  const c = cur();
  c.personal = (c.personal || '') + cleanText(text);
  c.inputs.push({ text: text, time: Date.now() });
  if (c.inputs.length > DREAM_LOG_CAP) c.inputs = c.inputs.slice(-DREAM_LOG_CAP);
  chain = buildEngine();
  saveState();
}

// ---------- 弹层 ----------
function openSheet(id) {
  closeSheets();
  byId('mask').classList.add('on');
  byId(id).classList.add('open');
}
function closeSheets() {
  byId('mask').classList.remove('on');
  document.querySelectorAll('.sheet.open').forEach(function (s) { s.classList.remove('open'); });
}
byId('mask').addEventListener('click', closeSheets);
document.querySelectorAll('.sheet-handle').forEach(function (h) {
  h.addEventListener('click', closeSheets);
});

// ---------- 打开时：你梦到了什么 ----------
function openDialog() {
  byId('dialog-input').value = '';
  byId('dialog-note').textContent = '做梦人 · ' + cur().name;
  openSheet('sheet-dialog');
}
byId('dialog-input').addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    byId('btn-dream-with').click();
  }
});
byId('btn-dream-with').addEventListener('click', function () {
  closeSheets();
  ensureSound();
  const v = byId('dialog-input').value.trim();
  if (v) {
    feedPersonal(v);
    toast('它记住了你的梦');
    startDream(v);
  } else {
    toast('那就让它随便梦一段');
    startDream();
  }
});
byId('btn-dream-random').addEventListener('click', function () {
  closeSheets();
  ensureSound();
  startDream();
});

// ---------- 底部控制 ----------
byId('btn-dream').addEventListener('click', function () {
  ensureSound();
  startDream();
});
byId('btn-feed').addEventListener('click', openDialog);

// ---------- 一梦不醒：连续做梦 ----------
function updateAutoBtn() {
  const b = byId('btn-autodream');
  if (!b) return;
  if (autoOn) { b.classList.add('on'); b.textContent = '不醒了'; }
  else { b.classList.remove('on'); b.textContent = '一梦不醒'; }
}
byId('btn-autodream').addEventListener('click', function () {
  autoOn = !autoOn;
  if (!autoOn) clearAutoTimer();
  updateAutoBtn();
  if (autoOn && !typing) startDream();
});

// ---------- 朗读：中文机械女声（打包后走原生 TTS，网页预览降级 speechSynthesis） ----------
let ttsWatchdog = null;
function armTtsWatchdog() {
  clearTimeout(ttsWatchdog);
  ttsWatchdog = setTimeout(function () {
    if (NativeBridge.ok) NativeBridge.call('stopSpeak', [], function () {});
    speaking = false;
    updateReadBtn();
  }, 5 * 60 * 1000);
}
function pickZhVoice() {
  const vs = ('speechSynthesis' in window) ? speechSynthesis.getVoices() : [];
  const zh = vs.filter(function (v) { return /zh|cmn|chinese/i.test(v.lang + ' ' + v.name); });
  const female = zh.filter(function (v) { return /female|女|xiaoyan|huihui|yaoyao|meijia|tingting/i.test(v.name); });
  return female[0] || zh[0] || null;
}
function updateReadBtn() {
  const b = byId('btn-read');
  if (!b) return;
  if (speaking) { b.classList.add('on'); b.textContent = '停'; }
  else { b.classList.remove('on'); b.textContent = '读'; }
}
function stopSpeak() {
  clearTimeout(ttsWatchdog);
  if (NativeBridge.ok) {
    NativeBridge.call('stopSpeak', [], function () { speaking = false; updateReadBtn(); });
    return;
  }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  speaking = false;
  updateReadBtn();
}
const TTS_ERR_MSG = {
  'tts-init-failed': '语音引擎启动失败：请到系统「文字转语音」设置里启用语音引擎并下载中文语音包后重试',
  'zh-voice-unavailable': '没有可用的中文语音，请在系统设置里下载中文语音数据',
  'tts-not-ready': '语音引擎还没准备好，稍后再试',
  'tts-play-error': '朗读失败，请重试',
  'empty-text': '还没有梦可读'
};
function ttsErrMsg(code) {
  if (code && TTS_ERR_MSG[code]) return TTS_ERR_MSG[code];
  return code ? '朗读失败（' + code + '）' : '朗读失败';
}
function speakDream() {
  if (speaking) { stopSpeak(); return; }
  if (!lastDream) { toast('还没有梦可读'); return; }
  const text = splitDream(lastDream).join('，');
  if (NativeBridge.ok) {
    speaking = true;
    updateReadBtn();
    armTtsWatchdog();
    NativeBridge.call('speak', [text], function (r) {
      if (!r || !r.ok) {
        clearTimeout(ttsWatchdog);
        speaking = false;
        updateReadBtn();
        toast(ttsErrMsg(r && r.error));
      }
    });
    return;
  }
  if (!('speechSynthesis' in window)) { toast('这台设备不支持朗读'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  u.rate = 0.95;
  u.pitch = 1.05;
  const voice = pickZhVoice();
  if (voice) u.voice = voice;
  u.onend = function () { speaking = false; updateReadBtn(); };
  u.onerror = function () { speaking = false; updateReadBtn(); };
  speaking = true;
  updateReadBtn();
  try { speechSynthesis.speak(u); }
  catch (e) { stopSpeak(); toast('朗读失败'); }
}
window.mzOnTts = function (state) {
  if (state === 'done' || state === 'error' || state === 'stop') {
    clearTimeout(ttsWatchdog);
    speaking = false;
    updateReadBtn();
  }
};
byId('btn-read').addEventListener('click', speakDream);
if ('speechSynthesis' in window && speechSynthesis.onvoiceschanged !== undefined) {
  speechSynthesis.onvoiceschanged = function () { /* 语音列表异步加载，朗读时会自动挑中文女声 */ };
}

byId('btn-history').addEventListener('click', function () {
  historyTab = 'dreams';
  renderHistory();
  openSheet('sheet-history');
});
byId('btn-settings').addEventListener('click', function () {
  renderDreamers();
  renderAbout();
  renderDreamSliders();
  byId('sound-desc').textContent = state.settings.sound ? '开' : '关';
  openSheet('sheet-settings');
});byId('btn-sound-row').addEventListener('click', toggleSound);

// ---------- 在线更新（原生 App 打包后可用）----------
byId('btn-check-update').addEventListener('click', function () { checkForUpdate(true); });
byId('btn-update-later').addEventListener('click', closeSheets);
byId('btn-update-now').addEventListener('click', function () {
  closeSheets();
  if (pendingUpdate) startUpdate(pendingUpdate);
});

// ---------- 设置 ----------
function renderDreamers() {
  const list = byId('dreamer-list');
  list.innerHTML = '';
  state.dreamers.forEach(function (d) {
    const item = document.createElement('div');
    item.className = 'dreamer-item' + (d.id === cur().id ? ' current' : '');
    item.innerHTML = '<span class="name">' + esc(d.name) + '</span><span class="mark">' + (d.id === cur().id ? '正在做梦' : '') + '</span>';
    item.addEventListener('click', function () {
      state.currentId = d.id;
      chain = buildEngine();
      saveState();
      renderDreamers();
      renderAbout();
      toast('现在做梦的是 · ' + d.name);
    });
    list.appendChild(item);
  });
}
function renderAbout() {
  const n = (cur().personal || '').replace(/\s/g, '').length;
  byId('about').innerHTML = '梦游者 · v' + APP_VERSION + (NativeBridge.ok ? '' : ' 网页预览版') + '<br>基础语料 · 电影 / 诗 / 书 / 歌 / 时代<br>做梦人 · ' + esc(cur().name) + ' · 个人语料 ' + n + ' 字';
}


// ---------- 梦境参数设置 ----------
function dreamFmt(key, v) {
  if (key === 'length') return v + ' 字';
  if (key === 'chain') return v + '%';
  if (key === 'clauses') return v + ' 块';
  if (key === 'fragment') return v + ' 字';
  if (key === 'personal') return v + ' 倍';
  return String(v);
}
function renderDreamSliders() {
  const d = dreamParams();
  const rows = [
    ['slider-dream-length', 'val-dream-length', d.length],
    ['slider-dream-chain', 'val-dream-chain', d.chain],
    ['slider-dream-clauses', 'val-dream-clauses', d.clauses],
    ['slider-dream-fragment', 'val-dream-fragment', d.fragment],
    ['slider-dream-personal', 'val-dream-personal', d.personal]
  ];
  rows.forEach(function (r) {
    const s = byId(r[0]), v = byId(r[1]);
    if (s) s.value = r[2];
    if (v) v.textContent = dreamFmt(r[0].replace('slider-dream-', ''), r[2]);
  });
}
function bindDreamSliders() {
  const keys = {
    'slider-dream-length': 'length',
    'slider-dream-chain': 'chain',
    'slider-dream-clauses': 'clauses',
    'slider-dream-fragment': 'fragment',
    'slider-dream-personal': 'personal'
  };
  Object.keys(keys).forEach(function (id) {
    const el = byId(id);
    if (!el) return;
    el.addEventListener('input', function () {
      const key = keys[id];
      const v = parseInt(el.value, 10);
      state.settings.dream[key] = v;
      const valEl = byId(id.replace('slider-', 'val-'));
      if (valEl) valEl.textContent = dreamFmt(key, v);
      chain = buildEngine(); // 片段长短 / 个人权重变了要重新拆语料
      saveState();
    });
  });
  const reset = byId('btn-dream-reset');
  if (reset) reset.addEventListener('click', function () {
    state.settings.dream = Object.assign({}, DREAM_DEFAULTS);
    chain = buildEngine();
    renderDreamSliders();
    saveState();
    toast('梦境参数已恢复默认');
  });
}
byId('btn-add-dreamer').addEventListener('click', function () {
  byId('new-name').value = '';
  openSheet('sheet-new');
});
byId('btn-new-ok').addEventListener('click', function () {
  const name = byId('new-name').value.trim();
  if (!name) { toast('给它一个名字'); return; }
  state.dreamers.push({ id: 'u_' + Date.now(), name: name, personal: '', inputs: [], dreamLog: [] });
  state.currentId = state.dreamers[state.dreamers.length - 1].id;
  chain = buildEngine();
  saveState();
  closeSheets();
  renderDreamers();
  renderAbout();
  toast('新的做梦人 · ' + name);
});
byId('btn-new-cancel').addEventListener('click', closeSheets);

// ---------- 导入：进入当前做梦人自己的个人语料 ----------
byId('btn-import').addEventListener('click', function () {
  byId('file-import').click();
});
byId('file-import').addEventListener('change', function () {
  const f = byId('file-import').files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = function () {
    const buf = reader.result;
    let text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    const bad = (text.match(/\uFFFD/g) || []).length;
    if (bad > 0 && bad > text.length * 0.02) {
      try { text = new TextDecoder('gb18030', { fatal: false }).decode(buf); } catch (e) { /* 保持 utf-8 */ }
    }
    text = text.replace(/^\uFEFF/, '').trim();
    if (!text) { toast('读不到内容'); return; }
    feedPersonal(text);
    renderAbout();
    toast('已喂给 · ' + cur().name);
  };
  reader.readAsArrayBuffer(f);
  byId('file-import').value = '';
});

// ---------- 清空 ----------
byId('btn-clear-log').addEventListener('click', function () {
  confirmSheet('清空梦史', '梦会忘，但也可以从头再梦。', function () {
    cur().dreamLog = [];
    saveState();
    updateCounts();
    renderHistory();
    toast('梦史已清空');
  });
});
byId('btn-clear-personal').addEventListener('click', function () {
  confirmSheet('清空个人语料', '它会忘记你喂过的一切，只剩基础语料。', function () {
    cur().personal = '';
    chain = buildEngine();
    saveState();
    renderAbout();
    toast('个人语料已清空');
  });
});
function confirmSheet(title, msg, fn) {
  byId('confirm-title').textContent = title;
  byId('confirm-msg').textContent = msg;
  confirmAction = fn;
  openSheet('sheet-confirm');
}
byId('btn-confirm-ok').addEventListener('click', function () {
  closeSheets();
  if (confirmAction) { const fn = confirmAction; confirmAction = null; fn(); }
});
byId('btn-confirm-cancel').addEventListener('click', function () {
  confirmAction = null;
  closeSheets();
});

// ---------- 历史 ----------
function renderHistory() {
  const c = cur();
  const data = historyTab === 'dreams' ? c.dreamLog : c.inputs;
  const list = byId('history-list');
  list.innerHTML = '';
  const empty = byId('history-empty');
  if (!data.length) { empty.style.display = 'block'; return; }
  empty.style.display = 'none';
  data.slice().reverse().forEach(function (item) {
    const div = document.createElement('div');
    div.className = 'hitem';
    div.innerHTML = '<span class="htime">' + fmtTime(item.time) + '</span>' + esc(item.text).replace(/\n/g, '<br>');
    list.appendChild(div);
  });
}
byId('tab-dreams').addEventListener('click', function () {
  historyTab = 'dreams';
  byId('tab-dreams').classList.add('active');
  byId('tab-inputs').classList.remove('active');
  renderHistory();
});
byId('tab-inputs').addEventListener('click', function () {
  historyTab = 'inputs';
  byId('tab-inputs').classList.add('active');
  byId('tab-dreams').classList.remove('active');
  renderHistory();
});

// ---------- 计数 ----------
function updateCounts() {
  const total = state.dreamers.reduce(function (s, d) { return s + d.dreamLog.length; }, 0);
  const today = state.dreamers.reduce(function (s, d) {
    return s + d.dreamLog.filter(function (x) { return isToday(x.time); }).length;
  }, 0);
  byId('counts').textContent = '此间共梦 ' + total + ' 次 · 今日 ' + today + ' 次';
}

// ---------- 声音：合成雨、风、风铃 ----------
let actx = null;
function ensureSound() {
  if (!state.settings.sound) return;
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); }
  catch (e) { return; }
  const ctx = actx;
  const master = ctx.createGain();
  master.gain.value = 0.4;
  master.connect(ctx.destination);

  // 雨：白噪声 → 低通，轻微起伏
  const rainBuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const d = rainBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const rainSrc = ctx.createBufferSource();
  rainSrc.buffer = rainBuf; rainSrc.loop = true;
  const rainLP = ctx.createBiquadFilter();
  rainLP.type = 'lowpass'; rainLP.frequency.value = 650;
  const rainGain = ctx.createGain();
  rainGain.gain.value = 0.05;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.13;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.02;
  lfo.connect(lfoGain); lfoGain.connect(rainGain.gain);
  rainSrc.connect(rainLP); rainLP.connect(rainGain); rainGain.connect(master);
  rainSrc.start(); lfo.start();

  // 风：噪声 → 带通，中心频率缓慢扫频
  const windSrc = ctx.createBufferSource();
  windSrc.buffer = rainBuf; windSrc.loop = true;
  const windBP = ctx.createBiquadFilter();
  windBP.type = 'bandpass'; windBP.Q.value = 0.7;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.02;
  const wLfo = ctx.createOscillator();
  wLfo.frequency.value = 0.05;
  const wLfoGain = ctx.createGain();
  wLfoGain.gain.value = 500;
  wLfo.connect(wLfoGain); wLfoGain.connect(windBP.frequency);
  windSrc.connect(windBP); windBP.connect(windGain); windGain.connect(master);
  windSrc.start(); wLfo.start();

  // 低音垫：两个失谐正弦，缓慢呼吸
  const padGain = ctx.createGain();
  padGain.gain.value = 0.04;
  const padLfo = ctx.createOscillator();
  padLfo.frequency.value = 0.07;
  const padLfoG = ctx.createGain();
  padLfoG.gain.value = 0.03;
  padLfo.connect(padLfoG); padLfoG.connect(padGain.gain);
  [55, 55.6, 82.5].forEach(function (f) {
    const o = ctx.createOscillator();
    o.frequency.value = f; o.type = 'sine';
    o.connect(padGain); o.start();
  });
  padGain.connect(master); padLfo.start();

  // 风铃：随机间隔，五声音阶泛音簇
  const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  function bell() {
    const t = ctx.currentTime;
    const n = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator();
      o.frequency.value = notes[Math.floor(Math.random() * notes.length)] * (1 + Math.random() * 0.004);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.03 * Math.random(), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5 + Math.random() * 2);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + 5);
    }
  }
  function bellLoop() { bell(); setTimeout(bellLoop, 4000 + Math.random() * 9000); }
  bellLoop();
}
function stopSound() {
  if (actx) { try { actx.close(); } catch (e) { /* 忽略 */ } actx = null; }
}
function toggleSound() {
  state.settings.sound = !state.settings.sound;
  byId('sound-desc').textContent = state.settings.sound ? '开' : '关';
  saveState();
  if (state.settings.sound) ensureSound();
  else stopSound();
}

// ---------- 氛围：缓缓上升的微光 ----------
const cv = byId('motes');
const c2d = cv.getContext('2d');
let W = 0, H = 0;
const motes = [];
function resizeMotes() {
  W = cv.width = window.innerWidth;
  H = cv.height = window.innerHeight;
}
resizeMotes();
window.addEventListener('resize', resizeMotes);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reducedMotion) {
    for (let i = 0; i < 70; i++) {
    motes.push({
      x: Math.random() * W, y: Math.random() * H,
      r: 0.6 + Math.random() * 1.8,
      vx: (Math.random() - 0.5) * 0.1,
      vy: -(0.03 + Math.random() * 0.18),
      a: 0.15 + Math.random() * 0.45,
      tw: 0.5 + Math.random() * 2.5,
      ph: Math.random() * Math.PI * 2,
      hue: [45, 215, 265, 190][Math.floor(Math.random() * 4)]
    });
  }
  function tickMotes() {
    c2d.clearRect(0, 0, W, H);
    const t = Date.now() / 1000;
    for (const m of motes) {
      m.x += m.vx; m.y += m.vy;
      if (m.y < -10) { m.y = H + 10; m.x = Math.random() * W; }
      if (m.x < -10) m.x = W + 10;
      if (m.x > W + 10) m.x = -10;
      const twinkle = 0.6 + 0.4 * Math.sin(t * m.tw + m.ph);
      c2d.fillStyle = 'hsla(' + m.hue + ',55%,72%,' + (m.a * twinkle) + ')';
      c2d.beginPath();
      c2d.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      c2d.fill();
    }
    requestAnimationFrame(tickMotes);
  }
  tickMotes();tickMotes();
}

// ---------- 启动 ----------
updateCounts();
renderDreamers();
updateAutoBtn();
updateReadBtn();
bindDreamSliders();
const updDesc = byId('update-desc');
if (updDesc) updDesc.textContent = 'v' + APP_VERSION;

// 原生桥：把内部工具暴露给 bridge.js 与 MainActivity
window.mzGetState = function () { return state; };
window.mzToast = toast;
window.mzOpenSheet = openSheet;
window.mzCloseSheets = closeSheets;
window.mzOnBack = function () {
  if (document.querySelector('.sheet.open')) closeSheets();
};
const veil = byId('veil');
if (veil) {
  veil.addEventListener('click', function () {
    veil.classList.add('hidden');
    ensureSound();
    setTimeout(startDream, 500);
  });
} else {
  ensureSound();
  setTimeout(startDream, 350);
}
// 打包后（原生桥可用）静默检查一次更新
if (NativeBridge.ok) setTimeout(function () { checkForUpdate(false); }, 1600);
})();

