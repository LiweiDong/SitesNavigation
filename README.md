# 方舟导航

一个面向个人独立部署的导航站。使用 Next.js + Node.js + SQLite，不依赖任何云平台，也不需要环境变量。

![方舟导航预览](public/og.png)

## 功能

- 站点、分类和分隔线的新增、编辑、删除与拖动排序
- 桌面端每行至少四张站点卡片，同时支持移动端布局
- 自动解析站点页面声明的 favicon，支持子路径、PNG、SVG 和 ICO，失败时回退到首字母
- 管理密码保护，未登录访客只能查看
- 站点、分类和分隔线均支持私密模式
- 登录状态在浏览器中长期保留
- 登录后可修改站点名称
- 森林、海盐、暮紫和暖沙四套浏览器本地配色
- 所有数据和设置统一保存在 SQLite

## 运行要求

- Node.js 22.13.0 或更高版本
- npm 10 或更高版本

Node.js 版本要求来自项目使用的内置 `node:sqlite`。

## 快速开始

```bash
git clone <your-repository-url>
cd FangzhouNavigation
npm ci
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)。

首次启动时，如果 `data/navigation.sqlite` 不存在，程序会自动：

1. 创建 `data/` 目录和 SQLite 数据库。
2. 创建站点、分类、分隔线和设置表。
3. 写入一组可编辑的示例数据。
4. 生成 Cookie 签名密钥等内部设置。

随后点击“管理登录”，设置至少 8 位的管理密码。

> 不要把本地的 `data/navigation.sqlite` 提交到 Git。仓库已经默认忽略 SQLite 数据库及 WAL 文件。

## 生产部署

普通 Node.js 服务器或宝塔：

```bash
npm ci
npm start
```

默认监听 `3000` 端口。无需 `.env`，无需设置 `NEXT_PUBLIC_SITE_URL` 或其他环境变量。
`npm start` 会通过 `prestart` 先在当前运行用户和 Node.js 环境中完成构建，再直接启动生产服务，避免额外嵌套服务进程。
对于宝塔，启动选项选择 `start: node server.mjs`；如果面板没有识别到下拉项，可使用自定义命令 `npm start`。

Docker：

```bash
docker compose up -d --build
```

完整的宝塔、Nginx、Docker、备份和升级说明见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。

## 数据与安全

- 数据库路径固定为 `data/navigation.sqlite`。
- 管理密码使用 scrypt 加盐哈希，不保存明文。
- Cookie 签名密钥自动生成并保存在 SQLite。
- 管理 Cookie 为 HttpOnly，默认有效期 180 天。
- 反向代理正确传递 `X-Forwarded-Proto: https` 时，Cookie 会自动启用 Secure。
- 未登录时，服务端不会返回私密内容，也会拒绝写入接口。

安全问题报告方式见 [SECURITY.md](SECURITY.md)。

## 项目结构

```text
FangzhouNavigation/
├── .github/              # GitHub CI、Issue 与 PR 模板
├── app/                  # Next.js 页面与 API
├── data/                 # 运行时 SQLite，数据库不进 Git
├── db/                   # 表结构、初始化与查询
├── docs/                 # 部署与运维文档
├── lib/                  # 登录、Cookie 与密码校验
├── public/               # 公开静态资源
├── scripts/              # 构建后处理脚本
├── Dockerfile
└── compose.yaml
```

## 开发命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动本地开发服务 |
| `npm run lint` | 执行 ESLint 检查 |
| `npm run build` | 生成生产构建和 standalone 运行目录 |
| `npm run serve` | 仅启动已生成的生产构建 |
| `npm start` | 通过 `prestart` 构建后直接启动生产服务 |
| `npm run check` | 依次执行 lint 和生产构建 |

`postbuild` 会排除 standalone 产物中的运行数据，防止本地 SQLite 被带入部署包或 Docker 镜像。

## 贡献

欢迎提交 Issue 和 Pull Request。开发流程、代码要求和提交规范见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
