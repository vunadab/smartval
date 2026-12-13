/**
 * SmartVal Pro v5.2 — APP (1/4): trạng thái, form tài sản, tính giá, giao diện chính
 * Các tệp js/map.js, js/data.js, js/report.js dùng chung phạm vi toàn cục với tệp này.
 */
'use strict';

const $ = id => document.getElementById(id);
const { esc, normTxt, fmtVND, fmtShortTr, fmtShortTy } = SV;

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const ZONES = [
  { group: 'TP. Đà Nẵng — Khu vực Tam Kỳ (KGĐC NAB 2026)', items: [['Phường Tam Kỳ', 'Phường Tam Kỳ (NAB 2026)'], ['Phường Bàn Thạch', 'Phường Bàn Thạch (NAB 2026)'], ['Phường Hương Trà', 'Phường Hương Trà (NAB 2026)'], ['Phường Quảng Phú', 'Phường Quảng Phú (NAB 2026)']] },
  { group: 'TP. Đà Nẵng — Khu vực Hội An (KGĐC NAB 2026)', items: [['Phường Hội An', 'Phường Hội An (NAB 2026)'], ['Phường Hội An Đông', 'Phường Hội An Đông (NAB 2026)'], ['Phường Hội An Tây', 'Phường Hội An Tây (NAB 2026)']] },
  { group: 'Ngoài Khung giá NAB (So sánh 2 km)', items: [['Núi Thành', 'Núi Thành (So sánh)'], ['Phú Ninh', 'Phú Ninh (So sánh)'], ['Quế Sơn', 'Quế Sơn (So sánh)'], ['Duy Xuyên', 'Duy Xuyên (So sánh)'], ['Điện Bàn', 'TX. Điện Bàn (So sánh)'], ['Thăng Bình', 'H. Thăng Bình (So sánh)'], ['Đại Lộc', 'Đại Lộc (So sánh)'], ['Hải Châu', 'Q. Hải Châu (So sánh)'], ['Khác', 'Khu vực khác (So sánh)']] }
];
const LS = { fw: 'sv52_fw', comps: 'sv52_comps', hist: 'sv52_hist', hz: 'sv52_hz', cfg: 'sv52_cfg', dark: 'sv4_dark' };
const FORM_IDS = ['sub-title', 'sub-area-zone', 'sub-street', 'sub-area', 'sub-front', 'sub-road', 'sub-ward', 'sub-to', 'sub-thua', 'sub-agri', 'sub-agri-ratio', 'sub-shape', 'sub-legal', 'sub-structure', 'sub-ltv', 'sub-build-status', 'sub-build-area', 'sub-build-cost', 'sub-build-qual', 'fw-position', 'fw-surface', 'fw-suballey', 'fw-distance'];
const FORM_DEFAULTS = { 'sub-agri': '0', 'sub-agri-ratio': '30', 'sub-ltv': '70', 'sub-build-qual': '100', 'sub-build-status': 'none', 'fw-position': 'vt1', 'fw-surface': '1.0', 'fw-suballey': '1.0', 'fw-distance': '1.0' };

const S = {
  fw: [], comps: [], history: [], hazards: [],
  picks: [null, null, null], adjs: [SV.defaultAdj(), SV.defaultAdj(), SV.defaultAdj()], adjConfirmed: [false, false, false], negBasis: ['', '', ''],
  subLat: null, subLng: null, activeSheetSlot: 0,
  manualMode: 'auto', activeMode: 'framework', radarFilter: 'all',
  photos: [], comment: '', ocrFields: [],
  osm: { key: '', ok: null, items: [], at: 0 },
  user: null, role: 'local', cloud: false,
  gemini: '', geminiModel: DEFAULT_GEMINI_MODEL, aiConsent: false, osmConsent: false, useTime: true,
  last: { mode: 'framework', unit: 0, landTotal: 0, grandTotal: 0, maxLoan: 0, conf: { level: '—', color: 'amber', reason: '' }, cmp: null, fw: null, fwRow: null, sub: null, within2km: [], marketN: 0, marketMedian: null, marketDiffPct: null, warnings: [] },
  editingId: null, reportDirty: false, dataVersion: 0, renderedVersion: -1, pickMode: null, map: null
};

// v5.4: kiểm tra TỌA ĐỘ có khớp ĐỊA BÀN đã chọn không (cấp khu vực, bán kính ~18 km quanh trung tâm)
const REGION_CENTERS = { 'Tam Kỳ': { lat: 15.5737, lng: 108.4745 }, 'Hội An': { lat: 15.8801, lng: 108.3380 } };
const REGION_CHECK_M = 18000;
function zoneRegion(zone) { const g = ZONES.find(x => x.items.some(i => i[0] === zone)); if (!g) return null; return /Tam Kỳ/.test(g.group) ? 'Tam Kỳ' : (/Hội An/.test(g.group) ? 'Hội An' : null); }
function coordZoneWarning(zone, lat, lng) {
  if (!(isFinite(lat) && isFinite(lng))) return null;
  if (lat < 14.7 || lat > 16.4 || lng < 107.1 || lng > 109.1) return 'Tọa độ nằm ngoài khu vực Đà Nẵng – Quảng Nam: kiểm tra lại tọa độ.';
  const reg = zoneRegion(zone); if (!reg) return null;
  const d = SV.haversineMeters(lat, lng, REGION_CENTERS[reg].lat, REGION_CENTERS[reg].lng);
  if (d <= REGION_CHECK_M) return null;
  const other = reg === 'Tam Kỳ' ? 'Hội An' : 'Tam Kỳ', dOther = SV.haversineMeters(lat, lng, REGION_CENTERS[other].lat, REGION_CENTERS[other].lng);
  return `Tọa độ cách trung tâm ${reg} khoảng ${(d / 1000).toFixed(0)} km${dOther <= REGION_CHECK_M ? ` (lại nằm trong khu vực ${other})` : ''} — địa bàn "${zone}" và tọa độ KHÔNG khớp nhau, kiểm tra lại trước khi dùng kết quả.`;
}
// Đoán địa bàn trong danh sách từ tên xã/phường đọc được (vd. "Xã Núi Thành" -> "Núi Thành")
function matchZoneFromText(txt) {
  const n = SV.normTxt(txt || ''); if (!n) return null;
  const all = ZONES.flatMap(g => g.items.map(i => i[0])).filter(v => v !== 'Khác');
  const hit = all.filter(v => n.includes(SV.normTxt(v).replace(/^phuong\s+/, ''))).sort((x, y) => y.length - x.length);
  return hit[0] || null;
}

