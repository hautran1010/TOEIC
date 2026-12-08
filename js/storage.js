// Lưu tiến độ vào localStorage của trình duyệt.
const Store = {
  get(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem('toeic.' + key));
      return v ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    localStorage.setItem('toeic.' + key, JSON.stringify(value));
  },

  // Câu làm sai
  getWrong() { return this.get('wrong', []); },
  addWrong(id) {
    const list = this.getWrong();
    if (!list.includes(id)) { list.push(id); this.set('wrong', list); }
  },
  removeWrong(id) { this.set('wrong', this.getWrong().filter((x) => x !== id)); },
  clearWrong() { this.set('wrong', []); },

  // Từ vựng đã nhớ
  getKnown() { return new Set(this.get('known', [])); },
  setKnown(key, isKnown) {
    const s = this.getKnown();
    isKnown ? s.add(key) : s.delete(key);
    this.set('known', [...s]);
  },
  clearKnown() { this.set('known', []); },

  // Kết quả lần trả lời gần nhất của từng câu: { id: 1 (đúng) | 0 (sai) }
  getResults() { return this.get('results', {}); },
  setResult(id, ok) {
    const r = this.getResults();
    r[id] = ok ? 1 : 0;
    this.set('results', r);
  },

  // Bài đã đọc phần ngữ pháp
  markGrammarSeen(dayId) {
    const g = this.get('grammarSeen', {});
    if (!g[dayId]) { g[dayId] = Date.now(); this.set('grammarSeen', g); }
  },

  // Ôn tập ngắt quãng cho từ vựng (hệ thống hộp Leitner)
  // box 0 = chưa nhớ; mỗi lần "Nhớ" lên 1 hộp, khoảng ôn lại dài dần
  SRS_DAYS: [0, 1, 3, 7, 14, 30],
  getSrs() { return this.get('srs', {}); },
  reviewWord(key, good) {
    const s = this.getSrs();
    const box = good ? Math.min((s[key]?.box || 0) + 1, 5) : 0;
    s[key] = { box, due: Date.now() + this.SRS_DAYS[box] * 864e5 };
    this.set('srs', s);
    this.setKnown(key, box >= 1);
    return s[key];
  },
  // Từ đã học nhưng đến hạn ôn lại
  isDue(entry) { return !!entry && entry.box >= 1 && entry.due <= Date.now(); },

  // Bài đang làm dở (luyện tập / thi thử) để tiếp tục sau khi tải lại trang
  getSession() { return this.get('session', null); },
  setSession(s) { this.set('session', s); },
  clearSession() { localStorage.removeItem('toeic.session'); },

  // Sao lưu / khôi phục toàn bộ tiến độ
  exportAll() {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith('toeic.')) data[k] = localStorage.getItem(k);
    }
    return { app: 'toeic-practice', version: 1, exportedAt: new Date().toISOString(), data };
  },
  importAll(backup) {
    if (!backup || backup.app !== 'toeic-practice' || typeof backup.data !== 'object') {
      throw new Error('File sao lưu không hợp lệ');
    }
    Object.entries(backup.data).forEach(([k, v]) => {
      if (k.startsWith('toeic.') && typeof v === 'string') localStorage.setItem(k, v);
    });
  },
  resetAll() {
    Object.keys(localStorage).filter((k) => k.startsWith('toeic.')).forEach((k) => localStorage.removeItem(k));
  },

  // Lịch sử thi thử
  getHistory() { return this.get('history', []); },
  addHistory(entry) {
    const h = this.getHistory();
    h.unshift(entry);
    this.set('history', h.slice(0, 20));
  },
};
