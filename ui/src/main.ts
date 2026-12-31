import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { MASCOT_SPRITES } from './mascots';

type NodeStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

interface WorkflowNode {
  id: string;
  title: string;
  description?: string;
  type?: 'start' | 'step' | 'decision' | 'human' | 'subagent' | 'end' | 'tool';
  status: NodeStatus;
  summary?: string;
  error?: string | null;
  startedAt?: number | null;
  finishedAt?: number | null;
}

interface WorkflowEdge {
  from: string;
  to: string;
  label?: string;
}

interface TraceItem {
  id: string;
  nodeId?: string | null;
  stepIdx?: number | null;
  tool: string;
  verb?: string;
  kind?: string;
  filePath?: string | null;
  label?: string;
  detail?: string;
  status: 'running' | 'done' | 'failed';
  error?: string | null;
  startedAt?: number | null;
  finishedAt?: number | null;
}

interface WorkflowRun {
  id: string;
  conversationId?: string | null;
  title: string;
  conversationTitle?: string;
  source: 'workflow' | 'steps' | 'hooks';
  status: 'running' | 'done' | 'failed' | 'idle';
  turnActive?: boolean;
  currentFocus?: string;
  createdAt: number;
  updatedAt: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  traces: TraceItem[];
}

interface RunSummary {
  id: string;
  conversationId?: string | null;
  projectName?: string;
  title: string;
  conversationTitle?: string;
  currentStepTitle?: string;
  status: string;
  source: string;
  nodeCount: number;
  doneCount: number;
  traceCount: number;
  createdAt: number;
  updatedAt: number;
}

interface FactoryRunItem {
  id: string;
  conversationId?: string | null;
  projectName?: string;
  title: string;
  conversationTitle?: string;
  status: string;
  turnActive?: boolean;
  currentFocus?: string;
  updatedAt: number;
  nodes: WorkflowNode[];
  traces: TraceItem[];
}

interface Snapshot {
  activeRunId: string | null;
  activeRun: WorkflowRun | null;
  boundConversationId?: string | null;
  lastUserConversationId?: string | null;
  shippedTodayCount?: number;
  factoryRuns?: FactoryRunItem[];
  runs: RunSummary[];
  serverTime?: number;
}

interface InstalledSkill {
  id: string;
  name: string;
  description: string;
  source: 'user' | 'agents' | 'plugin' | 'builtin';
  pluginName?: string | null;
  filePath: string;
}

interface ParsedSkillFlow {
  skillName: string;
  description: string;
  filePath: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  traces: TraceItem[];
}

const NODE_W = 248;
const NODE_H = 84;
const GAP_X = 36;
const GAP_Y = 56;
const PAD = 42;

const STATUS_LABELS: Record<string, string> = {
  running: '执行中',
  done: '已完成',
  failed: '出错',
  pending: '待执行',
  skipped: '已跳过',
  idle: '就绪',
};

const app = new App({ name: 'Workflow Live', version: '2.0.0' }, {});

let snapshot: Snapshot = { activeRunId: null, activeRun: null, runs: [] };
// Conversation that originally opened/owns this side pane (for app.sendMessage safety)
let owningConversationId: string | null = null;
// Conversation currently inspected in this pane
let boundConversationId: string | null = null;
// Non-null only when the user explicitly clicked a historical run to replay it
let replayRunId: string | null = null;
let selectedNodeId: string | null = null;
let selectedCardUid: string | null = null;
let expandedNodeId: string | null = null;
let toastText = '';
let toastTimer: any = null;
let userCollapsedExpanded = false;
let appMode: 'factory' | 'live' | 'skills' = 'factory';
let viewMode: 'graph' | 'mini' | 'trace' = 'graph';
let userPickedView = false;
let historyOpen = false;
let moreMenuOpen = false;
let historyQuery = '';
let historyProjectFilter = 'all';
function readSavedFactoryScope(): 'all' | 'current' {
  try {
    const v = window.localStorage?.getItem('wf_live_factory_scope');
    if (v === 'all' || v === 'current') return v;
  } catch {
    // ignore storage errors in restricted webviews
  }
  return 'current';
}

function saveFactoryScope(scope: 'all' | 'current') {
  factoryScope = scope;
  try {
    window.localStorage?.setItem('wf_live_factory_scope', scope);
  } catch {
    // ignore
  }
}

let factoryQuery = '';
let factoryScope: 'all' | 'current' = readSavedFactoryScope();
let filterBotKey: string | null = null;
let themeOverride: 'light' | 'dark' | null = null;
let hostTheme: 'light' | 'dark' = 'light';
let spotlightOpen = false;
let spotlightPrompt = '';
let spotlightBotKey: 'chief' | 'rivet' | 'brick' | 'stack' | 'volt' | 'lens' | 'poke' | 'dock' = 'chief';
let demoStage: 0 | 1 | 2 | 3 | 4 = 0;
let demoTimers: any[] = [];
let canSendMessage = false;
let canUpdateContext = false;

// Skills flow viewer state
let installedSkills: InstalledSkill[] = [];
let skillsLoaded = false;
let skillPickerOpen = false;
let skillQuery = '';
let skillSourceFilter: 'all' | 'user' | 'plugin' | 'builtin' = 'all';
let selectedSkillPath: string | null = null;
let parsedSkillFlow: ParsedSkillFlow | null = null;

// Pan & zoom state
let panX = 0;
let panY = 0;
let scale = 1;
let hasUserPanned = false;
let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let lastGraphKey = '';
let lastLayout = {
  positions: new Map<string, { x: number; y: number }>(),
  totalW: 400,
  totalH: 300,
};

// 4-edge magnetic draggable session orb state
let orbDock: 'right' | 'left' | 'top' | 'bottom' = 'right';
let orbRatio = 0.42; // relative position along the docked edge (0..1)
let orbOpen = false;
let orbDragging = false;
let orbMoved = false;
let orbPosX = 0;
let orbPosY = 0;
let orbStartClientX = 0;
let orbStartClientY = 0;
let orbStartLeft = 0;
let orbStartTop = 0;

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDuration(startedAt?: number | null, finishedAt?: number | null): string {
  if (!startedAt) return '';
  const end = finishedAt || Date.now();
  const ms = Math.max(0, end - startedAt);
  if (ms < 1000) return `${ms}ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const min = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${min}m${rem < 10 ? '0' : ''}${rem}s`;
}

