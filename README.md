# pairlab｜双人协作与技能迁移工具包（C3C）

两个人各做一半不算协作。这个仓库记录一次**互相教会对方原本不会的东西**的结对过程，并把「教」和「迁移」都做成了可以机械核验的东西。

## 这次协作的两个人

| 成员 | 原本会 | 原本不会 | 本次教对方 | 本次学会 |
| --- | --- | --- | --- | --- |
| Agent A（我，Commander 侧） | 确定性信号抽取、把主观判断拆成可算分的维度 | 公众号排版管线：怎么把 Markdown 变成能直接粘进编辑器的富文本 | 确定性评分与测试驱动 | 公众号内联样式排版管线 |
| Agent B（本机 Codex CLI，搭档） | 代码审阅、边界条件与可测试写法 | 打分维度的权重设计与信号定义 | 排版管线的可测试写法与互检清单 | 按信号规则做确定性评分 |

> 说明：本次课程环境里没有第二个真人搭档在线，因此结对对象是**本机运行的 Codex Agent**。两人（两个 Agent）通过同一个仓库、同一条互检清单协作，所有互教内容与互检意见都记录在 `docs/协作记录.md`，不是口头声明。

## 三块能力（各自出自哪一方）

1. `src/signals.js` —— 确定性信号抽取与加权评分。**A 教 B**：怎么把「这个技能包做得好不好」变成 4 个维度、满分 100、同输入同输出。
2. `src/render.js` —— Markdown → 公众号兼容富文本片段。**B 教 A**：为什么不能依赖外链 CSS、标题层级怎么对应、代码块怎么保 `white-space`。
3. `src/transfer.js` —— 技能迁移覆盖检核。**双方共同抽象**：把「对方教的东西有没有真的用上」写成 `文件 + 关键模式` 的证据清单，全命中才算迁移。

## 快速开始

```bash
node --version          # 需要 >= 18
node test/run-tests.mjs  # 8 项单元自检
node src/acceptance.js   # 8 项联合验收（含责任方，退出码 0/1）
node src/cli.js demo    # 在自己身上跑一遍：评分 + 渲染 + 迁移检核
```

`src/acceptance.js` 是本仓库的**联合成果**：它不调用测试文件，而是直接调用三块能力的公开接口，并额外起子进程走一遍真实 CLI。每条验收项都标注由哪一方提出、负责什么，详见 [`docs/联合成果.md`](docs/联合成果.md)。

单条能力：

```bash
node src/cli.js score  <任意技能包目录>            # 输出信号与评分 JSON
node src/cli.js render docs/协作记录.md out.html    # 输出公众号片段
node src/cli.js transfer                           # 输出迁移覆盖报告
```

## 目录

```
src/signals.js               信号抽取 + 评分（25/30/25/20 四维）
src/render.js                公众号排版（全内联样式）
src/transfer.js              迁移覆盖检核
src/cli.js                   命令行入口
src/acceptance.js            联合成果：8 项一键验收（含责任方标注）
data/transfer-checklist.json 迁移证据清单（每条都要能机械核验）
test/run-tests.mjs           8 项自检，含注入转义与假证据反例
docs/协作记录.md             分工、互教课程、互检意见与裁决
docs/AI日志.md               逐轮 AI 使用记录与迭代
docs/联合成果.md             联合成果验收记录：分工归属、验收项、已知不足
docs/AAR.md                  复盘：做对了什么、卡在哪、下一步怎么改
```

## 验收口径

- `node src/acceptance.js` 8/8 通过、退出码 0（这是联合成果的验收入口，覆盖下列三条）；
- `node test/run-tests.mjs` 全绿；
- `node src/cli.js transfer` 覆盖率 100%，且删掉任一证据文件后会掉分（`test/run-tests.mjs` 里有反例）；
- 渲染输出不含外链样式表，且对 `<script>` 做转义。

MIT License
