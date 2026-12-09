// Phần Từ vựng: flashcard theo lịch ôn ngắt quãng, và danh sách từ.

// Gom từ vựng của bài (bỏ trùng), kèm câu ví dụ đã điền đáp án
function buildCards(day) {
  const seen = new Map();
  day.questions.forEach((q) => {
    const example = q.stem.replace(/-{3,}/, `**${answerText(q)}**`);
    q.vocab.forEach((v) => {
      const key = v.word.toLowerCase();
      if (!seen.has(key)) seen.set(key, { ...v, key, example, exampleText: fullSentence(q) });
    });
  });
  return [...seen.values()];
}

// Mô tả trạng thái ôn tập của một từ
function srsText(entry) {
  if (!entry || entry.box === 0) return entry ? 'Chưa nhớ' : 'Từ mới';
  const days = Math.ceil((entry.due - Date.now()) / 864e5);
  return days <= 0 ? `Hộp ${entry.box} · đến hạn ôn` : `Hộp ${entry.box} · ôn lại sau ${days} ngày`;
}

function cardMatches(c, filter, srs) {
  const e = srs[c.key];
  if (filter === 'unknown') return !e || e.box === 0;
  if (filter === 'due') return !e || e.box === 0 || Store.isDue(e);
  return true;
}

// ---------- Flashcard ----------
function startFlash() {
  state.flash = { cards: buildCards(currentDay()), idx: 0, flipped: false, filter: 'due', title: '' };
  renderFlash();
}

function renderFlash() {
  const f = state.flash;
  const srs = Store.getSrs();
  const cards = f.cards.filter((c) => cardMatches(c, f.filter, srs));
  const learned = f.cards.filter((c) => srs[c.key]?.box >= 1).length;
  const counts = {
    due: f.cards.filter((c) => cardMatches(c, 'due', srs)).length,
    unknown: f.cards.filter((c) => cardMatches(c, 'unknown', srs)).length,
    all: f.cards.length,
  };

  const toolbar = `${f.title ? `<p class="muted small">${esc(f.title)}</p>` : ''}
    <div class="toolbar">
      <div class="known-meter"><div class="progress" role="img" aria-label="Đã nhớ ${learned}/${f.cards.length} từ">
        <div class="bar ok" style="width:${(learned / f.cards.length) * 100}%"></div></div>
        <span class="muted">Đã nhớ ${learned}/${f.cards.length} từ</span></div>
      <div class="row">
        <div class="seg" id="flashFilter">
          ${[['due', 'Cần học', counts.due], ['unknown', 'Chưa nhớ', counts.unknown], ['all', 'Tất cả', counts.all]]
            .map(([k, l, n]) => `<button data-filter="${k}" class="${f.filter === k ? 'active' : ''}">${l} <span>${n}</span></button>`).join('')}
        </div>
        <button class="btn" id="shuffle">Xáo trộn</button>
      </div>
    </div>`;

  if (!cards.length) {
    $main.innerHTML = `${toolbar}<section class="card empty">
      <h2>🎉 Không còn từ nào cần học lúc này</h2>
      <p class="muted">Các từ đã nhớ sẽ tự quay lại khi đến hạn ôn (sau 1, 3, 7, 14, 30 ngày).</p>
      <button class="btn" id="showAll">Xem tất cả từ</button></section>`;
    document.getElementById('showAll').onclick = () => { f.filter = 'all'; f.idx = 0; renderFlash(); };
    bindFlashToolbar();
    state.onKey = null;
    return;
  }

  f.idx = Math.min(f.idx, cards.length - 1);
  const c = cards[f.idx];
  const entry = srs[c.key];

  $main.innerHTML = `${toolbar}
    <div class="flashcard ${f.flipped ? 'flipped' : ''}" id="card" role="button" tabindex="0" aria-label="Thẻ từ ${esc(c.word)}, bấm để lật">
      <div class="inner">
        <div class="face front">
          <div class="word">${esc(c.word)}</div>
          <div class="pos">(${esc(c.pos)})</div>
          <div class="face-actions">${speakBtn(c.word, `${ICON.volume} Phát âm`)}</div>
          <div class="srs-tag ${entry?.box >= 1 ? 'ok' : ''}">${srsText(entry)}</div>
          <div class="hint muted">Bấm vào thẻ<span class="kbd-only"> hoặc nhấn Space</span> để lật</div>
        </div>
        <div class="face back">
          <div class="fc-meaning">${esc(c.meaning)}</div>
          ${c.synonyms ? `<div class="syn">≈ ${esc(c.synonyms)}</div>` : ''}
          <div class="example">${inline(c.example)} ${speakBtn(c.exampleText)}</div>
        </div>
      </div>
    </div>
    <div class="meta"><span>Thẻ ${f.idx + 1} / ${cards.length}</span><span class="muted small kbd-only">Phím: Space lật · 1 chưa nhớ · 2 nhớ</span></div>
    <div class="nav flash-nav">
      <button class="btn" id="prev" ${f.idx === 0 ? 'disabled' : ''}>← Trước</button>
      <div class="row flash-marks">
        <button class="btn danger" id="unknown">Chưa nhớ</button>
        <button class="btn ok" id="known">${ICON.check} Nhớ</button>
      </div>
      <button class="btn" id="next" ${f.idx === cards.length - 1 ? 'disabled' : ''}>Sau →</button>
    </div>`;

  const go = (d) => {
    const i = f.idx + d;
    if (i < 0 || i >= cards.length) return;
    f.idx = i;
    f.flipped = false;
    renderFlash();
  };
  const flip = () => {
    f.flipped = !f.flipped;
    document.getElementById('card').classList.toggle('flipped', f.flipped);
  };
  const mark = (good) => {
    const e = Store.reviewWord(c.key, good);
    f.flipped = false;
    // Nếu thẻ vẫn còn trong bộ lọc thì sang thẻ sau; nếu không, thẻ biến mất nên giữ nguyên vị trí
    const stillShown = cardMatches(c, f.filter, Store.getSrs());
    if (stillShown && f.idx < cards.length - 1) f.idx++;
    if (good) toast(`"${c.word}": ${srsText(e)}`);
    renderFlash();
  };

  const card = document.getElementById('card');
  card.onclick = (e) => { if (!e.target.closest('[data-speak]')) flip(); };
  card.onkeydown = (e) => { if (e.key === 'Enter') flip(); };
  document.getElementById('prev').onclick = () => go(-1);
  document.getElementById('next').onclick = () => go(1);
  document.getElementById('known').onclick = () => mark(true);
  document.getElementById('unknown').onclick = () => mark(false);
  bindFlashToolbar();
  state.onKey = (e) => {
    if (e.key === ' ') { e.preventDefault(); flip(); }
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === '1') mark(false);
    if (e.key === '2') mark(true);
  };
}

