/**
 * SmartVal Pro v5.2 — DATA (3/4): lưu trữ cục bộ/Cloud, TSSS, Khung giá, AI, hồ sơ đã lưu
 * Cloud: ghi THEO TỪNG BẢN GHI (không ghi đè cả mảng) để nhiều chuyên viên dùng cùng lúc không mất dữ liệu.
 */
'use strict';

const FB = { app: null, auth: null, db: null, refs: [] };
const isFirebaseConfigured = () => Boolean(window.SMARTVAL_FIREBASE_CONFIG && window.SMARTVAL_FIREBASE_CONFIG.apiKey && window.SMARTVAL_FIREBASE_CONFIG.databaseURL);
function setPill(t) { const p = $('cloud-status-pill'); if (p) p.textContent = t; const h = $('hdr-mode-pill'); if (h) h.textContent = t; }
function fbErr(e) { const m = String((e && (e.code || e.message)) || e); return /permission/i.test(m) ? 'không đủ quyền' : m.slice(0, 140); }

// ============================ LƯU CỤC BỘ ============================
function lsGet(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { showToast('Không lưu được vào bộ nhớ máy: ' + e.message, 5000); return false; } }
function persistLocal() { if (S.cloud) return; lsSet(LS.fw, S.fw); lsSet(LS.comps, S.comps); lsSet(LS.hist, S.history); lsSet(LS.hz, S.hazards); }
function loadLocal() {
  S.fw = SV.toList(lsGet(LS.fw, [])).map(SV.sanitizeFrameworkRow).filter(Boolean);
  S.comps = SV.toList(lsGet(LS.comps, [])).map(r => SV.sanitizeComp(r)).filter(r => r.ok).map(r => r.comp);
  S.history = SV.toList(lsGet(LS.hist, [])).map(SV.sanitizeValuation).filter(Boolean);
  S.hazards = SV.toList(lsGet(LS.hz, [])).map(SV.sanitizeHazard).filter(Boolean);
}
function loadLocalConfig() {
  const cfg = lsGet(LS.cfg, {});
  if (cfg.org) $('cfg-org').value = String(cfg.org).slice(0, 160);
  if (cfg.appraiser) $('cfg-appraiser').value = String(cfg.appraiser).slice(0, 120);
  applyTimeFactor(cfg.useTime !== false);
  if (!isFirebaseConfigured()) { S.gemini = String(cfg.gemini || ''); S.geminiModel = String(cfg.model || DEFAULT_GEMINI_MODEL); }
}
function saveLocalConfig() {
  const cfg = lsGet(LS.cfg, {});
  cfg.org = $('cfg-org').value.trim(); cfg.appraiser = $('cfg-appraiser').value.trim();
  lsSet(LS.cfg, cfg); S.dataVersion++; if (typeof renderChecklist === 'function' && !$('tab-report').classList.contains('hidden')) regenReport(false);
}
function clearLocalData() {
  const msg = S.cloud ? 'Xóa cấu hình lưu trên máy này (dữ liệu trên Cloud không bị ảnh hưởng)?' : 'CHẾ ĐỘ CỤC BỘ: toàn bộ Khung giá, TSSS và hồ sơ chỉ nằm trên máy này sẽ bị xóa vĩnh viễn. Tiếp tục?';
  if (!confirm(msg)) return;
  Object.values(LS).forEach(k => { if (k !== LS.dark) try { localStorage.removeItem(k); } catch (_) { /* ignore */ } });
  if (!S.cloud) { S.fw = []; S.comps = []; S.history = []; S.hazards = []; S.gemini = ''; }
  S.picks = [null, null, null]; populateFrameworkDropdown(); refreshAllLists(); showToast('Đã xóa dữ liệu lưu trên máy');
}
function refreshAllLists() { renderFrameworkPreview(); renderDatabaseList(); renderHistoryList(); renderLearnedNeg(); updateMapAndNearby(false); recalc(); renderCloudInfo(); }

// ============================ FIREBASE ============================
function initData() {
  S.cloud = isFirebaseConfigured();
  if (!S.cloud) { S.role = 'local'; loadLocal(); setPill('Cục bộ'); return; }
  S.role = 'none';
  if (typeof firebase === 'undefined') { setPill('Lỗi tải Firebase'); showAuthMsg('Không tải được thư viện Firebase. Kiểm tra thư mục vendor/.'); showAuthOverlay(true); return; }
  try {
    FB.app = firebase.apps.length ? firebase.app() : firebase.initializeApp(window.SMARTVAL_FIREBASE_CONFIG);
    FB.auth = firebase.auth(); FB.db = firebase.database();
    setPill('Chờ đăng nhập'); showAuthOverlay(true);
    FB.auth.onAuthStateChanged(onAuthChanged);
  } catch (e) { console.error(e); setPill('Lỗi Firebase'); showAuthMsg('Lỗi khởi tạo Firebase: ' + e.message); showAuthOverlay(true); }
}
function showAuthOverlay(show) { $('auth-overlay').classList.toggle('hidden', !show); $('auth-user-btn').classList.toggle('hidden', show); }
function showAuthMsg(msg) { const el = $('login-error'); el.textContent = msg; el.classList.toggle('hidden', !msg); }

async function onAuthChanged(user) {
  stopListeners(); S.user = user; S.role = 'none';
  if (!user) { stopIdleWatch(); clearCloudState(); showAuthOverlay(true); setPill('Chờ đăng nhập'); renderCloudInfo(); return; }
  let role = null;
  try { role = (await FB.db.ref('smartval_acl/roles/' + SV.emailKey(user.email)).once('value')).val(); }
  catch (e) { showAuthMsg('Không đọc được quyền tài khoản: ' + fbErr(e)); }
  if (role !== 'admin' && role !== 'staff') {
    showAuthMsg(`Email ${user.email} chưa được cấp quyền. Báo Admin / Trưởng phòng thêm email này vào danh sách quyền.`);
    showAuthOverlay(true); setPill('Chưa cấp quyền'); return;
  }
  S.role = role; showAuthMsg(''); showAuthOverlay(false); startIdleWatch();
  $('auth-user-label').textContent = (user.email || '').split('@')[0];
  setPill(role === 'admin' ? 'Cloud · Admin' : 'Cloud'); renderCloudInfo();
  startListeners();
}
function clearCloudState() {
  S.fw = []; S.comps = []; S.history = []; S.hazards = []; S.picks = [null, null, null]; S.gemini = ''; S.role = 'none';
  populateFrameworkDropdown(); refreshAllLists();
}
function stopListeners() { FB.refs.forEach(([ref, cb]) => { try { ref.off('value', cb); } catch (_) { /* ignore */ } }); FB.refs = []; }
function listen(path, handler) {
  const ref = FB.db.ref('smartval_prod/' + path);
  const cb = ref.on('value', snap => { try { handler(snap.val()); } catch (e) { console.error(e); } }, err => { setPill('Lỗi đọc Cloud'); showToast('Lỗi đọc Cloud (' + path + '): ' + fbErr(err), 5000); });
  FB.refs.push([ref, cb]);
}
function startListeners() {
  listen('framework', v => { S.fw = SV.toList(v).map(SV.sanitizeFrameworkRow).filter(Boolean); populateFrameworkDropdown(); renderFrameworkPreview(); recalc(); });
  listen('comparables', v => {
    const raw = SV.toList(v), ok = raw.map(r => SV.sanitizeComp(r)), dropped = ok.filter(r => !r.ok).length;
    S.comps = ok.filter(r => r.ok).map(r => r.comp).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    S.picks = S.picks.map(id => (id && S.comps.some(c => c.id === id) ? id : null));
    if (dropped) showToast(`${dropped} TSSS trên Cloud thiếu dữ liệu bắt buộc (tọa độ/giá/diện tích) nên bị bỏ qua`, 5000);
    renderDatabaseList(); renderLearnedNeg(); updateMapAndNearby(false); recalc();
  });
  listen('valuations', v => { S.history = SV.toList(v).map(SV.sanitizeValuation).filter(Boolean).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); renderHistoryList(); });
  listen('hazards', v => { S.hazards = SV.toList(v).map(SV.sanitizeHazard).filter(Boolean); updateMapAndNearby(false); recalc(); });
  listen('config', v => { const c = v || {}; S.gemini = String(c.geminiKey || ''); S.geminiModel = String(c.geminiModel || DEFAULT_GEMINI_MODEL); applyTimeFactor(c.useTime !== false); renderCloudInfo(); });
}
async function resyncCloud() {
  if (!S.cloud) { loadLocal(); refreshAllLists(); showToast('Đã nạp lại dữ liệu cục bộ'); return; }
  if (!S.user || S.role === 'none') { showToast('Chưa đăng nhập'); return; }
  stopListeners(); startListeners(); showToast('Đang tải lại từ Cloud...');
}
async function doFirebaseLogin() {
  if (!FB.auth) return;
  const email = $('login-email').value.trim(), pass = $('login-pass').value, btn = $('login-submit-btn');
  if (!email || !pass) { showAuthMsg('Nhập email và mật khẩu'); return; }
  showAuthMsg(''); btn.textContent = 'Đang xác thực...'; btn.disabled = true;
  try { await FB.auth.signInWithEmailAndPassword(email, pass); $('login-pass').value = ''; }
  catch (e) {
    const c = String(e.code || '');
    showAuthMsg(/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c) ? 'Sai email hoặc mật khẩu.' : /too-many/.test(c) ? 'Thử sai quá nhiều lần — vui lòng đợi ít phút.' : /network/.test(c) ? 'Mất kết nối mạng.' : 'Không đăng nhập được: ' + (e.message || c));
  } finally { btn.textContent = 'Đăng nhập'; btn.disabled = false; }
}
async function openAuthOrLogout() {
  if (FB.auth && S.user && confirm(`Đăng xuất tài khoản ${S.user.email}?`)) { await FB.auth.signOut(); }
}
async function writeRecord(coll, rec) {
  const clean = JSON.parse(JSON.stringify(rec));
  if (!S.cloud) { persistLocal(); return; }
  try { await FB.db.ref(`smartval_prod/${coll}/${clean.id}`).set(clean); }
  catch (e) { showToast('Lỗi ghi Cloud: ' + fbErr(e), 6000); throw e; }
}
async function deleteRecordCloud(coll, id) {
  if (!S.cloud) { persistLocal(); return; }
  try { await FB.db.ref(`smartval_prod/${coll}/${id}`).remove(); }
  catch (e) { showToast('Lỗi xóa trên Cloud: ' + fbErr(e), 6000); throw e; }
}

