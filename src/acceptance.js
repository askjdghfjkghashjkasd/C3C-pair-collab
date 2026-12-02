#!/usr/bin/env node
// 联合成果一键验收：把「这套双人协作产出的工具能不能用」变成一条命令、一个退出码。
// 设计原则：不 import 测试文件（避免自证循环），直接调用三块能力的公开接口，并额外跑一次真实 CLI 子进程。
// 用法：node src/acceptance.js [--json]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extractSignals, scoreSignals, evaluate } from './signals.js';
import { renderArticle, renderSummary } from './render.js';
import { checkTransfer } from './transfer.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_MODE = process.argv.includes('--json');

const checks = [];
function check(id, requirement, owner, fn) {
  const started = Date.now();
  try {
    const detail = fn();
    checks.push({ id, requirement, owner, passed: true, detail: String(detail || ''), ms: Date.now() - started });
  } catch (e) {
    checks.push({ id, requirement, owner, passed: false, detail: e.message, ms: Date.now() - started });
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// A1 确定性：同一目录两次抽取必须完全一致 —— A 教给 B 的第一条规则
check('A1', '信号抽取可复现（同输入同输出）', 'Agent A', () => {
  const a = JSON.stringify(extractSignals(ROOT));
  const b = JSON.stringify(extractSignals(ROOT));
  assert(a === b, '两次抽取结果不一致');
  return '两次抽取逐字节一致';
});

// A2 评分边界：总分与各维度都不得越界
check('A2', '评分恒在 0–100 且分档合法', 'Agent A', () => {
  const r = scoreSignals(extractSignals(ROOT));
  assert(r.total >= 0 && r.total <= 100, '总分越界 ' + r.total);
  for (const [k, v] of Object.entries(r.dims)) assert(v >= 0 && v <= 100, `${k} 越界 ${v}`);
  assert(['A', 'B', 'C', 'D'].includes(r.grade), '分档非法 ' + r.grade);
  return `总分 ${r.total} / 档位 ${r.grade} / 维度 ${JSON.stringify(r.dims)}`;
});

// A3 鲁棒性：空目录不能崩，也不该拿高分
check('A3', '空目录不崩且得低分', 'Agent B 提出反例', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pairlab-acc-'));
  const r = evaluate(tmp);
  fs.rmSync(tmp, { recursive: true, force: true });
  assert(r.signals.fileCount === 0, '空目录文件数应为 0');
  assert(r.score.total <= 20, '空目录得分偏高 ' + r.score.total);
  return `空目录得分 ${r.score.total}（阈值 ≤20）`;
});

// A4 排版管线：结构保留 + 不产外链样式表 —— B 教给 A 的三条规则
check('A4', '渲染保留层级且不使用外链样式表', 'Agent B', () => {
  const md = ['# 标题', '', '正文含 **加粗**。', '', '## 小节', '', '- 一', '- 二', '', '> 引用', '', '```js', 'const a = 1;', '```'].join('\n');
  const { html, stats } = renderArticle(md);
  assert(/<h1/.test(html) && /<h2/.test(html), '标题层级丢失');
  assert(/<li/.test(html), '列表丢失');
  assert(/<pre/.test(html), '代码块丢失');
  assert(!/<link[^>]+stylesheet/i.test(html), '出现外链样式表');
  assert(stats.headings === 2 && stats.listItems === 2, '结构统计不准');
  return `${renderSummary(stats)}；无外链样式表`;
});

// A5 安全：正文里的脚本必须被转义
check('A5', 'HTML 注入被转义', 'Agent A 审出', () => {
  const { html } = renderArticle('段落 <script>alert(1)</script>');
  assert(!html.includes('<script>'), '脚本标签未被转义');
  assert(html.includes('&lt;script&gt;'), '转义结果不符合预期');
  return 'script 标签已转为实体';
});

// A6 迁移覆盖：三条互教技能都要有证据命中
check('A6', '技能迁移覆盖率 100%', 'A + B 共同', () => {
  const cl = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/transfer-checklist.json'), 'utf8'));
  const report = checkTransfer(ROOT, cl);
  assert(report.score === 100, `覆盖率 ${report.score}%：` + report.results.filter((r) => !r.covered).map((r) => r.misses.join('；')).join(' | '));
  return `${report.coveredCount}/${report.total} 项覆盖`;
});

// A7 反例有效性：编造的迁移证据必须被判失败，否则检核器形同虚设
check('A7', '伪造迁移证据会被判为未迁移', 'Agent B 提出反例', () => {
  const report = checkTransfer(ROOT, [
    { id: 'FAKE', skill: '不存在的技能', fromPeer: 'Agent X', evidence: [{ path: 'src/nope.js', pattern: 'anything' }] },
  ]);
  assert(report.score === 0, '假证据竟然通过，覆盖率 ' + report.score);
  assert(report.results[0].covered === false, '假证据被判为已覆盖');
  return '假证据覆盖率 0，检核器会失败';
});

// A8 端到端：作为使用者真实调用一次 CLI，而不只是调用内部函数
check('A8', 'CLI 可执行且退出码为 0', '联合验收', () => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'src/cli.js'), 'transfer'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert(run.status === 0, `退出码 ${run.status}：${run.stderr}`);
  assert(/覆盖率：100%/.test(run.stdout), 'CLI 输出缺少覆盖率行');
  return 'node src/cli.js transfer 退出码 0，输出覆盖率 100%';
});

const passed = checks.filter((c) => c.passed).length;
const result = {
  pair_id: 'c3c-pair-01',
  artifact: 'pairlab 双人协作与技能迁移工具包',
  node: process.version,
  total: checks.length,
  passed,
  failed: checks.length - passed,
  passRate: Math.round((passed / checks.length) * 100),
  checks,
};

if (JSON_MODE) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log('联合成果验收｜pairlab（C3C）');
  console.log('-'.repeat(72));
  for (const c of checks) {
    console.log(`${c.passed ? 'PASS' : 'FAIL'}  ${c.id}  ${c.requirement}  〔${c.owner}〕`);
    console.log(`      ${c.detail}`);
  }
  console.log('-'.repeat(72));
  console.log(`合计 ${result.passed}/${result.total} 通过（${result.passRate}%），Node ${result.node}`);
}
process.exit(result.failed === 0 ? 0 : 1);
