/**
 * SmartVal Pro v5.2 — MAP (2/4): bản đồ Radar 2 km, chọn vị trí trên bản đồ, rà soát kiêng kỵ 30m/50m
 */
'use strict';

let mapTile = null, mapGroup = null, isSatellite = false, subjectMarker = null;

function initMap() {
  S.map = L.map('radar-map', { zoomControl: false }).setView([15.5741, 108.4755], 13);
  L.control.zoom({ position: 'topright' }).addTo(S.map);
  mapGroup = L.layerGroup().addTo(S.map);
  updateMapTileTheme();
  S.map.on('click', onMapClick);
}

function updateMapTileTheme() {
  if (!S.map) return;
  if (mapTile) S.map.removeLayer(mapTile);
  if (isSatellite) mapTile = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: '© Esri World Imagery', maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin' });
  else {
    const dark = document.documentElement.classList.contains('dark');
    mapTile = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19, className: dark ? 'osm-dark' : '', referrerPolicy: 'strict-origin-when-cross-origin' });
  }
  mapTile.addTo(S.map);
  const satTxt = $('sat-btn-text'); if (satTxt) satTxt.textContent = isSatellite ? 'Bản đồ' : 'Vệ tinh';
}
function toggleSatelliteLayer() { isSatellite = !isSatellite; updateMapTileTheme(); showToast(isSatellite ? 'Đã bật ảnh Vệ tinh (soi mồ mả / ranh 30m-50m)' : 'Đã chuyển về bản đồ đường phố'); }
function zoomToRiskZone50m() {
  if (!hasCoords()) { showToast('Cần tọa độ tài sản trước'); return; }
  if (!isSatellite) { isSatellite = true; updateMapTileTheme(); }
  S.map.setView([S.subLat, S.subLng], 19);
  showToast('Đã phóng to vùng 30m (đỏ) & 50m (cam) trên ảnh Vệ tinh');
}
function setRadarFilter(mode) {
  S.radarFilter = mode;
  ['all', 'comp', 'old'].forEach(m => { $('flt-' + m).className = m === mode ? 'px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'px-2.5 py-1 rounded-lg text-slate-500 dark:text-slate-400'; });
  updateMapAndNearby(false);
}

// ============================ CHỌN VỊ TRÍ TRÊN BẢN ĐỒ ============================
function startPick(type, text) {
  S.pickMode = type;
  ['comp-modal', 'hazard-modal'].forEach(id => { if (!$(id).classList.contains('hidden')) { $(id).dataset.suspended = '1'; $(id).classList.add('hidden'); } });
  switchTab('valuation');
  $('radar-map').classList.add('picking');
  $('pick-banner-text').textContent = text; $('pick-banner').classList.remove('hidden'); $('pick-banner').classList.add('flex');
  $('radar-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function startPickSubject() { startPick('subject', 'Chạm vào bản đồ để đặt vị trí TÀI SẢN'); }
function startPickComp() { startPick('comp', 'Chạm vào bản đồ để đặt vị trí TSSS'); }
function startPickHazard() { startPick('hazard', 'Chạm vào bản đồ để ghim điểm kiêng kỵ'); }
function endPick() {
  S.pickMode = null; $('radar-map').classList.remove('picking'); $('pick-banner').classList.add('hidden'); $('pick-banner').classList.remove('flex');
  ['comp-modal', 'hazard-modal'].forEach(id => { if ($(id).dataset.suspended) { delete $(id).dataset.suspended; $(id).classList.remove('hidden'); } });
}
function cancelPick() { endPick(); }
function onMapClick(e) {
  if (!S.pickMode) return;
  const lat = +e.latlng.lat.toFixed(6), lng = +e.latlng.lng.toFixed(6), type = S.pickMode;
  if (type === 'subject') { endPick(); setSubjectCoord(lat, lng, true); showToast('Đã đặt vị trí tài sản — kéo ghim đỏ để tinh chỉnh'); return; }
  if (type === 'comp') { $('cm-coord').value = `${lat}, ${lng}`; endPick(); return; }
  if (type === 'hazard') { $('hz-coord').value = `${lat}, ${lng}`; endPick(); }
}

// ============================ VẼ BẢN ĐỒ + DANH SÁCH ============================
function updateMapAndNearby(recenter) {
  if (!S.map) return;
  mapGroup.clearLayers(); subjectMarker = null;
  const list = $('nearby-2km-list');
  if (!hasCoords()) {
    $('map-stats-line').textContent = 'Chưa có tọa độ tài sản — dán tọa độ hoặc bấm "Chọn trên bản đồ"';
    list.innerHTML = '<div class="p-4 text-xs text-slate-400 text-center">Cần tọa độ tài sản để tìm TSSS trong bán kính 2 km.</div>';
    renderHazardMarkersOnMap(); return;
  }
  const lat = S.subLat, lng = S.subLng;
  if (recenter) S.map.setView([lat, lng], Math.max(S.map.getZoom(), 15));
  L.circle([lat, lng], { radius: SV.RADIUS_M, color: '#2563eb', weight: 1.5, dashArray: '6 6', fillColor: '#3b82f6', fillOpacity: 0.06, interactive: false }).addTo(mapGroup);
  L.circle([lat, lng], { radius: 50, color: '#f59e0b', weight: 2, dashArray: '5 5', fillColor: '#f59e0b', fillOpacity: 0.08, interactive: false }).addTo(mapGroup);
  L.circle([lat, lng], { radius: 30, color: '#dc2626', weight: 2, dashArray: '4 4', fillColor: '#dc2626', fillOpacity: 0.12, interactive: false }).addTo(mapGroup);
  subjectMarker = L.marker([lat, lng], { icon: L.divIcon({ className: '', html: '<div class="subject-pin">TS</div>', iconSize: [34, 34], iconAnchor: [17, 17] }), draggable: true, zIndexOffset: 1000 }).addTo(mapGroup);
  subjectMarker.bindPopup('<b>Tài sản định giá</b><br/>Kéo để chỉnh tọa độ chuẩn');
  subjectMarker.on('dragend', e => { const p = e.target.getLatLng(); setSubjectCoord(+p.lat.toFixed(6), +p.lng.toFixed(6), false); });

  const sub = getSubject(), sortMode = $('radar-sort').value;
  const items = S.comps.map(c => ({ c, dist: SV.haversineMeters(lat, lng, c.lat, c.lng), isOld: c.sourceType === SV.OLD_SOURCE }))
    .filter(x => x.dist != null && x.dist <= SV.RADIUS_M)
    .filter(x => S.radarFilter === 'all' ? true : (S.radarFilter === 'old' ? x.isOld : !x.isOld))
    .map(x => Object.assign(x, { sim: similarityPct(sub, x.c), age: compAgeDays(x.c) }))
    .sort((a, b) => sortMode === 'sim' ? (b.sim - a.sim) : (sortMode === 'date' ? ((a.age == null ? 1e9 : a.age) - (b.age == null ? 1e9 : b.age)) : (a.dist - b.dist)));
  const oldCount = items.filter(x => x.isOld).length;
  $('map-stats-line').textContent = `${items.length} điểm trong 2 km (${items.length - oldCount} TSSS · ${oldCount} HS cũ) · kéo ghim đỏ để tinh chỉnh`;

  items.forEach(({ c, dist, isOld }) => {
    const picked = S.picks.includes(c.id), cls = picked ? 'picked' : (isOld ? 'old' : 'market');
    const star = isOld ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>' : '';
    const icon = L.divIcon({ className: '', html: `<div class="price-pill ${cls}">${star}<span>${esc(fmtShortTr(SV.calcPureUnit(c)))}</span></div>`, iconSize: [74, 24], iconAnchor: [37, 12] });
    L.marker([c.lat, c.lng], { icon }).addTo(mapGroup).bindPopup(
      `<b>${isOld ? '[HS cũ]' : '[TSSS]'} ${esc(c.street)}</b><br/>Cách ${Math.round(dist)} m · ${esc(c.landArea)} m²${(c.agriArea||0)>0?' (có '+esc(c.agriArea)+' m² NN)':''} · <b>${esc(fmtVND(SV.calcPureUnit(c)))} đ/m²</b><br/>${esc(SV.fmtDateVN(c.infoDate))} · ${esc(c.sourceType)}<br/><button data-id="${esc(c.id)}" onclick="pickCompById(this.dataset.id)" style="margin-top:6px;background:#1d4ed8;color:#fff;padding:4px 10px;border-radius:8px;font-size:11px;font-weight:600;width:100%">Chọn so sánh</button>`);
  });

  list.innerHTML = items.length ? items.map(({ c, dist, sim, isOld, age }) => {
    const picked = S.picks.includes(c.id);
    return `<div class="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"><div class="min-w-0">
      <div class="flex items-center gap-1.5"><span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md ${isOld ? 'bg-violet-100 dark:bg-violet-500/20 text-violet-800 dark:text-violet-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">${isOld ? 'HS cũ' : 'TSSS'}</span><span class="font-semibold text-xs truncate">${esc(c.street)}, ${esc(c.ward)}</span></div>
      <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tnum">Cách <b>${Math.round(dist)} m</b> · Khớp ${sim}% · ${esc(c.landArea)} m²${(c.agriArea||0)>0?' (có '+esc(c.agriArea)+' m² NN)':''} · <b class="text-slate-900 dark:text-white">${esc(fmtShortTr(SV.calcPureUnit(c)))}/m²</b> · ${age == null ? 'chưa có ngày' : age + ' ngày'}</div></div>
      <button data-id="${esc(c.id)}" onclick="pickCompById(this.dataset.id)" ${picked ? 'disabled' : ''} class="shrink-0 h-7 px-2.5 rounded-lg text-[11px] font-semibold ${picked ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-brand-600 hover:bg-brand-700 text-white'}">${picked ? 'Đã chọn' : 'Chọn'}</button></div>`;
  }).join('') : '<div class="p-4 text-xs text-slate-400 text-center">Chưa có TSSS nào trong bán kính 2 km — thêm ở tab Kho TSSS.</div>';
  renderHazardMarkersOnMap();
  evaluateRiskStatus();
}

function similarityPct(sub, c) {
  let s = 40;
  if (normTxt(sub.street) && normTxt(sub.street) === normTxt(c.street)) s += 25;
  if (sub.landArea > 0 && c.landArea > 0) s += Math.round(20 * (Math.min(sub.landArea, c.landArea) / Math.max(sub.landArea, c.landArea)));
  if (sub.roadWidth > 0 && c.roadWidth > 0) s += Math.round(15 * Math.max(0, 1 - Math.abs(sub.roadWidth - c.roadWidth) / 10));
  return Math.min(100, s);
}

// ============================ RÀ SOÁT KIÊNG KỴ ============================
function openAddHazardModal() {
  if (!canWrite()) { showToast('Tài khoản không có quyền ghim điểm'); return; }
  $('hz-name').value = ''; $('hz-coord').value = hasCoords() ? `${S.subLat}, ${S.subLng}` : '';
  $('hazard-modal').classList.remove('hidden');
}
function closeAddHazardModal() { $('hazard-modal').classList.add('hidden'); }

async function saveInternalHazard() {
  const type = $('hz-type').value, r = SV.parseCoordInput($('hz-coord').value);
  if (r.error) { showToast(r.error, 4200); return; }
  const name = $('hz-name').value.trim() || ({ cemetery: 'Khu nghĩa địa thực địa', grave: 'Mồ mả thực địa', religious: 'Đền miếu / Nhà thờ thực địa' }[type]);
  const h = SV.sanitizeHazard({ id: 'hz-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type, name, lat: r.lat, lng: r.lng, by: myName(), at: SV.todayStr(), createdByUid: myUid(), createdAt: Date.now() });
  if (!h) { showToast('Dữ liệu điểm kiêng kỵ không hợp lệ'); return; }
  try { await saveHazardRecord(h); } catch (_) { return; }
  closeAddHazardModal(); updateMapAndNearby(false); showToast('Đã ghim điểm kiêng kỵ vào kho chung');
}
async function deleteHazard(id) {
  const h = S.hazards.find(x => x.id === id);
  if (!h || !canModify(h)) { showToast('Không có quyền xóa điểm này'); return; }
  if (!confirm(`Xóa điểm "${h.name}" khỏi kho kiêng kỵ chung?`)) return;
  try { await removeHazardRecord(id); } catch (_) { return; }
  updateMapAndNearby(false);
}


// v5.4: thử lần lượt nhiều máy chủ Overpass; gặp lỗi 429/5xx/mạng/hết giờ thì chuyển máy chủ khác
const OVERPASS_ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
async function fetchOverpass(q) {
  let lastErr = null;
  for (const url of OVERPASS_ENDPOINTS) {
    const ctrl = new AbortController(), tid = setTimeout(() => ctrl.abort(), 14000);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: 'data=' + encodeURIComponent(q), signal: ctrl.signal });
      if (!res.ok) { lastErr = new Error('Overpass HTTP ' + res.status); if (res.status === 429 || res.status >= 500) continue; throw lastErr; }
      const data = await res.json(); if (!data || !Array.isArray(data.elements)) { lastErr = new Error('Overpass trả dữ liệu không hợp lệ'); continue; }
      return data;
    } catch (e) { lastErr = e.name === 'AbortError' ? new Error('hết thời gian chờ') : e; if (lastErr.message && /HTTP 4(?!29)/.test(lastErr.message)) throw lastErr; }
    finally { clearTimeout(tid); }
  }
  throw new Error((lastErr && lastErr.message ? lastErr.message : 'không kết nối được') + ' (đã thử cả máy chủ dự phòng)');
}

async function runRiskScreening(manual) {
  if (!hasCoords()) { showToast('Cần tọa độ tài sản trước khi quét'); return; }
  if (manual && !S.osmConsent) { if (!confirm('Quét OpenStreetMap sẽ gửi tọa độ tài sản tới máy chủ OpenStreetMap Overpass (overpass-api.de, dự phòng overpass.kumi.systems — bên thứ ba).\nChỉ hỏi một lần trong phiên làm việc này. Tiếp tục?')) return; S.osmConsent = true; }
  const btn = $('risk-scan-btn'); btn.textContent = 'Đang quét...'; btn.disabled = true;
  const key = `${S.subLat.toFixed(5)},${S.subLng.toFixed(5)}`;
  const a = `(around:100,${S.subLat},${S.subLng})`;
  const q = `[out:json][timeout:15];(nwr${a}["landuse"="cemetery"];nwr${a}["amenity"="grave_yard"];nwr${a}["cemetery"="grave"];nwr${a}["historic"="tomb"];nwr${a}["amenity"="place_of_worship"];nwr${a}["historic"="wayside_shrine"];);out geom;`;
  try {
    const data = await fetchOverpass(q);
    const items = (data.elements || []).map(el => {
      const tags = el.tags || {};
      const isCem = tags.landuse === 'cemetery' || tags.amenity === 'grave_yard';
      const isGrave = tags.historic === 'tomb' || tags.cemetery === 'grave';
      const type = isCem ? 'cemetery' : (isGrave ? 'grave' : 'religious');
      let geoms = [];
      if (el.type === 'node') geoms = [[{ lat: el.lat, lon: el.lon }]];
      else if (el.type === 'way' && el.geometry) geoms = [el.geometry];
      else if (el.type === 'relation' && el.members) geoms = el.members.filter(m => m.geometry).map(m => m.geometry);
      geoms = geoms.map(g => g.filter(p => p && isFinite(p.lat) && isFinite(p.lon))).filter(g => g.length);
      if (!geoms.length) return null;
      return { id: `osm-${el.type}-${el.id}`, type, name: SV.cleanStr(tags.name, 120) || ({ cemetery: 'Nghĩa trang / Nghĩa địa (OSM)', grave: 'Mồ mả (OSM)', religious: 'Nhà thờ / Chùa / Đền miếu (OSM)' }[type]), geoms, source: 'OSM' };
    }).filter(Boolean);
    S.osm = { key, ok: true, items, at: Date.now() };
    if (manual) showToast(`Đã quét OpenStreetMap: ${getAllNearbyHazards().length} điểm trong 100 m`);
  } catch (e) {
    S.osm = { key, ok: false, items: [], at: Date.now(), err: e.name === 'AbortError' ? 'hết thời gian chờ' : e.message };
    showToast('Quét OSM lỗi (' + S.osm.err + ') — hãy dùng ảnh Vệ tinh để kiểm tra trực tiếp', 4500);
  } finally {
     btn.textContent = 'Quét OSM'; btn.disabled = false;
    updateMapAndNearby(false); recalc();
  }
}

function osmScanValid() { return hasCoords() && S.osm.key === `${S.subLat.toFixed(5)},${S.subLng.toFixed(5)}`; }
function getAllNearbyHazards() {
  if (!hasCoords()) return [];
  const out = [];
  S.hazards.forEach(h => { const d = SV.haversineMeters(S.subLat, S.subLng, h.lat, h.lng); if (d != null) out.push(Object.assign({}, h, { source: 'Nội bộ', dist: d, internal: true })); });
  if (osmScanValid() && S.osm.ok) S.osm.items.forEach(h => { const d = Math.min(...h.geoms.map(g => SV.distToGeometry(S.subLat, S.subLng, g)).filter(v => v != null)); if (isFinite(d)) out.push(Object.assign({}, h, { dist: d })); });
  return out.map(h => Object.assign(h, SV.hazardSeverity(h.type, h.dist), { dist: Math.round(h.dist) })).filter(h => h.dist <= 100).sort((a, b) => a.dist - b.dist);
}
function riskSummary() { // dùng cho giao diện, checklist và tờ trình
  if (!hasCoords()) return { state: 'nocoord', list: [], text: 'Chưa có tọa độ tài sản — chưa rà soát được.' };
  const list = getAllNearbyHazards(), reds = list.filter(x => x.severity === 'red'), ambers = list.filter(x => x.severity === 'amber');
  const scanned = osmScanValid();
  const osmTxt = !scanned ? 'Chưa quét OpenStreetMap cho vị trí này' : (S.osm.ok ? `Đã quét OpenStreetMap lúc ${new Date(S.osm.at).toLocaleTimeString('vi-VN')}` : `Quét OpenStreetMap bị lỗi (${S.osm.err || 'không rõ'})`);
  if (reds.length) return { state: 'red', list, text: `${reds.length} điểm vi phạm khoảng cách tối thiểu`, osmTxt, scanned };
  if (ambers.length) return { state: 'amber', list, text: `${ambers.length} điểm sát ngưỡng 30m/50m — cần đo thực tế`, osmTxt, scanned };
  return { state: scanned && S.osm.ok ? 'none' : 'unknown', list, text: 'Chưa phát hiện điểm kiêng kỵ trong dữ liệu đã có', osmTxt, scanned };
}

function renderHazardMarkersOnMap() {
  if (!mapGroup) return;
  getAllNearbyHazards().forEach(h => {
    const icon = L.divIcon({ className: '', html: `<div class="hazard-pin ${h.type === 'cemetery' ? 'cemetery' : (h.type === 'grave' ? 'grave' : 'religious')}">⚠ ${h.dist}m</div>`, iconSize: [64, 22], iconAnchor: [32, 11] });
    const pt = h.internal ? [h.lat, h.lng] : [h.geoms[0][0].lat, h.geoms[0][0].lon];
    L.marker(pt, { icon }).addTo(mapGroup).bindPopup(`<b>${esc(h.name)}</b><br/>Nguồn: ${esc(h.source)} · Cách TSĐĐ: <b>${h.dist} m</b> (yêu cầu ≥ ${h.minReq} m)`);
    if (!h.internal) h.geoms.forEach(g => { if (g.length > 2) L.polygon(g.map(p => [p.lat, p.lon]), { color: '#b91c1c', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(mapGroup); });
  });
}

function evaluateRiskStatus() {
  const box = $('risk-screen-box'), dot = $('risk-status-dot'), title = $('risk-status-title'), findings = $('risk-findings-list');
  if (!box) return;
  const r = riskSummary();
  const styles = {
    red: ['rounded-2xl p-3 border border-rose-300 dark:border-rose-500/40 bg-rose-50/90 dark:bg-rose-500/10 space-y-2', 'w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse', `CẢNH BÁO ĐỎ: ${r.text}!`],
    amber: ['rounded-2xl p-3 border border-amber-300 dark:border-amber-500/40 bg-amber-50/90 dark:bg-amber-500/10 space-y-2', 'w-2.5 h-2.5 rounded-full bg-amber-500', `LƯU Ý: ${r.text}`],
    none: ['rounded-2xl p-3 border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 space-y-2', 'w-2.5 h-2.5 rounded-full bg-slate-400', 'Chưa phát hiện điểm kiêng kỵ trên OSM / kho nội bộ (100 m) — CHƯA phải kết luận'],
    unknown: ['rounded-2xl p-3 border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 space-y-2', 'w-2.5 h-2.5 rounded-full bg-slate-400', 'Chưa rà soát đầy đủ — bấm "Quét OSM" và kiểm tra thực địa'],
    nocoord: ['rounded-2xl p-3 border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 space-y-2', 'w-2.5 h-2.5 rounded-full bg-slate-300', 'Chưa có tọa độ tài sản — chưa rà soát được']
  }[r.state];
  box.className = styles[0]; dot.className = styles[1]; title.textContent = styles[2];
  const scanLine = r.state === 'nocoord' ? '' : `<div class="text-slate-500">${esc(r.osmTxt)}. Mồ mả nhỏ lẻ thường không có trên bản đồ số — bắt buộc đối chiếu ảnh Vệ tinh và thực địa.</div>`;
  const rows = r.list.map(h => {
    const badge = h.severity === 'red' ? `<span class="px-1.5 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px]">VI PHẠM &lt;${h.minReq}m</span>` : (h.severity === 'amber' ? '<span class="px-1.5 py-0.5 rounded bg-amber-500 text-white font-bold text-[10px]">GẦN RANH</span>' : '<span class="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px]">Tham khảo</span>');
    const del = h.internal && canModify(S.hazards.find(x => x.id === h.id)) ? `<button data-id="${esc(h.id)}" onclick="deleteHazard(this.dataset.id)" class="text-rose-600 text-[10px] font-bold px-1" aria-label="Xóa điểm">Xóa</button>` : '';
    return `<div class="flex items-center justify-between gap-2">${badge} <span class="flex-1 truncate"><b>${esc(h.name)}</b> (${esc(h.source)})</span> <b class="tnum shrink-0">${h.dist} m</b>${del}</div>`;
  }).join('');
  findings.innerHTML = scanLine + rows;
}
function onRiskConfirm() { recalc(); }
