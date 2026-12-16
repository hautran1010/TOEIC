// Khởi động: tải mục lục bài học. Chi tiết từng bài chỉ tải khi mở bài.

// Từ "đã nhớ" của phiên bản cũ -> đưa vào lịch ôn ngắt quãng (hộp 1, đến hạn ngay)
function migrateKnownWords() {
  const srs = Store.getSrs();
  let changed = false;
  Store.getKnown().forEach((k) => {
    if (!srs[k]) { srs[k] = { box: 1, due: Date.now() }; changed = true; }
  });
  if (changed) Store.set('srs', srs);
}

function mountIcons() {
  document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = ICON[el.dataset.icon] || ''; });
  updateThemeButton();
}

async function init() {
  mountIcons();
  migrateKnownWords();
  try {
    const index = await loadIndex();
    if (index.some((x) => typeof x === 'string')) {
      throw new Error('data/days.json đang ở định dạng cũ. Hãy chạy lại: node tools/md2json.js');
    }
    state.index = index.filter((m) => m && m.id && m.file);
    if (!state.index.length) throw new Error('Chưa có bài học nào trong data/');

    const saved = Store.get('day', '');
    state.dayId = lessonMeta(saved) ? saved : null;

    const nav = Store.get('nav', { section: 'home' });
    navigate(nav.section, nav.sub);
  } catch (err) {
    console.error(err);
    $title.textContent = 'Không tải được dữ liệu';
    $main.innerHTML = `<section class="card error">
      <p>${esc(err.message)}</p>
      <p class="muted">Chạy <code>node tools/md2json.js</code> trong thư mục dự án để tạo dữ liệu
      (tạo cả <code>data/days.json</code> và <code>data/js/</code>).</p>
    </section>`;
  }
}

Lock.gate(init);
