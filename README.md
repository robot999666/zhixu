<p align="center">
  <img src="./docs/assets/hero.png" alt="织叙：万千故事，自此交织" width="100%">
</p>

<h1 align="center">织叙 · WeaveTale</h1>

<p align="center">
  以文字为线，以选择为梭，以世界为布。<br>
  一款 2–4 人联机的自由行动叙事游戏。<br>
  每个人只看见自己掌握的那一面，所有选择最终汇入同一段时间线。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.4.0-97583D?style=flat-square" alt="version">
  <img src="https://img.shields.io/badge/platform-Android-27251F?style=flat-square" alt="Android">
  <img src="https://img.shields.io/badge/server-Node.js%2024-294033?style=flat-square" alt="Node.js">
  <img src="https://img.shields.io/badge/license-MIT-CFC1A8?style=flat-square" alt="MIT">
</p>

> 不是轮流读选项，而是几个人共同写出一段悬疑小说。

## Phase 8 · 全剧本动态叙事与四人实战

[下载离线交互展示 HTML](https://raw.githubusercontent.com/robot999666/zhixu/main/docs/phase8.html) · [查看展示源码](docs/phase8.html)

将链接另存为 .html 文件，用 Edge 或 Chrome 打开。可切换三部剧本、逐轮播放，查看模型分工、记忆检索、修订与降级。

| 入选实战 | 回合 | 模型请求 | 完成调查 / 生成 | 平均结算 | 本地降级 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 午夜档案室 | 6 | 44 | 2 / 2 | 8.21 秒 | 0 |
| 循环的早高峰 2 号线 | 12 | 112 | 2 / 2 | 6.22 秒 | 2 |
| 同学会 | 16 | 136 | 1 / 3 | 4.35 秒 | 4 |

三场筛选后的四人 DeepSeek 实战共 34 回合、292 次请求、837,635 Token，含模拟玩家与游戏引擎。公开页面只包含逐轮统计，原始提示词、玩家行动、私密反馈、房间标识和数据库均留在本地。样本有限，不能据此推断真人平均体验。

### 客户端兼容性 · v1.4.0

**请全员覆盖安装 1.4.0 后再开局。** HTTP 和 Socket.IO 使用 1.4.0 协议。保留原有账号、四位房间码、历史记录、个人复盘和 Android 键盘避让。报警、销毁和提交原件会先提示后果，再由服务器核实意图、确认状态和证物归属。

Phase 8 服务端让三个剧本都能从自由行动生成调查。《午夜档案室》核对物件与痕迹，《循环的早高峰 2 号线》可跨循环复验，《同学会》可追问往事和交叉核对证词。轻触卡片加入、填写调查或追查新方向，再在底部写下主行动，一次提交两者。调查通常开放 2–3 个后续回合，临近终局按剩余回合缩短，最多同时进行三条，主线结束时一并收束。调查提供辅助线索，不改写剧本真相。

《循环的早高峰 2 号线》和《同学会》保留各自的章节规则。三个剧本共享回合调度、审校、角色发现记录和房主看板。房主可在服务地址的 `/monitor` 使用游戏账号查看自己房间的处理阶段、耗时、请求次数和公开调查进度。

使用 DeepSeek 官方接口时，将服务端的 `OPENAI_BASE_URL` 设为 `https://api.deepseek.com`，`OPENAI_MODEL` 设为 `deepseek-flash`，`OPENAI_JSON_MODE` 设为 `object`。仅在服务端提供 `OPENAI_API_KEY`。四人实战脚本使用官方 deepseek-flash。模拟玩家只读取本人的快照，实验记录默认关闭。

主线裁决最多修订两次。受审校的回合最多发出 7 次裁决类请求（含审校、支线及重试）和 1 次旁白请求，默认总限时 45 秒。旁白最多使用 6 秒，支线最多使用 12 秒，仍受回合总预算约束，时间不足时优先保留主线结果。全员等待可不调用模型。模型额度按北京时间每日刷新，每账号 100 回合、全服 600 回合，超额后继续使用本地规则。

### Phase 8 实验复现

在 apps/server 目录运行 `node --import tsx scripts/story-playtest.ts <新的.sqlite路径> <剧本ID>`。仅在隔离实验环境中设置 `EXPERIMENT_TRACE=1` 并注入服务端密钥。每局会调用付费模型，开局前须核对所有试跑的累计额度。保存目录格式为 `output/phase8/traces/<剧本ID>/<序号>.sqlite`，保留同名前缀的 .json 与 .jsonl。实验库只包含独立测试身份，不能覆盖正式库。

在仓库根目录运行 `node apps/server/scripts/showcase.mjs output/phase8 3 4 2`，后三项依次指定 line-two、midnight-archive、reunion 的对局序号。生成报告不请求模型。可选的本地 annotations.json 用于补充人工评分。生成器同时更新 docs/phase8.html，仅导出数字统计。生成的 HTML 可在新版 Edge 或 Chrome 离线打开，包含剧透、模型输入输出和个人信息视角，仅供授权演示。原始实验数据、复盘、数据库及完整导演版 HTML 均存放在忽略的 output 目录，请勿发布到公共仓库。

## 今晚玩哪一部？

[下载 Android 正式版（arm64、x86_64）](https://github.com/robot999666/zhixu/releases/download/v1.4.0/zhixu-release-1.4.0.apk) · [版本说明](./docs/release-1.4.0.md)

| 剧本 | 特色 | 预计时长 |
| --- | --- | --- |
| 午夜档案室 | 六幕悬疑，核实原件和证言 | 30 分钟 |
| 循环的早高峰 2 号线 | 四轮怪谈，观察循环、试验规则、选择出口 | 30–40 分钟 |
| 同学会 | 四幕群像，质疑证词、公开往事、决定是否和解 | 40–50 分钟 |

三个剧本均支持 2–4 人。房主开场前可换本，换本会重置全员角色。两部新作每幕可以多次行动，轻触建议即可填入输入框，也可以完全自己写。调查结果默认只给本人，公开线索或承认秘密前请考虑后果。

## 品牌

**万千故事，自此交织。**

织叙（WeaveTale）是一款以多人共创为核心的自由文字冒险游戏。文字不仅是故事的载体，也是改变世界的力量：每位玩家都是独立的故事主角，通过自由表达、探索与互动，与其他玩家共同推动世界演进。没有唯一的故事主线，也没有必须抵达的结局。

品牌核心理念：以文字为线，以选择为梭，以世界为布。核心价值：自由、共创、沉浸、未知、无限。品牌以新中式书卷美学与现代极简主义为视觉语言，主色为暖米白、宣纸黄、温润古金与浅琥珀色，图标以三根金色丝线交织成“命运织结”。完整品牌规范见 [docs/brand.md](./docs/brand.md)。

## 为什么特别

| 自由行动 | 私密档案 | 可回看的每一幕 | 局后真相 |
| --- | --- | --- | --- |
| 用自然语言调查、询问、交换材料，不必从固定选项里猜答案 | 每人拥有独立背景、目标和隐藏动机，服务端按玩家裁剪信息 | 前幕剧情、人物关系和线索不会随着页面刷新而消失 | 对局结束后展示完整时间线、人物秘密、结局条件与未解争议 |

<p align="center">
  <img src="./docs/assets/screenshots/login.png" alt="登录页" width="23%">
  <img src="./docs/assets/screenshots/lobby.png" alt="大厅" width="23%">
  <img src="./docs/assets/screenshots/recap.png" alt="对局回顾" width="23%">
  <img src="./docs/assets/screenshots/truth.png" alt="局后真相" width="23%">
</p>

## 当前能力

- **剧本目录**：创建房间后由房主确认剧本，开场后锁定。
- **个人命名**：每局自动生成两字副标题，玩家可以拥有只对自己显示的名字。
- **身份常驻**：对局与对局档案中始终显示你扮演的角色。
- **完整档案**：随时回看剧情背景、登场人物、人物关系（渐进解锁）、物件小传与逐幕记录。
- **品牌视觉**：新中式书卷暖调外壳与剧本独立氛围底图，图标为“命运织结”。
- **对局管理**：长按已结束记录，可改名、导出 PDF、删除自己的记录。
- **键盘友好**：表单和行动输入会随软键盘上移，并自动滚动到可见位置。
- **服务端权威**：身份、材料持有权、私密事实和结局条件不会交给客户端判断。

## 快速开始

需要 Node.js 24、pnpm 10。首次运行：

```bash
corepack pnpm install
$env:ZHIXU_TEST_PASSWORD = Read-Host -MaskInput '本地测试密码'
node scripts/dev-accounts.mjs
Remove-Item Env:ZHIXU_TEST_PASSWORD
```

终端一，启动服务端：

```powershell
$env:ACCOUNTS_FILE = (Resolve-Path data/dev-accounts.json).Path
$env:DATABASE_PATH = (Resolve-Path data).Path + '\zhixu.sqlite3'
$env:GAME_MODE = 'mock'
corepack pnpm dev:server
```

终端二，启动移动端：

```powershell
$env:EXPO_PUBLIC_API_BASE_URL = 'https://你的地址:9443'
corepack pnpm dev:mobile
```

生成 20 个独立加盐的测试账号。生成器拒绝覆盖已有文件。新部署使用空数据库，旧数据须单独备份。

## 简洁部署

1. 创建5–20 个测试账号配置，并把服务端环境变量写入 `.env`。使用 `GAME_MODE=mock` 可离线跑通三本，自动生成调查需要 `GAME_MODE=llm`。
2. 构建服务端镜像：

```bash
docker build -t zhixu:local .
```

3. 运行容器，将数据目录与账号文件挂载到容器：

```bash
docker run -d --name zhixu \
  -p 3000:3000 --env-file .env \
  -e ACCOUNTS_FILE=/run/secrets/night-accounts.json \
  -e DATABASE_PATH=/data/zhixu.sqlite3 \
  -v "$PWD/data:/data" \
  -v "$PWD/data/dev-accounts.json:/run/secrets/night-accounts.json:ro" \
  zhixu:local
```

4. 构建 Android 客户端时设置可公开的服务地址。大陆云服务器上的域名若尚未完成备案，应使用防火墙已放行的非 80/443 HTTPS 端口：

```powershell
$env:ZHIXU_SIGNING_DIR = 'D:\environment\tools\zhixu-signing'
.\scripts\build-android.ps1 -ApiBaseUrl 'https://你的域名:9443' `
  -OutputFile 'zhixu-release.apk'
```

生产构建必须显式设置 `EXPO_PUBLIC_API_BASE_URL`；仓库不包含真实服务器、生产密钥或预编译安装包。模型网关是可选项，任何兼容 Chat Completions 结构的服务均可接入，详见 `.env.example`。

## 技术结构

```text
apps/mobile     Expo + React Native 客户端
apps/server     Fastify + SQLite 权威服务端
packages/shared Zod 接口与共享类型
```

服务端按房间保存剧本标识和独立状态，并向不同玩家投影不同快照。行动可以走规则裁判，也可以接入支持结构化输出的语言模型；模型失败时由本地规则继续推进，不会让对局停在结算中。

## 开发检查

```bash
corepack pnpm check
corepack pnpm test
node scripts/verify-source.mjs
```

## 安全与隐私

- 不提交账号哈希、环境变量、数据库、服务端地址、签名文件或安装包。
- 其他人的私密背景和未公开线索不会出现在公共剧情或个人导出中。
- 对局真相仅在对局结束后开放。

## License

[MIT](./LICENSE) © 2026 Zhixu Contributors
