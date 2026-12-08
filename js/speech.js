// Đọc tiếng Anh bằng giọng đọc có sẵn của trình duyệt (Web Speech API).
const Speech = {
  supported: 'speechSynthesis' in window,
  voices: [],
  rate: Store.get('rate', 0.9),
  voiceName: Store.get('voice', ''),
  onVoices: null,

  loadVoices() {
    if (!this.supported) return;
    this.voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
    if (this.onVoices) this.onVoices();
  },

  // Giọng mặc định khi người dùng chưa tự chọn giọng nào
  defaultVoice: 'Google US English',

  pickVoice() {
    return this.voices.find((v) => v.name === this.voiceName)
      || this.voices.find((v) => v.name === this.defaultVoice)
      || this.voices.find((v) => v.lang === 'en-US')
      || this.voices[0];
  },

  current: null, // câu đang được đọc (để biết câu nào kết thúc tự nhiên)

  speak(text, rate) {
    if (!this.supported || !text) return null;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pickVoice();
    if (v) u.voice = v;
    u.lang = v ? v.lang : 'en-US';
    u.rate = rate ?? this.rate;
    this.current = u;
    speechSynthesis.speak(u);
    return u;
  },

  // Gọi done() khi câu đọc xong tự nhiên (không phải bị ngắt bởi câu khác)
  speakThen(text, done, rate) {
    const u = this.speak(text, rate);
    if (u) u.onend = () => { if (this.current === u) done(); };
    return u;
  },

  stop() {
    this.current = null;
    if (this.supported) speechSynthesis.cancel();
  },

  setRate(r) { this.rate = r; Store.set('rate', r); },
  setVoice(name) { this.voiceName = name; Store.set('voice', name); },

  // Ô chọn giọng đọc + tốc độ, dùng chung ở phần Nghe
  controlsHTML() {
    const rates = [0.6, 0.75, 0.9, 1, 1.2];
    return `<div class="speech-controls">
      <label>Giọng <select id="voiceSel">${this.voiceOptions()}</select></label>
      <label>Tốc độ <select id="rateSel">${rates.map((r) =>
        `<option value="${r}" ${r === this.rate ? 'selected' : ''}>${r}×</option>`).join('')}</select></label>
    </div>`;
  },

  voiceOptions() {
    if (!this.voices.length) return '<option value="">Mặc định</option>';
    const cur = this.pickVoice();
    return this.voices.map((v) =>
      `<option value="${escapeHTML(v.name)}" ${cur && v.name === cur.name ? 'selected' : ''}>${escapeHTML(v.name)} (${v.lang})</option>`).join('');
  },

  bindControls() {
    const vs = document.getElementById('voiceSel');
    const rs = document.getElementById('rateSel');
    if (vs) vs.onchange = () => this.setVoice(vs.value);
    if (rs) rs.onchange = () => this.setRate(Number(rs.value));
    this.onVoices = () => {
      const el = document.getElementById('voiceSel');
      if (el) el.innerHTML = this.voiceOptions();
    };
  },
};

if (Speech.supported) {
  Speech.loadVoices();
  speechSynthesis.onvoiceschanged = () => Speech.loadVoices();
}

// Nút bất kỳ có data-speak="..." sẽ đọc to nội dung đó
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-speak]');
  if (!b) return;
  Speech.speak(b.dataset.speak, b.dataset.rate ? Number(b.dataset.rate) : undefined);
});
