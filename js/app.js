// Lõi ứng dụng: trạng thái, tải dữ liệu, điều hướng, khung câu hỏi, bài đang làm dở.

const $main = document.getElementById('main');
const $sideNav = document.getElementById('sideNav');
const $current = document.getElementById('currentLesson');
const $badge = document.getElementById('wrongBadge');
const $title = document.getElementById('pageTitle');
const $desc = document.getElementById('pageDesc');
const $road = document.getElementById('roadmap');
const $subTabs = document.getElementById('subTabs');
const esc = escapeHTML;

const state = {
  index: [],        // mục lục tóm tắt mọi bài (data/days.json)
  cache: {},        // bài đã tải chi tiết: { id: day }
  dayId: null,      // bài đang học
  section: 'home',
  sub: 'library',
  navToken: 0,
  onKey: null,      // phím tắt của màn hình hiện tại
  timer: null,      // đồng hồ thi thử
  practice: null,   // phiên luyện tập / ôn câu sai
  exam: null,       // phiên thi thử
  flash: null,      // phiên flashcard
  dict: null,       // phiên chép chính tả
};

// Các phần chính và tab con. Hàm render nằm ở library/grammar/practice/vocab/listening.js
const SECTIONS = {
  home: {
    title: 'Bài học',
    desc: 'Tất cả bài học, tiến độ và thống kê của bạn.',
    global: true, // không cần mở bài cụ thể
    subs: {
      library: ['Thư viện', () => renderLibrary()],
      stats: ['Thống kê', () => renderStats()],
      settings: ['Cài đặt', () => renderSettings()],
    },
  },
  grammar: {
    title: 'Ngữ pháp',
    desc: 'Kiến thức trọng tâm của bài học, kèm ví dụ lấy từ chính các câu bài tập.',
    subs: { theory: ['Lý thuyết', () => renderGrammar()] },
  },
  practice: {
    title: 'Bài tập',
    desc: 'Luyện tập có giải thích ngay, ôn lại câu sai và thi thử có tính giờ.',
    subs: {
      quiz: ['Luyện tập', () => renderQuizSetup()],
      review: ['Ôn câu sai', () => renderReviewSetup()],
      exam: ['Thi thử', () => renderExamSetup()],
    },
  },
  vocab: {
    title: 'Từ vựng',
    desc: 'Học từ bằng flashcard theo lịch ôn ngắt quãng, hoặc tra danh sách.',
    subs: {
      flash: ['Flashcard', () => startFlash()],
      list: ['Danh sách từ', () => renderVocabList()],
    },
  },
  listen: {
    title: 'Nghe',
    desc: 'Nghe câu tiếng Anh và chép lại; hệ thống so sánh từng từ để chỉ ra chỗ sai.',
    subs: {
      dictation: ['Chép chính tả', () => startDictation()],
      sentences: ['Nghe từng câu', () => renderSentenceList()],
    },
  },
};

// ---------- Tải dữ liệu ----------
// Mở bằng file:// thì trình duyệt chặn fetch -> dùng bản script trong data/js/
const FILE_MODE = location.protocol === 'file:';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Không tải được ${src}. Hãy chạy: node tools/md2json.js`));
    document.head.appendChild(s);
  });
}

async function loadIndex() {
  if (FILE_MODE) {
    await loadScript('data/js/index.js');
    return window.TOEIC_INDEX || [];
  }
  const res = await fetch('data/days.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('Không đọc được data/days.json');
  return res.json();
}

// Tải chi tiết một bài (chỉ tải một lần)
async function ensureDay(id) {
  if (state.cache[id]) return state.cache[id];
  const meta = lessonMeta(id);
  if (!meta) throw new Error(`Không tìm thấy bài ${id}`);
  let day;
  if (FILE_MODE) {
    await loadScript(`data/js/${encodeURIComponent(id)}.js`);
    day = window.TOEIC_DAYS && window.TOEIC_DAYS[id];
    if (!day) throw new Error(`Không tải được data/js/${id}.js`);
  } else {
    const res = await fetch('data/' + meta.file, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Không tải được data/${meta.file}`);
    day = await res.json();
  }
  day.id = id;
  state.cache[id] = day;
  return day;
}

