/**
 * SmartVal Pro v5.2 — CORE (hàm thuần, không đụng DOM, có kiểm thử tự động)
 * Dùng chung cho trình duyệt (window.SV) và Node (require) để test.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SV = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ======================= HẰNG SỐ =======================
  const RADIUS_M = 2000;
  const MIN_PICKS = 3;
  const ADJ_KEYS = ['negotiation', 'time', 'location', 'area', 'frontage', 'shape', 'legal'];
  const ADJ_LABELS = {
    negotiation: 'Thương lượng', time: 'Thời điểm', location: 'Vị trí / Độ rộng đường',
    area: 'Quy mô diện tích', frontage: 'Mặt tiền', shape: 'Hình dáng', legal: 'Pháp lý'
  };
  const ADJ_SHORT = { negotiation: 'TL', time: 'TĐ', location: 'VT', area: 'DT', frontage: 'MT', shape: 'HD', legal: 'PL' };
  const ADJ_LIMIT = 15; // ±% mỗi yếu tố
  const SHAPES = ['Vuông vắn', 'Nở hậu', 'Lô góc (2 mặt tiền)', 'Thóp hậu', 'Méo / không vuông'];
  const LEGALS = ['Sổ đỏ/Sổ hồng riêng', 'Đồng sở hữu', 'Đang chờ sổ', 'Giấy tờ khác'];
  const SOURCES = ['Khảo sát thực tế', 'Web BĐS', 'Facebook/Zalo', 'Hồ sơ cũ', 'Khác'];
  const OLD_SOURCE = 'Hồ sơ cũ';
  // v6.1: công trình trên đất & cơ cấu loại đất
  const BUILD_STATUS = ['none', 'registered', 'unregistered'];
  const BUILD_LABELS = { none: 'Đất trống (không có công trình)', registered: 'Có công trình — đã hoàn công, đã lên sổ', unregistered: 'Có công trình — chưa hoàn công / chưa lên sổ' };
  const DEFAULT_AGRI_RATIO = 30;
  const HAZARD_MIN = { cemetery: 50, grave: 30, religious: 30 };
  const HAZARD_WARN = { cemetery: 80, grave: 50, religious: 50 };

  // ======================= TIỆN ÍCH =======================
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"'`]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[ch]));
  }
  function normTxt(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (v == null || v === '') return null;
    const n = parseFloat(String(v).replace(/[^\d.\-]/g, ''));
    return isFinite(n) ? n : null;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function fmtVND(n) { return Math.round(n || 0).toLocaleString('vi-VN'); }
  function fmtShortTr(n) { return ((n || 0) / 1e6).toFixed(1).replace('.', ',') + ' tr'; }
  function fmtShortTy(n) { return (n || 0) >= 1e9 ? (n / 1e9).toFixed(2).replace('.', ',') + ' tỷ' : fmtShortTr(n); }
  function fmtPct(v, d) { const x = (v || 0); return (x > 0 ? '+' : '') + x.toFixed(d == null ? 1 : d) + '%'; }
  function median(arr) {
    if (!arr.length) return null;
    const s = arr.slice().sort((a, b) => a - b), m = s.length;
    return m % 2 ? s[(m - 1) / 2] : (s[m / 2 - 1] + s[m / 2]) / 2;
  }
  function roundTo(n, step) { return Math.round(n / step) * step; }

  // ======================= BẰNG CHỮ (tiếng Việt chuẩn) =======================
  const DIGIT = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  function readTriple(n, full) {
    const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10, s = [];
    if (h > 0 || full) s.push(DIGIT[h], 'trăm');
    if (t > 1) {
      s.push(DIGIT[t], 'mươi');
      if (u === 1) s.push('mốt'); else if (u === 4) s.push('tư'); else if (u === 5) s.push('lăm'); else if (u > 0) s.push(DIGIT[u]);
    } else if (t === 1) {
      s.push('mười');
      if (u === 5) s.push('lăm'); else if (u > 0) s.push(DIGIT[u]);
    } else if (u > 0) {
      if (h > 0 || full) s.push('lẻ');
      s.push(DIGIT[u]);
    }
    return s.join(' ');
  }
  function wordsBelowBillion(n, forceFull) { // 0 <= n < 1e9
    const units = ['', 'nghìn', 'triệu'];
    const groups = [Math.floor(n / 1e6) % 1000, Math.floor(n / 1e3) % 1000, n % 1000];
    const out = [];
    let started = !!forceFull;
    groups.forEach((g, i) => {
      if (g === 0) return;
      out.push(readTriple(g, started), units[2 - i]);
      started = true;
    });
    return out.filter(Boolean).join(' ');
  }
  function moneyToWords(value) {
    const n = Math.round(Math.abs(value || 0));
    if (n === 0) return 'Không đồng';
    let s;
    if (n >= 1e9) {
      const high = Math.floor(n / 1e9), low = n % 1e9;
      const highWords = high >= 1e9 ? null : wordsBelowBillion(high, false);
      if (highWords === null) throw new RangeError('Số quá lớn');
      s = highWords + ' tỷ' + (low > 0 ? ' ' + wordsBelowBillion(low, true) : '');
    } else s = wordsBelowBillion(n, false);
    s = s.replace(/\s+/g, ' ').trim();
    return s.charAt(0).toUpperCase() + s.slice(1) + ' đồng';
  }

  // ======================= HÌNH HỌC / KHOẢNG CÁCH =======================
  function haversineMeters(lat1, lng1, lat2, lng2) {
    if ([lat1, lng1, lat2, lng2].some(v => v == null || !isFinite(v))) return null;
    const R = 6371000, r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  // Khoảng cách từ điểm đến đa giác/đường (mảng {lat,lon}); điểm nằm trong đa giác đóng => 0
  function distToGeometry(lat, lng, geom) {
    if (!Array.isArray(geom) || !geom.length) return null;
    const k = Math.PI / 180, mLat = 111320, mLng = 111320 * Math.cos(lat * k);
    const P = geom.map(p => [(p.lon - lng) * mLng, (p.lat - lat) * mLat]);
    if (P.length === 1) return Math.hypot(P[0][0], P[0][1]);
    const closed = P.length > 3 && P[0][0] === P[P.length - 1][0] && P[0][1] === P[P.length - 1][1];
    if (closed) { // điểm (0,0) trong đa giác?
      let inside = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [xi, yi] = P[i], [xj, yj] = P[j];
        if ((yi > 0) !== (yj > 0) && (0 < (xj - xi) * (0 - yi) / (yj - yi) + xi)) inside = !inside;
      }
      if (inside) return 0;
    }
    let best = Infinity;
    for (let i = 0; i < P.length - 1; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[i + 1], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
      let t = L === 0 ? 0 : clamp(-(x1 * dx + y1 * dy) / L, 0, 1);
      best = Math.min(best, Math.hypot(x1 + t * dx, y1 + t * dy));
    }
    return best;
  }
  function parseCoordInput(text) {
    const s = String(text || '').trim();
    if (!s) return { error: 'Chưa nhập tọa độ' };
    if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(s)) return { error: 'Link rút gọn Google Maps không đọc được — hãy mở link, copy tọa độ (lat, lng) rồi dán vào đây' };
    let m = s.match(/!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/) || s.match(/@(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/) || s.match(/(-?\d{1,3}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/);
    if (!m) return { error: 'Nhập dạng: 15.5741, 108.4755' };
    const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) return { error: 'Tọa độ ngoài phạm vi hợp lệ' };
    const out = { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
    if (!(lat >= 8 && lat <= 24 && lng >= 102 && lng <= 110)) out.warn = 'Tọa độ nằm ngoài lãnh thổ Việt Nam — kiểm tra lại thứ tự lat, lng';
    return out;
  }

  // ======================= NGÀY =======================
  function todayStr(now) { const d = now ? new Date(now) : new Date(); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function validDateStr(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00')); }
  function daysSince(dateStr, now) {
    if (!validDateStr(dateStr)) return null;
    const a = new Date(dateStr + 'T00:00:00').getTime(), b = new Date(todayStr(now) + 'T00:00:00').getTime();
    return Math.max(0, Math.round((b - a) / 86400000));
  }
  function fmtDateVN(dateStr) { return validDateStr(dateStr) ? dateStr.split('-').reverse().join('/') : '—'; }

  // ======================= LÀM SẠCH DỮ LIỆU (từ file / cloud / form) =======================
  function cleanId(v, fallbackPrefix) {
    const s = String(v == null ? '' : v).replace(/[^A-Za-z0-9_\-]/g, '_').slice(0, 64);
    return s || (fallbackPrefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  }
  function cleanStr(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 200); }

  function sanitizeComp(raw) {
    const errors = [];
    if (!raw || typeof raw !== 'object') return { ok: false, errors: ['Dữ liệu rỗng'] };
    const street = cleanStr(raw.street, 120);
    const landArea = num(raw.landArea), asking = num(raw.askingPrice);
    const lat = num(raw.lat), lng = num(raw.lng);
    if (!street) errors.push('Thiếu tên đường');
    if (!(landArea > 0 && landArea <= 1e6)) errors.push('Diện tích đất không hợp lệ');
    if (!(asking > 0 && asking <= 1e13)) errors.push('Giá chào/giá bán không hợp lệ');
    if (!(lat != null && lng != null && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) errors.push('Thiếu tọa độ hợp lệ');
    const neg = num(raw.negotiatedPrice);
    if (neg != null && neg > 0 && neg > asking * 1.2) errors.push('Giá thương lượng lớn hơn giá chào quá 20% — kiểm tra lại');
    if (errors.length) return { ok: false, errors };
    // Dữ liệu cũ chưa có trạng thái công trình: có DT sàn → coi như đã lên sổ (giữ nguyên kết quả cũ); không có → đất trống
    const bStatus = BUILD_STATUS.includes(raw.buildStatus) ? raw.buildStatus : ((num(raw.constructionArea) || 0) > 0 ? 'registered' : 'none');
    const comp = {
      id: cleanId(raw.id, 'ts'),
      area: cleanStr(raw.area, 60), ward: cleanStr(raw.ward, 80), street,
      landArea, frontage: clamp(num(raw.frontage) || 0, 0, 200), roadWidth: clamp(num(raw.roadWidth) || 0, 0, 200),
      shape: SHAPES.includes(raw.shape) ? raw.shape : SHAPES[0],
      legalStatus: LEGALS.includes(raw.legalStatus) ? raw.legalStatus : LEGALS[0],
      agriArea: clamp(num(raw.agriArea) || 0, 0, landArea), agriRatio: clamp(num(raw.agriRatio) == null ? DEFAULT_AGRI_RATIO : num(raw.agriRatio), 0, 100),
      buildStatus: bStatus,
      constructionArea: bStatus === 'none' ? 0 : clamp(num(raw.constructionArea) || 0, 0, 1e5),
      constructionQuality: bStatus === 'none' ? 100 : clamp(num(raw.constructionQuality) == null ? 100 : num(raw.constructionQuality), 0, 100),
      constructionUnitCost: bStatus === 'none' ? 0 : clamp(num(raw.constructionUnitCost) || 0, 0, 1e9),
      askingPrice: asking, negotiatedPrice: neg > 0 ? neg : null,
      sourceType: SOURCES.includes(raw.sourceType) ? raw.sourceType : 'Khác',
      reliabilityScore: clamp(Math.round(num(raw.reliabilityScore) || 3), 1, 5),
      infoDate: validDateStr(raw.infoDate) ? raw.infoDate : '',
      sourceNote: cleanStr(raw.sourceNote, 300),
      lat: +lat.toFixed(6), lng: +lng.toFixed(6),
      createdBy: cleanStr(raw.createdBy, 120), createdByUid: cleanStr(raw.createdByUid, 128),
      createdAt: num(raw.createdAt) || 0, updatedAt: num(raw.updatedAt) || 0
    };
    return { ok: true, comp, errors: [] };
  }
  function sanitizeFrameworkRow(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const unitPrice = num(raw.unitPrice), street = cleanStr(raw.street, 120);
    if (!street || !(unitPrice > 0 && unitPrice < 1e10)) return null;
    const area = /hoi an/.test(normTxt(raw.area)) ? 'Hội An' : (/tam ky/.test(normTxt(raw.area)) ? 'Tam Kỳ' : cleanStr(raw.area, 40));
    return {
      id: cleanId(raw.id, 'fw'), area, ward: cleanStr(raw.ward, 80) || area, street,
      segment: cleanStr(raw.segment, 240) || 'Toàn tuyến',
      ubndPrice: Math.max(0, num(raw.ubndPrice) || 0), oldNabPrice: Math.max(0, num(raw.oldNabPrice) || 0), unitPrice
    };
  }
  function sanitizeHazard(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const lat = num(raw.lat), lng = num(raw.lng);
    if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return {
      id: cleanId(raw.id, 'hz'), type: HAZARD_MIN[raw.type] ? raw.type : 'grave', name: cleanStr(raw.name, 120) || 'Điểm kiêng kỵ',
      lat: +lat.toFixed(6), lng: +lng.toFixed(6), by: cleanStr(raw.by, 120), at: cleanStr(raw.at, 40),
      createdByUid: cleanStr(raw.createdByUid, 128), createdAt: num(raw.createdAt) || 0
    };
  }
  function sanitizeValuation(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const total = num(raw.total);
    if (!(total > 0)) return null;
    let snapshot = null;
    if (raw.snapshot && typeof raw.snapshot === 'object') { try { snapshot = JSON.parse(JSON.stringify(raw.snapshot)); } catch (_) { snapshot = null; } }
    return {
      id: cleanId(raw.id, 'hs'), title: cleanStr(raw.title, 160), area: cleanStr(raw.area, 60), street: cleanStr(raw.street, 120),
      mode: raw.mode === 'compare' ? 'compare' : 'framework', conf: cleanStr(raw.conf, 20), total, unit: num(raw.unit) || 0,
      date: cleanStr(raw.date, 40), by: cleanStr(raw.by, 120), createdByUid: cleanStr(raw.createdByUid, 128), createdAt: num(raw.createdAt) || 0, rev: Math.max(1, Math.round(num(raw.rev)) || 1), updatedAt: num(raw.updatedAt) || 0, updatedBy: cleanStr(raw.updatedBy, 120), snapshot
    };
  }
  function toList(v) { // Firebase trả mảng hoặc object
    if (!v) return [];
    return (Array.isArray(v) ? v : Object.values(v)).filter(Boolean);
  }

  // ======================= TÍNH GIÁ =======================
  // v6.1: Đơn giá đất THUẦN quy về đất Ở = (Giá chào − giá trị công trình) / diện tích quy đổi.
  // Diện tích quy đổi = đất ở + đất không phải đất ở × tỷ lệ quy đổi (cùng cách tính với tài sản định giá).
  function effectiveArea(land, agri, ratioPct) {
    land = Math.max(0, land || 0); agri = clamp(agri || 0, 0, land); ratioPct = clamp(ratioPct == null ? 0 : ratioPct, 0, 100);
    return (land - agri) + agri * (ratioPct / 100);
  }
  function compBuildStatus(c) { return BUILD_STATUS.includes(c && c.buildStatus) ? c.buildStatus : (((c && c.constructionArea) || 0) > 0 ? 'registered' : 'none'); }
  function compEffectiveArea(c) { return effectiveArea(c.landArea, c.agriArea || 0, c.agriRatio == null ? DEFAULT_AGRI_RATIO : c.agriRatio); }
  // Giá trị công trình bị trừ khỏi giá chào của TSSS: giá thị trường đã gồm nhà dù nhà đã hay chưa lên sổ → trừ cả hai; đất trống không trừ.
  function compBuildDeduct(c) {
    if (compBuildStatus(c) === 'none') return 0;
    return (c.constructionArea || 0) * (c.constructionUnitCost || 0) * ((c.constructionQuality == null ? 100 : c.constructionQuality) / 100);
  }
  function calcPureUnit(c) {
    const eff = compEffectiveArea(c);
    return eff > 0 ? Math.round(Math.max(0, (c.askingPrice || 0) - compBuildDeduct(c)) / eff) : 0;
  }
  // Tỷ trọng đất ở trong tổng diện tích (0..1)
  function resShare(land, agri) { land = Math.max(0, land || 0); return land > 0 ? (land - clamp(agri || 0, 0, land)) / land : 1; }
  function buildValue(area, cost, qualPct) { return Math.round(Math.max(0, area || 0) * Math.max(0, cost || 0) * (clamp(qualPct == null ? 100 : qualPct, 0, 100) / 100)); }
  function maxLoan(grand, ltvPct) { return Math.floor((grand * (clamp(ltvPct == null ? 70 : ltvPct, 0, 100) / 100)) / 1e6) * 1e6; }

  // Ma trận hệ số hẻm chính theo Quy định NAB (giữ nguyên bản v51 đã đối chiếu mốc biên) — cần chuyên viên đối chiếu quy định gốc
  function getNabMainAlleyCoef(vt1PriceVnd, posKey) {
    if (posKey === 'vt1') return { coef: 1.0, tierLabel: 'Mặt tiền (VT1)' };
    if (posKey === 'no_access') return { coef: 0, tierLabel: 'Không có đường vào' };
    const tr = (vt1PriceVnd || 0) / 1e6;
    const colIdx = { vt2_7: 0, vt2_5: 1, vt3_4: 2, vt3_3: 3, vt4_2: 4, vt4_1: 5 }[posKey];
    if (colIdx === undefined) return { coef: 1.0, tierLabel: 'Mặt tiền' };
    let row, tierLabel;
    if (tr > 150) { row = [0.45, 0.40, 0.35, 0.30, 0.25, 0.20]; tierLabel = '>150 tr/m²'; }
    else if (tr > 100) { row = [0.50, 0.45, 0.40, 0.35, 0.30, 0.25]; tierLabel = '>100–150 tr/m²'; }
    else if (tr > 60) { row = [0.55, 0.50, 0.45, 0.40, 0.35, 0.30]; tierLabel = '>60–100 tr/m²'; }
    else if (tr > 40) { row = [0.60, 0.55, 0.50, 0.45, 0.35, 0.30]; tierLabel = '>40–60 tr/m²'; }
    else if (tr > 20) { row = [0.65, 0.60, 0.55, 0.45, 0.40, 0.35]; tierLabel = '>20–40 tr/m²'; }
    else if (tr > 10) { row = [0.70, 0.65, 0.60, 0.55, 0.50, 0.45]; tierLabel = '>10–20 tr/m²'; }
    else { row = [0.75, 0.70, 0.65, 0.60, 0.55, 0.50]; tierLabel = '≤10 tr/m²'; }
    return { coef: row[colIdx], tierLabel };
  }

  function wardRows(fw, zone) {
    const z = normTxt(zone);
    if (!z) return [];
    return fw.filter(r => normTxt(r.ward) === z || normTxt(r.area) === z);
  }
  // Tra Khung giá: KHÔNG tự chọn thay khi không khớp
  function findFrameworkCandidates(fw, zone, streetText) {
    const rows = wardRows(fw, zone);
    const q = normTxt(streetText).replace(/^duong\s+/, '');
    if (!rows.length) return { zoneInFramework: false, wardRows: [], matches: [], query: q };
    if (q.length < 2) return { zoneInFramework: true, wardRows: rows, matches: [], query: q };
    const key = r => normTxt(r.street).replace(/^duong\s+/, '');
    const exact = rows.filter(r => key(r) === q);
    const matches = exact.length ? exact : rows.filter(r => { const rs = key(r); return rs.includes(q) || q.includes(rs); });
    return { zoneInFramework: true, wardRows: rows, matches, query: q };
  }

  function calcFramework(o) {
    const row = o.row, posKey = o.posKey || 'vt1';
    if (!row) return null;
    const fmt = fmtVND;
    if (posKey === 'no_access') {
      const st = row.ubndPrice || 0;
      return {
        posKey, isAlley: false, unitApplied: st, totalCoef: row.unitPrice > 0 ? st / row.unitPrice : 0,
        formulaShort: 'Đơn giá đất Nhà nước (UBND)',
        formulaDetail: st > 0 ? `Không có đường vào → áp dụng Giá UBND (${fmt(st)} đ/m²)` : 'Chưa có dữ liệu Giá UBND cho đoạn đường này',
        reportNote: `Vị trí không có đường vào: áp dụng Đơn giá đất Nhà nước theo Quy định NAB (${fmt(st)} đ/m²).`
      };
    }
    if (posKey === 'vt1') {
      const unit = roundTo(row.unitPrice, 100000);
      return {
        posKey, isAlley: false, unitApplied: unit, totalCoef: 1.0, formulaShort: 'VT1 — 100%',
        formulaDetail: 'Mặt tiền đường chính (chưa cộng/trừ yếu tố lô góc, hình dáng)',
        reportNote: `Vị trí 1 (Mặt tiền đường chính): hệ số 100%, đơn giá áp dụng ${fmt(unit)} đ/m².`
      };
    }
    const main = getNabMainAlleyCoef(row.unitPrice, posKey);
    const kSurf = o.kSurf || 1, kSub = o.kSub || 1, kDist = o.kDist || 1;
    const total = main.coef * kSurf * kSub * kDist;
    const unit = roundTo(row.unitPrice * total, 100000);
    return {
      posKey, isAlley: true, kMain: main.coef, kSurf, kSub, kDist, totalCoef: total, tierLabel: main.tierLabel, unitApplied: unit,
      formulaShort: `Hệ số tổng: ${(total * 100).toFixed(1)}% (×${total.toFixed(4)})`,
      formulaDetail: `Hẻm chính ${main.coef.toFixed(2)} (khung ${main.tierLabel}) × Mặt hẻm ${kSurf.toFixed(2)} × Hẻm phụ ${kSub.toFixed(2)} × KC ${kDist.toFixed(2)}`
    };
  }

  // Bật/tắt yếu tố 'Thời điểm' (Admin quyết định theo biểu mẫu NAB). Sửa tại chỗ để mọi hàm dùng ADJ_KEYS đều theo.
  function setTimeFactor(on) { const i = ADJ_KEYS.indexOf('time'); if (on && i < 0) ADJ_KEYS.splice(1, 0, 'time'); if (!on && i >= 0) ADJ_KEYS.splice(i, 1); }
  // Khóa phân quyền theo email (Firebase không cho dấu chấm trong khóa): viết thường, '.' -> ','
  function emailKey(email) { return String(email || '').trim().toLowerCase().replace(/\./g, ','); }
  function defaultAdj() { const a = {}; ADJ_KEYS.forEach(k => a[k] = 0); return a; }
  function adjTotal(a) { return ADJ_KEYS.reduce((s, k) => s + (a[k] || 0), 0); }
  function adjAbsTotal(a) { return ADJ_KEYS.reduce((s, k) => s + Math.abs(a[k] || 0), 0); }

  function suggestAdj(sub, c, learnedNeg) {
    const r1 = v => Math.round(v * 10) / 10, lim = v => clamp(r1(v), -ADJ_LIMIT, ADJ_LIMIT);
    let neg, negBasis;
    if (c.negotiatedPrice > 0 && c.askingPrice > 0) { neg = (c.negotiatedPrice / c.askingPrice - 1) * 100; negBasis = 'giá thương lượng thực tế'; }
    else if (learnedNeg && learnedNeg[c.sourceType] != null) { neg = learnedNeg[c.sourceType]; negBasis = 'trung vị tự học theo nguồn'; }
    else { neg = c.sourceType === 'Web BĐS' ? -5 : (c.sourceType === 'Facebook/Zalo' ? -7 : 0); negBasis = 'mặc định theo nguồn'; }
    if (c.sourceType === OLD_SOURCE) { neg = 0; negBasis = 'hồ sơ cũ — không phải giá chào'; }
    const loc = (sub.roadWidth > 0 && c.roadWidth > 0) ? (sub.roadWidth - c.roadWidth) * 2 : 0;
    let area = 0;
    const subEff = sub.effectiveArea > 0 ? sub.effectiveArea : sub.landArea, cEff = compEffectiveArea(c);
    if (subEff > 0 && cEff > 0) { const r = subEff / cEff; area = r < 0.67 ? 4 : r < 0.83 ? 2 : r <= 1.2 ? 0 : r <= 1.5 ? -2 : -4; }
    const front = (sub.frontage > 0 && c.frontage > 0) ? clamp((sub.frontage - c.frontage) * 1.5, -10, 10) : 0;
    const shapeMap = { 'Vuông vắn': 0, 'Nở hậu': 2, 'Lô góc (2 mặt tiền)': 5, 'Thóp hậu': -5, 'Méo / không vuông': -3 };
    const legalMap = { 'Sổ đỏ/Sổ hồng riêng': 0, 'Đồng sở hữu': -5, 'Đang chờ sổ': -10, 'Giấy tờ khác': -15 };
    return {
      adj: {
        negotiation: lim(neg), time: 0, location: lim(loc), area: lim(area), frontage: lim(front),
        shape: lim((shapeMap[sub.shape] || 0) - (shapeMap[c.shape] || 0)), legal: lim((legalMap[sub.legalStatus] || 0) - (legalMap[c.legalStatus] || 0))
      },
      negBasis
    };
  }

  // So sánh: bắt buộc đủ 3 TSSS. comps: mảng 3 phần tử (object | null), adjs: mảng 3 object
  function calcCompare(o) {
    const items = [];
    let maxAbs = 0; const warnings = []; let hasRed = false;
    const seenIds = new Set();
    for (let i = 0; i < MIN_PICKS; i++) {
      const c = o.comps[i]; if (!c) continue;
      if (seenIds.has(c.id)) { warnings.push(`TSSS ${i + 1} trùng với một TSSS đã chọn — mỗi TSSS chỉ được dùng một lần.`); continue; }
      seenIds.add(c.id);
      const a = o.adjs[i] || defaultAdj(), tot = adjTotal(a), abs = adjAbsTotal(a), pure = calcPureUnit(c);
      const adjU = Math.round(pure * (1 + tot / 100));
      maxAbs = Math.max(maxAbs, abs);
      items.push({ idx: i, comp: c, adj: a, total: tot, abs, pure, adjU });
      if (abs > 30) { hasRed = true; warnings.push(`TSSS ${i + 1}: tổng điều chỉnh tuyệt đối ${abs.toFixed(1)}% vượt 30%.`); }
      else if (abs > 25) warnings.push(`TSSS ${i + 1}: tổng điều chỉnh tuyệt đối ${abs.toFixed(1)}% vượt 25%.`);
      if (!(adjU > 0)) warnings.push(`TSSS ${i + 1}: đơn giá sau điều chỉnh không hợp lệ (giá chào thấp hơn giá trị công trình?).`);
      if (o.subResShare != null) {
        const cs = resShare(c.landArea, c.agriArea), d = Math.abs(cs - o.subResShare) * 100;
        if (d > 30) warnings.push(`TSSS ${i + 1}: cơ cấu loại đất khác nhiều so với tài sản (đất ở ${Math.round(cs * 100)}% so với ${Math.round(o.subResShare * 100)}%) — nên chọn TSSS cùng loại đất, kết quả phụ thuộc nhiều vào tỷ lệ quy đổi.`);
      }
      if (compBuildStatus(c) !== 'none' && !(compBuildDeduct(c) > 0)) warnings.push(`TSSS ${i + 1}: có công trình nhưng chưa có đơn giá/diện tích xây dựng — đơn giá đất thuần có thể bị tính cao.`);
    }
    const valid = items.filter(x => x.adjU > 0);
    const res = { items, validPicks: valid.length, maxAbsAdj: maxAbs, spreadPct: 0, unitApplied: 0, landTotal: 0, grandTotal: 0, maxLoan: 0, warnings, hasRed, ready: false, missing: Math.max(0, MIN_PICKS - valid.length) };
    if (valid.length < MIN_PICKS || !(o.effectiveArea > 0)) return res;
    const avg = valid.reduce((s, x) => s + x.adjU, 0) / valid.length;
    res.avg = avg;
    res.unitApplied = roundTo(avg, 100000);
    res.spreadPct = ((Math.max(...valid.map(x => x.adjU)) - Math.min(...valid.map(x => x.adjU))) / avg) * 100;
    if (res.spreadPct > 15) warnings.push(`Chênh lệch đơn giá giữa các TSSS là ${res.spreadPct.toFixed(1)}% (> 15%).`);
    res.landTotal = Math.round(res.unitApplied * o.effectiveArea);
    res.grandTotal = res.landTotal + (o.buildValue || 0);
    res.maxLoan = maxLoan(res.grandTotal, o.ltv);
    res.ready = true;
    return res;
  }

  function computeConfidence(o) {
    if (o.mode === 'framework') {
      if (o.marketN < 3 || o.marketMedian == null) return { level: 'Trung bình', color: 'amber', reason: 'Khớp Khung giá NAB nhưng chưa đủ 3 TSSS thị trường trong 2 km để đối chiếu.' };
      if (o.marketDiffPct != null && Math.abs(o.marketDiffPct) > 20) return { level: 'Trung bình', color: 'amber', reason: `Khớp Khung NAB nhưng chênh ${Math.abs(o.marketDiffPct).toFixed(1)}% so với trung vị thị trường 2 km — kiểm tra lại đoạn đường.` };
      return { level: 'Cao', color: 'emerald', reason: `Khớp Khung giá chuẩn NAB và tương đồng với ${o.marketN} TSSS thị trường trong 2 km.` };
    }
    if (o.validPicks < MIN_PICKS) return { level: 'Thấp', color: 'red', reason: `Mới chọn ${o.validPicks}/${MIN_PICKS} TSSS — cần đủ ${MIN_PICKS} TSSS mới tính giá.` };
    if (o.maxAbsAdj > 30 || o.spreadPct > 15) return { level: 'Thấp', color: 'red', reason: `Chênh lệch đơn giá (${o.spreadPct.toFixed(1)}%) hoặc tổng điều chỉnh (${o.maxAbsAdj.toFixed(1)}%) cao.` };
    if (o.freshMarketPicks >= 2 && o.spreadPct <= 10 && o.maxAbsAdj <= 20 && o.undatedPicks === 0) return { level: 'Cao', color: 'emerald', reason: `Đủ ${MIN_PICKS} TSSS, ≥2 giao dịch thị trường trong 90 ngày, độ phân tán thấp (${o.spreadPct.toFixed(1)}%).` };
    let why = `Đủ ${o.validPicks} TSSS, độ chênh lệch đơn giá ${o.spreadPct.toFixed(1)}%.`;
    if (o.undatedPicks > 0) why += ` ${o.undatedPicks} TSSS chưa có ngày thông tin.`;
    return { level: 'Trung bình', color: 'amber', reason: why };
  }

  function hazardSeverity(type, dist) {
    const minReq = HAZARD_MIN[type] || 30, warnReq = HAZARD_WARN[type] || 50;
    return { minReq, warnReq, severity: dist < minReq ? 'red' : (dist <= warnReq ? 'amber' : 'info') };
  }

  // ======================= BÓC TÁCH TIN RAO (chỉ trả về trường tìm thấy, KHÔNG tự điền giá trị mặc định) =======================
  // v5.4: bóc tách tin rao (dán chữ hoặc chữ đọc từ ảnh chụp) — chỉ điền sẵn, chuyên viên PHẢI kiểm tra từng ô
  function parseListingText(txt) {
    const t = String(txt || '').replace(/ /g, ' '), out = {}, notes = [];
    const fl = s => { s = String(s); const c = s.lastIndexOf(','), d = s.lastIndexOf('.'); if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); else if (c >= 0) s = s.replace(',', '.'); else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, ''); return parseFloat(s); };
    const NUM = '(\\d+(?:[.,]\\d+)?)', MU = '(?:m2|m²|m\\s*vuông|mét\\s*vuông|mét)';
    let m;
    // --- Diện tích đất: ưu tiên có nhãn; "5x20" cho mặt tiền + chiều sâu; tránh nhầm với diện tích sàn/xây dựng
    const floorRe = new RegExp('(?:diện\\s*tích\\s*(?:sàn|xây\\s*dựng|sử\\s*dụng)|dt\\s*(?:sàn|xd|xây|sd)|sàn|xây\\s*dựng|xd)\\s*[:=]?\\s*' + NUM + '\\s*' + MU, 'i');
    if ((m = t.match(floorRe))) out.constructionArea = fl(m[1]);
    let landLabel = t.match(new RegExp('(?:diện\\s*tích(?:\\s*đất)?|dt(?:\\s*đất)?|dtsd|dtcn)\\s*[:=]?\\s*(?:' + NUM + '\\s*(?:m\\s*)?[x×*]\\s*' + NUM + '\\s*m?\\s*=\\s*)?' + NUM + '\\s*' + MU, 'i'));
    if (landLabel && out.constructionArea != null && fl(landLabel[3]) === out.constructionArea) landLabel = null;
    const dim = t.match(new RegExp('\\b' + NUM + '\\s*(?:m\\s*)?[x×*]\\s*' + NUM + '\\s*(?:m\\b)?', 'i'));
    if (landLabel) out.landArea = fl(landLabel[3]);
    else if ((m = t.match(new RegExp(NUM + '\\s*(?:m2|m²|m\\s*vuông|mét\\s*vuông)', 'ig'))) ) {
      const all = [...t.matchAll(new RegExp(NUM + '\\s*(?:m2|m²|m\\s*vuông|mét\\s*vuông)', 'ig'))].map(x => fl(x[1])).filter(v => v !== out.constructionArea);
      if (all.length) out.landArea = all[0];
    }
    if (dim) {
      const w = fl(dim[1]), l = fl(dim[2]);
      if (w > 0 && w < 60 && l > 0 && l < 300) { out.frontage = w; if (out.landArea == null) { out.landArea = Math.round(w * l * 10) / 10; notes.push(`Diện tích suy ra từ kích thước ${w}x${l} m — kiểm tra lại`); } }
    }
    if (out.frontage == null && (m = t.match(new RegExp('(?:ngang|mặt\\s*tiền|mt|chiều\\s*rộng)\\s*[:=]?\\s*' + NUM + '\\s*m?\\b', 'i')))) { const v = fl(m[1]); if (v > 0 && v < 60) out.frontage = v; }
    // --- Đường rộng / lộ giới
    if ((m = t.match(new RegExp('(?:đường|hẻm|kiệt|lộ\\s*giới|ngõ)(?:\\s*(?:rộng|trước\\s*nhà|vào))?\\s*[:=]?\\s*' + NUM + '\\s*m\\b', 'i')))) out.roadWidth = fl(m[1]);
    // --- Giá
    let unitPrice = null;
    if ((m = t.match(new RegExp(NUM + '\\s*(?:triệu|tr)\\s*/\\s*m2?', 'i')))) unitPrice = fl(m[1]) * 1e6;
    const ty = t.match(new RegExp(NUM + '\\s*tỷ(?:\\s*(\\d{1,3})(?:\\s*(triệu|tr))?(?!\\d)(?!\\s*m))?', 'i'));
    if (ty) {
      let v = fl(ty[1]) * 1e9;
      if (ty[2]) {
        const n = parseInt(ty[2], 10), L = ty[2].length;
        if (ty[3]) v += n * 1e6;                       // "4 tỷ 250 triệu"
        else { v += n * (L === 1 ? 1e8 : L === 2 ? 1e7 : 1e6); notes.push(`"${ty[0].trim()}" được hiểu là ${(v / 1e9).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')} tỷ — kiểm tra lại`); }
      }
      out.askingPrice = Math.round(v);
    } else if (unitPrice && out.landArea) { out.askingPrice = Math.round(unitPrice * out.landArea); notes.push(`Giá = đơn giá ${(unitPrice / 1e6)} tr/m² × ${out.landArea} m² — kiểm tra có gồm nhà không`); }
    else if ((m = t.match(new RegExp('(?:giá|gia)\\s*[:=]?\\s*' + NUM + '\\s*(?:triệu|tr)\\b(?!\\s*/)', 'i'))) || (m = t.match(new RegExp(NUM + '\\s*(?:triệu|tr)\\b(?!\\s*/)', 'i')))) { out.askingPrice = Math.round(fl(m[1]) * 1e6); notes.push('Giá lấy theo "triệu" — kiểm tra có phải đơn giá/m² không'); }
    if (ty && unitPrice) notes.push(`Tin có cả giá tổng và đơn giá ${unitPrice / 1e6} tr/m² — đã lấy giá tổng`);
    // --- Đường / phường (chữ HOA đầu từ)
    const CAP = "\\p{Lu}[\\p{Ll}']*", CAPS = '(' + CAP + '(?:\\s+' + CAP + '){0,3})';
    const stRe = new RegExp('(?:mặt\\s*tiền|mt|trục\\s*chính|phố|kiệt|hẻm|đường)\\s+(?!rộng|trước|vào|nội|bê|nhựa|bê tông|\\d)' + CAPS, 'u');
    if ((m = t.match(stRe))) out.street = m[1].replace(/\s+(Đoạn|Gần|Ngay|Phường|Xã|Quận|Huyện|Tp|P|Giá|Diện|Sổ|Nhà|Đất|Bán|Cần)\b.*$/u, '').trim();
    if ((m = t.match(new RegExp('(?:[Pp]hường|[Xx]ã|[Tt]hị\\s*trấn)\\s+' + CAPS, 'u')))) out.ward = (/xã/i.test(m[0]) ? 'Xã ' : /thị/i.test(m[0]) ? 'Thị trấn ' : 'Phường ') + m[1].replace(/\s+(Đoạn|Gần|Ngay|Quận|Huyện|Tp|Giá|Diện|Sổ)\b.*$/u, '').trim();
    // --- Pháp lý, hình dáng, nguồn
    if (/sổ\s*(đỏ|hồng)\s*(riêng|chính\s*chủ)?/i.test(t)) out.legalStatus = LEGALS[0];
    if (/nở\s*hậu/i.test(t)) out.shape = 'Nở hậu'; else if (/thóp\s*hậu/i.test(t)) out.shape = 'Thóp hậu'; else if (/(lô\s*góc|2\s*mặt\s*tiền|hai\s*mặt\s*tiền)/i.test(t)) out.shape = SHAPES[2];
    if ((m = t.match(/https?:\/\/[^\s)>\]"']+/i))) out.sourceNote = 'Nguồn: ' + m[0].slice(0, 200);
    return { fields: out, notes };
  }

  return {
    RADIUS_M, MIN_PICKS, BUILD_STATUS, BUILD_LABELS, DEFAULT_AGRI_RATIO, compBuildStatus, compEffectiveArea, compBuildDeduct, resShare, ADJ_KEYS, setTimeFactor, emailKey, ADJ_LABELS, ADJ_SHORT, ADJ_LIMIT, SHAPES, LEGALS, SOURCES, OLD_SOURCE, HAZARD_MIN, HAZARD_WARN,
    esc, normTxt, num, clamp, fmtVND, fmtShortTr, fmtShortTy, fmtPct, median, roundTo, moneyToWords,
    haversineMeters, distToGeometry, parseCoordInput, todayStr, validDateStr, daysSince, fmtDateVN,
    cleanId, cleanStr, sanitizeComp, sanitizeFrameworkRow, sanitizeHazard, sanitizeValuation, toList,
    calcPureUnit, effectiveArea, buildValue, maxLoan, getNabMainAlleyCoef, wardRows, findFrameworkCandidates, calcFramework,
    defaultAdj, adjTotal, adjAbsTotal, suggestAdj, calcCompare, computeConfidence, hazardSeverity, parseListingText
  };
});
