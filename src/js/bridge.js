// ===== 原生桥（WebView 壳）与备份/在线更新 =====
// 打包后由 MainActivity 挂载 window.AppNative；网页预览时自动降级。
const APP_VERSION = '0.2.3';

const NativeBridge = {
  ok: typeof window.AppNative !== 'undefined' && !!window.AppNative,
  cbSeq: 0,
  call(method, args, cb) {
    if (!this.ok || typeof window.AppNative[method] !== 'function') {
      if (cb) cb({ ok: false, error: 'native-unavailable' });
      return;
    }
    const cbId = 'cb' + (++this.cbSeq);
    window['__bridgeCb' + cbId] = cb || function () {};
    try {
      window.AppNative[method].apply(window.AppNative, (args || []).concat(cbId));
    } catch (e) {
      delete window['__bridgeCb' + cbId];
      if (cb) cb({ ok: false, error: String(e) });
    }
  },
  onResult(cbId, payload) {
    const fn = window['__bridgeCb' + cbId];
    if (!fn) return;
    delete window['__bridgeCb' + cbId];
    try { fn(payload); } catch (e) { console.warn('bridge cb', e); }
  }
};
window.onBridgeResult = function (cbId, payload) { NativeBridge.onResult(cbId, payload); };
// TTS: native in packaged app, speechSynthesis fallback in browser preview
const Tts = {
  speak(text, cb) {
    if (NativeBridge.ok) { NativeBridge.call('speak', [text], cb); return; }
    cb && cb({ ok: false, error: 'native-unavailable' });
  },
  stop(cb) {
    if (NativeBridge.ok) { NativeBridge.call('stopSpeak', [], cb); return; }
    cb && cb({ ok: false, error: 'native-unavailable' });
  }
};

// 备份数据 = 整个应用状态（做梦人 / 个人语料 / 梦史 / 设置）
function backupStamp() {
  const d = new Date();
  const pad = function (n) { return String(n).padStart(2, '0'); };
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
}
function buildBackupData() {
  const st = (typeof window.mzGetState === 'function') ? window.mzGetState() : null;
  return {
    app: '梦游者',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    state: st
  };
}

// 存档备份：原生优先（文件存两份），浏览器预览降级到 localStorage（同样只留两份）
const Backups = {
  save(cb) {
    const json = JSON.stringify(buildBackupData());
    if (NativeBridge.ok) {
      NativeBridge.call('backupSave', [json], function (r) {
        if (r && r.ok) cb && cb(null, (r.backups || []));
        else cb && cb((r && r.error) || 'native-backup-failed');
      });
      return;
    }
    const backups = JSON.parse(localStorage.getItem('meng_backups') || '[]');
    backups.unshift({ name: '梦游者备份-' + backupStamp() + '.json', date: Date.now(), size: json.length, data: json });
    while (backups.length > 2) backups.pop();
    localStorage.setItem('meng_backups', JSON.stringify(backups));
    cb && cb(null, backups);
  }
};

// 在线更新：仅打包后（原生桥可用）自动检测；浏览器预览提示
let pendingUpdate = null;

function checkForUpdate(manual) {
  if (!NativeBridge.ok) {
    if (manual && typeof window.mzToast === 'function') window.mzToast('当前是网页预览，打包成 App 后会自动检测更新');
    return;
  }
  NativeBridge.call('checkUpdate', [], function (r) {
    if (!r || !r.ok) {
      if (manual && typeof window.mzToast === 'function') window.mzToast((r && r.error) || '检查更新失败');
      return;
    }
    if (!r.hasUpdate) {
      if (manual && typeof window.mzToast === 'function') window.mzToast('已是最新版本 v' + APP_VERSION);
      return;
    }
    pendingUpdate = r;
    const t = document.getElementById('update-title');
    const n = document.getElementById('update-notes');
    if (t) t.textContent = '发现新版本 v' + (r.version || '');
    if (n) n.textContent = (r.notes && String(r.notes).trim()) ? r.notes : '更新内容见发布说明';
    if (typeof window.mzOpenSheet === 'function') window.mzOpenSheet('sheet-update');
  });
}

// 立即更新：先自动备份（失败则取消），再交给原生下载安装
function startUpdate(r) {
  if (typeof window.mzToast === 'function') window.mzToast('正在备份存档…');
  Backups.save(function (err) {
    if (err) {
      if (typeof window.mzToast === 'function') window.mzToast('备份失败，已取消更新');
      return;
    }
    NativeBridge.call('startUpdate', [r.url || '', r.sha256 || ''], function (res) {
      if (typeof window.mzToast !== 'function') return;
      if (res && res.ok) window.mzToast('已开始下载更新');
      else window.mzToast((res && res.error) || '更新启动失败');
    });
  });
}