function bindFlashToolbar() {
  const f = state.flash;
  document.getElementById('flashFilter').onclick = (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    f.filter = b.dataset.filter;
    f.idx = 0;
    f.flipped = false;
    renderFlash();
  };
  document.getElementById('shuffle').onclick = () => {
    f.cards = shuffle(f.cards);
    f.idx = 0;
    f.flipped = false;
    renderFlash();
  };
}

// ---------- Danh sách từ ----------
function renderVocabList() {
  const cards = buildCards(currentDay());
  const view = { q: '', filter: 'all' };

  $main.innerHTML = `<div class="toolbar">
      <input type="search" id="vSearch" class="search" placeholder="Tìm từ, nghĩa hoặc từ đồng nghĩa…" aria-label="Tìm từ">
      <select id="vFilter" aria-label="Lọc">
        <option value="all">Tất cả</option>
        <option value="unknown">Chưa nhớ</option>
        <option value="known">Đã nhớ</option>
      </select>
    </div>
    <section class="card flush-card"><div class="table-wrap"><table class="vocab vocab-list">
      <thead><tr><th></th><th>Từ</th><th>Nghĩa</th><th class="syn-col">Đồng nghĩa</th><th class="srs-col">Lịch ôn</th><th title="Đã nhớ">Nhớ</th></tr></thead>
      <tbody id="vBody"></tbody></table></div></section>
    <p class="muted center" id="vCount"></p>`;

  const draw = () => {
    const srs = Store.getSrs();
    const q = view.q.toLowerCase();
    const isKnown = (c) => srs[c.key]?.box >= 1;
    const rows = cards.filter((c) =>
      (!q || [c.word, c.meaning, c.synonyms].some((s) => s.toLowerCase().includes(q))) &&
      (view.filter === 'all' || (view.filter === 'known') === isKnown(c)));

    document.getElementById('vBody').innerHTML = rows.map((c) => `<tr>
        <td>${speakBtn(c.word)}</td>
        <td><b>${esc(c.word)}</b> <span class="pos">(${esc(c.pos)})</span></td>
        <td>${esc(c.meaning)}</td>
        <td class="syn-col muted">${esc(c.synonyms)}</td>
        <td class="srs-col muted small">${srsText(srs[c.key])}</td>
        <td><input type="checkbox" data-key="${esc(c.key)}" ${isKnown(c) ? 'checked' : ''} aria-label="Đã nhớ ${esc(c.word)}"></td>
      </tr>`).join('') || '<tr><td colspan="6" class="center muted">Không có từ phù hợp</td></tr>';
    document.getElementById('vCount').textContent = `${rows.length} / ${cards.length} từ`;
  };

  document.getElementById('vSearch').oninput = (e) => { view.q = e.target.value.trim(); draw(); };
  document.getElementById('vFilter').onchange = (e) => { view.filter = e.target.value; draw(); };
  document.getElementById('vBody').onchange = (e) => {
    if (e.target.dataset.key) { Store.reviewWord(e.target.dataset.key, e.target.checked); draw(); }
  };
  draw();
}
