(function () {
'use strict';

// ---------- 状态 ----------
const LS_KEY = 'mengyouzhe_v1';
let buildTick = 0;
const DREAM_DEFAULTS = {
  length: 130, chain: 60, clauses: 3, fragment: 12, personal: 2,
  order: 1, minWords: 5, maxWords: 20, reuse: 1,
  chainFail: 0, seedTimes: 1, strangeness: 40,
  speed: 700, highlight: 2, hlLines: 1, rhythm: 40, stanza: 0, autoGap: 7,
  categories: { '电影台词': true, '歌词': true, '古典诗词': true, '教材与老师': true, '流行作家': true, '时代记忆': true, '书籍摘录': true }
};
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
let backupContent = null;
let pendingDream = null;
let historyTab = 'dreams';
let toastTimer = null;
let masterGain = null;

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
    dreamers: [
      { id: 'u_me', name: '我', personal: PERSONAL_SEED_TEXT, inputs: [], dreamLog: [] },
      { id: 'u_k', name: 'k', personal: K_PERSONAL_SEED_TEXT, inputs: [], dreamLog: [] }
    ],
    currentId: 'u_me',
    settings: { sound: true, ambient: 50, dream: freshDreamDefaults() }
  };
}
function freshDreamDefaults() {
  const d = Object.assign({}, DREAM_DEFAULTS);
  d.categories = Object.assign({}, DREAM_DEFAULTS.categories);
  return d;
}
function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.dreamers) || s.dreamers.length === 0) return defaultState();
    const mig = migrateDreamers(s.dreamers, s.currentId);
    s.dreamers = mig.dreamers;
    s.currentId = mig.currentId;
    if (!s.settings) s.settings = { sound: true };
    if (typeof s.settings.ambient !== 'number') s.settings.ambient = 50;
    const savedDream = s.settings.dream || {};
    const dream = Object.assign({}, DREAM_DEFAULTS, savedDream);
    dream.categories = Object.assign({}, DREAM_DEFAULTS.categories, savedDream.categories || {});
    s.settings.dream = dream;
    return s;
  } catch (e) { return defaultState(); }
}
// ---------- 角色迁移：旧存档 → 「我」(空) + 「k」(带私人语料) ----------
function migrateDreamers(dreamers, currentId) {
  const nonEmpty = function (d) { return d && (d.personal || '').replace(/\s/g, '').length > 0; };
  const uMe = dreamers.find(function (d) { return d.id === 'u_me'; });
  const uK = dreamers.find(function (d) { return d.id === 'u_k'; });
  const others = dreamers.filter(function (d) { return d.id !== 'u_me' && d.id !== 'u_k'; });

  // 已经是最新结构（我=空、k 存在）→ 不动
  if (uK && uMe && !nonEmpty(uMe)) return { dreamers: dreamers, currentId: currentId };

  // 「我」：空角色；若旧存档把语料存在了我身上 → 移给 k，我保持干净
  const me = uMe ? Object.assign({}, uMe) : { id: 'u_me', name: '我', personal: '', inputs: [], dreamLog: [] };
  let k = uK ? Object.assign({}, uK) : null;
  let donorId = null;

  if (nonEmpty(me)) {
    if (!k) k = { id: 'u_k', name: 'k', personal: '', inputs: [], dreamLog: [] };
    k.personal = (k.personal || '') + me.personal;
    k.inputs = (k.inputs || []).concat(me.inputs || []);
    k.dreamLog = (k.dreamLog || []).concat(me.dreamLog || []);
    me.personal = '';
    me.inputs = [];
    me.dreamLog = [];
    donorId = me.id;
  } else if (!k) {
    const donor = others.find(nonEmpty);
    if (donor) {
      k = { id: 'u_k', name: 'k', personal: donor.personal, inputs: donor.inputs || [], dreamLog: donor.dreamLog || [] };
      donorId = donor.id;
      others.splice(others.indexOf(donor), 1);
    } else {
      k = { id: 'u_k', name: 'k', personal: K_PERSONAL_SEED_TEXT, inputs: [], dreamLog: [] };
    }
  }

  const out = [me, k];
  others.forEach(function (d) { out.push(d); });

  let nextId = currentId;
  if (donorId && nextId === donorId) nextId = 'u_k'; // 你本来在的那个角色变成了 k
  if (!out.some(function (d) { return d.id === nextId; })) nextId = 'u_me';
  if (nextId === 'u_k' && !nonEmpty(out[1])) nextId = 'u_me'; // k 空着就别默认停在它身上
  return { dreamers: out, currentId: nextId };
}
function saveState() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  } catch (e) {
    toast('本地存储写入失败，可能是空间已满；请删掉一些梦史或备份后重试');
  }
}
function cur() {
  return state.dreamers.find(function (d) { return d.id === state.currentId; }) || state.dreamers[0];
}
function dreamParams() { return state.settings.dream; }
function enabledBaseText() {
  const cats = dreamParams().categories || DREAM_DEFAULTS.categories;
  const parts = [];
  Object.keys(BASE_CORPUS_MAP).forEach(function (k) {
    if (cats[k]) parts.push(BASE_CORPUS_MAP[k]);
  });
  return parts.join('\n');
}
function buildEngine() { return buildChain(enabledBaseText(), cur().personal, dreamParams()); }
// 参数连续变化时别每次都全量拆语料；停手 150ms 后再重建
function scheduleRebuild(delay) {
  const token = ++buildTick;
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(function () {
    if (token !== buildTick) return;
    chain = buildEngine();
  }, (typeof delay === 'number') ? delay : 150);
}
let rebuildTimer = null;

