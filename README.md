<p align="center">
  <img src="assets/logo.svg" alt="Antigravity Workflow Live logo" width="104" />
</p>

<h1 align="center">Antigravity Workflow Live</h1>

<p align="center">
  <strong>Turn Google Antigravity into an Interactive "AI Software Factory" — 3D Plush Specialist Bots, Proof-First Kanban, Live DAG Branches &amp; Zero-Token Skill Visualizer</strong>
</p>

<p align="center">
  English · <a href="README_ZH.md">简体中文</a> · <a href="https://tidesparrow.github.io/antigravity-workflow-live/">Live Showcase</a>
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
  <a href="#video-overview">Video Overview</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#built-for-the-ai-software-factory-workflow">AI Software Factory</a> ·
  <a href="#interactive-3d-plush-bots">Plush Bot Interactions</a> ·
  <a href="#key-features">Key Features</a> ·
  <a href="#quick-install">Quick Install</a>
</p>

---

> **Inspired by Lauren Tan (`@poteto`)'s viral autonomous "Software Factory" workflow** (`1 Lead Coordinator + Specialist Bots`, `Queued → Building → Proving → Shipped`, and `Proof Before Merge` with tools like `pstack` & `/poteto-mode`) — **Workflow Live** brings that charming, tactile **3D Plush Mascot Factory Floor** directly into **Google Antigravity** as a 100% local-first, MIT-licensed plugin.

---

## Video Overview

https://github.com/user-attachments/assets/611a69ff-d04a-4122-86b8-0dcde0ba0845

