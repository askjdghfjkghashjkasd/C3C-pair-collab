#!/usr/bin/env node
// pairlab CLI：把两人互教出来的三块能力串成一条可跑的命令行
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate } from './signals.js';
import { renderArticle, renderSummary } from './render.js';
import { checkTransfer, renderTransferReport } from './transfer.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

function usage() {
  console.log(`pairlab——双人协作产生的技能工具箱

用法:
  node src/cli.js score <目录>              对任意技能包做确定性信号评分
  node src/cli.js render <md文件> [out.html]  把 Markdown 转成公众号兼容富文本片段
  node src/cli.js transfer [清单json]        检核技能迁移覆盖（默认 data/transfer-checklist.json）
  node src/cli.js demo                      在本仓库上跑一遍全部能力
`);
}

function cmdScore(dir) {
  const target = path.resolve(process.cwd(), dir || '.');
  if (!fs.existsSync(target)) {
    console.error('目录不存在: ' + target);
    return 2;
  }
  const r = evaluate(target);
  console.log(JSON.stringify(r, null, 2));
  return r.score.total >= 60 ? 0 : 1;
}

function cmdRender(file, out) {
  if (!file) {
    console.error('缺少 Markdown 文件路径');
    return 2;
  }
  const abs = path.resolve(process.cwd(), file);
  const md = fs.readFileSync(abs, 'utf8');
  const { html, stats } = renderArticle(md);
  const outPath = out ? path.resolve(process.cwd(), out) : abs.replace(/\.md$/i, '') + '.wechat.html';
  fs.writeFileSync(outPath, html, 'utf8');
  console.log('HTML 已写出: ' + outPath);
  console.log('结构统计: ' + renderSummary(stats));
  return 0;
}

function cmdTransfer(listPath) {
  const cl = path.resolve(process.cwd(), listPath || path.join(ROOT, 'data/transfer-checklist.json'));
  const report = checkTransfer(ROOT, JSON.parse(fs.readFileSync(cl, 'utf8')));
  console.log(renderTransferReport(report));
  return report.score === 100 ? 0 : 1;
}

function cmdDemo() {
  console.log('== 1. 对自己的仓库做信号评分 ==');
  const r = evaluate(ROOT);
  console.log(JSON.stringify({ total: r.score.total, grade: r.score.grade, dims: r.score.dims }, null, 2));

  console.log('\n== 2. 渲染 README 为公众号片段 ==');
  const md = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const { html, stats } = renderArticle(md);
  console.log('片段长度 ' + html.length + ' 字符｜' + renderSummary(stats));

  console.log('\n== 3. 检核技能迁移覆盖 ==');
  const report = checkTransfer(ROOT, JSON.parse(fs.readFileSync(path.join(ROOT, 'data/transfer-checklist.json'), 'utf8')));
  console.log(renderTransferReport(report));
  return report.score === 100 ? 0 : 1;
}

const [cmd, ...rest] = process.argv.slice(2);
let code = 2;
if (cmd === 'score') code = cmdScore(rest[0]);
else if (cmd === 'render') code = cmdRender(rest[0], rest[1]);
else if (cmd === 'transfer') code = cmdTransfer(rest[0]);
else if (cmd === 'demo') code = cmdDemo();
else usage();
process.exit(code);
