# 自建聊天 APP — 你的聊天记录，只属于你

> 一台 Node 服务器，搭一套类微信 IM：好友、群聊、私聊、在线状态、文件/语音、PWA、管理后台。
> 没有云、没有平台、没有第三条腿——数据全在你自己机器上。
> 系列第四集配套仓库 · [EP1 local-ai-smart-router](https://github.com/cx08080088/local-ai-smart-router) · [EP2 local-llm-tuning](https://github.com/cx08080088/local-llm-tuning) · [EP3 local-comfyui-pack](https://github.com/cx08080088/local-comfyui-pack)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-18+-green)
![Socket.IO](https://img.shields.io/badge/realtime-Socket.IO%204-blue)

## 为什么自己搭

用别人的 IM，聊天记录、好友关系、文件全在对方服务器。想自己掌控，就得把三件事全做一遍：

1. **实时通信** —— 长连接、断线重连、消息确认、去重、离线投递
2. **移动端适配** —— iOS Safari 地址栏一收一放，`vh` 就抖；模态框居中、头像透明度、顶部栏高度，全是坑
3. **部署选型** —— 想上云？Express + Socket.IO 硬塞 Cloudflare Workers，一个 `require_streams is not a function` 就能让你重写两周

这套仓库把**完整源码**（前端 + 服务端）、能抄的配置、踩坑文档全放出来，照着走能少掉一堆头发。

## 技术栈与架构

| 层 | 选型 | 说明 |
|---|---|---|
| 运行时 | Node.js 18+ | 无构建步骤，`npm start` 直接跑 |
| HTTP | Express 4.18 | 静态托管 + `/upload` + `/config/frontend.js` 动态配置 |
| 实时 | Socket.IO 4.7 | WebSocket 优先，polling 兜底 |
| 上传 | multer 2 | 50MB 上限，白名单扩展名 |
| 前端 | 原生 ES Module | `js/` 分层，无框架无打包 |
| PWA | manifest + Service Worker | 可添加到手机桌面，standalone 模式 |
| 管理端 | admin.html | 管理员登录、用户管理、群发、日志 |

```
┌─────────────────────────────────────────────┐
│  浏览器 / 手机 PWA                            │
│  index.html  ── 好友 / 群聊 / 私聊 / 文件      │
│  admin.html  ── 管理后台                      │
└───────────────┬─────────────────────────────┘
                │ Socket.IO（ws / polling）
                │ HTTP /upload  /config/frontend.js
┌───────────────▼─────────────────────────────┐
│  Node server.js                             │
│  ├─ Express 静态 + 上传路由                    │
│  ├─ Socket.IO 事件：online_user / personal /   │
│  │   get_online_admins / disconnect           │
│  ├─ 消息 ACK + 离线失败回执                     │
│  └─ config/app.config.json 统一配置            │
└───────────────┬─────────────────────────────┘
                │ 内存在线表 + 本地 JSON 存储
┌───────────────▼─────────────────────────────┐
│  data/  storage.json    uploads/  uploads/    │
│  logs/  server.log                           │
└─────────────────────────────────────────────┘
```

## 功能清单

| 功能 | 说明 |
|---|---|
| 好友 / 群聊 / 私聊 | 类微信交互，在线状态实时同步 |
| 消息持久化 | 本地 JSON 存储，历史消息可回溯 |
| 文件 / 语音 | multer 上传，扩展名白名单，50MB 上限 |
| 消息可靠性 | ACK 确认 + 失败重试 + 去重 + 批量发送 |
| 断线重连 | 自适应退避，最多 15 次，2s→30s 递增 |
| PWA | 添加到桌面，独立窗口运行 |
| 管理后台 | admin.html，管理员登录、用户管理、群发、日志 |
| 动态配置 | `/config/frontend.js` 前端配置服务端下发 |

## 快速开始

```bash
# 1. 装依赖
npm install

# 2. 配置（复制示例后改掉密钥）
cp config/app.config.example.json config/app.config.json
cp config/admin.example.json config/admin.json
# 编辑这两个文件，把 CHANGE_ME_* 全部换成你自己的随机串

# 3. 启动
npm start
# 打开 http://localhost:3000
# 管理后台 http://localhost:3000/admin.html
```

生产部署（PM2）：

```bash
npm install -g pm2
pm2 start server.js --name freechat
pm2 save && pm2 startup
```

> 本仓库是**完整源码开源**：服务端 `server.js` + 前端（js/features、css、admin.html、index.html 全部）+ 全部配置文件 + 踩坑文档，`npm install && npm start` 即可跑起来。

## 三大硬核干货

### ① Socket.IO 生产级调优配置

现成 JSON 直接抄 → [config/socket-optimization.json](config/socket-optimization.json)

| 类别 | 关键参数 |
|---|---|
| 连接 | 自适应超时、60s 网络质量探测、断线最多重连 **15 次**、2s→30s 递增退避 |
| 消息 | ACK 确认（10s 超时）、失败重试 **3 次**、去重、批量 **10 条 / 100ms** |
| 监控 | 30s 采样、延迟告警 5s / 错误率 5% / 消息丢失率 1% |
| 性能 | 压缩开、HTTP buffer 100MB、缓存 1000 条 |

### ② 移动端适配 12 篇实录

全在 [docs/mobile-fixes/](docs/mobile-fixes/)。真机踩出来的坑，不是文档摘抄：

| 症状 | 根因 | 修法 |
|---|---|---|
| iOS 模态框乱跑 | 地址栏显隐 → `vh` 抖动 → `margin:15%` 跟着飘 | 改 Flexbox 居中 |
| 安卓按钮/间距错乱 | 系统字体缩放 + 默认 margin | 显式 px + reset |
| 头像透明度异常 | 深色模式叠加透明度 | 分离 alpha 通道 |
| 顶部栏高度跳动 | safe-area + 状态栏 | `env(safe-area-inset-top)` |
| 用户信息分区错位 | 窄屏 flex 换行 | 断点重排 |

一句话：**微信替你踩过的坑，自己搭 IM 全得再踩一遍。** 光 iOS 模态框居中就写了 9 篇修复报告。

### ③ 上云踩坑：别把 Express 硬塞 Workers

详见 [docs/部署指南.md](docs/部署指南.md)。

```
Uncaught TypeError: require_streams(...) is not a function
```

Express 依赖 `http`、Socket.IO 依赖 `stream`，Cloudflare Workers 是 V8 沙箱，polyfill 补不齐。
结论：**本地 Node 最稳**；硬要迁就换 Hono + Durable Objects 重写，评估 2–3 周。

## 目录

```
server.js                        Socket.IO + Express 服务端（完整可运行）
index.html / admin.html          聊天端 + 管理端入口
js/                              前端全部源码（core/features/socket/ui/utils/models）
css/                             全部样式（含移动端适配）
img/ public/                     图标与第三方库
package.json                     依赖声明
config/
  socket-optimization.json       生产级调优配置（直接抄）
  app.config.example.json        全量服务端配置示例（已脱敏）
  admin.example.json             管理端配置示例（已脱敏）
  frontend.example.js            前端配置兜底
pwa/manifest.webmanifest         PWA 清单
docs/
  部署指南.md                    本地部署 + Workers 迁移踩坑
  mobile-fixes/                  12 篇移动端适配实录
LICENSE                          MIT
```

## 隐私与脱敏

本仓库已做全量脱敏扫描：真实域名、本机绝对路径、私钥、平台凭据、session/jwt 密钥一律不入库。
示例配置中的密钥全部为 `CHANGE_ME_*` 占位符，**部署前必须替换**。

## 系列导航

| 集 | 主题 | 仓库 |
|---|---|---|
| EP1 | 老显卡给大模型当前台（分流提速 3.6×） | [local-ai-smart-router](https://github.com/cx08080088/local-ai-smart-router) |
| EP2 | 主力机调优实录（35→71 tok/s） | [local-llm-tuning](https://github.com/cx08080088/local-llm-tuning) |
| EP3 | ComfyUI 出图不炸显存（8G 卡） | [local-comfyui-pack](https://github.com/cx08080088/local-comfyui-pack) |
| **EP4** | **自建聊天 APP（本仓库）** | 本仓库 |
| EP5 | 给老婆做的减脂 APP · 一套代码跑 5 端 | [chili-fatloss-app](https://github.com/cx08080088/chili-fatloss-app) |
| EP6 | 自托管文件盘，替代网盘 | [self-hosted-file-manager](https://github.com/cx08080088/self-hosted-file-manager) |
| EP7 | 律所数字化 · 线索到立案全流程 | [legal-assistant-stack](https://github.com/cx08080088/legal-assistant-stack) |
| EP8 | 闲鱼运营 · 自己当老板 | [xianyu-ops-lab](https://github.com/cx08080088/xianyu-ops-lab) |
| EP9 | 自己搭建私域直播平台 | [private-live-stack](https://github.com/cx08080088/private-live-stack) |
| EP10 | 灵貂网络 · 赋能企业 | [lynferret-enterprise](https://github.com/cx08080088/lynferret-enterprise) |

## License

[MIT](LICENSE) — 配置、文档、骨架随便用，真拿去搭了记得回来报个喜。
