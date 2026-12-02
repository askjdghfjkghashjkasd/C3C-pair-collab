// 技能迁移覆盖检核：把「对方教的东西有没有真的被用上」变成可测的检查，而不是口头声明。
// 每条迁移项 = { id, fromPeer, skill, evidence: [{ path, pattern }] }，全部命中才算 covered。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles } from './signals.js';

function has(haystack, needle) {
  if (typeof needle === 'string') return haystack.includes(needle);
  return needle instanceof RegExp ? needle.test(haystack) : false;
}

export function checkTransfer(root, checklist) {
  const items = Array.isArray(checklist)
    ? checklist
    : Array.isArray(checklist && checklist.items)
      ? checklist.items
      : [];
  const files = listFiles(root);
  const byPath = new Map(files.map((f) => [f.path, f.text]));
  const results = [];

  for (const item of items) {
    const hits = [];
    const misses = [];
    for (const ev of item.evidence) {
      const text = byPath.get(ev.path);
      if (text === undefined) {
        misses.push(`${ev.path}（文件不存在）`);
        continue;
      }
      if (has(text, ev.pattern)) hits.push(ev.path);
      else misses.push(`${ev.path}（未命中 ${String(ev.pattern)}）`);
    }
    const ratio = item.evidence.length ? hits.length / item.evidence.length : 0;
    results.push({
      id: item.id,
      skill: item.skill,
      fromPeer: item.fromPeer,
      covered: misses.length === 0,
      ratio: Math.round(ratio * 100),
      hits,
      misses
    });
  }

  const coveredCount = results.filter((r) => r.covered).length;
  const score = results.length ? Math.round((coveredCount / results.length) * 100) : 0;
  return { total: results.length, coveredCount, score, results };
}

export function loadChecklist(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function renderTransferReport(report) {
  const lines = [
    `# 技能迁移覆盖报告`,
    ``,
    `- 迁移项：${report.total}`,
    `- 已覆盖：${report.coveredCount}`,
    `- 覆盖率：${report.score}%`,
    ``
  ];
  for (const r of report.results) {
    lines.push(`## ${r.covered ? '✅' : '⚠️'} ${r.skill}（来自 ${r.fromPeer}，命中 ${r.ratio}%）`);
    if (r.hits.length) lines.push(`- 命中证据：${r.hits.join('、')}`);
    if (r.misses.length) lines.push(`- 缺失证据：${r.misses.join('；')}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function repoRootOf(fileUrl = import.meta.url) {
  return path.resolve(path.dirname(fileURLToPath(fileUrl)), '..');
}
