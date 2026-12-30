import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

function parseFrontmatter(content) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: content };
  const rawYaml = m[1];
  const body = m[2];
  const meta = {};
  const lines = rawYaml.split(/\r?\n/);
  let currentKey = null;
  let blockLines = [];

  const flush = () => {
    if (currentKey) {
      meta[currentKey] = blockLines.join(' ').trim().replace(/^["']|["']$/g, '');
      currentKey = null;
      blockLines = [];
    }
  };

  for (const line of lines) {
    const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (kv && !line.startsWith(' ') && !line.startsWith('\t')) {
      flush();
      const key = kv[1];
      const val = kv[2].trim();
      if (val === '>' || val === '>-' || val === '|' || val === '|-') {
        currentKey = key;
        blockLines = [];
      } else {
        meta[key] = val.replace(/^["']|["']$/g, '');
      }
    } else if (currentKey && (line.startsWith(' ') || line.startsWith('\t'))) {
      blockLines.push(line.trim());
    }
  }
  flush();
  return { meta, body };
}

function collectSkillsFromDir(baseDir, source, pluginName = null) {
  const found = [];
  if (!fs.existsSync(baseDir)) return found;
  let entries = [];
  try {
    entries = fs.readdirSync(baseDir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const ent of entries) {
    if (!ent.isDirectory() && !ent.isSymbolicLink()) continue;
    const skillFile = path.join(baseDir, ent.name, 'SKILL.md');
    if (!fs.existsSync(skillFile)) continue;
    try {
      const raw = fs.readFileSync(skillFile, 'utf8');
      const { meta } = parseFrontmatter(raw);
      const name = meta.name || ent.name;
      const description = meta.description || '';
      found.push({
        id: `${source}:${pluginName ? pluginName + '/' : ''}${ent.name}`,
        name,
        description,
        source, // 'user' | 'plugin' | 'agents' | 'builtin'
        pluginName,
        filePath: skillFile,
      });
    } catch {
      // Skip unreadable skill files
    }
  }
  return found;
}

export function listInstalledSkills() {
  const home = os.homedir();
  const all = [];

  // 1. User global skills (~/.gemini/config/skills)
  all.push(...collectSkillsFromDir(path.join(home, '.gemini', 'config', 'skills'), 'user'));

  // 2. Agent skills (~/.agents/skills)
  all.push(...collectSkillsFromDir(path.join(home, '.agents', 'skills'), 'agents'));

  // 3. Plugin skills (~/.gemini/config/plugins/*/skills)
  const pluginsRoot = path.join(home, '.gemini', 'config', 'plugins');
  if (fs.existsSync(pluginsRoot)) {
    try {
      for (const p of fs.readdirSync(pluginsRoot, { withFileTypes: true })) {
        if (!p.isDirectory() && !p.isSymbolicLink()) continue;
        all.push(
          ...collectSkillsFromDir(path.join(pluginsRoot, p.name, 'skills'), 'plugin', p.name)
        );
      }
    } catch {
      // ignore
    }
  }

  // 4. Built-in skills (~/.gemini/antigravity/builtin/skills)
  all.push(
    ...collectSkillsFromDir(
      path.join(home, '.gemini', 'antigravity', 'builtin', 'skills'),
      'builtin'
    )
  );

  // Deduplicate by resolved filePath, keep readable sort order (user -> agents -> plugin -> builtin)
  const seen = new Set();
  const deduped = [];
  for (const s of all) {
    let real = s.filePath;
    try {
      real = fs.realpathSync(s.filePath);
    } catch {
      // keep original
    }
    if (seen.has(real)) continue;
    seen.add(real);
    deduped.push(s);
  }

  const order = { user: 0, agents: 1, plugin: 2, builtin: 3 };
  deduped.sort((a, b) => {
    const oa = order[a.source] ?? 9;
    const ob = order[b.source] ?? 9;
    if (oa !== ob) return oa - ob;
    return a.name.localeCompare(b.name);
  });

  return deduped;
}

function cleanMdText(str) {
  return String(str || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferNodeType(title, idx, total) {
  const lower = title.toLowerCase();
  if (idx === 0) return 'start';
  if (idx === total - 1) return 'end';
  if (/决定|判断|分支|选择|条件|decide|choose|branch|if |check|review|audit|审|校/.test(lower)) {
    return 'decision';
  }
  if (/确认|人工|询问|批准|confirm|approval|ask/.test(lower)) {
    return 'human';
  }
  if (/代理|agent|subagent|并行|parallel/.test(lower)) {
    return 'subagent';
  }
  return 'step';
}

function inferItemMeta(text) {
  const lower = text.toLowerCase();
  if (/run |bash|npm |npx |curl |python|node |命令|脚本|执行|构建|build|test/.test(lower)) {
    return { verb: '命令', kind: 'cmd' };
  }
  if (/read|load|check|inspect|读取|检查|扫描|查询|搜索|search|list/.test(lower)) {
    return { verb: '检查', kind: 'read' };
  }
  if (/write|edit|create|update|save|写入|编辑|生成|创建|修改|输出/.test(lower)) {
    return { verb: '产出', kind: 'edit' };
  }
  if (/if |when |分支|判断|条件|否则|确认|ask/.test(lower)) {
    return { verb: '条件', kind: 'ai' };
  }
  return { verb: '要点', kind: 'tool' };
}

export function parseSkillFlow(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return null;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const { meta, body } = parseFrontmatter(raw);
  const skillName = meta.name || path.basename(path.dirname(filePath));
  const description = meta.description || '';

  const lines = body.split(/\r?\n/);
  const h2Sections = [];
  let inCode = false;
  let current = null;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;

    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      if (current) h2Sections.push(current);
      current = {
        rawTitle: cleanMdText(h2[1]),
        h3s: [],
        bullets: [],
        paragraphs: [],
      };
      continue;
    }

    if (!current) continue;

    const h3 = line.match(/^###\s+(.+)$/);
    if (h3) {
      current.h3s.push(cleanMdText(h3[1]));
      continue;
    }

    const bullet = line.match(/^\s*(?:[-*+]|\d+\.)\s+(.+)$/);
    if (bullet) {
      const cleaned = cleanMdText(bullet[1]);
      if (cleaned.length >= 4) current.bullets.push(cleaned);
      continue;
    }

    const trimmed = cleanMdText(line);
    if (trimmed.length >= 12 && !trimmed.startsWith('|') && !trimmed.startsWith('>')) {
      current.paragraphs.push(trimmed);
    }
  }
  if (current) h2Sections.push(current);

  // Filter out non-procedural boilerplate sections if there are enough real sections
  const ignorePattern = /^(references|troubleshooting|constraints|tips|license|appendix|credits|notes|faq|注意事项|常见问题|参考资料|限制)$/i;
  let chosen = h2Sections.filter((s) => !ignorePattern.test(s.rawTitle));
  if (chosen.length < 2) chosen = h2Sections;

  // Prefer explicit numbered/step sections if there are >= 3 of them
  const stepPattern = /^(step\s*\d+|phase\s*\d+|stage\s*\d+|\d+[\.\)、:]|第[一二三四五六七八九十\d]+[步阶段])/i;
  const numbered = chosen.filter((s) => stepPattern.test(s.rawTitle));
  if (numbered.length >= 3) {
    chosen = numbered;
  }

  // Fallback: if the SKILL.md has fewer than 2 H2 sections, extract top-level numbered list items from body
  let nodes = [];
  let edges = [];
  let traces = [];

  if (chosen.length >= 2) {
    const capped = chosen.slice(0, 12);
    nodes = capped.map((sec, idx) => {
      const nodeId = `skill_step_${idx + 1}`;
      const subItems = [...sec.h3s, ...sec.bullets].slice(0, 8);
      const summary =
        sec.paragraphs[0]?.slice(0, 90) ||
        subItems[0]?.slice(0, 90) ||
        '';
      subItems.forEach((item, subIdx) => {
        const metaInfo = inferItemMeta(item);
        traces.push({
          id: `${nodeId}_item_${subIdx}`,
          nodeId,
          tool: 'skill_rule',
          verb: metaInfo.verb,
          kind: metaInfo.kind,
          filePath,
          label: item.slice(0, 90),
          status: 'done',
          startedAt: null,
          finishedAt: null,
        });
      });

      return {
        id: nodeId,
        title: sec.rawTitle.slice(0, 56),
        description: sec.paragraphs.slice(0, 2).join('\n').slice(0, 260),
        type: inferNodeType(sec.rawTitle, idx, capped.length),
        status: 'pending',
        summary,
        error: null,
        startedAt: null,
        finishedAt: null,
      };
    });
  } else {
    // Parse top-level ordered list items as steps
    const listSteps = [];
    let codeBlock = false;
    for (const line of lines) {
      if (/^\s*```/.test(line)) {
        codeBlock = !codeBlock;
        continue;
      }
      if (codeBlock) continue;
      const m = line.match(/^\s*\d+\.\s+(.+)$/);
      if (m) {
        const txt = cleanMdText(m[1]);
        if (txt.length >= 4) listSteps.push(txt);
      }
    }
    const items = listSteps.length > 0 ? listSteps.slice(0, 10) : [description || 'Execute skill procedure'];
    nodes = items.map((txt, idx) => ({
      id: `skill_step_${idx + 1}`,
      title: txt.slice(0, 52),
      description: txt,
      type: inferNodeType(txt, idx, items.length),
      status: 'pending',
      summary: txt.length > 52 ? txt.slice(52, 130) : '',
      error: null,
      startedAt: null,
      finishedAt: null,
    }));
  }

  for (let i = 0; i < nodes.length - 1; i++) {
    edges.push({ from: nodes[i].id, to: nodes[i + 1].id, label: '' });
  }

  return {
    skillName,
    description,
    filePath,
    nodes,
    edges,
    traces,
  };
}