// ---------- 做梦 ----------
function dreamLength() {
  const len = dreamParams().length || 130;
  return Math.round(len * (0.8 + Math.random() * 0.4)); // 目标字数 ±20%
}

function splitDream(s) {
  return String(s).split('\n').map(function (x) { return x.trim(); }).filter(function (x) { return x; });
}

function highlightLine(line, n) {
  if (!n) return line;
  const chars = [];
  for (let i = 0; i < line.length; i++) if (!/[,.;?!]/.test(line[i])) chars.push(i);
  if (chars.length < 4) return line;
  const count = Math.min(n, chars.length - 2);
  const picks = new Set();
  while (picks.size < count) {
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
  pendingDream = text;
  const box = byId('dream');
  box.innerHTML = '';
  byId('empty-hint').style.display = 'none';
  const wrap0 = byId('dream-wrap');
  if (wrap0) wrap0.scrollTop = 0;
  stopSpeak();
  lastDream = text;
  const lines = splitDream(text);
  const dp = dreamParams();
  const speed = dp.speed || 700;
  const rhythm = (typeof dp.rhythm === 'number') ? dp.rhythm : 40;
  const stanza = (typeof dp.stanza === 'number') ? dp.stanza : 0;
  const hlN = (typeof dp.highlight === 'number') ? dp.highlight : 2;
  const gap = (dp.autoGap || 7) * 1000;
  const hlCount = Math.min((typeof dp.hlLines === 'number') ? dp.hlLines : 1, lines.length);
  const hlSet = new Set();
  while (hlSet.size < hlCount) hlSet.add(Math.floor(Math.random() * lines.length));
  let i = 0;
  function next() {
    if (i >= lines.length) { finish(); return; }
    if (stanza > 0 && i > 0 && i % stanza === 0) {
      const g = document.createElement('p');
      g.className = 'gap';
      box.appendChild(g);
    }
    const p = document.createElement('p');
    p.innerHTML = hlSet.has(i) ? highlightLine(lines[i], hlN) : lines[i];
    box.appendChild(p);
    requestAnimationFrame(function () { p.classList.add('show'); });
    const wrap = byId('dream-wrap');
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
    i++;
    typeTimers.push(setTimeout(next, speed * (1 + (Math.random() * 2 - 1) * rhythm / 100)));
  }
  function finish() {
    typing = false;
    pendingDream = null;
    logDream(text);
    if (autoOn) {
      autoTimer = setTimeout(function () {
        if (document.hidden) return;
        startDream();
      }, gap * (0.7 + Math.random() * 0.6));
    }
  }
  next();
}
function startDream(seedText) {
  if (typing) { toast('还在梦里'); return; }
  presentDream(dreamOnce(chain, dreamLength(), seedText, dreamParams()));
}

// 切后台时，把正在浮现的梦一次性落定，回来不会看到半截
function finishDreamNow() {
  if (!typing || !pendingDream) return;
  clearTypeTimers();
  const text = pendingDream;
  pendingDream = null;
  presentDreamDone(text);
  logDream(text);
}
function presentDreamDone(text) {
  const box = byId('dream');
  box.innerHTML = '';
  byId('empty-hint').style.display = 'none';
  const lines = splitDream(text);
  const dp = dreamParams();
  const hlN = (typeof dp.highlight === 'number') ? dp.highlight : 2;
  const hlCount = Math.min((typeof dp.hlLines === 'number') ? dp.hlLines : 1, lines.length);
  const hlSet = new Set();
  while (hlSet.size < hlCount) hlSet.add(Math.floor(Math.random() * lines.length));
  lines.forEach(function (line, i) {
    const p = document.createElement('p');
    p.innerHTML = hlSet.has(i) ? highlightLine(line, hlN) : line;
    p.classList.add('show');
    box.appendChild(p);
  });
  const wrap = byId('dream-wrap');
  if (wrap) wrap.scrollTop = 0;
  typing = false;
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

document.addEventListener('visibilitychange', function () {
  if (document.hidden) {
    stopSpeak();
    clearAutoTimer();
    finishDreamNow();
    return;
  }
  if (state.settings.sound && actx && actx.state === 'suspended') { try { actx.resume(); } catch (e) {} }
  if (autoOn && !typing) startDream(); // 回前台继续一梦不醒
});

byId('btn-history').addEventListener('click', function () {
  historyTab = 'dreams';
  renderHistory();
  openSheet('sheet-history');
});
byId('btn-settings').addEventListener('click', function () {
  loadLatestBackup(false, function (b) {
    const d = byId('backup-desc');
    if (d) d.textContent = b ? fmtBackupMeta(b) : '暂无备份';
  });
  renderDreamers();
  renderAbout();
  renderDreamSliders();
  renderCategoryToggles();
  renderAmbient();
  byId('sound-desc').textContent = state.settings.sound ? '开' : '关';
  byId('page-settings').classList.add('open');
});
byId('btn-settings-back').addEventListener('click', function () {
  byId('page-settings').classList.remove('open');
});
byId('btn-sound-row').addEventListener('click', toggleSound);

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
  const cats = dreamParams().categories || DREAM_DEFAULTS.categories;
  const onCount = Object.keys(BASE_CORPUS_MAP).filter(function (k) { return cats[k]; }).length;
  const total = Object.keys(BASE_CORPUS_MAP).length;
  byId('about').innerHTML = '梦游者 · v' + APP_VERSION + (NativeBridge.ok ? '' : ' 网页预览版') + '<br>基础语料 · ' + onCount + '/' + total + ' 门类在梦<br>做梦人 · ' + esc(cur().name) + ' · 个人语料 ' + n + ' 字';
}


// ---------- 梦境参数设置 ----------
function dreamFmt(key, v) {
  if (key === 'length') return v + ' 字';
  if (key === 'chain') return v + '%';
  if (key === 'order') return v === 2 ? '2 字' : '1 字';
  if (key === 'clauses') return v + ' 块';
  if (key === 'minWords') return v + ' 字';
  if (key === 'maxWords') return v + ' 字';
  if (key === 'fragment') return v + ' 字';
  if (key === 'personal') return v + ' 倍';
  if (key === 'reuse') return v ? '允许' : '不重复';
  if (key === 'chainFail') return v ? '另起一句' : '随机跳走';
  if (key === 'seedTimes') return v + ' 次';
  if (key === 'strangeness') return v + '%';
  if (key === 'speed') return v + ' ms';
  if (key === 'rhythm') return v + '%';
  if (key === 'highlight') return v ? v + ' 字' : '不亮';
  if (key === 'hlLines') return v ? v + ' 行' : '无';
  if (key === 'stanza') return v ? '每 ' + v + ' 行' : '无';
  if (key === 'autoGap') return v + ' 秒';
  return String(v);
}
function renderCategoryToggles() {
  const list = byId('cat-list');
  if (!list) return;
  const cats = dreamParams().categories || DREAM_DEFAULTS.categories;
  list.innerHTML = '';
  Object.keys(BASE_CORPUS_MAP).forEach(function (k) {
    const on = !!cats[k];
    const wrap = document.createElement('div');
    wrap.className = 'row cat-row' + (on ? ' on' : '');
    const main = document.createElement('button');
    main.type = 'button';
    main.className = 'cat-main';
    main.innerHTML = esc(k) + '<span class="row-desc">' + (on ? '开' : '关') + '</span>';
    main.addEventListener('click', function () {
      cats[k] = !cats[k];
      scheduleRebuild(0);
      saveState();
      renderCategoryToggles();
    });
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'reset-btn';
    reset.textContent = '默认';
    reset.addEventListener('click', function (e) {
      e.stopPropagation();
      if (cats[k]) return;
      cats[k] = true;
      scheduleRebuild(0);
      saveState();
      renderCategoryToggles();
      toast(k + ' 已恢复默认');
    });
    wrap.appendChild(main);
    wrap.appendChild(reset);
    list.appendChild(wrap);
  });
}
function renderDreamSliders() {
  const d = dreamParams();
  const rows = [
    ['slider-dream-length', 'val-dream-length', d.length],
    ['slider-dream-chain', 'val-dream-chain', d.chain],
    ['slider-dream-order', 'val-dream-order', d.order],
    ['slider-dream-clauses', 'val-dream-clauses', d.clauses],
    ['slider-dream-minWords', 'val-dream-minWords', d.minWords],
    ['slider-dream-maxWords', 'val-dream-maxWords', d.maxWords],
    ['slider-dream-fragment', 'val-dream-fragment', d.fragment],
    ['slider-dream-personal', 'val-dream-personal', d.personal],
    ['slider-dream-reuse', 'val-dream-reuse', d.reuse],
    ['slider-dream-chainFail', 'val-dream-chainFail', d.chainFail],
    ['slider-dream-seedTimes', 'val-dream-seedTimes', d.seedTimes],
    ['slider-dream-strangeness', 'val-dream-strangeness', d.strangeness],
    ['slider-dream-speed', 'val-dream-speed', d.speed],
    ['slider-dream-rhythm', 'val-dream-rhythm', d.rhythm],
    ['slider-dream-highlight', 'val-dream-highlight', d.highlight],
    ['slider-dream-hlLines', 'val-dream-hlLines', d.hlLines],
    ['slider-dream-stanza', 'val-dream-stanza', d.stanza],
    ['slider-dream-autoGap', 'val-dream-autoGap', d.autoGap]
  ];
  rows.forEach(function (r) {
    const s = byId(r[0]), v = byId(r[1]);
    if (s) s.value = r[2];
    if (v) v.textContent = dreamFmt(r[0].replace('slider-dream-', ''), r[2]);
  });
}
function renderAmbient() {
  const v = (typeof state.settings.ambient === 'number') ? state.settings.ambient : 50;
  const s = byId('slider-ambient'), val = byId('val-ambient');
  if (s) s.value = v;
  if (val) val.textContent = v + '%';
}
function bindAmbient() {
  const s = byId('slider-ambient');
  if (!s) return;
  s.addEventListener('input', function () {
    const v = parseInt(s.value, 10);
    state.settings.ambient = v;
    const val = byId('val-ambient');
    if (val) val.textContent = v + '%';
    applyAmbient();
    saveState();
  });
}
function bindResetButtons() {
  document.querySelectorAll('.reset-btn').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      const scope = b.getAttribute('data-scope');
      const key = b.getAttribute('data-key');
      if (scope === 'ambient') {
        state.settings.ambient = 50;
        renderAmbient();
        applyAmbient();
        saveState();
        toast('氛围音量已恢复默认');
      } else if (key && key in DREAM_DEFAULTS) {
        state.settings.dream[key] = DREAM_DEFAULTS[key];
        scheduleRebuild(0);
        renderDreamSliders();
        saveState();
        toast('已恢复默认');
      }
    });
  });
}
function bindDreamSliders() {
  const keys = {
    'slider-dream-length': 'length',
    'slider-dream-chain': 'chain',
    'slider-dream-order': 'order',
    'slider-dream-clauses': 'clauses',
    'slider-dream-minWords': 'minWords',
    'slider-dream-maxWords': 'maxWords',
    'slider-dream-fragment': 'fragment',
    'slider-dream-personal': 'personal',
    'slider-dream-reuse': 'reuse',
    'slider-dream-chainFail': 'chainFail',
    'slider-dream-seedTimes': 'seedTimes',
    'slider-dream-strangeness': 'strangeness',
    'slider-dream-speed': 'speed',
    'slider-dream-rhythm': 'rhythm',
    'slider-dream-highlight': 'highlight',
    'slider-dream-hlLines': 'hlLines',
    'slider-dream-stanza': 'stanza',
    'slider-dream-autoGap': 'autoGap'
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
      if (key === 'fragment' || key === 'personal' || key === 'strangeness') scheduleRebuild();
      saveState();
    });
  });

}
// ---------- 参数说明（问号） ----------
const DREAM_INFO = {
  length: {
    title: '梦的长度',
    desc: '一次做梦一共多少字。字越多，梦越长，占的屏越多。',
    example: '130 字 ≈ 半屏到一屏；300 字会是一整片很沉的长梦。'
  },
  chain: {
    title: '接龙顺滑度',
    desc: '下一块接住上一块结尾的概率。越高越顺、越像原文；越低越跳、越陌生。',
    example: '60% 大约一半句子会首尾相连，像真的在往下说。'
  },
  order: {
    title: '顶针精度',
    desc: '用几个字来接龙：只看尾字，还是看末尾两个字。接的字越多越连贯，但也更容易接不上、掉进随机。',
    example: '1 字：海 → 海边…　2 字：海边 → 边城…'
  },
  clauses: {
    title: '句子长短',
    desc: '一句话由几个碎片拼成。块数越多，一句话越长、越绵。',
    example: '3 块 ≈ 一句话大约 20 字上下。'
  },
  minWords: {
    title: '每句最少字数',
    desc: '每一句话至少要有几个字。太小会碎成渣，太大又拖沓。',
    example: '5 字 → 月光落进窗　15 字 → 一句话拖得很长。'
  },
  fragment: {
    title: '片段长短',
    desc: '语料切成碎片时，一块最长多少字。越短越碎、越不像原话；越长越接近原文。',
    example: '12 字 ≈ 半句原话；20 字就快整句复读了。'
  },
  personal: {
    title: '自己的话浓度',
    desc: '你自己喂的话，进语料池时重复多少遍。越高，梦里越常出现你的话；带话入睡的那句只作开头出现一次，不会被这个倍率放大。',
    example: '2 倍 = 你的话重复两遍混进去，出现机会翻倍。'
  },
  reuse: {
    title: '碎片复用',
    desc: '同一场梦里，同一个碎片能不能出现第二次。允许=偶尔会反复飘过；不重复=尽量不重样。',
    example: '允许 → 月光落进窗 可能再次浮现。'
  },
  speed: {
    title: '浮现速度',
    desc: '每行浮现的间隔。快=急促的梦呓；慢=沉下去，像真的入睡。',
    example: '700 ms ≈ 每行约半秒到一秒。'
  },
  highlight: {
    title: '逐字高亮',
    desc: '每次梦里随机挑一行，亮起几个字（金色微光）。0 = 整场都不亮。',
    example: '2 → 那一行里 2 个字会微微发亮。'
  },
  autoGap: {
    title: '梦与梦的间隔',
    desc: '「一梦不醒」时，两场梦之间的停顿，给你喘息。',
    example: '7 秒 ≈ 实际停约 5 到 9 秒。'
  },
  maxWords: {
    title: '每句最多字数',
    desc: '一句话最多几个字（软上限，单个碎片本身超长时会超一点）。防止句子拖得太长。',
    example: '20 字 ≈ 短偈到中句；40 字 ≈ 一句顶好几行。'
  },
  chainFail: {
    title: '接不上时做法',
    desc: '顶针找不到能接的碎片时：随机跳走=句子继续往前飘；另起一句=这句话在这里结束，下一句重新开头。',
    example: '另起一句 → 梦更像碎片，句子更独立。'
  },
  seedTimes: {
    title: '喂话出现次数',
    desc: '「带着它做梦」时，你的话作为开头出现在前几句话里。',
    example: '2 → 前两句都以你的话开头。'
  },
  strangeness: {
    title: '陌生度',
    desc: '越低越干净精炼，越像整理过的句子；越高越保留原生态的口癖、重复和半句话，更像从没人念过的碎片。',
    example: '40% 是默认；30% 更工整，70% 更碎、更陌生。'
  },
  hlLines: {
    title: '高亮行数',
    desc: '每场梦里亮起几行金色微光（每行亮的字数由「逐字高亮」控制）。0 = 整场不亮。',
    example: '2 → 随机两行会发亮。'
  },
  rhythm: {
    title: '节奏抖动',
    desc: '浮现间隔的随机程度。0% = 匀速浮现，像钟摆；越高越忽快忽慢，像呼吸。',
    example: '40% ≈ 现在的默认。'
  },
  stanza: {
    title: '段间留白',
    desc: '每几行插一个空行，像诗的段落，中间停半拍。0 = 不留白。',
    example: '每 4 行一留白 → 梦更有节奏。'
  },
  ambient: {
    title: '氛围音量',
    desc: '雨、风、低音垫、风铃的总音量。0 = 静音氛围（梦照常）。',
    example: '50% ≈ 现在的默认。'
  }
};
function openInfo(key) {
  const info = DREAM_INFO[key];
  if (!info) return;
  byId('info-title').textContent = info.title;
  byId('info-desc').textContent = info.desc;
  byId('info-example').textContent = info.example;
  openSheet('sheet-info');
}
function bindInfoButtons() {
  document.querySelectorAll('.info-btn').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      openInfo(b.getAttribute('data-key'));
    });
  });
}
byId('btn-info-close').addEventListener('click', closeSheets);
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
function restoreBackupData(obj) {
  if (!obj || !Array.isArray(obj.dreamers) || obj.dreamers.length === 0) throw new Error('bad backup');
  const mig = migrateDreamers(obj.dreamers, obj.currentId);
  const saved = obj.settings || {};
  const dream = Object.assign({}, DREAM_DEFAULTS, saved.dream || {});
  dream.categories = Object.assign({}, DREAM_DEFAULTS.categories, (saved.dream || {}).categories || {});
  state = {
    dreamers: mig.dreamers,
    currentId: mig.currentId,
    settings: { sound: saved.sound !== false, ambient: (typeof saved.ambient === 'number') ? saved.ambient : 50, dream: dream }
  };
  chain = buildEngine();
  saveState();
}

