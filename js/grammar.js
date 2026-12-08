// Phần Ngữ pháp: hiển thị lý thuyết (markdown trong trường "grammar" của file JSON).

function renderGrammar() {
  const day = currentDay();

  if (!day.grammar) {
    $main.innerHTML = emptyState('Chưa có nội dung ngữ pháp cho bài này',
      `Tạo file <code>source/grammar/${esc(day.id)}.md</code> rồi chạy <code>node tools/md2json.js ${esc(day.id)}</code> để cập nhật.`);
    return;
  }

  Store.markGrammarSeen(day.id);
  const { html, toc } = renderMarkdown(day.grammar);
  const qCount = day.questions.length;

  $main.innerHTML = `<div class="grammar-layout">
      ${toc.length ? `<nav class="card toc"><div class="toc-title">Nội dung</div>
        ${toc.map((t) => `<a href="#${t.id}" data-target="${t.id}">${esc(t.text)}</a>`).join('')}</nav>` : ''}
      <article class="card md">${html}
        <div class="next-steps">
          <button class="btn primary" id="goPractice">Làm ${qCount} câu bài tập →</button>
          <button class="btn" id="goVocab">Học từ vựng</button>
        </div>
      </article>
    </div>`;

  $main.querySelectorAll('.toc a').forEach((a) => {
    a.onclick = (e) => {
      e.preventDefault();
      document.getElementById(a.dataset.target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
  document.getElementById('goPractice').onclick = () => navigate('practice', 'quiz');
  document.getElementById('goVocab').onclick = () => navigate('vocab', 'flash');
}
