#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  resolveDataDir,
  readState,
  writeState,
  createRun,
  findOrCreateRun,
  getLatestRunForConversation,
  computeRunStatus,
} from './store.mjs';
import { listInstalledSkills, parseSkillFlow } from './skills.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://workflow-live/app.html';
const DEFAULT_HTML_PATH = path.resolve(__dirname, '..', 'ui', 'dist', 'app.html');

function parseArgs(argv) {
  let dataDir = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--data-dir=')) {
      dataDir = a.slice('--data-dir='.length);
    } else if (a === '--data-dir' && argv[i + 1]) {
      dataDir = argv[++i];
    }
  }
  return { dataDir: resolveDataDir(dataDir) };
}

const { dataDir } = parseArgs(process.argv.slice(2));

function getSnapshot({ runId, conversationId, preferUserFocused = false } = {}) {
  const state = readState(dataDir);
  const runs = [...state.runs].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  let selectedId = null;
  if (runId && runs.some((r) => r.id === runId)) {
    selectedId = runId;
  } else if (conversationId) {
    const latest = getLatestRunForConversation(state, conversationId);
    if (latest) selectedId = latest.id;
  }

  if (!selectedId) {
    if (preferUserFocused && state.lastUserConversationId) {
      const latest = getLatestRunForConversation(state, state.lastUserConversationId);
      if (latest) selectedId = latest.id;
    }
    if (!selectedId && state.activeRunId && runs.some((r) => r.id === state.activeRunId)) {
      selectedId = state.activeRunId;
    }
    if (!selectedId && runs.length > 0) {
      selectedId = runs[0].id;
    }
  }

  const titlesMap = state.conversationTitles || {};
  const projMap = state.projectNames || {};
  const globalConvs = Array.isArray(state.globalConversations) ? state.globalConversations : [];
  const globalById = new Map(globalConvs.map((c) => [c.id, c]));

  const resolveProjectName = (convId) => {
    if (!convId) return '';
    if (projMap[`conv:${convId}`]) return projMap[`conv:${convId}`];
    const gc = globalById.get(convId);
    if (!gc) return globalConvs.length > 0 ? '子代理' : '';
    if (!gc.projectId || gc.projectId === 'outside-of-project') return '独立对话';
    if (projMap[gc.projectId]) return projMap[gc.projectId];
    return `项目 ${gc.projectId.slice(0, 4)}`;
  };

  // Track the newest run per conversation so live conversation runState maps only to its latest turn
  const latestRunIdByConv = new Map();
  for (const r of runs) {
    const cid = r.conversationId || r.id;
    if (cid && !latestRunIdByConv.has(cid)) {
      latestRunIdByConv.set(cid, r.id);
    }
  }

  const syncedAt = state._titlesSyncedAt || 0;
  const getLiveRunState = (r) => {
    if (!r) return { status: 'idle', turnActive: false };
    const cid = r.conversationId || null;
    const gc = cid ? globalById.get(cid) : null;
    const isLatest = !cid || latestRunIdByConv.get(cid) === r.id;
    const hasInFlightTrace = (r.traces || []).some(
      (t) => t.status === 'running' && Date.now() - (t.startedAt || r.updatedAt || 0) < 5 * 60 * 1000
    );

    // If ListConversations synced AFTER this run's last update and reported IDLE, it is definitely finished
    if (
      gc &&
      gc.runState === 'RUN_STATE_IDLE' &&
      syncedAt > (r.updatedAt || 0) + 2000 &&
      !hasInFlightTrace
    ) {
      const doneStatus =
        (r.nodes || []).some((n) => n.status === 'failed') ||
        (r.traces || []).some((t) => t.status === 'failed')
          ? 'failed'
          : (r.nodes || []).length > 0 || (r.traces || []).length > 0
          ? 'done'
          : 'idle';
      return { status: doneStatus, turnActive: false };
    }

    const baseStatus = computeRunStatus(r);
    if (baseStatus === 'running') {
      return { status: 'running', turnActive: true };
    }
    if (isLatest && r.turnActive !== false && gc?.runState === 'RUN_STATE_RUNNING') {
      return { status: 'running', turnActive: true };
    }
    return { status: baseStatus, turnActive: false };
  };

  const resolveConvTitle = (r) => {
    const mapped = (r.conversationId && titlesMap[r.conversationId]) || titlesMap[r.id];
    if (mapped && mapped !== 'Untitled Conversation') return mapped;
    const gc = r.conversationId ? globalById.get(r.conversationId) : null;
    if (gc?.title && gc.title !== 'Untitled Conversation' && gc.title !== '新对话') return gc.title;
    if (r.title && r.title !== 'Current Task' && r.title !== 'Untitled Conversation') return r.title;
    const firstTrace = (r.traces || [])[0];
    if (firstTrace?.label && !/^\d+:\d+$/.test(firstTrace.label)) return firstTrace.label;
    return gc ? '新对话' : '后台子代理任务';
  };

  const activeRun = runs.find((r) => r.id === selectedId) || null;
  const boundConvId = activeRun?.conversationId || conversationId || state.lastUserConversationId || null;

  // Compute "Shipped Today" count & cross-session factory items for the v3 Factory Board
  const nowDate = new Date();
  const isSameDay = (ts) => {
    if (!ts) return false;
    const d = new Date(ts);
    return (
      d.getFullYear() === nowDate.getFullYear() &&
      d.getMonth() === nowDate.getMonth() &&
      d.getDate() === nowDate.getDate()
    );
  };

  let shippedTodayCount = 0;
  const factoryRuns = [];
  // Prioritize currently running runs first so active tasks are NEVER pushed out of the top slice!
  const prioritizedRuns = [
    ...runs.filter((r) => getLiveRunState(r).status === 'running'),
    ...runs.filter((r) => getLiveRunState(r).status !== 'running'),
  ];

  for (const r of runs) {
    if (isSameDay(r.updatedAt)) {
      const doneNodes = (r.nodes || []).filter((n) => n.status === 'done').length;
      if (doneNodes > 0) shippedTodayCount += doneNodes;
      else if (getLiveRunState(r).status === 'done' && (r.traces || []).length > 0) shippedTodayCount += 1;
    }
  }

  for (const r of prioritizedRuns) {
    const live = getLiveRunState(r);
    const hasWork =
      live.status === 'running' ||
      (r.nodes || []).length > 0 ||
      (r.traces || []).length > 0;
    if ((live.status === 'running' || factoryRuns.length < 22) && hasWork) {
      const pName = resolveProjectName(r.conversationId || r.id);
      const allTraces = r.traces || [];
      const runningTraces = allTraces.filter((t) => t.status === 'running');
      const otherTraces = allTraces.filter((t) => t.status !== 'running').slice(-10);
      // Merge running traces + latest finished traces in original order so in-flight tools are NEVER sliced off!
      const keepIds = new Set([...runningTraces, ...otherTraces].map((t) => t.id));
      const keptTraces = allTraces.filter((t) => keepIds.has(t.id));

      factoryRuns.push({
        id: r.id,
        conversationId: r.conversationId || null,
        projectName: pName,
        title: r.title,
        conversationTitle: resolveConvTitle(r),
        status: live.status,
        turnActive: live.turnActive,
        currentFocus: r.currentFocus || '',
        updatedAt: r.updatedAt,
        nodes: (r.nodes || []).slice(0, 14),
        traces: keptTraces,
      });
    }
  }

  // Ensure EVERY globalConversation currently in RUN_STATE_RUNNING has a live running entry in factoryRuns!
  // (Previously checked all factoryRuns including finished ones, which hid new turns on conversations with past runs.)
  const runningFactoryConvIds = new Set(
    factoryRuns.filter((r) => r.status === 'running').map((r) => r.conversationId || r.id)
  );
  for (const gc of globalConvs) {
    if (gc.runState === 'RUN_STATE_RUNNING' && !runningFactoryConvIds.has(gc.id)) {
      const latestForGc = runs.find((r) => r.conversationId === gc.id);
      // Skip only if Stop explicitly finished this conversation AFTER the last ListConversations timestamp
      if (latestForGc && latestForGc.turnActive === false && (latestForGc.updatedAt || 0) >= syncedAt) {
        continue;
      }
      const existingInFactory = factoryRuns.find((fr) => fr.conversationId === gc.id);
      if (existingInFactory && existingInFactory.id === latestForGc?.id) {
        existingInFactory.status = 'running';
        existingInFactory.turnActive = true;
      } else {
        factoryRuns.unshift({
          id: `conv:${gc.id}`,
          conversationId: gc.id,
          projectName: resolveProjectName(gc.id),
          title: gc.title,
          conversationTitle: gc.title,
          status: 'running',
          turnActive: true,
          currentFocus: '',
          updatedAt: gc.updateTime,
          nodes: [],
          traces: [],
        });
      }
      runningFactoryConvIds.add(gc.id);
    }
  }

  // Merge all global conversations (even ones without a workflow run yet!) so user can browse all projects & sessions
  const runSummaryList = runs.map((r) => {
    const live = getLiveRunState(r);
    const runningNode = (r.nodes || []).find((n) => n.status === 'running');
    const runningTrace = (r.traces || []).find((t) => t.status === 'running');
    const cid = r.conversationId || null;
    return {
      id: r.id,
      conversationId: cid,
      projectName: resolveProjectName(cid || r.id),
      title: r.title,
      conversationTitle: resolveConvTitle(r),
      currentStepTitle:
        runningNode?.title ||
        runningTrace?.label ||
        r.currentFocus ||
        (live.status === 'running' ? '正在思考与生成...' : ''),
      status: live.status,
      source: r.source,
      nodeCount: (r.nodes || []).length,
      doneCount: (r.nodes || []).filter((n) => n.status === 'done' || n.status === 'skipped').length,
      traceCount: (r.traces || []).length,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  });

  const coveredConvIds = new Set(runSummaryList.map((r) => r.conversationId || r.id));
  for (const gc of globalConvs) {
    if (coveredConvIds.has(gc.id)) continue;
    const isRunning = gc.runState === 'RUN_STATE_RUNNING';
    runSummaryList.push({
      id: `conv:${gc.id}`,
      conversationId: gc.id,
      projectName: resolveProjectName(gc.id),
      title: gc.title,
      conversationTitle: gc.title,
      currentStepTitle: '',
      status: isRunning ? 'running' : 'idle',
      source: 'global',
      nodeCount: 0,
      doneCount: 0,
      traceCount: 0,
      createdAt: gc.updateTime,
      updatedAt: gc.updateTime,
    });
  }

  const activeLive = activeRun ? getLiveRunState(activeRun) : null;

  return {
    activeRunId: selectedId,
    activeRun: activeRun
      ? {
          ...activeRun,
          status: activeLive.status,
          turnActive: activeLive.turnActive,
          currentFocus: activeRun.currentFocus || '',
          projectName: resolveProjectName(activeRun.conversationId || activeRun.id),
          conversationTitle: resolveConvTitle(activeRun),
        }
      : null,
    boundConversationId: boundConvId,
    lastUserConversationId: state.lastUserConversationId || null,
    shippedTodayCount,
    factoryRuns,
    runs: runSummaryList,
    serverTime: Date.now(),
  };
}

const server = new McpServer({
  name: 'workflow-live',
  version: '2.0.0',
});

server.registerResource(
  'workflow-live-app',
  APP_URI,
  {
    title: 'Workflow Live Visualizer',
    description: 'Interactive real-time workflow graph with history playback.',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const htmlPath = process.env.WORKFLOW_LIVE_APP_HTML || DEFAULT_HTML_PATH;
    const html = fs.readFileSync(htmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    };
  }
);

const PANE_AND_GLOBAL_META = {
  ui: { resourceUri: APP_URI },
  'com.google.antigravity/ui': {
    entrypoints: [
      { type: 'aux_pane', title: 'Workflow Live', hideFloatingComposer: true },
      { type: 'global', title: 'Workflow Live' },
    ],
  },
};

const APP_ONLY_META = {
  ui: { visibility: ['app'] },
};

// 1. Only entrypoint tool — opens/focuses the single Workflow Live pane
server.registerTool(
  'flow_open',
  {
    title: 'Workflow Live',
    description:
      'Open or focus the Workflow Live side pane or global history view.',
    inputSchema: {
      runId: z.string().optional().describe('Optional workflow/run ID to focus.'),
    },
    _meta: PANE_AND_GLOBAL_META,
  },
  async ({ runId }) => {
    const snapshot = getSnapshot({ runId, preferUserFocused: !runId });
    const active = snapshot.activeRun;
    const textSummary = active
      ? `Opened Workflow Live: "${active.title}" (${active.status}, ${active.nodes.length} steps, ${active.traces.length} traces).`
      : 'Opened Workflow Live. Waiting for a workflow or tool execution to start.';
    return {
      content: [{ type: 'text', text: textSummary }],
      structuredContent: snapshot,
    };
  }
);

// 2. Define or replace a workflow DAG (data-only; updates open pane via polling)
server.registerTool(
  'flow_set_workflow',
  {
    title: 'Set Live Workflow Graph',
    description:
      'Create or update the live visual workflow DAG for the current task. Edges default to sequential order if omitted.',
    inputSchema: {
      title: z.string().describe('Short human-readable workflow title.'),
      runId: z
        .string()
        .optional()
        .describe('Optional run ID (defaults to current conversation latest run).'),
      nodes: z
        .array(
          z.object({
            id: z.string().describe('Unique node ID, e.g. "plan", "build", "test".'),
            title: z.string().describe('Short node label (2-6 words).'),
            description: z.string().optional().describe('Optional details shown when clicked.'),
            type: z
              .enum(['start', 'step', 'decision', 'human', 'subagent', 'end'])
              .optional()
              .describe('Visual node type. Defaults to "step".'),
            status: z
              .enum(['pending', 'running', 'done', 'failed', 'skipped'])
              .optional()
              .describe('Initial node status. Defaults to "pending".'),
            summary: z.string().optional().describe('Optional output or progress note.'),
          })
        )
        .min(1),
      edges: z
        .array(
          z.object({
            from: z.string(),
            to: z.string(),
            label: z.string().optional(),
          })
        )
        .optional()
        .describe('Directed edges between node IDs. If omitted, nodes are chained sequentially.'),
    },
  },
  async ({ title, runId, nodes, edges }) => {
    const state = readState(dataDir);
    const convId = state.lastConversationId || state.lastUserConversationId || null;
    let run = null;

    if (runId) {
      run = findOrCreateRun(state, runId, { conversationId: convId, title, source: 'workflow' });
    } else if (convId) {
      const latest = getLatestRunForConversation(state, convId);
      if (latest && latest.status !== 'done' && latest.status !== 'failed') {
        run = latest;
      } else {
        run = createRun(state, `${convId}__${Date.now()}`, {
          conversationId: convId,
          title,
          source: 'workflow',
        });
      }
    } else {
      run = createRun(state, `wf_${Date.now()}`, { title, source: 'workflow' });
    }

    const now = Date.now();
    run.title = title;
    run.source = 'workflow';

    const prevMap = new Map((run.nodes || []).map((n) => [n.id, n]));
    run.nodes = nodes.map((n) => {
      const prev = prevMap.get(n.id);
      const status = n.status || 'pending';
      let startedAt = prev?.startedAt || null;
      let finishedAt = prev?.finishedAt || null;
      if (status === 'running' && !startedAt) startedAt = now;
      if ((status === 'done' || status === 'failed' || status === 'skipped') && !finishedAt) {
        if (!startedAt) startedAt = now;
        finishedAt = now;
      }
      if (status === 'pending') {
        startedAt = null;
        finishedAt = null;
      }
      return {
        id: n.id,
        title: n.title,
        description: n.description || '',
        type: n.type || 'step',
        status,
        summary: n.summary || prev?.summary || '',
        error: prev?.error || null,
        startedAt,
        finishedAt,
      };
    });

    if (edges && edges.length > 0) {
      run.edges = edges.map((e) => ({
        from: e.from,
        to: e.to,
        label: e.label || '',
      }));
    } else {
      run.edges = [];
      for (let i = 0; i < run.nodes.length - 1; i++) {
        run.edges.push({ from: run.nodes[i].id, to: run.nodes[i + 1].id, label: '' });
      }
    }

    run.turnActive = true;
    run.status = computeRunStatus(run);
    run.updatedAt = now;
    state.activeRunId = run.id;
    writeState(dataDir, state);

    const snapshot = getSnapshot({ runId: run.id });
    return {
      content: [
        {
          type: 'text',
          text: `Workflow "${title}" initialized (runId="${run.id}", ${run.nodes.length} nodes, ${run.edges.length} edges). Pass runId="${run.id}" to flow_update_node.`,
        },
      ],
      structuredContent: snapshot,
    };
  }
);

// 3. Update node status (data-only)
server.registerTool(
  'flow_update_node',
  {
    title: 'Update Workflow Node Status',
    description:
      'Update the status, summary, or error of a workflow node (and optionally mark the next node running in one call).',
    inputSchema: {
      runId: z.string().optional().describe('Optional run ID (defaults to active run).'),
      nodeId: z.string().describe('Target node ID to update.'),
      status: z.enum(['pending', 'running', 'done', 'failed', 'skipped']),
      summary: z.string().optional().describe('Brief outcome or live progress note.'),
      error: z.string().optional().describe('Error details when status is "failed".'),
      nextNodeId: z.string().optional().describe('Optional next node ID to immediately mark running.'),
    },
  },
  async ({ runId, nodeId, status, summary, error, nextNodeId }) => {
    const state = readState(dataDir);
    const id = runId || state.activeRunId;
    const run = state.runs.find((r) => r.id === id);
    if (!run) {
      return {
        content: [{ type: 'text', text: 'No active workflow found. Call flow_set_workflow first.' }],
        structuredContent: getSnapshot(),
      };
    }

    const now = Date.now();
    const node = (run.nodes || []).find((n) => n.id === nodeId);
    if (node) {
      node.status = status;
      if (summary !== undefined) node.summary = summary;
      if (error !== undefined) node.error = error;
      if (status === 'running') {
        node.startedAt = node.startedAt || now;
        node.finishedAt = null;
        node.error = null;
      } else if (status === 'done' || status === 'failed' || status === 'skipped') {
        node.startedAt = node.startedAt || now;
        node.finishedAt = now;
      } else if (status === 'pending') {
        node.startedAt = null;
        node.finishedAt = null;
        node.error = null;
      }
    }

    if (nextNodeId) {
      const nextNode = (run.nodes || []).find((n) => n.id === nextNodeId);
      if (nextNode) {
        nextNode.status = 'running';
        nextNode.startedAt = nextNode.startedAt || now;
        nextNode.finishedAt = null;
        nextNode.error = null;
      }
    }

    run.turnActive = true;
    run.status = computeRunStatus(run);
    run.updatedAt = now;
    state.activeRunId = run.id;
    writeState(dataDir, state);

    return {
      content: [
        {
          type: 'text',
          text: `Updated node "${nodeId}" -> ${status}${nextNodeId ? `, started "${nextNodeId}"` : ''}.`,
        },
      ],
      structuredContent: getSnapshot({ runId: run.id }),
    };
  }
);

// 4. App-only live polling tool (supports locking to a specific historical runId OR following a bound conversationId)
server.registerTool(
  'flow_get_state',
  {
    title: 'Get Live Workflow State',
    description: 'Internal app tool to poll the latest workflow state and history.',
    inputSchema: {
      runId: z.string().optional(),
      conversationId: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ runId, conversationId }) => {
    const snapshot = getSnapshot({ runId, conversationId, preferUserFocused: !runId && !conversationId });
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: snapshot,
    };
  }
);

