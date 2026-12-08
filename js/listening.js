// Phần Nghe: chép chính tả (dictation) và nghe từng câu.

function listenItems(day) {
  return day.questions.map((q) => ({
    id: q.id,
    num: q.num,
    section: q.section,
    text: fullSentence(q),
    meaning: plainText(q.meaning),
  }));
}

const speechWarning = () => Speech.supported ? '' :
  '<p class="verdict bad">Trình duyệt này không hỗ trợ đọc văn bản. Hãy dùng Chrome hoặc Edge bản mới.</p>';

// ---------- So sánh câu ----------
const splitWords = (text) => text.split(/[\s—–]+/).filter(Boolean);
const normWord = (w) => w.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9'%]/g, '');

// So khớp từng từ (LCS): trả về danh sách {type: ok|miss|extra, word}
function diffWords(target, typed) {
  const a = splitWords(target).filter((w) => normWord(w));
  const b = splitWords(typed).filter((w) => normWord(w));
  const A = a.map(normWord);
  const B = b.map(normWord);
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && A[i] === B[j]) { ops.push({ type: 'ok', word: a[i] }); i++; j++; }
    else if (j >= b.length || (i < a.length && dp[i + 1][j] >= dp[i][j + 1])) { ops.push({ type: 'miss', word: a[i] }); i++; }
    else { ops.push({ type: 'extra', word: b[j] }); j++; }
  }
  const ok = ops.filter((o) => o.type === 'ok').length;
  const extra = ops.filter((o) => o.type === 'extra').length;
  const score = a.length ? Math.max(0, Math.round(((ok - extra * 0.5) / a.length) * 100)) : 0;
  return { ops, score, perfect: ok === a.length && extra === 0 };
}

// Chia câu dài thành các đoạn ngắn để nghe lần lượt
function chunkSentence(text, max = 7) {
  const words = splitWords(text);
  const chunks = [];
  let cur = [];
  words.forEach((w) => {
    cur.push(w);
    if (cur.length >= max || /[,;:.?!)]$/.test(w)) { chunks.push(cur.join(' ')); cur = []; }
  });
  if (cur.length) chunks.push(cur.join(' '));
  return chunks;
}

// Gợi ý: hiện nguyên `reveal` từ đầu, các từ còn lại chỉ hiện chữ cái đầu
function maskSentence(text, reveal = 0) {
  return splitWords(text).map((w, i) => (i < reveal ? w :
    w.replace(/[A-Za-z0-9]/g, (ch, idx) => (idx === w.search(/[A-Za-z0-9]/) ? ch : '_')))).join(' ');
}

// ---------- Chép chính tả ----------
function startDictation() {
  state.dict = { items: listenItems(currentDay()), idx: 0, hint: false, reveal: 0, result: null, input: '' };
  renderDictation();
}

