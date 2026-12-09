// Phần Bài tập: luyện tập theo phần, ôn câu sai, thi thử có tính giờ.

function sectionSelect(day) {
  return `<select id="secSel"><option value="all">Tất cả (${day.questions.length} câu)</option>
    ${day.sections.map((s) => `<option value="${s.idx}">${esc(s.name)} (${s.count} câu)</option>`).join('')}</select>`;
}

function pickQuestions(day, sec) {
  return sec === 'all' ? day.questions : day.questions.filter((q) => q.sectionIdx === Number(sec));
}

// Mô tả ngắn cho từng phần, dựa vào tên phần
function sectionDesc(name, count) {
  if (/part\s*6/i.test(name)) return `${count} câu điền vào đoạn văn (Part 6); đối chiếu giải thích, đáp án và nghĩa tiếng Việt.`;
  if (/tổng hợp/i.test(name)) return `${count} câu tổng hợp từ loại, từ vựng và ngữ pháp; đối chiếu giải thích và nghĩa tiếng Việt.`;
  return `${count} câu hoàn thành câu (Part 5); đối chiếu giải thích, đáp án và nghĩa tiếng Việt.`;
}

function lessonCard({ key, badge, title, desc, link }) {
  const last = Store.get('sectionScore', {})[key];
  const pct = last ? Math.round((last.correct / last.total) * 100) : 0;
  return `<button class="lesson-card" data-key="${esc(key)}">
    <div class="lc-top"><span class="lc-badge">${esc(badge)}</span><span class="lc-arrow" aria-hidden="true">↗</span></div>
    <h3 class="lc-title">${esc(title)}</h3>
    <p class="lc-desc">${esc(desc)}</p>
    ${last ? `<div class="lc-score"><div class="progress" role="img" aria-label="Lần gần nhất ${pct}%"><div class="bar ${pct >= 80 ? 'ok' : ''}" style="width:${pct}%"></div></div>
      <span>Lần gần nhất: <b>${last.correct}/${last.total}</b></span></div>` : ''}
    <span class="lc-link">${esc(link)} <span class="lc-go" aria-hidden="true">→</span></span>
  </button>`;
}

// ---------- Luyện tập ----------
function renderQuizSetup() {
  const day = currentDay();
  const cards = day.sections.map((s, i) => ({
    key: `${day.id}#${s.idx}`,
    sec: String(s.idx),
    badge: `Phần ${String(i + 1).padStart(2, '0')}`,
    title: s.name.replace(/^[IVX]+\.\s*/, ''),
    desc: sectionDesc(s.name, s.count),
    link: `Bài tập phần ${i + 1}`,
  }));
  cards.push({
    key: `${day.id}#all`,
    sec: 'all',
    badge: 'Tổng hợp',
    title: 'Toàn bộ bài học',
    desc: `Làm lần lượt cả ${day.questions.length} câu của ${lessonMeta(day.id).label.toLowerCase()}.`,
    link: 'Làm tất cả',
  });

  $main.innerHTML = `${sessionBanner('practice')}
    <div class="toolbar">
      <span class="muted">${esc(day.title)} · ${day.questions.length} câu</span>
      <label class="check"><input type="checkbox" id="shuf" ${Store.get('shuffle', false) ? 'checked' : ''}> Xáo trộn thứ tự câu hỏi</label>
    </div>
    <div class="lesson-grid">${cards.map(lessonCard).join('')}</div>`;

  bindSessionBanner();
  document.getElementById('shuf').onchange = (e) => Store.set('shuffle', e.target.checked);
  $main.querySelectorAll('.lesson-card').forEach((el) => {
    el.onclick = () => {
      const c = cards.find((x) => x.key === el.dataset.key);
      let qs = pickQuestions(day, c.sec);
      if (Store.get('shuffle', false)) qs = shuffle(qs);
      startPractice(qs, 'quiz', c.key, `${lessonMeta(day.id).label} · ${c.title}`);
    };
  });
}

function startPractice(questions, mode, key = null, title = '') {
  state.practice = { questions, idx: 0, answers: {}, mode, key, title, streak: 0 };
  savePracticeSession();
  renderPractice();
}