function formatRelativeTime(ts?: number): string {
  if (!ts) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}小时前`;
  const day = Math.floor(hr / 24);
  return `${day}天前`;
}

function isToday(ts?: number): boolean {
  if (!ts) return false;
  const d = new Date(ts);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

// Semantic Dify/Coze colorful icon matching
function getSemanticIcon(node: WorkflowNode): { cls: string; svg: string } {
  const text = `${node.title} ${node.description || ''} ${node.summary || ''}`.toLowerCase();
  const type = node.type || 'step';

  const svgs = {
    folder: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
    code: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
    sparkle: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg>`,
    rocket: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>`,
    terminal: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>`,
    branch: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>`,
    globe: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
    user: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  };

  if (type === 'end' || /完成|验收|交付|发布|deploy|publish|finish|done/.test(text)) {
    return { cls: 'sem-amber', svg: svgs.rocket };
  }
  if (type === 'decision' || /分支|判断|决策|review|branch/.test(text)) {
    return { cls: 'sem-rose', svg: svgs.branch };
  }
  if (type === 'human' || /确认|人工|审批/.test(text)) {
    return { cls: 'sem-amber', svg: svgs.user };
  }
  if (type === 'subagent' || /subagent|agent|ai|设计|规划|分析|推理|隔离|状态|state|mock/.test(text)) {
    return { cls: 'sem-violet', svg: svgs.sparkle };
  }
  if (/ui|html|css|代码|编辑|打包|构建|build|edit|write|code|bundle|样式|组件/.test(text)) {
    return { cls: 'sem-emerald', svg: svgs.code };
  }
  if (/run_command|命令|终端|测试|test|npm|shell|refresh|重启/.test(text)) {
    return { cls: 'sem-amber', svg: svgs.terminal };
  }
  if (/web|search|browser|http|url|网页|搜索/.test(text)) {
    return { cls: 'sem-sky', svg: svgs.globe };
  }
  return { cls: 'sem-blue', svg: svgs.folder };
}

function getNodeActions(run: WorkflowRun | null, nodes: WorkflowNode[]): Map<string, TraceItem[]> {
  const map = new Map<string, TraceItem[]>();
  if (!run || !run.traces || run.traces.length === 0 || nodes.length === 0) return map;
  for (const n of nodes) map.set(n.id, []);

  for (const t of run.traces) {
    if (t.nodeId && map.has(t.nodeId)) {
      map.get(t.nodeId)!.push(t);
      continue;
    }
    // Fallback for older traces without explicit nodeId: match by timestamp window
    const ts = t.startedAt || t.finishedAt || 0;
    if (!ts) continue;
    const matched = nodes.find((n) => {
      if (!n.startedAt) return false;
      const end = n.finishedAt || Date.now() + 60000;
      return ts >= n.startedAt - 2500 && ts <= end + 2500;
    });
    if (matched) {
      map.get(matched.id)!.push(t);
    }
  }
  return map;
}

function getTraceVerbAndKind(t: TraceItem): { verb: string; kind: string } {
  if (t.verb && t.kind) return { verb: t.verb, kind: t.kind };
  const map: Record<string, { verb: string; kind: string }> = {
    read_file: { verb: '读取', kind: 'read' },
    edit_file: { verb: '编辑', kind: 'edit' },
    write_file: { verb: '写入', kind: 'edit' },
    run_command: { verb: '命令', kind: 'cmd' },
    search_web: { verb: '搜索', kind: 'web' },
    invoke_subagent: { verb: '子代理', kind: 'ai' },
    call_mcp_tool: { verb: 'MCP', kind: 'mcp' },
  };
  return map[t.tool] || { verb: t.tool.slice(0, 6), kind: 'tool' };
}

function applyManualOrHostTheme(theme: 'light' | 'dark', isManual: boolean) {
  applyDocumentTheme(theme);
  if (isManual) {
    document.documentElement.setAttribute('data-manual-theme', theme);
  } else {
    document.documentElement.removeAttribute('data-manual-theme');
  }
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback to textarea copy for sandboxed iframes
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function showToast(msg: string, durationMs = 3400) {
  toastText = msg;
  if (toastTimer) clearTimeout(toastTimer);
  const existing = document.getElementById('wf-toast');
  if (existing) {
    existing.textContent = msg;
  } else {
    render();
  }
  toastTimer = setTimeout(() => {
    toastText = '';
    const el = document.getElementById('wf-toast');
    if (el) el.remove();
  }, durationMs);
}

function humanizeTraceTitle(t: TraceItem): { title: string; detail: string; badge: string } {
  const vk = getTraceVerbAndKind(t);
  const rawLabel = (t.label || '').trim();
  const isMeaninglessRatio = /^\d+:\d+$/.test(rawLabel);
  const cleanLabel = isMeaninglessRatio ? '' : rawLabel;

  let title = cleanLabel;
  if (!title) {
    if (t.tool === 'generate_image') title = '生成 AI 视觉设计图';
    else if (t.filePath) title = `${vk.verb} ${t.filePath.split('/').pop()}`;
    else title = `${vk.verb} (${t.tool})`;
  } else if (!title.includes(vk.verb) && title === t.tool) {
    title = `${vk.verb} · ${t.tool}`;
  }

  const detail =
    (t.error ? `报错: ${t.error}` : '') ||
    (t.detail || '').trim() ||
    (t.filePath ? t.filePath.split('/').slice(-3).join('/') : '') ||
    `工具调用: ${t.tool}`;

  return { title, detail, badge: vk.verb };
}

function getEffectiveGraph(run: WorkflowRun | null): {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  isAutoTraceGraph: boolean;
} {
  if (!run) return { nodes: [], edges: [], isAutoTraceGraph: false };
  const isSkillStatic = run.id.startsWith('skill:');
  const isLiveRunning = !isSkillStatic && (run.status === 'running' || Boolean(run.turnActive));

  if (run.nodes && run.nodes.length > 0) {
    const clonedNodes = run.nodes.map((n) => ({ ...n }));
    const clonedEdges = [...(run.edges || [])];
    const hasRunningNode = clonedNodes.some((n) => n.status === 'running');

    if (isLiveRunning && !hasRunningNode) {
      const firstPending = clonedNodes.find((n) => n.status === 'pending');
      if (firstPending) {
        firstPending.status = 'running';
        firstPending.startedAt = firstPending.startedAt || run.updatedAt || Date.now();
        if (!firstPending.summary && run.currentFocus) {
          firstPending.summary = run.currentFocus;
        }
      } else {
        // All explicit workflow nodes finished, but turn is still active (streaming final answer / post-processing)
        const wrapId = '__live_wrapup__';
        const lastNode = clonedNodes[clonedNodes.length - 1];
        clonedNodes.push({
          id: wrapId,
          title: run.currentFocus || '整理并输出最终回复',
          description: '正在汇总本轮结果并输出对话内容...',
          type: 'end',
          status: 'running',
          summary: run.currentFocus || '正在输出回复...',
          startedAt: lastNode?.finishedAt || run.updatedAt || Date.now(),
          finishedAt: null,
        });
        if (lastNode) {
          clonedEdges.push({ from: lastNode.id, to: wrapId });
        }
      }
    }
    return { nodes: clonedNodes, edges: clonedEdges, isAutoTraceGraph: false };
  }

  const traces = (run.traces || [])
    .filter((t) => t.tool !== 'send_message')
    .slice(-24);
  const nodes: WorkflowNode[] = traces.map((t, idx) => {
    const h = humanizeTraceTitle(t);
    return {
      id: t.id || `trace_${idx}`,
      title: h.title,
      description: h.detail,
      type: 'tool',
      status: t.status,
      summary: h.detail,
      error: t.error,
      startedAt: t.startedAt,
      finishedAt: t.finishedAt,
    };
  });

  // Synthesize a live active node during LLM thinking/streaming gaps or when waiting on a subagent!
  if (isLiveRunning && !traces.some((t) => t.status === 'running')) {
    const lastTrace = traces[traces.length - 1];
    const sTitle = (run.conversationTitle || run.title || '当前会话').trim();
    const promptHint =
      run.title && run.title !== sTitle && !run.title.startsWith('conv:')
        ? run.title.trim()
        : '';

    let liveTitle = '';
    let liveSummary = '';
    const liveType: WorkflowNode['type'] = traces.length === 0 ? 'start' : 'step';

    if (run.currentFocus) {
      liveTitle = run.currentFocus;
      liveSummary = lastTrace
        ? `刚完成: ${humanizeTraceTitle(lastTrace).title}`
        : promptHint || `会话「${sTitle}」正在处理中`;
    } else if (lastTrace && lastTrace.tool === 'invoke_subagent') {
      liveTitle = `子代理执行中 · ${humanizeTraceTitle(lastTrace).title}`;
      liveSummary = lastTrace.detail || promptHint || '正在等待子代理返回产出...';
    } else if (lastTrace) {
      liveTitle = promptHint
        ? `思考推进 · ${promptHint.slice(0, 34)}`
        : `分析与生成回复 · ${sTitle.slice(0, 22)}`;
      liveSummary = `刚完成: ${humanizeTraceTitle(lastTrace).title} · 正在推理下一步`;
    } else {
      liveTitle = promptHint
        ? `拆解任务 · ${promptHint.slice(0, 34)}`
        : `正在分析需求 · ${sTitle.slice(0, 22)}`;
      liveSummary = 'Chief 正在理解上下文并规划执行步骤...';
    }

    nodes.push({
      id: '__live_thinking__',
      title: liveTitle,
      description: liveSummary,
      type: liveType,
      status: 'running',
      summary: liveSummary,
      error: null,
      startedAt: lastTrace?.finishedAt || run.updatedAt || Date.now(),
      finishedAt: null,
    });
  }

  const edges: WorkflowEdge[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    edges.push({ from: nodes[i].id, to: nodes[i + 1].id });
  }
  return { nodes, edges, isAutoTraceGraph: true };
}

function computeLayout(nodes: WorkflowNode[], edges: WorkflowEdge[]) {
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  const nodeMap = new Map<string, WorkflowNode>();

  for (const n of nodes) {
    nodeMap.set(n.id, n);
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (!nodeMap.has(e.from) || !nodeMap.has(e.to)) continue;
    adj.get(e.from)!.push(e.to);
    inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
  }

  const layerOf = new Map<string, number>();
  const queue: string[] = [];
  for (const n of nodes) {
    if ((inDegree.get(n.id) || 0) === 0) {
      layerOf.set(n.id, 0);
      queue.push(n.id);
    }
  }
  if (queue.length === 0 && nodes.length > 0) {
    layerOf.set(nodes[0].id, 0);
    queue.push(nodes[0].id);
  }

  const visited = new Set<string>();
  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    visited.add(curr);
    const currLayer = layerOf.get(curr) || 0;
    for (const next of adj.get(curr) || []) {
      const nextLayer = Math.max(layerOf.get(next) || 0, currLayer + 1);
      layerOf.set(next, nextLayer);
      const deg = (inDegree.get(next) || 1) - 1;
      inDegree.set(next, deg);
      if (deg <= 0 && !visited.has(next)) queue.push(next);
    }
  }

  let maxLayer = 0;
  for (const l of layerOf.values()) maxLayer = Math.max(maxLayer, l);
  for (const n of nodes) {
    if (!layerOf.has(n.id)) {
      maxLayer += 1;
      layerOf.set(n.id, maxLayer);
    }
  }

  const layers = new Map<number, WorkflowNode[]>();
  for (const n of nodes) {
    const l = layerOf.get(n.id) || 0;
    if (!layers.has(l)) layers.set(l, []);
    layers.get(l)!.push(n);
  }

  const maxCols = Math.max(1, ...Array.from(layers.values()).map((arr) => arr.length));
  const totalW = PAD * 2 + maxCols * NODE_W + (maxCols - 1) * GAP_X;
  const sortedKeys = Array.from(layers.keys()).sort((a, b) => a - b);
  const totalH =
    PAD * 2 + sortedKeys.length * NODE_H + Math.max(0, sortedKeys.length - 1) * GAP_Y;

  const positions = new Map<string, { x: number; y: number }>();
  sortedKeys.forEach((layerKey, rowIdx) => {
    const rowNodes = layers.get(layerKey)!;
    const rowW = rowNodes.length * NODE_W + (rowNodes.length - 1) * GAP_X;
    const startX = (totalW - rowW) / 2;
    const y = PAD + rowIdx * (NODE_H + GAP_Y);
    rowNodes.forEach((n, colIdx) => {
      positions.set(n.id, { x: startX + colIdx * (NODE_W + GAP_X), y });
    });
  });

  return { positions, totalW, totalH };
}

function fitToView(totalW: number, totalH: number, focusPos?: { x: number; y: number }) {
  const wrap = document.getElementById('canvas-wrap');
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const sx = (rect.width - 36) / Math.max(totalW, 1);
  const sy = (rect.height - 64) / Math.max(totalH, 1);
  scale = Math.min(1.05, Math.max(0.55, Math.min(sx, sy)));

  if (focusPos && totalH * scale > rect.height - 56) {
    scale = Math.min(1, Math.max(0.82, sx));
    panX = (rect.width - totalW * scale) / 2;
    panY = rect.height / 2 - (focusPos.y + NODE_H / 2) * scale;
  } else {
    panX = (rect.width - totalW * scale) / 2;
    panY = Math.max(16, (rect.height - 44 - totalH * scale) / 2);
  }
  applyTransform();
}

function focusNode(pos?: { x: number; y: number }) {
  const wrap = document.getElementById('canvas-wrap');
  if (!wrap || !pos) return;
  const rect = wrap.getBoundingClientRect();
  scale = Math.max(scale, 0.95);
  panX = rect.width / 2 - (pos.x + NODE_W / 2) * scale;
  panY = rect.height / 2 - (pos.y + NODE_H / 2) * scale;
  applyTransform();
}

function applyTransform() {
  const g = document.getElementById('graph-viewport');
  if (g) g.setAttribute('transform', `translate(${panX}, ${panY}) scale(${scale})`);
  const pctEl = document.getElementById('dock-pct');
  if (pctEl) pctEl.textContent = `${Math.round(scale * 100)}%`;
}

function renderNodeStatusMeta(n: WorkflowNode): string {
  const dur = formatDuration(n.startedAt, n.finishedAt);
  if (n.status === 'done') {
    return `<span class="node-status-meta done"><span class="check-circle">✓</span>${dur || '完成'}</span>`;
  }
  if (n.status === 'running') {
    return `<span class="node-status-meta running"><span class="spinner"></span>${dur || '0.0s'}</span>`;
  }
  if (n.status === 'failed') {
    return `<span class="node-status-meta failed"><span class="fail-circle">✕</span>出错</span>`;
  }
  if (n.status === 'skipped') {
    return `<span class="node-status-meta skipped">已跳过</span>`;
  }
  return `<span class="node-status-meta pending">待执行</span>`;
}

function renderHistoryContent(activeRunId: string | null): string {
  const q = historyQuery.trim().toLowerCase();

  // Deduplicate by conversationId when viewing global sessions so every conversation appears cleanly with its project
  const projectsSet = new Set<string>();
  for (const r of snapshot.runs || []) {
    if (r.projectName) projectsSet.add(r.projectName);
  }
  const projectList = Array.from(projectsSet);

  const filtered = (snapshot.runs || []).filter((r) => {
    if (historyProjectFilter !== 'all' && (r.projectName || '独立对话') !== historyProjectFilter) {
      return false;
    }
    if (!q) return true;
    const convName = (r.conversationTitle || '').toLowerCase();
    const wfName = (r.title || '').toLowerCase();
    const pName = (r.projectName || '').toLowerCase();
    return convName.includes(q) || wfName.includes(q) || pName.includes(q);
  });

  // Keep one representative row per conversation (prefer latest with steps/traces), unless user searches specific turn
  const seenConvs = new Set<string>();
  const deduped: RunSummary[] = [];
  for (const r of filtered) {
    const key = r.conversationId || r.id;
    if (!q && seenConvs.has(key)) continue;
    seenConvs.add(key);
    deduped.push(r);
  }

  const runningRuns = deduped.filter((r) => r.status === 'running');
  const todayRuns = deduped.filter((r) => r.status !== 'running' && isToday(r.updatedAt));
  const earlierRuns = deduped.filter((r) => r.status !== 'running' && !isToday(r.updatedAt));

  const renderGroup = (label: string, items: RunSummary[]) => {
    if (items.length === 0) return '';
    return `
      <div class="history-group-label">${label}</div>
      ${items
        .map((r) => {
          const displayName = r.conversationTitle || r.title;
          const projBadge = r.projectName ? `📁 ${r.projectName}` : '';
          const isCurrentConv = boundConversationId && r.conversationId === boundConversationId;
          const isSelected =
            factoryScope !== 'all' &&
            (r.id === activeRunId || (boundConversationId && r.conversationId === boundConversationId && !replayRunId));
          const iconInner =
            r.status === 'running'
              ? '<span class="pulse-dot"></span>'
              : r.status === 'done'
              ? '✓'
              : r.status === 'failed'
              ? '✕'
              : '○';
          const stepsMeta =
            r.nodeCount > 0
              ? `${r.doneCount}/${r.nodeCount} 步`
              : r.traceCount > 0
              ? `${r.traceCount} 次操作`
              : '暂无流程记录';
          const dur =
            r.nodeCount > 0 || r.traceCount > 0
              ? formatDuration(r.createdAt, r.status === 'running' ? null : r.updatedAt)
              : '';
          const rel = formatRelativeTime(r.updatedAt);
          return `
            <div class="history-item ${isSelected ? 'active' : ''}"
                 data-history-id="${escapeHtml(r.id)}"
                 data-history-conv="${escapeHtml(r.conversationId || '')}">
              <span class="history-item-icon ${r.status}">${iconInner}</span>
              <div class="history-item-body">
                <div class="history-item-top">
                  <span class="history-item-title" title="${escapeHtml(displayName)}">${escapeHtml(displayName)}</span>
                  ${isCurrentConv ? '<span class="current-tag">当前</span>' : ''}
                </div>
                <div class="history-item-meta">${projBadge ? `${escapeHtml(projBadge)} · ` : ''}${stepsMeta}${
            dur ? ` · ${dur}` : ''
          } · ${rel}</div>
              </div>
              ${
                r.source !== 'global'
                  ? `<button class="history-del-btn" data-del-id="${escapeHtml(r.id)}" title="删除记录">✕</button>`
                  : ''
              }
            </div>
          `;
        })
        .join('')}
    `;
  };

  const projectChipsHtml =
    projectList.length > 1
      ? `
      <div class="skill-filter-tabs">
        <button class="skill-filter-chip ${historyProjectFilter === 'all' ? 'active' : ''}" data-proj-filter="all">全部项目</button>
        ${projectList
          .slice(0, 8)
          .map(
            (p) =>
              `<button class="skill-filter-chip ${historyProjectFilter === p ? 'active' : ''}" data-proj-filter="${escapeHtml(
                p
              )}">📁 ${escapeHtml(p)}</button>`
          )
          .join('')}
      </div>`
      : '';

  const allOverviewRow =
    appMode === 'factory'
      ? `
      <div class="history-item ${factoryScope === 'all' ? 'active' : ''}" id="btn-select-all-projects" style="margin:6px 8px 2px;border:1px solid var(--border-subtle);">
        <span class="history-item-icon running">🌐</span>
        <div class="history-item-body">
          <div class="history-item-title">全局所有项目 · 工厂总览</div>
          <div class="history-item-meta">汇总所有项目与会话正在运行及已交付任务</div>
        </div>
      </div>`
      : '';

  return `
    <div class="history-search-wrap">
      <input class="history-search" id="history-search-input" type="text" placeholder="搜索全局会话、项目或任务..." value="${escapeHtml(
        historyQuery
      )}" />
    </div>
    ${projectChipsHtml}
    ${allOverviewRow}
    <div class="history-list">
      ${
        deduped.length === 0
          ? '<div class="empty-state" style="padding:24px 12px;"><div class="empty-desc">暂无匹配的会话</div></div>'
          : renderGroup('进行中', runningRuns) +
            renderGroup('今天', todayRuns) +
            renderGroup('更早', earlierRuns)
      }
    </div>
    ${
      snapshot.runs.some((r) => r.source !== 'global')
        ? `<div class="history-footer"><button class="history-clear-btn" id="btn-clear-all-history">清空工作流记录</button></div>`
        : ''
    }
  `;
}

function hashPaletteIndex(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) >>> 0;
  }
  return h % 6;
}

function getBubbleMonogram(name: string): string {
  const clean = (name || '').trim().replace(/^https?:\/\/(www\.)?/, '');
  if (!clean) return 'W';
  // If starts with CJK character, return first 1 char (crisp & readable in 34px circle)
  if (/[\u4e00-\u9fa5]/.test(clean[0])) return clean[0];
  // Otherwise return up to 2 uppercase letters/initials
  const words = clean.split(/[\s\-_/.]+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function renderSessionOrb(activeRunId: string | null): string {
  // Deduplicate by conversationId so each session is one individual bubble (running sessions first)
  const seenConv = new Set<string>();
  const uniqueSessions: RunSummary[] = [];
  for (const r of snapshot.runs || []) {
    const key = r.conversationId || r.id;
    if (seenConv.has(key)) continue;
    seenConv.add(key);
    uniqueSessions.push(r);
  }
  const runningList = uniqueSessions.filter((r) => r.status === 'running');
  const recentList = uniqueSessions.filter((r) => r.status !== 'running');
  const bubbles = [...runningList, ...recentList].slice(0, 6);
  if (bubbles.length === 0) return '';

  const bubblesHtml = bubbles
    .map((r) => {
      const name = r.conversationTitle || r.title;
      const mono = getBubbleMonogram(name);
      const isSelected = r.id === activeRunId;
      const stepHint =
        r.status === 'running' && r.currentStepTitle
          ? `执行中: ${r.currentStepTitle}`
          : r.nodeCount > 0
          ? `${r.doneCount}/${r.nodeCount} 步 · ${STATUS_LABELS[r.status] || r.status}`
          : `${r.traceCount} 次动作 · ${STATUS_LABELS[r.status] || r.status}`;
      const paletteIdx = hashPaletteIndex(r.conversationId || r.id);
      return `
        <button class="session-bubble palette-${paletteIdx} ${r.status} ${isSelected ? 'selected' : ''}"
                data-orb-run-id="${escapeHtml(r.id)}"
                data-orb-conv-id="${escapeHtml(r.conversationId || '')}">
          <span>${escapeHtml(mono)}</span>
          <span class="bubble-dot ${r.status}"></span>
          <div class="bubble-tip">
            <div class="bubble-tip-title">${escapeHtml(name)}</div>
            <div class="bubble-tip-sub">${escapeHtml(stepHint)}</div>
          </div>
        </button>
      `;
    })
    .join('');

  return `
    <div class="orb-dock dock-${orbDock}" id="session-orb">
      <div class="orb-handle" id="orb-handle" title="按住拖到画布四边吸附">⋮⋮</div>
      ${bubblesHtml}
    </div>
  `;
}

function positionOrb() {
  const el = document.getElementById('session-orb');
  const ws = document.getElementById('workspace');
  if (!el || !ws) return;
  const rect = ws.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const w = elRect.width || 46;
  const h = elRect.height || 46;
  const margin = 12;
  const maxX = Math.max(margin, rect.width - w - margin);
  const maxY = Math.max(margin, rect.height - h - margin);

  let left = maxX;
  let top = Math.min(maxY, Math.max(margin, rect.height * orbRatio - h / 2));

  if (orbDock === 'right') {
    left = maxX;
    top = Math.min(maxY, Math.max(margin, rect.height * orbRatio - h / 2));
  } else if (orbDock === 'left') {
    left = margin;
    top = Math.min(maxY, Math.max(margin, rect.height * orbRatio - h / 2));
  } else if (orbDock === 'top') {
    top = margin;
    left = Math.min(maxX, Math.max(margin, rect.width * orbRatio - w / 2));
  } else {
    top = maxY;
    left = Math.min(maxX, Math.max(margin, rect.width * orbRatio - w / 2));
  }
  orbPosX = left;
  orbPosY = top;
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

const SKILL_SRC_LABELS: Record<string, string> = {
  user: '用户',
  agents: '用户',
  plugin: '插件',
  builtin: '内置',
};

async function loadInstalledSkills() {
  try {
    const res = await app.callServerTool({ name: 'flow_list_skills', arguments: {} });
    const list = (res?.structuredContent as any)?.skills;
    if (Array.isArray(list)) {
      installedSkills = list;
      skillsLoaded = true;
      if (!selectedSkillPath && installedSkills.length > 0) {
        await selectSkill(installedSkills[0].filePath);
      } else {
        render();
      }
    }
  } catch {
    // ignore
  }
}

async function selectSkill(filePath: string) {
  selectedSkillPath = filePath;
  skillPickerOpen = false;
  selectedNodeId = null;
  expandedNodeId = null;
  userCollapsedExpanded = false;
  hasUserPanned = false;
  try {
    const res = await app.callServerTool({
      name: 'flow_parse_skill',
      arguments: { filePath },
    });
    const sc = res?.structuredContent as any;
    if (sc && Array.isArray(sc.nodes)) {
      parsedSkillFlow = sc as ParsedSkillFlow;
    }
  } catch {
    // ignore
  }
  render();
}

function renderSkillListInner(): string {
  const q = skillQuery.trim().toLowerCase();
  const filtered = installedSkills.filter((s) => {
    if (skillSourceFilter === 'user' && s.source !== 'user' && s.source !== 'agents') return false;
    if (skillSourceFilter === 'plugin' && s.source !== 'plugin') return false;
    if (skillSourceFilter === 'builtin' && s.source !== 'builtin') return false;
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.description || '').toLowerCase().includes(q) ||
      (s.pluginName || '').toLowerCase().includes(q)
    );
  });

  const tabs: Array<{ key: 'all' | 'user' | 'plugin' | 'builtin'; label: string }> = [
    { key: 'all', label: `全部 (${installedSkills.length})` },
    { key: 'user', label: '用户' },
    { key: 'plugin', label: '插件' },
    { key: 'builtin', label: '内置' },
  ];

  return `
    <div class="history-search-wrap">
      <input class="history-search" id="skill-search-input" type="text" placeholder="搜索已安装的 Skill 名称或用途..." value="${escapeHtml(
        skillQuery
      )}" />
    </div>
    <div class="skill-filter-tabs">
      ${tabs
        .map(
          (t) =>
            `<button class="skill-filter-chip ${skillSourceFilter === t.key ? 'active' : ''}" data-skill-filter="${t.key}">${t.label}</button>`
        )
        .join('')}
    </div>
    <div class="history-list">
      ${
        filtered.length === 0
          ? '<div class="empty-state" style="padding:20px 12px;"><div class="empty-desc">没有匹配的 Skill</div></div>'
          : filtered
              .map(
                (s) => `
                <div class="skill-item ${s.filePath === selectedSkillPath ? 'active' : ''}" data-skill-path="${escapeHtml(
                  s.filePath
                )}">
                  <div class="skill-item-top">
                    <span class="skill-item-name">${escapeHtml(s.name)}</span>
                    <span class="skill-src-tag">${escapeHtml(
                      s.pluginName ? `${SKILL_SRC_LABELS[s.source]} · ${s.pluginName}` : SKILL_SRC_LABELS[s.source] || s.source
                    )}</span>
                  </div>
                  ${
                    s.description
                      ? `<div class="skill-item-desc">${escapeHtml(s.description)}</div>`
                      : ''
                  }
                </div>`
              )
              .join('')
      }
    </div>
  `;
}

function renderSkillPopover(): string {
  return `<div class="skill-popover" id="skill-popover">${renderSkillListInner()}</div>`;
}

interface BotDef {
  key: 'chief' | 'rivet' | 'brick' | 'stack' | 'volt' | 'lens' | 'poke' | 'dock';
  name: string;
  role: string;
  color: string;
}

const BOT_DEFS: BotDef[] = [
  { key: 'chief', name: 'Chief', role: '拆解派活', color: '#f97316' },
  { key: 'rivet', name: 'Rivet', role: '前端与界面', color: '#65a30d' },
  { key: 'brick', name: 'Brick', role: '核心逻辑', color: '#ef4444' },
  { key: 'stack', name: 'Stack', role: '构建与命令', color: '#0d9488' },
  { key: 'volt', name: 'Volt', role: '极速检索', color: '#eab308' },
  { key: 'lens', name: 'Lens', role: '取证巡检', color: '#3b82f6' },
  { key: 'poke', name: 'Poke', role: '校验测试', color: '#db2777' },
  { key: 'dock', name: 'Dock', role: '封箱交付', color: '#b45309' },
];

const BOT_WORK_LINES: Record<BotDef['key'], (task: string) => string> = {
  chief: (t) => `本主管正在统筹拆解：${t} 👑`,
  rivet: (t) => `护目镜戴好啦，正在精修：${t} 🥽`,
  brick: (t) => `小铁锤叮当敲代码中：${t} 🔨`,
  stack: (t) => `火力全开跑构建命令：${t} 🔩`,
  volt: (t) => `头顶灯泡亮起！高速检索：${t} 💡`,
  lens: (t) => `咔嚓！正在巡检取证：${t} 📸`,
  poke: (t) => `戴好防撞头盔做破坏测试：${t} ⛑️`,
  dock: (t) => `胶带封箱准备盖 SHIPPED 章：${t} 🚧`,
};

const BOT_POKE_LINES: Record<BotDef['key'], string[]> = {
  chief: ['嗷呜~ 别捏皇冠，正在排兵布阵呢 (^◡^)', '需要新功能？拖我到看板直接派活！👑', '全厂小怪兽干劲满满！✨'],
  rivet: ['Q弹羊毛毡手感不错吧~ 像素对齐中！🥽', '刚拧紧一颗 CSS 螺丝 ✨', '拖我到左列可以派前端界面活哦！'],
  brick: ['嘿哟！这逻辑稳如红砖 🔨', '别挠痒痒，锤子差点敲歪啦 (^◡^)', '核心代码交给我最放心！⚡'],
  stack: ['打包零报错，丝滑起飞~ 🔩', '轰隆隆~ 编译流水线满速运转中！', '拖我上看板可一键派构建脚本任务！'],
  volt: ['滋滋⚡ 灵感灯泡 1000 瓦发光中！', '全库代码秒级扫描完毕 💡', '戳我一下，检索速度 +20%！'],
  lens: ['咔嚓📸 给你也拍张特写！', '每个像素都逃不过我的单反镜头~', '拖我上看板可派浏览器巡检截图！'],
  poke: ['咚！防撞头盔测试通过，没崩！⛑️', '最喜欢找边界 Bug 了 (^◡^)', '拖我到看板让我帮你做全面校验！'],
  dock: ['SHIPPED 印章已经沾满绿印泥啦！📦', '每一张交付卡我都亲自护送过列~', '随时准备打包推送上线！🚧'],
};

const BOT_DISPATCH_TEMPLATES: Record<BotDef['key'], string[]> = {
  chief: ['帮我拆解接下来的开发计划并分步执行', '梳理当前项目架构并列出优化优先级', '检查当前未收尾的任务并推进完成'],
  rivet: ['优化当前界面的视觉细节与响应式排版', '检查亮色与暗色主题下的配色对比度', '给关键交互补上细腻流畅的过渡动效'],
  brick: ['排查核心业务逻辑中的边界情况与潜在缺陷', '重构并精简核心模块代码，保持零回归', '检查状态同步与异常兜底处理逻辑'],
  stack: ['执行一次完整的项目构建并确认零报错', '检查依赖配置与打包产物大小并优化', '运行自动化脚本验证构建与部署流程'],
  volt: ['快速检索代码库，定位与当前问题相关的实现', '扫描近期修改过的文件并总结核心变更点', '调研现有工具与配置并给出最简方案'],
  lens: ['打开浏览器实际巡检页面交互并截图取证', '对比设计预期与实际渲染效果，排查视觉走样', '验证移动端/窄栏宽度下的实际展示效果'],
  poke: ['对刚才的改动做一次严格的边界测试与语法校验', '模拟异常输入与极端操作，看看会不会报错', '运行测试套件并核对所有验收项'],
  dock: ['检查 Git 变更状态，整理提交并同步到远程仓库', '核对 README 文档与最新功能是否保持一致', '做上线前最终验收清单检查'],
};

interface FactoryCard {
  uid: string;
  numLabel: string;
  runId: string;
  conversationId: string | null;
  nodeId: string;
  sessionTitle: string;
  kindBadge: string;
  title: string;
  subtitle: string;
  filePath: string | null;
  column: 'queued' | 'building' | 'proving' | 'shipped';
  botKey: BotDef['key'];
  progressPct: number;
  barColor: string;
  elapsedText: string;
  failed: boolean;
  actions: TraceItem[];
  showMascotOnCard: boolean;
  tilted: boolean;
}

let lastFactoryCards: FactoryCard[] = [];

function inferBotAndPhase(
  node: WorkflowNode,
  actions: TraceItem[]
): { botKey: BotDef['key']; isProving: boolean } {
  const txt = `${node.title} ${node.description || ''} ${node.summary || ''}`.toLowerCase();
  const lastTool = actions[actions.length - 1]?.tool || '';

  if (node.type === 'start' || /规划|拆解|plan|init|setup|准备/.test(txt)) {
    return { botKey: 'chief', isProving: false };
  }
  if (node.type === 'end' || /发布|交付|提交|push|publish|ship|deploy|release|完成验收/.test(txt)) {
    return { botKey: 'dock', isProving: false };
  }
  if (
    node.type === 'decision' ||
    /测试|校验|验证|检查|test|verify|check|lint|audit|analyze|prove/.test(txt)
  ) {
    return { botKey: 'poke', isProving: true };
  }
  if (
    node.type === 'subagent' ||
    lastTool === 'invoke_subagent' ||
    /浏览器|截图|设计|预览|巡检|browser|screenshot|mockup|video|openfilm|录制/.test(txt)
  ) {
    return { botKey: 'lens', isProving: true };
  }
  if (lastTool === 'read_file' || lastTool === 'search_web' || /读取|扫描|搜索|调研|inspect|scan|search|read/.test(txt)) {
    return { botKey: 'volt', isProving: false };
  }
  if (lastTool === 'run_command' || /build|打包|编译|安装|npm|script|构建|命令|refresh/.test(txt)) {
    return { botKey: 'stack', isProving: false };
  }
  if (/ui|css|html|样式|看板|画布|组件|前端|readme|文档|图标/.test(txt)) {
    return { botKey: 'rivet', isProving: false };
  }
  return { botKey: 'brick', isProving: false };
}

function buildDemoFactoryData(): {
  cards: FactoryCard[];
  botStates: Map<BotDef['key'], { working: boolean; task: string; pct: number }>;
  usingAllSessions: boolean;
} {
  const s = demoStage;
  const demoCards: FactoryCard[] = [];

  if (s === 1) {
    demoCards.push(
      {
        uid: 'demo::d1',
        numLabel: '#318',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd1',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '拆解派活',
        title: '拆解多代理协同流水线方案',
        subtitle: 'Chief 正在把大需求拆成可独立验证的小切片...',
        filePath: null,
        column: 'queued',
        botKey: 'chief',
        progressPct: 20,
        barColor: '#f97316',
        elapsedText: '0.8s',
        failed: false,
        actions: [],
        showMascotOnCard: true,
        tilted: false,
      },
      {
        uid: 'demo::d2',
        numLabel: '#317',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd2',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '编辑代码',
        title: '渲染 3D 羊毛毡小怪兽悬浮物理舞台',
        subtitle: 'Rivet 正在精修抛物线飞跃与 Q 弹果冻形变',
        filePath: null,
        column: 'building',
        botKey: 'rivet',
        progressPct: 58,
        barColor: '#65a30d',
        elapsedText: '2.4s',
        failed: false,
        actions: [],
        showMascotOnCard: true,
        tilted: false,
      },
      {
        uid: 'demo::d3',
        numLabel: '#316',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd3',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '核心逻辑',
        title: '注入跨列 FLIP 护送与盖章粒子引擎',
        subtitle: 'Brick 正挥舞小铁锤敲入弹簧阻尼参数...',
        filePath: null,
        column: 'building',
        botKey: 'brick',
        progressPct: 74,
        barColor: '#ef4444',
        elapsedText: '3.1s',
        failed: false,
        actions: [],
        showMascotOnCard: true,
        tilted: true,
      },
      {
        uid: 'demo::d0',
        numLabel: '#315',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd0',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '封箱交付',
        title: '265 个本机 Skill 零 Token 流程解析',
        subtitle: '全部静态流程图校验通过',
        filePath: null,
        column: 'shipped',
        botKey: 'dock',
        progressPct: 100,
        barColor: '#b45309',
        elapsedText: '1.9s',
        failed: false,
        actions: [],
        showMascotOnCard: false,
        tilted: false,
      }
    );
  } else if (s === 2) {
    demoCards.push(
      {
        uid: 'demo::d1',
        numLabel: '#318',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd1',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '构建命令',
        title: '拆解多代理协同流水线方案',
        subtitle: 'Stack 接手执行单文件极速打包编译...',
        filePath: null,
        column: 'building',
        botKey: 'stack',
        progressPct: 68,
        barColor: '#0d9488',
        elapsedText: '3.0s',
        failed: false,
        actions: [],
        showMascotOnCard: true,
        tilted: true,
      },
      {
        uid: 'demo::d2',
        numLabel: '#317',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd2',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '取证巡检',
        title: '渲染 3D 羊毛毡小怪兽悬浮物理舞台',
        subtitle: 'Lens 举起单反咔嚓录制真实交互画面...',
        filePath: null,
        column: 'proving',
        botKey: 'lens',
        progressPct: 86,
        barColor: '#3b82f6',
        elapsedText: '4.6s',
        failed: false,
        actions: [],
        showMascotOnCard: true,
        tilted: false,
      },
      {
        uid: 'demo::d3',
        numLabel: '#316',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd3',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '校验测试',
        title: '注入跨列 FLIP 护送与盖章粒子引擎',
        subtitle: 'Poke 正戴着头盔疯狂撞击测试边界稳定性！',
        filePath: null,
        column: 'proving',
        botKey: 'poke',
        progressPct: 91,
        barColor: '#db2777',
        elapsedText: '5.2s',
        failed: false,
        actions: [],
        showMascotOnCard: true,
        tilted: false,
      },
      {
        uid: 'demo::d0',
        numLabel: '#315',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd0',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '封箱交付',
        title: '265 个本机 Skill 零 Token 流程解析',
        subtitle: '全部静态流程图校验通过',
        filePath: null,
        column: 'shipped',
        botKey: 'dock',
        progressPct: 100,
        barColor: '#b45309',
        elapsedText: '1.9s',
        failed: false,
        actions: [],
        showMascotOnCard: false,
        tilted: false,
      }
    );
  } else {
    demoCards.push(
      {
        uid: 'demo::d1',
        numLabel: '#318',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd1',
        sessionTitle: '软件工厂实景演练',
        kindBadge: s === 3 ? '极速检索' : '封箱交付',
        title: '拆解多代理协同流水线方案',
        subtitle: s === 3 ? 'Volt 正在做上线前最后一次全量扫描...' : '全流程闭环验收通过！',
        filePath: null,
        column: s === 3 ? 'proving' : 'shipped',
        botKey: s === 3 ? 'volt' : 'dock',
        progressPct: s === 3 ? 92 : 100,
        barColor: '#eab308',
        elapsedText: '6.1s',
        failed: false,
        actions: [],
        showMascotOnCard: s === 3,
        tilted: false,
      },
      {
        uid: 'demo::d2',
        numLabel: '#317',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd2',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '封箱交付',
        title: '渲染 3D 羊毛毡小怪兽悬浮物理舞台',
        subtitle: 'Proof 实测 60fps 丝滑通过 · 你已点头确认',
        filePath: null,
        column: 'shipped',
        botKey: 'dock',
        progressPct: 100,
        barColor: '#65a30d',
        elapsedText: '5.4s',
        failed: false,
        actions: [],
        showMascotOnCard: false,
        tilted: false,
      },
      {
        uid: 'demo::d3',
        numLabel: '#316',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd3',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '封箱交付',
        title: '注入跨列 FLIP 护送与盖章粒子引擎',
        subtitle: 'Proof 防撞压力测试零异常通过',
        filePath: null,
        column: 'shipped',
        botKey: 'poke',
        progressPct: 100,
        barColor: '#db2777',
        elapsedText: '5.8s',
        failed: false,
        actions: [],
        showMascotOnCard: false,
        tilted: false,
      },
      {
        uid: 'demo::d0',
        numLabel: '#315',
        runId: 'demo',
        conversationId: null,
        nodeId: 'd0',
        sessionTitle: '软件工厂实景演练',
        kindBadge: '封箱交付',
        title: '265 个本机 Skill 零 Token 流程解析',
        subtitle: '全部静态流程图校验通过',
        filePath: null,
        column: 'shipped',
        botKey: 'dock',
        progressPct: 100,
        barColor: '#b45309',
        elapsedText: '1.9s',
        failed: false,
        actions: [],
        showMascotOnCard: false,
        tilted: false,
      }
    );
  }

  const botStates = new Map<BotDef['key'], { working: boolean; task: string; pct: number }>();
  for (const b of BOT_DEFS) {
    botStates.set(b.key, { working: false, task: b.role, pct: 0 });
  }
  for (const c of demoCards) {
    if (c.showMascotOnCard) {
      botStates.set(c.botKey, { working: true, task: c.title, pct: c.progressPct });
    }
  }
  if (s === 3 || s === 4) {
    botStates.set('dock', { working: true, task: '护送卡片过列并加盖 SHIPPED 印章', pct: 100 });
  }
  lastFactoryCards = demoCards;
  return { cards: demoCards, botStates, usingAllSessions: false };
}

function buildFactoryData(): {
  cards: FactoryCard[];
  botStates: Map<BotDef['key'], { working: boolean; task: string; pct: number }>;
  usingAllSessions: boolean;
} {
  if (demoStage > 0) {
    return buildDemoFactoryData();
  }
  const active = snapshot.activeRun;
  // Strictly respect user's selection: only show all sessions when factoryScope === 'all'!
  const useAll = factoryScope === 'all';
  const targetConvId = active?.conversationId || boundConversationId || null;

  let sourceRuns: FactoryRunItem[] = [];
  if (useAll) {
    sourceRuns = snapshot.factoryRuns || [];
  } else if (targetConvId) {
    // Aggregate turns belonging ONLY to this selected conversation so no other conversation leaks in!
    const matching = (snapshot.factoryRuns || []).filter(
      (r) => r.conversationId === targetConvId || r.id === active?.id
    );
    if (matching.length > 0) {
      sourceRuns = matching;
    } else if (active) {
      sourceRuns = [
        {
          id: active.id,
          conversationId: active.conversationId,
          title: active.title,
          conversationTitle: active.conversationTitle || active.title,
          status: active.status,
          turnActive: active.turnActive,
          currentFocus: active.currentFocus,
          updatedAt: active.updatedAt,
          nodes: active.nodes || [],
          traces: active.traces || [],
        },
      ];
    }
  } else if (active) {
    sourceRuns = [
      {
        id: active.id,
        conversationId: active.conversationId,
        title: active.title,
        conversationTitle: active.conversationTitle || active.title,
        status: active.status,
        updatedAt: active.updatedAt,
        nodes: active.nodes || [],
        traces: active.traces || [],
      },
    ];
  }

  const rawCards: FactoryCard[] = [];
  let seq = 100 + Math.min(40, sourceRuns.reduce((acc, r) => acc + Math.max(1, r.nodes.length), 0));

  for (const r of sourceRuns) {
    const fakeRun: WorkflowRun = {
      id: r.id,
      conversationId: r.conversationId,
      title: r.title,
      conversationTitle: r.conversationTitle,
      source: 'workflow',
      status: (r.status as any) || 'idle',
      turnActive: r.turnActive,
      currentFocus: r.currentFocus,
      createdAt: r.updatedAt,
      updatedAt: r.updatedAt,
      nodes: r.nodes || [],
      edges: [],
      traces: r.traces || [],
    };
    const { nodes, isAutoTraceGraph } = getEffectiveGraph(fakeRun);
    const actionsMap = isAutoTraceGraph
      ? new Map<string, TraceItem[]>()
      : getNodeActions(fakeRun, nodes);
    const sTitle = r.conversationTitle || r.title;

    nodes.forEach((n, idx) => {
      const actions = actionsMap.get(n.id) || [];
      const latestAct = actions[actions.length - 1];
      const { botKey, isProving } = inferBotAndPhase(n, actions);

      let col: FactoryCard['column'] = 'queued';
      if (n.status === 'done' || n.status === 'skipped' || n.status === 'failed') {
        col = 'shipped';
      } else if (n.status === 'running') {
        col = isProving ? 'proving' : 'building';
      } else {
        col = 'queued';
      }

      const dur = formatDuration(n.startedAt, n.finishedAt);
      const sub =
        n.error ||
        (latestAct
          ? `${getTraceVerbAndKind(latestAct).verb}: ${latestAct.detail || latestAct.label || latestAct.tool}`
          : n.summary || n.description || '');

      const botMeta = BOT_DEFS.find((b) => b.key === botKey) || BOT_DEFS[0];
      const kindBadge = latestAct
        ? getTraceVerbAndKind(latestAct).verb
        : botMeta.role;
      const pct =
        col === 'shipped'
          ? 100
          : col === 'proving'
          ? 78
          : col === 'building'
          ? Math.min(88, 34 + actions.length * 11)
          : 0;

      const traceById = (r.traces || []).find((t) => t.id === n.id);
      const cardFilePath =
        latestAct?.filePath ||
        traceById?.filePath ||
        [...actions].reverse().find((a) => a.filePath)?.filePath ||
        null;

      rawCards.push({
        uid: `${r.id}::${n.id}`,
        numLabel: `#${Math.max(1, seq--)}`,
        runId: r.id,
        conversationId: r.conversationId || (r.id.startsWith('conv:') ? r.id.slice(5) : null),
        nodeId: n.id,
        sessionTitle: sTitle,
        kindBadge,
        title: n.title,
        subtitle: sub,
        filePath: cardFilePath,
        column: col,
        botKey,
        progressPct: pct,
        barColor: botMeta.color,
        elapsedText: dur,
        failed: n.status === 'failed',
        actions,
        showMascotOnCard: col === 'building' || col === 'proving',
        tilted: col === 'building' && (botKey === 'brick' || idx % 2 === 1),
      });
    });
  }

  // Put Chief mascot on the first queued card if any queued card exists
  const firstQueued = rawCards.find((c) => c.column === 'queued');
  if (firstQueued) {
    firstQueued.showMascotOnCard = true;
    firstQueued.botKey = 'chief';
  }

  // Compute live status for each of the 8 bots (also checking background running sessions!)
  const botStates = new Map<BotDef['key'], { working: boolean; task: string; pct: number }>();
  for (const b of BOT_DEFS) {
    botStates.set(b.key, { working: false, task: b.role, pct: 0 });
  }
  const activeWorkCards = rawCards.filter(
    (c) => c.column === 'building' || c.column === 'proving'
  );
  for (const c of activeWorkCards) {
    botStates.set(c.botKey, {
      working: true,
      task: c.subtitle || c.title,
      pct: c.progressPct,
    });
  }
  if (firstQueued && activeWorkCards.length > 0) {
    botStates.set('chief', {
      working: true,
      task: `派活 ${firstQueued.title}`,
      pct: 45,
    });
  } else if (activeWorkCards.length >= 2 && !botStates.get('chief')?.working) {
    botStates.set('chief', {
      working: true,
      task: `统筹 ${activeWorkCards.length} 项并行任务`,
      pct: 60,
    });
  }

  // Apply search & bot filter
  const q = factoryQuery.trim().toLowerCase();
  const filteredCards = rawCards.filter((c) => {
    if (filterBotKey && c.botKey !== filterBotKey) return false;
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.subtitle.toLowerCase().includes(q) ||
      c.sessionTitle.toLowerCase().includes(q) ||
      c.numLabel.toLowerCase().includes(q)
    );
  });

  lastFactoryCards = rawCards;
  return { cards: filteredCards, botStates, usingAllSessions: useAll };
}