// ============================ TIỆN ÍCH GIAO DIỆN ============================
function showToast(msg, ms) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(window._tt); window._tt = setTimeout(() => t.classList.add('hidden'), ms || 2800);
}
function numVal(id, dflt) { const v = parseFloat($(id).value); return isFinite(v) ? v : (dflt == null ? 0 : dflt); }
function hasCoords() { return S.subLat != null && S.subLng != null; }
function isAdmin() { return S.role === 'admin' || S.role === 'local'; }
function canWrite() { return S.role === 'admin' || S.role === 'staff' || S.role === 'local'; }
function myUid() { return S.cloud ? (S.user ? S.user.uid : '') : 'local'; }
function myName() { return S.cloud ? ((S.user && S.user.email) || '') : 'Chuyên viên'; }
function canModify(rec) { return !!rec && (isAdmin() || (S.cloud ? rec.createdByUid === myUid() : true)); }
function fillSelect(id, opts, selected) { $(id).innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}"${v === selected ? ' selected' : ''}>${esc(l)}</option>`).join(''); }

function initStaticSelects() {
  const zoneHtml = '<option value="">— Chọn địa bàn —</option>' + ZONES.map(g => `<optgroup label="${esc(g.group)}">${g.items.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</optgroup>`).join('');
  $('sub-area-zone').innerHTML = zoneHtml;
  $('cm-zone').innerHTML = zoneHtml;
  fillSelect('cm-source', SV.SOURCES.filter(s => s !== SV.OLD_SOURCE).map(s => [s, s]), 'Web BĐS');
  fillSelect('cm-shape', SV.SHAPES.map(s => [s, s]), SV.SHAPES[0]);
  fillSelect('cm-legal', SV.LEGALS.map(s => [s, s]), SV.LEGALS[0]);
}

// ============================ DARK MODE ============================
function toggleDarkMode() {
  const isDark = document.documentElement.classList.toggle('dark');
  try { localStorage.setItem(LS.dark, isDark ? '1' : '0'); } catch (_) { /* ignore */ }
  $('icon-moon').classList.toggle('hidden', isDark); $('icon-sun').classList.toggle('hidden', !isDark);
  $('meta-theme').setAttribute('content', isDark ? '#0c1722' : '#ffffff');
  if (typeof updateMapTileTheme === 'function') updateMapTileTheme();
}

// ============================ FORM TÀI SẢN ============================
function getSubject() {
  const landArea = Math.max(0, numVal('sub-area')), agriArea = Math.max(0, numVal('sub-agri')), agriRatio = SV.clamp(numVal('sub-agri-ratio', 0), 0, 100);
  const eff = SV.effectiveArea(landArea, agriArea, agriRatio);
  // v6.1: chỉ định giá công trình khi đã hoàn công & đã lên sổ; chưa lên sổ hoặc đất trống → giá trị công trình = 0
  const buildStatus = SV.BUILD_STATUS.includes($('sub-build-status').value) ? $('sub-build-status').value : 'none';
  const buildArea = buildStatus === 'registered' ? Math.max(0, numVal('sub-build-area')) : 0, buildCost = buildStatus === 'registered' ? Math.max(0, numVal('sub-build-cost')) : 0;
  const buildQual = SV.clamp(numVal('sub-build-qual', 100), 0, 100);
  const ltvRaw = $('sub-ltv').value.trim();
  return {
    title: $('sub-title').value.trim(), areaZone: $('sub-area-zone').value, ward: $('sub-ward').value.trim(), street: $('sub-street').value.trim(),
    soTo: $('sub-to').value.trim(), soThua: $('sub-thua').value.trim(), legalStatus: $('sub-legal').value,
    landArea, agriArea: Math.min(agriArea, landArea), agriArea_raw: agriArea, agriRatio, effectiveArea: eff, resShare: SV.resShare(landArea, agriArea),
    frontage: Math.max(0, numVal('sub-front')), roadWidth: Math.max(0, numVal('sub-road')), shape: $('sub-shape').value,
    ltv: ltvRaw === '' ? 70 : SV.clamp(parseFloat(ltvRaw) || 0, 0, 100),
    structure: $('sub-structure').value.trim(), buildStatus, buildArea, buildCost, buildQual,
    buildValue: SV.buildValue(buildArea, buildCost, buildQual), lat: S.subLat, lng: S.subLng
  };
}

function resetFormFields() {
  FORM_IDS.forEach(id => { const el = $(id); el.value = FORM_DEFAULTS[id] != null ? FORM_DEFAULTS[id] : (el.tagName === 'SELECT' ? el.options[0].value : ''); });
  $('sub-shape').value = SV.SHAPES[0]; $('sub-legal').value = SV.LEGALS[0];
  $('sub-coord-input').value = '';
}

