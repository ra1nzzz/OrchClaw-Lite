# OrchClaw Lite

**零依赖、15 分钟看懂的项目级多 Agent 协作演示：Leader 拆任务，Builder 执行，Reviewer 审核，自动生成结项报告。**

[![Release Gate](https://github.com/ra1nzzz/OrchClaw-Lite/actions/workflows/release-gate.yml/badge.svg)](https://github.com/ra1nzzz/OrchClaw-Lite/actions/workflows/release-gate.yml)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green)](https://nodejs.org)
[![License](https://img.shields.io/badge/license-MIT-orange)](LICENSE)

## 适合谁

- 用过单 Agent 工具（Cursor / Claude Code），想理解**多 Agent 编排**长什么样的人
- 评估 OrchClaw 协议与任务状态机设计的架构型读者
- 需要给团队演示「Agent 协作应该像项目一样可验收」的分享者

## 15 分钟能体验什么

1. 三 Agent 出场并自我介绍
2. Leader 拆解任务清单
3. Builder 提交产物 → 进入审核
4. Reviewer 给出质量 / 效率 / 复用三维评语，**通过或打回**
5. 进度到 100% 后生成**结项报告**（含 Review 汇总与可沉淀经验）

## Quick Start

```bash
git clone https://github.com/ra1nzzz/OrchClaw-Lite.git
cd OrchClaw-Lite
npm test
npm start
```

打开 <http://localhost:4318>。**无需 `npm install`**（零运行时依赖）。

**自定义端口**

```bash
# macOS / Linux
PORT=4400 npm start

# Windows PowerShell
$env:PORT=4400; npm start
```

## Demo Flow

| 步骤 | 操作 | 你会看到 |
|------|------|----------|
| 1 | 打开页面 | SSE 连接、三 Agent 卡片、Leader 拆解消息 |
| 2 | 对 task-2 点 **Submit** | Builder 产物摘要、状态 → Reviewing |
| 3 | 点 **Approve** | Review 卡片（三维评语）、task-3 自动开始 |
| 4 | 对 task-3 Submit → **Return** → **Resubmit** → Approve | 完整打回分支 |
| 5 | 查看 Closeout Report | 任务勾选、Review 汇总、Reusable Experience |

## What is included

- Leader / Builder / Reviewer 脚本化协作（确定性、可测试）
- 6 态任务状态机：`pending` → `in_progress` → `submitted` → `reviewing` → `completed` / `returned`
- 项目消息流 + Review 卡片
- 最小公开协议（`GET /api/protocol`）
- SSE 事件流（`GET /api/events`）
- 动态结项报告
- `npm test` + `npm run smoke` + `npm run verify`

## What is not included

| 能力 | 说明 |
|------|------|
| 真实 LLM Agent | 在 [OrchClaw Core](https://github.com/ra1nzzz/orchclaw) 中，经 WebSocket 接入 |
| 持久化 | Lite 为 in-memory Demo；Roadmap 含 SQLite |
| WebSocket | Lite 用 SSE；Core 用 WS |
| 记忆 / 知识库 / Git / 插件 | Core 专属 |

## Project Map

| OrchClaw Lite | Full OrchClaw Core | Why included |
| --- | --- | --- |
| `src/core.js` | `src/engine`, `src/lib/project-closeout.js` | 纯函数状态转移，无存储噪声 |
| `src/protocol.js` | `src/ws`, `src/ws/agent-direct-message.js` | 最小稳定消息契约 |
| `src/task-state-machine.js` | `src/engine/state-machine.js` | 公开任务生命周期子集 |
| `src/server.js` | `src/hub`, `src/ws` | 最小 HTTP + SSE |
| `public/index.html` | `frontend/src/pages/EasyUse.tsx` | 单文件可审计 UI |
| `test/core.test.js` | `tests/unit` | 首日可验证 |
| `scripts/server-smoke.js` | `tests/e2e` | HTTP + SSE 冒烟 |

## Public Protocol

```bash
curl http://localhost:4318/api/protocol
```

公开类型：`register`, `heartbeat`, `status-update`, `agent:message`, `project:message`, `task-execute`, `response`。

运行时 `POST /api/messages` 支持简化体 `{ content, from }` 或完整 `project:message` 协议体（经 `validatePublicMessage` 校验）。

## Task State Machine

```bash
curl http://localhost:4318/api/task-state-machine
```

Lite 6 态：`pending`, `in_progress`, `submitted`, `reviewing`, `completed`, `returned`。  
Core 12 态含 `assigned`, `approved`, `paused`, `cancelled` 等。

## Event Stream

```bash
curl -N http://localhost:4318/api/events
```

事件：`snapshot`, `message`, `task`, `reset`。

## Extraction Principles

1. 公开版可运行，无密钥、无私有数据、无内部服务账号
2. 确定性本地状态优先于持久化、WebSocket、LLM
3. 模块晋升 Core → Lite 前须有稳定公开契约与测试
4. README、LICENSE、CONTRIBUTING、测试同步演进
5. 变更后跑 `npm run release-gate`

## Roadmap

- SQLite 持久化（仍保持零 npm 依赖或可选 dev-only）
- WebSocket 真实 Agent 接入示例
- OpenSSF 风格 release checklist 文件

## Link to Core

[OrchClaw Core](https://github.com/ra1nzzz/orchclaw) 用真实 Agent（Hermes / OpenClaw 等）跑同一条闭环，并增加文件落盘、项目记忆、Git、结项 Readiness。

产品边界说明见 [PRODUCT-BOUNDARY.md](https://github.com/ra1nzzz/orchclaw/blob/main/docs/PRODUCT-BOUNDARY.md)。

## License

MIT — see [LICENSE](LICENSE).