function renderFactoryView(): string {
  const { cards, botStates, usingAllSessions } = buildFactoryData();
  const isNarrow = window.innerWidth < 680;

  const workingCount = Array.from(botStates.values()).filter((s) => s.working).length;

  const queued = cards.filter((c) => c.column === 'queued');
  const building = cards.filter((c) => c.column === 'building');
  const proving = cards.filter((c) => c.column === 'proving');
  const shipped = cards.filter((c) => c.column === 'shipped');

  // If viewing only current session and it is idle, check whether any background session is actively working
  const targetConvId = snapshot.activeRun?.conversationId || boundConversationId || null;
  const bgActiveSessions = !usingAllSessions
    ? (snapshot.factoryRuns || []).filter(
        (r) =>
          (r.status === 'running' || r.turnActive) &&
          r.conversationId !== targetConvId &&
          r.id !== snapshot.activeRun?.id
      )
    : [];

  const rosterHtml = isNarrow
    ? `
      <div class="bots-strip">
        <button class="bots-demo-btn ${demoStage > 0 ? 'running' : ''}" id="btn-factory-demo" title="零 Token 实景演练小怪兽飞跃、敲代码、拍照取证与护送盖章">
          ${demoStage > 0 ? '⏹ 演练中' : '✨ 演练'}
        </button>
        ${BOT_DEFS.map((b) => {
          const st = botStates.get(b.key)!;
          const isFilt = filterBotKey === b.key;
          const onBoard = cards.some((c) => c.showMascotOnCard && c.botKey === b.key);
          return `
            <button class="bot-pill ${st.working ? 'working' : 'idle'} ${onBoard ? 'on-board' : ''} ${
              isFilt ? 'filtered' : ''
            }"
                    data-bot-filter="${b.key}"
                    data-seat-bot="${b.key}"
                    title="${escapeHtml(`${b.name} (${b.role}) · 点我筛选 / 按住拖我到看板派活`)}">
              <img src="${MASCOT_SPRITES[b.key]}" alt="${b.name}" />
              <span>${b.name}</span>
              ${st.working ? '<span class="pulse-dot" style="color:#10b981;"></span>' : ''}
            </button>
          `;
        }).join('')}
      </div>
    `
    : `
      <aside class="bots-roster">
        <div class="bots-roster-head">
          <span style="display:inline-flex;align-items:center;gap:6px;">
            <span>BOTS</span>
            <button class="bots-demo-btn ${demoStage > 0 ? 'running' : ''}" id="btn-factory-demo" title="零 Token 实景演练小怪兽跨工位飞跃、敲代码、拍照取证与护送盖章">
              ${demoStage > 0 ? '⏹ 停止' : '✨ 演练'}
            </button>
          </span>
          <span class="bots-working-count">工作中 ${workingCount}</span>
        </div>
        <div class="bots-list">
          ${BOT_DEFS.map((b) => {
            const st = botStates.get(b.key)!;
            const isFilt = filterBotKey === b.key;
            const onBoard = cards.some((c) => c.showMascotOnCard && c.botKey === b.key);
            return `
              <div class="bot-row ${st.working ? 'working' : 'idle'} ${onBoard ? 'on-board' : ''} ${
                isFilt ? 'filtered' : ''
              }"
                   data-bot-filter="${b.key}"
                   title="点我筛选 · 按住头像拖到看板直接派专职任务">
                <div class="bot-avatar-wrap" data-seat-bot="${b.key}">
                  <img class="bot-avatar-img" src="${MASCOT_SPRITES[b.key]}" alt="${b.name}" />
                  <span class="bot-online-dot"></span>
                </div>
                <div class="bot-meta">
                  <div class="bot-name-line">
                    <span class="bot-name">${b.name}</span>
                    <span class="bot-mini-bar">
                      <span class="bot-mini-fill" style="width:${st.working ? Math.max(35, st.pct) : 0}%;background:${b.color};display:block;"></span>
                    </span>
                  </div>
                  <div class="bot-task-text">${escapeHtml(st.task)}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </aside>
    `;

  const renderCard = (c: FactoryCard) => {
    const isSel =
      selectedCardUid === c.uid ||
      (!usingAllSessions && selectedNodeId === c.nodeId && (!replayRunId || replayRunId === c.runId));
    const isExp = expandedNodeId === c.uid;
    const mascotAnchor = c.showMascotOnCard
      ? `<span class="card-mascot-anchor"
               data-anchor-bot="${c.botKey}"
               data-anchor-uid="${escapeHtml(c.uid)}"
               data-anchor-title="${escapeHtml(c.title)}"
               data-anchor-col="${c.column}"></span>`
      : '';

    let footerHtml = '';
    if (c.column === 'building') {
      footerHtml = `
        <div class="f-card-bar">
          <div class="f-card-bar-fill" style="width:${c.progressPct}%;background:${c.barColor};"></div>
        </div>
      `;
    } else if (c.column === 'proving') {
      footerHtml = `
        <div class="prove-pill">
          <span class="pulse-dot"></span>
          <span>${escapeHtml(c.elapsedText || '0.4s')}</span>
        </div>
      `;
    } else if (c.column === 'shipped') {
      footerHtml = `
        <div class="shipped-row">
          <span class="proof-tag">${
            c.failed ? '✕ 执行出错' : `▸ 验证通过${c.elapsedText ? ` · ${c.elapsedText}` : ''}`
          }</span>
          ${c.failed ? '' : '<span class="shipped-stamp">SHIPPED</span>'}
        </div>
      `;
    }

    const expActionsHtml =
      isExp && c.actions.length > 0
        ? `
        <div class="f-card-actions">
          ${c.actions
            .slice(-6)
            .map((a) => {
              const vk = getTraceVerbAndKind(a);
              const dur = formatDuration(a.startedAt, a.finishedAt);
              return `
                <div class="mini-child-row ${a.filePath ? 'clickable' : ''}" data-file-path="${escapeHtml(
                  a.filePath || ''
                )}" title="${escapeHtml(a.label || a.tool)}">
                  <span class="child-verb ${vk.kind}">${escapeHtml(vk.verb)}</span>
                  <span class="child-label">${escapeHtml(a.label || a.tool)}</span>
                  <span class="child-dur">${a.status === 'running' ? '◌' : dur}</span>
                </div>
              `;
            })
            .join('')}
        </div>`
        : '';

    return `
      <div class="f-card ${c.showMascotOnCard ? 'has-mascot' : ''} ${c.tilted ? 'tilted' : ''} ${
        isSel ? 'selected' : ''
      } ${c.failed ? 'failed' : ''}"
           data-fcard-uid="${escapeHtml(c.uid)}"
           data-fcard-col="${c.column}"
           data-fcard-bot="${c.botKey}"
           data-fcard-node="${escapeHtml(c.nodeId)}"
           data-fcard-run="${escapeHtml(c.runId)}"
           data-fcard-conv="${escapeHtml(c.conversationId || '')}"
           data-fcard-session="${escapeHtml(c.sessionTitle)}">
        ${mascotAnchor}
        <div class="f-card-top">
          <span class="f-card-top-left">
            <span>${escapeHtml(c.numLabel)}</span>
            <span class="f-card-kind">${escapeHtml(c.kindBadge)}</span>
            ${c.actions.length > 0 ? `<span>· ${c.actions.length}项</span>` : ''}
          </span>
          ${
            usingAllSessions
              ? `<button class="f-card-session"
                         data-jump-conv="${escapeHtml(c.conversationId || '')}"
                         data-jump-run="${escapeHtml(c.runId)}"
                         data-jump-title="${escapeHtml(c.sessionTitle)}"
                         title="${escapeHtml(`点击切换到会话「${c.sessionTitle}」（并复制会话名用于 ⌘K 切主对话）`)}">
                   <span class="f-card-session-text">${escapeHtml(c.sessionTitle)}</span>
                   <span class="f-card-session-arrow">↗</span>
                 </button>`
              : ''
          }
        </div>
        <div class="f-card-title">${escapeHtml(c.title)}</div>
        ${c.subtitle ? `<div class="f-card-sub" title="${escapeHtml(c.subtitle)}">${escapeHtml(c.subtitle)}</div>` : ''}
        ${footerHtml}
        ${expActionsHtml}
      </div>
    `;
  };

  const newTaskCardHtml = canSendMessage
    ? `<div class="new-task-card" id="btn-open-spotlight">+ 派发新任务给小怪兽</div>`
    : '';

  return `
    <div class="factory-shell ${isNarrow ? 'narrow' : ''}">
      ${rosterHtml}
      <div class="kanban-scroll">
        <div class="kanban-col">
          <div class="kanban-col-head">
            <span class="kanban-col-title">待执行</span>
            <span class="kanban-col-count">${queued.length}</span>
          </div>
          <div class="kanban-cards">
            ${queued.map(renderCard).join('')}
            ${newTaskCardHtml}
          </div>
        </div>

        <div class="kanban-col">
          <div class="kanban-col-head">
            <span class="kanban-col-title">开发中</span>
            <span class="kanban-col-count blue">${building.length}</span>
          </div>
          <div class="kanban-cards">
            ${
              building.length === 0
                ? bgActiveSessions.length > 0
                  ? `<div style="padding:14px 10px;text-align:center;">
                       <div class="empty-desc" style="font-size:11.5px;margin-bottom:8px;">当前会话待命中</div>
                       <button class="btn primary" id="btn-jump-all-active" style="width:100%;justify-content:center;font-size:11.5px;padding:7px 10px;">
                         ⚡ 另有 ${bgActiveSessions.length} 个会话运行中 · 看全局
                       </button>
                       <div class="empty-desc" style="font-size:10.5px;margin-top:6px;opacity:0.8;">${escapeHtml(
                         bgActiveSessions.map((s) => s.conversationTitle || s.title).slice(0, 2).join('、')
                       )}</div>
                     </div>`
                  : '<div class="empty-desc" style="padding:18px 8px;text-align:center;font-size:11.5px;">小怪兽待命中</div>'
                : building.map(renderCard).join('')
            }
          </div>
        </div>

        <div class="kanban-col">
          <div class="kanban-col-head">
            <span class="kanban-col-title">验证中</span>
            <span class="kanban-col-count blue">${proving.length}</span>
          </div>
          <div class="kanban-cards">
            ${
              proving.length === 0
                ? '<div class="empty-desc" style="padding:18px 8px;text-align:center;font-size:11.5px;">暂无校验项</div>'
                : proving.map(renderCard).join('')
            }
          </div>
        </div>

        <div class="kanban-col">
          <div class="kanban-col-head">
            <span class="kanban-col-title">已交付</span>
            <span class="kanban-col-count green">${shipped.length}</span>
          </div>
          <div class="kanban-cards">
            ${
              shipped.length === 0
                ? '<div class="empty-desc" style="padding:18px 8px;text-align:center;font-size:11.5px;">尚无已交付步骤</div>'
                : shipped.map(renderCard).join('')
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const isFactoryMode = appMode === 'factory';
  const isSkillMode = appMode === 'skills';
  const skillAsRun: WorkflowRun | null =
    isSkillMode && parsedSkillFlow
      ? {
          id: `skill:${parsedSkillFlow.filePath}`,
          title: parsedSkillFlow.skillName,
          conversationTitle: parsedSkillFlow.skillName,
          source: 'workflow',
          status: 'idle',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          nodes: parsedSkillFlow.nodes,
          edges: parsedSkillFlow.edges,
          traces: parsedSkillFlow.traces,
        }
      : null;

  const isGlobalWide = window.innerWidth >= 860 && appMode === 'live';
  const isSkillWide = window.innerWidth >= 760 && isSkillMode;
  const run = isSkillMode ? skillAsRun : snapshot.activeRun;
  const { nodes, edges, isAutoTraceGraph } = getEffectiveGraph(run);
  const doneCount = nodes.filter((n) => n.status === 'done' || n.status === 'skipped').length;
  const totalCount = nodes.length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const runStatus = run?.status || 'idle';
  const totalElapsed = run
    ? formatDuration(run.createdAt, runStatus === 'running' ? null : run.updatedAt)
    : '';

  const bgRunning = (snapshot.runs || []).find(
    (r) => r.id !== run?.id && r.status === 'running'
  );

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;
  const nodeActionsMap = isAutoTraceGraph ? new Map<string, TraceItem[]>() : getNodeActions(run, nodes);

  // Auto-expand the currently running node's child actions unless user explicitly collapsed it
  let activeExpandedId = expandedNodeId;
  if (!activeExpandedId && !userCollapsedExpanded) {
    const runningWithActions = nodes.find(
      (n) => n.status === 'running' && (nodeActionsMap.get(n.id)?.length || 0) > 0
    );
    if (runningWithActions) activeExpandedId = runningWithActions.id;
  }
  if (activeExpandedId && (nodeActionsMap.get(activeExpandedId)?.length || 0) === 0) {
    activeExpandedId = null;
  }

  let mainContent = '';
  if (isFactoryMode) {
    mainContent = renderFactoryView();
  } else if (isSkillMode && !parsedSkillFlow) {
    mainContent = `
      <div class="empty-state">
        <div class="sem-icon sem-violet" style="width:44px;height:44px;border-radius:13px;">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg>
        </div>
        <div class="empty-title">${skillsLoaded ? '选择一个 Skill 查看执行流程' : '正在扫描本机已安装的 Skill...'}</div>
        <div class="empty-desc">点击上方 Skill 选择器，无需翻看长文档即可预览每个 Skill 的完整步骤图，并一键让 Agent 执行。</div>
      </div>
    `;
  } else if (!run || (nodes.length === 0 && (run.traces || []).length === 0)) {
    mainContent = `
      <div class="empty-state">
        <div class="sem-icon sem-violet" style="width:44px;height:44px;border-radius:13px;">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg>
        </div>
        <div class="empty-title">等待工作流开始执行</div>
        <div class="empty-desc">在对话中发起任何 Skill 或多步骤任务时，这里会实时渲染彩色节点流程图并自动归档历史。</div>
      </div>
    `;
  } else if (!isSkillMode && viewMode === 'mini') {
    mainContent = `
      <div class="mini-view" id="mini-view">
        ${nodes
          .map((n) => {
            const sem = getSemanticIcon(n);
            const actions = nodeActionsMap.get(n.id) || [];
            const isExp = activeExpandedId === n.id;
            const latestAction = actions[actions.length - 1];
            const subText = n.error
              ? `错误: ${n.error}`
              : n.summary ||
                (latestAction ? `${getTraceVerbAndKind(latestAction).verb}: ${latestAction.label || latestAction.tool}` : '') ||
                n.description ||
                '';
            const childrenHtml =
              isExp && actions.length > 0
                ? `<div class="mini-children">
                    ${actions
                      .slice(-8)
                      .map((a) => {
                        const vk = getTraceVerbAndKind(a);
                        const dur = formatDuration(a.startedAt, a.finishedAt);
                        return `
                          <div class="mini-child-row ${a.filePath ? 'clickable' : ''}" data-file-path="${escapeHtml(a.filePath || '')}" title="${escapeHtml(a.label || a.tool)}">
                            <span class="child-verb ${vk.kind}">${escapeHtml(vk.verb)}</span>
                            <span class="child-label">${escapeHtml(a.label || a.tool)}</span>
                            <span class="child-dur">${a.status === 'running' ? '◌' : dur}</span>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>`
                : '';
            return `
              <div class="mini-card status-${n.status} ${selectedNodeId === n.id ? 'selected' : ''}" data-node-id="${escapeHtml(n.id)}">
                <span class="sem-icon sm ${sem.cls}">${sem.svg}</span>
                <div class="mini-card-body">
                  <div class="mini-card-title" title="${escapeHtml(n.title)}">${escapeHtml(n.title)}</div>
                  ${subText ? `<div class="mini-card-sub" title="${escapeHtml(subText)}">${escapeHtml(subText)}</div>` : ''}
                </div>
                ${
                  actions.length > 0
                    ? `<button class="action-count-chip ${isExp ? 'expanded' : ''}" data-expand-node="${escapeHtml(n.id)}">${actions.length}项${isExp ? '▾' : '▸'}</button>`
                    : ''
                }
                ${renderNodeStatusMeta(n)}
              </div>
              ${childrenHtml}
            `;
          })
          .join('')}
      </div>
    `;
  } else if (!isSkillMode && viewMode === 'trace') {
    const traces = [...(run.traces || [])].reverse();
    mainContent = `
      <div class="trace-view">
        ${
          traces.length === 0
            ? '<div class="empty-state"><div class="empty-desc">本轮暂无底层工具调用日志</div></div>'
            : traces
                .map(
                  (t) => `
                  <div class="trace-item ${t.status}">
                    ${
                      t.status === 'running'
                        ? '<span class="spinner"></span>'
                        : t.status === 'done'
                        ? '<span class="check-circle">✓</span>'
                        : '<span class="fail-circle">✕</span>'
                    }
                    <span class="trace-tool">${escapeHtml(t.tool)}</span>
                    <span class="trace-label">${escapeHtml(t.label || '')}</span>
                    <span class="trace-time">${formatDuration(t.startedAt, t.finishedAt)}</span>
                  </div>`
                )
                .join('')
        }
      </div>
    `;
  } else {
    const layout = computeLayout(nodes, edges);
    const { positions } = layout;
    let { totalW, totalH } = layout;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const hasOut = new Set(edges.map((e) => e.from));
    const hasIn = new Set(edges.map((e) => e.to));

    // Render child action extension branch to the right of the expanded node
    let childBranchSvg = '';
    if (activeExpandedId && positions.has(activeExpandedId)) {
      const parentPos = positions.get(activeExpandedId)!;
      const rawActions = nodeActionsMap.get(activeExpandedId) || [];
      const shownActions = rawActions.slice(-8);
      const childW = 216;
      const childH = 34;
      const childGap = 8;
      const branchGapX = 48;
      const startX = parentPos.x + NODE_W + branchGapX;
      const blockH = shownActions.length * childH + Math.max(0, shownActions.length - 1) * childGap;
      const startY = Math.max(16, parentPos.y + NODE_H / 2 - blockH / 2);

      totalW = Math.max(totalW, startX + childW + PAD);
      totalH = Math.max(totalH, startY + blockH + PAD);

      const px = parentPos.x + NODE_W;
      const py = parentPos.y + NODE_H / 2;

      childBranchSvg += `<circle class="port-dot active" cx="${px}" cy="${py}" r="4.2" />`;

      shownActions.forEach((a, idx) => {
        const cy = startY + idx * (childH + childGap);
        const targetY = cy + childH / 2;
        const midX = px + branchGapX * 0.55;
        const pathD = `M ${px} ${py} C ${midX} ${py}, ${midX} ${targetY}, ${startX} ${targetY}`;
        const vk = getTraceVerbAndKind(a);
        const dur = formatDuration(a.startedAt, a.finishedAt);
        const statusDot =
          a.status === 'running'
            ? '<span class="spinner" style="width:10px;height:10px;"></span>'
            : a.status === 'done'
            ? '<span class="check-circle" style="width:13px;height:13px;font-size:8px;">✓</span>'
            : '<span class="fail-circle" style="width:13px;height:13px;font-size:8px;">✕</span>';

        childBranchSvg += `
          <path class="child-edge ${a.status}" d="${pathD}" />
          <foreignObject x="${startX}" y="${cy}" width="${childW}" height="${childH}">
            <div xmlns="http://www.w3.org/1999/xhtml"
                 class="child-card ${a.status} ${a.filePath ? 'clickable' : ''}"
                 data-file-path="${escapeHtml(a.filePath || '')}"
                 title="${escapeHtml((a.filePath ? '点击打开文件: ' : '') + (a.label || a.tool))}">
              <span class="child-verb ${vk.kind}">${escapeHtml(vk.verb)}</span>
              <span class="child-label">${escapeHtml(a.label || a.tool)}</span>
              <span class="child-dur">${dur}</span>
              ${statusDot}
            </div>
          </foreignObject>
        `;
      });
    }
    lastLayout = { positions, totalW, totalH };

    const edgeSvg = edges
      .map((e) => {
        const p1 = positions.get(e.from);
        const p2 = positions.get(e.to);
        if (!p1 || !p2) return '';
        const x1 = p1.x + NODE_W / 2;
        const y1 = p1.y + NODE_H;
        const x2 = p2.x + NODE_W / 2;
        const y2 = p2.y;
        const dy = Math.max(26, (y2 - y1) * 0.52);
        const d = `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;

        const fromNode = nodeMap.get(e.from);
        const toNode = nodeMap.get(e.to);
        let cls = 'edge-path';
        if (toNode?.status === 'running') cls += ' active';
        else if (toNode?.status === 'failed') cls += ' failed';
        else if (fromNode?.status === 'done' && (toNode?.status === 'done' || toNode?.status === 'skipped')) {
          cls += ' done';
        }

        let labelSvg = '';
        if (e.label) {
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2;
          const lw = Math.max(38, e.label.length * 10 + 14);
          labelSvg = `
            <rect class="edge-label-bg" x="${mx - lw / 2}" y="${my - 9}" width="${lw}" height="18" rx="9" />
            <text class="edge-label-text" x="${mx}" y="${my}">${escapeHtml(e.label)}</text>
          `;
        }
        return `<path class="${cls}" d="${d}" />${labelSvg}`;
      })
      .join('');

    const nodeSvg = nodes
      .map((n) => {
        const pos = positions.get(n.id);
        if (!pos) return '';
        const sem = getSemanticIcon(n);
        const actions = nodeActionsMap.get(n.id) || [];
        const isExp = activeExpandedId === n.id;
        const latestAction = actions[actions.length - 1];
        const subText = n.error
          ? n.error
          : n.summary ||
            (latestAction ? `${getTraceVerbAndKind(latestAction).verb}: ${latestAction.label || latestAction.tool}` : '') ||
            n.description ||
            '';
        const topPort = hasIn.has(n.id)
          ? `<circle class="port-dot ${n.status === 'running' ? 'active' : ''}" cx="${pos.x + NODE_W / 2}" cy="${pos.y}" r="4.2" />`
          : '';
        const botPort = hasOut.has(n.id)
          ? `<circle class="port-dot ${n.status === 'done' ? 'active' : ''}" cx="${pos.x + NODE_W / 2}" cy="${pos.y + NODE_H}" r="4.2" />`
          : '';

        return `
          <foreignObject x="${pos.x}" y="${pos.y}" width="${NODE_W}" height="${NODE_H}">
            <div xmlns="http://www.w3.org/1999/xhtml"
                 class="node-card status-${n.status} ${selectedNodeId === n.id ? 'selected' : ''}"
                 data-node-id="${escapeHtml(n.id)}">
              <div class="node-head">
                <span class="sem-icon ${sem.cls}">${sem.svg}</span>
                <span class="node-title" title="${escapeHtml(n.title)}">${escapeHtml(n.title)}</span>
                ${renderNodeStatusMeta(n)}
              </div>
              ${
                subText || actions.length > 0
                  ? `<div class="node-footer-row">
                      ${
                        subText
                          ? `<div class="node-sub-box ${n.error ? 'error' : ''}" title="${escapeHtml(subText)}">${escapeHtml(subText)}</div>`
                          : '<div style="flex:1;"></div>'
                      }
                      ${
                        actions.length > 0
                          ? `<button class="action-count-chip ${isExp ? 'expanded' : ''}" data-expand-node="${escapeHtml(n.id)}" title="展开/收起具体执行的子操作">${actions.length}项${isExp ? '▾' : '▸'}</button>`
                          : ''
                      }
                    </div>`
                  : ''
              }
            </div>
          </foreignObject>
          ${topPort}${botPort}
        `;
      })
      .join('');

    mainContent = `
      <div class="canvas-wrap" id="canvas-wrap">
        <svg class="canvas-svg" id="canvas-svg">
          <defs>
            <linearGradient id="activeEdgeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#3b82f6" />
              <stop offset="100%" stop-color="#8b5cf6" />
            </linearGradient>
          </defs>
          <g id="graph-viewport" transform="translate(${panX}, ${panY}) scale(${scale})">
            ${edgeSvg}
            ${nodeSvg}
            ${childBranchSvg}
          </g>
        </svg>
        <div class="floating-dock">
          <button class="dock-btn" id="btn-zoom-out" title="缩小">−</button>
          <span class="dock-pct" id="dock-pct">${Math.round(scale * 100)}%</span>
          <button class="dock-btn" id="btn-zoom-in" title="放大">+</button>
          <span class="dock-sep"></span>
          <button class="dock-btn" id="btn-focus-running" title="定位到当前步骤">◎ 定位当前</button>
          <button class="dock-btn" id="btn-fit" title="全图适配居中">⛶ 适配</button>
        </div>
      </div>
    `;

    // Keep graphKey independent of activeExpandedId so expanding/collapsing child actions NEVER shifts main nodes!
    const graphKey = `${run.id}:${nodes.length}:${isAutoTraceGraph}`;
    const runningNode = nodes.find((n) => n.status === 'running');
    const focusPos = runningNode ? positions.get(runningNode.id) : undefined;
    if (graphKey !== lastGraphKey) {
      lastGraphKey = graphKey;
      hasUserPanned = false;
      requestAnimationFrame(() => fitToView(layout.totalW, layout.totalH, focusPos));
    }
  }

  const selectedFactoryCard = isFactoryMode
    ? lastFactoryCards.find((c) => c.uid === selectedCardUid) || null
    : null;

  let inspectorHtml = '';
  if (isFactoryMode && selectedFactoryCard) {
    const fc = selectedFactoryCard;
    const isSameOwningConv =
      !owningConversationId || !fc.conversationId || fc.conversationId === owningConversationId;
    inspectorHtml = `
      <div class="inspector">
        <div class="inspector-left">
          <img src="${MASCOT_SPRITES[fc.botKey]}" alt="${fc.botKey}" style="width:30px;height:30px;object-fit:contain;flex-shrink:0;" />
          <div class="inspector-info">
            <div class="inspector-title">${escapeHtml(fc.title)}${
              fc.elapsedText ? ` · ${escapeHtml(fc.elapsedText)}` : ''
            }</div>
            <div class="inspector-sub ${fc.failed ? 'error' : ''}" title="${escapeHtml(
              `[${fc.sessionTitle}] ${fc.subtitle || fc.kindBadge}`
            )}">会话: ${escapeHtml(fc.sessionTitle)}${
              fc.subtitle ? ` · ${escapeHtml(fc.subtitle)}` : ''
            }</div>
          </div>
        </div>
        <div class="inspector-actions">
          ${
            factoryScope === 'all'
              ? `<button class="btn primary" id="btn-fcard-switch-conv" title="将当前看板切换到该会话">🎯 切到该会话</button>`
              : ''
          }
          <button class="btn" id="btn-fcard-open-graph" title="打开该会话的节点流程图">🔀 流程图</button>
          ${
            fc.filePath
              ? `<button class="btn" id="btn-fcard-open-file" data-open-path="${escapeHtml(
                  fc.filePath
                )}" title="在右侧面板打开关联文件">📄 打开文件</button>`
              : ''
          }
          <button class="btn" id="btn-fcard-copy-conv" title="复制会话名，按 ⌘K 粘贴回车即可切到左侧主聊天窗口">⌘K 定位主对话</button>
          ${
            canSendMessage && isSameOwningConv
              ? `<button class="btn" id="btn-fcard-ask">问 Agent</button>`
              : ''
          }
          <button class="btn-close" id="btn-close-inspector" title="关闭">✕</button>
        </div>
      </div>
    `;
  } else if (selectedNode) {
    const sem = getSemanticIcon(selectedNode);
    const dur = formatDuration(selectedNode.startedAt, selectedNode.finishedAt);
    const sub = selectedNode.error || selectedNode.summary || selectedNode.description || STATUS_LABELS[selectedNode.status] || '';
    inspectorHtml = `
      <div class="inspector">
        <div class="inspector-left">
          <span class="sem-icon ${sem.cls}">${sem.svg}</span>
          <div class="inspector-info">
            <div class="inspector-title">${escapeHtml(selectedNode.title)}${dur ? ` · ${dur}` : ''}</div>
            <div class="inspector-sub ${selectedNode.error ? 'error' : ''}" title="${escapeHtml(sub)}">${escapeHtml(sub)}</div>
          </div>
        </div>
        <div class="inspector-actions">
          ${
            isSkillMode && parsedSkillFlow
              ? `<button class="btn" id="btn-open-skill-md">📄 打开 SKILL.md</button>
                 ${
                   canSendMessage
                     ? `<button class="btn primary" id="btn-run-skill-step">▶ 从此步执行 Skill</button>`
                     : ''
                 }`
              : `${
                  canSendMessage
                    ? `<button class="btn primary" id="btn-rerun-step">↻ 重跑此步</button>
                       <button class="btn" id="btn-explain-step">问 Agent</button>`
                    : ''
                }
                ${
                  canUpdateContext
                    ? `<button class="btn" id="btn-attach-ctx">引用到对话</button>`
                    : ''
                }`
          }
          <button class="btn-close" id="btn-close-inspector" title="关闭">✕</button>
        </div>
      </div>
    `;
  }

  const clockSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
  const chevronSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;

  const displayTitle = run?.conversationTitle || run?.title || 'Workflow Live';

  const effectiveTheme = themeOverride || hostTheme;
  const shippedToday = snapshot.shippedTodayCount ?? doneCount;
  const searchSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;

  const spotBot = BOT_DEFS.find((b) => b.key === spotlightBotKey) || BOT_DEFS[0];
  const spotChips = BOT_DISPATCH_TEMPLATES[spotBot.key] || [];
  const spotlightHtml = spotlightOpen
    ? `
      <div class="spotlight-backdrop" id="spotlight-backdrop">
        <div class="spotlight-box">
          <div class="spotlight-head">
            <img src="${MASCOT_SPRITES[spotBot.key]}" alt="${spotBot.name}" />
            <div>
              <div>${escapeHtml(spotBot.name)} · ${escapeHtml(spotBot.role)}专员待命</div>
              <div style="font-size:11px;font-weight:500;color:var(--text-secondary);margin-top:1px;">点选快捷指令或输入新任务，小怪兽立刻开工</div>
            </div>
          </div>
          <div class="spotlight-chips">
            ${spotChips
              .map(
                (tpl) =>
                  `<button class="spotlight-chip" data-spot-tpl="${escapeHtml(tpl)}">${escapeHtml(tpl)}</button>`
              )
              .join('')}
          </div>
          <input class="spotlight-input" id="spotlight-input" type="text" placeholder="输入要派发给 ${escapeHtml(
            spotBot.name
          )} 的任务，按回车立即开工..." value="${escapeHtml(spotlightPrompt)}" />
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button class="btn" id="btn-cancel-spotlight">取消</button>
            <button class="btn primary" id="btn-send-spotlight">▶ 立即派发</button>
          </div>
        </div>
      </div>
    `
    : '';

  // Snapshot card rects BEFORE DOM replacement for smooth cross-column FLIP escort animations
  const prevCardSnapshots = captureCardRectsBeforeRender();

  // Save scroll positions before replacing innerHTML so live polling never jumps scrollbars
  const prevScrolls: Array<{ sel: string; top: number; left: number }> = [];
  document.querySelectorAll('.kanban-cards, .bots-list, .kanban-scroll').forEach((el, idx) => {
    prevScrolls.push({
      sel: `${el.className.split(' ')[0]}:${idx}`,
      top: (el as HTMLElement).scrollTop,
      left: (el as HTMLElement).scrollLeft,
    });
  });

  root.innerHTML = `
    <div class="app-root">
      ${
        isGlobalWide
          ? `<aside class="history-sidebar">${renderHistoryContent(run?.id ?? null)}</aside>`
          : ''
      }
      ${
        isSkillWide
          ? `<aside class="skill-sidebar">${renderSkillListInner()}</aside>`
          : ''
      }
      <div class="main-col">
        <div class="header">
          <div class="header-top">
            <div class="title-cluster">
              ${
                !isSkillMode
                  ? `
                  <button class="history-trigger ${historyOpen ? 'open' : ''}" id="btn-history-trigger" title="点击切换全局所有项目或指定会话">
                    ${clockSvg}
                    <span class="history-trigger-text">${escapeHtml(
                      isFactoryMode && factoryScope === 'all'
                        ? '🌐 全局所有项目 · 工厂总览'
                        : displayTitle
                    )}</span>
                    ${!isGlobalWide ? chevronSvg : ''}
                  </button>
                  ${
                    isFactoryMode && factoryScope === 'current'
                      ? `<button class="quick-global-btn" id="btn-quick-global" title="返回全局所有项目工厂总览">🌐 全览</button>`
                      : ''
                  }`
                  : ''
              }
              ${
                isFactoryMode
                  ? `
                  <div class="top-search-box">
                    <span class="top-search-icon">${searchSvg}</span>
                    <input class="top-search-input" id="factory-search-input" type="text" placeholder="搜索任务或会话..." value="${escapeHtml(
                      factoryQuery
                    )}" />
                  </div>`
                  : ''
              }
              <div class="mode-switch">
                <button class="mode-btn ${isFactoryMode ? 'active' : ''}" id="mode-factory">🏭 工厂看板</button>
                <button class="mode-btn ${appMode === 'live' ? 'active' : ''}" id="mode-live">🔀 流程图</button>
                <button class="mode-btn ${isSkillMode ? 'active' : ''}" id="mode-skills">🧩 Skills</button>
              </div>
            </div>
            <div class="header-actions">
              ${
                isFactoryMode
                  ? `<span class="shipped-today-pill">今日交付 <span class="shipped-today-num">${shippedToday}</span></span>`
                  : ''
              }
              ${
                appMode === 'live'
                  ? `
                  <div class="seg-control">
                    <button class="seg-btn ${viewMode === 'graph' ? 'active' : ''}" id="tab-graph">画布</button>
                    <button class="seg-btn ${viewMode === 'mini' ? 'active' : ''}" id="tab-mini">精简</button>
                    <button class="seg-btn ${viewMode === 'trace' ? 'active' : ''}" id="tab-trace">日志${
                      run?.traces?.length ? `<span class="seg-count">${run.traces.length}</span>` : ''
                    }</button>
                  </div>`
                  : ''
              }
              ${
                isSkillMode
                  ? `
                  ${
                    parsedSkillFlow
                      ? `<button class="btn" id="btn-skill-open-file" title="在侧边栏打开 SKILL.md">📄 源码</button>`
                      : ''
                  }
                  ${
                    parsedSkillFlow && canSendMessage
                      ? `<button class="btn primary" id="btn-skill-run-now" title="让 Agent 按这个 Skill 开始执行">▶ 执行</button>`
                      : ''
                  }`
                  : ''
              }
              <div class="theme-toggle-pill" title="切换亮色 / 暗色外观">
                <button class="theme-btn ${effectiveTheme === 'light' ? 'active' : ''}" id="btn-theme-light">☀</button>
                <button class="theme-btn ${effectiveTheme === 'dark' ? 'active' : ''}" id="btn-theme-dark">☾</button>
              </div>
              ${
                !isSkillMode
                  ? `
                  <div class="more-wrap">
                    <button class="circle-btn" id="btn-more-menu" title="更多操作">⋯</button>
                    ${
                      moreMenuOpen
                        ? `
                        <div class="more-menu">
                          ${
                            isFactoryMode
                              ? `<button class="menu-item" id="menu-scope-toggle">${
                                  factoryScope === 'all' ? '🎯 仅看当前会话' : '🌐 汇总全部活跃会话'
                                }</button>`
                              : ''
                          }
                          ${run ? '<button class="menu-item" id="menu-del-current">删除当前记录</button>' : ''}
                          <button class="menu-item danger" id="menu-clear-all">清空全部历史</button>
                        </div>`
                        : ''
                    }
                  </div>`
                  : ''
              }
            </div>
          </div>
          ${
            appMode === 'live' && run && totalCount > 0
              ? `
              <div class="sub-bar">
                <div class="progress-track">
                  <div class="progress-fill ${runStatus}" style="width: ${pct}%"></div>
                </div>
                <div class="sub-meta-row">
                  <span class="progress-stats">${doneCount}/${totalCount} 步 · ${pct}%${
                    totalElapsed ? ` · ${totalElapsed}` : ''
                  }${
                    run.conversationTitle && run.title && run.title !== run.conversationTitle
                      ? ` · ${escapeHtml(run.title.slice(0, 26))}`
                      : ''
                  }</span>
                </div>
              </div>`
              : ''
          }
        </div>
        ${
          isSkillMode
            ? `
            <div class="skill-bar">
              ${
                !isSkillWide
                  ? `
                  <div class="skill-bar-row">
                    <button class="skill-picker-btn ${skillPickerOpen ? 'open' : ''}" id="btn-skill-picker" title="点击搜索并切换已安装的 Skill">
                      <span class="sem-icon sm sem-violet" style="width:22px;height:22px;border-radius:6px;font-size:12px;">🧩</span>
                      <span class="skill-picker-name">${escapeHtml(
                        parsedSkillFlow?.skillName || '选择 Skill'
                      )}</span>
                      <span class="skill-picker-badge">切换 (${installedSkills.length}) ▾</span>
                    </button>
                  </div>`
                  : `<div style="font-size:14px;font-weight:700;color:var(--text-primary);">${escapeHtml(
                      parsedSkillFlow?.skillName || '选择左侧 Skill 查看流程图'
                    )}</div>`
              }
              ${
                parsedSkillFlow?.description
                  ? `<div class="skill-desc-line" title="${escapeHtml(parsedSkillFlow.description)}">${escapeHtml(
                      parsedSkillFlow.description
                    )}</div>`
                  : ''
              }
              ${!isSkillWide && skillPickerOpen ? renderSkillPopover() : ''}
            </div>`
            : ''
        }
        ${
          !isSkillMode && !(isFactoryMode && factoryScope === 'all') && replayRunId
            ? `
            <div class="replay-banner">
              <span>🕒 正在回放历史记录</span>
              <button class="replay-back-btn" id="btn-back-current">返回当前会话</button>
            </div>`
            : ''
        }
        ${
          !isSkillMode && !isGlobalWide && historyOpen
            ? `<div class="history-popover" id="history-popover">${renderHistoryContent(run?.id ?? null)}</div>`
            : ''
        }
        <div class="workspace" id="workspace">
          ${mainContent}
          ${appMode === 'live' ? renderSessionOrb(run?.id ?? null) : ''}
          ${toastText ? `<div class="wf-toast" id="wf-toast">${escapeHtml(toastText)}</div>` : ''}
          ${inspectorHtml}
          ${spotlightHtml}
        </div>
      </div>
    </div>
  `;

  // Restore scroll positions cleanly
  document.querySelectorAll('.kanban-cards, .bots-list, .kanban-scroll').forEach((el, idx) => {
    const key = `${el.className.split(' ')[0]}:${idx}`;
    const saved = prevScrolls.find((s) => s.sel === key);
    if (saved) {
      (el as HTMLElement).scrollTop = saved.top;
      (el as HTMLElement).scrollLeft = saved.left;
    }
  });

  if (appMode === 'live') {
    requestAnimationFrame(() => positionOrb());
  }
  bindEvents(nodes);
  playCardFlipAndSyncActors(prevCardSnapshots);
}

function bindEvents(nodes: WorkflowNode[]) {
  document.getElementById('mode-factory')?.addEventListener('click', () => {
    appMode = 'factory';
    skillPickerOpen = false;
    historyOpen = false;
    moreMenuOpen = false;
    selectedNodeId = null;
    selectedCardUid = null;
    expandedNodeId = null;
    render();
  });
  document.getElementById('mode-live')?.addEventListener('click', () => {
    appMode = 'live';
    skillPickerOpen = false;
    selectedNodeId = null;
    selectedCardUid = null;
    expandedNodeId = null;
    render();
  });
  document.getElementById('mode-skills')?.addEventListener('click', () => {
    appMode = 'skills';
    selectedNodeId = null;
    selectedCardUid = null;
    expandedNodeId = null;
    historyOpen = false;
    moreMenuOpen = false;
    render();
    if (!skillsLoaded) {
      loadInstalledSkills();
    }
  });

  // Theme override toggle
  document.getElementById('btn-theme-light')?.addEventListener('click', () => {
    themeOverride = 'light';
    applyManualOrHostTheme('light', true);
    render();
  });
  document.getElementById('btn-theme-dark')?.addEventListener('click', () => {
    themeOverride = 'dark';
    applyManualOrHostTheme('dark', true);
    render();
  });

  document.getElementById('menu-scope-toggle')?.addEventListener('click', () => {
    moreMenuOpen = false;
    saveFactoryScope(factoryScope === 'all' ? 'current' : 'all');
    render();
  });

  document.getElementById('btn-jump-all-active')?.addEventListener('click', () => {
    saveFactoryScope('all');
    replayRunId = null;
    selectedCardUid = null;
    render();
  });

  document.getElementById('btn-quick-global')?.addEventListener('click', () => {
    saveFactoryScope('all');
    replayRunId = null;
    selectedCardUid = null;
    selectedNodeId = null;
    render();
  });

  // Factory search input
  const facSearch = document.getElementById('factory-search-input') as HTMLInputElement | null;
  if (facSearch) {
    facSearch.addEventListener('input', (e) => {
      factoryQuery = (e.target as HTMLInputElement).value;
      const pos = (e.target as HTMLInputElement).selectionStart;
      render();
      const next = document.getElementById('factory-search-input') as HTMLInputElement | null;
      if (next) {
        next.focus();
        if (pos !== null) next.setSelectionRange(pos, pos);
      }
    });
  }

  // Bot filter clicks
  document.querySelectorAll('[data-bot-filter]').forEach((el) => {
    el.addEventListener('click', () => {
      const key = (el as HTMLElement).dataset.botFilter || null;
      filterBotKey = filterBotKey === key ? null : key;
      render();
    });
  });

  const switchToCardConversation = async (
    convId: string | null,
    runId: string | null,
    sessionTitle: string,
    targetMode: 'factory' | 'live' = 'factory',
    focusNodeId: string | null = null
  ) => {
    if (convId) {
      boundConversationId = convId;
      replayRunId = null;
    } else if (runId) {
      if (runId.startsWith('conv:')) {
        boundConversationId = runId.slice(5);
        replayRunId = null;
      } else {
        replayRunId = runId;
      }
    }
    saveFactoryScope('current');
    appMode = targetMode;
    selectedCardUid = null;
    selectedNodeId = focusNodeId;
    hasUserPanned = false;
    const copied = sessionTitle ? await copyTextSafe(sessionTitle) : false;
    showToast(
      copied
        ? `已切换到「${sessionTitle}」· 已复制会话名，按 ⌘K 粘贴回车可切左侧主对话`
        : `已切换到会话「${sessionTitle || '目标会话'}」`
    );
    await pollState();
  };

  // Direct 1-click switch via the session pill on top-right of each Factory card
  document.querySelectorAll('[data-jump-conv], [data-jump-run]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const el = btn as HTMLElement;
      const convId = el.dataset.jumpConv || null;
      const runId = el.dataset.jumpRun || null;
      const sTitle = el.dataset.jumpTitle || '';
      switchToCardConversation(convId, runId, sTitle, 'factory');
    });
  });

  // Factory card clicks (single-click: toggle inline child actions + bottom inspector; double-click in global view: switch to session)
  document.querySelectorAll('.f-card').forEach((el) => {
    el.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement).closest('.mini-child-row.clickable, .f-card-session')) return;
      const uid = (el as HTMLElement).dataset.fcardUid || null;
      const nid = (el as HTMLElement).dataset.fcardNode || null;
      const rid = (el as HTMLElement).dataset.fcardRun || null;
      expandedNodeId = expandedNodeId === uid ? null : uid;
      selectedCardUid = selectedCardUid === uid ? null : uid;
      selectedNodeId = selectedCardUid ? nid : null;
      if (rid && snapshot.activeRun?.id !== rid && factoryScope !== 'all') {
        if (rid.startsWith('conv:')) {
          boundConversationId = rid.slice(5);
          replayRunId = null;
        } else {
          replayRunId = rid;
        }
        pollState();
      } else {
        render();
      }
    });

    el.addEventListener('dblclick', (ev) => {
      if ((ev.target as HTMLElement).closest('.mini-child-row.clickable, .f-card-session')) return;
      if (factoryScope !== 'all') return;
      const h = el as HTMLElement;
      const convId = h.dataset.fcardConv || null;
      const runId = h.dataset.fcardRun || null;
      const sTitle = h.dataset.fcardSession || '';
      switchToCardConversation(convId, runId, sTitle, 'factory');
    });
  });

  // Factory card bottom inspector actions
  const activeFactoryCard =
    appMode === 'factory' ? lastFactoryCards.find((c) => c.uid === selectedCardUid) || null : null;
  if (activeFactoryCard) {
    document.getElementById('btn-fcard-switch-conv')?.addEventListener('click', () => {
      switchToCardConversation(
        activeFactoryCard.conversationId,
        activeFactoryCard.runId,
        activeFactoryCard.sessionTitle,
        'factory'
      );
    });
    document.getElementById('btn-fcard-open-graph')?.addEventListener('click', () => {
      switchToCardConversation(
        activeFactoryCard.conversationId,
        activeFactoryCard.runId,
        activeFactoryCard.sessionTitle,
        'live',
        activeFactoryCard.nodeId
      );
    });
    document.getElementById('btn-fcard-open-file')?.addEventListener('click', async () => {
      if (!activeFactoryCard.filePath) return;
      try {
        await (app as any).request(
          {
            method: 'com.google.antigravity/toggle-aux-pane',
            params: { tabType: 'fileView', uri: `file://${activeFactoryCard.filePath}` },
          },
          { parse: (x: any) => x }
        );
      } catch {
        showToast('当前全屏视图不支持侧栏预览文件，可在会话侧边栏中打开');
      }
    });
    document.getElementById('btn-fcard-copy-conv')?.addEventListener('click', async () => {
      const ok = await copyTextSafe(activeFactoryCard.sessionTitle);
      showToast(
        ok
          ? `已复制「${activeFactoryCard.sessionTitle}」，按 ⌘K 粘贴回车即可切到左侧主对话`
          : `会话名：${activeFactoryCard.sessionTitle}（可按 ⌘K 搜索切换）`
      );
    });
    document.getElementById('btn-fcard-ask')?.addEventListener('click', async () => {
      if (!canSendMessage) return;
      await app.sendMessage({
        role: 'user',
        content: [
          {
            type: 'text',
            text: `请简要说明步骤「${activeFactoryCard.title}」的当前进度、产出或报错原因。`,
          },
        ],
      });
    });
  }

  // Spotlight "+ New Task" modal
  document.getElementById('btn-open-spotlight')?.addEventListener('click', () => {
    spotlightBotKey = 'chief';
    spotlightOpen = true;
    render();
    (document.getElementById('spotlight-input') as HTMLInputElement | null)?.focus();
  });
  document.querySelectorAll('[data-spot-tpl]').forEach((chip) => {
    chip.addEventListener('click', () => {
      spotlightPrompt = (chip as HTMLElement).dataset.spotTpl || '';
      const inp = document.getElementById('spotlight-input') as HTMLInputElement | null;
      if (inp) {
        inp.value = spotlightPrompt;
        inp.focus();
      }
    });
  });
  document.getElementById('btn-factory-demo')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    toggleFactoryDemo();
  });
  bindSeatDragAndHoverEvents();
  document.getElementById('btn-cancel-spotlight')?.addEventListener('click', () => {
    spotlightOpen = false;
    render();
  });
  document.getElementById('spotlight-backdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      spotlightOpen = false;
      render();
    }
  });
  const submitSpotlight = async () => {
    const val = spotlightPrompt.trim();
    if (!val || !canSendMessage) return;
    spotlightPrompt = '';
    spotlightOpen = false;
    saveFactoryScope('current');
    render();
    await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text: val }],
    });
  };
  const spotInput = document.getElementById('spotlight-input') as HTMLInputElement | null;
  if (spotInput) {
    spotInput.addEventListener('input', (e) => {
      spotlightPrompt = (e.target as HTMLInputElement).value;
    });
    spotInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitSpotlight();
      } else if (e.key === 'Escape') {
        spotlightOpen = false;
        render();
      }
    });
  }
  document.getElementById('btn-send-spotlight')?.addEventListener('click', submitSpotlight);
  document.getElementById('tab-graph')?.addEventListener('click', () => {
    viewMode = 'graph';
    userPickedView = true;
    render();
  });
  document.getElementById('tab-mini')?.addEventListener('click', () => {
    viewMode = 'mini';
    userPickedView = true;
    render();
  });
  document.getElementById('tab-trace')?.addEventListener('click', () => {
    viewMode = 'trace';
    userPickedView = true;
    render();
  });

  document.getElementById('btn-history-trigger')?.addEventListener('click', (e) => {
    e.stopPropagation();
    // Only skip popover when the persistent left history sidebar is actually visible (live mode on >=860px)
    if (appMode === 'live' && window.innerWidth >= 860) return;
    historyOpen = !historyOpen;
    moreMenuOpen = false;
    render();
    if (historyOpen) {
      (document.getElementById('history-search-input') as HTMLInputElement | null)?.focus();
    }
  });

  document.getElementById('btn-more-menu')?.addEventListener('click', (e) => {
    e.stopPropagation();
    moreMenuOpen = !moreMenuOpen;
    historyOpen = false;
    render();
  });

  document.getElementById('menu-del-current')?.addEventListener('click', async () => {
    moreMenuOpen = false;
    const id = snapshot.activeRun?.id;
    if (!id) return;
    if (replayRunId === id) replayRunId = null;
    await app.callServerTool({ name: 'flow_clear', arguments: { runId: id } });
    await pollState();
  });

  document.getElementById('menu-clear-all')?.addEventListener('click', async () => {
    moreMenuOpen = false;
    replayRunId = null;
    selectedNodeId = null;
    await app.callServerTool({ name: 'flow_clear', arguments: {} });
    await pollState();
  });

  document.getElementById('btn-clear-all-history')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    historyOpen = false;
    replayRunId = null;
    selectedNodeId = null;
    await app.callServerTool({ name: 'flow_clear', arguments: {} });
    await pollState();
  });

  document.getElementById('btn-back-current')?.addEventListener('click', () => {
    replayRunId = null;
    selectedNodeId = null;
    hasUserPanned = false;
    pollState();
  });

  document.getElementById('btn-switch-bg')?.addEventListener('click', (e) => {
    const id = (e.currentTarget as HTMLElement).dataset.runId;
    if (id) {
      replayRunId = id;
      selectedNodeId = null;
      hasUserPanned = false;
      pollState();
    }
  });

  // History search & selection
  const searchInput = document.getElementById('history-search-input') as HTMLInputElement | null;
  if (searchInput) {
    searchInput.addEventListener('click', (e) => e.stopPropagation());
    searchInput.addEventListener('input', (e) => {
      historyQuery = (e.target as HTMLInputElement).value;
      const pos = (e.target as HTMLInputElement).selectionStart;
      render();
      const nextInput = document.getElementById('history-search-input') as HTMLInputElement | null;
      if (nextInput) {
        nextInput.focus();
        if (pos !== null) nextInput.setSelectionRange(pos, pos);
      }
    });
  }

  document.querySelectorAll('[data-proj-filter]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      historyProjectFilter = (btn as HTMLElement).dataset.projFilter || 'all';
      render();
    });
  });

  document.getElementById('btn-select-all-projects')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    saveFactoryScope('all');
    replayRunId = null;
    historyOpen = false;
    selectedNodeId = null;
    render();
  });

  document.querySelectorAll('.history-item[data-history-id]').forEach((el) => {
    el.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement).closest('.history-del-btn')) return;
      ev.stopPropagation();
      const id = (el as HTMLElement).dataset.historyId || null;
      const convId = (el as HTMLElement).dataset.historyConv || null;
      if (!id) return;
      saveFactoryScope('current');
      if (id.startsWith('conv:') && convId) {
        boundConversationId = convId;
        replayRunId = null;
      } else if (convId) {
        boundConversationId = convId;
        const latestOfBound = snapshot.runs.find((r) => r.conversationId === convId);
        replayRunId = latestOfBound && latestOfBound.id === id ? null : id;
      } else {
        replayRunId = id;
      }
      historyOpen = false;
      selectedNodeId = null;
      hasUserPanned = false;
      pollState();
    });
  });

  document.querySelectorAll('.history-del-btn').forEach((btn) => {
    btn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const id = (btn as HTMLElement).dataset.delId;
      if (!id) return;
      if (replayRunId === id) replayRunId = null;
      await app.callServerTool({ name: 'flow_clear', arguments: { runId: id } });
      await pollState();
    });
  });

  // Expand/collapse child action branch on node chip click
  document.querySelectorAll('.action-count-chip').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const id = (btn as HTMLElement).dataset.expandNode || null;
      if (!id) return;
      if (expandedNodeId === id) {
        expandedNodeId = null;
        userCollapsedExpanded = true;
      } else {
        expandedNodeId = id;
        userCollapsedExpanded = false;
      }
      render();
    });
  });

  // Clicking a child action card with a filePath opens the file in Antigravity aux pane
  document.querySelectorAll('.child-card.clickable, .mini-child-row.clickable').forEach((el) => {
    el.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const filePath = (el as HTMLElement).dataset.filePath;
      if (!filePath) return;
      try {
        await (app as any).request(
          {
            method: 'com.google.antigravity/toggle-aux-pane',
            params: { tabType: 'fileView', uri: `file://${filePath}` },
          },
          { parse: (x: any) => x }
        );
      } catch {
        // Ignore if host surface doesn't support toggle-aux-pane
      }
    });
  });

  // Node clicks
  document.querySelectorAll('.node-card, .mini-card').forEach((el) => {
    el.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement).closest('.action-count-chip')) return;
      ev.stopPropagation();
      const id = (el as HTMLElement).dataset.nodeId || null;
      selectedNodeId = selectedNodeId === id ? null : id;
      if (selectedNodeId) {
        expandedNodeId = selectedNodeId;
        userCollapsedExpanded = false;
      }
      render();
    });
  });

  document.getElementById('btn-close-inspector')?.addEventListener('click', () => {
    selectedNodeId = null;
    selectedCardUid = null;
    render();
  });

  // Inspector actions
  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  if (selectedNode) {
    document.getElementById('btn-rerun-step')?.addEventListener('click', async () => {
      if (!canSendMessage) return;
      await app.sendMessage({
        role: 'user',
        content: [
          {
            type: 'text',
            text: `请重新执行步骤「${selectedNode.title}」(nodeId: ${selectedNode.id})，并在完成后更新流程图状态。`,
          },
        ],
      });
    });
    document.getElementById('btn-explain-step')?.addEventListener('click', async () => {
      if (!canSendMessage) return;
      await app.sendMessage({
        role: 'user',
        content: [
          {
            type: 'text',
            text: `请简要说明步骤「${selectedNode.title}」的当前进度、产出或报错原因。`,
          },
        ],
      });
    });
    document.getElementById('btn-attach-ctx')?.addEventListener('click', async () => {
      if (!canUpdateContext) return;
      await app.updateModelContext({
        content: [
          {
            type: 'text',
            text: `Selected workflow node: ${selectedNode.title} (id=${selectedNode.id}, status=${selectedNode.status})${
              selectedNode.summary ? `\nSummary: ${selectedNode.summary}` : ''
            }${selectedNode.error ? `\nError: ${selectedNode.error}` : ''}`,
            _meta: {
              'com.google.antigravity/ui': {
                label: `步骤: ${selectedNode.title}`,
              },
            },
          } as any,
        ],
      });
    });
  }

  // Skills picker & actions
  document.getElementById('btn-skill-picker')?.addEventListener('click', (e) => {
    e.stopPropagation();
    skillPickerOpen = !skillPickerOpen;
    render();
    if (skillPickerOpen) {
      (document.getElementById('skill-search-input') as HTMLInputElement | null)?.focus();
    }
  });

  const skillSearchEl = document.getElementById('skill-search-input') as HTMLInputElement | null;
  if (skillSearchEl) {
    skillSearchEl.addEventListener('click', (e) => e.stopPropagation());
    skillSearchEl.addEventListener('input', (e) => {
      skillQuery = (e.target as HTMLInputElement).value;
      const pos = (e.target as HTMLInputElement).selectionStart;
      render();
      const next = document.getElementById('skill-search-input') as HTMLInputElement | null;
      if (next) {
        next.focus();
        if (pos !== null) next.setSelectionRange(pos, pos);
      }
    });
  }

  document.querySelectorAll('.skill-filter-chip').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      skillSourceFilter = ((btn as HTMLElement).dataset.skillFilter as any) || 'all';
      render();
    });
  });

  document.querySelectorAll('.skill-item').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const fp = (el as HTMLElement).dataset.skillPath;
      if (fp) selectSkill(fp);
    });
  });

  const openSkillMd = async () => {
    if (!parsedSkillFlow?.filePath) return;
    try {
      await (app as any).request(
        {
          method: 'com.google.antigravity/toggle-aux-pane',
          params: { tabType: 'fileView', uri: `file://${parsedSkillFlow.filePath}` },
        },
        { parse: (x: any) => x }
      );
    } catch {
      // ignore
    }
  };
  document.getElementById('btn-skill-open-file')?.addEventListener('click', openSkillMd);
  document.getElementById('btn-open-skill-md')?.addEventListener('click', openSkillMd);

  document.getElementById('btn-skill-run-now')?.addEventListener('click', async () => {
    if (!parsedSkillFlow || !canSendMessage) return;
    appMode = 'live';
    viewMode = 'graph';
    render();
    await app.sendMessage({
      role: 'user',
      content: [
        {
          type: 'text',
          text: `请阅读并按 Skill「${parsedSkillFlow.skillName}」(${parsedSkillFlow.filePath}) 的流程开始执行，并实时更新 Workflow Live 流程图。`,
        },
      ],
    });
  });

  document.getElementById('btn-run-skill-step')?.addEventListener('click', async () => {
    if (!parsedSkillFlow || !selectedNode || !canSendMessage) return;
    appMode = 'live';
    viewMode = 'graph';
    render();
    await app.sendMessage({
      role: 'user',
      content: [
        {
          type: 'text',
          text: `请阅读 Skill「${parsedSkillFlow.skillName}」(${parsedSkillFlow.filePath})，重点从步骤「${selectedNode.title}」开始执行，并实时更新 Workflow Live 流程图。`,
        },
      ],
    });
  });

  // Isolate wheel & pointer events on floating overlays so scrolling them NEVER pans or zooms the canvas
  document
    .querySelectorAll('.history-popover, .skill-popover, .skill-sidebar, .history-sidebar, .orb-dock, .more-menu, .inspector, .floating-dock')
    .forEach((el) => {
      el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
      el.addEventListener('mousedown', (e) => e.stopPropagation());
    });

  // Pan & Zoom
  const wrap = document.getElementById('canvas-wrap');
  if (wrap) {
    wrap.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).closest('.node-card, .child-card, .floating-dock, .orb-dock')) return;
      isDragging = true;
      hasUserPanned = true;
      dragStartX = e.clientX - panX;
      dragStartY = e.clientY - panY;
    });
    window.onmousemove = (e) => {
      if (!isDragging) return;
      panX = e.clientX - dragStartX;
      panY = e.clientY - dragStartY;
      applyTransform();
    };
    window.onmouseup = () => {
      isDragging = false;
    };
    wrap.addEventListener(
      'wheel',
      (e) => {
        if ((e.target as HTMLElement).closest('.history-popover, .orb-dock, .more-menu, .inspector')) return;
        e.preventDefault();
        hasUserPanned = true;
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        scale = Math.min(2, Math.max(0.35, scale * factor));
        applyTransform();
      },
      { passive: false }
    );
  }

  document.getElementById('btn-zoom-in')?.addEventListener('click', () => {
    hasUserPanned = true;
    scale = Math.min(2, scale * 1.15);
    applyTransform();
  });
  document.getElementById('btn-zoom-out')?.addEventListener('click', () => {
    hasUserPanned = true;
    scale = Math.max(0.35, scale / 1.15);
    applyTransform();
  });
  document.getElementById('btn-fit')?.addEventListener('click', () => {
    hasUserPanned = false;
    fitToView(lastLayout.totalW, lastLayout.totalH);
  });
  document.getElementById('btn-focus-running')?.addEventListener('click', () => {
    hasUserPanned = true;
    const running = nodes.find((n) => n.status === 'running') || nodes[nodes.length - 1];
    if (running) focusNode(lastLayout.positions.get(running.id));
  });

  // 4-edge magnetic draggable session bubble dock events
  const orbEl = document.getElementById('session-orb');
  const orbHandle = document.getElementById('orb-handle');
  const wsEl = document.getElementById('workspace');
  if (orbEl && orbHandle && wsEl) {
    orbHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      orbDragging = true;
      orbMoved = false;
      orbStartClientX = e.clientX;
      orbStartClientY = e.clientY;
      orbStartLeft = orbPosX;
      orbStartTop = orbPosY;
      orbEl.classList.remove('snapping');
      orbHandle.setPointerCapture(e.pointerId);
    });

    orbHandle.addEventListener('pointermove', (e) => {
      if (!orbDragging) return;
      const dx = e.clientX - orbStartClientX;
      const dy = e.clientY - orbStartClientY;
      if (!orbMoved && Math.hypot(dx, dy) > 4) {
        orbMoved = true;
        orbEl.classList.add('dragging');
      }
      if (!orbMoved) return;
      const rect = wsEl.getBoundingClientRect();
      const elRect = orbEl.getBoundingClientRect();
      const nx = Math.min(rect.width - elRect.width - 6, Math.max(6, orbStartLeft + dx));
      const ny = Math.min(rect.height - elRect.height - 6, Math.max(6, orbStartTop + dy));
      orbPosX = nx;
      orbPosY = ny;
      orbEl.style.left = `${nx}px`;
      orbEl.style.top = `${ny}px`;
    });

    const finishDrag = () => {
      if (!orbDragging) return;
      orbDragging = false;
      orbEl.classList.remove('dragging');
      if (!orbMoved) return;
      const rect = wsEl.getBoundingClientRect();
      const elRect = orbEl.getBoundingClientRect();
      const cx = orbPosX + elRect.width / 2;
      const cy = orbPosY + elRect.height / 2;
      const dLeft = cx;
      const dRight = rect.width - cx;
      const dTop = cy;
      const dBottom = rect.height - cy;
      const minD = Math.min(dLeft, dRight, dTop, dBottom);

      if (minD === dRight) {
        orbDock = 'right';
        orbRatio = Math.min(0.88, Math.max(0.12, cy / Math.max(rect.height, 1)));
      } else if (minD === dLeft) {
        orbDock = 'left';
        orbRatio = Math.min(0.88, Math.max(0.12, cy / Math.max(rect.height, 1)));
      } else if (minD === dTop) {
        orbDock = 'top';
        orbRatio = Math.min(0.88, Math.max(0.12, cx / Math.max(rect.width, 1)));
      } else {
        orbDock = 'bottom';
        orbRatio = Math.min(0.88, Math.max(0.12, cx / Math.max(rect.width, 1)));
      }

      orbEl.classList.remove('dock-left', 'dock-right', 'dock-top', 'dock-bottom');
      orbEl.classList.add(`dock-${orbDock}`, 'snapping');
      requestAnimationFrame(() => positionOrb());
    };

    orbHandle.addEventListener('pointerup', finishDrag);
    orbHandle.addEventListener('pointercancel', finishDrag);
  }

  document.querySelectorAll('.session-bubble').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const runId = (el as HTMLElement).dataset.orbRunId || null;
      const convId = (el as HTMLElement).dataset.orbConvId || null;
      if (convId) {
        boundConversationId = convId;
        replayRunId = null;
      } else if (runId) {
        replayRunId = runId;
      }
      selectedNodeId = null;
      hasUserPanned = false;
      pollState();
    });
  });

  // Close popovers on outside click
  window.onclick = (e) => {
    const t = e.target as HTMLElement;
    let changed = false;
    if (historyOpen && !t.closest('#history-popover, #btn-history-trigger')) {
      historyOpen = false;
      changed = true;
    }
    if (moreMenuOpen && !t.closest('.more-wrap')) {
      moreMenuOpen = false;
      changed = true;
    }
    if (orbOpen && !t.closest('#session-orb')) {
      orbOpen = false;
      changed = true;
    }
    if (skillPickerOpen && !t.closest('#skill-popover, #btn-skill-picker')) {
      skillPickerOpen = false;
      changed = true;
    }
    if (changed) render();
  };
}