// ============================ CẤU HÌNH AI ============================
function renderCloudInfo() {
  const rl = $('role-line'); if (!rl) return;
  const bb = $('backup-btn'); if (bb) bb.classList.toggle('hidden', !!(S.cloud && !isAdmin()));
  rl.textContent = S.cloud ? (S.user ? `Đăng nhập: ${S.user.email || ''} · Quyền: ${S.role === 'admin' ? 'Admin' : (S.role === 'staff' ? 'Chuyên viên' : 'Chưa cấp')}` : 'Chưa đăng nhập') : 'Chế độ cục bộ: dữ liệu chỉ lưu trên máy này, không đồng bộ.';
  const keyEl = $('cfg-gemini'), modelEl = $('cfg-gemini-model');
  const admin = isAdmin();
  if (document.activeElement !== keyEl) keyEl.value = admin ? S.gemini : '';
  if (document.activeElement !== modelEl) modelEl.value = S.geminiModel || '';
  const tcb = $('cfg-use-time'); if (tcb) { tcb.checked = S.useTime; tcb.disabled = !admin; }
  keyEl.disabled = !admin; modelEl.disabled = !admin; $('save-ai-btn').disabled = !admin;
  keyEl.placeholder = admin ? 'AIzaSy...' : (S.gemini ? '•••••• (Admin đã cấu hình dùng chung)' : 'Chưa cấu hình (Admin nhập)');
  $('gemini-scope').textContent = S.cloud ? '(dùng chung cả phòng)' : '(lưu trên máy này)';
  const ib = $('fw-import-bar'); if (ib) ib.classList.toggle('hidden', !admin);
  const note = $('fw-import-note'); if (note) note.textContent = admin ? '' : 'Chỉ Admin được nạp Khung giá';
}
function applyTimeFactor(on) {
  S.useTime = !!on; SV.setTimeFactor(S.useTime);
  const cb = $('cfg-use-time'); if (cb) cb.checked = S.useTime;
  S.dataVersion++; if (typeof recalc === 'function') recalc();
}
async function saveTimeFactor() {
  const on = $('cfg-use-time').checked;
  if (!isAdmin()) { $('cfg-use-time').checked = S.useTime; showToast('Chỉ Admin được đổi cấu hình này'); return; }
  applyTimeFactor(on);
  if (S.cloud) { try { await FB.db.ref('smartval_prod/config/useTime').set(on); } catch (e) { showToast('Lỗi lưu cấu hình: ' + fbErr(e), 5000); } }
  else { const cfg = lsGet(LS.cfg, {}); cfg.useTime = on; lsSet(LS.cfg, cfg); }
  showToast(on ? 'Đã BẬT yếu tố Thời điểm' : 'Đã TẮT yếu tố Thời điểm (ẩn khỏi bảng điều chỉnh và Tờ trình)');
}
async function saveAiConfig() {
  if (!isAdmin()) { showToast('Chỉ Admin được đổi cấu hình AI'); return; }
  const key = $('cfg-gemini').value.trim(), model = $('cfg-gemini-model').value.trim() || DEFAULT_GEMINI_MODEL;
  if (key && !/^[A-Za-z0-9_\-]{20,80}$/.test(key)) { showToast('Gemini key có ký tự lạ hoặc sai độ dài'); return; }
  if (!/^[A-Za-z0-9._\-]{3,60}$/.test(model)) { showToast('Tên model không hợp lệ'); return; }
  S.gemini = key; S.geminiModel = model;
  if (S.cloud) {
    try { await FB.db.ref('smartval_prod/config').set(key ? { geminiKey: key, geminiModel: model, useTime: S.useTime } : { geminiModel: model, useTime: S.useTime }); showToast('Đã lưu cấu hình AI dùng chung'); }
    catch (e) { showToast('Lỗi lưu cấu hình: ' + fbErr(e), 5000); }
  } else { const cfg = lsGet(LS.cfg, {}); cfg.gemini = key; cfg.model = model; lsSet(LS.cfg, cfg); showToast('Đã lưu cấu hình AI trên máy này'); }
}
function ensureAiConsent() {
  if (S.aiConsent) return true;
  S.aiConsent = confirm('Ảnh/văn bản bạn chọn sẽ được gửi tới Google Gemini để bóc tách.\nChỉ tiếp tục nếu quy định bảo mật thông tin khách hàng của NAB cho phép.\n\nGửi tới Gemini?');
  return S.aiConsent;
}
async function callGemini(parts) {
  if (!S.gemini) throw new Error('Chưa cấu hình Gemini API key (tab Khung giá & Cloud)');
  if (!ensureAiConsent()) throw new Error('Chưa xác nhận gửi dữ liệu tới Gemini');
  const ctrl = new AbortController(), tid = setTimeout(() => ctrl.abort(), 60000);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(S.geminiModel || DEFAULT_GEMINI_MODEL)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': S.gemini }, body: JSON.stringify({ contents: [{ parts }] }), signal: ctrl.signal, referrerPolicy: 'strict-origin-when-cross-origin'
    });
    if (!res.ok) { let m = ''; try { m = (await res.json()).error.message || ''; } catch (_) { /* ignore */ } throw new Error(`Gemini lỗi ${res.status}${m ? ': ' + m.slice(0, 140) : ''}`); }
    return (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } catch (e) { if (e.name === 'AbortError') throw new Error('Gemini phản hồi quá lâu (60 giây)'); throw e; }
  finally { clearTimeout(tid); }
}
function extractJsonBlock(t) { const c = String(t || '').replace(/```json|```/g, '').trim(), s = c.indexOf('{'), e = c.lastIndexOf('}'); if (s < 0 || e <= s) throw new Error('AI không trả về dữ liệu đọc được'); return JSON.parse(c.slice(s, e + 1)); }

