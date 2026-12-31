<p align="center">
  <img src="assets/logo.svg" alt="Workflow Live logo" width="104" />
</p>

<h1 align="center">Antigravity Workflow Live</h1>

> A local-first real-time visual workflow graph plugin for Antigravity — watch every step of a Skill or multi-step agent task light up as it runs.

> 专为 Antigravity 打造的本地优先实时工作流可视化插件：执行 Skill 或多步骤任务时，在侧边栏实时点亮每一个步骤节点、展开子操作分支、四边磁吸球切换会话并回放历史记录。

[English](README.md) · 中文

[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Platform: Antigravity](https://img.shields.io/badge/Platform-Antigravity%20Plugin-4F46E5.svg)](https://github.com/TideSparrow/antigravity-workflow-live)
[![MCP App](https://img.shields.io/badge/UI-MCP%20App%20(ui%3A%2F%2F)-0EA5E9.svg)](https://github.com/modelcontextprotocol/ext-apps)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-16A34A?logo=nodedotjs&logoColor=white)](package.json)
[![GitHub stars](https://img.shields.io/github/stars/TideSparrow/antigravity-workflow-live?style=flat)](https://github.com/TideSparrow/antigravity-workflow-live/stargazers)
[![GitHub issues](https://img.shields.io/github/issues/TideSparrow/antigravity-workflow-live)](https://github.com/TideSparrow/antigravity-workflow-live/issues)

[视频简介](#视频简介) · [界面预览](#界面预览) · [核心功能](#核心功能) · [工作原理](#工作原理) · [一键安装](#一键安装) · [本地开发](#本地开发) · [隐私与安全](#隐私与安全)

---

## 视频简介

https://github.com/user-attachments/assets/611a69ff-d04a-4122-86b8-0dcde0ba0845

[直接打开 MP4](https://tidesparrow.github.io/antigravity-workflow-live/media/antigravity-workflow-live-promo.mp4) · [在线播放页](https://tidesparrow.github.io/antigravity-workflow-live/)

> 26 秒 · 1080p 60fps 英文配音宣传片，基于 OpenFilm 制作（可二次编辑源码见 [`promo/`](promo/film.html)）。

---

## 界面预览

| v3 毛绒小怪兽工厂看板（`🏭 工厂看板`） | 实时 DAG 画布与右侧子动作延伸分支（`🔀 流程图`） |
| :---: | :---: |
| <img src="assets/showcase/factory-v3.jpg" alt="Workflow Factory v3 亮白看板与 8 只 3D 羊毛毡毛绒小怪兽实时趴在任务卡上干活" width="100%" /> | <img src="assets/showcase/live-branch.png" alt="运行中节点与右侧展开的子操作分支（读取/编辑/命令与报错高亮）" width="100%" /> |
| 8 只不同几何体型与专属道具的 3D 羊毛毡毛绒小怪兽在 4 列看板上实时分工干活，完成自动盖上微斜绿框 `[SHIPPED]` 印章。 | 每个步骤节点自动挂载其内部执行的工具动作，向右侧延伸展示；点击文件卡片可直接打开源码。 |

---

## 为什么做 Workflow Live

当 Agent 在执行复杂的 Skill 或长链路开发任务时，纯文本对话流往往会刷出几十条工具调用日志，很难一眼看清：

- 现在究竟执行到第几步了？卡在哪里了？
- 这一步里面具体读了哪些文件、改了哪几处代码、跑了什么命令？
- 同时开了多个会话在后台跑任务时，各自进度怎么样？

**Workflow Live** 基于 Antigravity 官方的 **Plugin + MCP App + Lifecycle Hooks + Rules** 体系，把不可见的 Agent 执行过程变成一张**实时跳动、可交互、可回放**的彩色节点流程图。

---

## 核心功能

- **3D 羊毛毡毛绒小怪兽工厂看板（`🏭 工厂看板` · v3 默认主视图）**：内置 **8 只原创 3D 羊毛毡高清透明立绘小怪兽**（皇冠云朵 `Chief`、护目镜绿毛球 `Rivet`、发光头灯红砖块 `Brick`、大螺丝青方柱 `Stack`、菱形小灯泡 `Volt`、端单反相机雪团 `Lens`、防撞头盔紫球 `Poke`、顶路锥纸箱怪 `Dock`），在 `待执行 / 开发中 / 验证中 / 已交付` 4 列亮白看板上实时趴卡干活、推着微斜卡片流转，交付自动盖上复古微斜 `[SHIPPED]` 绿印章，支持按小怪兽筛选、居中派活框与亮/暗主题一键切换。
- **三合一顶层模式（`🏭 工厂看板 | 🔀 流程图 | 🧩 Skills`）**：顶部一键切换「毛绒小怪兽工厂看板」、「DAG 节点流程图」与「Skill 静态流程图浏览」。
- **零 Token Skill 流程图预览（不用执行就能看）**：自动扫描本机安装的所有 `SKILL.md`（支持按用户 / 插件 / 内置分类筛选与实时搜索），纯本地解析为彩色步骤流程图与可展开子要点分支；宽屏/全屏自动切换为**左侧目录 + 右侧大图**双栏视图，支持一键打开 `SKILL.md` 源码或让 Agent 开始执行。
- **实时彩色语义节点画布**：自动根据步骤与工具类型匹配蓝紫（文件/扫描）、翠绿（代码/UI）、紫罗兰（AI/推理/子代理）、琥珀橙（命令/测试/交付）、玫红（分支决策）等渐变图标；支持串行、并行扇出与汇聚拓扑自动布局。
- **节点右侧子动作延伸分支**：通过生命周期 Hook 自动把每次 `读取`、`编辑`、`写入`、`命令`、`搜索`、`子代理` 调用归属到对应的主步骤节点，在画布右侧优雅延伸展示；点击文件子卡片可直接跳转到 Antigravity 侧边栏打开对应源码。
- **4 边磁吸可拖拽会话球列**：画布内置一排彩色渐变会话球（每个会话拥有固定专属色），按住手柄可自由拖拽并磁吸到画布的 **上 / 下 / 左 / 右** 任意边缘（贴左右自动竖排、贴上下自动横排）；悬停显示完整真实对话名与当前进度，一键切换对应工作流。
- **真实对话名同步与历史回放**：通过本地 `ConversationService` 同步与 Antigravity 左侧边栏一致的真实对话标题；每轮新任务自动开新图并将上一轮归档到历史，支持按「进行中 / 今天 / 更早」分组搜索、回放、单条删除与一键清空；全屏页自动升级为「左侧历史列表 + 右侧大图回放」双栏视图。
- **三重自动追踪机制**：
  1. **声明式 DAG**：内置 `rules/AGENTS.md`，Agent 执行 Skill 或 3 步以上任务时自动通过 `flow_set_workflow` / `flow_update_node` 建图并推进状态。
  2. **原生清单镜像**：自动捕获 Antigravity 原生 `update_steps` 清单并实时镜像为节点图。
  3. **底层动作流兜底**：通过 `PreInvocation` / `PreToolUse` / `PostToolUse` / `Stop` 自动记录每次工具调用，并在任务结束时自动收尾，绝不卡在“执行中”。
- **自适应双视图 + 亮暗双主题**：宽栏展示完整 DAG 画布，窄栏自动切为精致卡片流；完整接入 Antigravity 宿主 CSS 变量，亮色与暗色主题无缝融合。
- **节点交互操作**：点击任意节点滑出底部一行式检查器，支持 **`↻ 重跑此步`**、**`问 Agent`** 与 **`引用到对话`**。

---

## 工作原理

```text
Antigravity Agent 执行任务
  ├── 1. Agent 主动调用 MCP 工具 (flow_set_workflow / flow_update_node)
  ├── 2. Lifecycle Hooks (PreInvocation / PreToolUse / PostToolUse / Stop)
  │        └── 自动按会话与轮次写入本地状态 (${PLUGIN_DATA}/state.json)
  │        └── 同步真实对话名 (ConversationService/ListConversations)
  └── 3. 侧边栏 / 全屏 MCP App (ui://workflow-live/app.html)
           └── 单文件前端通过 app-only 工具轮询最新状态并实时渲染 DAG 与子动作分支
```

整个插件只暴露**唯一 1 个**侧边栏入口工具 `flow_open`（绑定 `aux_pane` 与 `global`），`flow_set_workflow` 与 `flow_update_node` 均为纯数据工具，确保推进多个步骤时**始终复用同一个侧边栏标签页**，不会重复弹出新标签。

---

## 一键安装

### 环境要求

- **Antigravity** 桌面端
- **Node.js 20+** 与 `npm`

### macOS / Linux 快速安装

```bash
git clone https://github.com/TideSparrow/antigravity-workflow-live.git
cd antigravity-workflow-live
chmod +x install.sh
./install.sh
```

安装脚本会自动完成依赖安装、单文件 UI 打包，并将插件部署到：

```text
~/.gemini/config/plugins/workflow-live/
```

### 使用方式

1. 打开 Antigravity（如果右侧 `+` 菜单尚未出现新插件，刷新界面或重启一次 Antigravity 即可）。
2. 点击右侧边栏 **`+`** 按钮选择 **Workflow Live**（或从最左侧导航栏全屏打开），也可以直接在对话中对 Agent 说：**「打开流程图」**。
3. 正常让 Agent 执行任意 Skill 或多步骤任务，即可在右侧实时查看节点进度、子动作分支与历史记录。

---

## 本地开发

```bash
# 克隆仓库
git clone https://github.com/TideSparrow/antigravity-workflow-live.git
cd antigravity-workflow-live

# 安装依赖
npm install

# 打包单文件 MCP App 前端 (输出到 ui/dist/app.html)
npm run build:ui
```

### 目录结构

```text
antigravity-workflow-live/
├── plugin.json          # Antigravity 插件清单
├── mcp_config.json      # 本地 stdio MCP Server 启动配置
├── hooks.json           # PreInvocation / PreToolUse / PostToolUse / Stop 生命周期钩子
├── rules/AGENTS.md      # 指导 Agent 执行多步任务时自动更新流程图
├── hooks/track.mjs      # 轻量零依赖 Hook 追踪与会话标题同步脚本
├── server/
│   ├── index.mjs        # MCP Server（UI Resource + 声明式工作流工具 + App 轮询工具）
│   ├── skills.mjs       # 本机 Skill 扫描器与零 Token SKILL.md 流程图解析器
│   └── store.mjs        # 原子读写本地状态与分轮历史管理
├── ui/
│   ├── build.mjs        # esbuild 单文件内联打包脚本
│   └── src/
│       ├── main.ts      # DAG 布局引擎、子动作延伸分支、4 边磁吸会话球与历史面板
│       └── styles.css   # 亮/暗双主题样式系统
├── assets/logo.svg      # 插件矢量图标
└── install.sh           # 一键安装脚本
```

---

## 隐私、Token 消耗与安全

- **100% 本地运行**：所有状态数据仅保存在本机 `${PLUGIN_DATA}/state.json`，不发送任何外部网络请求，不上传任何对话或代码内容。
- **极低 Token 与性能开销**：生命周期 Hook 追踪、侧边栏轮询、历史回放与 **Skill 流程图预览** 均为纯本地运行，**完全 0 Token**；仅在 3 步以上复杂任务中由 `rules/AGENTS.md` 触发极少量工具调用（删除 `rules/AGENTS.md` 可实现绝对 0 额外 Token）。
- **完全遵循官方扩展规范**：仅使用 Antigravity 官方公开的 Plugins、MCP Apps、Lifecycle Hooks 与本地 `ConversationService` 接口，不修改主程序或 `config.json`。
- **随时可移除**：在 Antigravity 插件页面关闭开关，或直接删除 `~/.gemini/config/plugins/workflow-live` 目录即可彻底卸载。

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