function newCase() {
  if (S.last.grandTotal > 0 && !confirm('Hồ sơ hiện tại chưa lưu sẽ bị xóa khỏi màn hình. Tạo hồ sơ mới?')) return;
  resetFormFields();
  S.subLat = S.subLng = null; S.picks = [null, null, null]; S.adjs = [SV.defaultAdj(), SV.defaultAdj(), SV.defaultAdj()];
  S.adjConfirmed = [false, false, false]; S.negBasis = ['', '', '']; S.photos = []; S.comment = ''; S.ocrFields = [];
  S.osm = { key: '', ok: null, items: [], at: 0 }; S.manualMode = 'auto'; S.reportDirty = false; S.editingId = null; renderEditingBanner();
  $('risk-field-confirm').checked = false; $('report-comment').value = ''; $('ocr-check-banner').classList.add('hidden');
  renderPhotoGallery(); setManualMode('auto', true); populateFrameworkDropdown(); updateMapAndNearby(true); recalc();
  switchTab('valuation'); showToast('Đã tạo hồ sơ mới');
}

function applyCoordInput() {
  const r = SV.parseCoordInput($('sub-coord-input').value);
  if (r.error) { showToast(r.error, 4200); return; }
  if (r.warn) showToast(r.warn, 4200);
  setSubjectCoord(r.lat, r.lng, true);
}
// v5.4: máy tính/laptop không có chip GPS — trình duyệt chỉ ĐOÁN vị trí theo Wi-Fi/IP nên có thể sai hàng chục km
function gpsAccuracyOk(acc) {
  if (acc <= 100) return true;
  return confirm(`CẢNH BÁO: thiết bị chỉ ước đoán vị trí (sai số ±${Math.round(acc)} m), không phải GPS thật — thường gặp trên máy tính để bàn/laptop.\n\nTọa độ sai sẽ làm sai bán kính 2 km, TSSS lân cận và rà soát mồ mả.\nKhuyến nghị: dùng điện thoại tại thực địa, hoặc dán tọa độ / chọn trên bản đồ Vệ tinh.\n\nVẫn dùng vị trí này?`);
}
function useDeviceGPS() {
  if (!navigator.geolocation) { showToast('Thiết bị không hỗ trợ GPS'); return; }
  navigator.geolocation.getCurrentPosition(p => {
    if (!gpsAccuracyOk(p.coords.accuracy)) { showToast('Đã hủy — hãy dán tọa độ hoặc chọn trên bản đồ', 4200); return; }
    setSubjectCoord(+p.coords.latitude.toFixed(6), +p.coords.longitude.toFixed(6), true); showToast('Đã khóa tọa độ GPS (độ chính xác ±' + Math.round(p.coords.accuracy) + ' m)');
  }, () => showToast('Vui lòng cấp quyền GPS'), { enableHighAccuracy: true, timeout: 12000 });
}
function setSubjectCoord(lat, lng, center) {
  const moved = hasCoords() ? SV.haversineMeters(S.subLat, S.subLng, lat, lng) : null;
  S.subLat = lat; S.subLng = lng;
  $('sub-coord-input').value = `${lat}, ${lng}`;
  if (moved == null || moved > 10) { S.osm = { key: '', ok: null, items: [], at: 0 }; if ($('risk-field-confirm').checked) { $('risk-field-confirm').checked = false; showToast('Vị trí đã đổi — cần xác nhận lại thực địa', 3600); } }
  updateMapAndNearby(!!center); recalc();
}

// ============================ KHUNG GIÁ NAB (UI) ============================
function onLocationChanged() { populateFrameworkDropdown(); updateMapAndNearby(false); recalc(); }
function onFormChange() { recalc(); }
function onFwSegmentChange() { recalc(); }

function populateFrameworkDropdown() {
  const sub = getSubject();
  const cand = SV.findFrameworkCandidates(S.fw, sub.areaZone, sub.street);
  const dl = $('street-suggestions');
  if (dl) dl.innerHTML = [...new Set(cand.wardRows.map(r => r.street.replace(/^Đường\s+/i, '')))].sort((a, b) => a.localeCompare(b, 'vi')).map(s => `<option value="${esc(s)}">`).join('');
  const sel = $('fw-segment'), prev = sel.value;
  const dupKey = r => `${r.ward}|${r.street}|${r.segment}`;
  const counts = {}; cand.matches.forEach(r => { counts[dupKey(r)] = (counts[dupKey(r)] || 0) + 1; });
  let html;
  if (!sub.areaZone) html = '<option value="">— Chọn địa bàn trước —</option>';
  else if (!cand.zoneInFramework) html = '<option value="">— Địa bàn này không thuộc Khung giá NAB —</option>';
  else if (cand.query.length < 2) html = '<option value="">— Nhập tên đường để tra Khung giá —</option>';
  else if (!cand.matches.length) html = '<option value="">— Không có đường khớp trong Khung giá NAB —</option>';
  else {
    html = (cand.matches.length > 1 ? `<option value="">— Chọn đúng đoạn đường (${cand.matches.length} đoạn khớp) —</option>` : '') +
      cand.matches.map(r => `<option value="${esc(r.id)}">${esc(r.street)} — ${esc(r.segment)} (${esc(fmtShortTr(r.unitPrice))}/m²${counts[dupKey(r)] > 1 ? ' · UBND ' + esc(fmtShortTr(r.ubndPrice)) : ''})</option>`).join('');
  }
  sel.innerHTML = html;
  if (cand.matches.some(r => r.id === prev)) sel.value = prev;
  else if (cand.matches.length === 1) sel.value = cand.matches[0].id;
  else sel.value = '';
  if (cand.wardRows.length && sub.areaZone && !$('sub-ward').value.trim()) $('sub-ward').value = sub.areaZone;
  return cand;
}

function setManualMode(m, silent) {
  S.manualMode = m;
  ['auto', 'framework', 'compare'].forEach(k => {
    $('mode-btn-' + k).className = k === m ? 'px-2.5 py-1 rounded-lg bg-white text-slate-900 shadow-sm transition' : 'px-2.5 py-1 rounded-lg text-slate-200 hover:text-white transition';
  });
  if (!silent) recalc();
}

