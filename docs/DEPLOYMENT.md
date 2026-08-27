# 部署与运维

## 部署前提

- Node.js 22.13.0 或更高版本
- 一个对应用运行用户可写的项目 `data/` 目录
- 公网服务建议配置 HTTPS

项目不读取任何环境变量，也不需要 `.env`。
构建产物不包含 SQLite 数据库，运行时数据始终保存在项目根目录的 `data/`。

## 新服务器部署

将源码复制或 clone 到服务器，不需要预先创建 SQLite 文件：

```bash
npm ci
npm start
```

首次访问接口或页面时，程序会自动创建：

```text
data/
└── navigation.sqlite
```

SQLite 的 `-wal` 和 `-shm` 文件可能在运行期间出现，这是 WAL 模式的正常行为。

## 宝塔面板

1. 在 Node 项目管理器中选择 Node.js 22。
2. 安装依赖：`npm ci`。
3. 启动选项选择：`start: node server.mjs`。
4. 宝塔会在自己选定的 Node.js 版本和运行用户下先构建、再启动服务。
5. 确保运行用户拥有 `data/` 目录的读写权限。
6. 使用宝塔站点的 Nginx 反向代理到 `http://127.0.0.1:3000`。

官方说明中，宝塔会从 `package.json` 的 `scripts` 读取启动选项。本项目明确提供：

```json
{
  "main": "server.mjs",
  "scripts": {
    "prestart": "npm run build",
    "serve": "node server.mjs",
    "start": "node server.mjs"
  }
}
```

不要将 `build: next build` 选为启动项，它会在编译结束后退出，不会持续监听端口。
如果当前宝塔版本未刷新下拉项，选择“自定义启动命令”，填写：

```bash
npm start
```

这种方式避免 SSH 终端中的 `root`/Node.js 环境与宝塔 `www`/项目 Node.js 环境不一致。

Webhook 只负责拉取代码时，建议使用项目运行用户并限制为快进更新：

```bash
runuser -u www -- git -C /www/wwwroot/nav.dongliwei.cn pull --ff-only origin main
```

拉取完成后仍需由宝塔重启 Node 项目，`prestart` 才会构建新版本。若 Webhook 已配置后续的宝塔重启动作，则无需额外执行构建命令。

Nginx 参考配置：

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

`X-Forwarded-Proto` 会用于判断是否给管理 Cookie 加上 Secure 属性。

## Docker Compose

```bash
docker compose up -d --build
```

数据保存在命名卷 `fangzhou-data`。查看服务日志：

```bash
docker compose logs -f fangzhou-navigation
```

## 备份

数据库包含公开与私密站点、分类、密码哈希和 Cookie 签名密钥，备份文件应按敏感数据保护。

最简单且稳妥的备份方式：

1. 停止应用。
2. 完整备份 `data/` 目录。
3. 重新启动应用。

不建议在服务写入时只拷贝 `navigation.sqlite` 一个文件，因为尚未合并的数据可能在 WAL 文件中。

## 升级

```bash
git pull
npm ci
```

如果由宝塔托管进程，完成上述命令后直接在面板重启，由 `start` 脚本完成构建和启动。普通 Node.js 服务器则继续执行 `npm start`。程序启动时会自动检查并补充已支持的数据库字段。升级前仍建议备份 `data/`。

## 迁移

迁移到新服务器时，复制源码和完整 `data/` 目录。由于签名密钥也在数据库中，正确迁移后已登录浏览器通常仍可继续使用原登录状态。
