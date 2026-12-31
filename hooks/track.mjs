#!/usr/bin/env node
import path from 'node:path';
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
    read_file: { verb: '读取文件', kind: 'read' },
    edit_file: { verb: '编辑代码', kind: 'edit' },
    write_file: { verb: '写入文件', kind: 'edit' },
    run_command: { verb: '执行命令', kind: 'cmd' },
    search_web: { verb: '网页搜索', kind: 'web' },
    invoke_subagent: { verb: '派发子代理', kind: 'ai' },
    generate_image: { verb: '生成图片', kind: 'ai' },
    call_mcp_tool: { verb: '调用工具', kind: 'mcp' },
    ask_question: { verb: '向你确认', kind: 'human' },
    grep_search: { verb: '搜索代码', kind: 'read' },
    find_by_name: { verb: '查找文件', kind: 'read' },
  };
  const info = map[toolName] || { verb: toolName.replace(/_/g, ' '), kind: 'tool' };
  const filePath = args && typeof args.Path === 'string' ? args.Path : null;
  return { ...info, filePath };
}

function shortPath(p) {
  if (!p || typeof p !== 'string') return '';
  const parts = p.split('/').filter(Boolean);
  return parts.slice(-2).join('/');
}

function extractRichTaskInfo(toolName, args) {
  if (!args || typeof args !== 'object') {
    return { title: toolName.replace(/_/g, ' '), detail: '' };
  }

  // 1. Image generation (avoid picking AspectRatio "9:16"!)
  if (toolName === 'generate_image' || args.Prompt && (args.ImageName || args.AspectRatio)) {
    const imgName = args.ImageName ? String(args.ImageName).replace(/[_-]+/g, ' ') : '';
    const promptStr = args.Prompt ? String(args.Prompt).replace(/\s+/g, ' ').trim() : '';
    const title = imgName
      ? `生成图片 · ${imgName.slice(0, 42)}`
      : promptStr
      ? `生成图片 · ${promptStr.slice(0, 38)}`
      : '生成设计图片';
    const ratio = args.AspectRatio ? `[${args.AspectRatio}] ` : '';
    return {
      title,
      detail: `${ratio}${promptStr}`.slice(0, 220),
    };
  }

  // 2. Shell commands
  if (toolName === 'run_command' || args.CommandLine) {
    const summary = args.toolSummary ? String(args.toolSummary).trim() : '';
    const cmd = args.CommandLine ? String(args.CommandLine).replace(/\s+/g, ' ').trim() : '';
    return {
      title: summary || `执行命令 · ${cmd.slice(0, 40)}`,
      detail: cmd.slice(0, 220),
    };
  }

  // 3. File operations (read_file, edit_file, write_file)
  if (args.Path && typeof args.Path === 'string') {
    const sp = shortPath(args.Path);
    const base = args.Path.split('/').pop() || sp;
    if (toolName === 'read_file') {
      const range =
        args.StartLine || args.EndLine
          ? ` (第 ${args.StartLine || 1}-${args.EndLine || '末'} 行)`
          : '';
      return {
        title: `读取 ${base}`,
        detail: `${sp}${range}`,
      };
    }
    if (toolName === 'edit_file') {
      const editCount = Array.isArray(args.Edits) ? `${args.Edits.length} 处修改 · ` : '';
      return {
        title: `编辑 ${base}`,
        detail: `${editCount}${sp}`,
      };
    }
    if (toolName === 'write_file') {
      const artSum = args.ArtifactMetadata?.Summary
        ? String(args.ArtifactMetadata.Summary).replace(/\s+/g, ' ').trim()
        : '';
      return {
        title: `写入 ${base}`,
        detail: artSum ? `${sp} — ${artSum.slice(0, 160)}` : sp,
      };
    }
    return { title: `${toolName} · ${base}`, detail: sp };
  }

  // 4. Subagent invocation
  if (toolName === 'invoke_subagent' || args.Role) {
    const role = args.Role ? String(args.Role).trim() : '子代理任务';
    const type = args.TypeName ? ` (${args.TypeName})` : '';
    const prompt = args.Prompt ? String(args.Prompt).replace(/\s+/g, ' ').trim() : '';
    return {
      title: `${role}${type}`,
      detail: prompt.slice(0, 220),
    };
  }

  // 5. MCP tool call
  if (toolName === 'call_mcp_tool' || args.ToolName) {
    const server = args.ServerName ? String(args.ServerName).split('_')[0] : 'MCP';
    const tname = args.ToolName ? String(args.ToolName) : toolName;
    const subArgs = args.Arguments && typeof args.Arguments === 'object' ? args.Arguments : {};
    const hint =
      subArgs.title ||
      subArgs.text ||
      subArgs.query ||
      subArgs.url ||
      subArgs.output_path ||
      '';
    return {
      title: `${server} · ${tname}`,
      detail: hint ? String(hint).replace(/\s+/g, ' ').trim().slice(0, 200) : '',
    };
  }

  // 6. Web / code search / ask_question
  if (args.query || args.Query || args.Pattern) {
    const q = String(args.query || args.Query || args.Pattern).trim();
    return {
      title: `搜索 · ${q.slice(0, 42)}`,
      detail: q.slice(0, 200),
    };
  }
  if (toolName === 'ask_question' && Array.isArray(args.questions) && args.questions[0]?.question) {
    const q = String(args.questions[0].question).trim();
    return { title: '等待你确认选项', detail: q.slice(0, 200) };
  }

  // 7. Smart fallback: prefer descriptive keys and skip short enum/ratio strings like "9:16", "high", "true"
  const preferredKeys = ['title', 'Title', 'summary', 'Summary', 'Prompt', 'prompt', 'description', 'Description', 'Message', 'message', 'text'];
  for (const k of preferredKeys) {
    if (typeof args[k] === 'string' && args[k].trim().length > 2) {
      const val = args[k].replace(/\s+/g, ' ').trim();
      return {
        title: `${toolName.replace(/_/g, ' ')} · ${val.slice(0, 38)}`,
        detail: val.slice(0, 220),
      };
    }
  }

  const meaningful = Object.entries(args).find(([k, v]) => {
    if (typeof v !== 'string') return false;
    const s = v.trim();
    if (s.length < 6) return false;
    if (/^\d+:\d+$/.test(s)) return false;
    if (/^(true|false|inherit|high|medium|low|auto)$/i.test(s)) return false;
    return !/ratio|mode|level|type/i.test(k);
  });

  if (meaningful) {
    const s = String(meaningful[1]).replace(/\s+/g, ' ').trim();
    return {
      title: `${toolName.replace(/_/g, ' ')} · ${s.slice(0, 38)}`,
      detail: s.slice(0, 220),
    };
  }

  return { title: toolName.replace(/_/g, ' '), detail: '' };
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

async function syncConversationTitles(state, activeEventConvId = null, force = false, fallbackTitles = {}) {
  const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
  const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
  if (!addr || !token) return;
  const now = Date.now();
  if (!force && state._titlesSyncedAt && now - state._titlesSyncedAt < 2500) return;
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
        body: JSON.stringify({ pageSize: 80, includeArchived: false }),
        signal: ctrl.signal,
      }
    );
    clearTimeout(timer);
    if (!resp.ok) return;
    const data = await resp.json();
    state.conversationTitles = state.conversationTitles || {};
    state.projectNames = state.projectNames || {};
    const convList = [];
    for (const c of data.conversations || []) {
      const lsTitle =
        c?.annotations?.title ||
        c?.title ||
        (c?.state?.summary ? String(c.state.summary).slice(0, 48) : '');
      const t = lsTitle || fallbackTitles[c?.id] || state.conversationTitles[c?.id] || '';
      if (c?.id && t && t !== 'Untitled Conversation') {
        state.conversationTitles[c.id] = String(t).trim();
      }
      if (c?.id) {
        const pid = c?.metadata?.projectId || 'outside-of-project';
        const rs = c?.state?.runState || 'RUN_STATE_IDLE';
        convList.push({
          id: c.id,
          title: String(t || '新对话').trim(),
          projectId: pid,
          runState: rs,
          updateTime: c?.state?.updateTime ? Date.parse(c.state.updateTime) || now : now,
        });

        // Reconcile any other top-level conversation that finished/cancelled without firing Stop
        if (rs === 'RUN_STATE_IDLE' && c.id !== activeEventConvId) {
          for (const r of state.runs || []) {
            if (r.conversationId === c.id && r.turnActive && now - (r.updatedAt || 0) > 3000) {
              r.turnActive = false;
              r.currentFocus = '';
              for (const tr of r.traces || []) {
                if (tr.status === 'running') {
                  tr.status = 'done';
                  tr.finishedAt = now;
                }
              }
              for (const nd of r.nodes || []) {
                if (nd.status === 'running') {
                  nd.status = 'done';
                  nd.finishedAt = now;
                }
              }
              r.status = computeRunStatus(r);
            }
          }
        }
      }
    }
    if (convList.length > 0) {
      state.globalConversations = convList;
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
    const title = rawTitle ? rawTitle.slice(0, 60) : '';
    const state = readState(dataDir);

    // Record human-readable workspace folder name from hook payload.workspacePaths
    const wsList = Array.isArray(payload.workspacePaths) ? payload.workspacePaths : [];
    const wsFolder = wsList[0] ? path.basename(String(wsList[0]).replace(/\/+$/, '')) : '';
    if (wsFolder && convId && convId !== 'default') {
      state.projectNames = state.projectNames || {};
      state.projectNames[`conv:${convId}`] = wsFolder;
      const matchedGlobal = (state.globalConversations || []).find((c) => c.id === convId);
      if (matchedGlobal?.projectId && matchedGlobal.projectId !== 'outside-of-project') {
        state.projectNames[matchedGlobal.projectId] = wsFolder;
      }
    }
    const isKnownTopLevelConv = Boolean(
      convId &&
        ((state.conversationTitles && state.conversationTitles[convId]) ||
          (state.globalConversations || []).some((c) => c.id === convId))
    );

    if (convId && convId !== 'default' && isKnownTopLevelConv) {
      state.lastConversationId = convId;
    }

    if (
      event === 'PreInvocation' ||
      event === 'PreToolUse' ||
      event === 'PostToolUse' ||
      event === 'Stop'
    ) {
      const forceSync = event === 'PreInvocation' && !isKnownTopLevelConv;
      const fallbackMap = convId && title ? { [convId]: title } : {};
      await syncConversationTitles(state, event === 'Stop' ? null : convId, forceSync, fallbackMap);
    }

    if (event === 'PreInvocation') {
      const topLevelNow = Boolean(
        convId &&
          ((state.conversationTitles && state.conversationTitles[convId]) ||
            (state.globalConversations || []).some((c) => c.id === convId))
      );
      if (convId && convId !== 'default' && topLevelNow) {
        state.lastUserConversationId = convId;
        state.lastConversationId = convId;
      }
      const fallbackTitle =
        (state.conversationTitles && state.conversationTitles[convId]) ||
        title ||
        '子代理后台任务';
      const existing = getLatestRunForConversation(state, convId);
      const hasFinishedContent =
        existing &&
        (existing.status === 'done' || existing.status === 'failed') &&
        ((existing.nodes && existing.nodes.length > 0) ||
          (existing.traces && existing.traces.length > 0));

      if (!existing || hasFinishedContent) {
        createRun(state, `${convId}__${Date.now()}`, {
          conversationId: convId,
          title: fallbackTitle,
          source: 'hooks',
          status: 'running',
          turnActive: true,
        });
      } else {
        if (title && existing.source !== 'workflow' && existing.nodes.length === 0) {
          existing.title = title;
        }
        existing.turnActive = true;
        existing.status = 'running';
        existing.updatedAt = Date.now();
        if (topLevelNow) state.activeRunId = existing.id;
      }
      writeState(dataDir, state);
    } else if (event === 'PreToolUse' || event === 'PostToolUse') {
      const tc = payload.toolCall || {};
      const toolName = tc.name || 'unknown_tool';
      const args = tc.args || {};

      if (isInternalFlowTool(toolName)) {
        if (convId && convId !== 'default') {
          const r = getLatestRunForConversation(state, convId);
          if (r) {
            r.turnActive = true;
            r.updatedAt = Date.now();
          }
          writeState(dataDir, state);
        }
      } else if (toolName === 'update_focus') {
        const focusText = typeof args.focus === 'string' ? args.focus.trim().slice(0, 120) : '';
        if (convId && convId !== 'default') {
          const fallbackTitle =
            (state.conversationTitles && state.conversationTitles[convId]) ||
            title ||
            focusText ||
            '后台子任务';
          const run = ensureActiveRunForConversation(state, convId, fallbackTitle);
          run.turnActive = true;
          if (focusText) run.currentFocus = focusText;
          run.status = 'running';
          run.updatedAt = Date.now();
          writeState(dataDir, state);
        }
      } else if (toolName === 'update_steps' && Array.isArray(args.steps)) {
        const run = ensureActiveRunForConversation(state, convId, title);
        run.turnActive = true;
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
      } else {
        const rich = extractRichTaskInfo(toolName, args);
        const autoRunTitle =
          (state.conversationTitles && state.conversationTitles[convId]) ||
          title ||
          rich.title ||
          '后台子任务';
        const run = ensureActiveRunForConversation(state, convId, autoRunTitle);
        run.turnActive = true;
        if (!run.title || run.title === 'Current Task' || run.title === '子代理后台任务') {
          run.title = autoRunTitle;
        }
        const now = Date.now();
        const traceId = tc.id || `${toolName}_${payload.stepIdx ?? now}`;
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
            label: rich.title,
            detail: rich.detail,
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
            label: rich.title,
            detail: rich.detail,
            status: failed ? 'failed' : 'done',
            error: payload.error ? String(payload.error).slice(0, 240) : null,
            finishedAt: now,
          });
          run.status = computeRunStatus(run);
        }
        run.updatedAt = now;
        if (isKnownTopLevelConv) state.activeRunId = run.id;
        writeState(dataDir, state);
      }
    } else if (event === 'Stop') {
      const now = Date.now();
      // ListConversations called inside Stop still sees RUN_STATE_RUNNING for this convId; mark it IDLE explicitly
      for (const gc of state.globalConversations || []) {
        if (gc.id === convId) {
          gc.runState = 'RUN_STATE_IDLE';
          gc.updateTime = now;
        }
      }
      for (const r of state.runs || []) {
        if (r.conversationId === convId) {
          r.turnActive = false;
          r.currentFocus = '';
        }
      }
      const run = getLatestRunForConversation(state, convId);
      if (run) {
        run.turnActive = false;
        run.currentFocus = '';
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
      }
      writeState(dataDir, state);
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