// ============================ QUÉT SỔ ĐỎ (AI) ============================
async function handleScanSoDo(ev) {
  const file = ev.target.files && ev.target.files[0]; if (!file) return;
  const lbl = $('ocr-btn-label'); lbl.textContent = 'Đang đọc...';
  try {
    // v5.3: đọc chữ NGAY TRÊN MÁY (Tesseract.js) — ảnh sổ đỏ không gửi đi đâu, không cần API key
    let first = true;
    const res = await SVOCR.ocrSoDoFile(file, m => { if (first && /load|initial/i.test(m.status)) { lbl.textContent = 'Nạp bộ đọc chữ (lần đầu ~10 giây)...'; first = false; } else if (m.status === 'recognizing text') lbl.textContent = 'Đang đọc ' + Math.round((m.progress || 0) * 100) + '%'; });
    const d = res.fields, filled = [];
    const setF = (id, v, label) => { if (v != null && v !== '') { $(id).value = v; $(id).classList.add('field-ai'); filled.push(label + ': ' + v); } };
    setF('sub-to', d.soTo, 'Tờ'); setF('sub-thua', d.soThua, 'Thửa');
    if (SV.num(d.dienTichDat) > 0) setF('sub-area', SV.num(d.dienTichDat), 'DT đất');
    if (SV.num(d.dienTichNongNghiep) != null) setF('sub-agri', SV.num(d.dienTichNongNghiep), 'DT đất NN');
    if (d.phuongXa) {
      setF('sub-ward', SV.cleanStr(d.phuongXa, 80), 'Phường/Xã');
      const z = matchZoneFromText(d.phuongXa); if (z && !$('sub-area-zone').value) { $('sub-area-zone').value = z; $('sub-area-zone').classList.add('field-ai'); filled.push('Địa bàn: ' + z); }
    }
    if (d.duong) setF('sub-street', SV.cleanStr(d.duong, 120), 'Đường');
    if (SV.num(d.dienTichSan) > 0) { setF('sub-build-area', SV.num(d.dienTichSan), 'DT sàn'); $('sub-build-status').value = 'registered'; }
    const b = $('ocr-check-banner'); b.classList.remove('hidden');
    b.innerHTML = `<b>Đọc chữ trên máy (ảnh không gửi đi đâu) — chuyên viên PHẢI đối chiếu với bản gốc:</b> ${filled.length ? esc(filled.join(' · ')) : 'không đọc được trường nào — chụp thẳng, đủ sáng, rõ nét hơn'}${d.notes && d.notes.length ? ' <span class="block mt-1 text-amber-300">⚠ ' + esc(d.notes.join(' · ')) + '</span>' : ''} <span class="block mt-1">Các ô viền vàng là dữ liệu do máy điền. Họ tên / CCCD không được trích.</span>`;
    onLocationChanged(); showToast(filled.length ? 'Đã đọc sổ đỏ — hãy đối chiếu bản gốc' : 'Không đọc được — chụp thẳng, đủ sáng, rõ nét hơn');
  } catch (e) { showToast(e.message, 5000); } finally { lbl.textContent = 'Quét Sổ đỏ'; ev.target.value = ''; }
}

// ============================ KHO TSSS ============================
function compStructText(c) {
  const agri = c.agriArea || 0, st = SV.compBuildStatus(c);
  const t1 = agri > 0 ? ` (đất ở ${esc(+(c.landArea - agri).toFixed(1))} + NN ${esc(agri)}, quy đổi ${esc(c.agriRatio == null ? SV.DEFAULT_AGRI_RATIO : c.agriRatio)}%)` : '';
  const t2 = st === 'none' ? ' · đất trống' : (st === 'registered' ? ' · có CT (đã lên sổ)' : ' · có CT (chưa lên sổ)');
  return t1 + t2;
}
function ageBadge(c) {
  const a = compAgeDays(c);
  if (a == null) return '<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">chưa có ngày</span>';
  return `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded ${a > 180 ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}">${a} ngày trước</span>`;
}
function renderDatabaseList() {
  const q = normTxt($('db-search').value);
  const list = S.comps.filter(c => normTxt(`${c.street} ${c.ward} ${c.area} ${c.sourceType}`).includes(q));
  $('db-count').textContent = list.length;
  $('db-list').innerHTML = list.length ? list.map(c => {
    const old = c.sourceType === SV.OLD_SOURCE, edit = canModify(c) && !old;
    return `<div class="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5">
      <div class="flex flex-wrap items-center gap-1.5"><span class="text-[10px] font-bold px-2 py-0.5 rounded-md ${old ? 'bg-violet-100 dark:bg-violet-500/20 text-violet-800 dark:text-violet-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'}">${esc(c.sourceType)}</span>${ageBadge(c)}<span class="font-bold text-xs">${esc(c.street)} — ${esc(c.ward || c.area)}</span></div>
      <div class="text-xs text-slate-500 tnum">DT: <b>${esc(c.landArea)} m²</b>${compStructText(c)} · MT: ${esc(c.frontage)} m · Đường: ${esc(c.roadWidth)} m · Giá: <b>${esc(fmtShortTy(c.askingPrice))}</b> · <b class="text-brand-600 dark:text-blue-400">${esc(fmtShortTr(SV.calcPureUnit(c)))}/m²</b></div>
      ${c.sourceNote ? `<div class="text-[11px] text-slate-400 truncate">Nguồn: ${esc(c.sourceNote)}</div>` : ''}
      <div class="flex gap-1.5"><button data-id="${esc(c.id)}" onclick="pickCompById(this.dataset.id); switchTab('valuation');" class="h-8 px-3 rounded-xl bg-brand-600 text-white text-xs font-semibold">Chọn</button>
      ${edit ? `<button data-id="${esc(c.id)}" onclick="editComp(this.dataset.id)" class="h-8 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">Sửa</button>` : ''}
      ${canModify(c) ? `<button data-id="${esc(c.id)}" onclick="deleteComp(this.dataset.id)" class="h-8 px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold">Xóa</button>` : ''}</div></div>`;
  }).join('') : '<div class="text-xs text-slate-400 p-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">Kho trống. Thêm TSSS bằng nút bên trái.</div>';
}