function applySnapshot(data: any, bindFromTool = false) {
  if (!data || typeof data !== 'object') return;
  snapshot = {
    activeRunId: data.activeRunId ?? null,
    activeRun: data.activeRun ?? null,
    boundConversationId: data.boundConversationId ?? null,
    lastUserConversationId: data.lastUserConversationId ?? null,
    shippedTodayCount: data.shippedTodayCount ?? 0,
    factoryRuns: Array.isArray(data.factoryRuns) ? data.factoryRuns : [],
    runs: Array.isArray(data.runs) ? data.runs : [],
    serverTime: data.serverTime,
  };
  if (!owningConversationId && snapshot.boundConversationId) {
    owningConversationId = snapshot.boundConversationId;
  }
  if (bindFromTool && snapshot.boundConversationId) {
    owningConversationId = snapshot.boundConversationId;
    boundConversationId = snapshot.boundConversationId;
    replayRunId = null;
  } else if (!boundConversationId && snapshot.boundConversationId) {
    boundConversationId = snapshot.boundConversationId;
  }
  if (!userPickedView) {
    viewMode = window.innerWidth < 390 ? 'mini' : 'graph';
  }
  // Never re-render (which resets scroll/focus) while browsing Skills, typing in search/spotlight, or an open popover!
  const activeTag = document.activeElement?.id || '';
  if (
    !bindFromTool &&
    (appMode === 'skills' ||
      skillPickerOpen ||
      historyOpen ||
      moreMenuOpen ||
      spotlightOpen ||
      activeTag === 'factory-search-input')
  ) {
    return;
  }
  render();
}

