// Màn hình khóa: phải nhập đúng mật khẩu mới vào được trang.
// Mật khẩu được đặt bằng: node tools/set-password.js (lưu bản băm trong js/lock-config.js).
// Trình duyệt nhớ lần mở khóa, nên lần sau không phải nhập lại (trừ khi bấm "Khóa lại").

const Lock = {
  KEY: 'toeic.unlock',

  config() {
    const c = window.TOEIC_LOCK;
    return c && c.hash && c.salt ? c : null;
  },

  async derive(pw, c) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode(c.salt), iterations: c.iterations, hash: 'SHA-256' }, key, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  },

  isUnlocked() {
    const c = this.config();
    if (!c) return true;
    try { return localStorage.getItem(this.KEY) === c.hash; } catch { return false; }
  },

  // Khóa lại trên trình duyệt này
  lock() {
    try { localStorage.removeItem(this.KEY); } catch { /* bỏ qua */ }
    location.reload();
  },

  // Gọi onReady khi đã mở khóa (ngay lập tức nếu trình duyệt đã nhớ)
  gate(onReady) {
    if (this.isUnlocked()) { onReady(); return; }
    const c = this.config();
    document.body.classList.add('locked');

    const box = document.createElement('div');
    box.className = 'lock-screen';
    box.innerHTML = `
      <form class="lock-card" autocomplete="off">
        <div class="brand"><span class="brand-mark">T</span> Luyện TOEIC</div>
        <label for="lockPw">Nhập mật khẩu để vào trang</label>
        <input type="password" id="lockPw" autocomplete="current-password" required>
        <p class="lock-msg" role="alert"></p>
        <button class="btn primary" type="submit">Mở khóa</button>
      </form>`;
    document.body.appendChild(box);

    const form = box.querySelector('form');
    const input = box.querySelector('#lockPw');
    const msg = box.querySelector('.lock-msg');
    const btn = box.querySelector('button');
    input.focus();

    form.onsubmit = async (e) => {
      e.preventDefault();
      btn.disabled = true;
      msg.textContent = '';
      let ok = false;
      try {
        ok = (await this.derive(input.value, c)) === c.hash;
      } catch {
        msg.textContent = 'Trình duyệt này không hỗ trợ kiểm tra mật khẩu. Hãy mở trang qua https.';
        btn.disabled = false;
        return;
      }
      if (ok) {
        try { localStorage.setItem(this.KEY, c.hash); } catch { /* không lưu được thì lần sau nhập lại */ }
        box.remove();
        document.body.classList.remove('locked');
        onReady();
      } else {
        setTimeout(() => {
          msg.textContent = 'Sai mật khẩu, hãy thử lại.';
          input.select();
          btn.disabled = false;
        }, 600);
      }
    };
  },
};
