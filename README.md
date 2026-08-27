# 方舟 · 个人导航

独立部署的个人导航网站。前端和接口都运行在标准 Next.js Node 服务中，数据保存在服务器本地 SQLite 文件，不依赖 ChatGPT Sites、Cloudflare Worker 或 D1。

## 本地运行

要求 Node.js 22.13 或更高版本。

```bash
npm install
cp .env.example .env.local
npm run dev
```

打开 `http://localhost:3000`。默认数据库文件为 `data/navigation.sqlite`。

## Docker 部署

```bash
docker compose up -d --build
```

SQLite 数据保存在 Docker 卷 `fangzhou-data` 中。升级容器不会删除收藏数据。

生产部署时，把 `NEXT_PUBLIC_SITE_URL` 设置为实际域名，并持久挂载 `DATA_DIR` 指向的目录。

## 常用命令

```bash
npm run dev
npm run build
npm start
npm run lint
```
