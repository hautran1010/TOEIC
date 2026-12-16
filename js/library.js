// Thư viện bài học: lưới thẻ tất cả bài, tìm kiếm, lọc, tiến độ từng bài.
// Tiến độ được tính từ dữ liệu đã lưu, không cần tải chi tiết bài.

const STEP_INFO = {
  grammar: { label: 'Ngữ pháp', section: 'grammar' },
  practice: { label: 'Bài tập', section: 'practice' },
  vocab: { label: 'Từ vựng', section: 'vocab' },
  listen: { label: 'Nghe', section: 'listen' },
};

function lessonProgress(meta, cache = {}) {
  const pre = meta.id + '#';
  const results = cache.results || Store.getResults();
  const known = cache.known || Store.getKnown();
  const dict = cache.dict || Store.get('dictation', {});
  const seen = cache.seen || Store.get('grammarSeen', {});

  let answered = 0;
  let correct = 0;
  for (const [id, ok] of Object.entries(results)) {
    if (id.startsWith(pre)) { answered++; if (ok) correct++; }
  }
  const dictDone = Object.entries(dict).filter(([id, s]) => id.startsWith(pre) && s >= 90).length;
  const wordsKnown = meta.words.filter((w) => known.has(w)).length;
  const pct = (a, b) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0);

  const steps = [];
  if (meta.hasGrammar) steps.push({ key: 'grammar', pct: seen[meta.id] ? 100 : 0, text: seen[meta.id] ? 'Đã đọc' : 'Chưa đọc' });
  steps.push({ key: 'practice', pct: pct(answered, meta.questions), text: answered ? `${correct}/${answered} câu đúng` : `${meta.questions} câu` });
  steps.push({ key: 'vocab', pct: pct(wordsKnown, meta.words.length), text: `${wordsKnown}/${meta.words.length} từ` });
  steps.push({ key: 'listen', pct: pct(dictDone, meta.questions), text: `${dictDone}/${meta.questions} câu` });

  const overall = Math.round(steps.reduce((s, x) => s + x.pct, 0) / steps.length);
  const status = overall === 0 ? 'new' : overall >= 80 ? 'done' : 'doing';
  const nextStep = steps.find((s) => s.pct < 100) || steps[0];
  const accuracy = answered ? Math.round((correct / answered) * 100) : null;
  return { steps, overall, status, nextStep, accuracy };
}

const STATUS_LABEL = { new: 'Chưa học', doing: 'Đang học', done: 'Hoàn thành' };

// Mở bài: đi thẳng tới bước chưa hoàn thành đầu tiên
function openLesson(id) {
  const meta = lessonMeta(id);
  if (!meta) return;
  const p = lessonProgress(meta);
  navigate(STEP_INFO[p.nextStep.key].section, undefined, { dayId: id });
}