// Tải các câu hỏi theo id (có thể thuộc nhiều bài)
async function loadQuestions(ids) {
  const days = await Promise.all([...new Set(ids.map(dayIdOf))].filter(lessonMeta).map(ensureDay));
  const map = new Map(days.flatMap((d) => d.questions).map((q) => [q.id, q]));
  return ids.map((id) => map.get(id)).filter(Boolean);
}

// ---------- Tiện ích ----------
const currentDay = () => state.cache[state.dayId];
const lessonMeta = (id) => state.index.find((m) => m.id === id);
const dayIdOf = (questionId) => questionId.split('#')[0];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function answerText(q) {
  const o = q.options.find((x) => x.letter === q.answer);
  return o ? o.text : '';
}

// Câu hoàn chỉnh (điền đáp án vào chỗ trống), dạng chữ thuần
function fullSentence(q) {
  return plainText(q.stem.replace(/-{3,}/, answerText(q)));
}

const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Đề bài; khi highlight = true thì tô sáng dấu hiệu nhận biết
function stemHTML(q, highlight = false) {
  let h = inline(q.stem);
  if (highlight && q.clues) {
    [...q.clues].sort((a, b) => b.length - a.length).forEach((c) => {
      h = h.replace(new RegExp(`(^|[^\\w>])(${reEscape(esc(c))})(?![\\w])`, 'i'), '$1<mark class="clue">$2</mark>');
    });
  }
  return h.replace(/-{3,}/g, '<span class="blank" aria-label="chỗ trống">&nbsp;</span>');
}

function speakBtn(text, label = ICON.volume, rate) {
  return `<button class="icon-btn" type="button" title="Nghe" aria-label="Nghe phát âm" data-speak="${esc(text)}" ${rate ? `data-rate="${rate}"` : ''}>${label}</button>`;
}

// Câu sai thuộc các bài còn tồn tại (không cần tải chi tiết bài)
function wrongIds() {
  const ids = new Set(state.index.map((m) => m.id));
  return Store.getWrong().filter((id) => ids.has(dayIdOf(id)));
}

function wrongCount() {
  return wrongIds().length;
}

function updateBadge() {
  const n = wrongCount();
  $badge.textContent = n || '';
  const sb = document.getElementById('subBadge');
  if (sb) sb.textContent = n || '';
}

function recordAnswer(q, letter, { badge = true } = {}) {
  const ok = letter === q.answer;
  Store.setResult(q.id, ok);
  if (ok) Store.removeWrong(q.id);
  else Store.addWrong(q.id);
  if (badge) updateBadge();
  return ok;
}

function letterFromKey(e) {
  const k = e.key.toUpperCase();
  if (k.length !== 1) return null;
  if ('ABCD'.includes(k)) return k;
  if ('1234'.includes(k)) return 'ABCD'[Number(k) - 1];
  return null;
}

function emptyState(title, text) {
  return `<section class="card empty"><h2>${title}</h2><p class="muted">${text}</p></section>`;
}

// ---------- Khung câu hỏi ----------
function questionCard(q, { chosen = null, reveal = false } = {}) {
  const opts = q.options.map((o) => {
    let cls = 'opt';
    let mark = '';
    let label = '';
    if (reveal) {
      if (o.letter === q.answer) { cls += ' correct'; mark = ICON.check; label = ' (đáp án đúng)'; }
      else if (o.letter === chosen) { cls += ' wrong'; mark = ICON.x; label = ' (bạn chọn, sai)'; }
    } else if (o.letter === chosen) {
      cls += ' selected';
      label = ' (đã chọn)';
    }
    return `<button class="${cls}" data-letter="${o.letter}" ${reveal ? 'disabled' : ''} aria-label="${o.letter}. ${esc(plainText(o.text))}${label}">
      <span class="letter">${o.letter}</span><span class="opt-text">${inline(o.text)}</span>${mark ? `<span class="opt-mark">${mark}</span>` : ''}</button>`;
  }).join('');

  return `<article class="card question">
    <div class="q-head">
      <span class="row tight"><span class="tag">${esc(q.section)}</span>${reveal && q.tags ? q.tags.map((t) => `<span class="chip">${esc(t)}</span>`).join('') : ''}</span>
      <span class="muted">Câu ${q.num}</span></div>
    <p class="stem">${stemHTML(q, reveal)}</p>
    <div class="options">${opts}</div>
    ${reveal ? detailHTML(q, chosen) : ''}
  </article>`;
}