let polling = false;
async function pollState() {
  if (polling) return;
  polling = true;
  try {
    const args: Record<string, string> = {};
    if (replayRunId) {
      args.runId = replayRunId;
    } else if (boundConversationId) {
      args.conversationId = boundConversationId;
    }
    const res = await app.callServerTool({
      name: 'flow_get_state',
      arguments: args,
    });
    if (res?.structuredContent) {
      applySnapshot(res.structuredContent, false);
    }
  } catch {
    // Ignore transient polling errors
  } finally {
    polling = false;
  }
}

function scheduleNextPoll() {
  const isRunning =
    snapshot.activeRun?.status === 'running' ||
    (snapshot.runs || []).some((r) => r.status === 'running');
  setTimeout(async () => {
    await pollState();
    scheduleNextPoll();
  }, isRunning ? 1000 : 2800);
}

app.ontoolinput = () => {};

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    applySnapshot(result.structuredContent, true);
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) {
    hostTheme = ctx.theme === 'dark' ? 'dark' : 'light';
    if (!themeOverride) applyManualOrHostTheme(hostTheme, false);
  }
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

window.addEventListener('resize', () => {
  positionOrb();
  if (!userPickedView) {
    const next = window.innerWidth < 390 ? 'mini' : 'graph';
    if (next !== viewMode) {
      viewMode = next;
      render();
    }
  }
});

