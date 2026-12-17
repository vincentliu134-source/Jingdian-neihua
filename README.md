# 经典内化 Web V1

移动端网页原型，目前载入《了凡四训》《心经》《道德经》《金刚经》。阅读设置、进度和录音存在本机浏览器。原版含待核实使用权的底本和音频，未实现付费账号与订单核销。筹备工作见[淘宝上架与直播行动手册](发布包/经典内化/淘宝上架与直播行动手册.md)。

## 阅读与演练

- 「历程」按书显示诵读月历。点月份跳转到有记录的月份，点日期查看当天每段诵读时长。完整诵读达到 1、5、10、30、50、100 遍会点亮里程碑。默认展示最近 3 遍，其余记录点「查看全部」按年份查阅。
- 首页选择具体时长会开启到时提醒，也可点铃铛切换。计时只统计阅读页在前台的时间，接着读下一遍时延续，退出后重进会重新计时。浏览器限制可能影响声音或振动，录音中只显示弹窗。
- 阅读页点 Aa 或在「我的」选择持机习惯。左手持机点正文左侧前进，右手持机点右侧前进，点另一侧返回上一页。横向滑动仍为左滑前进、右滑后退。长句可上下滚动。
- 进入正文即可自读。点正文中间隐藏或恢复工具栏。底部「听诵」可播放本页或连续播放，「跟读」可逐句练习。两处都可直接调声音和语速，设置共用，点 × 返回自读。
- 跟读默认手动，听完示范后点「下一句」。选「自动」会按每句示范时长留白 1、1.5（默认）或 2 倍，再播放下一句并自动翻页。留白中暂停会保留剩余时间，示范中暂停后从该句开头继续。
- 录音默认关闭。点「跟读」里的「录音」并确认，只在「请跟读」时收音。结束后可试听、保存到「历程」或放弃。录音仅存于本机浏览器，所有书合计最多保留最近 30 条，受浏览器存储空间限制。
- [唐诗试读页](发布包/经典内化/直播演练/经典内化-唐诗试读.html)可在电脑浏览器直接打开。彩排页只打包三首唐诗，使用设备中文语音，和主站分开存储记录。更改界面后可重新生成。

```bash
pnpm --filter @jingdian/web check:classics
pnpm --filter @jingdian/web build:rehearsal
```

第一条命令核对段落、句子、渲染文字、引号配对和已配置的本地男女声音频文件。第二条命令生成独立彩排页。校对拼音和试听仍需人工进行。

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

注意，发布前确认内容、音频和传播权限。GitHub Pages 是静态托管，只适合允许公开的非商业演示。服务端 API、云数据库和真实账号体系需要另行部署。请参阅 [GitHub Pages 使用限制](https://docs.github.com/zh/pages/getting-started-with-github-pages/github-pages-limits)。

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

每本书使用 `data/classics/<书目 ID>/` 独立目录，在 `apps/web/lib/classic-library.ts` 登记。目录文件包括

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