// 5. App-only tool to delete a single history run or clear all history
server.registerTool(
  'flow_clear',
  {
    title: 'Clear Workflow History',
    description: 'Internal app tool to delete a specific run or clear all history.',
    inputSchema: {
      runId: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ runId }) => {
    const state = readState(dataDir);
    if (runId) {
      state.runs = state.runs.filter((r) => r.id !== runId);
      if (state.activeRunId === runId) {
        state.activeRunId = state.runs[0]?.id ?? null;
      }
      for (const [cid, rid] of Object.entries(state.sessionLatestRun || {})) {
        if (rid === runId) {
          const fallback = state.runs.find((r) => r.conversationId === cid);
          if (fallback) state.sessionLatestRun[cid] = fallback.id;
          else delete state.sessionLatestRun[cid];
        }
      }
    } else {
      state.runs = [];
      state.activeRunId = null;
      state.sessionLatestRun = {};
    }
    writeState(dataDir, state);
    return {
      content: [{ type: 'text', text: 'cleared' }],
      structuredContent: getSnapshot({ preferUserFocused: true }),
    };
  }
);

// 6. App-only tool to list all installed Antigravity skills
server.registerTool(
  'flow_list_skills',
  {
    title: 'List Installed Skills',
    description: 'Internal app tool to list locally installed SKILL.md definitions.',
    inputSchema: {},
    _meta: APP_ONLY_META,
  },
  async () => {
    const skills = listInstalledSkills();
    return {
      content: [{ type: 'text', text: `Found ${skills.length} skills` }],
      structuredContent: { skills },
    };
  }
);

// 7. App-only tool to parse a selected SKILL.md into a visual workflow graph
server.registerTool(
  'flow_parse_skill',
  {
    title: 'Parse Skill Execution Flow',
    description: 'Internal app tool to parse a SKILL.md file into a static workflow DAG.',
    inputSchema: {
      filePath: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async ({ filePath }) => {
    const parsed = parseSkillFlow(filePath);
    if (!parsed) {
      return {
        content: [{ type: 'text', text: 'Skill file not found' }],
        structuredContent: { error: 'Skill file not found' },
      };
    }
    return {
      content: [{ type: 'text', text: `Parsed ${parsed.skillName} (${parsed.nodes.length} steps)` }],
      structuredContent: parsed,
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('workflow-live server error:', err);
  process.exit(1);
});
