# 梦游者 · 交接文档

当前版本：v0.2.6（2026-12-22）

## 一句话
"梦游者"是一个造梦 App：点一下，它把电影、诗、书、歌词、教材与时代记忆的碎片
重组成一段没有标点、一句一行、"熟悉又陌生"的梦；支持多个做梦人（各自语料独立）、
喂它（把输入写进语料一起做梦）、导入长文、朗读、历史、声音氛围与在线更新。
数据全部存本地，离线可用。

## 交付物
- `梦游者.html`：自包含单文件（约 425KB，浏览器直接打开即用，手机友好）。
- `src/`：模块化源码（模板 + style.css + corpus/engine/bridge/app 四个 JS 模块）。
- `语料/`：基础语料（7 个 txt，约 9.5 万内容字符）、个人语料种子、时代记忆原始素材与清洗过程。
- `MengApk/`：安卓 WebView 壳工程（MainActivity + JS 桥 + 备份 + 在线更新 + 通知），图标深蓝夜空金月亮。
- `梦游者.apk`：当前安装包（v0.2.6，正式签名）；`梦游者-v0.2.6.apk` 留档；`bu-0.2.6.apk` 为 GitHub Release 上传件。
- `keystore/meng-release.jks`：release 签名密钥（git 忽略，永久不变）。
- `_tools/`：verify（构建+无头回归）/ build-release（Gradle 打包）/ verify-apk（产物校验）/ release-gh（gh 发版）。
- 回归：唤醒后不自动梦→手动再梦→替换 + 设置面板 19 滑块 + 问号说明弹层全 PASS；APK 校验：签名证书 + 包内页面 hash + versionName 0.2.5 全 PASS。

## 功能清单
- 唤醒幕：深色半透明幕，点击"唤醒它"只淡出，不会自动做梦；点底部「再梦」才梦第一段。
- 做梦：点一次梦一次，无标点、一句一行；再点新的 → 旧梦整段替换。
- 喂它：底部 sheet 输入 → 追加进当前做梦人个人语料并带着它做梦；不输入则随机做梦。
- 做梦人：默认两个角色「我」（初始个人语料为空）与「k」（初始含 `语料/个人/*.txt` 注入的语料）；
  旧存档（没有 k）打开时自动迁移成这个结构，基础语料对所有做梦人相同，个人语料各自独立。
- 导入长文：把篇幅稍长的 .txt 喂给当前做梦人（UTF-8 优先，乱码自动试 GB18030）。
- 声音：WebAudio 合成雨、风、低音垫与随机风铃；朗读：中文女声读最近一次梦；切后台自动停读、正在浮现的梦一次落定并记入梦史。
- 历史：梦 / 喂 两个标签倒序展示；可清空梦史 / 清空个人语料（sheet 确认）；设置页可「恢复最近备份」。
- 在线更新：打开 App 静默检查 GitHub 新版本；设置页可手动检查；更新前自动备份（失败取消），
  下载走通知栏进度，SHA-256 校验后调用系统安装器。
- 设置（独立全屏页面，非弹层）：做梦人切换/新建、语料门类开关（7 类各自开/关）、梦境参数 19 个滑块（各带 ? 说明与示例）、声音与数据。
- 梦境参数：生成（梦的长度 / 接龙顺滑度 / 顶针精度 1或2字 / 句子长短 / 每句最少·最多字数 / 片段长短 / 自己的话浓度 / 碎片复用 / 接不上时做法 / 喂话出现次数 / 陌生度）+ 呈现（浮现速度 / 节奏抖动 / 逐字高亮 / 高亮行数 / 段间留白 / 梦与梦的间隔）；每个选项旁都有独立的「默认」按钮，只恢复该参数。
- 语料门类：电影台词 / 歌词 / 古典诗词 / 教材与老师 / 流行作家 / 时代记忆 / 书籍摘录，可单独开/关（每类旁也有「默认」按钮回到开），关闭的门类不再入梦（构建时按门类注入）。
- 氛围音量：雨 / 风 / 低音垫 / 风铃的总音量（0–100%，默认 50%）。

## 数据内容
- 基础语料（共享固定）：电影台词、歌词、古典诗词、教材与老师、流行作家、时代记忆（1997-2026）、书籍摘录，
  由构建脚本 `build.ps1` 合并内嵌（`语料/基础/*.txt`，自动排除 cleaned/原始备份/清洗报告）。
- 个人语料：「我」初始为空；「k」初始 = `语料/个人/*.txt`（git 忽略，不入库；无文件则 k 为空）。
  喂它输入与导入长文进入当前做梦人自己的语料（仅存本地，不入库）。
- 引擎：分句清洗（去书名号/破折号/省略号/超长句按词界再切；重复字串按陌生度阈值过滤）→ 顶针衔接（尾字或末尾两字接龙，去重字；可软上限每句字数、接不上时另起一句）→ 无标点一句一行；喂的话可作前 N 句开头，碎片复用策略可调。

## UI 风格（airy-minimal-ui）
深蓝黑底 #05060f + 蓝紫径向光晕 + 70 粒上升星尘；主金 #e8c87a、弱文字 #4b5674；
宋体（Songti SC/STSong/SimSun）全屏居中、逐行浮现；唤醒幕淡出；底部 sheet 弹层；
尊重 prefers-reduced-motion。

## 待办（用户下一阶段）
1. 首次发版：确认创建 GitHub 公开仓库 `bgwfsj/zaomeng` → push → tag v0.1.0 → Release 上传 `bu-0.2.3.apk`。
2. 后续发版：改版本号（bridge.js APP_VERSION、app/build.gradle、MainActivity.VERSION_NAME）→ verify →
   build-release → verify-apk → 复制产物 → git tag → GitHub Release。

## 关键路径
- 构建单文件：`powershell -NoProfile -ExecutionPolicy Bypass -File build.ps1`
- 页面回归：`powershell -NoProfile -ExecutionPolicy Bypass -File _tools\verify.ps1`
- 打包 APK：`powershell -NoProfile -ExecutionPolicy Bypass -File _tools\build-release.ps1`
- 产物校验：`powershell -NoProfile -ExecutionPolicy Bypass -File _tools\verify-apk.ps1`
- 打开预览：直接双击 `梦游者.html`
- 在线更新源：GitHub `bgwfsj/zaomeng` Release（App 内 `Updater.java` 的 OWNER/REPO 常量；仓库需为 public）。