function renderDictation() {
  const d = state.dict;
  const n = d.items.length;
  const it = d.items[d.idx];
  const best = Store.get('dictation', {});
  const autoplay = Store.get('autoplay', true);

  let resultHTML = '';
  if (d.result) {
    const r = d.result;
    const words = r.ops.map((o) => `<span class="w-${o.type}">${esc(o.word)}</span>`).join(' ');
    resultHTML = `<div class="dict-result">
      ${r.revealed ? '<p class="verdict">Đáp án</p>'
        : `<p class="verdict ${r.perfect ? 'ok' : r.score >= 70 ? 'mid' : 'bad'}">${r.perfect ? '✓ Hoàn hảo!' : `Chính xác ${r.score}%`}</p>`}
      ${r.revealed ? '' : `<div class="diff">${words}</div>
        <p class="legend muted"><span class="w-ok">đúng</span> <span class="w-miss">thiếu / sai</span> <span class="w-extra">thừa</span></p>`}
      <h3>Câu đầy đủ ${speakBtn(it.text)}</h3>
      <p class="answer-text">${esc(it.text)}</p>
      <h3>Nghĩa</h3><p class="meaning">${esc(it.meaning)}</p>
    </div>`;
  }

  $main.innerHTML = `${speechWarning()}
    <div class="progress"><div class="bar" style="width:${((d.idx + 1) / n) * 100}%"></div></div>
    <div class="meta"><span>Câu ${d.idx + 1} / ${n}</span><span>${esc(it.section)} · Câu ${it.num}</span></div>
    <article class="card listen-card">
      <div class="listen-top">
        <div class="play-row">
          <button class="btn primary play" id="play">${ICON.play} Nghe</button>
          <button class="btn" id="slow">${ICON.slow} Nghe chậm</button>
        </div>
        ${Speech.controlsHTML()}
      </div>
      <div class="chunks"><span class="muted">Nghe từng đoạn:</span>
        ${chunkSentence(it.text).map((c, i) => `<button class="chip-btn" data-speak="${esc(c)}">${i + 1}</button>`).join('')}
      </div>
      ${(d.hint || d.reveal) && !d.result ? `<div class="hint-mask" aria-live="polite">${esc(maskSentence(it.text, d.reveal))}</div>` : ''}
      <textarea id="dictInput" rows="3" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off"
        placeholder="Gõ lại câu bạn nghe được… (Enter: kiểm tra · Shift+Enter: xuống dòng · Ctrl+Space: nghe lại)">${esc(d.input)}</textarea>
      <div class="row">
        <button class="btn primary" id="check">Kiểm tra</button>
        <button class="btn" id="hint" ${d.result ? 'disabled' : ''}>${d.hint ? 'Ẩn gợi ý' : 'Gợi ý chữ đầu'}</button>
        <button class="btn" id="hintWord" ${d.result ? 'disabled' : ''} title="Hiện thêm một từ của câu">+1 từ${d.reveal ? ` (${d.reveal})` : ''}</button>
        <button class="btn" id="reveal">Hiện đáp án</button>
        <label class="check right"><input type="checkbox" id="autoplay" ${autoplay ? 'checked' : ''}> Tự phát khi sang câu</label>
      </div>
      ${resultHTML}
    </article>
    <div class="nav">
      <button class="btn" id="prev" ${d.idx === 0 ? 'disabled' : ''}>← Câu trước</button>
      <button class="btn primary" id="next" ${d.idx === n - 1 ? 'disabled' : ''}>Câu tiếp →</button>
    </div>
    <section class="card">
      <h3 class="flush">Tiến độ chép chính tả</h3>
      <div class="grid">${d.items.map((x, i) => {
        const s = best[x.id];
        const cls = s === undefined ? '' : s >= 90 ? 'done' : 'partial';
        return `<button data-i="${i}" class="${cls} ${i === d.idx ? 'current' : ''}" title="${s === undefined ? 'Chưa làm' : `Tốt nhất: ${s}%`}">${i + 1}</button>`;
      }).join('')}</div>
    </section>`;

  const input = document.getElementById('dictInput');
  const play = (rate) => Speech.speak(it.text, rate);
  const go = (i) => {
    if (i < 0 || i >= n) return;
    Object.assign(d, { idx: i, hint: false, reveal: 0, result: null, input: '' });
    renderDictation();
    if (Store.get('autoplay', true)) play();
  };
  const check = (revealed = false) => {
    d.input = input.value;
    const r = diffWords(it.text, d.input);
    d.result = { ...r, revealed };
    if (!revealed && d.input.trim()) {
      const b = Store.get('dictation', {});
      b[it.id] = Math.max(b[it.id] ?? 0, r.score);
      Store.set('dictation', b);
    }
    renderDictation();
  };

  Speech.bindControls();
  document.getElementById('play').onclick = () => play();
  document.getElementById('slow').onclick = () => play(Math.max(0.5, Speech.rate * 0.7));
  document.getElementById('check').onclick = () => check(false);
  document.getElementById('reveal').onclick = () => check(true);
  document.getElementById('hint').onclick = () => { d.input = input.value; d.hint = !d.hint; renderDictation(); };
  document.getElementById('hintWord').onclick = () => {
    d.input = input.value;
    d.reveal = Math.min(d.reveal + 1, splitWords(it.text).length);
    renderDictation();
  };
  document.getElementById('autoplay').onchange = (e) => Store.set('autoplay', e.target.checked);
  document.getElementById('prev').onclick = () => go(d.idx - 1);
  document.getElementById('next').onclick = () => go(d.idx + 1);
  $main.querySelectorAll('.grid button').forEach((b) => (b.onclick = () => go(Number(b.dataset.i))));

  input.oninput = () => { d.input = input.value; };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); check(false); }
    if (e.key === ' ' && e.ctrlKey) { e.preventDefault(); play(); }
  };
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
  state.onKey = null;
}

