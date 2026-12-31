<p align="center">
  <img src="assets/logo.svg" alt="Workflow Live logo" width="104" />
</p>

<h1 align="center">Antigravity Workflow Live</h1>

> A local-first real-time visual workflow graph plugin for Antigravity — watch every step of a Skill or multi-step agent task light up as it runs.

> 专为 Antigravity 打造的本地优先实时工作流可视化插件：执行 Skill 或多步骤任务时，在侧边栏实时点亮每一个步骤节点、展开子操作分支、四边磁吸球切换会话并回放历史记录。

English · [中文](README_ZH.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Platform: Antigravity](https://img.shields.io/badge/Platform-Antigravity%20Plugin-4F46E5.svg)](https://github.com/TideSparrow/antigravity-workflow-live)
[![MCP App](https://img.shields.io/badge/UI-MCP%20App%20(ui%3A%2F%2F)-0EA5E9.svg)](https://github.com/modelcontextprotocol/ext-apps)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-16A34A?logo=nodedotjs&logoColor=white)](package.json)
[![GitHub stars](https://img.shields.io/github/stars/TideSparrow/antigravity-workflow-live?style=flat)](https://github.com/TideSparrow/antigravity-workflow-live/stargazers)
[![GitHub issues](https://img.shields.io/github/issues/TideSparrow/antigravity-workflow-live)](https://github.com/TideSparrow/antigravity-workflow-live/issues)

[Video Overview](#video-overview) · [Screenshots](#screenshots) · [Key Features](#key-features) · [How It Works](#how-it-works) · [Quick Install](#quick-install) · [Development](#development) · [Privacy & Safety](#privacy--safety)

---

## Video Overview

https://github.com/user-attachments/assets/611a69ff-d04a-4122-86b8-0dcde0ba0845

[Open MP4 Directly](https://tidesparrow.github.io/antigravity-workflow-live/media/antigravity-workflow-live-promo.mp4) · [Watch Standalone Page](https://tidesparrow.github.io/antigravity-workflow-live/)

> 26s · 1080p 60fps with English voiceover & sound design, built with [OpenFilm](https://github.com/openfilm) (editable source in [`promo/`](promo/film.html)).

---

## Screenshots

| v3 Plush Mascot Factory Board (`🏭 Factory`) | Live DAG Canvas & Child Action Branches (`🔀 Graph`) |
| :---: | :---: |
| <img src="assets/showcase/factory-v3.jpg" alt="Workflow Factory v3 light-mode Kanban board with 8 3D needle-felt plush mascots perched on active task cards" width="100%" /> | <img src="assets/showcase/live-branch.png" alt="Running workflow node with expandable right-side child action branch" width="100%" /> |
| 8 distinct 3D needle-felt plush mascots (`Chief`, `Rivet`, `Brick`, `Stack`, `Volt`, `Lens`, `Poke`, `Dock`) work live across a 4-column Kanban board with `[SHIPPED]` stamps. | Every step automatically collects its underlying tool actions into an expandable right-side branch; click any file card to open it in the side pane. |

---

## Why Workflow Live

When an AI agent runs a complex Skill or multi-step coding workflow, linear chat logs quickly fill up with dozens of tool calls. It becomes hard to see at a glance:

- Which exact step is running right now, and how long has it taken?
- What files were read or edited and what commands ran inside each step?
- When multiple conversations run in parallel, what is the live status of each one?

**Workflow Live** uses Antigravity's native **Plugin + MCP App + Lifecycle Hooks + Rules** architecture to turn agent execution into a **live, interactive, replayable DAG workflow graph** right inside your side pane.

---

## Key Features

- **3D Plush Mascot Factory Board (`🏭 Factory` — Default v3 View)**: A bright, tactile 4-column Kanban workspace (`Queued` → `Building` → `Proving` → `Shipped`) staffed by **8 custom 3D needle-felt plush mascots** (`Chief`, `Rivet`, `Brick`, `Stack`, `Volt`, `Lens`, `Poke`, `Dock`) embedded as transparent WebP sprites directly inside the single-file bundle. Active mascots bounce and perch right on the cards they are working on, while completed steps earn a vintage tilted `[SHIPPED]` stamp, live `Shipped Today` counter, Spotlight task dispatcher, and light/dark toggle.
- **Triple Top-Level Modes (`🏭 Factory | 🔀 Flowchart | 🧩 Skills`)**: Switch cleanly at the top between the Plush Factory Kanban board, the interactive DAG workflow graph, and zero-token static execution graphs of every locally installed Skill.
- **Zero-Token Skill Flow Viewer**: Automatically scans installed `SKILL.md` files (user, agent, plugin, and built-in skills) and parses them locally into interactive DAG flowcharts with expandable sub-items—preview how any Skill works **without running it or spending a single token**. Wide panes automatically switch to a dual-pane directory + graph layout, with one-click jump to `SKILL.md` or run.
- **Colorful Semantic DAG Canvas**: Nodes automatically pick gradient semantic icons (files, code/UI, AI/subagents, shell/deploy, decisions) with automatic topological layout for sequential steps and parallel branches.
- **Expandable Child Action Branches**: Lifecycle hooks bind every tool call (`read_file`, `edit_file`, `write_file`, `run_command`, `search_web`, `invoke_subagent`, MCP calls) to the active workflow node and extend them as a crisp branch to the right of the node. Clicking a file action opens the source file directly in Antigravity's side pane.
- **4-Edge Magnetic Session Bubble Dock**: Each active or recent conversation appears as an individual color-coded bubble docked to the canvas edge. Drag the handle (`⋮⋮`) to snap the dock to the **top, bottom, left, or right** edge (auto-switching between vertical and horizontal layouts), hover any bubble to inspect its real conversation title and live progress, and click to switch instantly.
- **Real Conversation Titles & History Replay**: Syncs real conversation titles from Antigravity's local `ConversationService`. Every new turn in a conversation automatically archives the previous finished run into history, with grouping (`Running` / `Today` / `Earlier`), search, single-item delete, clear-all, and a full-width dual-pane history browser in global sidebar mode.
- **Three-Layer Automatic Tracking**:
  1. **Declarative DAG**: Bundled `rules/AGENTS.md` guides agents to call `flow_set_workflow` and `flow_update_node` on Skills and multi-step tasks.
  2. **Native Checklist Mirroring**: Automatically mirrors Antigravity's `update_steps` tool calls into a live graph.
  3. **Hook Trace Fallback & Auto-Finish**: `PreInvocation`, `PreToolUse`, `PostToolUse`, and `Stop` hooks capture every tool call and cleanly finalize any in-flight nodes when a turn ends.
- **Responsive Dual Views & Theme Sync**: Automatically switches between full DAG canvas (wide pane) and compact icon card list (narrow pane), fully synced with Antigravity's light and dark theme variables.
- **One-Click Node Inspector**: Click any node to open a sleek single-row bottom inspector with **Rerun Step**, **Ask Agent**, and **Attach to Context**.

---

## How It Works

```text
Antigravity Agent Execution
  ├── 1. Agent calls MCP tools (flow_set_workflow / flow_update_node)
  ├── 2. Lifecycle Hooks (PreInvocation / PreToolUse / PostToolUse / Stop)
  │        └── Atomically persist per-turn state to ${PLUGIN_DATA}/state.json
  │        └── Sync real conversation titles via ConversationService/ListConversations
  └── 3. Side-Pane / Global MCP App (ui://workflow-live/app.html)
           └── Single-file bundled UI polls via app-only tool and renders live DAG + child branches
```

Only `flow_open` registers the `aux_pane` and `global` UI entrypoints; `flow_set_workflow` and `flow_update_node` are pure data tools so multi-step updates always refresh the **same** side-pane tab without spawning duplicate tabs.

---

## Quick Install

### Prerequisites

- **Antigravity** desktop app
- **Node.js 20+** and `npm`

### Install on macOS / Linux

```bash
git clone https://github.com/TideSparrow/antigravity-workflow-live.git
cd antigravity-workflow-live
chmod +x install.sh
./install.sh
```

This installs dependencies, builds the self-contained MCP App HTML bundle, and deploys the plugin to:

```text
~/.gemini/config/plugins/workflow-live/
```

### Usage

1. Open Antigravity (refresh or restart once if the new plugin does not yet appear in the `+` menu).
2. Click **`+`** in the right side pane and pick **Workflow Live** (or open **Workflow Live** from the left global sidebar), or simply ask the agent: *"Open Workflow Live"*.
3. Run any Skill or multi-step task and watch the graph, child action branches, and session bubbles update in real time.

---

## Development

```bash
git clone https://github.com/TideSparrow/antigravity-workflow-live.git
cd antigravity-workflow-live

npm install
npm run build:ui
```

### Project Structure

```text
antigravity-workflow-live/
├── plugin.json          # Antigravity plugin manifest
├── mcp_config.json      # Local stdio MCP server config
├── hooks.json           # PreInvocation / PreToolUse / PostToolUse / Stop hooks
├── rules/AGENTS.md      # Rule guiding agents to keep the workflow graph updated
├── hooks/track.mjs      # Zero-dependency lifecycle hook & title sync script
├── server/
│   ├── index.mjs        # MCP server (UI resource, workflow tools, app-only polling)
│   ├── skills.mjs       # Local Skill scanner & zero-token SKILL.md flow parser
│   └── store.mjs        # Atomic local JSON storage & per-turn history archiving
├── ui/
│   ├── build.mjs        # esbuild single-file HTML bundler
│   └── src/
│       ├── main.ts      # DAG layout, child action branches, 4-edge bubble dock, history UI
│       └── styles.css   # Light & dark theme styling
├── assets/logo.svg      # Plugin vector logo
└── install.sh           # One-command installer script
```

---

## Privacy, Token Cost & Safety

- **100% Local-First**: All workflow state stays on your machine in `${PLUGIN_DATA}/state.json`. Zero external network calls, zero telemetry.
- **Minimal Token & Resource Footprint**: Lifecycle hooks, side-pane polling, history replay, and the **Skill Flow Viewer** use **0 LLM tokens** (pure local Node.js). Only optional agent-authored DAG calls (`rules/AGENTS.md`) use a tiny fraction of tokens on 3+ step tasks—remove `rules/AGENTS.md` if you want strictly zero token overhead.
- **Official Extension APIs Only**: Uses documented Antigravity Plugins, MCP Apps, Lifecycle Hooks, and local `ConversationService` APIs without modifying app binaries or `config.json`.
- **Easy Removal**: Disable it on the Antigravity Plugins page or delete `~/.gemini/config/plugins/workflow-live`.

---

## License

Released under the [MIT License](LICENSE).