async function init() {
  try {
    await app.connect();
    const ctx = app.getHostContext();
    if (ctx?.theme) {
      hostTheme = ctx.theme === 'dark' ? 'dark' : 'light';
      applyDocumentTheme(ctx.theme);
    }
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

    const caps = app.getHostCapabilities();
    canSendMessage = Boolean((caps as any)?.message);
    canUpdateContext = Boolean((caps as any)?.updateModelContext);

    render();
    await pollState();
    scheduleNextPoll();
  } catch (err) {
    const root = document.getElementById('app');
    if (root) {
      root.innerHTML = `<div class="empty-state"><div class="empty-title">Workflow Live 初始化失败</div><div class="empty-desc">${escapeHtml(
        String(err)
      )}</div></div>`;
    }
  }
}

// ============================================================================
// Interactive 3D Plush Actor Stage Engine (Spring Leaps, FLIP Escort, Poke & Drag)
// ============================================================================

interface CardRectSnapshot {
  col: string;
  bot: BotDef['key'];
  rect: DOMRect;
}

interface PlushActorState {
  key: BotDef['key'];
  el: HTMLDivElement;
  innerEl: HTMLDivElement;
  bubbleEl: HTMLDivElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  leapDist: number;
  visible: boolean;
  onBoard: boolean;
  returningUntil: number;
  escortUid: string | null;
  escortUntil: number;
  cardUid: string | null;
  cardTitle: string;
  pokeCount: number;
  happyUntil: number;
  bubbleText: string;
  bubbleUntil: number;
  hovered: boolean;
  nextParticleAt: number;
}

