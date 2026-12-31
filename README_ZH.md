<p align="center">
  <img src="assets/logo.svg" alt="Antigravity Workflow Live logo" width="104" />
</p>

<h1 align="center">Antigravity Workflow Live</h1>

<p align="center">
  <strong>把爆火的「土豆姐（@poteto）同款 AI 软件工厂」搬进 Google Antigravity —— 8 只可交互 3D 毛绒小怪兽、无证不合看板、实时 DAG 分支与零 Token Skill 流程图</strong>
</p>

<p align="center">
  <a href="README.md">English</a> · 简体中文 · <a href="https://tidesparrow.github.io/antigravity-workflow-live/">在线展示页</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-0F766E.svg" alt="License: MIT" /></a>
  <a href="https://github.com/TideSparrow/antigravity-workflow-live"><img src="https://img.shields.io/badge/Platform-Google%20Antigravity-4F46E5.svg" alt="Platform: Google Antigravity" /></a>
  <a href="https://github.com/modelcontextprotocol/ext-apps"><img src="https://img.shields.io/badge/MCP%20App-ui%3A%2F%2F%20Single--File-0EA5E9.svg" alt="MCP App" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-20%2B-16A34A?logo=nodedotjs&logoColor=white" alt="Node.js 20+" /></a>
  <a href="https://github.com/TideSparrow/antigravity-workflow-live/stargazers"><img src="https://img.shields.io/github/stars/TideSparrow/antigravity-workflow-live?style=flat" alt="GitHub stars" /></a>
  <a href="https://github.com/TideSparrow/antigravity-workflow-live/issues"><img src="https://img.shields.io/github/issues/TideSparrow/antigravity-workflow-live" alt="GitHub issues" /></a>
</p>

<p align="center">
  <a href="#视频简介">视频简介</a> ·
  <a href="#实景截图预览">实景截图</a> ·
  <a href="#复刻-ai-软件工厂software-factory工作流">AI 软件工厂模式</a> ·
  <a href="#60fps-毛绒小怪兽全套拟真交互">小怪兽人物交互</a> ·
  <a href="#核心功能">核心功能</a> ·
  <a href="#一键安装">一键安装</a>
</p>

---

> **灵感源自 X 上爆火的 Lauren Tan（`@poteto` / 土豆姐）「通宵跑 AI 软件工厂（Software Factory）」工作流**（`1 个主管 Bot + 多个专职 Bot`、`待执行 → 开发中 → 验证中 → 已交付`、`无证不合 Proof Before Merge`，完美兼容 `pstack` 与 `/poteto-mode`）——**Workflow Live** 将那套超治愈的 **3D 羊毛毡毛绒小怪兽软件工厂看板** 原生带入 **Google Antigravity**，100% 本地运行、MIT 协议完全开源！

---

## 视频简介

https://github.com/user-attachments/assets/611a69ff-d04a-4122-86b8-0dcde0ba0845