// ============================ TÍNH GIÁ TRUNG TÂM ============================
function within2kmList() {
  if (!hasCoords()) return [];
  return S.comps.map(c => ({ c, dist: SV.haversineMeters(S.subLat, S.subLng, c.lat, c.lng) })).filter(x => x.dist != null && x.dist <= SV.RADIUS_M);
}
function pickedComps() { return S.picks.map(id => (id ? S.comps.find(c => c.id === id) || null : null)); }
function learnedNeg() {
  const g = {};
  S.comps.forEach(c => { if (c.askingPrice > 0 && c.negotiatedPrice > 0 && c.sourceType !== SV.OLD_SOURCE) { const p = (c.negotiatedPrice / c.askingPrice - 1) * 100; if (p <= 5 && p >= -40) (g[c.sourceType] = g[c.sourceType] || []).push(p); } });
  const out = {}, counts = {};
  Object.keys(g).forEach(k => { counts[k] = g[k].length; if (g[k].length >= 3) out[k] = Math.round(SV.median(g[k]) * 10) / 10; });
  return { med: out, counts };
}
function compAgeDays(c) { return SV.daysSince(c.infoDate); }

function syncBuildUI() {
  const st = $('sub-build-status').value;
  $('sub-build-fields').classList.toggle('hidden', st !== 'registered');
  $('sub-build-note').classList.toggle('hidden', st !== 'unregistered');
}
function recalc() {
  syncBuildUI();
  S.dataVersion++;
  const sub = getSubject();
  $('summary-legal').textContent = `${sub.soTo || '—'} · ${sub.soThua || '—'} · DT quy đổi ${sub.effectiveArea.toFixed(1)} m²`;
  $('summary-build').textContent = `${sub.buildStatus === 'registered' && sub.buildArea > 0 ? (sub.structure || 'Công trình') + ' (' + sub.buildArea + ' m²)' : sub.buildStatus === 'unregistered' ? 'Có công trình chưa lên sổ (không tính)' : 'Đất trống'} · LTV ${sub.ltv}%`;
  $('kpi-ltv-label').textContent = sub.ltv;

  const cand = SV.findFrameworkCandidates(S.fw, sub.areaZone, sub.street);
  let mode = S.manualMode === 'auto' ? (cand.zoneInFramework ? 'framework' : 'compare') : S.manualMode;
  const warnings = [];
  if (mode === 'framework' && !cand.zoneInFramework) { mode = 'compare'; if (sub.areaZone) warnings.push('Địa bàn này chưa có Khung giá NAB — chuyển sang So sánh 2 km theo quy định.'); }
  S.activeMode = mode;
  $('panel-framework').classList.toggle('hidden', mode !== 'framework');
  $('panel-compare').classList.toggle('hidden', mode !== 'compare');
  $('route-mode-badge').innerHTML = mode === 'framework'
    ? '<span class="w-1.5 h-1.5 rounded-full bg-emerald-300"></span><span>Luồng 1 · Khung giá NAB</span>'
    : '<span class="w-1.5 h-1.5 rounded-full bg-blue-300"></span><span>Luồng 2 · So sánh 2 km</span>';
  $('sticky-mode').textContent = mode === 'framework' ? 'Khung NAB' : 'So sánh 2 km';
  $('report-header-title').textContent = mode === 'framework' ? 'Báo cáo định giá nhanh (Khung NAB)' : 'Tờ trình kết quả định giá (Phương pháp so sánh)';

  const w2 = within2kmList();
  const marketUnits = w2.filter(x => x.c.sourceType !== SV.OLD_SOURCE).map(x => SV.calcPureUnit(x.c)).filter(u => u > 0);
  const medU = SV.median(marketUnits);
  const allUnits = w2.map(x => SV.calcPureUnit(x.c)).filter(u => u > 0).sort((a, b) => a - b);
  const minU = allUnits[0] || null, maxU = allUnits[allUnits.length - 1] || null;

  let unitApplied = 0, landTotal = 0, grandTotal = 0, maxLoan = 0, cmp = null, fwDetail = null, fwRow = null, marketDiffPct = null;
  const fwNotice = $('fw-notice');
  fwNotice.classList.add('hidden');

  if (mode === 'framework') {
    const posKey = $('fw-position').value;
    $('fw-alley-controls').classList.toggle('hidden', ['vt1', 'no_access'].includes(posKey));
    const segId = $('fw-segment').value;
    fwRow = cand.matches.find(r => r.id === segId) || null;
    let note = '';
    if (!sub.areaZone) note = 'Chọn địa bàn (phường) của tài sản.';
    else if (cand.query.length < 2) note = 'Nhập tên đường để tra Khung giá NAB.';
    else if (!cand.matches.length) note = `Không tìm thấy đường "${esc(sub.street)}" trong Khung giá NAB của ${esc(sub.areaZone)}. Kiểm tra lại tên đường — app KHÔNG tự chọn đường khác. Nếu đường không có trong Khung giá, <button class="underline font-bold" onclick="setManualMode('compare')">chuyển sang So sánh 2 km</button>.`;
    else if (!fwRow) note = `Có ${cand.matches.length} đoạn đường khớp — hãy chọn đúng đoạn ở ô bên dưới để tính giá.`;
    if (note) { fwNotice.innerHTML = note; fwNotice.classList.remove('hidden'); }
    if (fwRow) {
      fwDetail = SV.calcFramework({ row: fwRow, posKey, kSurf: parseFloat($('fw-surface').value) || 1, kSub: parseFloat($('fw-suballey').value) || 1, kDist: parseFloat($('fw-distance').value) || 1 });
      unitApplied = fwDetail.unitApplied;
      if (unitApplied > 0 && sub.effectiveArea > 0) {
        landTotal = Math.round(unitApplied * sub.effectiveArea); grandTotal = landTotal + sub.buildValue; maxLoan = SV.maxLoan(grandTotal, sub.ltv);
      }
      if (fwDetail.posKey === 'no_access' && !(unitApplied > 0)) warnings.push('Không có giá UBND cho đoạn đường này — không tính được giá.');
      if (fwDetail.posKey === 'no_access') warnings.push('Tài sản không có đường vào: áp dụng Đơn giá đất Nhà nước (UBND) theo Quy định NAB.');
      $('fw-base-unit').textContent = `${fmtVND(fwRow.unitPrice)} đ/m²`;
      const diffOld = fwRow.oldNabPrice > 0 ? ((fwRow.unitPrice / fwRow.oldNabPrice) - 1) * 100 : null;
      $('fw-ref-prices').textContent = `UBND: ${fwRow.ubndPrice ? fmtShortTr(fwRow.ubndPrice) : '—'} · Hiện hành: ${fwRow.oldNabPrice ? fmtShortTr(fwRow.oldNabPrice) : '—'}${diffOld !== null ? ` (${diffOld >= 0 ? '+' : ''}${diffOld.toFixed(0)}%)` : ''}`;
      $('fw-factor-note').textContent = fwDetail.formulaShort; $('fw-factor-detail').textContent = fwDetail.formulaDetail;
      if (medU && marketUnits.length >= 1 && unitApplied > 0) {
        marketDiffPct = ((unitApplied / medU) - 1) * 100;
        $('fw-market-check').textContent = `${marketDiffPct >= 0 ? '+' : ''}${marketDiffPct.toFixed(1)}% (TT: ${fmtShortTr(medU)})`;
        if (posKey === 'vt1' && Math.abs(marketDiffPct) > 20) warnings.push(`Đơn giá Khung NAB (VT1) lệch ${Math.abs(marketDiffPct).toFixed(1)}% so với trung vị thị trường 2 km — kiểm tra lại đoạn đường.`);
      } else $('fw-market-check').textContent = hasCoords() ? 'Chưa có TSSS thị trường quanh 2 km' : 'Chưa có tọa độ';
    } else {
      $('fw-base-unit').textContent = '— đ/m²'; $('fw-ref-prices').textContent = 'UBND: — · Hiện hành: —';
      $('fw-factor-note').textContent = '—'; $('fw-factor-detail').textContent = 'Chưa chọn đoạn đường'; $('fw-market-check').textContent = '—';
    }
  } else {
    const comps = pickedComps();
    cmp = SV.calcCompare({ comps, adjs: S.adjs, effectiveArea: sub.effectiveArea, buildValue: sub.buildValue, ltv: sub.ltv, subResShare: sub.landArea > 0 ? sub.resShare : null });
    cmp.warnings.forEach(w => warnings.push(w));
    if (!hasCoords()) warnings.push('Chưa có tọa độ tài sản — chưa tìm được TSSS trong bán kính 2 km.');
    comps.forEach((c, i) => {
      if (!c) return;
      const d = hasCoords() ? SV.haversineMeters(S.subLat, S.subLng, c.lat, c.lng) : null;
      if (d != null && d > SV.RADIUS_M) warnings.push(`TSSS ${i + 1} cách tài sản ${Math.round(d)} m (> 2 km).`);
      const age = compAgeDays(c);
      if (age == null) warnings.push(`TSSS ${i + 1} chưa có ngày thông tin.`);
      else if (age > 180) warnings.push(`TSSS ${i + 1}: thông tin đã ${age} ngày (> 180 ngày).`);
      if (c.sourceType === SV.OLD_SOURCE) warnings.push(`TSSS ${i + 1} là hồ sơ cũ (giá thẩm định, không phải giá giao dịch thị trường).`);
      if (!S.adjConfirmed[i]) warnings.push(`TSSS ${i + 1}: tỷ lệ điều chỉnh chưa được chuyên viên xác nhận.`);
    });
    if (cmp.missing > 0 && cmp.items.length) warnings.unshift(`Mới có ${cmp.validPicks}/${SV.MIN_PICKS} TSSS hợp lệ — cần đủ ${SV.MIN_PICKS} TSSS mới tính giá.`);
    if (cmp.ready) { unitApplied = cmp.unitApplied; landTotal = cmp.landTotal; grandTotal = cmp.grandTotal; maxLoan = cmp.maxLoan; }
    else if (!(sub.effectiveArea > 0)) warnings.push('Chưa nhập diện tích đất tính giá.');
  }
  if (sub.areaZone && !(sub.effectiveArea > 0)) warnings.push('Chưa nhập diện tích đất.');
  if (hasCoords()) { const zw = coordZoneWarning(sub.areaZone, S.subLat, S.subLng); if (zw) warnings.unshift(zw); }
  if (sub.agriArea_raw > sub.landArea) warnings.push('Diện tích đất nông nghiệp lớn hơn tổng diện tích.');
  if (sub.buildStatus === 'unregistered') warnings.push('Công trình chưa hoàn công / chưa lên sổ: KHÔNG tính giá trị công trình (chỉ định giá quyền sử dụng đất).');
  if (sub.buildStatus === 'registered' && !(sub.buildArea > 0 && sub.buildCost > 0)) warnings.push('Đã chọn "Có công trình đã lên sổ" nhưng chưa nhập đủ DT sàn và đơn giá xây dựng — giá trị công trình đang bằng 0.');

  const freshMarketPicks = pickedComps().filter(c => c && c.sourceType !== SV.OLD_SOURCE && (compAgeDays(c) != null && compAgeDays(c) <= 90)).length;
  const undatedPicks = pickedComps().filter(c => c && compAgeDays(c) == null).length;
  const conf = SV.computeConfidence({ mode, marketN: marketUnits.length, marketMedian: medU, marketDiffPct, validPicks: cmp ? cmp.validPicks : 0, spreadPct: cmp ? cmp.spreadPct : 0, maxAbsAdj: cmp ? cmp.maxAbsAdj : 0, freshMarketPicks, undatedPicks });
  if (grandTotal <= 0) { conf.level = '—'; conf.color = 'amber'; if (mode === 'framework') conf.reason = 'Chưa chọn đoạn đường / chưa đủ dữ liệu để tính giá.'; }
  S.last = { mode, unit: unitApplied, landTotal, grandTotal, maxLoan, conf, cmp, fw: fwDetail, fwRow, sub, within2km: w2, marketN: marketUnits.length, marketMedian: medU, marketDiffPct, warnings };

  // KPI
  const totalStr = grandTotal > 0 ? `${fmtVND(grandTotal)} đ` : 'Chưa đủ dữ liệu';
  $('kpi-total').textContent = totalStr;
  $('kpi-words').textContent = grandTotal > 0 ? SV.moneyToWords(grandTotal) : (mode === 'framework' ? 'Chọn đúng đoạn đường và nhập diện tích' : `Chọn đủ ${SV.MIN_PICKS} TSSS và xác nhận điều chỉnh`);
  $('kpi-unit').textContent = `${fmtVND(unitApplied)} đ/m²`;
  $('kpi-split').textContent = `${fmtShortTy(landTotal)} + ${fmtShortTy(sub.buildValue)}`;
  $('kpi-loan').textContent = fmtShortTy(maxLoan);
  $('sticky-total').textContent = totalStr; $('sticky-unit').textContent = `${fmtShortTr(unitApplied)}/m²`; $('sticky-loan').textContent = `Vay: ${fmtShortTy(maxLoan)}`;
  const confMap = { emerald: 'bg-emerald-400/20 text-emerald-200 border-emerald-300/30', amber: 'bg-amber-400/20 text-amber-200 border-amber-300/30', red: 'bg-rose-500/30 text-rose-100 border-rose-300/40' };
  const cb = $('confidence-badge');
  cb.className = `inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${confMap[conf.color] || confMap.amber}`;
  cb.innerHTML = `<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><span>Tin cậy ${esc(conf.level)}</span>`;
  $('sticky-conf').textContent = `Tin cậy ${conf.level}`;
  $('confidence-reason').textContent = conf.reason;

  // Range bar
  $('range-count-pill').textContent = `${w2.length} điểm`;
  $('range-min').textContent = minU ? fmtShortTr(minU) : '—'; $('range-med').textContent = medU ? fmtShortTr(medU) : '—'; $('range-max').textContent = maxU ? fmtShortTr(maxU) : '—';
  $('range-pointer-val').textContent = unitApplied ? fmtShortTr(unitApplied) : '—';
  if (minU && maxU && maxU > minU && unitApplied > 0 && medU) {
    $('range-pointer').style.left = `${Math.max(4, Math.min(96, ((unitApplied - minU) / (maxU - minU)) * 100))}%`;
    $('range-median-tick').style.left = `${Math.max(8, Math.min(92, ((medU - minU) / (maxU - minU)) * 100))}%`;
  }

  const warnEl = $('calc-warnings');
  if (warnings.length) {
    const red = cmp && cmp.hasRed;
    warnEl.className = `rounded-2xl px-4 py-3 text-xs space-y-1 border font-medium ${red ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200' : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'}`;
    warnEl.innerHTML = warnings.map(w => `<div>• ${esc(w)}</div>`).join('');
  } else warnEl.classList.add('hidden');

  renderCompSlots();
  evaluateRiskStatus();
  if ($('tab-report') && !$('tab-report').classList.contains('hidden')) renderChecklist();
}

