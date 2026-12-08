// Chuyển nội dung file NGAYxx.md thành dữ liệu câu hỏi.

function escapeHTML(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Định dạng markdown inline: `code`, **bold**, *italic*
function inline(md) {
  return escapeHTML(md)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<i>$1</i>');
}

const VOCAB_RE = /^\*\s+\*\*(.+?)\*\*\s*`\((.+?)\)`\s*:\s*(.*?)(?:\s*`≈\s*(.+?)`)?$/;

function parseDay(md, file) {
  const lines = md.split(/\r?\n/);
  const day = { file, title: file, sections: [], questions: [] };
  let section = null;
  let q = null;
  let mode = null; // stem | exp | meaning | vocab

  const finish = () => {
    if (!q) return;
    if (q.answer && q.options.length >= 2) {
      q.dayTitle = day.title;
      q.day = file;
      day.questions.push(q);
    } else {
      console.warn(`[${file}] Bỏ qua câu ${q.num} (${q.section}): thiếu đáp án hoặc lựa chọn`);
    }
    q = null;
    mode = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---') continue;
    let m;

    if ((m = line.match(/^#\s+(.+)$/))) {
      day.title = m[1].trim();
      continue;
    }
    if ((m = line.match(/^##\s+(.+)$/))) {
      finish();
      section = { name: m[1].trim(), idx: day.sections.length };
      day.sections.push(section);
      continue;
    }
    if ((m = line.match(/^\*\*Câu\s+(\d+)\.\*\*\s*(.*)$/))) {
      finish();
      if (!section) {
        section = { name: 'Bài tập', idx: day.sections.length };
        day.sections.push(section);
      }
      q = {
        id: `${file}#${section.idx}-${m[1]}`,
        day: file,
        num: m[1],
        section: section.name,
        sectionIdx: section.idx,
        stem: m[2],
        options: [],
        answer: null,
        explanation: [],
        meaning: '',
        vocab: [],
      };
      mode = 'stem';
      continue;
    }
    if (!q) continue;

    if (mode === 'stem' && (m = line.match(/^\(([A-D])\)\s*(.*)$/))) {
      q.options.push({ letter: m[1], text: m[2] });
      continue;
    }
    if ((m = line.match(/^\*\*Đáp án:\*\*\s*\*\*\(([A-D])\)/))) {
      q.answer = m[1];
      mode = null;
      continue;
    }
    if (/^\*\*Giải thích:\*\*/.test(line)) { mode = 'exp'; continue; }
    if (/^\*\*Nghĩa câu:\*\*/.test(line)) { mode = 'meaning'; continue; }
    if (/^\*\*Từ vựng:\*\*/.test(line)) { mode = 'vocab'; continue; }

    if (mode === 'exp' && /^[*-]\s/.test(line)) {
      q.explanation.push(line.slice(2).trim());
    } else if (mode === 'meaning') {
      q.meaning += (q.meaning ? ' ' : '') + line;
    } else if (mode === 'vocab' && (m = line.match(VOCAB_RE))) {
      q.vocab.push({ word: m[1], pos: m[2], meaning: m[3].trim(), synonyms: m[4] || '' });
    } else if (mode === 'stem' && q.options.length === 0) {
      q.stem += ' ' + line;
    }
  }
  finish();

  // Chỉ giữ các phần có câu hỏi
  day.sections = day.sections
    .map((s) => ({ ...s, count: day.questions.filter((x) => x.sectionIdx === s.idx).length }))
    .filter((s) => s.count > 0);
  return day;
}

// ---------- Làm giàu dữ liệu câu hỏi (dùng trong tools/md2json.js) ----------

// Gắn nhãn dạng câu hỏi dựa vào giải thích và các lựa chọn
function tagQuestion(q) {
  const first = (q.explanation[0] || '').toLowerCase();
  const opts = q.options.map((o) => plainText(o.text).toLowerCase());
  const tags = [];

  const avgWords = opts.reduce((s, o) => s + o.split(/\s+/).length, 0) / (opts.length || 1);
  if (avgWords >= 5) return ['Điền câu vào đoạn văn'];

  // Nhãn "độc lập": giới từ / đại từ / trạng từ tần suất… thì không gắn thêm nhãn thì
  if (/giới từ/.test(first) && !/động từ/.test(first.split('giới từ')[0])) return ['Giới từ'];
  if (/đại từ/.test(first)) return ['Đại từ'];
  if (/trạng từ/.test(first) && !/bị động|chủ động/.test(first)) return ['Trạng từ'];

  if (/giả định|subjunctive/.test(first)) tags.push('Thức giả định');
  if (/mệnh lệnh|imperative/.test(first)) tags.push('Câu mệnh lệnh');
  if (/bị động|chủ động/.test(first)) tags.push('Chủ động / bị động');
  if (/thì |động từ chính|would have|điều kiện/.test(first)) tags.push('Chia thì');
  if (/to v|nguyên mẫu có/.test(first) && !tags.length) tags.push('To V / V-ing');

  // Các lựa chọn cùng gốc từ (consider / considerable / considered…) -> câu từ loại
  const single = opts.every((o) => /^[a-z-]+$/.test(o));
  const prefix = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
  const family = single && opts.length > 1 && opts.slice(1).every((o) => prefix(opts[0], o) >= 4);
  if (family && !tags.length) tags.push('Từ loại');

  if (!tags.length) tags.push('Từ vựng');
  return tags.slice(0, 2);
}

const CLUE_STOP = new Set(['that', 'you', 'the', 'and', 'has', 'have', 'are', 'was', 'were', 'being']);

// Dấu hiệu nhận biết: cụm trong `code` của phần giải thích có xuất hiện trong đề
function findClues(q) {
  const stem = plainText(q.stem).toLowerCase();
  const optionTexts = new Set(q.options.map((o) => plainText(o.text).toLowerCase()));
  const clues = new Set();
  q.explanation.forEach((e) => {
    for (const m of e.matchAll(/`([^`]+)`/g)) {
      const c = m[1].trim();
      const lc = c.toLowerCase();
      if (c.length < 3 || optionTexts.has(lc) || CLUE_STOP.has(lc) || c.includes('--')) continue;
      if (/\b(V|S|O)\d?\b|V-ing|V3|\+/.test(c)) continue;
      const re = new RegExp(`(^|[^a-z])${lc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`);
      if (re.test(stem)) clues.add(c);
    }
  });
  return [...clues];
}

function enrichDay(day) {
  day.questions.forEach((q) => {
    q.tags = tagQuestion(q);
    q.clues = findClues(q);
  });
  return day;
}

// Bỏ định dạng markdown, giữ chữ thuần (dùng cho đọc to / chép chính tả)
function plainText(md) {
  return String(md)
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// Trình hiển thị markdown đơn giản cho trang Ngữ pháp:
// tiêu đề, đoạn văn, danh sách, bảng, trích dẫn (mẹo), đường kẻ.
function renderMarkdown(md) {
  const lines = md.split(/\r?\n/);
  const toc = [];
  let html = '';
  let i = 0;

  const isSpecial = (t) =>
    /^#{1,4}\s/.test(t) || /^[*-]\s/.test(t) || /^\d+\.\s/.test(t) || t.startsWith('|') || t.startsWith('>') || t === '---';

  while (i < lines.length) {
    const t = lines[i].trim();
    let m;
    if (!t) { i++; continue; }

    if ((m = t.match(/^(#{1,4})\s+(.+)$/))) {
      const level = m[1].length;
      const id = 'g-' + i;
      if (level === 2) toc.push({ id, text: plainText(m[2]) });
      html += `<h${level + 1} id="${id}" class="md-h${level}">${inline(m[2])}</h${level + 1}>`;
      i++;
    } else if (t === '---') {
      html += '<hr>';
      i++;
    } else if (t.startsWith('>')) {
      const buf = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        buf.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      html += `<blockquote class="tip">${buf.map(inline).join('<br>')}</blockquote>`;
    } else if (t.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const row = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (!row.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(row);
        i++;
      }
      const [head, ...body] = rows;
      html += `<div class="table-wrap"><table class="md-table"><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>
        <tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    } else if (/^[*-]\s/.test(t) || /^\d+\.\s/.test(t)) {
      const ordered = /^\d+\.\s/.test(t);
      const re = ordered ? /^\s*\d+\.\s+/ : /^\s*[*-]\s+/;
      const items = [];
      while (i < lines.length && re.test(lines[i])) {
        const sub = /^\s{2,}/.test(lines[i]);
        items.push(`<li${sub ? ' class="sub"' : ''}>${inline(lines[i].replace(re, ''))}</li>`);
        i++;
      }
      html += ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`;
    } else {
      const buf = [];
      while (i < lines.length && lines[i].trim() && !isSpecial(lines[i].trim())) {
        buf.push(lines[i].trim());
        i++;
      }
      html += `<p>${inline(buf.join(' '))}</p>`;
    }
  }
  return { html, toc };
}

if (typeof module !== 'undefined') {
  module.exports = { parseDay, enrichDay, tagQuestion, findClues, inline, escapeHTML, plainText, renderMarkdown };
}
