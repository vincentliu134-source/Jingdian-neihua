# 经典内化 Web V1

基于规格书开发的 MVP 网页版。V1 只导入《了凡四训》三段 demo 内容，用于验证“听读 / 跟读 / 直接看读 / 独立朗读校验 → 完成本遍 → 记录进度 → 复习与点悟”的核心闭环。

## 启动

```bash
pnpm install
pnpm dev
```

默认地址为 `http://localhost:3000`。

手机局域网测试：

```bash
pnpm dev:mobile
```

手机与电脑连接同一个 Wi-Fi 后，打开终端里显示的 Network 地址。

## 部署到 GitHub Pages

项目已内置 GitHub Pages 部署工作流：`.github/workflows/deploy-pages.yml`。

首次部署步骤：

1. 在 GitHub 新建一个仓库，例如 `jingdian-neihua`。
2. 在仓库 `Settings → Pages → Build and deployment` 中，将 `Source` 选择为 `GitHub Actions`。
3. 在本地项目目录执行：

```bash
git init
git add .
git commit -m "Deploy jingdian neihua web"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<你的仓库名>.git
git push -u origin main
```

推送后 GitHub Actions 会自动运行：

```bash
pnpm typecheck
pnpm lint
pnpm build:github
```

构建产物来自 `apps/web/out`。部署成功后，GitHub Pages 会给出一个公开访问链接。

注意：GitHub Pages 是静态托管，适合当前 H5 试用版。浏览器朗读、逐字拼音、本地历史记录可以使用；服务端 API、云数据库、真实账号体系不在 GitHub Pages 上运行。

## 环境变量

复制 `apps/web/.env.example` 为 `apps/web/.env.local`，按需填写：

```bash
OPENAI_API_KEY=
OPENAI_TTS_MODEL="gpt-4o-mini-tts"
OPENAI_STT_MODEL="gpt-4o-mini-transcribe"
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_STORAGE_BUCKET="classic-audio"
```

## 内容目录

经典内容位于 `data/classics/liaofan/`：

- `classic.json`
- `chapters.json`
- `sections.json`
- `sentences.json`
- `insights.json`
- `pronunciation-overrides.json`

页面只读取这些内容文件，正文、拼音与读音覆盖不硬编码在 React 组件中。

## 数据库初始化

Supabase / PostgreSQL schema 在：

```bash
supabase/migrations/001_initial_schema.sql
```

## TTS 与拼音

固定经典音频通过脚本预生成，不在播放时实时请求 TTS：

```bash
pnpm generate:audio -- --dry-run
pnpm generate:audio
```

脚本读取 `sentences.json`，应用 `pronunciation-overrides.json`，生成标准版与慢速版音频后写入 `public/audio/generated/liaofan/`，并回写 `audio_url` / `audio_slow_url`。

拼音脚本当前保留为导入流水线入口：

```bash
pnpm generate:pinyin
```

新增经典上线前仍需“文字校对 + 拼音校对 + 音频试听”三重验收。