// ============================ TSSS ĐÃ CHỌN + BẢNG TRƯỢT ĐIỀU CHỈNH ============================
function renderCompSlots() {
  const comps = pickedComps();
  $('comp-slots-grid').innerHTML = comps.map((c, idx) => {
    if (!c) return `<div onclick="switchTab('database')" class="cursor-pointer border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-4 flex flex-col items-center justify-center text-center min-h-[120px] hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"><span class="text-xs font-bold text-slate-500">TSSS ${idx + 1} — Trống</span><span class="text-[11px] text-slate-400 mt-1">Chạm thẻ giá trên bản đồ hoặc mở Kho TSSS</span></div>`;
    const a = S.adjs[idx], tot = SV.adjTotal(a), pure = SV.calcPureUnit(c), adjU = Math.round(pure * (1 + tot / 100)), age = compAgeDays(c);
    const conf = S.adjConfirmed[idx];
    return `<div onclick="openAdjSheet(${idx})" class="cursor-pointer p-3.5 rounded-2xl border ${conf ? 'border-emerald-300 dark:border-emerald-600/50' : 'border-amber-300 dark:border-amber-500/40'} bg-slate-50/70 dark:bg-slate-900/50 hover:border-brand-500 transition space-y-2">
      <div class="flex items-start justify-between gap-2"><div class="min-w-0">
        <div class="flex items-center gap-1.5"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900">TSSS ${idx + 1}</span><span class="text-[10px] font-medium text-slate-500 truncate">${esc(c.sourceType)} · ${age == null ? 'chưa có ngày' : age + ' ngày'}</span></div>
        <div class="font-bold text-xs mt-1 truncate">${esc(c.street)}, ${esc(c.ward)}</div></div>
        <button onclick="event.stopPropagation(); removePick(${idx})" class="text-slate-400 hover:text-rose-500 p-0.5" aria-label="Bỏ TSSS ${idx + 1}"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" x2="6" y1="6" y2="18"/><line x1="6" x2="18" y1="6" y2="18"/></svg></button></div>
      <div class="flex items-end justify-between pt-1 border-t border-slate-200/70 dark:border-slate-800 tnum">
        <div><div class="text-[10px] text-slate-400">Thuần: ${fmtShortTr(pure)}</div><div class="text-sm font-bold text-brand-600 dark:text-blue-400">${fmtShortTr(adjU)}/m²</div></div>
        <span class="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">ĐC ${SV.fmtPct(tot)} · ${conf ? 'Đã xác nhận' : 'Cần xác nhận'}</span></div></div>`;
  }).join('');
}