function renderLibrary() {
  const view = Object.assign({ q: '', status: 'all', shown: 24 }, state.libView);
  state.libView = view;

  const cache = {
    results: Store.getResults(),
    known: Store.getKnown(),
    dict: Store.get('dictation', {}),
    seen: Store.get('grammarSeen', {}),
  };
  const all = state.index.map((meta) => ({ meta, prog: lessonProgress(meta, cache) }));
  const count = (s) => all.filter((x) => x.prog.status === s).length;
  const last = lessonMeta(Store.get('day', ''));
  const lastProg = last && all.find((x) => x.meta.id === last.id).prog;
  const totalQ = all.reduce((s, x) => s + x.meta.questions, 0);
  const doneQ = Object.keys(cache.results).length;

  const srs = Store.getSrs();
  const due = Object.values(srs).filter((e) => Store.isDue(e)).length;
  const session = Store.getSession();

  $main.innerHTML = `
    <section class="lib-stats">
      <div class="stat"><b>${state.index.length}</b><span>bài học</span></div>
      <div class="stat"><b>${count('done')}</b><span>hoàn thành</span></div>
      <div class="stat"><b>${doneQ}<small>/${totalQ}</small></b><span>câu đã làm</span></div>
      <button class="stat link ${wrongCount() ? 'warn' : ''}" data-jump="review"><b>${wrongCount()}</b><span>câu sai cần ôn →</span></button>
      <button class="stat link ${due ? 'warn' : ''}" data-jump="due"><b>${due}</b><span>từ đến hạn ôn →</span></button>
    </section>

    ${session ? sessionBanner() : ''}

    ${last && !session ? `<section class="continue card">
      <div>
        <div class="cl-label">Tiếp tục học</div>
        <div class="continue-title"><span class="lc-badge">${esc(last.label)}</span> ${esc(last.topic)}</div>
        <div class="muted">Bước tiếp theo: <b>${STEP_INFO[lastProg.nextStep.key].label}</b> · Tiến độ ${lastProg.overall}%</div>
      </div>
      <button class="btn primary" id="continueBtn">Học tiếp →</button>
    </section>` : ''}

    <div class="toolbar">
      <input type="search" id="libSearch" class="search" placeholder="Tìm theo số ngày hoặc chủ đề… (vd: 27, bị động)" value="${esc(view.q)}">
      <div class="seg" id="libFilter">
        ${[['all', 'Tất cả', all.length], ['new', 'Chưa học', count('new')], ['doing', 'Đang học', count('doing')], ['done', 'Hoàn thành', count('done')]]
          .map(([k, l, n]) => `<button data-status="${k}" class="${view.status === k ? 'active' : ''}">${l} <span>${n}</span></button>`).join('')}
      </div>
    </div>
    <div class="lesson-grid" id="libGrid"></div>
    <div class="center" id="libMore"></div>`;

  const draw = () => {
    const q = view.q.toLowerCase().trim();
    const list = all.filter(({ meta, prog }) =>
      (view.status === 'all' || prog.status === view.status) &&
      (!q || `${meta.label} ${meta.id} ${meta.topic} ${meta.title}`.toLowerCase().includes(q)));

    document.getElementById('libGrid').innerHTML = list.slice(0, view.shown).map(libraryCard).join('')
      || '<p class="muted">Không có bài nào phù hợp.</p>';
    document.getElementById('libMore').innerHTML = list.length > view.shown
      ? `<button class="btn" id="moreBtn">Xem thêm ${Math.min(24, list.length - view.shown)} bài (còn ${list.length - view.shown})</button>` : '';
    const more = document.getElementById('moreBtn');
    if (more) more.onclick = () => { view.shown += 24; draw(); };
  };

  document.getElementById('libSearch').oninput = (e) => { view.q = e.target.value; view.shown = 24; draw(); };
  document.getElementById('libFilter').onclick = (e) => {
    const b = e.target.closest('button[data-status]');
    if (!b) return;
    view.status = b.dataset.status;
    view.shown = 24;
    document.querySelectorAll('#libFilter button').forEach((x) => x.classList.toggle('active', x === b));
    draw();
  };
  document.getElementById('libGrid').onclick = (e) => {
    const card = e.target.closest('.lesson-card');
    if (card) openLesson(card.dataset.id);
  };
  const cont = document.getElementById('continueBtn');
  if (cont) cont.onclick = () => openLesson(last.id);
  bindSessionBanner();
  $main.querySelectorAll('[data-jump]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.jump === 'review') return navigate('practice', 'review', { dayId: state.dayId || state.index[0].id });
      startDueReview();
    };
  });
  draw();
}

// Ôn các từ đến hạn của mọi bài (chỉ tải những bài có từ đến hạn)
async function startDueReview() {
  const srs = Store.getSrs();
  const dueKeys = new Set(Object.keys(srs).filter((k) => Store.isDue(srs[k])));
  if (!dueKeys.size) { toast('Chưa có từ nào đến hạn ôn. Học flashcard để bắt đầu lịch ôn!'); return; }
  const metas = state.index.filter((m) => m.words.some((w) => dueKeys.has(w)));
  await navigate('vocab', 'flash', { dayId: state.dayId || metas[0].id });
  const days = await Promise.all(metas.map((m) => ensureDay(m.id)));
  const seen = new Set();
  const cards = days.flatMap(buildCards).filter((c) => dueKeys.has(c.key) && !seen.has(c.key) && seen.add(c.key));
  state.flash = { cards: shuffle(cards), idx: 0, flipped: false, filter: 'all', title: `Ôn ${cards.length} từ đến hạn (mọi bài)` };
  renderFlash();
}