function applyBackupContent(content) {
  let obj = null;
  try {
    obj = (typeof content === 'string') ? JSON.parse(content) : content;
  } catch (e) { throw new Error('parse'); }
  if (!obj || !obj.state) throw new Error('format');
  restoreBackupData(obj.state);
  renderDreamers();
  renderDreamSliders();
  renderCategoryToggles();
  renderAmbient();
  renderHistory();
  updateCounts();
  renderAbout();
  byId('sound-desc').textContent = state.settings.sound ? '开' : '关';
}

function loadLatestBackup(forDisplay, cb) {
  if (NativeBridge.ok) {
    NativeBridge.call('backupList', [], function (r) {
      if (!r || !r.ok || !r.backups || !r.backups.length) { cb(null, null); return; }
      const b = r.backups[0];
      NativeBridge.call('backupRestore', [b.name], function (rr) {
        if (!rr || !rr.ok) { cb(null, null); return; }
        cb(b, rr.content);
      });
    });
    return;
  }
  let backups = [];
  try { backups = JSON.parse(localStorage.getItem('meng_backups') || '[]'); } catch (e) { backups = []; }
  if (!backups.length) { cb(null, null); return; }
  cb(backups[0], backups[0].data);
}

function fmtBackupMeta(b) {
  if (!b) return '';
  const t = b.date || Date.now();
  return fmtTime(t) + ' · ' + Math.round((b.size || 0) / 1024) + ' KB';
}

