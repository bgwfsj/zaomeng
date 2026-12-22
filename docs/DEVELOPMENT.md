# 梦游者 · 开发文档

"梦游者"是一个纯前端单页 App（自包含 HTML，可离线运行），用"熟悉又陌生"的语料碎片
自动生成一段没有标点的梦境文字；已封装安卓 WebView 壳 APK，支持应用内在线更新。

## 目录结构

```
src/                 源码（只改这里，生成文件不直接编辑）
  index.html         HTML 骨架（唤醒幕 / 主界面 / 各底部 sheet / 更新弹层）
  css/style.css      全部样式（深蓝夜空 + 光晕 + 星尘 + 宋体全屏居中）
  js/
    corpus.js        语料占位符 __BASE_CORPUS_MAP__ / __PERSONAL_SEED__ / __K_PERSONAL_SEED__（构建时注入；版本号 __APP_VERSION__ 来自 bridge.js）
    engine.js        梦的引擎：分句清洗 / 顶针衔接 / 无标点一句一行
    bridge.js        原生桥 NativeBridge + 备份 Backups + 在线更新（APP_VERSION）
    app.js           业务逻辑：状态 / 做梦 / 喂它 / 做梦人 / 历史 / 声音 / 氛围
梦游者.html          构建产物：自包含单文件（打包时同步到 APK assets/index.html）
语料/
  基础/              基础语料（7 个 txt，所有做梦人共享，构建时合并内嵌）
  个人/              角色 k 的初始个人语料种子（git 忽略，不入库；无文件则 k 为空）
  1997-2026时代记忆/  用户提供的 10 份时代记忆原始素材
  整理过程/           时代记忆清洗脚本与中间产物（cleaned / 原始备份 / 清洗报告）
MengApk/             安卓 WebView 壳工程（app/src/main/assets/index.html 为打包页面）
  app/build.gradle   versionCode / versionName、release 签名配置（signing.properties 不入库）
  app/src/main/java/com/bgwfsj/mengyouzhe/
    MainActivity     WebView + 通知权限 + JS 桥 + 返回键（onKeyDown → window.mzOnBack）
    Bridge           backupSave/List/Restore/Delete + checkUpdate + startUpdate + toast
    BackupStore      备份文件存储（filesDir/backups，只保留最近 2 份）
    Updater          查 GitHub Releases（API→网页降级）、下载、SHA-256 校验、FileProvider 安装
    Notifications    更新下载/完成/失败的通知（标准 NotificationCompat）
keystore/            release 签名密钥（git 忽略，含 README.txt 记录口令）
_tools/
  build-release.ps1  构建单文件 → 同步 assets → Gradle assembleRelease（正式签名）
  verify.ps1         一键验证：构建 + JS 语法 + 无头 Chrome 回归
  verify-apk.ps1     产物校验：签名证书 / 包内页面 hash / 版本号
  verify-inject.js   无头回归注入脚本（唤醒→做梦→再梦替换→断言）
  release-gh.ps1     从 Windows 凭据管理器读取 gh 令牌后执行 gh 命令
docs/                本文档 + HANDOFF.md
```

