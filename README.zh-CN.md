# Tavre

[English](README.md) · **简体中文**

**面向 Chrome / Chromium 新标签页的空间化浏览器工作台。**

在液态玻璃画布（Canvas）上自由排布书签与内置小组件，优雅切换工作区，键盘优先搜索，通过 Dock 或书签库快速启动，并支持无账号 WebDAV 双向同步——本地优先、开箱即零外部网络请求。

[Chrome 网上应用店](https://chromewebstore.google.com/detail/lfnjampjcgghgpapnlpigogekklmdmpg) · [在线网页 Demo](https://fomoxx.github.io/tavre/) · [更新日志](CHANGELOG.md)

![Tavre 工作区预览](docs/screenshots/workspace.png)

## 核心优势

- **无账号跨设备 WebDAV 同步**：无需注册账号，直接通过自建或第三方 WebDAV 服务（`tavre-sync/`）双向同步工作区、固定书签、偏好设置、小组件配置、翻译服务与主题，内置版本向量与可恢复冲突历史。
- **一套基准布局，全屏幕自适应**：画布优先在 100%–80% 范围内等比缩放（同时适配宽高），低于下限时临时生成不滚动的紧凑排布视图，从不篡改用户保存的原始网格坐标。
- **开箱即零外部请求隐私默认值**：安装后默认启用**「默认图标」**（本地绘制首字母圆形图标）、双色氛围 CSS 壁纸、零静态 `host_permissions` 权限，无任何遥测。
- **Apple Liquid Glass 液态玻璃质感**：统一玻璃材质系统（`src/newtab/style/glass.less`）、Chromium 边缘折射滤镜、完整适配深色模式与无障碍偏好（`prefers-reduced-motion` / `prefers-contrast: more`），原生支持中 / 英 / 日三语。

> 目标运行环境：**Chrome / Chromium Manifest V3** 浏览器（依赖 `chrome.bookmarks`、`chrome.tabs`、`chrome.storage.local` 的 `TRUSTED_CONTEXTS` 隔离、`chrome.alarms` 与按域名动态申请的 `optional_host_permissions`）。

## 安装与本地开发

- **从 Chrome 网上应用店安装（推荐）**：[前往 Chrome 网上应用店安装 Tavre](https://chromewebstore.google.com/detail/lfnjampjcgghgpapnlpigogekklmdmpg)
- **在线体验网页 Demo**：[打开交互式网页 Demo](https://fomoxx.github.io/tavre/)（使用公开示例数据，状态保存在浏览器 `localStorage`）

本地开发或从源码构建需要 Node.js 20.19+（推荐 Node 22）及 npm：

```sh
npm install
npm run dev
```

打开 `http://localhost:5173/newtab.html` 即可体验交互式演示版本（使用公开示例书签与工作区，数据保存在 `localStorage`）。

- **加载为 Chrome / Chromium 扩展**：

  ```sh
  npm run build
  ```

  打开 `chrome://extensions`，开启**开发者模式**，点击**加载已解压的扩展程序**并选择 `build/` 目录。

- **构建纯静态网页 Demo**：

  ```sh
  npm run build:demo
  ```

  在 `dist-demo/` 生成可独立部署的静态页面（仓库内置 `.github/workflows/deploy-demo.yml` 支持 GitHub Pages 自动部署）。

## 功能一览

### 空间画布、活的桌面与统一命令栏

- **活的图标（Live Presence）**：画布和底部 Dock 上的网站图标会以严格规范化 URL 感知浏览器运行态——仅当完全一致的网页此刻已打开时亮起绿色微光点，点击直接切回该标签页防重复（按住 `Cmd/Ctrl` 强制新开），绝不拿同域名子页面误劫持首页点击。
- **顶部双胶囊灵动岛、去重与「清桌收纳」**：工作区切换胶囊与标签页胶囊并列组成顶部居中双胶囊灵动岛，实时统计已开标签并提示重复数量；点开即可切换/关闭/固定/拖上画布、一键关闭重复标签页，或一键**「清桌收纳为工作区」**（不污染 Chrome 书签库，天然参与 WebDAV 跨设备同步，支持勾选收纳后关闭以释放内存）。
- **暂存上下文条、智能恢复与转正**：切入清桌暂存工作区时，搜索框下方自然浮现上下文条，支持一键 **「仅补开未开网页」**（自动跳过已开网页）或 **「转为常规工作区」**（亦支持右键工作区标签触发）；工作区中的临时网址还可在卡片右键菜单一键保存到 Chrome 书签。
- **统一命令栏**：居中搜索框外观零膨胀，一次联合检索**已打开标签页 + 工作区 + 工作区临时链接（支持跨工作区定位） + 书签（支持文件夹路径与纯本地拼音首字母匹配）**；输入 `>` 可直接触发一键清桌、去重、立即同步、切换深浅色主题等内置命令。
- 书签支持 `1×1` 标准图标与 `2×1` 宽卡片；内置小组件支持 `2×1` 与 `2×2` 规格。
- 底部 Dock 永不出现横向滚动条，超出宽度的固定书签自动收纳进 `+N` 溢出浮层。

### 内置小组件

在 **设置 → 小组件** 中将小组件放入当前工作区画布，支持网格拖拽及右键配置或调整尺寸：

- **世界时间（World Time）**：内置全球城市离线库并支持夏令时，额外支持可选在线检索（Open-Meteo Geocoding）。
- **时间戳（Timestamp）**：实时 10 位（秒）/ 13 位（毫秒）Unix 时间戳，点击即复制，`2×2` 模式内置双向转换器。
- **倒计时（Countdown）**：支持指定 IANA 时区，以及一次 / 每天 / 每周 / 每月 / 每年重复日程。

### 高可达性的书签夹一键导入工作区

随时从以下多个自然入口把任意浏览器书签文件夹转换为独立画布工作区（最多导入 48 个唯一 HTTP/HTTPS 书签，并自动避开搜索区）：

- 点击顶部工作区切换条 `+` 右侧的**文件夹导入图标**（打开可筛选书签夹弹窗）。
- 右键工作区标签或画布空白处 → **导入为工作区**。
- 打开**全部书签**（书签库），使用顶部提示条、文件夹内横幅或每个文件夹行右侧的**导入**按钮。

### 壁纸图库与「默认图标」隐私档

- **背景壁纸**：在 **设置 → 外观** 选择五款适配浅色与深色的氛围渐变预设（默认、峡湾、沙丘、青岚、棱光），或上传本地图片并调整模糊度（`0–24px`）与压暗度（`0–50%`）。上传图片保存在浏览器本地 IndexedDB（`tavre-wallpapers`），绝不使用外部壁纸图床。
- **网站图标提供商**：默认启用**「默认图标」**（纯本地首字母圆形徽章，零外部请求）。需要彩标时可随时在 **设置 → 常规** 中切换为 **Google Favicon** 或 **favicon.im**。

### 自定义 AI 翻译

在 **设置 → 翻译** 直接填写兼容 OpenAI Chat Completions 规范的接口地址、模型名称、可选 API Key 与系统提示词（支持 `{{sourceLang}}` / `{{targetLang}}` 占位符），在底部 Dock 一键打开翻译窗格并支持快捷键 `⌘/Ctrl + Enter`。

### 本地 JSON 备份与可选明文密钥

在 **设置 → 本地备份** 进行 JSON 导入与导出（`tavre-backup` v1）：

- 严格遵循 `WEBDAV_SYNC_KEYS` 白名单，**WebDAV 账号与密码始终不会被导出或导入**。
- 默认情况下，**导出文件不包含明文翻译 API Key**（便于安全分享配置）；需要完整迁移个人配置时，可显式开启 **「导出时包含明文翻译 API Key」** 开关。

### 快捷键

- `/` 或 `s`：聚焦搜索栏
- `↑` / `↓` + `Enter`：上下选择并打开搜索结果
- `?`：打开设置
- `Ctrl/Cmd + ← / →`：切换工作区
- `Esc`：清空搜索或关闭当前弹窗 / 菜单 / 书签库

## 隐私、WebDAV 同步与外部网络请求说明

Tavre 不含任何统计分析，也不设账号系统；所有扩展数据保存在 `chrome.storage.local`（启用 `TRUSTED_CONTEXTS` 隔离，禁止内容脚本读取）及本地 IndexedDB。

### 外部网络请求清单

| 功能             | 目标地址                        | 触发时机                               | 发送内容                                                                     |
| ---------------- | ------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------- |
| **默认安装状态** | **无任何请求**                  | 初次安装或正常使用时                   | **零外部网络请求**（默认图标为本地绘制，壁纸为本地 CSS 渐变）                |
| 外部网站图标服务 | `www.google.com` / `favicon.im` | 仅当手动切换出「默认图标」时           | 目标域名/Origin（自动跳过 `localhost`、`.local` 与内网 IP）                  |
| 世界时间在线搜索 | `geocoding-api.open-meteo.com`  | 仅在城市搜索输入不少于 2 个字符时      | 城市搜索词与界面语言                                                         |
| WebDAV 同步      | 用户自配置的 WebDAV 地址        | 仅在用户测试、手动同步或开启自动同步时 | `tavre-sync/device-<id>.json`（明文 JSON，含配置但**不含 WebDAV 账号密码**） |
| AI 翻译          | 用户配置的兼容 OpenAI 接口域名  | 仅在点击测试连接或发起翻译时           | 待译文本、目标语言、提示词及用户填写的 API Key                               |

> **网页 Demo 与扩展默认值区别**：Chrome 扩展初次安装默认使用离线「默认图标」（零外部请求）；纯静态在线网页 Demo（`npm run build:demo`）为了直观展示图标效果，默认使用 `favicon.im`，可在 **设置 → 常规** 随时切换。

> **WebDAV 明文存储说明**：你的 WebDAV 登录地址、用户名与密码仅保存在本机，绝不会写入远程文件；但同步至你 WebDAV 服务器中的工作区与设置文件以**明文 JSON** 存储，**包含已填写的翻译服务 API Key**（以便跨设备免重复输入）。请使用受信任的私有 HTTPS WebDAV 服务。

扩展声明的静态权限仅为 `storage`、`bookmarks`、`alarms` 与 `tabs`（`tabs` 仅在本地用于感知已开标签、关闭重复项、清桌收纳与补开未开链接，绝不上传浏览数据），**安装时不请求任何 `host_permissions`**；跨站权限仅在用户操作配置或运行 WebDAV 同步、测试或调用自定义翻译接口时，按目标 Origin 动态申请（`optional_host_permissions: ["https://*/*", "http://*/*"]`）。

## 验证与打包

```sh
npm run format:check
npm run lint
npm test
npm run build
npm run build:demo
npm run test:e2e
npm run zip
```

发行包输出至 `releases/tavre-<version>.zip`。更多开发与安全细节请参阅 [CONTRIBUTING.md](CONTRIBUTING.md)、[SECURITY.md](SECURITY.md)、[CHANGELOG.md](CHANGELOG.md)、[docs/canvas-workspace-plan.md](docs/canvas-workspace-plan.md) 及 [docs/webdav-sync.md](docs/webdav-sync.md)。

基于 [MIT 协议](LICENSE) 开源。