function renderPractice() {
  const p = state.practice;
  const n = p.questions.length;
  const q = p.questions[p.idx];
  const chosen = p.answers[q.id];
  const answered = Object.keys(p.answers).length;
  const correct = p.questions.filter((x) => p.answers[x.id] === x.answer).length;
  const last = p.idx === n - 1;

  $main.innerHTML = `
    <div class="row between">
      <button class="back-link" id="backList">← ${p.mode === 'review' ? 'Ôn câu sai' : 'Danh sách bài tập'}</button>
      ${p.title ? `<span class="muted small">${esc(p.title)}</span>` : ''}
    </div>
    <div class="progress" role="progressbar" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${p.idx + 1}">
      <div class="bar" style="width:${((p.idx + 1) / n) * 100}%"></div></div>
    <div class="meta">
      <span>Câu ${p.idx + 1} / ${n}</span>
      <span>${p.streak >= 2 ? `<span class="streak" title="Số câu đúng liên tiếp">🔥 ${p.streak} liên tiếp</span> · ` : ''}Đúng ${correct} / ${answered}</span>
    </div>
    ${questionCard(q, { chosen, reveal: !!chosen })}
    <div class="nav">
      <button class="btn" id="prev" ${p.idx === 0 ? 'disabled' : ''}>← Trước</button>
      <button class="btn primary" id="next">${last ? 'Xem kết quả' : 'Tiếp →'}</button>
    </div>`;

  const choose = (letter) => {
    if (p.answers[q.id] || !q.options.some((o) => o.letter === letter)) return;
    p.answers[q.id] = letter;
    const ok = recordAnswer(q, letter);
    p.streak = ok ? p.streak + 1 : 0;
    Sfx.play(ok);
    savePracticeSession();
    renderPractice();
    if (!ok) document.querySelector('.detail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const go = (d) => {
    if (d > 0 && last) return renderPracticeResult();
    const i = p.idx + d;
    if (i < 0 || i >= n) return;
    p.idx = i;
    savePracticeSession();
    renderPractice();
    window.scrollTo(0, 0);
  };

  $main.querySelectorAll('.opt').forEach((b) => (b.onclick = () => choose(b.dataset.letter)));
  document.getElementById('backList').onclick = rerender;
  document.getElementById('prev').onclick = () => go(-1);
  document.getElementById('next').onclick = () => go(1);
  state.onKey = (e) => {
    const l = letterFromKey(e);
    if (l) return choose(l);
    if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft') go(-1);
  };
}

// Đếm số câu sai theo dạng ngữ pháp
function tagBreakdown(questions) {
  const c = {};
  questions.forEach((q) => (q.tags || []).forEach((t) => { c[t] = (c[t] || 0) + 1; }));
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
}

function renderPracticeResult() {
  const p = state.practice;
  const n = p.questions.length;
  const correct = p.questions.filter((q) => p.answers[q.id] === q.answer).length;
  const missed = p.questions.filter((q) => p.answers[q.id] !== q.answer);
  const pct = Math.round((correct / n) * 100);
  state.onKey = null;
  Store.clearSession();
  if (p.key) {
    const scores = Store.get('sectionScore', {});
    scores[p.key] = { correct, total: n, date: Date.now() };
    Store.set('sectionScore', scores);
  }
  const weak = tagBreakdown(missed);

  $main.innerHTML = `<section class="card result">
      <h2>Kết quả${p.title ? `: ${esc(p.title)}` : ''}</h2>
      <p class="score">${correct}/${n} <small>(${pct}%)</small></p>
      <p class="muted">${pct === 100 ? 'Xuất sắc! Bạn đã trả lời đúng tất cả.' : pct >= 80 ? 'Rất tốt! Ôn lại vài câu sai là nắm chắc.' : pct >= 50 ? 'Khá ổn. Hãy xem kỹ giải thích các câu sai bên dưới.' : 'Nên đọc lại phần Ngữ pháp rồi làm lại nhé.'}</p>
      ${weak.length ? `<p class="weak"><span class="muted">Dạng sai nhiều:</span> ${weak.map(([t, k]) => `<span class="chip">${esc(t)} <b>${k}</b></span>`).join(' ')}</p>` : ''}
      <div class="row">
        <button class="btn primary" id="again">Làm lại</button>
        ${missed.length ? `<button class="btn" id="redoMissed">Làm lại ${missed.length} câu sai/bỏ qua</button>` : ''}
        ${pct < 50 && lessonMeta(state.dayId)?.hasGrammar ? '<button class="btn" id="toGrammar">Xem lại ngữ pháp</button>' : ''}
        <button class="btn" id="back">Quay lại</button>
      </div>
    </section>
    ${missed.length ? `<h3>Các câu sai hoặc bỏ qua</h3>${reviewList(missed, p.answers)}` : ''}`;

  document.getElementById('again').onclick = () => startPractice(p.questions, p.mode, p.key, p.title);
  const redo = document.getElementById('redoMissed');
  if (redo) redo.onclick = () => startPractice(missed, p.mode, null, `${p.title || 'Bài tập'} · câu sai`);
  const tg = document.getElementById('toGrammar');
  if (tg) tg.onclick = () => navigate('grammar');
  document.getElementById('back').onclick = rerender;
  window.scrollTo(0, 0);
}

// ---------- Ôn câu sai ----------
// Câu sai được nhóm theo bài; chỉ tải những bài có câu sai khi bắt đầu ôn.
function renderReviewSetup() {
  const ids = wrongIds();
  updateBadge();
  const banner = sessionBanner('practice');

  if (!ids.length) {
    $main.innerHTML = banner + emptyState('Chưa có câu sai nào',
      'Các câu bạn trả lời sai ở Luyện tập hoặc Thi thử sẽ được lưu ở đây. Khi ôn mà trả lời đúng, câu đó tự động được xóa khỏi danh sách.');
    bindSessionBanner();
    return;
  }

  const groups = state.index
    .map((m) => ({ meta: m, ids: ids.filter((id) => dayIdOf(id) === m.id) }))
    .filter((g) => g.ids.length)
    .sort((a, b) => (b.meta.id === state.dayId) - (a.meta.id === state.dayId)); // bài đang học lên đầu

  $main.innerHTML = `${banner}<section class="card setup">
      <h2>Bạn có <b>${ids.length}</b> câu cần ôn lại trong ${groups.length} bài</h2>
      <p class="muted">Trả lời đúng khi ôn thì câu đó tự động được xóa khỏi danh sách.</p>
      <div class="row">
        <button class="btn primary" data-review="all">Ôn tất cả (${ids.length} câu)</button>
        <button class="btn danger" id="clear">Xóa danh sách</button>
      </div>
    </section>
    <section class="card flush-card">
      ${groups.map((g) => `<div class="review-row">
        <span class="lc-badge">${esc(g.meta.label)}</span>
        <span class="review-topic">${esc(g.meta.topic)}${g.meta.id === state.dayId ? ' <span class="chip">đang học</span>' : ''}</span>
        <span class="muted">${g.ids.length} câu</span>
        <button class="btn" data-review="${esc(g.meta.id)}">Ôn bài này</button>
      </div>`).join('')}
    </section>`;

  bindSessionBanner();
  $main.querySelectorAll('[data-review]').forEach((b) => {
    b.onclick = async () => {
      const all = b.dataset.review === 'all';
      const pick = all ? ids : ids.filter((id) => dayIdOf(id) === b.dataset.review);
      b.disabled = true;
      b.textContent = 'Đang tải…';
      try {
        const qs = await loadQuestions(pick);
        const title = all ? 'Ôn tất cả câu sai' : `Ôn câu sai · ${lessonMeta(b.dataset.review).label}`;
        startPractice(shuffle(qs), 'review', null, title);
      } catch (err) {
        $main.innerHTML = emptyState('Không tải được bài học', esc(err.message));
      }
    };
  });
  document.getElementById('clear').onclick = () => {
    if (confirm('Xóa toàn bộ danh sách câu sai?')) { Store.clearWrong(); updateBadge(); renderReviewSetup(); }
  };
}

// ---------- Thi thử ----------
function renderExamSetup() {
  const day = currentDay();
  const total = day.questions.length;
  const counts = [10, 20].filter((c) => c < total);
  const history = Store.getHistory();

  $main.innerHTML = `${sessionBanner('exam')}<section class="card setup">
      <h2>${esc(day.title)}</h2>
      <p class="muted">Làm bài có giới hạn thời gian, đáp án chỉ hiện sau khi nộp bài. Rời trang giữa chừng thì bài thi được tạm dừng.</p>
      <div class="field-row">
        <label class="field"><span>Phần</span>${sectionSelect(day)}</label>
        <label class="field"><span>Số câu</span>
          <select id="count">${counts.map((c) => `<option value="${c}">${c} câu</option>`).join('')}
          <option value="all" selected>Tất cả</option></select></label>
        <label class="field"><span>Giây / câu</span>
          <input type="number" id="secs" min="10" max="300" value="36"></label>
      </div>
      <button class="btn primary" id="start">Bắt đầu thi</button>
    </section>
    ${history.length ? `<section class="card"><h3 class="flush">Lịch sử thi thử</h3>
      <div class="table-wrap"><table class="history"><thead><tr><th>Thời điểm</th><th>Bài</th><th>Điểm</th><th>Thời gian</th></tr></thead><tbody>
      ${history.map((h) => `<tr><td>${new Date(h.date).toLocaleString('vi-VN')}</td><td>${esc(h.day)}</td>
        <td><b>${h.score}/${h.total}</b></td><td>${fmtTime(h.seconds)}</td></tr>`).join('')}
      </tbody></table></div></section>` : ''}`;

  bindSessionBanner();
  document.getElementById('start').onclick = () => {
    const s = Store.getSession();
    if (s && s.type === 'exam' && !confirm('Bắt đầu bài mới sẽ bỏ bài thi đang tạm dừng. Tiếp tục?')) return;
    let qs = shuffle(pickQuestions(day, document.getElementById('secSel').value));
    const c = document.getElementById('count').value;
    if (c !== 'all') qs = qs.slice(0, Number(c));
    const secs = Math.min(300, Math.max(10, Number(document.getElementById('secs').value) || 36));
    startExam(qs, secs * qs.length, `Thi thử · ${lessonMeta(day.id).label}`);
  };
}

function startExam(questions, totalSeconds, title) {
  const now = Date.now();
  state.exam = {
    questions, idx: 0, answers: {}, title, total: totalSeconds,
    startAt: now, endAt: now + totalSeconds * 1000, submitted: false,
  };
  saveExamSession();
  renderExam();
  state.timer = setInterval(tickExam, 1000);
}

function resumeExam(questions, s) {
  const now = Date.now();
  state.exam = {
    questions, idx: Math.min(s.idx || 0, questions.length - 1), answers: s.answers || {}, title: s.title, total: s.total,
    startAt: now - (s.total - s.left) * 1000, endAt: now + s.left * 1000, submitted: false,
  };
  renderExam();
  state.timer = setInterval(tickExam, 1000);
}

function tickExam() {
  const ex = state.exam;
  if (!ex || ex.submitted) return;
  const left = (ex.endAt - Date.now()) / 1000;
  const el = document.getElementById('timer');
  if (el) {
    el.textContent = fmtTime(left);
    el.classList.toggle('low', left <= 60);
  }
  saveExamSession();
  if (left <= 0) submitExam(true);
}

function renderExam() {
  const ex = state.exam;
  const n = ex.questions.length;
  const q = ex.questions[ex.idx];
  const answered = Object.keys(ex.answers).length;
  const left = (ex.endAt - Date.now()) / 1000;

  $main.innerHTML = `
    <div class="card exam-bar">
      <span class="timer ${left <= 60 ? 'low' : ''}" id="timer" role="timer" aria-label="Thời gian còn lại">${fmtTime(left)}</span>
      <span class="muted">Đã làm ${answered}/${n}</span>
      <button class="btn primary" id="submit">Nộp bài</button>
    </div>
    <div class="grid exam-grid" aria-label="Chọn câu">${ex.questions.map((x, i) =>
      `<button data-i="${i}" class="${ex.answers[x.id] ? 'answered' : ''} ${i === ex.idx ? 'current' : ''}" aria-label="Câu ${i + 1}${ex.answers[x.id] ? ', đã làm' : ''}">${i + 1}</button>`).join('')}
    </div>
    ${questionCard(q, { chosen: ex.answers[q.id] })}
    <div class="nav">
      <button class="btn" id="prev" ${ex.idx === 0 ? 'disabled' : ''}>← Trước</button>
      <button class="btn" id="next" ${ex.idx === n - 1 ? 'disabled' : ''}>Tiếp →</button>
    </div>`;

  const go = (i) => {
    if (i < 0 || i >= n) return;
    ex.idx = i;
    saveExamSession();
    renderExam();
  };
  const choose = (letter) => {
    if (!q.options.some((o) => o.letter === letter)) return;
    ex.answers[q.id] = letter;
    saveExamSession();
    renderExam();
  };

  $main.querySelectorAll('.opt').forEach((b) => (b.onclick = () => choose(b.dataset.letter)));
  $main.querySelectorAll('.grid button').forEach((b) => (b.onclick = () => go(Number(b.dataset.i))));
  // Trên điện thoại lưới câu là một hàng cuộn ngang: giữ câu hiện tại trong tầm nhìn
  const grid = $main.querySelector('.exam-grid');
  const cur = grid.querySelector('.current');
  if (cur && grid.scrollWidth > grid.clientWidth) {
    grid.scrollLeft = cur.offsetLeft - grid.offsetLeft - (grid.clientWidth - cur.offsetWidth) / 2;
  }
  document.getElementById('prev').onclick = () => go(ex.idx - 1);
  document.getElementById('next').onclick = () => go(ex.idx + 1);
  document.getElementById('submit').onclick = () => {
    const missing = n - Object.keys(ex.answers).length;
    if (confirm(missing ? `Bạn còn ${missing} câu chưa làm. Nộp bài?` : 'Nộp bài?')) submitExam(false);
  };
  state.onKey = (e) => {
    const l = letterFromKey(e);
    if (l) return choose(l);
    if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(ex.idx + 1); }
    if (e.key === 'ArrowLeft') go(ex.idx - 1);
  };
}

