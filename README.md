<p align="center">
  <img src="./docs/assets/hero.png" alt="织叙：万千故事，自此交织" width="100%">
</p>

<h1 align="center">织叙 · WeaveTale</h1>

<p align="center">
  一款 2–4 人联机的自由行动叙事游戏。<br>
  每个人只看见自己掌握的那一面，所有选择最终汇入同一段时间线。
</p>

> 不是轮流读选项，而是几个人共同写出一段悬疑小说。

## 当前版本

本项目以课程阶段 7 的完整源码为唯一实现基线，并收敛为单一剧本：

**《午夜档案室》** · 6 幕 · 2–4 人 · 约 30 分钟

玩家自由提交调查、询问、交换材料和最终处理意见。服务端按角色裁剪事实与证物，保存独立对局状态，并在模型不可用时由本地规则继续结算。

当前实现包含：

- Expo + React Native 客户端、Fastify + SQLite 权威服务端和共享 Zod 协议
- 午夜档案 V3 事实、证物、地点、角色与结局规则
- 规则总控、模型裁决、独立审校、限额修订、公开旁白与本地降级
- 动态调查支线、按角色授权的回合记忆、因果与多人冲突校验
- 四位房间码、角色选择、实时讨论、逐幕档案、局后真相和 PDF 导出
- 仅房主可访问的 `/monitor` 回合观测看板

## 实战展示

[打开《午夜档案室 · 许棠的一夜》实战展示](./docs/midnight-sidequest-showcase.html)

这页根据一次新的 DeepSeek 三人实测，沿着许棠从第一幕查到第六幕。每一幕都区分她本人得到的结果与房间里的公开场景，并用自然语言说明内部实际发生的工作：谁提交了候选，谁完成了支线进度判断，哪些提案被 Critic 退回，规则最终改变了什么。页面不展示 JSON 或字段名。

报告原始结果为“未决”时，可使用服务端的 `generate-story-ending` 脚本另行生成章节式标题、当夜结局和尾声：

```powershell
$env:OPENAI_BASE_URL = 'https://api.deepseek.com'
$env:OPENAI_MODEL = 'deepseek-chat'
$env:OPENAI_API_KEY = '仅通过服务端环境提供'
corepack pnpm --filter @night/server generate-ending <report.json>
```

展示页由公开数据构建，不读取密钥：

```powershell
corepack pnpm showcase:build
```

## 技术结构

```text
apps/mobile     Expo + React Native 客户端
apps/server     Fastify + SQLite 权威服务端
packages/shared Zod 接口与共享类型
scripts         账号生成、源码验收和构建脚本
temp            旧实现、其他剧本代码与被取代文档的本地归档
```

`temp/` 已被 Git 忽略，仅用于保留迁移前的状态，不属于运行时或发布内容。

## 快速开始

需要 Node.js 24 和 pnpm 10.17.1。首次运行：

```powershell
corepack pnpm install --frozen-lockfile
$env:ZHIXU_TEST_PASSWORD = Read-Host -MaskInput '本地测试密码'
node scripts/dev-accounts.mjs
Remove-Item Env:ZHIXU_TEST_PASSWORD
```

终端一启动服务端：

```powershell
$env:ACCOUNTS_FILE = (Resolve-Path data/dev-accounts.json).Path
$env:DATABASE_PATH = (Resolve-Path data).Path + '\zhixu.sqlite3'
$env:GAME_MODE = 'mock'
$env:HOST = '127.0.0.1'
$env:PORT = '3000'
corepack pnpm dev:server
```

启动后可访问 `http://127.0.0.1:3000/healthz` 和 `http://127.0.0.1:3000/monitor`。离线体验使用 `GAME_MODE=mock` 即可。

终端二启动移动端：

```powershell
$env:EXPO_PUBLIC_API_BASE_URL = 'https://你的地址:9443'
corepack pnpm dev:mobile
```

## 模型配置

模型模式需配置：

```text
GAME_MODE=llm
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_API_KEY=仅放在服务端
OPENAI_MODEL=deepseek-flash
OPENAI_JSON_MODE=object
```

密钥只放在服务端环境。模型任一步骤失败、超时或未通过复审时，对局会降级到本地规则。完整配置见 [.env.example](./.env.example)。

## 开发检查

```powershell
corepack pnpm check
corepack pnpm test
node scripts/verify-source.mjs
```

`verify-source.mjs` 从真实服务入口启动临时实例，创建隔离账号和 SQLite 数据库，通过 HTTP 验证健康检查、看板与《午夜档案室》双人完整流程。

## 安全与隐私

- 不提交账号哈希、环境变量、数据库、服务地址、签名材料或安装包。
- 未公开事实、私人目标、私密调查与行动反馈不会出现在别人的快照或公共导出中。
- 对局真相只在对局结束后开放。

品牌说明见 [docs/brand.md](./docs/brand.md)。

## License

[MIT](./LICENSE) © 2026 Zhixu Contributors
