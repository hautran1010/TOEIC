// Chuyển file bài học Markdown sang dữ liệu cho trang web.
//
// Cách dùng (chạy trong thư mục dự án):
//   node tools/md2json.js            -> chuyển tất cả file trong source/
//   node tools/md2json.js NGAY28     -> chỉ chuyển NGAY28
//
// Đầu vào : source/NGAYxx.md          (câu hỏi, bắt buộc)
//           source/grammar/NGAYxx.md  (lý thuyết ngữ pháp, không bắt buộc)
// Đầu ra  : data/NGAYxx.json, data/days.json (mục lục)
//           data/js/*.js  (bản sao dạng script để mở index.html bằng double-click)

const fs = require('fs');
const path = require('path');
const { parseDay, enrichDay } = require('../js/parser.js');

const root = path.join(__dirname, '..');
const srcDir = path.join(root, 'source');
const outDir = path.join(root, 'data');
const jsDir = path.join(outDir, 'js');

const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true });

const args = process.argv.slice(2).map((n) => n.replace(/\.md$/i, ''));
const names = args.length
  ? args
  : fs.readdirSync(srcDir).filter((f) => /\.md$/i.test(f)).map((f) => f.replace(/\.md$/i, ''));

fs.mkdirSync(jsDir, { recursive: true });
let failed = false;

for (const name of names.sort(natural)) {
  const mdPath = path.join(srcDir, name + '.md');
  if (!fs.existsSync(mdPath)) {
    console.error(`✗ Không tìm thấy ${path.relative(root, mdPath)}`);
    failed = true;
    continue;
  }

  const day = enrichDay(parseDay(fs.readFileSync(mdPath, 'utf8'), name));
  const grammarPath = path.join(srcDir, 'grammar', name + '.md');
  day.id = name;
  delete day.file;
  day.grammar = fs.existsSync(grammarPath) ? fs.readFileSync(grammarPath, 'utf8') : '';

  const incomplete = day.questions.filter((q) => !q.explanation.length || !q.meaning || !q.vocab.length);
  fs.writeFileSync(path.join(outDir, name + '.json'), JSON.stringify(day, null, 2) + '\n', 'utf8');

  console.log(`✓ ${name}.json — ${day.questions.length} câu, ${day.sections.length} phần, ` +
    `ngữ pháp: ${day.grammar ? 'có' : 'chưa có'}`);
  incomplete.forEach((q) => console.warn(`  ! Câu ${q.num} (${q.section}) thiếu giải thích / nghĩa / từ vựng`));
}

// "CHIA ĐỘNG TỪ (LUYỆN TẬP)" -> "Chia động từ (luyện tập)"
function topicFrom(title) {
  let t = title.replace(/^NGÀY\s*\d+\s*[-–—:]\s*/i, '').trim() || title;
  if (t === t.toUpperCase()) t = t.toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Mục lục tóm tắt mọi bài trong data/ (web chỉ tải chi tiết khi mở bài)
const files = fs.readdirSync(outDir).filter((f) => /\.json$/i.test(f) && f !== 'days.json');
const days = files.map((file) => {
  const d = JSON.parse(fs.readFileSync(path.join(outDir, file), 'utf8'));
  d.id = d.id || file.replace(/\.json$/i, '');
  return { file, d };
});

const index = days.map(({ file, d }) => {
  const num = Number((d.id.match(/\d+/) || [0])[0]);
  const words = [...new Set(d.questions.flatMap((q) => q.vocab.map((v) => v.word.toLowerCase())))];
  const qtags = {};
  d.questions.forEach((q) => { qtags[q.id] = q.tags || []; });
  return {
    id: d.id,
    file,
    num,
    label: num ? `Ngày ${num}` : d.id,
    title: d.title,
    topic: topicFrom(d.title),
    questions: d.questions.length,
    sections: d.sections.length,
    hasGrammar: Boolean(d.grammar),
    words,
    qtags,
  };
}).sort((a, b) => a.num - b.num || natural(a.id, b.id));

fs.writeFileSync(path.join(outDir, 'days.json'), JSON.stringify(index, null, 2) + '\n', 'utf8');

// Bản script cho chế độ mở file trực tiếp (file://), nơi trình duyệt chặn fetch
for (const f of fs.readdirSync(jsDir)) fs.unlinkSync(path.join(jsDir, f));
fs.writeFileSync(path.join(jsDir, 'index.js'), `window.TOEIC_INDEX = ${JSON.stringify(index)};\n`, 'utf8');
for (const { d } of days) {
  fs.writeFileSync(path.join(jsDir, d.id + '.js'),
    `(window.TOEIC_DAYS = window.TOEIC_DAYS || {})[${JSON.stringify(d.id)}] = ${JSON.stringify(d)};\n`, 'utf8');
}

console.log(`days.json: ${index.length} bài (${index.map((x) => x.id).join(', ')})`);
process.exitCode = failed ? 1 : 0;
