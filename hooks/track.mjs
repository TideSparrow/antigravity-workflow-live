#!/usr/bin/env node
import {
  resolveDataDir,
  readState,
  writeState,
  createRun,
  getLatestRunForConversation,
  computeRunStatus,
  upsertTrace,
} from '../server/store.mjs';

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(''));
  });
}

function formatActionMeta(toolName, args) {
  const map = {
    read_file: { verb: '读取', kind: 'read' },
    edit_file: { verb: '编辑', kind: 'edit' },
    write_file: { verb: '写入', kind: 'edit' },
    run_command: { verb: '命令', kind: 'cmd' },
    search_web: { verb: '搜索', kind: 'web' },
    invoke_subagent: { verb: '子代理', kind: 'ai' },
    call_mcp_tool: { verb: 'MCP', kind: 'mcp' },
    ask_question: { verb: '提问', kind: 'human' },
  };
  const info = map[toolName] || { verb: toolName, kind: 'tool' };
  const filePath = args && typeof args.Path === 'string' ? args.Path : null;
  return { ...info, filePath };
}

function summarizeArgs(toolName, args) {
  if (!args || typeof args !== 'object') return '';
  if (args.toolSummary) return String(args.toolSummary);
  if (args.CommandLine) return String(args.CommandLine).slice(0, 80);
  if (args.Path) return String(args.Path).split('/').slice(-2).join('/');
  if (args.query) return String(args.query).slice(0, 70);
  if (args.Role) return `${args.Role}${args.TypeName ? ` (${args.TypeName})` : ''}`;
  if (args.ToolName) return `${args.ServerName || 'mcp'}:${args.ToolName}`;
  if (args.focus) return String(args.focus);
  const firstVal = Object.values(args).find((v) => typeof v === 'string' && v.trim().length > 0);
  return firstVal ? String(firstVal).slice(0, 70) : '';
}

function isInternalFlowTool(name) {
  if (!name) return false;
  const lower = name.toLowerCase();
  return (
    lower.includes('workflow_live') ||
    lower.includes('workflow-live') ||
    lower.startsWith('flow_')
  );
}

function ensureActiveRunForConversation(state, convId, title) {
  let run = getLatestRunForConversation(state, convId);
  if (!run) {
    run = createRun(state, `${convId}__${Date.now()}`, {
      conversationId: convId,
      title,
      source: 'hooks',
      status: 'running',
    });
  }
  return run;
}

async function syncConversationTitles(state) {
  const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
  const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
  if (!addr || !token) return;
  const now = Date.now();
  if (state._titlesSyncedAt && now - state._titlesSyncedAt < 8000) return;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1200);
    const resp = await fetch(
      `http://${addr}/product.v1.ConversationService/ListConversations`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': token,
        },
        body: JSON.stringify({ pageSize: 50, includeArchived: false }),
        signal: ctrl.signal,
      }
    );
    clearTimeout(timer);
    if (!resp.ok) return;
    const data = await resp.json();
    state.conversationTitles = state.conversationTitles || {};
    for (const c of data.conversations || []) {
      const t = c?.annotations?.title || c?.title;
      if (c?.id && t) {
        state.conversationTitles[c.id] = String(t).trim();
      }
    }
    state._titlesSyncedAt = now;
  } catch {
    // Non-blocking best-effort sync
  }
}