function detailHTML(q, chosen) {
  let verdict;
  if (chosen === q.answer) verdict = `<p class="verdict ok" role="status">${ICON.check} Chính xác!</p>`;
  else if (chosen) verdict = `<p class="verdict bad" role="status">${ICON.x} Sai rồi: đáp án đúng là (${q.answer}) ${inline(answerText(q))}</p>`;
  else verdict = `<p class="verdict bad" role="status">Chưa trả lời: đáp án đúng là (${q.answer}) ${inline(answerText(q))}</p>`;

  const clues = q.clues && q.clues.length
    ? `<p class="clues"><span class="muted">Dấu hiệu nhận biết:</span> ${q.clues.map((c) => `<mark class="clue">${esc(c)}</mark>`).join(' ')}</p>` : '';

  const vocab = q.vocab.length ? `<h3>Từ vựng</h3>
    <div class="table-wrap"><table class="vocab"><thead><tr><th>Từ</th><th>Nghĩa</th><th class="syn-col">Đồng nghĩa</th></tr></thead><tbody>
    ${q.vocab.map((v) => `<tr><td>${speakBtn(v.word)} <b>${esc(v.word)}</b> <span class="pos">(${esc(v.pos)})</span></td>
      <td>${esc(v.meaning)}</td><td class="syn-col muted">${esc(v.synonyms)}</td></tr>`).join('')}
    </tbody></table></div>` : '';

  return `<div class="detail">${verdict}${clues}
    ${q.explanation.length ? `<h3>Giải thích</h3><ul>${q.explanation.map((e) => `<li>${inline(e)}</li>`).join('')}</ul>` : ''}
    ${q.meaning ? `<h3>Nghĩa câu ${speakBtn(fullSentence(q), `${ICON.volume} Nghe câu`)}</h3><p class="meaning">${inline(q.meaning)}</p>` : ''}
    ${vocab}</div>`;
}

function reviewList(questions, answers) {
  return questions.map((q, i) => {
    const a = answers[q.id];
    const mark = !a ? '<span class="mark-skip" aria-label="bỏ qua">–</span>'
      : a === q.answer ? `<span class="mark-ok" aria-label="đúng">${ICON.check}</span>` : `<span class="mark-bad" aria-label="sai">${ICON.x}</span>`;
    const plain = plainText(q.stem.replace(/-{3,}/g, '____'));
    return `<details class="review-item"><summary>${mark}<span class="summary-text">${i + 1}. ${esc(plain)}</span></summary>
      ${questionCard(q, { chosen: a, reveal: true })}</details>`;
  }).join('');
}