// ---------- Thống kê ----------
function renderStats() {
  const results = Store.getResults();
  const tagOf = {};
  state.index.forEach((m) => Object.assign(tagOf, m.qtags || {}));

  const byTag = {};
  let answered = 0;
  let correct = 0;
  for (const [id, ok] of Object.entries(results)) {
    if (!tagOf[id]) continue;
    answered++;
    if (ok) correct++;
    tagOf[id].forEach((t) => {
      byTag[t] = byTag[t] || { tag: t, n: 0, ok: 0, total: 0 };
      byTag[t].n++;
      if (ok) byTag[t].ok++;
    });
  }
  Object.values(tagOf).flat().forEach((t) => { byTag[t] = byTag[t] || { tag: t, n: 0, ok: 0, total: 0 }; byTag[t].total++; });

  const rows = Object.values(byTag)
    .map((r) => ({ ...r, pct: r.n ? Math.round((r.ok / r.n) * 100) : null }))
    .sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101) || b.total - a.total);
  const weakest = rows.find((r) => r.n >= 2 && r.pct < 70);
  const history = Store.getHistory();
  const srs = Store.getSrs();
  const learned = Object.values(srs).filter((e) => e.box >= 1).length;
  const mastered = Object.values(srs).filter((e) => e.box >= 4).length;

  if (!answered) {
    $main.innerHTML = emptyState('Chưa có dữ liệu thống kê',
      'Làm bài tập ở bất kỳ bài học nào, thống kê độ chính xác theo từng dạng ngữ pháp sẽ hiện ở đây.');
    return;
  }

  $main.innerHTML = `
    <section class="lib-stats">
      <div class="stat"><b>${answered}</b><span>câu đã làm</span></div>
      <div class="stat"><b>${Math.round((correct / answered) * 100)}%</b><span>độ chính xác</span></div>
      <div class="stat"><b>${learned}</b><span>từ đang học</span></div>
      <div class="stat"><b>${mastered}</b><span>từ đã thuộc lâu</span></div>
      <div class="stat"><b>${history.length}</b><span>lần thi thử</span></div>
    </section>

    ${weakest ? `<section class="card insight">
      <div><div class="cl-label">Nên ôn tiếp</div>
        <div class="resume-title">${esc(weakest.tag)}</div>
        <div class="muted">Bạn mới đúng ${weakest.ok}/${weakest.n} câu dạng này (${weakest.pct}%).</div></div>
      <button class="btn primary" data-tag="${esc(weakest.tag)}">Luyện dạng này →</button>
    </section>` : ''}

    <section class="card">
      <h3 class="flush">Độ chính xác theo dạng câu hỏi</h3>
      <p class="muted small">Sắp xếp từ yếu đến mạnh. Mỗi câu được tính theo lần trả lời gần nhất.</p>
      <div class="table-wrap"><table class="tag-table">
        <thead><tr><th>Dạng</th><th>Đã làm</th><th class="bar-col">Độ chính xác</th><th></th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td><b>${esc(r.tag)}</b></td>
          <td class="muted">${r.n}/${r.total}</td>
          <td class="bar-col">${r.pct === null ? '<span class="muted">chưa làm</span>' : `<div class="hbar" title="${esc(r.tag)}: đúng ${r.ok}/${r.n} câu (${r.pct}%)">
              <div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(r.pct, 2)}%"></div></div>
              <span class="hbar-val">${r.pct}%</span></div>`}</td>
          <td><button class="btn small" data-tag="${esc(r.tag)}">Luyện</button></td>
        </tr>`).join('')}</tbody>
      </table></div>
    </section>

    ${history.length ? `<section class="card"><h3 class="flush">Lịch sử thi thử</h3>
      <div class="table-wrap"><table class="history"><thead><tr><th>Thời điểm</th><th>Bài</th><th>Điểm</th><th>Thời gian</th></tr></thead><tbody>
      ${history.map((h) => `<tr><td>${new Date(h.date).toLocaleString('vi-VN')}</td><td>${esc(h.day)}</td>
        <td><b>${h.score}/${h.total}</b> <span class="muted">(${Math.round((h.score / h.total) * 100)}%)</span></td><td>${fmtTime(h.seconds)}</td></tr>`).join('')}
      </tbody></table></div></section>` : ''}`;

  $main.querySelectorAll('[data-tag]').forEach((b) => (b.onclick = () => startTagPractice(b.dataset.tag)));
}

// Luyện các câu cùng một dạng, lấy từ mọi bài (ưu tiên câu sai / chưa làm)
async function startTagPractice(tag) {
  const results = Store.getResults();
  const ids = state.index.flatMap((m) => Object.entries(m.qtags || {}).filter(([, t]) => t.includes(tag)).map(([id]) => id));
  if (!ids.length) return;
  const score = (id) => (results[id] === 0 ? 0 : results[id] === undefined ? 1 : 2);
  const pick = shuffle(ids).sort((a, b) => score(a) - score(b)).slice(0, 20);
  const qs = await loadQuestions(pick);
  await navigate('practice', 'quiz', { dayId: state.dayId || dayIdOf(pick[0]) });
  startPractice(shuffle(qs), 'quiz', null, `Luyện dạng: ${tag}`);
}

// ---------- Cài đặt ----------
function renderSettings() {
  const theme = Theme.get();
  $main.innerHTML = `
    <section class="card setup">
      <h3 class="flush">Giao diện</h3>
      <div class="seg" id="themeSeg">
        ${[['auto', 'Theo hệ thống'], ['light', 'Sáng'], ['dark', 'Tối']].map(([k, l]) =>
          `<button data-theme-set="${k}" class="${theme === k ? 'active' : ''}">${l}</button>`).join('')}
      </div>
      <label class="check"><input type="checkbox" id="soundChk" ${Sfx.enabled() ? 'checked' : ''}> Âm thanh khi trả lời đúng / sai</label>
    </section>
