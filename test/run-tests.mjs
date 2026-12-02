// 自检：不依赖任何测试框架，node test/run-tests.mjs 直接跑
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { evaluate, extractSignals, scoreSignals, listFiles } from '../src/signals.js';
import { renderArticle, renderSummary } from '../src/render.js';
import { checkTransfer } from '../src/transfer.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0;
const cases = [];
function test(name, fn) {
  cases.push({ name, fn });
}

test('信号抽取对同一目录两次运行一致（确定性）', () => {
  const a = extractSignals(ROOT);
  const b = extractSignals(ROOT);
  assert.deepEqual(a, b, '两次运行结果必须一致');
});

test('评分落在 0-100 且各维度不越界', () => {
  const s = extractSignals(ROOT);
  const r = scoreSignals(s);
  assert.ok(r.total >= 0 && r.total <= 100, '总分越界: ' + r.total);
  for (const [k, v] of Object.entries(r.dims)) {
    assert.ok(v >= 0 && v <= 100, `${k} 越界: ${v}`);
  }
  assert.ok(['A', 'B', 'C', 'D'].includes(r.grade));
});

test('空目录不崩，得低分', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pairlab-'));
  const r = evaluate(tmp);
  assert.equal(r.signals.fileCount, 0);
  assert.ok(r.score.total <= 20, '空目录应接近 0 分，实际 ' + r.score.total);
});

test('渲染保留标题层级与列表，且不产出外链样式表', () => {
  const md = ['# 标题', '', '正文一段，含 **加粗**。', '', '## 小节', '', '- 条目一', '- 条目二', '', '> 引用一句', '', '```js', 'const a = 1;', '```'].join('\n');
  const { html, stats } = renderArticle(md);
  assert.match(html, /<h1/);
  assert.match(html, /<h2/);
  assert.match(html, /<li/);
  assert.match(html, /blockquote/);
  assert.match(html, /<pre/);
  assert.equal(stats.headings, 2);
  assert.equal(stats.listItems, 2);
  assert.ok(!/<link[^>]+stylesheet/i.test(html), '不允许外链样式表');
  assert.match(renderSummary(stats), /标题层级/);
});

test('渲染对 HTML 注入做转义', () => {
  const { html } = renderArticle('段落含 <script>alert(1)</script>');
  assert.ok(!html.includes('<script>'), '必须转义脚本标签');
  assert.ok(html.includes('&lt;script&gt;'));
});

test('迁移覆盖率：证据齐全时 100%', () => {
  const report = checkTransfer(ROOT, JSON.parse(fs.readFileSync(path.join(ROOT, 'data/transfer-checklist.json'), 'utf8')));
  for (const r of report.results) {
    assert.ok(r.covered, `${r.skill} 未覆盖: ${r.misses.join('；')}`);
  }
  assert.equal(report.score, 100);
});

test('迁移覆盖率：造一条假证据应被判为未迁移', () => {
  const report = checkTransfer(ROOT, [
    { id: 'FX', skill: '不存在的技能', fromPeer: 'Agent X', evidence: [{ path: 'src/nope.js', pattern: 'anything' }] }
  ]);
  assert.equal(report.score, 0);
  assert.equal(report.results[0].covered, false);
});

test('文件遍历跳过 node_modules', () => {
  const files = listFiles(ROOT);
  assert.ok(files.every((f) => !f.path.startsWith('node_modules/')));
});

for (const c of cases) {
  try {
    c.fn();
    pass++;
    console.log('PASS ' + c.name);
  } catch (e) {
    console.log('FAIL ' + c.name + ' -> ' + e.message);
    process.exitCode = 1;
  }
}
console.log(`\n${pass}/${cases.length} 通过`);
