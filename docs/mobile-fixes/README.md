# 移动端适配实录索引

真机踩坑记录，按主题分类。每篇都是"症状 → 根因 → 修法 → 验证"结构，可直接抄。

## 模态框 / 弹层

| 文档 | 症状 | 关键词 |
|---|---|---|
| [IOS_MODAL_CENTERING_FIX.md](IOS_MODAL_CENTERING_FIX.md) | iOS Safari 地址栏显隐导致 `vh` 抖动，`margin:15%` 模态框乱跑 | Flexbox 居中、`100dvh` |
| [MODAL_FULLSCREEN_BG_FIX.md](MODAL_FULLSCREEN_BG_FIX.md) | 全屏背景遮不住 / 留白 | 遮罩层、`position:fixed` |
| [SHADOW_OPTIMIZATION.md](SHADOW_OPTIMIZATION.md) | 阴影在小屏上糊成一片 / 性能差 | `box-shadow` 分层 |

## 用户信息 / 顶部栏

| 文档 | 症状 | 关键词 |
|---|---|---|
| [MOBILE_TOP_BAR_HEIGHT_OPTIMIZATION.md](MOBILE_TOP_BAR_HEIGHT_OPTIMIZATION.md) | 顶部栏高度不对齐 | `env(safe-area-inset-top)` |
| [MOBILE_TOP_BAR_USER_INFO.md](MOBILE_TOP_BAR_USER_INFO.md) | 顶部栏用户信息溢出 | 截断、flex 收缩 |
| [FIX_MOBILE_USER_INFO_POSITION.md](FIX_MOBILE_USER_INFO_POSITION.md) | 用户信息定位偏移 | 绝对定位 → 文档流 |
| [MOBILE_USERNAME_DISPLAY_FIX.md](MOBILE_USERNAME_DISPLAY_FIX.md) | 用户名超长撑破布局 | `text-overflow:ellipsis` |
| [MOBILE_USER_DISPLAY_FIX.md](MOBILE_USER_DISPLAY_FIX.md) | 用户显示错乱 | 状态管理 |
| [USER_SECTIONS_FIX.md](USER_SECTIONS_FIX.md) | 用户分区错位 | 断点重排 |
| [MOBILE_LEFT_WIDTH_FIX.md](MOBILE_LEFT_WIDTH_FIX.md) | 左侧栏宽度挤压 | 媒体查询 |

## 头像 / 间距 / 管理端

| 文档 | 症状 | 关键词 |
|---|---|---|
| [MOBILE_AVATAR_TRANSPARENCY_FIX.md](MOBILE_AVATAR_TRANSPARENCY_FIX.md) | 头像透明度异常 | alpha 通道、深色模式 |
| [ANDROID_SPACING_OPTIMIZATION.md](ANDROID_SPACING_OPTIMIZATION.md) | 安卓间距/按钮错乱 | px reset、字体缩放 |
| [ADMIN_MOBILE_SYNC_FIX.md](ADMIN_MOBILE_SYNC_FIX.md) | 管理端与移动端不同步 | 状态广播、重连 |

## 核心经验

1. **别用 `vh` 做模态框居中** —— iOS Safari 地址栏收放会改 `vh`，用 Flexbox 或 `dvh`
2. **safe-area 必须处理** —— 刘海屏/灵动岛顶部，用 `env(safe-area-inset-*)`
3. **长文本默认截断** —— 用户名、昵称、消息预览，一律 `ellipsis`
4. **断点重排优先于缩放** —— 窄屏把 flex 列改行，别硬挤
5. **真机验证不可省** —— 模拟器里的 iOS Safari 和真机差一个地址栏
