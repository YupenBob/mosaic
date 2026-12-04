# 从零搭建

## 本地开发

使用 Node 22 或更高版本，版本入口为 `.nvmrc`。纯站点开发不需要 FFmpeg、R2 或生产密码。

```bash
npm ci
npm ci --prefix worker
npm run setup:hooks   # 启用提交署名 hook（见下）
npm run check
npm run lint
npm run format:check
npm run build
npm run serve
```

需要已有媒体时把版本化清单快照保存为 `.mosaic/media-manifest.json`，或设置 MEDIA_MANIFEST_FILE。站点只读取这个快照，不扫描原文件或 checksum 缓存。没有媒体快照时仍可构建文本文章。

```bash
npx playwright install chromium webkit
npm run test:e2e:local
npm run test:admin:local
```

媒体集成测试用本地 FFmpeg 与合成样本，运行 `npm run test:media`，不上传任何对象。Worker 本地开发在 `worker/` 执行 `npm run dev`；默认离线检查不自动加载 `.dev.vars`。

### 提交署名 hook

CloverCloud、CloverTools 与 Mosaic 三个仓库共用一套约定：不建独立 GitHub 身份，改用署名标签区分是谁做的。约束落在 `scripts/git-hooks/commit-msg`，它会把 `TAG`（本仓库为 `[mosaic]`）追加到每条 commit message 末尾。

新克隆后执行一次：

```bash
npm run setup:hooks
```

它只做一件事：把 `core.hooksPath` 指向 `scripts/git-hooks`，可重复执行。没有放进 `postinstall`——CI 为构建装依赖时并不提交，从安装步骤悄悄改仓库配置不该发生。

hook 的行为：

- 没有标签时，在 message 末尾追加一个空行和 `TAG`；
- 已经带 `TAG` 时不动，不会重复；
- `Merge` / `Revert` / `squashed` 开头的 message 直接跳过，避免改坏生成的主旨行；
- 空 message 不动，留给 git 自己报错。

标签是**追加**而不是拒绝提交：因为缺一个词就拦下提交，只会把人推向 `--no-verify`，那会连所有 hook 一起关掉。

三个仓库的 hook 除 `TAG` 一行外逐字相同，改动时请保持一致。

## Cloudflare 与 GitHub

1. 建立 R2 桶、媒体自定义域名，配置跨域 GET/HEAD、上传 PUT 和 ETag expose。
2. 建立静态站点与云后台两个 Pages 项目；在配置中填 url、mediaBase、apiBase、deployment 项目与 allowedOrigins。
3. 准备 Worker 的 ADMIN_PASSWORD、JWT_SECRET、GITHUB_TOKEN、R2_ACCESS_KEY、R2_SECRET_KEY、CF_ACCOUNT_ID（或 R2_ENDPOINT）、PIPELINE_SECRET。GitHub Token 需要内容读写及 Actions 调度权限；保留 IP 代理 PROXY_SECRET。
4. 在 Actions 设置同一 PIPELINE_SECRET，以及 R2/Cloudflare Secrets。所有命名与 Variables 见 [configuration.md](configuration.md) 与 `.env.example`。
5. 先部署 Mosaic Infrastructure，保留 STATS 数据并创建独立 JOBS。Pages API_TARGET 由配置脚本输出；两端 PROXY_SECRET 一致。
6. 首次启用运行 Mosaic Media，完成旧数据核验或空清单初始化，再运行 Mosaic Site。已有站点必须按 [migration.md](migration.md) 的顺序切换。

以后保存纯内容只构建站点；上传自动处理并更新站点。视频低档先就绪，高档自动补齐。后台构建中心区分媒体处理与部署进度。