function openAdjSheet(slot) {
  S.activeSheetSlot = slot;
  const c = pickedComps()[slot], a = S.adjs[slot];
  if (!c) return;
  $('sheet-title').textContent = `TSSS ${slot + 1} — ${c.street}`;
  $('sheet-sub').textContent = `${c.ward} · ${c.landArea} m² · MT ${c.frontage} m · Đường ${c.roadWidth} m`;
  $('sheet-info').textContent = `Gợi ý tự động chỉ mang tính tham khảo. Thương lượng: ${S.negBasis[slot] || 'nhập tay'}. Chuyên viên chịu trách nhiệm xác nhận từng tỷ lệ.`;
  $('sheet-sliders').innerHTML = SV.ADJ_KEYS.map(k => `<div class="space-y-1.5"><div class="flex items-center justify-between text-xs"><span class="font-medium text-slate-600 dark:text-slate-300">${esc(SV.ADJ_LABELS[k])}</span><div class="flex items-center gap-2">
    <button onclick="stepSheetAdj('${k}', -0.5)" class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold" aria-label="Giảm">-</button>
    <span id="sh-v-${k}" class="tnum w-14 text-center font-bold ${a[k] > 0 ? 'text-emerald-600' : a[k] < 0 ? 'text-rose-500' : ''}">${SV.fmtPct(a[k])}</span>
    <button onclick="stepSheetAdj('${k}', 0.5)" class="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold" aria-label="Tăng">+</button></div></div>
    <input id="sh-r-${k}" type="range" min="-${SV.ADJ_LIMIT}" max="${SV.ADJ_LIMIT}" step="0.5" value="${a[k]}" oninput="setSheetAdj('${k}', this.value)" class="w-full" aria-label="${esc(SV.ADJ_LABELS[k])}" /></div>`).join('');
  updateSheetSummary(); updateSheetConfirmBtn();
  $('adj-sheet').classList.remove('hidden');
}
function setSheetAdj(key, val) {
  const v = SV.clamp(parseFloat(val) || 0, -SV.ADJ_LIMIT, SV.ADJ_LIMIT);
  S.adjs[S.activeSheetSlot][key] = v; S.adjConfirmed[S.activeSheetSlot] = false;
  const el = $('sh-v-' + key); el.textContent = SV.fmtPct(v);
  el.className = `tnum w-14 text-center font-bold ${v > 0 ? 'text-emerald-600' : v < 0 ? 'text-rose-500' : ''}`;
  updateSheetSummary(); updateSheetConfirmBtn(); recalc();
}
function stepSheetAdj(key, delta) {
  const next = SV.clamp(Math.round((S.adjs[S.activeSheetSlot][key] + delta) * 10) / 10, -SV.ADJ_LIMIT, SV.ADJ_LIMIT);
  $('sh-r-' + key).value = next; setSheetAdj(key, next);
}
function updateSheetSummary() {
  const c = pickedComps()[S.activeSheetSlot], a = S.adjs[S.activeSheetSlot];
  if (!c) return;
  const tot = SV.adjTotal(a), pure = SV.calcPureUnit(c), adjU = Math.round(pure * (1 + tot / 100));
  $('sheet-summary').innerHTML = `<div><span class="text-slate-400 block text-[10px]">Đơn giá đất thuần</span><b class="tnum text-sm">${fmtVND(pure)} đ</b></div><div class="text-right"><span class="text-slate-400 block text-[10px]">Sau ĐC (${SV.fmtPct(tot)})</span><b class="tnum text-sm text-brand-600 dark:text-blue-400">${fmtVND(adjU)} đ</b></div>`;
}
function updateSheetConfirmBtn() {
  const ok = S.adjConfirmed[S.activeSheetSlot], b = $('sheet-confirm-btn');
  b.textContent = ok ? 'Đã xác nhận ✓ (đóng)' : 'Xác nhận tỷ lệ điều chỉnh';
  b.className = `w-full h-10 rounded-xl text-white text-sm font-bold ${ok ? 'bg-slate-500' : 'bg-emerald-600 hover:bg-emerald-700'}`;
}
function confirmAdjSheet() { S.adjConfirmed[S.activeSheetSlot] = true; closeAdjSheet(); recalc(); showToast(`Đã xác nhận điều chỉnh TSSS ${S.activeSheetSlot + 1}`); }
function closeAdjSheet() { $('adj-sheet').classList.add('hidden'); }