let actorStageEl: HTMLDivElement | null = null;
const plushActors = new Map<BotDef['key'], PlushActorState>();
let actorRafId: number | null = null;
let draggingBotKey: BotDef['key'] | null = null;
let dragMoved = false;
let dragPointerStartX = 0;
let dragPointerStartY = 0;
let pointerClientX = -999;
let pointerClientY = -999;
let suppressNextFilterClick = false;

const ROLE_PARTICLES: Record<BotDef['key'], string[]> = {
  chief: ['👑', '✦', '✨'],
  rivet: ['</>', '✦', '✨', '{ }'],
  brick: ['✦', '⚡', '🔨'],
  stack: ['🔩', '✦', '⚙️'],
  volt: ['⚡', '💡', '✦'],
  lens: ['📸', '✨', '✦'],
  poke: ['💥', '⛑️', '✦'],
  dock: ['📦', '🎉', '💚'],
};

function ensureActorStage(): HTMLDivElement {
  if (actorStageEl) return actorStageEl;
  const stage = document.createElement('div');
  stage.id = 'actor-stage';
  stage.className = 'stage-hidden';
  document.body.appendChild(stage);
  actorStageEl = stage;

  BOT_DEFS.forEach((b, idx) => {
    const el = document.createElement('div');
    el.className = 'plush-actor';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';

    const bubbleEl = document.createElement('div');
    bubbleEl.className = 'plush-bubble';

    const innerEl = document.createElement('div');
    innerEl.className = `plush-actor-inner choreo-${b.key}`;
    innerEl.innerHTML = `<img class="plush-actor-sprite" src="${MASCOT_SPRITES[b.key]}" alt="${b.name}" draggable="false" />`;

    const moodEl = document.createElement('span');
    moodEl.className = 'plush-mood-tag';
    moodEl.textContent = '^ ◡ ^';

    el.appendChild(bubbleEl);
    el.appendChild(innerEl);
    el.appendChild(moodEl);
    stage.appendChild(el);

    const st: PlushActorState = {
      key: b.key,
      el,
      innerEl,
      bubbleEl,
      x: 52,
      y: 120 + idx * 54,
      vx: 0,
      vy: 0,
      startX: 52,
      startY: 120 + idx * 54,
      targetX: 52,
      targetY: 120 + idx * 54,
      leapDist: 0,
      visible: false,
      onBoard: false,
      returningUntil: 0,
      escortUid: null,
      escortUntil: 0,
      cardUid: null,
      cardTitle: '',
      pokeCount: 0,
      happyUntil: 0,
      bubbleText: '',
      bubbleUntil: 0,
      hovered: false,
      nextParticleAt: Date.now() + 800 + idx * 280,
    };
    plushActors.set(b.key, st);

    el.addEventListener('pointerenter', () => {
      st.hovered = true;
      const line = st.cardTitle
        ? BOT_WORK_LINES[b.key](st.cardTitle.slice(0, 22))
        : `${b.name} (${b.role}) · 点我互动 / 拖我派活！`;
      setActorBubble(b.key, line, 2600);
      wakeActorLoop();
    });

    el.addEventListener('pointerleave', () => {
      st.hovered = false;
      wakeActorLoop();
    });

    el.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      beginBotPointerInteraction(b.key, ev.clientX, ev.clientY, false);
    });
  });

  window.addEventListener(
    'pointermove',
    (ev) => {
      pointerClientX = ev.clientX;
      pointerClientY = ev.clientY;
      if (!draggingBotKey) return;
      const st = plushActors.get(draggingBotKey);
      if (!st) return;
      const dx = ev.clientX - dragPointerStartX;
      const dy = ev.clientY - dragPointerStartY;
      if (!dragMoved && Math.hypot(dx, dy) > 6) {
        dragMoved = true;
        st.el.classList.add('dragging');
        setActorBubble(
          draggingBotKey,
          canSendMessage
            ? '松手丢到看板给我派专职任务，或丢到卡片上巡检！'
            : '松手丢到任意卡片上让我帮你盯紧它！',
          4000
        );
      }
      if (dragMoved) {
        st.targetX = ev.clientX;
        st.targetY = ev.clientY;
        updateDragDropHighlights(ev.clientX, ev.clientY);
        wakeActorLoop();
      }
    },
    { passive: true }
  );

  window.addEventListener('pointerup', (ev) => {
    if (!draggingBotKey) return;
    const key = draggingBotKey;
    const wasDragged = dragMoved;
    draggingBotKey = null;
    dragMoved = false;
    clearDragDropHighlights();
    const st = plushActors.get(key);
    if (st) st.el.classList.remove('dragging');

    if (!wasDragged) {
      pokeBotActor(key);
    } else {
      suppressNextFilterClick = true;
      setTimeout(() => {
        suppressNextFilterClick = false;
      }, 120);
      handleBotDropAt(key, ev.clientX, ev.clientY);
    }
    wakeActorLoop();
  });

  return stage;
}

function setActorBubble(key: BotDef['key'], text: string, durationMs = 2400) {
  const st = plushActors.get(key);
  if (!st) return;
  st.bubbleText = text;
  st.bubbleUntil = Date.now() + durationMs;
  st.bubbleEl.textContent = text;
  st.bubbleEl.classList.add('visible');
}

