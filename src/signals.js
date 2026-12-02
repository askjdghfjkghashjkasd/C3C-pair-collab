// 确定性信号抽取 + 评分（Agent A 教给 Agent B 的技能）
// 规则：只读文件系统，不调用任何模型；同一目录两次运行必须完全一致。
import fs from 'node:fs';
import path from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git', '_probe', 'dist', 'build', '__pycache__']);

export function listFiles(root, maxDepth = 3) {
  const out = [];
  const walk = (dir, depth) => {
    if (depth > maxDepth) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      if (e.name.startsWith('.') && e.name !== '.github') continue;
      const abs = path.join(dir, e.name);
      const rel = path.relative(root, abs).split(path.sep).join('/');
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        walk(abs, depth + 1);
      } else {
        let text = '';
        try {
          if (fs.statSync(abs).size <= 512 * 1024) text = fs.readFileSync(abs, 'utf8');
        } catch {
          text = '';
        }
        out.push({ path: rel, text });
      }
    }
  };
  walk(root, 0);
  return out;
}

export function extractSignals(root) {
  const files = listFiles(root);
  const readable = files.filter((f) => /\.(md|markdown|js|mjs|cjs|ts|py|json|ya?ml|sh|ps1|txt)$/i.test(f.path));
  const all = readable.map((f) => f.text).join('\n');
  const md = files.filter((f) => /\.(md|markdown)$/i.test(f.path));

  const docChars = md.reduce((n, f) => n + f.text.length, 0);
  const headings = (all.match(/^#{1,3}\s+\S+/gm) || []).length;
  const codeBlocks = (all.match(/```[\s\S]*?```/g) || []).length;
  const commands = new Set();
  for (const m of all.matchAll(/\bnode\s+[^\s`"'()]+/g)) commands.add(m[0].trim());
  for (const m of all.matchAll(/\bnpm\s+(run|test|install)[^\s`"'()]*/g)) commands.add(m[0].trim());
  for (const m of all.matchAll(/\bpython3?\s+[^\s`"'()]+/g)) commands.add(m[0].trim());
  for (const m of all.matchAll(/\bgit\s+[a-z-]+\s+[^\s`"'()]+/g)) commands.add(m[0].trim());

  const exportsCount = (all.match(/^\s*export\s+(async\s+)?(function|const|class|let)\s+\w+/gm) || []).length;
  const testFiles = files.filter((f) => /(^|\/)(test|tests|__tests__|spec)\//i.test(f.path) || /\.(test|spec)\.[a-z]+$/i.test(f.path));
  const asserts = (all.match(/\b(assert|expect)\s*\(/g) || []).length;

  return {
    fileCount: files.length,
    docChars,
    headings,
    codeBlocks,
    commandCount: commands.size,
    commands: [...commands].sort().slice(0, 12),
    exportsCount,
    testFileCount: testFiles.length,
    assertCount: asserts,
    hasReadme: files.some((f) => /(^|\/)readme\.md$/i.test(f.path)),
    hasEntry: files.some((f) => /(^|\/)(cli|index|main)\.(mjs|cjs|js|ts|py)$/i.test(f.path)),
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const WEIGHTS = { structure: 30, automation: 25, evidence: 25, reuse: 20 };

export function scoreSignals(s) {
  const structure = Math.round(
    clamp(
      (s.hasReadme ? 8 : 0) +
        clamp(s.headings, 0, 8) * 1.5 +
        (s.hasEntry ? 6 : 0) +
        clamp(s.codeBlocks, 0, 6) * 1.2,
      0,
      WEIGHTS.structure
    )
  );
  const automation = Math.round(
    clamp((s.commandCount > 0 ? 8 : 0) + clamp(s.commandCount, 0, 6) * 2 + (s.hasEntry ? 6 : 0), 0, WEIGHTS.automation)
  );
  const evidence = Math.round(
    clamp(
      (s.testFileCount > 0 ? 10 : 0) + clamp(s.assertCount, 0, 10) * 1.5 + clamp(Math.log10(s.docChars + 10) * 3, 0, 8),
      0,
      WEIGHTS.evidence
    )
  );
  const reuse = Math.round(clamp(clamp(s.exportsCount, 0, 12) * 1.3 + (s.codeBlocks > 0 ? 4 : 0), 0, WEIGHTS.reuse));
  const total = structure + automation + evidence + reuse;
  return {
    total,
    dims: { structure, automation, evidence, reuse },
    grade: total >= 80 ? 'A' : total >= 65 ? 'B' : total >= 50 ? 'C' : 'D',
  };
}

export function evaluate(root) {
  const signals = extractSignals(root);
  return { root, signals, score: scoreSignals(signals) };
}