${Lock.config() ? `
    <section class="card setup">
      <h3 class="flush">Mật khẩu</h3>
      <p class="muted">Trình duyệt này đang nhớ mật khẩu. Bấm "Khóa lại" để phải nhập lại mật khẩu ở lần mở sau (nên dùng trên máy lạ).</p>
      <div class="row"><button class="btn" id="lockBtn">Khóa lại</button></div>
    </section>` : ''}

    <section class="card setup">
      <h3 class="flush">Giọng đọc</h3>
      ${Speech.controlsHTML()}
      <div class="row" style="margin-top:12px"><button class="btn" data-speak="The release of the earnings report will be delayed.">${ICON.volume} Nghe thử</button></div>
    </section>

    <section class="card setup">
      <h3 class="flush">Sao lưu tiến độ</h3>
      <p class="muted">Tiến độ được lưu trong trình duyệt này. Hãy tải file sao lưu định kỳ, hoặc để chuyển sang máy / trình duyệt khác.</p>
      <div class="row">
        <button class="btn primary" id="exportBtn">Tải file sao lưu</button>
        <label class="btn file-btn">Khôi phục từ file<input type="file" id="importFile" accept="application/json,.json" hidden></label>
        <button class="btn danger" id="resetBtn">Xóa toàn bộ tiến độ</button>
      </div>
    </section>`;

  Speech.bindControls();
  document.getElementById('themeSeg').onclick = (e) => {
    const b = e.target.closest('[data-theme-set]');
    if (!b) return;
    Theme.set(b.dataset.themeSet);
    updateThemeButton();
    renderSettings();
  };
  const lockBtn = document.getElementById('lockBtn');
  if (lockBtn) lockBtn.onclick = () => Lock.lock();
  document.getElementById('soundChk').onchange = (e) => { Store.set('sound', e.target.checked); if (e.target.checked) Sfx.play(true); };
  document.getElementById('exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(Store.exportAll(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `toeic-tien-do-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Đã tải file sao lưu');
  };
  document.getElementById('importFile').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      if (!confirm('Khôi phục sẽ ghi đè tiến độ hiện tại bằng dữ liệu trong file. Tiếp tục?')) return;
      Store.importAll(backup);
      toast('Đã khôi phục tiến độ');
      setTimeout(() => location.reload(), 600);
    } catch (err) {
      toast(err.message || 'File không hợp lệ');
    }
  };
  document.getElementById('resetBtn').onclick = () => {
    if (!confirm('Xóa TOÀN BỘ tiến độ (câu sai, từ đã nhớ, lịch sử thi…)? Không thể hoàn tác.')) return;
    if (!confirm('Bạn chắc chắn chứ? Nên tải file sao lưu trước.')) return;
    Store.resetAll();
    location.reload();
  };
}

function libraryCard({ meta, prog }) {
  const action = prog.status === 'new' ? 'Bắt đầu học'
    : prog.status === 'done' ? 'Ôn lại bài'
      : `Tiếp tục: ${STEP_INFO[prog.nextStep.key].label}`;
  return `<button class="lesson-card ${meta.id === state.dayId ? 'is-current' : ''}" data-id="${esc(meta.id)}">
    <div class="lc-top">
      <span class="lc-badge">${esc(meta.label)}</span>
      <span class="status status-${prog.status}">${STATUS_LABEL[prog.status]}</span>
    </div>
    <h3 class="lc-title">${esc(meta.topic)}</h3>
    <p class="lc-desc">${meta.questions} câu bài tập · ${meta.words.length} từ vựng${meta.hasGrammar ? ' · có lý thuyết ngữ pháp' : ''}${
      prog.accuracy !== null ? ` · đúng ${prog.accuracy}%` : ''}</p>
    <div class="lc-steps">${prog.steps.map((s) => `<div class="lc-step" title="${STEP_INFO[s.key].label}: ${esc(s.text)}">
        <div class="progress"><div class="bar ${s.pct >= 100 ? 'ok' : ''}" style="width:${s.pct}%"></div></div>
        <span>${STEP_INFO[s.key].label}</span></div>`).join('')}
    </div>
    <span class="lc-link">${action} <span class="lc-go">→</span></span>
  </button>`;
}
