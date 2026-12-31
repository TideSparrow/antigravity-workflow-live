import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const MAX_RUNS = 60;
const MAX_TRACES_PER_RUN = 150;

export function resolveDataDir(cliArg) {
  const dir =
    cliArg ||
    process.env.PLUGIN_DATA ||
    path.join(os.homedir(), '.gemini', 'config', 'plugins', 'workflow-live', 'data');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function stateFilePath(dataDir) {
  return path.join(dataDir, 'state.json');
}

export function readState(dataDir) {
  const file = stateFilePath(dataDir);
  try {
    if (!fs.existsSync(file)) {
      return {
        activeRunId: null,
        lastUserConversationId: null,
        lastConversationId: null,
        sessionLatestRun: {},
        conversationTitles: {},
        projectNames: {},
        globalConversations: [],
        runs: [],
      };
    }
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.runs)) {
      return {
        activeRunId: null,
        lastUserConversationId: null,
        lastConversationId: null,
        sessionLatestRun: {},
        conversationTitles: {},
        projectNames: {},
        globalConversations: [],
        runs: [],
      };
    }
    if (!parsed.sessionLatestRun || typeof parsed.sessionLatestRun !== 'object') {
      parsed.sessionLatestRun = {};
    }
    if (!parsed.conversationTitles || typeof parsed.conversationTitles !== 'object') {
      parsed.conversationTitles = {};
    }
    if (!parsed.projectNames || typeof parsed.projectNames !== 'object') {
      parsed.projectNames = {};
    }
    if (!Array.isArray(parsed.globalConversations)) {
      parsed.globalConversations = [];
    }
    return parsed;
  } catch {
    return {
      activeRunId: null,
      lastUserConversationId: null,
      lastConversationId: null,
      sessionLatestRun: {},
      conversationTitles: {},
      runs: [],
    };
  }
}

export function writeState(dataDir, state) {
  fs.mkdirSync(dataDir, { recursive: true });
  if (state.runs.length > MAX_RUNS) {
    state.runs = state.runs
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, MAX_RUNS);
  }
  const file = stateFilePath(dataDir);
  const tmp = `${file}.tmp.${process.pid}.${Math.random().toString(36).slice(2, 8)}`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

export function getLatestRunForConversation(state, convId) {
  if (!convId) return null;
  const mappedId = state.sessionLatestRun?.[convId];
  if (mappedId) {
    const found = state.runs.find((r) => r.id === mappedId);
    if (found) return found;
  }
  return (
    state.runs
      .filter((r) => r.conversationId === convId || r.id === convId)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null
  );
}

export function createRun(state, runId, defaults = {}) {
  const now = Date.now();
  const run = {
    id: runId,
    conversationId: defaults.conversationId || null,
    title: defaults.title || 'Untitled Workflow',
    source: defaults.source || 'hooks',
    status: defaults.status || 'running',
    turnActive: Boolean(defaults.turnActive),
    currentFocus: defaults.currentFocus || '',
    createdAt: now,
    updatedAt: now,
    nodes: [],
    edges: [],
    traces: [],
  };
  state.runs.unshift(run);
  state.activeRunId = run.id;
  if (run.conversationId) {
    state.sessionLatestRun = state.sessionLatestRun || {};
    state.sessionLatestRun[run.conversationId] = run.id;
  }
  return run;
}

export function findOrCreateRun(state, runId, defaults = {}) {
  let run = state.runs.find((r) => r.id === runId);
  const now = Date.now();
  if (!run) {
    return createRun(state, runId, defaults);
  }
  run.updatedAt = now;
  if (defaults.title && (!run.title || run.title === 'Untitled Workflow')) {
    run.title = defaults.title;
  }
  if (defaults.conversationId && !run.conversationId) {
    run.conversationId = defaults.conversationId;
  }
  state.activeRunId = run.id;
  if (run.conversationId) {
    state.sessionLatestRun = state.sessionLatestRun || {};
    state.sessionLatestRun[run.conversationId] = run.id;
  }
  return run;
}

export function computeRunStatus(run) {
  const isFreshTurn =
    Boolean(run.turnActive) && Date.now() - (run.updatedAt || 0) < 10 * 60 * 1000;
  if (run.nodes && run.nodes.length > 0) {
    if (run.nodes.some((n) => n.status === 'running')) return 'running';
    if (isFreshTurn && run.nodes.some((n) => n.status === 'pending')) return 'running';
    if (run.nodes.some((n) => n.status === 'failed')) return 'failed';
    if (run.nodes.every((n) => n.status === 'done' || n.status === 'skipped')) {
      return isFreshTurn ? 'running' : 'done';
    }
    if (run.nodes.some((n) => n.status === 'done')) return 'running';
    return isFreshTurn ? 'running' : 'idle';
  }
  if (run.traces && run.traces.length > 0) {
    if (run.traces.some((t) => t.status === 'running')) return 'running';
    if (isFreshTurn) return 'running';
    if (run.traces.some((t) => t.status === 'failed')) return 'failed';
    return 'done';
  }
  return isFreshTurn ? 'running' : 'idle';
}

export function upsertTrace(run, trace) {
  if (!Array.isArray(run.traces)) run.traces = [];
  const idx = run.traces.findIndex((t) => t.id === trace.id);
  if (idx >= 0) {
    run.traces[idx] = { ...run.traces[idx], ...trace };
  } else {
    run.traces.push(trace);
    if (run.traces.length > MAX_TRACES_PER_RUN) {
      run.traces = run.traces.slice(-MAX_TRACES_PER_RUN);
    }
  }
}