async function main() {
  const raw = await readStdin();
  let payload = {};
  try {
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    payload = {};
  }

  const event = payload.hookEventName || '';
  const dataDir = resolveDataDir();

  try {
    const convId = payload.conversationId || 'default';
    const rawTitle = (payload.lastUserInput || '').trim().replace(/\s+/g, ' ');
    const title = rawTitle ? rawTitle.slice(0, 60) : 'Current Task';
    const state = readState(dataDir);

    if (convId && convId !== 'default') {
      state.lastConversationId = convId;
    }

    if (event === 'PreInvocation' || event === 'Stop') {
      await syncConversationTitles(state);
    }

    if (event === 'PreInvocation') {
      if (convId && convId !== 'default') {
        state.lastUserConversationId = convId;
      }
      const existing = getLatestRunForConversation(state, convId);
      const hasFinishedContent =
        existing &&
        (existing.status === 'done' || existing.status === 'failed') &&
        ((existing.nodes && existing.nodes.length > 0) ||
          (existing.traces && existing.traces.length > 0));

      if (!existing || hasFinishedContent) {
        // Archive previous finished run into history and start a fresh run for this new user turn!
        createRun(state, `${convId}__${Date.now()}`, {
          conversationId: convId,
          title,
          source: 'hooks',
          status: 'idle',
        });
      } else {
        if (rawTitle && existing.source !== 'workflow' && existing.nodes.length === 0) {
          existing.title = title;
        }
        existing.updatedAt = Date.now();
        state.activeRunId = existing.id;
      }
      writeState(dataDir, state);
    } else if (event === 'PreToolUse' || event === 'PostToolUse') {
      const tc = payload.toolCall || {};
      const toolName = tc.name || 'unknown_tool';
      const args = tc.args || {};

      if (isInternalFlowTool(toolName)) {
        if (convId && convId !== 'default') {
          writeState(dataDir, state);
        }
      } else if (toolName === 'update_steps' && Array.isArray(args.steps)) {
        const run = ensureActiveRunForConversation(state, convId, title);
        if (run.source !== 'workflow') {
          const now = Date.now();
          const prevByTitle = new Map((run.nodes || []).map((n) => [n.title, n]));
          const nodes = args.steps.map((s, idx) => {
            const statusMap = {
              pending: 'pending',
              in_progress: 'running',
              done: 'done',
              failed: 'failed',
              skipped: 'skipped',
            };
            const mappedStatus = statusMap[s.status] || 'pending';
            const prev = prevByTitle.get(s.title);
            let startedAt = prev?.startedAt || null;
            let finishedAt = prev?.finishedAt || null;
            if (mappedStatus === 'running' && !startedAt) startedAt = now;
            if ((mappedStatus === 'done' || mappedStatus === 'failed' || mappedStatus === 'skipped') && !finishedAt) {
              if (!startedAt) startedAt = now;
              finishedAt = now;
            }
            if (mappedStatus === 'pending') {
              startedAt = null;
              finishedAt = null;
            }
            return {
              id: `step_${idx + 1}`,
              title: s.title || `Step ${idx + 1}`,
              description: '',
              type: 'step',
              status: mappedStatus,
              summary: prev?.summary || '',
              error: prev?.error || null,
              startedAt,
              finishedAt,
            };
          });
          const edges = [];
          for (let i = 0; i < nodes.length - 1; i++) {
            edges.push({ from: nodes[i].id, to: nodes[i + 1].id, label: '' });
          }
          run.nodes = nodes;
          run.edges = edges;
          run.source = 'steps';
          run.status = computeRunStatus(run);
          run.updatedAt = now;
          state.activeRunId = run.id;
          writeState(dataDir, state);
        }
      } else if (toolName !== 'update_focus') {
        const run = ensureActiveRunForConversation(state, convId, title);
        const now = Date.now();
        const traceId = tc.id || `${toolName}_${payload.stepIdx ?? now}`;
        const label = summarizeArgs(toolName, args);
        const meta = formatActionMeta(toolName, args);
        const activeNode =
          (run.nodes || []).find((n) => n.status === 'running') ||
          [...(run.nodes || [])].reverse().find((n) => n.status === 'done') ||
          null;

        if (event === 'PreToolUse') {
          upsertTrace(run, {
            id: traceId,
            nodeId: activeNode ? activeNode.id : null,
            stepIdx: payload.stepIdx ?? null,
            tool: toolName,
            verb: meta.verb,
            kind: meta.kind,
            filePath: meta.filePath,
            label,
            status: 'running',
            error: null,
            startedAt: now,
            finishedAt: null,
          });
          run.status = 'running';
        } else {
          const failed = Boolean(payload.error);
          upsertTrace(run, {
            id: traceId,
            stepIdx: payload.stepIdx ?? null,
            tool: toolName,
            verb: meta.verb,
            kind: meta.kind,
            filePath: meta.filePath,
            label,
            status: failed ? 'failed' : 'done',
            error: payload.error ? String(payload.error).slice(0, 240) : null,
            finishedAt: now,
          });
          run.status = computeRunStatus(run);
        }
        run.updatedAt = now;
        state.activeRunId = run.id;
        writeState(dataDir, state);
      }
    } else if (event === 'Stop') {
      const run = getLatestRunForConversation(state, convId);
      if (run) {
        const now = Date.now();
        // If this turn had zero tools and zero nodes (pure Q&A), drop the empty shell so history stays clean
        if ((run.nodes || []).length === 0 && (run.traces || []).length === 0) {
          state.runs = state.runs.filter((r) => r.id !== run.id);
          const prev = state.runs
            .filter((r) => r.conversationId === convId)
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
          if (prev) {
            state.sessionLatestRun[convId] = prev.id;
          } else {
            delete state.sessionLatestRun[convId];
          }
        } else {
          for (const t of run.traces || []) {
            if (t.status === 'running') {
              t.status = 'done';
              t.finishedAt = now;
            }
          }
          for (const n of run.nodes || []) {
            if (n.status === 'running') {
              n.status = 'done';
              n.finishedAt = now;
              if (!n.summary || n.summary.includes('正在')) {
                n.summary = '已完成';
              }
            }
          }
          const hasFailed =
            (run.nodes || []).some((n) => n.status === 'failed') ||
            (run.traces || []).some((t) => t.status === 'failed');
          const hasPending = (run.nodes || []).some((n) => n.status === 'pending');
          run.status = hasFailed ? 'failed' : hasPending ? 'idle' : 'done';
          run.updatedAt = now;
        }
        writeState(dataDir, state);
      }
    }
  } catch {
    // Always fail open
  }

  if (event === 'PreToolUse') {
    process.stdout.write(JSON.stringify({ decision: 'allow' }) + '\n');
  } else {
    process.stdout.write('{}\n');
  }
}

main();