// ---------- Điều hướng ----------
// Chuyển màn hình. opts.dayId: đổi sang bài học khác.
async function navigate(section, sub, { dayId } = {}) {
  if (state.exam && !state.exam.submitted) {
    if (!confirm('Bạn đang làm bài thi thử. Rời trang này sẽ tạm dừng bài thi (có thể tiếp tục sau). Tiếp tục?')) return false;
    saveExamSession(); // giữ lại để tiếp tục sau
  }
  if (!SECTIONS[section]) section = 'home';
  if (dayId && lessonMeta(dayId)) {
    state.dayId = dayId;
    Store.set('day', dayId);
  }
  // Phần cần bài học nhưng chưa chọn bài nào -> về thư viện
  if (!SECTIONS[section].global && !lessonMeta(state.dayId)) section = 'home';
  const sec = SECTIONS[section];
  if (!sec.subs[sub]) sub = Object.keys(sec.subs)[0];

  clearInterval(state.timer);
  state.timer = null;
  state.exam = null;
  state.onKey = null;
  Speech.stop();
  state.section = section;
  state.sub = sub;
  Store.set('nav', { section, sub });

  const meta = lessonMeta(state.dayId);
  $sideNav.querySelectorAll('button').forEach((b) => {
    const on = b.dataset.section === section;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $title.textContent = sec.global || !meta ? sec.title : `${sec.title} · ${meta.label}`;
  $desc.textContent = sec.desc;
  const subs = Object.entries(sec.subs);
  $subTabs.innerHTML = subs.length > 1
    ? subs.map(([key, [label]]) => `<button data-sub="${key}" class="${key === sub ? 'active' : ''}">${label}${
        key === 'review' ? ' <span class="badge" id="subBadge"></span>' : ''}</button>`).join('')
    : '';
  renderRoadmap();
  renderCurrentLesson();
  updateBadge();
  window.scrollTo(0, 0);

  const token = ++state.navToken;
  if (!sec.global) {
    if (!state.cache[state.dayId]) $main.innerHTML = '<p class="muted center">Đang tải bài học…</p>';
    try {
      await ensureDay(state.dayId);
    } catch (err) {
      console.error(err);
      if (token === state.navToken) $main.innerHTML = emptyState('Không tải được bài học', esc(err.message));
      return false;
    }
    if (token !== state.navToken) return false; // người dùng đã chuyển sang màn hình khác
  }
  await sec.subs[sub][1]();
  return true;
}

const rerender = () => navigate(state.section, state.sub);

// Lộ trình 4 bước của bài đang học, hiện dưới tiêu đề trang
function renderRoadmap() {
  const meta = lessonMeta(state.dayId);
  if (SECTIONS[state.section].global || !meta) { $road.innerHTML = ''; return; }
  const prog = lessonProgress(meta);
  $road.innerHTML = prog.steps.map((s, i) => {
    const info = STEP_INFO[s.key];
    const done = s.pct >= 100;
    return `<button class="road-step ${info.section === state.section ? 'active' : ''} ${done ? 'done' : ''}" data-road="${info.section}"
      title="${esc(info.label)}: ${esc(s.text)}">
      <span class="road-dot">${done ? ICON.check : i + 1}</span><span class="road-label">${info.label}</span>
      <span class="road-pct">${s.pct}%</span></button>`;
  }).join('<span class="road-line"></span>');
}

$road.addEventListener('click', (e) => {
  const b = e.target.closest('[data-road]');
  if (b) navigate(b.dataset.road);
});

// Ô "Đang học" trên thanh bên: tên bài + chuyển bài trước / sau
function renderCurrentLesson() {
  const meta = lessonMeta(state.dayId);
  if (!meta) {
    $current.innerHTML = `<div class="cl-label">Đang học</div>
      <button class="cl-all" data-home>Chọn bài học →</button>`;
    return;
  }
  const i = state.index.indexOf(meta);
  const prev = state.index[i - 1];
  const next = state.index[i + 1];
  $current.innerHTML = `<div class="cl-label">Đang học</div>
    <div class="cl-title"><span class="cl-num">${esc(meta.label)}</span><span class="cl-topic">${esc(meta.topic)}</span></div>
    <div class="cl-nav">
      <button class="cl-btn" data-go="${prev ? esc(prev.id) : ''}" ${prev ? `title="${esc(prev.label)}" aria-label="Bài trước: ${esc(prev.label)}"` : 'disabled aria-label="Không có bài trước"'}>‹</button>
      <button class="cl-all" data-home>Tất cả ${state.index.length} bài</button>
      <button class="cl-btn" data-go="${next ? esc(next.id) : ''}" ${next ? `title="${esc(next.label)}" aria-label="Bài sau: ${esc(next.label)}"` : 'disabled aria-label="Không có bài sau"'}>›</button>
    </div>`;
}

$current.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.hasAttribute('data-home')) return navigate('home');
  if (b.dataset.go) {
    if (state.section === 'home') openLesson(b.dataset.go);
    else navigate(state.section, state.sub, { dayId: b.dataset.go });
  }
});