function cmCalcHint() {
  const box = $('cm-calc-hint'), land = parseFloat($('cm-land').value) || 0, agri = Math.min(Math.max(0, parseFloat($('cm-agri').value) || 0), land);
  const ratio = $('cm-agri-ratio').value === '' ? SV.DEFAULT_AGRI_RATIO : parseFloat($('cm-agri-ratio').value), ask = parseFloat($('cm-ask').value) || 0;
  const st = $('cm-bstatus').value, b = st === 'none' ? 0 : (parseFloat($('cm-barea').value) || 0) * (parseFloat($('cm-bcost').value) || 0) * ((($('cm-bqual').value === '' ? 100 : parseFloat($('cm-bqual').value)) || 0) / 100);
  if (!(land > 0)) { box.classList.add('hidden'); return; }
  const eff = SV.effectiveArea(land, agri, ratio), pure = eff > 0 && ask > 0 ? Math.round(Math.max(0, ask - b) / eff) : 0;
  box.innerHTML = `Đất ở <b>${(land - agri).toFixed(1)} m²</b> + đất NN ${agri.toFixed(1)} m² × ${ratio}% → <b>DT quy đổi ${eff.toFixed(1)} m²</b>` + (b > 0 ? ` · trừ công trình <b>${fmtShortTr(b)}</b>` : '') + (pure > 0 ? `<br>Đơn giá đất ở thuần ≈ <b>${fmtVND(pure)} đ/m²</b>` : '');
  box.classList.remove('hidden');
}
function cmBuildUi() { const none = $('cm-bstatus').value === 'none'; document.querySelectorAll('#comp-modal .cm-bfield').forEach(e => e.classList.toggle('hidden', none)); cmCalcHint(); }
function cmMoneyHint() { const v = parseFloat($('cm-ask').value); $('cm-ask-hint').textContent = v > 0 ? `= ${SV.moneyToWords(v)} · ${fmtShortTy(v)}` : ''; cmCalcHint(); }
function openCompModal(prefill, opts) {
  if (!canWrite()) { showToast('Tài khoản không có quyền thêm TSSS'); return; }
  opts = opts || {}; const c = prefill || {};
  $('cm-title').textContent = opts.id ? 'Sửa TSSS' : 'Thêm TSSS'; $('cm-id').value = opts.id || '';
  $('cm-source').value = SV.SOURCES.includes(c.sourceType) && c.sourceType !== SV.OLD_SOURCE ? c.sourceType : 'Web BĐS';
  $('cm-date').value = SV.validDateStr(c.infoDate) ? c.infoDate : SV.todayStr(); $('cm-date').max = SV.todayStr();
  $('cm-zone').value = c.area && [...$('cm-zone').options].some(o => o.value === c.area) ? c.area : '';
  $('cm-ward').value = c.ward || ''; $('cm-street').value = c.street || '';
  $('cm-land').value = c.landArea != null ? c.landArea : ''; $('cm-front').value = c.frontage != null ? c.frontage : ''; $('cm-road').value = c.roadWidth != null ? c.roadWidth : '';
  $('cm-shape').value = SV.SHAPES.includes(c.shape) ? c.shape : SV.SHAPES[0]; $('cm-legal').value = SV.LEGALS.includes(c.legalStatus) ? c.legalStatus : SV.LEGALS[0];
  $('cm-ask').value = c.askingPrice != null ? c.askingPrice : ''; $('cm-neg').value = c.negotiatedPrice != null ? c.negotiatedPrice : '';
  $('cm-barea').value = c.constructionArea != null ? c.constructionArea : ''; $('cm-bcost').value = c.constructionUnitCost != null ? c.constructionUnitCost : ''; $('cm-bqual').value = c.constructionQuality != null ? c.constructionQuality : '100';
  $('cm-agri').value = c.agriArea != null ? c.agriArea : 0; $('cm-agri-ratio').value = c.agriRatio != null ? c.agriRatio : SV.DEFAULT_AGRI_RATIO; $('cm-bstatus').value = SV.compBuildStatus(c);
  $('cm-rel').value = String(c.reliabilityScore || 3); $('cm-coord').value = c.lat != null ? `${c.lat}, ${c.lng}` : ''; $('cm-note').value = c.sourceNote || '';
  const b = $('cm-ai-banner'); if (opts.banner) { b.innerHTML = opts.banner; b.classList.remove('hidden'); } else b.classList.add('hidden');
  $('cm-error').classList.add('hidden'); cmMoneyHint(); cmBuildUi();
  $('comp-modal').classList.remove('hidden');
}
function closeCompModal() { $('comp-modal').classList.add('hidden'); }
function editComp(id) { const c = S.comps.find(x => x.id === id); if (c) openCompModal(c, { id }); }
function cmUseSubjectCoord() { if (!hasCoords()) { showToast('Chưa có tọa độ tài sản — hãy nhập tọa độ thật của TSSS'); return; } $('cm-coord').value = `${S.subLat}, ${S.subLng}`; showToast('Đã dùng tọa độ tài sản — chỉ đúng nếu TSSS nằm ngay tại đó', 4200); }
function cmUseGps() { if (!navigator.geolocation) { showToast('Thiết bị không hỗ trợ GPS'); return; } navigator.geolocation.getCurrentPosition(p => { if (!gpsAccuracyOk(p.coords.accuracy)) return; $('cm-coord').value = `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`; }, () => showToast('Vui lòng cấp quyền GPS'), { enableHighAccuracy: true, timeout: 12000 }); }
function cmError(msg) { const e = $('cm-error'); e.textContent = msg; e.classList.remove('hidden'); }

