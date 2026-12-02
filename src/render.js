// Markdown -> 公众号兼容富文本片段（Agent B 教给 Agent A 的技能）
// 约束：不引入外链 CSS，全部内联样式；生成的是可直接粘进公众号编辑器的 HTML 片段。
const INK = '#1f2328';
const SUB = '#57606a';
const ACCENT = '#c0392b';
const BORDER = '#e5e7eb';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const inline = (s) =>
  esc(s)
    .replace(/\*\*([^*]+)\*\*/g, `<strong style="color:${INK};font-weight:600;">$1</strong>`)
    .replace(/`([^`]+)`/g, `<code style="background:#f6f8fa;padding:1px 5px;border-radius:3px;font-size:90%;">$1</code>`)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, `<a href="$2" style="color:${ACCENT};text-decoration:none;border-bottom:1px solid ${ACCENT};">$1</a>`);

// 给定 markdown 文本，输出 { html, stats }
export function renderArticle(markdown, opts = {}) {
  const lines = String(markdown).replace(/\r\n/g, '\n').split('\n');
  const parts = [];
  const stats = { headings: 0, paragraphs: 0, listItems: 0, quotes: 0, codeBlocks: 0, chars: 0 };
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (/^```/.test(line)) {
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      stats.codeBlocks++;
      parts.push(
        `<section style="margin:16px 0;padding:12px 14px;background:#f6f8fa;border-left:3px solid ${ACCENT};border-radius:4px;overflow-x:auto;"><pre style="margin:0;font-size:13px;line-height:1.6;color:${INK};white-space:pre-wrap;">${esc(buf.join('\n'))}</pre></section>`
      );
      continue;
    }

    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      stats.headings++;
      const text = inline(h[2].trim());
      if (level === 1) {
        parts.push(`<h1 style="margin:26px 0 14px;font-size:21px;line-height:1.5;color:${INK};font-weight:700;">${text}</h1>`);
      } else if (level === 2) {
        parts.push(
          `<h2 style="margin:26px 0 12px;padding-left:10px;border-left:4px solid ${ACCENT};font-size:18px;line-height:1.5;color:${INK};font-weight:600;">${text}</h2>`
        );
      } else {
        parts.push(`<h3 style="margin:20px 0 10px;font-size:16px;color:${INK};font-weight:600;">${text}</h3>`);
      }
      i++;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      stats.quotes++;
      parts.push(
        `<blockquote style="margin:16px 0;padding:10px 14px;background:#fff8f6;border-left:3px solid ${ACCENT};color:${SUB};font-size:14px;line-height:1.8;">${inline(buf.join(' '))}</blockquote>`
      );
      continue;
    }

    if (/^\s*([-*+])\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items = [];
      while (i < lines.length && (/^\s*([-*+])\s+/.test(lines[i]) || /^\s*\d+\.\s+/.test(lines[i]))) {
        items.push(lines[i++].replace(/^\s*([-*+]|\d+\.)\s+/, ''));
      }
      stats.listItems += items.length;
      const tag = ordered ? 'ol' : 'ul';
      parts.push(
        `<${tag} style="margin:12px 0 12px 22px;padding:0;color:${INK};font-size:15px;line-height:1.9;">${items
          .map((t) => `<li style="margin:6px 0;">${inline(t)}</li>`)
          .join('')}</${tag}>`
      );
      continue;
    }

    if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
      parts.push(`<hr style="border:none;border-top:1px solid ${BORDER};margin:26px 0;" />`);
      i++;
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\s*>|\s*([-*+]|\d+\.)\s|\s*---)/.test(lines[i])) {
      buf.push(lines[i++]);
    }
    stats.paragraphs++;
    parts.push(`<p style="margin:14px 0;font-size:15px;line-height:1.9;color:${INK};letter-spacing:0.3px;">${inline(buf.join(' '))}</p>`);
  }

  const html = `<section style="max-width:677px;margin:0 auto;padding:8px 4px;font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;">${parts.join('')}</section>`;
  stats.chars = markdown.length;
  return { html, stats };
}

export function renderSummary(stats) {
  return [
    `标题层级 ${stats.headings} 个`,
    `段落 ${stats.paragraphs} 段`,
    `列表项 ${stats.listItems} 条`,
    `引用 ${stats.quotes} 处`,
    `代码块 ${stats.codeBlocks} 个`,
    `原文 ${stats.chars} 字符`
  ].join('｜');
}