$sideNav.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-section]');
  if (b) navigate(b.dataset.section);
});

$subTabs.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-sub]');
  if (b) navigate(state.section, b.dataset.sub);
});

document.getElementById('themeBtn').addEventListener('click', () => {
  Theme.toggle();
  updateThemeButton();
});

function updateThemeButton() {
  const b = document.getElementById('themeBtn');
  const dark = Theme.isDark();
  b.innerHTML = `${dark ? ICON.sun : ICON.moon}<span>${dark ? 'Giao diện sáng' : 'Giao diện tối'}</span>`;
}

document.addEventListener('keydown', (e) => {
  if (!state.onKey || e.ctrlKey || e.metaKey || e.altKey) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  state.onKey(e);
});

// ---------- Bài đang làm dở (giữ khi tải lại trang) ----------
function savePracticeSession() {
  const p = state.practice;
  if (!p) return;
  Store.setSession({
    type: 'practice', dayId: state.dayId, mode: p.mode, key: p.key, title: p.title,
    qids: p.questions.map((q) => q.id), idx: p.idx, answers: p.answers, streak: p.streak, savedAt: Date.now(),
  });
}

function saveExamSession() {
  const ex = state.exam;
  if (!ex || ex.submitted) return;
  Store.setSession({
    type: 'exam', dayId: state.dayId, title: ex.title, qids: ex.questions.map((q) => q.id), idx: ex.idx,
    answers: ex.answers, total: ex.total, left: Math.max(0, (ex.endAt - Date.now()) / 1000), savedAt: Date.now(),
  });
}

function sessionBanner(type) {
  const s = Store.getSession();
  if (!s || (type && s.type !== type)) return '';
  const meta = lessonMeta(s.dayId);
  const done = Object.keys(s.answers || {}).length;
  return `<section class="card resume">
    <div>
      <div class="cl-label">${s.type === 'exam' ? 'Bài thi đang tạm dừng' : 'Bài đang làm dở'}</div>
      <div class="resume-title">${esc(s.title || 'Bài tập')}</div>
      <div class="muted">${meta ? `${esc(meta.label)} · ` : ''}Đã làm ${done}/${s.qids.length} câu${s.type === 'exam' ? ` · còn ${fmtTime(s.left)}` : ''}</div>
    </div>
    <div class="row">
      <button class="btn" data-discard>Bỏ</button>
      <button class="btn primary" data-resume>Tiếp tục →</button>
    </div>
  </section>`;
}

function bindSessionBanner() {
  const r = $main.querySelector('[data-resume]');
  const d = $main.querySelector('[data-discard]');
  if (r) r.onclick = resumeSession;
  if (d) d.onclick = () => {
    if (confirm('Bỏ bài đang làm dở?')) { Store.clearSession(); rerender(); }
  };
}

async function resumeSession() {
  const s = Store.getSession();
  if (!s) return;
  let qs;
  try {
    qs = await loadQuestions(s.qids);
  } catch (err) {
    console.error(err);
    qs = [];
  }
  if (!qs.length) { Store.clearSession(); toast('Không khôi phục được bài đang làm'); rerender(); return; }

  if (s.type === 'exam') {
    await navigate('practice', 'exam', { dayId: s.dayId });
    resumeExam(qs, s);
  } else {
    await navigate('practice', s.mode === 'review' ? 'review' : 'quiz', { dayId: s.dayId });
    state.practice = {
      questions: qs, idx: Math.min(s.idx || 0, qs.length - 1), answers: s.answers || {},
      mode: s.mode, key: s.key, title: s.title, streak: s.streak || 0,
    };
    renderPractice();
  }
}
