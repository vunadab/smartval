/* SmartVal Pro v5.3 — OCR Sổ đỏ CHẠY NGAY TRÊN MÁY (Tesseract.js, tiếng Việt).
 * Ảnh KHÔNG rời khỏi trình duyệt. Không cần API key. Họ tên / CCCD / ngày sinh không được trích xuất. */
(function (root) {
  'use strict';

  // Bỏ dấu nhưng GIỮ NGUYÊN độ dài chuỗi, để vị trí khớp trên bản không dấu dùng lại được trên bản gốc.
  function fold(str) {
    let out = '';
    for (const ch of String(str || '').normalize('NFC')) {
      if (ch === 'đ' || ch === 'Đ') { out += 'd'; continue; }
      const b = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      out += (b.length === 1 ? b : ch).toLowerCase();
    }
    return out;
  }
  const num = s => { // "729,9" | "1.234,5" | "729.9" -> số
    let t = String(s || '').replace(/[^\d.,]/g, '');
    if (!t) return null;
    const lastC = t.lastIndexOf(','), lastD = t.lastIndexOf('.');
    if (lastC >= 0 && lastD >= 0) t = lastC > lastD ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    else if (lastC >= 0) t = t.replace(',', '.');
    else if (lastD >= 0 && (t.match(/\./g) || []).length > 1) t = t.replace(/\./g, '');
    const v = parseFloat(t); return isFinite(v) ? v : null;
  };

  // Phân tích văn bản OCR của trang 1 Giấy chứng nhận -> các trường tính giá.
  function parseSoDoText(text) {
    const o = String(text || '').normalize('NFC'), s = fold(o), r = { soTo: null, soThua: null, dienTichDat: null, dienTichNongNghiep: null, phuongXa: null, duong: null, notes: [] };
    let m;
    if ((m = /thua\s*dat\s*so\s*[:;.,]?\s*(\d{1,6})/.exec(s))) r.soThua = m[1];
    if ((m = /to\s*ban\s*do\s*so\s*[:;.,]?\s*(\d{1,4})/.exec(s))) r.soTo = m[1];
    if ((m = /dien\s*tich\s*[:;.,]?\s*([\d.,]+)\s*m/.exec(s))) r.dienTichDat = num(m[1]);
    // Mục "Loại đất": tách từng dòng "<tên loại> <diện tích> m²"
    const a = s.search(/loai\s*dat/), b = s.search(/thoi\s*han/);
    if (a >= 0) {
      const seg = s.slice(a, b > a ? b : a + 400).replace(/^loai\s*dat\s*[:;.,]?/, '');
      let res = 0, agri = 0, found = 0;
      for (const part of seg.split(/[;]/)) {
        const mm = /([a-z][a-z\s+]*?)\s*([\d]+(?:[.,]\d+)?)\s*m/.exec(part);
        if (!mm) continue;
        const v = num(mm[2]); if (v == null) continue; found++;
        if (/\bdat\s*o\b|\bo\s*tai\b|do\s*thi|nong\s*thon\s*$|\bont\b|\bodt\b/.test(mm[1].trim() + ' ')) res += v; else agri += v;
      }
      if (found) {
        r.dienTichNongNghiep = Math.round(agri * 10) / 10;
        if (r.dienTichDat != null && Math.abs(res + agri - r.dienTichDat) > 0.6 && Math.abs(res + agri - r.dienTichDat / 10) <= 0.6) { // OCR làm mất dấu phẩy: 7299 thay vì 729,9
          r.notes.push(`Diện tích đọc là ${r.dienTichDat} (mất dấu phẩy) — đã lấy tổng các loại đất ${(res + agri).toFixed(1)}`); r.dienTichDat = Math.round((res + agri) * 10) / 10;
        } else if (r.dienTichDat != null && Math.abs(res + agri - r.dienTichDat) > 0.6) r.notes.push(`Tổng các loại đất (${(res + agri).toFixed(1)}) khác diện tích (${r.dienTichDat}) — kiểm tra lại số OCR`);
      }
    }
    if ((m = /dia\s*chi\s*[:;.,]?\s*([^\n]+)/.exec(s))) {
      const rawLine = o.slice(m.index + m[0].length - m[1].length, m.index + m[0].length).trim().replace(/[.\s]+$/, '');
      const parts = rawLine.split(',').map(x => x.trim()).filter(Boolean);
      const w = parts.find(p => /^(xa|phuong|thi\s*tran)\b/.test(fold(p)));
      if (w) r.phuongXa = w.replace(/[^\p{L}\p{N}\s()]/gu, '').replace(/\s+/g, ' ').trim();
      const st = parts.find(p => /^duong\b/.test(fold(p))); if (st) r.duong = st.replace(/^đường\s*/i, '');
    }
    return r;
  }

  // Tiền xử lý: chỉ giữ nét chữ ĐEN (họa tiết hồng/đỏ của sổ gây nhiễu rất mạnh nếu để nguyên).
  function binarize(canvas, thr) {
    const ctx = canvas.getContext('2d'), img = ctx.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
    const hist = new Array(256).fill(0);
    for (let i = 0; i < d.length; i += 4) hist[Math.max(d[i], d[i + 1], d[i + 2])]++;
    if (thr == null) { // nét chữ đen chiếm ~2-3% điểm ảnh: lấy mức sáng của 3% điểm tối nhất + 20, giới hạn 80..110
      let acc = 0, total = d.length / 4, t = 85; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.03) { t = v; break; } }
      thr = Math.min(110, Math.max(80, t + 20));
    }
    for (let i = 0; i < d.length; i += 4) { const v = Math.max(d[i], d[i + 1], d[i + 2]) < thr ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    ctx.putImageData(img, 0, 0); return thr;
  }

  let _loading = null;
  function loadScript(src) { return new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = () => rej(new Error('Không tải được bộ đọc chữ (' + src + ')')); document.head.appendChild(el); }); }
  async function getWorker(onProgress) {
    if (!root.Tesseract) await loadScript('./vendor/tesseract/tesseract.min.js');
    if (!_loading) {
      const base = new URL('./vendor/tesseract/', document.baseURI).href;
      _loading = root.Tesseract.createWorker('vie', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: false, workerBlobURL: false, logger: m => { if (onProgress && m && m.status) onProgress(m); } })
        .then(async w => { await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w; })
        .catch(e => { _loading = null; throw e; });
    }
    return _loading;
  }

  async function imageToCanvas(file, maxSide) {
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Không mở được ảnh')); i.src = url; });
      const L = Math.max(im.naturalWidth, im.naturalHeight), k = L >= 2000 ? Math.min(1, maxSide / L) : Math.min(2, maxSide / L), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c;
    } finally { URL.revokeObjectURL(url); }
  }

  const score = f => ['soTo', 'soThua', 'dienTichDat', 'dienTichNongNghiep', 'phuongXa'].reduce((n, k) => n + (f[k] != null && f[k] !== '' ? 1 : 0), 0);
  function cloneCanvas(src) { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c; }

  // Thử tối đa 5 cách xử lý ảnh (ngưỡng đen / kích thước khác nhau), lấy kết quả đọc được nhiều trường nhất.
  async function ocrSoDoFile(file, onProgress) {
    const w = await getWorker(onProgress);
    const base = await imageToCanvas(file, 2600); // ảnh nhỏ được phóng tới ~2600px (tối đa 2 lần) để đọc rõ dấu phẩy
    const probe = cloneCanvas(base), thr0 = binarize(probe);
    const attempts = [[1, thr0], [1, Math.max(70, thr0 - 15)], [1, Math.min(125, thr0 + 12)], [0.8, thr0], [1.15, thr0]];
    let best = null;
    for (const [k, thr] of attempts) {
      let c = cloneCanvas(base);
      if (k !== 1) { const c2 = document.createElement('canvas'); c2.width = Math.round(c.width * k); c2.height = Math.round(c.height * k); c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height); c = c2; }
      binarize(c, thr);
      const out = await w.recognize(c), text = out && out.data ? out.data.text : '', fields = parseSoDoText(text), sc = score(fields) - (fields.notes.length ? 0.5 : 0);
      if (!best || sc > best.sc) best = { text, fields, sc };
      if (best.sc >= 4.5) break; // đủ tờ, thửa, diện tích, đất NN (+ phường/xã) và số liệu khớp nhau
    }
    return { text: best.text, fields: best.fields };
  }

  // v5.4: đọc chữ từ ảnh chụp màn hình tin rao (nền sạch → không cần lọc nhị phân)
  async function ocrTextFile(file, onProgress) {
    const w = await getWorker(onProgress);
    const c = await imageToCanvas(file, 2000);
    const out = await w.recognize(c);
    return { text: out && out.data ? out.data.text : '' };
  }

  const API = { fold, num, parseSoDoText, binarize, ocrSoDoFile, ocrTextFile };
  root.SVOCR = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