async function saveCompFromModal() {
  const coord = SV.parseCoordInput($('cm-coord').value);
  if (coord.error) { cmError('Tọa độ: ' + coord.error); return; }
  const id = $('cm-id').value, existing = id ? S.comps.find(c => c.id === id) : null;
  const date = $('cm-date').value;
  if (!SV.validDateStr(date)) { cmError('Chưa nhập ngày thông tin hợp lệ'); return; }
  if (date > SV.todayStr()) { cmError('Ngày thông tin không được ở tương lai'); return; }
  { // v6.1: kiểm tra cơ cấu đất và công trình trước khi lưu
    const land = parseFloat($('cm-land').value) || 0, agri = parseFloat($('cm-agri').value) || 0, ratio = $('cm-agri-ratio').value === '' ? SV.DEFAULT_AGRI_RATIO : parseFloat($('cm-agri-ratio').value);
    if (agri < 0 || agri > land) { cmError('DT đất không phải đất ở không được lớn hơn tổng diện tích đất'); return; }
    if (!(ratio >= 0 && ratio <= 100)) { cmError('Tỷ lệ quy đổi phải từ 0 đến 100%'); return; }
    if (!(SV.effectiveArea(land, agri, ratio) > 0)) { cmError('Diện tích quy đổi bằng 0 (toàn bộ là đất NN với tỷ lệ 0%) — không tính được đơn giá'); return; }
    if ($('cm-bstatus').value !== 'none' && !((parseFloat($('cm-barea').value) || 0) > 0 && (parseFloat($('cm-bcost').value) || 0) > 0)) { cmError('Đã chọn "Có công trình": hãy nhập DT sàn và đơn giá xây dựng (hoặc chọn Đất trống)'); return; }
  }
  const r = SV.sanitizeComp({
    id: id || ('ts-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)), area: $('cm-zone').value, ward: $('cm-ward').value, street: $('cm-street').value,
    landArea: $('cm-land').value, frontage: $('cm-front').value, roadWidth: $('cm-road').value, shape: $('cm-shape').value, legalStatus: $('cm-legal').value,
    agriArea: $('cm-agri').value, agriRatio: $('cm-agri-ratio').value === '' ? SV.DEFAULT_AGRI_RATIO : $('cm-agri-ratio').value, buildStatus: $('cm-bstatus').value,
    constructionArea: $('cm-barea').value, constructionUnitCost: $('cm-bcost').value, constructionQuality: $('cm-bqual').value === '' ? 100 : $('cm-bqual').value,
    askingPrice: $('cm-ask').value, negotiatedPrice: $('cm-neg').value, sourceType: $('cm-source').value, reliabilityScore: $('cm-rel').value, infoDate: date, sourceNote: $('cm-note').value,
    lat: coord.lat, lng: coord.lng,
    createdBy: existing ? existing.createdBy : myName(), createdByUid: existing ? existing.createdByUid : myUid(), createdAt: existing ? existing.createdAt : Date.now(), updatedAt: Date.now()
  });
  if (!r.ok) { cmError(r.errors.join('; ')); return; }
  const c = r.comp, pure = SV.calcPureUnit(c);
  if (!(pure > 0)) { cmError('Giá chào thấp hơn hoặc bằng giá trị công trình quy đổi — kiểm tra DT sàn / đơn giá xây dựng'); return; }
  if ((pure < 500000 || pure > 1.5e9) && !confirm(`Đơn giá đất thuần tính ra ${fmtVND(pure)} đ/m² — có vẻ bất thường (nhầm số 0, nhầm đơn vị?). Vẫn lưu?`)) return;
  if (hasCoords()) { const d = SV.haversineMeters(S.subLat, S.subLng, c.lat, c.lng); if (d > 50000 && !confirm(`TSSS cách tài sản đang định giá ${Math.round(d / 1000)} km. Tọa độ có đúng không? Vẫn lưu?`)) return; }
  if (!existing) {
    const dup = S.comps.find(x => normTxt(x.street) === normTxt(c.street) && Math.abs(x.landArea - c.landArea) <= Math.max(5, c.landArea * 0.05) && SV.haversineMeters(x.lat, x.lng, c.lat, c.lng) < 60 && x.sourceType !== SV.OLD_SOURCE);
    if (dup && confirm(`Đã có TSSS tương tự: ${dup.street}, ${dup.landArea} m², giá ${fmtShortTy(dup.askingPrice)} (${SV.fmtDateVN(dup.infoDate)}).\n\nOK = CẬP NHẬT giá & ngày của TSSS đó.\nHủy = thêm như TSSS mới.`)) {
      Object.assign(c, dup, { askingPrice: c.askingPrice, negotiatedPrice: c.negotiatedPrice, infoDate: c.infoDate, sourceNote: c.sourceNote || dup.sourceNote, updatedAt: Date.now() });
    }
  }
  try { await upsertComp(c); } catch (_) { return; }
  closeCompModal(); renderDatabaseList(); updateMapAndNearby(false); recalc(); showToast('Đã lưu TSSS');
}
async function upsertComp(c) {
  if (!S.cloud) { const i = S.comps.findIndex(x => x.id === c.id); if (i >= 0) S.comps[i] = c; else S.comps.unshift(c); }
  await writeRecord('comparables', c);
}
async function deleteComp(id) {
  const c = S.comps.find(x => x.id === id);
  if (!c || !canModify(c)) { showToast('Không có quyền xóa TSSS này'); return; }
  if (!confirm(`Xóa TSSS "${c.street}, ${c.landArea} m²" khỏi kho chung?`)) return;
  try { await deleteRecordCloud('comparables', id); } catch (_) { return; }
  if (!S.cloud) { S.comps = S.comps.filter(x => x.id !== id); persistLocal(); }
  S.picks = S.picks.map(p => (p === id ? null : p));
  renderDatabaseList(); updateMapAndNearby(false); recalc();
}
async function saveHazardRecord(h) { if (!S.cloud) { S.hazards.unshift(h); } await writeRecord('hazards', h); }
async function removeHazardRecord(id) { await deleteRecordCloud('hazards', id); if (!S.cloud) { S.hazards = S.hazards.filter(x => x.id !== id); persistLocal(); } }

// Bóc tách ảnh / tin rao → CHỈ điền sẵn vào form để chuyên viên kiểm tra, không tự lưu
async function handleFacebookScreenshot(ev) {
  const file = ev.target.files && ev.target.files[0]; if (!file) return;
  const btn = $('fb-img-btn'), old = btn.textContent; btn.textContent = 'Đang đọc...';
  try {
    const dataUrl = await resizeToDataUrl(file, 1600, 0.85);
    const raw = await callGemini([{ text: 'Đọc ảnh chụp màn hình bài đăng bán BĐS (Facebook/Zalo/website). CHỈ trả JSON: {"ward":string|null,"street":string|null,"landArea":number|null,"frontage":number|null,"roadWidth":number|null,"askingPrice":number|null}. askingPrice là số tiền ĐỒNG (4,2 tỷ = 4200000000). Trường nào không thấy rõ thì để null, KHÔNG đoán.' }, { inlineData: { mimeType: 'image/jpeg', data: dataUrl.split(',')[1] } }]);
    const p = extractJsonBlock(raw), notes = [];
    let ask = SV.num(p.askingPrice); if (ask != null && ask > 0 && ask < 1000) { ask *= 1e9; notes.push('Giá AI trả về nhỏ, đã hiểu là tỷ đồng'); }
    const f = { sourceType: 'Facebook/Zalo', ward: SV.cleanStr(p.ward, 80), street: SV.cleanStr(p.street, 120), landArea: SV.num(p.landArea), frontage: SV.num(p.frontage), roadWidth: SV.num(p.roadWidth), askingPrice: ask };
    const missing = ['street', 'landArea', 'askingPrice'].filter(k => !f[k]).map(k => ({ street: 'tên đường', landArea: 'diện tích', askingPrice: 'giá' }[k]));
    openCompModal(f, { banner: `<b>AI đọc từ ảnh — hãy đối chiếu với ảnh gốc.</b> ${missing.length ? 'Chưa đọc được: ' + esc(missing.join(', ')) + '. ' : ''}${esc(notes.join('; '))} Tọa độ và ngày thông tin phải do chuyên viên nhập.` });
  } catch (e) { showToast(e.message, 5000); } finally { btn.textContent = old; ev.target.value = ''; }
}
function listingPrefill(r, sourceType) {
  const f = Object.assign({ sourceType }, r.fields);
  const z = matchZoneFromText(f.ward || ''); if (z) f.area = z;
  return f;
}
function listingBanner(r, head) {
  const miss = ['landArea', 'askingPrice', 'frontage', 'roadWidth', 'street'].filter(k => r.fields[k] == null).map(k => ({ landArea: 'diện tích', askingPrice: 'giá', frontage: 'mặt tiền', roadWidth: 'đường rộng', street: 'tên đường' }[k]));
  return `<b>${head} — hãy kiểm tra từng ô với tin gốc.</b> ${miss.length ? 'Chưa đọc được: ' + esc(miss.join(', ')) + ' (để trống). ' : ''}${esc(r.notes.join('; '))} Tọa độ và ngày thông tin do chuyên viên nhập.`;
}
function parseListingText() {
  const txt = $('ai-listing-input').value.trim(); if (!txt) { showToast('Chưa dán nội dung tin rao'); return; }
  const r = SV.parseListingText(txt);
  if (!Object.keys(r.fields).some(k => ['landArea', 'frontage', 'roadWidth', 'askingPrice'].includes(k))) { showToast('Không bóc tách được thông số nào — hãy nhập tay', 4200); }
  openCompModal(listingPrefill(r, 'Web BĐS'), { banner: listingBanner(r, 'Bóc tách tự động từ tin rao') });
  $('ai-listing-input').value = '';
}
// Đọc ảnh chụp màn hình tin rao NGAY TRÊN MÁY (không gửi ảnh ra ngoài, không cần khóa AI)
async function handleListingShot(ev) {
  const file = ev.target.files && ev.target.files[0]; if (!file) return;
  const btn = $('fb-img-btn'), old = btn.textContent; btn.textContent = 'Đang đọc ảnh...';
  try {
    const { text } = await SVOCR.ocrTextFile(file, pr => { if (pr && pr.status === 'recognizing text') btn.textContent = `Đang đọc ${Math.round((pr.progress || 0) * 100)}%`; });
    const r = SV.parseListingText(text);
    if (!text.trim()) { showToast('Không đọc được chữ trong ảnh — thử ảnh rõ hơn hoặc dán chữ tin rao', 5000); return; }
    openCompModal(listingPrefill(r, 'Facebook/Zalo'), { banner: listingBanner(r, 'Đọc chữ từ ảnh chụp (OCR trên máy)') });
  } catch (e) { showToast('Không đọc được ảnh: ' + e.message, 5000); } finally { btn.textContent = old; ev.target.value = ''; }
}

function renderLearnedNeg() {
  const { med, counts } = learnedNeg(), ks = Object.keys(counts);
  $('learned-neg-box').innerHTML = ks.length
    ? '<b>Chiết khấu thương lượng tự học (từ TSSS có cả giá chào và giá thương lượng):</b><br/>' + ks.map(k => `• ${esc(k)}: ${med[k] != null ? 'trung vị <b>' + med[k].toFixed(1) + '%</b>' : 'chưa đủ mẫu để dùng'} (${counts[k]} mẫu${med[k] != null ? '' : ', cần ≥3'})`).join('<br/>')
    : 'Chưa đủ dữ liệu giao dịch để tính chiết khấu thương lượng.';
}

// ============================ HỒ SƠ ĐÃ LƯU ============================
function snapshotForm() {
  const form = {}; FORM_IDS.forEach(id => { form[id] = $(id).value; });
  return { form, lat: S.subLat, lng: S.subLng, manualMode: S.manualMode, fwSeg: $('fw-segment').value, picks: S.picks.slice(), adjs: JSON.parse(JSON.stringify(S.adjs)), adjConfirmed: S.adjConfirmed.slice(), negBasis: S.negBasis.slice(), comment: S.comment };
}
function restoreSnapshot(sn) {
  resetFormFields(); S.osm = { key: '', ok: null, items: [], at: 0 }; $('risk-field-confirm').checked = false; S.photos = []; renderPhotoGallery();
  Object.keys(sn.form || {}).forEach(id => { if (FORM_IDS.includes(id)) $(id).value = sn.form[id]; });
  // Hồ sơ lưu trước v6.1 chưa có trạng thái công trình: có DT sàn → coi như đã lên sổ (giữ nguyên kết quả cũ)
  if (!(sn.form && 'sub-build-status' in sn.form)) $('sub-build-status').value = (parseFloat((sn.form || {})['sub-build-area']) || 0) > 0 ? 'registered' : 'none';
  S.subLat = SV.num(sn.lat); S.subLng = SV.num(sn.lng); $('sub-coord-input').value = hasCoords() ? `${S.subLat}, ${S.subLng}` : '';
  S.picks = (sn.picks || [null, null, null]).map(id => (id && S.comps.some(c => c.id === id) ? id : null));
  S.adjs = [0, 1, 2].map(i => Object.assign(SV.defaultAdj(), (sn.adjs || [])[i] || {})); S.adjConfirmed = [0, 1, 2].map(i => !!(sn.adjConfirmed || [])[i] && !!S.picks[i]);
  S.negBasis = (sn.negBasis || ['', '', '']).slice(0, 3); S.comment = String(sn.comment || ''); $('report-comment').value = S.comment;
  setManualMode(['auto', 'framework', 'compare'].includes(sn.manualMode) ? sn.manualMode : 'auto', true);
  populateFrameworkDropdown(); if (sn.fwSeg && [...$('fw-segment').options].some(o => o.value === sn.fwSeg)) $('fw-segment').value = sn.fwSeg;
  updateMapAndNearby(true); recalc();
}
async function saveCurrentValuation(asNew) {
  const L = S.last;
  if (!(L.grandTotal > 0)) { showToast('Chưa có kết quả định giá để lưu'); return; }
  if (!canWrite()) { showToast('Tài khoản không có quyền lưu hồ sơ'); return; }
  const s = L.sub, title = s.title || `${s.street}, ${s.areaZone}`;
  // v5.4: đang mở lại một hồ sơ đã lưu -> CẬP NHẬT chính hồ sơ đó (trừ khi người dùng chọn "Lưu mới" hoặc không đủ quyền sửa)
  const prev = !asNew && S.editingId ? S.history.find(h => h.id === S.editingId) : null;
  const updating = !!(prev && canModify(prev));
  if (!updating && !asNew && S.editingId) showToast('Bạn không có quyền sửa hồ sơ gốc — lưu thành hồ sơ mới');
  if (!updating && S.history.some(h => h.title === title && h.street === s.street && Math.round(h.total) === Math.round(L.grandTotal)) && !confirm('Đã có hồ sơ cùng tên, đường và giá trị. Lưu thêm bản mới?')) return;
  const stamp = updating ? String(prev.id).replace(/^hs-/, '') : Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const now = Date.now();
  const v = SV.sanitizeValuation(Object.assign({ id: 'hs-' + stamp, title, area: s.areaZone, street: s.street, mode: L.mode, conf: L.conf.level, total: L.grandTotal, unit: L.unit, date: new Date().toLocaleString('vi-VN'), by: myName(), createdByUid: myUid(), createdAt: now, snapshot: snapshotForm() },
    updating ? { by: prev.by, createdByUid: prev.createdByUid, createdAt: prev.createdAt, rev: (prev.rev || 1) + 1, updatedAt: now, updatedBy: myName() } : { rev: 1 }));
  const prevOld = updating ? S.comps.find(c => c.id === 'old-' + stamp) : null;
  try {
    if (!S.cloud) { if (updating) { const i = S.history.findIndex(h => h.id === v.id); if (i >= 0) S.history[i] = v; else S.history.unshift(v); } else S.history.unshift(v); }
    await writeRecord('valuations', v);
    if (hasCoords() && s.areaZone) {
      const old = SV.sanitizeComp({ id: 'old-' + stamp, area: s.areaZone, ward: s.ward, street: s.street || '(chưa nhập đường)', landArea: s.effectiveArea, agriArea: 0, agriRatio: 30, buildStatus: s.buildStatus === 'registered' && s.buildArea > 0 ? 'registered' : 'none', frontage: s.frontage, roadWidth: s.roadWidth, shape: s.shape, legalStatus: s.legalStatus, constructionArea: s.buildArea, constructionQuality: s.buildQual, constructionUnitCost: s.buildCost, askingPrice: L.grandTotal, negotiatedPrice: null, sourceType: SV.OLD_SOURCE, reliabilityScore: 3, infoDate: SV.todayStr(), sourceNote: 'Hồ sơ thẩm định: ' + title, lat: s.lat, lng: s.lng, createdBy: (prev && prev.by) || myName(), createdByUid: (prev && prev.createdByUid) || myUid(), createdAt: (prevOld && prevOld.createdAt) || Date.now(), updatedAt: Date.now() });
      if (old.ok) await upsertComp(old.comp);
    }
  } catch (_) { return; }
  S.editingId = v.id; renderEditingBanner();
  renderHistoryList(); renderDatabaseList(); updateMapAndNearby(false);
  showToast((updating ? `Đã CẬP NHẬT hồ sơ (lần ${v.rev})` : 'Đã lưu hồ sơ mới') + (hasCoords() ? ' và thẻ HS cũ trên bản đồ' : ' (chưa có tọa độ nên không gắn thẻ bản đồ)'));
}
function renderEditingBanner() {
  const el = $('editing-banner'), nb = $('save-new-btn'); if (!el) return;
  const h = S.editingId ? S.history.find(x => x.id === S.editingId) : null;
  if (!h) { el.classList.add('hidden'); if (nb) nb.classList.add('hidden'); return; }
  const can = canModify(h);
  el.classList.remove('hidden');
  el.innerHTML = `<b>Đang ${can ? 'cập nhật' : 'xem'} hồ sơ:</b> ${esc(h.title)} <span class="opacity-80">· lần ${h.rev || 1}${h.updatedBy ? ' · sửa bởi ' + esc(h.updatedBy) : ''}</span>${can ? '' : ' <b>(bạn không có quyền sửa — Lưu sẽ tạo hồ sơ mới)</b>'}`;
  if (nb) nb.classList.remove('hidden');
}
function renderHistoryList() {
  $('history-list').innerHTML = S.history.length ? S.history.map(h => `<div class="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5">
    <div class="flex flex-wrap items-start justify-between gap-2"><div class="min-w-0"><div class="font-bold text-xs break-words">${esc(h.title)}</div>
    <div class="text-[11px] text-slate-500 mt-0.5">${esc(h.street)}, ${esc(h.area)} · ${h.mode === 'framework' ? 'Khung NAB' : 'So sánh'} · Tin cậy ${esc(h.conf)} · ${esc(h.date)}${h.by ? ' · ' + esc(h.by) : ''}${h.rev > 1 ? ' · đã cập nhật ' + (h.rev - 1) + ' lần' : ''}</div></div>
    <span class="tnum font-bold text-sm text-brand-600 dark:text-blue-400">${esc(fmtVND(h.total))} đ</span></div>
    <div class="flex gap-1.5">${h.snapshot ? `<button data-id="${esc(h.id)}" onclick="openHistory(this.dataset.id)" class="h-8 px-3 rounded-xl bg-brand-600 text-white text-xs font-semibold">Mở lại</button>` : ''}
    ${canModify(h) ? `<button data-id="${esc(h.id)}" onclick="deleteValuation(this.dataset.id)" class="h-8 px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold">Xóa</button>` : ''}</div></div>`).join('')
    : '<div class="text-xs text-slate-400 p-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">Chưa có hồ sơ nào được lưu.</div>';
  renderEditingBanner();
}
function openHistory(id) {
  const h = S.history.find(x => x.id === id); if (!h || !h.snapshot) return;
  if (S.last.grandTotal > 0 && !confirm('Mở lại hồ sơ sẽ thay thế dữ liệu đang nhập trên màn hình. Tiếp tục?')) return;
  restoreSnapshot(h.snapshot); S.editingId = h.id; renderEditingBanner(); switchTab('valuation'); showToast(canModify(h) ? 'Đã mở lại hồ sơ — bấm Lưu sẽ CẬP NHẬT hồ sơ này. Ảnh hiện trạng và xác nhận thực địa cần làm lại' : 'Đã mở lại hồ sơ (chỉ xem) — Lưu sẽ tạo hồ sơ mới');
}
async function deleteValuation(id) {
  const h = S.history.find(x => x.id === id); if (!h || !canModify(h)) { showToast('Không có quyền xóa hồ sơ này'); return; }
  if (!confirm(`Xóa hồ sơ "${h.title}"? (thẻ HS cũ trên bản đồ cũng bị xóa)`)) return;
  const oldId = 'old-' + id.replace(/^hs-/, '');
  try { await deleteRecordCloud('valuations', id); if (S.comps.some(c => c.id === oldId)) { const oc = S.comps.find(c => c.id === oldId); if (canModify(oc)) await deleteRecordCloud('comparables', oldId); } } catch (_) { return; }
  if (!S.cloud) { S.history = S.history.filter(x => x.id !== id); S.comps = S.comps.filter(c => c.id !== oldId); persistLocal(); }
  if (S.editingId === id) S.editingId = null;
  renderHistoryList(); renderDatabaseList(); updateMapAndNearby(false);
}

// ============================ KHUNG GIÁ NAB: XEM / NẠP ============================
let fwActiveRegion = 'Tam Kỳ', fwActiveWard = 'ALL';
function setFwRegion(region) {
  fwActiveRegion = region; fwActiveWard = 'ALL';
  const isTK = region === 'Tam Kỳ';
  $('fw-reg-tk').className = isTK ? 'py-2 px-3 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm flex items-center justify-center gap-1.5 transition' : 'py-2 px-3 rounded-lg text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5 transition';
  $('fw-reg-ha').className = !isTK ? 'py-2 px-3 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm flex items-center justify-center gap-1.5 transition' : 'py-2 px-3 rounded-lg text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5 transition';
  renderFrameworkPreview();
}
function setFwWard(ward) { fwActiveWard = ward; renderFrameworkPreview(); }
function clearFwSearch() { $('fw-search-input').value = ''; renderFrameworkPreview(); }
function applyFwItemToValuation(id) {
  const row = S.fw.find(r => r.id === id); if (!row) return;
  const zoneSel = $('sub-area-zone'), wardVal = row.ward || row.area;
  if ([...zoneSel.options].some(o => o.value === wardVal)) zoneSel.value = wardVal;
  $('sub-ward').value = wardVal; $('sub-street').value = row.street.replace(/^Đường\s+/i, '');
  setManualMode('auto', true); populateFrameworkDropdown();
  const segSel = $('fw-segment'); if ([...segSel.options].some(o => o.value === row.id)) segSel.value = row.id;
  updateMapAndNearby(false); recalc(); switchTab('valuation'); showToast(`Đã chọn: ${row.street} (${wardVal}) — nhớ đặt tọa độ tài sản`);
}
function renderFrameworkPreview() {
  const tkRows = S.fw.filter(r => normTxt(r.area).includes('tam ky')), haRows = S.fw.filter(r => normTxt(r.area).includes('hoi an'));
  $('fw-count-badge').textContent = `${S.fw.length} đoạn`; $('fw-reg-tk-cnt').textContent = tkRows.length; $('fw-reg-ha-cnt').textContent = haRows.length;
  const regionRows = fwActiveRegion === 'Hội An' ? haRows : tkRows, wards = [...new Set(regionRows.map(r => r.ward).filter(Boolean))];
  if (fwActiveWard !== 'ALL' && !wards.includes(fwActiveWard)) fwActiveWard = 'ALL';
  const pill = (active, ward, label) => `<button data-ward="${esc(ward)}" onclick="setFwWard(this.dataset.ward)" class="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${active ? (ward === 'ALL' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white' : 'bg-emerald-600 text-white border-emerald-600') : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}">${esc(label)}</button>`;
  $('fw-ward-pills').innerHTML = pill(fwActiveWard === 'ALL', 'ALL', `Tất cả (${regionRows.length})`) + wards.map(w => pill(fwActiveWard === w, w, `${w.replace(/^Phường\s+/i, 'P. ')} (${regionRows.filter(r => r.ward === w).length})`)).join('');
  const rawQ = $('fw-search-input').value || ''; $('fw-search-clear').classList.toggle('hidden', !rawQ.trim());
  const q = normTxt(rawQ);
  const filtered = regionRows.filter(r => (fwActiveWard === 'ALL' || r.ward === fwActiveWard) && (!q || normTxt(`${r.ward} ${r.street} ${r.segment}`).includes(q)));
  $('fw-filter-stat').textContent = `Tìm thấy ${filtered.length} / ${regionRows.length} đoạn (${fwActiveRegion})`;
  const listEl = $('fw-table-preview');
  if (!S.fw.length) { listEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">Chưa có Khung giá NAB. ${isAdmin() ? 'Bấm "Import Excel / JSON" để nạp.' : 'Nhờ Admin nạp Khung giá.'}</div>`; return; }
  if (!filtered.length) { listEl.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">Không tìm thấy tuyến đường phù hợp với "${esc(rawQ)}".</div>`; return; }
  listEl.innerHTML = filtered.slice(0, 120).map(r => `<div class="p-2.5 flex items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"><div class="min-w-0 flex-1">
    <div class="flex items-center gap-1.5 flex-wrap"><span class="font-bold text-slate-900 dark:text-white">${esc(r.street)}</span><span class="text-[10px] font-semibold px-1.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">${esc((r.ward || r.area).replace(/^Phường\s+/i, 'P. '))}</span></div>
    <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">${esc(r.segment)}</div>
    <div class="text-[10px] text-slate-400 mt-0.5 tnum">UBND: ${r.ubndPrice ? esc(fmtShortTr(r.ubndPrice)) : '—'} · Hiện hành: ${r.oldNabPrice ? esc(fmtShortTr(r.oldNabPrice)) : '—'}</div></div>
    <div class="text-right shrink-0 flex flex-col items-end gap-1"><span class="tnum font-bold text-emerald-600 dark:text-emerald-400 text-xs">${esc(fmtShortTr(r.unitPrice))}/m²</span>
    <button data-id="${esc(r.id)}" onclick="applyFwItemToValuation(this.dataset.id)" class="px-2 py-0.5 rounded-lg bg-brand-50 dark:bg-brand-500/20 text-brand-600 dark:text-blue-300 border border-brand-100 dark:border-blue-400/20 text-[10px] font-bold hover:bg-brand-600 hover:text-white transition">Định giá ›</button></div></div>`).join('')
    + (filtered.length > 120 ? `<div class="p-2.5 text-center text-[11px] text-slate-400">Đang hiển thị 120 / ${filtered.length} kết quả — gõ thêm tên đường để lọc</div>` : '');
}

// Đọc sheet KGĐC từ Excel (hàm thuần, có thể kiểm thử)
function parseFrameworkAoa(aoa) {
  const rows = []; let curWard = '', scaled = 0;
  const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const toVnd = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^\d.]/g, '')); if (!n || n <= 0) return 0; if (n < 1000000) { scaled++; return Math.round(n * 1000); } return Math.round(n); };
  for (let i = 5; i < aoa.length; i++) {
    const row = aoa[i] || [], c0 = clean(row[0]), c1 = clean(row[1]), c2 = clean(row[2]), c3 = clean(row[3]);
    if (/kinh nho dvkd|y kien cua dvkd/i.test(normTxt(c0))) break;
    if (/^[A-Z]$/.test(c0) && c1) { curWard = c1.replace(/^PHƯỜNG\s+/i, 'Phường '); continue; }
    const p2026 = toVnd(row[6]);
    if (c1 && p2026 > 0) {
      const seg = (c2 && c3) ? `Từ ${c2} đến ${c3}` : (c2 || (c3 ? `Đến ${c3}` : 'Toàn tuyến'));
      rows.push({ id: `imp-${i}`, area: normTxt(curWard).includes('hoi an') ? 'Hội An' : 'Tam Kỳ', ward: curWard || 'Tam Kỳ', street: c1, segment: seg, ubndPrice: toVnd(row[4]), oldNabPrice: toVnd(row[5]), unitPrice: p2026 });
    }
  }
  return { rows, scaled };
}
async function commitFramework(list, mode, summary) {
  if (!isAdmin()) { showToast('Chỉ Admin được nạp Khung giá'); return; }
  const seen = new Set(), clean = [];
  list.forEach(r => { let id = r.id, n = 1; while (seen.has(id)) id = `${r.id}_${++n}`; seen.add(id); clean.push(Object.assign({}, r, { id })); });
  if (!confirm(`${summary}\n\nXác nhận ${mode === 'replace' ? 'THAY THẾ toàn bộ' : 'CẬP NHẬT'} Khung giá NAB${S.cloud ? ' trên Cloud (cả phòng sẽ thấy)' : ' trên máy này'}?`)) return;
  if (S.cloud) {
    const obj = {}; clean.forEach(r => { obj[r.id] = r; });
    try { await FB.db.ref('smartval_prod/framework').set(obj); } catch (e) { showToast('Lỗi ghi Khung giá lên Cloud: ' + fbErr(e), 6000); return; }
  } else { S.fw = clean; persistLocal(); }
  populateFrameworkDropdown(); renderFrameworkPreview(); recalc(); showToast(`Đã nạp ${clean.length} đoạn đường`);
}
function handleImportFrameworkExcel(ev) {
  const file = ev.target.files && ev.target.files[0]; ev.target.value = '';
  if (!file) return;
  if (!isAdmin()) { showToast('Chỉ Admin được nạp Khung giá'); return; }
  if (file.size > 8 * 1024 * 1024) { showToast('File quá lớn (>8 MB)'); return; }
  const stats = rows => { const tk = rows.filter(r => r.area === 'Tam Kỳ').length, ha = rows.filter(r => r.area === 'Hội An').length, wards = new Set(rows.map(r => r.ward)).size; const dup = rows.length - new Set(rows.map(r => `${r.ward}|${r.street}|${r.segment}|${r.ubndPrice}`)).size; return `${rows.length} đoạn (Tam Kỳ ${tk}, Hội An ${ha}), ${wards} phường${dup ? `, ${dup} dòng trùng hệt` : ''}`; };
  if (file.name.toLowerCase().endsWith('.json')) {
    const jr = new FileReader();
    jr.onload = e => {
      try {
        const arr = JSON.parse(e.target.result); if (!Array.isArray(arr) || !arr.length) throw new Error('File JSON không phải danh sách');
        const rows = arr.map(SV.sanitizeFrameworkRow).filter(Boolean), bad = arr.length - rows.length;
        if (!rows.length) throw new Error('Không có dòng hợp lệ');
        commitFramework(rows, 'replace', `File JSON: ${stats(rows)}${bad ? `; BỎ QUA ${bad} dòng không hợp lệ` : ''}.\nKhung giá hiện có: ${S.fw.length} đoạn.`);
      } catch (err) { showToast('Lỗi đọc JSON: ' + err.message, 5000); }
    };
    jr.readAsText(file, 'utf-8'); return;
  }
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const sheet = wb.SheetNames.find(n => normTxt(n) === 'kgdc') || wb.SheetNames[0];
      const { rows: raw, scaled } = parseFrameworkAoa(XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '' }));
      const rows = raw.map(SV.sanitizeFrameworkRow).filter(Boolean);
      if (!rows.length) { showToast('Không đọc được dữ liệu trong sheet ' + sheet, 5000); return; }
      const newWards = new Set(rows.map(x => normTxt(x.ward))), merged = S.fw.filter(x => !newWards.has(normTxt(x.ward))).concat(rows);
      commitFramework(merged, 'merge', `Sheet "${sheet}": ${stats(rows)}.${scaled ? `\n${scaled} giá trị <1.000.000 được hiểu là NGHÌN ĐỒNG và nhân 1.000 — kiểm tra lại đơn vị.` : ''}\nChỉ thay các phường có trong file; các phường khác giữ nguyên.`);
    } catch (err) { showToast('Lỗi đọc Excel: ' + err.message, 5000); }
  };
  reader.readAsArrayBuffer(file);
}