// ---------- Nghe từng câu ----------
function renderSentenceList() {
  const items = listenItems(currentDay());
  const view = Store.get('listenView', { hideText: false, showMeaning: true });

  $main.innerHTML = `${speechWarning()}
    <div class="toolbar">
      ${Speech.controlsHTML()}
      <div class="row">
        <label class="check"><input type="checkbox" id="hideText" ${view.hideText ? 'checked' : ''}> Ẩn câu tiếng Anh</label>
        <label class="check"><input type="checkbox" id="showMeaning" ${view.showMeaning ? 'checked' : ''}> Hiện nghĩa</label>
        <button class="btn primary" id="playAll">${ICON.play} Phát tất cả</button>
      </div>
    </div>
    <div class="sentences ${view.hideText ? 'hide-text' : ''} ${view.showMeaning ? '' : 'hide-meaning'}" id="sentences">
      ${items.map((it, i) => `<div class="card sentence" data-i="${i}">
        <div class="sentence-num">${i + 1}</div>
        <div class="sentence-body">
          <p class="en" title="Bấm để hiện câu">${esc(it.text)}</p>
          <p class="vi muted">${esc(it.meaning)}</p>
        </div>
        <div class="sentence-actions">
          ${speakBtn(it.text, ICON.play)}
          ${speakBtn(it.text, ICON.slow, Math.max(0.5, Speech.rate * 0.7).toFixed(2))}
        </div>
      </div>`).join('')}
    </div>`;

  const list = document.getElementById('sentences');
  const btnAll = document.getElementById('playAll');
  const saveView = () => Store.set('listenView', view);
  let playing = false;

  const highlight = (i) => {
    list.querySelectorAll('.sentence').forEach((el) => el.classList.toggle('playing', Number(el.dataset.i) === i));
    const el = list.querySelector(`.sentence[data-i="${i}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const stopAll = () => { playing = false; btnAll.innerHTML = `${ICON.play} Phát tất cả`; highlight(-1); };
  const playFrom = (i) => {
    if (!playing || i >= items.length) return stopAll();
    highlight(i);
    Speech.speakThen(items[i].text, () => setTimeout(() => playing && playFrom(i + 1), 700));
  };

  Speech.bindControls();
  btnAll.onclick = () => {
    if (playing) { Speech.stop(); stopAll(); return; }
    playing = true;
    btnAll.textContent = '■ Dừng';
    playFrom(0);
  };
  // Bấm nút nghe lẻ thì dừng chế độ phát tất cả
  list.addEventListener('click', (e) => {
    if (e.target.closest('[data-speak]') && playing) stopAll();
    const en = e.target.closest('.en');
    if (en) en.classList.toggle('show');
  }, true);
  document.getElementById('hideText').onchange = (e) => {
    view.hideText = e.target.checked; saveView();
    list.classList.toggle('hide-text', view.hideText);
    list.querySelectorAll('.en.show').forEach((el) => el.classList.remove('show'));
  };
  document.getElementById('showMeaning').onchange = (e) => {
    view.showMeaning = e.target.checked; saveView();
    list.classList.toggle('hide-meaning', !view.showMeaning);
  };
}