function submitExam(timeUp) {
  const ex = state.exam;
  if (!ex || ex.submitted) return;
  ex.submitted = true;
  clearInterval(state.timer);
  state.timer = null;
  state.onKey = null;
  Store.clearSession();

  const n = ex.questions.length;
  const seconds = Math.min((Date.now() - ex.startAt) / 1000, ex.total);
  let correct = 0;
  ex.questions.forEach((q) => {
    if (recordAnswer(q, ex.answers[q.id], { badge: false })) correct++;
  });
  updateBadge();
  Store.addHistory({ date: Date.now(), day: lessonMeta(state.dayId)?.title || '', score: correct, total: n, seconds });
  const weak = tagBreakdown(ex.questions.filter((q) => ex.answers[q.id] !== q.answer));
  Sfx.play(correct / n >= 0.5);

  $main.innerHTML = `<section class="card result">
      <h2>Kết quả thi thử</h2>
      ${timeUp ? '<p class="verdict bad" role="status">⏰ Hết giờ: bài đã được nộp tự động.</p>' : ''}
      <p class="score">${correct}/${n} <small>(${Math.round((correct / n) * 100)}%) · ${fmtTime(seconds)}</small></p>
      ${weak.length ? `<p class="weak"><span class="muted">Dạng sai nhiều:</span> ${weak.map(([t, k]) => `<span class="chip">${esc(t)} <b>${k}</b></span>`).join(' ')}</p>` : ''}
      <div class="row">
        <button class="btn primary" id="again">Thi lại</button>
        <button class="btn" id="back">Quay lại</button>
      </div>
    </section>
    <h3>Xem lại bài làm <span class="muted">(bấm vào từng câu để xem giải thích)</span></h3>
    ${reviewList(ex.questions, ex.answers)}`;

  document.getElementById('again').onclick = () => startExam(shuffle(ex.questions), ex.total, ex.title);
  document.getElementById('back').onclick = () => { state.exam = null; rerender(); };
  window.scrollTo(0, 0);
}

// Lưu lại trạng thái thi khi đóng / tải lại trang
window.addEventListener('beforeunload', () => saveExamSession());