function pickCompById(id) {
  const c = S.comps.find(x => x.id === id);
  if (!c) { showToast('Không tìm thấy TSSS'); return; }
  if (S.picks.includes(id)) { showToast('TSSS này đã được chọn'); return; }
  const slot = S.picks.findIndex(p => p === null);
  if (slot === -1) { showToast('Đã đủ 3 TSSS — bỏ bớt một thẻ trước khi chọn thêm'); return; }
  const sg = SV.suggestAdj(getSubject(), c, learnedNeg().med);
  S.picks[slot] = id; S.adjs[slot] = sg.adj; S.negBasis[slot] = sg.negBasis; S.adjConfirmed[slot] = false;
  recalc(); updateMapAndNearby(false); showToast(`Đã chọn ${c.street} — hãy xác nhận điều chỉnh`);
}
function removePick(idx) { S.picks[idx] = null; S.adjs[idx] = SV.defaultAdj(); S.adjConfirmed[idx] = false; S.negBasis[idx] = ''; recalc(); updateMapAndNearby(false); }
function reSuggestAllAdjustments() {
  if (!S.picks.some(Boolean)) return;
  if (!confirm('Gợi ý lại sẽ ghi đè mọi tỷ lệ điều chỉnh đã chỉnh tay và hủy xác nhận. Tiếp tục?')) return;
  const sub = getSubject(), ln = learnedNeg().med;
  pickedComps().forEach((c, i) => { if (c) { const sg = SV.suggestAdj(sub, c, ln); S.adjs[i] = sg.adj; S.negBasis[i] = sg.negBasis; S.adjConfirmed[i] = false; } });
  recalc(); showToast('Đã gợi ý lại tỷ lệ — cần xác nhận lại');
}
function autoPickWithin2Km() {
  if (!hasCoords()) { showToast('Cần tọa độ tài sản trước'); return; }
  const sub = getSubject(), ln = learnedNeg().med;
  const near = within2kmList().filter(x => x.c.sourceType !== SV.OLD_SOURCE).sort((a, b) => a.dist - b.dist);
  if (near.length < SV.MIN_PICKS) showToast(`Chỉ có ${near.length} TSSS thị trường trong 2 km — cần thêm vào Kho TSSS`, 4200);
  for (let i = 0; i < 3; i++) {
    const c = near[i] ? near[i].c : null;
    S.picks[i] = c ? c.id : null;
    const sg = c ? SV.suggestAdj(sub, c, ln) : { adj: SV.defaultAdj(), negBasis: '' };
    S.adjs[i] = sg.adj; S.negBasis[i] = sg.negBasis; S.adjConfirmed[i] = false;
  }
  setManualMode('compare', true); recalc(); updateMapAndNearby(false);
}