[直接打开 1080p 60fps MP4](https://tidesparrow.github.io/antigravity-workflow-live/media/antigravity-workflow-live-promo.mp4) · [在线独立展示页](https://tidesparrow.github.io/antigravity-workflow-live/)

---

## 实景截图预览

| 🏭 AI 软件工厂毛绒小怪兽看板（亮色模式） | 🌙 夜班多项目全局工厂总览（暗色模式） |
| :---: | :---: |
| <img src="assets/showcase/software-factory-live.png" alt="Google Antigravity 内的 AI 软件工厂看板：8 只 3D 羊毛毡小怪兽飞跃上卡、气泡对话与 SHIPPED 盖章" width="100%" /> | <img src="assets/showcase/software-factory-dark.png" alt="暗色模式全局软件工厂：跨项目同步 80+ 会话实时运行进度" width="100%" /> |
| 8 只 3D 羊毛毡专职小怪兽从左侧工位跃出，在 `待执行 → 开发中 → 验证中 → 已交付` 4 列泳道上敲代码、拍证据、盖 `[SHIPPED]` 绿章并冒出实时性格气泡。 | 一屏汇总本机 **全部项目与 80+ 会话** 的实时状态（模型思考与等子代理空窗期同样精准保活），点卡片 `会话名 ↗` 一键切会话或 `⌘K` 秒跳主对话。 |
| **🎯 拎起小怪兽拖拽派发专职任务** | **🧩 零 Token Skill 流程图预览（兼容 `pstack` / `poteto-mode`）** |
| <img src="assets/showcase/mascot-dispatch-spotlight.png" alt="拖拽任意专职毛绒小怪兽到看板直接唤起定制快捷指令面板" width="100%" /> | <img src="assets/showcase/skill-flow-poteto-mode.png" alt="零 Token 预览 poteto-mode、setup-pstack 等 260+ 已安装 SKILL.md 拓扑流程图" width="100%" /> |
| 按住任意专职小怪兽拖到看板（或点 `+ 派发新任务`），立即唤起该角色的定制派活中心与高频快捷指令芯片。 | 不用执行、**0 Token** 即可把本机安装的 `poteto-mode`、`setup-pstack`、`playwright` 等 260+ `SKILL.md` 解析成可展开子步骤的彩色流程图。 |

---

## 复刻 AI 软件工厂（Software Factory）工作流

为什么很多人用 Agent 写代码依然很累？因为瓶颈往往不在「写代码」，而在**重复解释上下文、多个会话切来切去看不清进度、以及 Agent 说“改好了”但没有经过真实验证（无证不合）**。

**Antigravity Workflow Live** 把「软件工厂」的核心分工与验收机制直接可视化到你的侧边栏与全屏控制室：

### 1. 一个不写代码的主管 + 7 只专职毛绒小怪兽

内置 **8 只高清透明 WebP 3D 羊毛毡角色立绘**（全部内联进单文件产物，零外网请求、秒开），按真实工具与步骤语义自动分工上岗：

| 角色 | 造型与专属道具 | 软件工厂职责 | 自动映射的 Antigravity 动作 |
| :--- | :--- | :--- | :--- |
| **👑 Chief** | 橙色毛绒云朵 + 金色小皇冠 | **主管协调员**（对标 Matcha：拆解切片、统筹多线并行） | `flow_set_workflow`、`update_steps`、多任务并行统筹 |
| **🥽 Rivet** | 青柠绿毛球 + 焊工护目镜 & 扳手 | **前端与界面工匠** | `edit_file` / `write_file` 修改 UI、CSS、HTML、组件与文档 |
| **🔨 Brick** | 砖红宽扁兽 + 发光矿工头灯 & 铁锤 | **核心逻辑工程师**（挥锤会把正在改的卡片敲得微斜！） | 后端服务、Hooks、状态存储与核心算法代码修改 |
| **🔩 Stack** | 翡翠青方柱 + 头顶大螺丝 & 木槌 | **构建与命令专员** | `run_command`（打包编译、安装依赖、自动化脚本） |
| **💡 Volt** | 明黄菱形抱枕 + 发光灵感小灯泡 | **极速检索侦察兵**（对标 `how`：先摸清老代码再动手） | `read_file`、`grep_search`、`find_by_name`、`search_web` |
| **📷 Lens** | 奶油白雪团 + 胶片帽 & 单反相机 | **实景取证摄影师**（用真浏览器操作录屏/截图留证） | `ego-browser` / Playwright 巡检、视觉生成、`invoke_subagent` |
| **⛑️ Poke** | 树莓紫圆球 + 条纹防撞测试头盔 | **破坏性测试员**（对标 `verific` / `bombadil`：专找茬撞 Bug） | 单元测试、Lint 规则检查、边界压力测试与验收步骤 |
| **🚧 Dock** | 焦糖棕纸箱怪 + 红白交通小路锥 | **封箱交付官**（亲自护送卡片过列并砸下 `[SHIPPED]` 章） | 最终验收收尾、`git push`、发布上线与盖章归档 |

### 2. 「无证不合（Proof Before Merge）」四泳道流转

看板严格区分 **`待执行` → `开发中` → `验证中` → `已交付`**：代码写完只是完成了一半，进入 **`验证中`** 由 `Lens`（浏览器截图/录屏取证）和 `Poke`（破坏性校验）实测通过后，才由 `Dock` 护送进入 **`已交付`** 并盖上复古微斜 **`[SHIPPED]`** 印章。

### 3. 原生适配 `pstack`、`/poteto-mode`、`/goal` 与本机全部 Skills

- 已安装 [`pstack`](https://github.com/cursor/plugins)（`setup-pstack`、`poteto-mode`）、`playwright`、`ego-browser`、`review-agent` 或使用 Antigravity 原生 `/goal` 夜班长任务时，无需额外配置，Lifecycle Hooks 会自动捕获完整轨迹并驱动小怪兽实时运转。

---

## 60fps 毛绒小怪兽全套拟真交互

小怪兽不是贴在卡片上的死图片，而是运行在看板上方独立物理层的 **60fps 鲜活角色**（纯前端驱动，**0 Token 消耗**，空闲自动休眠 `0%` CPU）：

1. **跨工位抛物线飞扑 & 完工归位**：接到任务时直接从左侧 `BOTS` 工位腾空跃出（原工位留下 `↗` 出勤虚影），划出抛物线落到目标卡上并触发 **Q 弹果冻挤压形变**；完工后自动跳回工位休息。
2. **护送微倾卡片跨列飞行 + `SHIPPED` 盖章撒花**：状态推进时卡片带微倾角平滑飞越泳道；进入 `已交付` 时 **Dock** 会跟过去重重盖下 **`[SHIPPED]`** 印章并爆出彩带星光粒子（`🎉 💚 ⭐`）。
3. **专属工种微动作与粒子**：`Brick / Stack` 挥锤敲出火星 `✦`、`Rivet` 飘出代码符 `</>`、`Volt` 左右巡逻闪出 `⚡`、`Lens` 举相机咔嚓闪光 `📸`、`Poke` 用防撞头盔撞卡测稳定性 `💥`，鼠标靠近时还会微微歪头看向你的指针。
4. **戳一戳撸毛怪 + 第一人称性格气泡**：悬停或点击任意小怪兽（看板上或左侧列表均可），触发果冻弹跳、笑眼 `^ ◡ ^`、爱心星光与实时工作汇报台词。
5. **拎起小怪兽拖拽派活**：按住任意小怪兽拎起来拖拽——丢到卡片上让它帮你展开盯紧该步；丢到看板空白处或 `+ 派发新任务` 上，直接弹出该专职小怪兽的定制指令面板。
6. **左上角 `✨ 演练` 零 Token 小剧场**：随时点一下 `BOTS` 旁的 **`✨ 演练`**，不用跑任务也能 0 Token 观赏 8 秒完整的多怪兽协同流水线演出！

---

## 核心功能

- **三合一顶层视图（`🏭 工厂看板 | 🔀 流程图 | 🧩 Skills`）**：一键切换「3D 毛绒小怪兽工厂看板」、「Dify/Coze 风格彩色语义 DAG 流程图」与「零 Token Skill 静态流程图浏览器」。
- **全局 80+ 会话 & 思考空窗期零漏检**：自动同步本机所有项目文件夹与 80+ 会话标题；通过 `turnActive` 回合生命周期 + `update_focus` 焦点捕获 + `ConversationService` 实时对账，彻底解决模型长思考（30～60 秒推理/看图）或等待子代理期间“正在干活却不显示”的问题，并在 `Stop` 结束瞬间干净收尾。
- **卡片一键切会话 + `⌘K` 秒跳主对话**：在 `🌐 全局所有项目 · 工厂总览` 下，点击卡片右上角 **`会话名 ↗`**（或双击卡片）直接进入该会话专属看板（顶栏自带 `🌐 全览` 一键返回）；底部栏支持一键跳流程图、打开关联源码文件，并自动复制会话名供 `⌘K` 1 秒定位左侧主聊天窗口。
- **节点右侧子动作延伸分支 & 4 边磁吸会话球**：在 `🔀 流程图` 模式下，展开子操作不会推挤主干节点布局；彩色会话球支持自由拖拽吸附到画布上/下/左/右任意边缘。
- **亮 / 暗双主题自由切换**：自动跟随 Antigravity 宿主主题，右上角同时提供 `☀ / ☾` 手动强制切换开关。

---

## 一键安装

### 环境要求

- **Google Antigravity** 桌面端
- **Node.js 20+** 与 `npm`

### macOS / Linux 快速安装

```bash
git clone https://github.com/TideSparrow/antigravity-workflow-live.git
cd antigravity-workflow-live
chmod +x install.sh
./install.sh
```

脚本会自动安装依赖、打包包含 8 只 3D 毛绒小怪兽透明图层的单文件前端（`ui/dist/app.html`），并部署至 `~/.gemini/config/plugins/workflow-live/`。

### 开始使用

1. 打开 **Antigravity**（首次安装如右侧 `+` 菜单未刷出，刷新或重启一次客户端即可）。
2. 点击右侧边栏 **`+`** 选择 **Workflow Live**（或从最左侧 **插件 / Plugins** 栏全屏打开）。
3. 点一下左上角 **`✨ 演练`** 试试戳小怪兽和拖拽派活，或者直接跑任何多步任务 / `/poteto-mode` / Skill 观看小怪兽工厂实时开工！

---

## 隐私、Token 消耗与安全

- **100% 本地优先**：所有状态仅保存在本机 `${PLUGIN_DATA}/state.json`，零外部服务器请求、零遥测上传。
- **0 Token 物理交互与 Skill 预览**：60fps 小怪兽物理舞台、生命周期 Hook 追踪、全局会话同步、历史回放与 260+ `SKILL.md` 流程图预览均为 **完全 0 Token**；若连 3 步以上任务的声明式建图调用也想省掉，删除 `rules/AGENTS.md` 即可实现绝对零额外 Token。
- **纯官方扩展接口**：严格遵循 Antigravity 官方 Plugins、MCP Apps（`@modelcontextprotocol/ext-apps`）、Lifecycle Hooks 与 `ConversationService` 规范，安全无封号风险。

---

## 致谢与灵感

- 软件工厂分工与「无证不合（Proof Before Merge）」理念致敬 **Lauren Tan（`@poteto`）** 公开的 **Software Factory** 实践及 [`pstack`](https://github.com/cursor/plugins)、`noodle`、`verific`、`how`、`brainmaxxing` 系列开源工具。
- 如果这个毛绒小怪兽工厂看板让你的 Agent 开发体验更直观有趣，欢迎点亮右上角 **⭐ Star** 支持我们！

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