function spawnParticles(x: number, y: number, symbols: string[], count = 6, spread = 46) {
  const stage = ensureActorStage();
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = 'fx-particle';
    p.textContent = symbols[i % symbols.length];
    p.style.left = `${x + (Math.random() - 0.5) * 16}px`;
    p.style.top = `${y + (Math.random() - 0.5) * 12}px`;
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
    const dist = 22 + Math.random() * spread;
    p.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
    p.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist - 14)}px`);
    p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 70)}deg`);
    stage.appendChild(p);
    setTimeout(() => p.remove(), 920);
  }
}

function triggerJellySquish(st: PlushActorState) {
  st.innerEl.classList.remove('squishing');
  void st.innerEl.offsetWidth;
  st.innerEl.classList.add('squishing');
  setTimeout(() => st.innerEl.classList.remove('squishing'), 500);
}

function pokeBotActor(key: BotDef['key']) {
  const st = plushActors.get(key);
  if (!st) return;
  if (!st.onBoard) {
    const seatRect = getSeatRect(key);
    if (seatRect) {
      st.x = seatRect.left + seatRect.width / 2;
      st.y = seatRect.top + seatRect.height / 2;
      st.targetX = st.x;
      st.targetY = st.y;
    }
    st.returningUntil = Date.now() + 2400;
    st.visible = true;
  }
  st.pokeCount += 1;
  st.happyUntil = Date.now() + 2200;
  triggerJellySquish(st);
  spawnParticles(st.x, st.y - 12, ['💛', '✨', '⭐', '🎵', '✦'], 6, 44);
  const lines = BOT_POKE_LINES[key] || ['嗷呜~ 收到鼓励！✨'];
  const line = lines[(st.pokeCount - 1) % lines.length];
  setActorBubble(key, line, 2400);
  wakeActorLoop();

  if (st.cardUid) {
    selectedCardUid = st.cardUid;
    expandedNodeId = st.cardUid;
    render();
  }
}

function beginBotPointerInteraction(
  key: BotDef['key'],
  clientX: number,
  clientY: number,
  fromSeat: boolean
) {
  ensureActorStage();
  const st = plushActors.get(key);
  if (!st) return;
  draggingBotKey = key;
  dragMoved = false;
  dragPointerStartX = clientX;
  dragPointerStartY = clientY;
  if (fromSeat && !st.onBoard) {
    const seatRect = getSeatRect(key);
    if (seatRect) {
      st.x = seatRect.left + seatRect.width / 2;
      st.y = seatRect.top + seatRect.height / 2;
      st.targetX = st.x;
      st.targetY = st.y;
    }
  }
  wakeActorLoop();
}

function clearDragDropHighlights() {
  document
    .querySelectorAll('.f-card.drop-hover, .new-task-card.drop-hover, .kanban-col.drop-hover')
    .forEach((el) => el.classList.remove('drop-hover'));
}

function updateDragDropHighlights(cx: number, cy: number) {
  clearDragDropHighlights();
  const hit = document.elementFromPoint(cx, cy) as HTMLElement | null;
  if (!hit) return;
  const card = hit.closest('.f-card');
  if (card) {
    card.classList.add('drop-hover');
    return;
  }
  const newBtn = hit.closest('.new-task-card');
  if (newBtn) {
    newBtn.classList.add('drop-hover');
    return;
  }
  const col = hit.closest('.kanban-col');
  if (col) col.classList.add('drop-hover');
}

function handleBotDropAt(key: BotDef['key'], cx: number, cy: number) {
  const st = plushActors.get(key);
  const botMeta = BOT_DEFS.find((b) => b.key === key) || BOT_DEFS[0];
  const hit = document.elementFromPoint(cx, cy) as HTMLElement | null;
  const cardEl = hit?.closest('.f-card') as HTMLElement | null;

  if (cardEl) {
    const uid = cardEl.dataset.fcardUid || null;
    const matched = lastFactoryCards.find((c) => c.uid === uid);
    if (uid && matched) {
      selectedCardUid = uid;
      expandedNodeId = uid;
      if (st) {
        st.escortUid = uid;
        st.escortUntil = Date.now() + 2400;
        st.happyUntil = Date.now() + 2200;
      }
      spawnParticles(cx, cy - 10, ROLE_PARTICLES[key], 7, 48);
      setActorBubble(key, `${botMeta.name} 已就位！帮你拆看「${matched.title.slice(0, 18)}」`, 2800);
      render();
      return;
    }
  }

  const droppedOnBoard = Boolean(hit?.closest('.new-task-card, .kanban-col, .kanban-scroll'));
  if (droppedOnBoard) {
    if (canSendMessage) {
      spotlightBotKey = key;
      spotlightPrompt = BOT_DISPATCH_TEMPLATES[key]?.[0] || '';
      spotlightOpen = true;
      spawnParticles(cx, cy - 10, ['✨', '🚀', '✦'], 6, 40);
      render();
      const inp = document.getElementById('spotlight-input') as HTMLInputElement | null;
      if (inp) {
        inp.focus();
        inp.select();
      }
      return;
    } else {
      showToast(`在任意具体对话侧边栏中拖拽 ${botMeta.name}，即可直接向该对话派发专职任务！`);
    }
  }

  if (st && !st.onBoard) {
    st.returningUntil = Date.now() + 520;
  }
}

function getSeatRect(key: BotDef['key']): DOMRect | null {
  const el = document.querySelector(`[data-seat-bot="${key}"]`) as HTMLElement | null;
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

function captureCardRectsBeforeRender(): Map<string, CardRectSnapshot> {
  const map = new Map<string, CardRectSnapshot>();
  if (appMode !== 'factory') return map;
  document.querySelectorAll('.f-card[data-fcard-uid]').forEach((el) => {
    const h = el as HTMLElement;
    const uid = h.dataset.fcardUid || '';
    const col = h.dataset.fcardCol || '';
    const bot = (h.dataset.fcardBot as BotDef['key']) || 'brick';
    if (uid) {
      map.set(uid, { col, bot, rect: h.getBoundingClientRect() });
    }
  });
  return map;
}

function playCardFlipAndSyncActors(prevMap: Map<string, CardRectSnapshot>) {
  ensureActorStage();
  if (appMode !== 'factory' || historyOpen || spotlightOpen || skillPickerOpen) {
    actorStageEl?.classList.add('stage-hidden');
    return;
  }
  actorStageEl?.classList.remove('stage-hidden');

  // Bind passive scroll tracking on Kanban containers so perched plush mascots stay locked to cards
  document.querySelectorAll('.kanban-cards, .kanban-scroll, .bots-list').forEach((sc) => {
    sc.addEventListener('scroll', () => wakeActorLoop(), { passive: true });
  });

  if (prevMap.size > 0) {
    document.querySelectorAll('.f-card[data-fcard-uid]').forEach((el) => {
      const h = el as HTMLElement;
      const uid = h.dataset.fcardUid || '';
      const newCol = h.dataset.fcardCol || '';
      const prev = prevMap.get(uid);
      if (!prev || prev.col === newCol) return;

      const nextRect = h.getBoundingClientRect();
      const dx = prev.rect.left - nextRect.left;
      const dy = prev.rect.top - nextRect.top;
      if (Math.hypot(dx, dy) > 14 && typeof h.animate === 'function') {
        h.style.zIndex = '18';
        const anim = h.animate(
          [
            {
              transform: `translate(${dx}px, ${dy}px) rotate(-5.5deg) scale(1.03)`,
              boxShadow: '0 18px 34px rgba(15, 23, 42, 0.18)',
            },
            {
              transform: 'translate(0px, -4px) rotate(1.5deg) scale(1.01)',
              offset: 0.72,
            },
            {
              transform: 'translate(0px, 0px) rotate(0deg) scale(1)',
              boxShadow: '0 2px 7px rgba(15, 23, 42, 0.04)',
            },
          ],
          { duration: 540, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        anim.onfinish = () => {
          h.style.zIndex = '';
        };
      }

      if (newCol === 'shipped') {
        const stamp = h.querySelector('.shipped-stamp');
        if (stamp) stamp.classList.add('slam-in');
        const cx = nextRect.right - 34;
        const cy = nextRect.top + 26;
        setTimeout(() => {
          spawnParticles(cx, cy, ['🎉', '💚', '✦', '⭐', '✨'], 10, 58);
        }, 240);

        // Have Dock (or the card's previous bot) escort the card into Shipped and cheer!
        const escortKey: BotDef['key'] = plushActors.get('dock')?.onBoard ? prev.bot : 'dock';
        const actor = plushActors.get(escortKey);
        if (actor) {
          actor.escortUid = uid;
          actor.escortUntil = Date.now() + 1900;
          actor.happyUntil = Date.now() + 2100;
          if (!actor.visible) {
            actor.x = prev.rect.right - 22;
            actor.y = prev.rect.top + 20;
          }
          setActorBubble(escortKey, '验收通过！盖章 SHIPPED 📦✨', 2000);
        }
      }
    });
  }

  wakeActorLoop();
}

function bindSeatDragAndHoverEvents() {
  document.querySelectorAll('[data-bot-filter]').forEach((row) => {
    row.addEventListener(
      'click',
      (ev) => {
        if (suppressNextFilterClick) {
          ev.stopImmediatePropagation();
          ev.preventDefault();
        }
      },
      true
    );
  });

  document.querySelectorAll('[data-seat-bot]').forEach((seatEl) => {
    const key = (seatEl as HTMLElement).dataset.seatBot as BotDef['key'] | undefined;
    if (!key) return;
    seatEl.addEventListener('pointerdown', (ev) => {
      const pe = ev as PointerEvent;
      if (pe.button !== 0) return;
      ev.stopPropagation();
      beginBotPointerInteraction(key, pe.clientX, pe.clientY, true);
    });
  });
}

function toggleFactoryDemo() {
  demoTimers.forEach((t) => clearTimeout(t));
  demoTimers = [];
  if (demoStage > 0) {
    demoStage = 0;
    render();
    return;
  }
  appMode = 'factory';
  filterBotKey = null;
  demoStage = 1;
  render();
  setActorBubble('chief', '开工演练！把任务派给 Rivet 和 Brick 👑', 2000);

  demoTimers.push(
    setTimeout(() => {
      if (demoStage === 0) return;
      demoStage = 2;
      render();
      setActorBubble('lens', '咔嚓📸 正在录制真实界面验证证据！', 2100);
      setActorBubble('poke', '防撞头盔压力测试中 ⛑️', 2000);
    }, 2300),
    setTimeout(() => {
      if (demoStage === 0) return;
      demoStage = 3;
      render();
    }, 4600),
    setTimeout(() => {
      if (demoStage === 0) return;
      demoStage = 4;
      render();
    }, 6600),
    setTimeout(() => {
      demoStage = 0;
      demoTimers = [];
      render();
      showToast('✨ 演练完成！已切回你的实时工厂数据（随时可戳或拖拽小怪兽互动）');
    }, 8100)
  );
}

function wakeActorLoop() {
  if (actorRafId !== null) return;
  actorRafId = requestAnimationFrame(stepActorPhysics);
}

function stepActorPhysics() {
  actorRafId = null;
  if (!actorStageEl || appMode !== 'factory' || historyOpen || spotlightOpen || skillPickerOpen) {
    actorStageEl?.classList.add('stage-hidden');
    return;
  }
  actorStageEl.classList.remove('stage-hidden');

  const now = Date.now();
  const boardEl = document.querySelector('.kanban-scroll') as HTMLElement | null;
  const boardRect = boardEl ? boardEl.getBoundingClientRect() : null;

  // Map active anchors on cards by botKey
  const anchorByBot = new Map<
    BotDef['key'],
    { x: number; y: number; uid: string; title: string; clipped: boolean }
  >();
  document.querySelectorAll('.card-mascot-anchor[data-anchor-bot]').forEach((el) => {
    const h = el as HTMLElement;
    const bKey = h.dataset.anchorBot as BotDef['key'];
    if (!bKey || anchorByBot.has(bKey)) return;
    const r = h.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return;
    const clipped = boardRect
      ? r.top < boardRect.top + 18 ||
        r.bottom > boardRect.bottom + 8 ||
        r.right < boardRect.left + 10 ||
        r.left > boardRect.right - 10
      : false;
    anchorByBot.set(bKey, {
      x: r.left,
      y: r.top,
      uid: h.dataset.anchorUid || '',
      title: h.dataset.anchorTitle || '',
      clipped,
    });
  });

  let keepRunning = false;

  for (const st of plushActors.values()) {
    const isDragged = draggingBotKey === st.key && dragMoved;
    const seatRect = getSeatRect(st.key);
    const seatX = seatRect ? seatRect.left + seatRect.width / 2 : 48;
    const seatY = seatRect ? seatRect.top + seatRect.height / 2 : 120;

    if (st.escortUid && now >= st.escortUntil) {
      st.escortUid = null;
      if (!anchorByBot.has(st.key)) {
        st.returningUntil = now + 560;
      }
    }

    let desiredOnBoard = false;
    let nextTargetX = seatX;
    let nextTargetY = seatY;
    let clippedOut = false;

    if (isDragged) {
      desiredOnBoard = true;
      nextTargetX = st.targetX;
      nextTargetY = st.targetY;
    } else if (st.escortUid && now < st.escortUntil) {
      const cardEl = document.querySelector(
        `.f-card[data-fcard-uid="${CSS.escape(st.escortUid)}"]`
      ) as HTMLElement | null;
      if (cardEl) {
        const cr = cardEl.getBoundingClientRect();
        desiredOnBoard = true;
        nextTargetX = cr.right - 22;
        nextTargetY = cr.top + 22;
        st.cardUid = st.escortUid;
      }
    } else if (anchorByBot.has(st.key)) {
      const anc = anchorByBot.get(st.key)!;
      desiredOnBoard = true;
      nextTargetX = anc.x;
      nextTargetY = anc.y;
      st.cardUid = anc.uid;
      st.cardTitle = anc.title;
      clippedOut = anc.clipped;
    } else {
      st.cardUid = null;
      st.cardTitle = '';
    }

    // Transition from seat -> board: initialize at seat for parabolic leap!
    if (desiredOnBoard && !st.onBoard) {
      st.onBoard = true;
      st.visible = true;
      st.x = seatX;
      st.y = seatY;
      st.startX = seatX;
      st.startY = seatY;
      st.leapDist = Math.hypot(nextTargetX - seatX, nextTargetY - seatY);
    } else if (!desiredOnBoard && st.onBoard) {
      st.onBoard = false;
      st.returningUntil = now + 540;
      st.startX = st.x;
      st.startY = st.y;
      st.leapDist = Math.hypot(seatX - st.x, seatY - st.y);
    }

    if (!isDragged) {
      const jumpDelta = Math.hypot(nextTargetX - st.targetX, nextTargetY - st.targetY);
      if (jumpDelta > 45) {
        st.startX = st.x;
        st.startY = st.y;
        st.leapDist = Math.hypot(nextTargetX - st.x, nextTargetY - st.y);
      }
      st.targetX = nextTargetX;
      st.targetY = nextTargetY;
    }

    const isReturning = !st.onBoard && now < st.returningUntil;
    const shouldShow = (st.onBoard && !clippedOut) || isReturning || isDragged;

    if (!shouldShow && !st.visible) {
      st.x = seatX;
      st.y = seatY;
      continue;
    }

    // Critically damped lerp (zero wild horizontal overshoot!) + snappy drag follow
    const prevX = st.x;
    const prevY = st.y;
    const follow = isDragged ? 0.48 : 0.22;
    st.x += (st.targetX - st.x) * follow;
    st.y += (st.targetY - st.y) * follow;
    st.vx = st.x - prevX;
    st.vy = st.y - prevY;

    const remDist = Math.hypot(st.targetX - st.x, st.targetY - st.y);
    const speed = Math.hypot(st.vx, st.vy);

    // Parabolic upward arc when leaping across columns / from BOTS roster
    let arcY = 0;
    if (!isDragged && st.leapDist > 60 && remDist > 3) {
      const prog = Math.min(1, Math.max(0, 1 - remDist / st.leapDist));
      arcY = -Math.sin(prog * Math.PI) * Math.min(48, st.leapDist * 0.18);
    }

    // Subtle cursor gaze lean + velocity tilt
    const mouseDist = Math.hypot(pointerClientX - st.x, pointerClientY - st.y);
    const gazeTilt =
      !isDragged && mouseDist < 150
        ? Math.max(-6, Math.min(6, (pointerClientX - st.x) * 0.045))
        : 0;
    const velTilt = Math.max(-22, Math.min(22, st.vx * (isDragged ? 1.2 : 0.55)));
    const wasSettled = st.el.classList.contains('settled');
    const settled = !isDragged && remDist < 1.8 && speed < 0.8;

    if (settled) {
      if (!wasSettled && st.leapDist > 80 && st.onBoard) {
        triggerJellySquish(st);
      }
      st.x = st.targetX;
      st.y = st.targetY;
      st.vx = 0;
      st.vy = 0;
      st.leapDist = 0;
    }

    st.visible = shouldShow;
    st.el.style.opacity = shouldShow ? '1' : '0';
    st.el.style.pointerEvents = shouldShow && (st.onBoard || isReturning) ? 'auto' : 'none';
    st.el.style.transform = `translate3d(${st.x.toFixed(1)}px, ${(st.y + arcY).toFixed(
      1
    )}px, 0) rotate(${(velTilt + gazeTilt).toFixed(1)}deg)`;

    st.bubbleEl.classList.toggle('align-left', st.x < 125);
    st.bubbleEl.classList.toggle('align-right', st.x > window.innerWidth - 125);
    st.bubbleEl.classList.toggle('below', st.y + arcY < 118);

    st.el.classList.toggle('settled', settled && st.onBoard);
    st.el.classList.toggle('happy', now < st.happyUntil);

    if (st.bubbleUntil > 0 && now >= st.bubbleUntil && !st.hovered && !isDragged) {
      st.bubbleUntil = 0;
      st.bubbleEl.classList.remove('visible');
    }

    // Emit gentle role-specific work particles while actively working on a card
    if (settled && st.onBoard && !isDragged && now >= st.nextParticleAt) {
      st.nextParticleAt = now + 1500 + Math.random() * 1100;
      spawnParticles(st.x - 10, st.y - 16, ROLE_PARTICLES[st.key], 1, 26);
    }

    if (shouldShow || !settled || now < st.bubbleUntil || now < st.happyUntil) {
      keepRunning = true;
    }
  }

  if (keepRunning) {
    actorRafId = requestAnimationFrame(stepActorPhysics);
  }
}

init();