[Open 1080p 60fps MP4](https://tidesparrow.github.io/antigravity-workflow-live/media/antigravity-workflow-live-promo.mp4) · [Interactive Landing Page](https://tidesparrow.github.io/antigravity-workflow-live/)

---

## Screenshots

| 🏭 AI Software Factory Floor (Light Mode) | 🌙 Night-Shift Multi-Project Overview (Dark Mode) |
| :---: | :---: |
| <img src="assets/showcase/software-factory-live.png" alt="AI Software Factory Kanban board in Google Antigravity with 8 interactive 3D needle-felt plush bots, speech bubbles, and SHIPPED stamps" width="100%" /> | <img src="assets/showcase/software-factory-dark.png" alt="Dark mode AI Software Factory dashboard tracking 80+ concurrent sessions across projects" width="100%" /> |
| 8 interactive 3D needle-felt plush bots leap out of their left `BOTS` seats onto active cards across `Queued → Building → Proving → Shipped` with live speech bubbles and `[SHIPPED]` stamps. | Monitor overnight runs across **all workspaces & 80+ conversations**, jump into any session in one click (`↗`), or locate the main chat via `⌘K`. |
| **🎯 Drag-a-Bot Specialist Task Dispatcher** | **🧩 Zero-Token Skill Flow Viewer (`pstack` / `poteto-mode`)** |
| <img src="assets/showcase/mascot-dispatch-spotlight.png" alt="Drag any plush specialist bot onto the Kanban board to dispatch role-tailored prompts" width="100%" /> | <img src="assets/showcase/skill-flow-poteto-mode.png" alt="Zero-token static DAG flowchart preview of poteto-mode and 260+ installed SKILL.md files" width="100%" /> |
| Drag any specialist plush bot onto the board (or click `+ New Task`) to open a role-tailored Spotlight prompt launcher with instant template chips. | Preview `poteto-mode`, `setup-pstack`, `playwright`, `review-agent`, and **260+ installed `SKILL.md` playbooks** as topological DAGs **before spending 1 token**. |

---

## Built for the "AI Software Factory" Workflow

Most AI coding setups bottleneck on humans: re-explaining context, reviewing unverified diffs, or losing track of parallel background sessions. The **Autonomous Software Factory** pattern popularized by Lauren Tan (`@poteto`) solves this by organizing agents into a **specialized production line where verification (`Proving`) is a first-class stage**.

**Antigravity Workflow Live** gives you the visual mission-control floor for that exact workflow inside Google Antigravity:

### 1. One Coordinator + Seven Specialist Plush Bots

Instead of watching a wall of raw tool logs, tasks automatically route to **8 distinct 3D needle-felt plush mascots** (inline-bundled as transparent WebP sprites — zero external network requests):

| Plush Bot | Visual Gear | Software Factory Role | Mapped Antigravity Signals |
| :--- | :--- | :--- | :--- |
| **👑 Chief** | Orange cloud + gold crown | **Lead Coordinator** (Matcha-style task slicing & multi-session orchestration) | `flow_set_workflow`, `update_steps`, parallel run coordination |
| **🥽 Rivet** | Lime fuzzball + copper goggles & wrench | **Frontend & UI Builder** | `edit_file` / `write_file` on UI, CSS, HTML, components, docs |
| **🔨 Brick** | Brick-red block + glowing headlamp & hammer | **Core Logic Builder** (tilts active cards while hammering!) | Backend, server, hooks, state & core logic edits |
| **🔩 Stack** | Teal pillar + giant bolt & mallet | **Build & CLI Runner** | `run_command` (`npm run build`, bundlers, scripts, installs) |
| **💡 Volt** | Bright yellow diamond + glowing bulb | **Codebase Explorer** (`how`-style fast retrieval) | `read_file`, `grep_search`, `find_by_name`, `search_web` |
| **📷 Lens** | Cream snowball + film cap & DSLR camera | **Visual Proof Recorder** (Playwright / `ego-browser` evidence) | Browser inspection, screenshot proof, `invoke_subagent` |
| **⛑️ Poke** | Berry sphere + striped crash helmet | **Adversarial Breaker** (`verific` / `bombadil`-style edge testing) | Tests, lint checks, verification & bug-hunting steps |
| **🚧 Dock** | Caramel carton + traffic cone | **Release Stamper** (escorts cards & slams `[SHIPPED]`) | Final delivery, `git push`, release & proof sign-off |

### 2. Proof Before Merge (`Queued → Building → Proving → Shipped`)

Writing code is fast; **proving it actually works** is what prevents 3,000-PR factories from collapsing into regressions. Workflow Live visually separates **`Building` (`开发中`)** from **`Proving` (`验证中`)** so you immediately see which tasks are still being coded (`Rivet`, `Brick`, `Stack`) versus which are actively recording browser proof or running adversarial checks (`Lens`, `Poke`) before `Dock` stamps **`[SHIPPED]`**.

### 3. Works Out-of-the-Box with `pstack`, `/poteto-mode`, `/goal` & Custom Skills

- Already using [`pstack`](https://github.com/cursor/plugins) (`setup-pstack`, `poteto-mode`), `playwright`, `ego-browser`, `review-agent`, or Antigravity's native `/goal` and `/teamwork` commands? Workflow Live tracks them **automatically** via lifecycle hooks (`PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop`) and `update_steps` / `update_focus` mirroring.
- Open the **`🧩 Skills`** tab to visually inspect the execution graph of any installed `SKILL.md` playbook at **0 LLM token cost**, then launch it from any step in one click.

---

## Interactive 3D Plush Bots

Every character lives on a **60fps floating physics stage** above the Kanban columns (**0 LLM tokens**, auto-sleeping at `0%` CPU when idle):

- **Parabolic Seat-to-Card Leaps**: When work starts, the assigned bot physically leaps out of its left `BOTS` workstation (leaving an on-duty `↗` ghost badge), arcs across the board, and lands on the task card with a **jelly squash-and-stretch bounce**.
- **FLIP Cross-Column Card Escort & `[SHIPPED]` Stamp Slam**: Cards smoothly fly and tilt across swimlanes as stages advance; on completion, **Dock** escorts the card into `Shipped`, slams the vintage green **`[SHIPPED]`** stamp, bursts confetti particles (`🎉 💚 ⭐`), and hops back to its seat.
- **Role-Specific Working Choreography & Particles**: Watch `Brick` & `Stack` hammer sparks (`✦`), `Rivet` float code runes (`</>`), `Volt` patrol with electric sparks (`⚡`), `Lens` flash camera shutters (`📸`), and `Poke` head-butt test cards (`💥`).
- **Poke, Pet & First-Person Speech Bubbles**: Hover or click any plush bot (on a card or in the `BOTS` sidebar) for a Q-elastic jelly squish, happy `^ ◡ ^` eyes, heart/star particles, and live first-person status dialogue.
- **Drag-a-Bot to Dispatch Tasks**: Pick up any plush bot with your mouse (it dangles with physics velocity tilt!) and drop it onto a card to inspect it—or drop it onto the board to open that specialist's custom Spotlight task launcher.
- **Zero-Token `✨ Demo` (`✨ 演练`) Stage**: Click **`✨ 演练`** in the `BOTS` header anytime to watch an 8-second multi-bot choreography drill without running an agent turn.

---

## Key Features

- **Triple Top-Level Modes (`🏭 Factory | 🔀 Flowchart | 🧩 Skills`)**: Seamlessly switch between the 3D Plush Software Factory Kanban board, the interactive Dify/Coze-style DAG node canvas, and the zero-token Skill Flow Viewer.
- **Zero-Blind-Spot Multi-Project Tracking**: Reconciles lifecycle hooks, `update_focus`, and Antigravity's local `ConversationService` across **80+ global conversations and workspace folders**—active sessions stay visible in `Building` even during 30–60s LLM reasoning pauses or subagent waits, and finalize cleanly the instant `Stop` fires.
- **One-Click Card-to-Session Switch & `⌘K` Main-Chat Locator**: In Global Factory Overview (`🌐 All Projects`), click the `Session ↗` pill on any card (or double-click the card) to focus that session's board or DAG flowchart, open touched files directly in the side pane, and auto-copy the conversation title for 1-second `⌘K` main-chat switching.
- **Expandable Child Tool Branches & 4-Edge Magnetic Session Bubbles**: In `🔀 Flowchart` mode, expand every step's underlying `read_file` / `edit_file` / `run_command` / `invoke_subagent` calls to the right of the node without shifting the main graph, and dock color-coded live session bubbles to any of the 4 canvas edges.
- **Native Light & Dark Theme Override**: Syncs automatically with Antigravity's host theme variables, plus an instant manual `☀ / ☾` toggle in the top-right toolbar.

---

## How It Works

```text
Google Antigravity Agent Execution
  ├── 1. Declarative Workflow Tools (flow_set_workflow / flow_update_node)
  ├── 2. Native Checklist & Focus Mirroring (update_steps / update_focus)
  ├── 3. Lifecycle Hooks (PreInvocation / PreToolUse / PostToolUse / Stop)
  │        └── Atomically persist per-turn state & turnActive lifecycle to ${PLUGIN_DATA}/state.json
  │        └── Reconcile 80+ global conversations & project folders via ConversationService
  └── 4. Single-File MCP App (ui://workflow-live/app.html)
           └── Renders 60fps 3D Plush Factory Stage + DAG Canvas + Zero-Token SKILL.md Parser
```

Only `flow_open` declares the `aux_pane` and `global` entrypoints; `flow_set_workflow` and `flow_update_node` are pure data tools so step updates always refresh the **same** side-pane tab cleanly.

---

## Quick Install

### Prerequisites

- **Google Antigravity** desktop app
- **Node.js 20+** and `npm`

### One-Command Install (macOS / Linux)

```bash
git clone https://github.com/TideSparrow/antigravity-workflow-live.git
cd antigravity-workflow-live
chmod +x install.sh
./install.sh
```

This builds the self-contained single-file MCP App (`ui/dist/app.html`, including all 8 transparent 3D plush sprites) and installs the plugin into `~/.gemini/config/plugins/workflow-live/`.

### Usage

1. Open **Antigravity** (refresh or restart once if installing for the first time).
2. Click **`+`** in the right side panel and select **Workflow Live** (or open **Workflow Live** full-page from **Plugins** in the left sidebar).
3. Click **`✨ 演练`** in the `BOTS` header for an instant zero-token plush factory demo, or run any multi-step prompt / `/poteto-mode` / Skill to watch your bots go to work!

---

## Privacy, Token Cost & Safety

- **100% Local-First**: All state lives locally in `${PLUGIN_DATA}/state.json`. Zero external servers, zero telemetry, zero external CDN assets.
- **Zero-Token Physics, Hooks & Skill Previews**: The 60fps plush character engine, lifecycle hooks, global session sync, history replay, and 260+ `SKILL.md` flow parser use **0 LLM tokens**. Optional agent-authored DAG calls (`rules/AGENTS.md`) add minimal metadata on 3+ step tasks—delete `rules/AGENTS.md` anytime if you want strictly zero token overhead.
- **Official Antigravity Extension APIs Only**: Built strictly on documented Antigravity Plugins, MCP Apps (`@modelcontextprotocol/ext-apps`), Lifecycle Hooks, and `ConversationService` APIs.

---

## Acknowledgements & Inspiration

- Inspired by **Lauren Tan (`@poteto`)**'s autonomous **Software Factory** architecture, [`pstack`](https://github.com/cursor/plugins), `noodle`, `verific`, `how`, and `brainmaxxing`.
- Built on the open [MCP Apps specification (`@modelcontextprotocol/ext-apps`)](https://github.com/modelcontextprotocol/ext-apps) for Google Antigravity.

If **Antigravity Workflow Live** makes your agent runs more fun and transparent, please consider giving the repo a **⭐ Star** and sharing your plush factory floor!

## License

Released under the [MIT License](LICENSE).