// ============================ ẢNH HIỆN TRẠNG ============================
function resizeToDataUrl(file, maxSide, quality) {
  return new Promise((res, rej) => {
    const r = new FileReader(); r.onerror = rej;
    r.onload = () => { const img = new Image(); img.onerror = rej; img.onload = () => {
      const sc = Math.min(1, maxSide / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.width * sc)); cv.height = Math.max(1, Math.round(img.height * sc));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); res(cv.toDataURL('image/jpeg', quality)); // vẽ lại canvas => xóa EXIF (vị trí, thiết bị)
    }; img.src = r.result; };
    r.readAsDataURL(file);
  });
}
async function handleFieldPhotos(ev) {
  const files = Array.from(ev.target.files || []).slice(0, 6 - S.photos.length);
  for (const f of files) { try { S.photos.push({ url: await resizeToDataUrl(f, 1280, 0.82) }); } catch (_) { showToast('Không đọc được một ảnh'); } }
  ev.target.value = ''; renderPhotoGallery(); recalc();
}
function removePhoto(i) { S.photos.splice(i, 1); renderPhotoGallery(); recalc(); }
function renderPhotoGallery() {
  $('photo-count').textContent = S.photos.length;
  $('photo-gallery').innerHTML = S.photos.map((p, i) => `<div class="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-video"><img src="${esc(p.url)}" alt="Ảnh hiện trạng ${i + 1}" class="w-full h-full object-cover" /><button onclick="removePhoto(${i})" class="absolute top-1 right-1 bg-black/70 text-white text-[10px] w-5 h-5 rounded-full" aria-label="Xóa ảnh">✕</button></div>`).join('');
}

// ============================ ĐIỀU HƯỚNG ============================
function switchTab(name) {
  document.querySelectorAll('.tab-section').forEach(el => el.classList.add('hidden'));
  $('tab-' + name).classList.remove('hidden');
  document.querySelectorAll('.tab-btn-d').forEach(b => { b.className = 'tab-btn-d px-3.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'; });
  const d = $('nav-d-' + name);
  if (d) d.className = 'tab-btn-d px-3.5 py-1.5 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm';
  ['valuation', 'database', 'report', 'history', 'settings'].forEach(t => {
    const m = $('nav-m-' + t);
    if (m) m.className = `flex flex-col items-center gap-0.5 ${t === name ? 'text-brand-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'}`;
  });
  if (name === 'valuation' && S.map) setTimeout(() => S.map.invalidateSize(), 150);
  if (name === 'report') regenReport(false);
  if (name === 'database') renderDatabaseList();
  if (name === 'history') renderHistoryList();
  if (name === 'settings') { renderFrameworkPreview(); renderLearnedNeg(); renderCloudInfo(); }
}

// ============================ PWA ============================
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $('install-pwa-btn').classList.remove('hidden'); });
function handleInstallPWA() {
  if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt.userChoice.finally(() => { deferredPrompt = null; $('install-pwa-btn').classList.add('hidden'); }); }
  else $('ios-install-modal').classList.remove('hidden');
}

// ============================ KHỞI ĐỘNG ============================
window.addEventListener('DOMContentLoaded', () => {
  try {
    initStaticSelects();
    resetFormFields();
    let dark = false; try { dark = localStorage.getItem(LS.dark) === '1'; } catch (_) { /* ignore */ }
    if (dark) toggleDarkMode();
    loadLocalConfig();
    initMap();
    initData();           // js/data.js: nạp cục bộ hoặc khởi tạo Firebase
    populateFrameworkDropdown(); renderFrameworkPreview(); renderPhotoGallery(); renderDatabaseList(); renderHistoryList(); renderLearnedNeg(); renderCloudInfo();
    recalc(); updateMapAndNearby(true);
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (isIOS && !isStandalone) $('install-pwa-btn').classList.remove('hidden');
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('./sw.js').catch(() => { /* ignore */ });
  } catch (e) { console.error(e); showToast('Lỗi khởi động: ' + e.message, 8000); }
});