// ============================ v5.4: TỰ ĐĂNG XUẤT KHI KHÔNG THAO TÁC (máy ngân hàng dùng chung) ============================
const IDLE_LIMIT_MS = 30 * 60 * 1000, IDLE_WARN_MS = 25 * 60 * 1000;
let idleLast = Date.now(), idleTimer = null, idleWarned = false, idleBound = false;
function idleTouch() { idleLast = Date.now(); idleWarned = false; }
function startIdleWatch() {
  if (!S.cloud || !FB.auth) return;
  idleTouch();
  if (!idleBound) { ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(ev => window.addEventListener(ev, idleTouch, { passive: true })); idleBound = true; }
  if (idleTimer) clearInterval(idleTimer);
  idleTimer = setInterval(idleCheck, 20000);
}
async function idleCheck() {
  const idle = Date.now() - idleLast;
  if (idle >= IDLE_LIMIT_MS) { stopIdleWatch(); showToast('Đã tự đăng xuất do 30 phút không thao tác', 6000); try { await FB.auth.signOut(); } catch (_) { /* ignore */ } }
  else if (idle >= IDLE_WARN_MS && !idleWarned) { idleWarned = true; showToast('Sắp tự đăng xuất sau 5 phút nếu không thao tác — hãy LƯU HỒ SƠ', 8000); }
}
function stopIdleWatch() { if (idleTimer) { clearInterval(idleTimer); idleTimer = null; } }

// ============================ v5.4: XUẤT SAO LƯU TOÀN BỘ DỮ LIỆU ============================
function buildBackupObject() {
  return { app: 'SmartVal Pro', backupVersion: 1, exportedAt: new Date().toISOString(), exportedBy: S.user ? S.user.email : 'local', mode: S.cloud ? 'cloud' : 'local',
    counts: { framework: S.fw.length, comparables: S.comps.length, valuations: S.history.length, hazards: S.hazards.length },
    framework: S.fw, comparables: S.comps, valuations: S.history, hazards: S.hazards }; // KHÔNG gồm Gemini key / cấu hình
}
function exportBackup() {
  if (S.cloud && !isAdmin()) { showToast('Chỉ Admin được xuất sao lưu'); return; }
  const o = buildBackupObject(), name = `SmartVal-sao-luu-${new Date().toISOString().slice(0, 10)}.json`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  showToast(`Đã xuất sao lưu: ${o.counts.framework} khung giá · ${o.counts.comparables} TSSS · ${o.counts.valuations} hồ sơ — file chứa dữ liệu nội bộ NAB, cất giữ cẩn thận`, 7000);
}