## 常用命令

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File build.ps1                         # 构建单文件
powershell -NoProfile -ExecutionPolicy Bypass -File _tools\verify.ps1                 # 一键验证（构建+回归）
powershell -NoProfile -ExecutionPolicy Bypass -File _tools\build-release.ps1          # 打包 APK
powershell -NoProfile -ExecutionPolicy Bypass -File _tools\verify-apk.ps1             # 校验 APK
```

## 数据模型

本地存储键：`mengyouzhe_v1`，一次存整个 state：

```js
{
  dreamers: [
    { id: 'u_me', name: '我', personal: 空, inputs: [], dreamLog: [] },  // 空角色
    { id: 'u_k',  name: 'k',  personal: 种子语料, inputs: [], dreamLog: [] }   // 带个人语料
  ],  // 每个做梦人独立；旧存档打开时自动迁移成这个结构
  currentId: 'u_me',
  settings: { sound: true }
}
```

- `personal`：当前做梦人自己的个人语料（喂它输入 + 导入长文都进这里；基础语料所有做梦人共享固定）。
- `inputs`：喂它输入的历史（梦史"喂"页）；`dreamLog`：每次做梦的完整文本（梦史"梦"页，最多 200 条）。
- 做梦引擎：基础语料 + 个人语料（权重 2）拆成短分句，一句 = 1–3 个分句顶针衔接（尾字接首字）；带话入睡的那句只作独立开头出现一次，不再混进普通碎片池；重建语料做 150ms 防抖，拖动滑块不卡。
  无标点、一句一行、每句 ≥5 字，一次 80–180 字（约半屏到一屏）；部分行随机高亮 1–3 个字。
- 备份数据 = `{ app:'梦游者', version, exportedAt, state }`（即整个 state 的 JSON）。

## 页面与交互

- **唤醒幕**：深色半透明幕，点击"唤醒它"→ 淡出，但不会自动做梦；再点底部「再梦」才梦第一段。
- **主界面**：梦境文字全屏居中、逐行浮现；底部按钮：喂它（主）/ 再梦 / 一梦不醒 / 读 / 史。
- **点一次梦一次**：每次点击只梦一次并停下；再点新的 → 旧的整段替换（不追加、不自动续梦）。
- **喂它**：底部 sheet 输入你梦到了什么 → 追加进当前做梦人的个人语料并带着它做梦；不输入则随机做梦。
- **做梦人**（设置）：默认两个角色「我」（初始个人语料为空）与「k」（初始含 `语料/个人/*.txt` 注入的语料）；
  可切换、新建；每个做梦人语料/梦史互相独立。旧存档（没有 k 角色）打开时自动迁移：语料移到 k，「我」保持干净。
- **导入长文**：文件选择器读 .txt（UTF-8 优先，乱码自动试 GB18030）→ 追加进当前做梦人的个人语料。
- **声音**：WebAudio 合成雨、风、低音垫与随机风铃；开关持久化。
- **读**：SpeechSynthesis 中文女声朗读最近一次梦。
- **历史**：梦 / 喂 两个标签，倒序展示。
- **备份恢复**：设置页「恢复最近备份」→ 读取最近一份备份（原生 filesDir/backups，网页预览降级 localStorage）→ 二次确认后整体覆盖语料、梦史与设置。
- **后台处理**：切后台时停朗读、把正在浮现的梦一次性落定并记入梦史、暂停「一梦不醒」；回前台恢复氛围音频并按需要继续连梦。
- **在线更新**：打包后启动静默检查；设置页"检查更新"手动检查；发现新版本弹底部 sheet（稍后 / 立即更新）；
  立即更新先自动备份（失败则取消），再交给原生下载（通知栏进度）→ SHA-256 校验 → 系统安装器。
- **返回键**：Android 返回键 → `window.mzOnBack` → 有打开的 sheet 就关闭它。

## 原生桥 / 备份 / 更新架构

- **JS 桥**：原生以 `@JavascriptInterface` 挂到 `window.AppNative`；JS 统一走 `NativeBridge.call`，
  回调经 `window.onBridgeResult(cbId, payload)` 回传。浏览器预览时 `NativeBridge.ok=false`，自动降级
  （备份存 localStorage `meng_backups`、更新提示"打包后可用"）。
- **备份**：`Backups.save` 原生优先（`filesDir/backups`，只保留最近 2 份），浏览器降级 localStorage。
  更新前自动备份；更新失败不会动存档。
- **在线更新**：打开 App 后 JS 静默调 `checkUpdate` → 原生查 GitHub Releases（API 优先，403/拦截自动降级
  网页接口 expanded_assets）→ 有新版本时 JS 弹底部 sheet → "立即更新"先 `backups.save`（失败则取消）→
  `startUpdate` 下载（通知栏进度）→ SHA-256 校验（API 通道有 digest 时）→ FileProvider 调系统安装器。
- **发版**：`Updater.java` 的 OWNER/REPO 指向 GitHub `bgwfsj/zaomeng`（仓库需为 public，App 内免 token
  查 `/releases/latest`）；Release 附件命名 `bu-<版本>.apk`（纯 ASCII）。签名密钥 `keystore/meng-release.jks`
  （git 忽略，永久不变，换证书会要求卸载重装）。

## 回归验证

`_tools\verify.ps1`：构建单文件 → node --check 语法 → 无头 Chrome 注入脚本跑流程
（唤醒→做梦→再梦替换→断言无标点/每句≥5 字/无 sep/两次快照 children 变化）→ 输出 ALL CHECKS PASSED。

## 发版清单（每版必做）

1. 同步版本号：`src/js/bridge.js`（APP_VERSION）、`MengApk/app/build.gradle`
   （versionCode+1、versionName）、`MainActivity.VERSION_NAME`。
2. `verify.ps1` 页面回归全 PASS → `build-release.ps1` 打包 → `verify-apk.ps1` 校验
   （签名证书 SHA-256 与上版一致、包内页面 hash 一致、版本号正确）。
3. 复制产物：`梦游者.apk`（当前）、`梦游者-v<版本>.apk`（留档）、`bu-<版本>.apk`（上传件）；
   旧 `梦游者-v<上一版>.apk` 移入 `历史版本/发布包归档/`。
4. git add/commit/tag v<版本> → push → GitHub Release（上传 `bu-<版本>.apk`）。