byId('btn-restore-backup').addEventListener('click', function () {
  loadLatestBackup(true, function (b, content) {
    if (!b) { toast('还没有备份'); return; }
    byId('backup-info').textContent = '备份时间 · ' + fmtBackupMeta(b) + ' · 当前做梦人 ' + cur().name;
    backupContent = content;
    openSheet('sheet-backup');
  });
});
byId('btn-backup-ok').addEventListener('click', function () {
  if (!backupContent) { closeSheets(); toast('备份内容已失效，请重试'); return; }
  try {
    applyBackupContent(backupContent);
    closeSheets();
    toast('已恢复备份');
  } catch (e) {
    closeSheets();
    toast('备份格式异常，无法恢复');
  }
});
byId('btn-backup-cancel').addEventListener('click', function () {
  backupContent = null;
  closeSheets();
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
function applyAmbient() {
  if (!masterGain) return;
  const amb = (typeof state.settings.ambient === 'number') ? state.settings.ambient : 50;
  masterGain.gain.value = 0.4 * (amb / 50);
}
function ensureSound() {
  if (!state.settings.sound) return;
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); }
  catch (e) { return; }
  const ctx = actx;
  const master = ctx.createGain();
  masterGain = master;
  const amb = (typeof state.settings.ambient === 'number') ? state.settings.ambient : 50;
  master.gain.value = 0.4 * (amb / 50);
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
bindResetButtons();
bindAmbient();
bindInfoButtons();
const updDesc = byId('update-desc');
if (updDesc) updDesc.textContent = 'v' + APP_VERSION;

// 原生桥：把内部工具暴露给 bridge.js 与 MainActivity
window.mzGetState = function () { return state; };
window.mzToast = toast;
window.mzOpenSheet = openSheet;
window.mzCloseSheets = closeSheets;
window.mzOnBack = function () {
  const pg = byId('page-settings');
  if (pg && pg.classList.contains('open')) { pg.classList.remove('open'); return; }
  if (document.querySelector('.sheet.open')) closeSheets();
};
const veil = byId('veil');
if (veil) {
  veil.addEventListener('click', function () {
    veil.classList.add('hidden');
    ensureSound();
  });
} else {
  ensureSound();
}
// 打包后（原生桥可用）静默检查一次更新
if (NativeBridge.ok) setTimeout(function () { checkForUpdate(false); }, 1600);
})();

