// Tiện ích giao diện dùng chung: icon SVG, giao diện sáng/tối, âm thanh phản hồi.

const svg = (body) =>
  `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const ICON = {
  home: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>'),
  book: svg('<path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2"/><path d="M20 19v2H6"/><path d="M8 7h8M8 11h6"/>'),
  pencil: svg('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>'),
  words: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15l2.5-6 2.5 6M7.8 13h3.4"/><path d="M15 9v6M15 9h2a1.5 1.5 0 0 1 0 3h-2m0 0h2.3a1.5 1.5 0 0 1 0 3H15"/>'),
  headphones: svg('<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/>'),
  volume: svg('<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  play: svg('<path d="M7 4v16l13-8z"/>'),
  slow: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4"/>'),
};

// ---------- Giao diện sáng / tối ----------
const Theme = {
  // 'auto' theo hệ điều hành, hoặc 'light' / 'dark'
  get() { return Store.get('theme', 'auto'); },
  apply(mode = this.get()) {
    if (mode === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', mode);
  },
  set(mode) { Store.set('theme', mode); this.apply(mode); },
  isDark() {
    const m = this.get();
    return m === 'dark' || (m === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  },
  toggle() { this.set(this.isDark() ? 'light' : 'dark'); },
};
Theme.apply();

// ---------- Âm thanh đúng / sai ----------
const Sfx = {
  ctx: null,
  enabled() { return Store.get('sound', true); },
  tone(freq, start, dur, type = 'sine', vol = 0.25) {
    const t = this.ctx.currentTime + start;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  },
  play(ok) {
    if (!this.enabled()) return;
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      this.ctx.resume();
      if (ok) {
        // Hợp âm vui: Đô – Mi – Sol đi lên nhanh
        this.tone(523.3, 0, 0.18, 'triangle');
        this.tone(659.3, 0.08, 0.18, 'triangle');
        this.tone(784, 0.16, 0.4, 'triangle');
      } else {
        // Buzz trầm: hai nốt đi xuống
        this.tone(220, 0, 0.18, 'triangle');
        this.tone(165, 0.15, 0.3, 'triangle');
      }
    } catch { /* trình duyệt không hỗ trợ âm thanh */ }
  },
};

// Thông báo nhỏ ở góc màn hình
function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2400);
}
