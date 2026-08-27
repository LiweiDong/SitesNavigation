# 变更记录

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### Added

- 面向 GitHub 开源协作的文档、Issue/PR 模板和 CI。
- 依赖安全审计和 Dependabot 自动更新。
- 森林、海盐、暮紫和暖沙四套可持久化的前端配色。
- 根目录 `server.mjs` 生产启动器，兼容宝塔脚本识别与自定义启动文件。
- 宝塔 `start` 脚本在面板选定的同一 Node.js 和运行用户环境中自动构建并启动。
- 管理模式下可调整分类、站点和分隔符的显示顺序，并保存到 SQLite。
- 页面底部增加 GitHub 开源项目入口。
- 放大站点卡片的标题和描述文字，提升阅读清晰度。
- “全部站点”按分类分组展示，站点和分隔符仅在所属分类内排序；排序控件由管理页顶部按钮按需开启。
- 首页改为动态响应，避免 CDN 长期缓存旧版 HTML，哈希静态资源仍可长期缓存。

### Changed

- Next.js 升级到 16.3.3，消除已知高危依赖告警。
- 生产数据固定保存在项目根目录 `data/`，不进入 standalone 构建产物。

## [0.1.0] - 2026-08-27

### Added

- Next.js + SQLite 独立部署导航站。
- 站点、分类和分隔线管理。
- 站点 favicon 自动获取。
- 管理密码、长期登录和服务端写入保护。
- 站点、分类和分隔线的私密模式。
- 站点名称在线修改。
- 零环境变量的 Node.js 与 Docker 部署。
