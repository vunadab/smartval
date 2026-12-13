/**
 * SmartVal Pro v5.2 — BÁO CÁO (4/4): Tờ trình + Phụ lục 1/2/3, checklist trước khi in, Word, Zalo
 * Mọi dữ liệu đưa vào HTML đều qua esc(). Bản in chỉ vẽ lại khi vào tab hoặc khi bấm "Tạo lại".
 */
'use strict';

function cfgOrg() { return ($('cfg-org').value || '').trim() || 'NGÂN HÀNG TMCP NAM Á — CN QUẢNG NAM'; }
function cfgAppraiser() { return ($('cfg-appraiser').value || '').trim(); }
function onCommentInput() { S.comment = $('report-comment').value; S.dataVersion++; S.reportDirty = false; }

// ============================ CHECKLIST TRƯỚC KHI IN ============================
function buildChecklist() {
  const L = S.last, sub = L.sub || getSubject(), items = [];
  const add = (level, text) => items.push({ level, text }); // ok | warn | bad
  const ready = L.grandTotal > 0;
  add(ready ? 'ok' : 'bad', ready ? 'Đã có kết quả định giá' : 'Chưa có kết quả định giá (chưa đủ dữ liệu)');
  add(sub.street ? 'ok' : 'warn', sub.street ? 'Đã nhập tên đường' : 'Chưa nhập tên đường');
  add(hasCoords() ? 'ok' : 'bad', hasCoords() ? 'Đã có tọa độ tài sản' : 'Chưa có tọa độ tài sản');
  if (L.mode === 'compare') {
    const n = L.cmp ? L.cmp.validPicks : 0;
    add(n >= SV.MIN_PICKS ? 'ok' : 'bad', `Số TSSS hợp lệ: ${n}/${SV.MIN_PICKS}`);
    const unconf = S.picks.map((id, i) => (id && !S.adjConfirmed[i] ? i + 1 : 0)).filter(Boolean);
    add(unconf.length ? 'bad' : 'ok', unconf.length ? `TSSS ${unconf.join(', ')} chưa xác nhận tỷ lệ điều chỉnh` : 'Đã xác nhận điều chỉnh của từng TSSS');
  }
  const r = riskSummary();
  if (r.state === 'red') add('bad', 'Có điểm kiêng kỵ VI PHẠM khoảng cách tối thiểu');
  else if (r.state === 'amber') add('warn', 'Có điểm kiêng kỵ sát ngưỡng — cần đo thực tế');
  else add(r.state === 'none' ? 'ok' : 'warn', r.state === 'none' ? 'Đã quét OSM và kho nội bộ: chưa phát hiện điểm kiêng kỵ' : 'Chưa quét OSM / chưa có dữ liệu kiêng kỵ');
  const fieldOk = $('risk-field-confirm').checked;
  add(fieldOk ? 'ok' : 'bad', fieldOk ? 'Chuyên viên đã xác nhận kiểm tra thực địa mồ mả / kiêng kỵ' : 'Chưa xác nhận kiểm tra thực địa kiêng kỵ');
  add(S.photos.length ? 'ok' : 'warn', S.photos.length ? `Có ${S.photos.length} ảnh hiện trạng` : 'Chưa có ảnh hiện trạng (Phụ lục 3)');
  add(cfgAppraiser() ? 'ok' : 'warn', cfgAppraiser() ? 'Đã nhập tên người thẩm định' : 'Chưa nhập tên người thẩm định (tab Cấu hình)');
  add(($('report-comment').value || '').trim() ? 'ok' : 'warn', ($('report-comment').value || '').trim() ? 'Đã có nhận xét của chuyên viên' : 'Chưa có nhận xét của chuyên viên');
  (L.warnings || []).forEach(w => add('warn', w));
  return { items, blocking: items.filter(i => i.level === 'bad') };
}
function renderChecklist() {
  const el = $('report-checklist'); if (!el) return;
  const { items, blocking } = buildChecklist();
  const cls = { ok: 'chk-ok', warn: 'chk-warn', bad: 'chk-bad' }, ico = { ok: '✓', warn: '!', bad: '✕' };
  const stale = S.renderedVersion !== S.dataVersion ? '<div class="chk-warn">! Dữ liệu đã thay đổi sau lần tạo bản in — bấm "Tạo lại từ dữ liệu".</div>' : '';
  el.innerHTML = `<div class="font-semibold mb-1">${blocking.length ? `Còn ${blocking.length} mục chặn cần xử lý trước khi in` : 'Đủ điều kiện in'}</div>` + stale
    + items.map(i => `<div class="${cls[i.level]}"><b>${ico[i.level]}</b> ${esc(i.text)}</div>`).join('');
}

// ============================ DỰNG BẢN IN ============================
const money = n => `${esc(SV.fmtVND(n))} đồng`;
function td(v, cls) { return `<td${cls ? ` class="${cls}"` : ''}>${v}</td>`; }
function buildReportHtml() {
  const L = S.last, sub = L.sub || getSubject(), today = new Date(), ready = L.grandTotal > 0;
  const dateLine = `Quảng Nam, ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;
  const comment = esc(S.comment || $('report-comment').value || '').replace(/\n/g, '<br>');
  const r = riskSummary();
  const riskTxt = { red: 'CÓ điểm vi phạm khoảng cách tối thiểu — xem Phụ lục 3.', amber: 'Có điểm sát ngưỡng khoảng cách — cần đo thực tế.', none: 'Chưa phát hiện điểm kiêng kỵ trong dữ liệu OpenStreetMap và kho nội bộ (100 m).', unknown: 'Chưa rà soát đầy đủ bằng dữ liệu bản đồ.', nocoord: 'Chưa có tọa độ nên chưa rà soát.' }[r.state];
  const field = $('risk-field-confirm').checked ? 'Chuyên viên xác nhận ĐÃ kiểm tra thực địa.' : 'Chưa có xác nhận kiểm tra thực địa.';
  const method = L.mode === 'framework' ? 'Khung giá đất NAB' : 'So sánh trực tiếp (3 tài sản so sánh trong bán kính 2 km)';

  const head = `<div class="c"><b>${esc(cfgOrg())}</b><br><b>TỜ TRÌNH KẾT QUẢ ĐỊNH GIÁ TÀI SẢN BẢO ĐẢM</b><br><span class="note">${esc(dateLine)}</span></div>`;
  const p1 = `<div class="pg">${head}
    <p class="sec">I. THÔNG TIN TÀI SẢN</p>
    <table class="rt"><tbody>
      <tr>${td('Tài sản')}${td(esc(sub.title || '—'))}</tr>
      <tr>${td('Địa chỉ')}${td(esc([sub.street, sub.ward || sub.areaZone].filter(Boolean).join(', ') || '—'))}</tr>
      <tr>${td('Tờ / Thửa')}${td(`${esc(sub.soTo || '—')} / ${esc(sub.soThua || '—')}`)}</tr>
      <tr>${td('Diện tích đất')}${td(`${esc(sub.landArea)} m² (đất nông nghiệp ${esc(sub.agriArea)} m², tính ${esc(sub.agriRatio)}%) → diện tích tính giá ${esc(sub.effectiveArea.toFixed(1))} m²`)}</tr>
      <tr>${td('Mặt tiền / Đường rộng')}${td(`${esc(sub.frontage)} m / ${esc(sub.roadWidth)} m`)}</tr>
      <tr>${td('Hình dáng / Pháp lý')}${td(`${esc(sub.shape)} / ${esc(sub.legalStatus)}`)}</tr>
      <tr>${td('Công trình')}${td(sub.buildStatus === 'registered' && sub.buildArea > 0 ? `${esc(sub.structure || 'Công trình')} — đã hoàn công, đã lên sổ; ${esc(sub.buildArea)} m², đơn giá ${esc(SV.fmtVND(sub.buildCost))} đ/m², chất lượng còn lại ${esc(sub.buildQual)}%` : (sub.buildStatus === 'unregistered' ? 'Có công trình chưa hoàn công / chưa lên sổ — không tính giá trị công trình, chỉ định giá quyền sử dụng đất' : 'Đất trống'))}</tr>
    </tbody></table>
    <p class="sec">II. PHƯƠNG PHÁP VÀ KẾT QUẢ</p>
    <table class="rt"><tbody>
      <tr>${td('Phương pháp')}${td(esc(method))}</tr>
      <tr>${td('Đơn giá đất áp dụng')}${td(ready ? `<b>${esc(SV.fmtVND(L.unit))} đ/m²</b>` : '—')}</tr>
      <tr>${td('Giá trị quyền sử dụng đất')}${td(ready ? money(L.landTotal) : '—')}</tr>
      <tr>${td('Giá trị công trình trên đất')}${td(money(sub.buildValue))}</tr>
      <tr>${td('<b>TỔNG GIÁ TRỊ TÀI SẢN</b>')}${td(ready ? `<b>${money(L.grandTotal)}</b><br><i>Bằng chữ: ${esc(SV.moneyToWords(L.grandTotal))}</i>` : '<b>Chưa đủ dữ liệu</b>')}</tr>
      <tr>${td(`Mức cho vay tối đa (LTV ${esc(sub.ltv)}%)`)}${td(ready ? money(L.maxLoan) : '—')}</tr>
      <tr>${td('Mức độ tin cậy')}${td(`${esc(L.conf.level)} — ${esc(L.conf.reason)}`)}</tr>
    </tbody></table>
    <p class="sec">III. RÀ SOÁT YẾU TỐ KIÊNG KỴ</p>
    <p>${esc(riskTxt)} ${esc(field)}</p>
    <p class="sec">IV. NHẬN XÉT CỦA CHUYÊN VIÊN</p>
    <p>${comment || '<i>(chưa có nhận xét)</i>'}</p>
    ${(L.warnings || []).length ? `<p class="sec">Lưu ý hệ thống</p><ul>${L.warnings.map(w => `<li class="note">${esc(w)}</li>`).join('')}</ul>` : ''}
    <div class="sign"><div><b>Người thẩm định</b><br><br><br><br>${esc(cfgAppraiser() || '..............................')}</div><div><b>Kiểm soát</b><br><br><br><br>..............................</div><div><b>Trưởng phòng KHCN</b><br><br><br><br>..............................</div></div></div>`;

  // Phụ lục 1
  let p2 = `<div class="pg"><div class="c"><b>PHỤ LỤC 1 — XÁC ĐỊNH GIÁ TRỊ</b></div>`;
  if (L.mode === 'framework' && L.fwRow && L.fw) {
    p2 += `<table class="rt"><tbody>
      <tr>${td('Đoạn đường (Khung giá NAB)')}${td(`${esc(L.fwRow.street)} — ${esc(L.fwRow.segment)} (${esc(L.fwRow.ward || L.fwRow.area)})`)}</tr>
      <tr>${td('Giá UBND / Giá hiện hành / Giá Khung NAB 2026')}${td(`${esc(SV.fmtVND(L.fwRow.ubndPrice))} / ${esc(SV.fmtVND(L.fwRow.oldNabPrice))} / <b>${esc(SV.fmtVND(L.fwRow.unitPrice))}</b> đ/m²`)}</tr>
      <tr>${td('Vị trí áp dụng')}${td(esc(L.fw.reportNote || L.fw.formulaShort))}</tr>
      <tr>${td('Hệ số')}${td(esc(L.fw.formulaDetail))}</tr>
      <tr>${td('Đơn giá áp dụng (làm tròn 100.000 đ)')}${td(`<b>${esc(SV.fmtVND(L.unit))} đ/m²</b>`)}</tr>
      <tr>${td('Đối chiếu thị trường 2 km')}${td(L.marketMedian ? `Trung vị ${esc(SV.fmtVND(L.marketMedian))} đ/m² (${esc(L.marketN)} TSSS), chênh ${esc(L.marketDiffPct != null ? SV.fmtPct(L.marketDiffPct) : '—')}` : 'Chưa có TSSS thị trường để đối chiếu')}</tr>
    </tbody></table>`;
  } else if (L.mode === 'compare' && L.cmp && L.cmp.items.length) {
    const keys = SV.ADJ_KEYS;
    p2 += `<p class="note">Đơn giá đất thuần (quy về đất ở) = (Giá chào − giá trị công trình) / diện tích quy đổi, trong đó diện tích quy đổi = đất ở + đất nông nghiệp × tỷ lệ quy đổi; đất trống không trừ công trình. Điều chỉnh cộng số học các yếu tố; mỗi yếu tố ±${SV.ADJ_LIMIT}%.</p>
    <table class="rt tbl"><thead><tr><th>Chỉ tiêu</th>${L.cmp.items.map(it => `<th>TSSS ${it.idx + 1}</th>`).join('')}</tr></thead><tbody>
      <tr>${td('Vị trí')}${L.cmp.items.map(it => td(esc(`${it.comp.street}, ${it.comp.ward || it.comp.area}`))).join('')}</tr>
      <tr>${td('Nguồn / Ngày')}${L.cmp.items.map(it => td(`${esc(it.comp.sourceType)} / ${esc(SV.fmtDateVN(it.comp.infoDate))}`)).join('')}</tr>
      <tr>${td('Cách tài sản')}${L.cmp.items.map(it => { const d = hasCoords() ? SV.haversineMeters(S.subLat, S.subLng, it.comp.lat, it.comp.lng) : null; return td(d == null ? '—' : esc(Math.round(d) + ' m'), 'r'); }).join('')}</tr>
      <tr>${td('Loại đất (đất ở + NN quy đổi)')}${L.cmp.items.map(it => { const c = it.comp, ag = c.agriArea || 0; return td(ag > 0 ? esc(`${+(c.landArea - ag).toFixed(1)} m² ở + ${ag} m² NN × ${c.agriRatio == null ? SV.DEFAULT_AGRI_RATIO : c.agriRatio}% = ${SV.compEffectiveArea(c).toFixed(1)} m²`) : 'Toàn bộ đất ở', 'r'); }).join('')}</tr>
      <tr>${td('Công trình trên đất')}${L.cmp.items.map(it => { const st = SV.compBuildStatus(it.comp); return td(st === 'none' ? 'Đất trống' : esc(`${st === 'registered' ? 'Đã lên sổ' : 'Chưa lên sổ'} — trừ ${SV.fmtVND(Math.round(SV.compBuildDeduct(it.comp)))} đ`), 'r'); }).join('')}</tr>
      <tr>${td('Diện tích / MT / Đường')}${L.cmp.items.map(it => td(`${esc(it.comp.landArea)} m² / ${esc(it.comp.frontage)} / ${esc(it.comp.roadWidth)} m`, 'r')).join('')}</tr>
      <tr>${td('Giá chào (đ)')}${L.cmp.items.map(it => td(esc(SV.fmtVND(it.comp.askingPrice)), 'r')).join('')}</tr>
      <tr>${td('<b>Đơn giá đất thuần (đ/m²)</b>')}${L.cmp.items.map(it => td(`<b>${esc(SV.fmtVND(it.pure))}</b>`, 'r')).join('')}</tr>
      ${keys.map(k => `<tr>${td(esc(SV.ADJ_LABELS[k]))}${L.cmp.items.map(it => td(esc(SV.fmtPct(it.adj[k] || 0)), 'r')).join('')}</tr>`).join('')}
      <tr>${td('<b>Tổng điều chỉnh</b>')}${L.cmp.items.map(it => td(`<b>${esc(SV.fmtPct(it.total))}</b>`, 'r')).join('')}</tr>
      <tr>${td('<b>Đơn giá sau điều chỉnh (đ/m²)</b>')}${L.cmp.items.map(it => td(`<b>${esc(SV.fmtVND(it.adjU))}</b>`, 'r')).join('')}</tr>
    </tbody></table>
    ${L.cmp.ready ? `<p>Đơn giá bình quân: ${esc(SV.fmtVND(Math.round(L.cmp.avg)))} đ/m² → làm tròn 100.000 đ: <b>${esc(SV.fmtVND(L.unit))} đ/m²</b>. Chênh lệch giữa các TSSS: ${esc(L.cmp.spreadPct.toFixed(1))}%.</p>` : '<p><b>Chưa đủ 3 TSSS hợp lệ — chưa xác định được giá trị.</b></p>'}
    ${L.cmp.items.some(it => it.comp.sourceType === SV.OLD_SOURCE) ? '<p class="note">Lưu ý: TSSS thuộc nguồn "Hồ sơ cũ" là giá trị đã thẩm định trước đây, không phải giá giao dịch thị trường.</p>' : ''}`;
  } else p2 += '<p>Chưa có dữ liệu để trình bày.</p>';
  p2 += '</div>';

  // Phụ lục 2
  const p3 = `<div class="pg"><div class="c"><b>PHỤ LỤC 2 — KẾT QUẢ ĐỊNH GIÁ</b></div>
    <table class="rt"><tbody>
      <tr>${td('Diện tích đất tính giá')}${td(`${esc(sub.effectiveArea.toFixed(1))} m²`, 'r')}</tr>
      <tr>${td('Đơn giá đất')}${td(ready ? `${esc(SV.fmtVND(L.unit))} đ/m²` : '—', 'r')}</tr>
      <tr>${td('Giá trị đất')}${td(ready ? money(L.landTotal) : '—', 'r')}</tr>
      <tr>${td('Giá trị công trình')}${td(money(sub.buildValue), 'r')}</tr>
      <tr>${td('<b>Tổng giá trị</b>')}${td(ready ? `<b>${money(L.grandTotal)}</b>` : '—', 'r')}</tr>
      <tr>${td('Bằng chữ')}${td(ready ? esc(SV.moneyToWords(L.grandTotal)) : '—')}</tr>
      <tr>${td(`Mức cho vay tối đa (${esc(sub.ltv)}%)`)}${td(ready ? money(L.maxLoan) : '—', 'r')}</tr>
    </tbody></table>
    <p class="note">Kết quả có giá trị tham khảo cho thẩm định nội bộ, được lập theo dữ liệu tại thời điểm in và cần được người có thẩm quyền phê duyệt.</p></div>`;

  // Phụ lục 3
  const hz = r.list.length ? `<table class="rt tbl"><thead><tr><th>Điểm</th><th>Nguồn</th><th>Khoảng cách</th><th>Yêu cầu tối thiểu</th></tr></thead><tbody>${r.list.map(h => `<tr>${td(esc(h.name))}${td(esc(h.source))}${td(esc(h.dist + ' m'), 'r')}${td(esc('≥ ' + h.minReq + ' m'), 'r')}</tr>`).join('')}</tbody></table>` : '<p class="note">Không có điểm kiêng kỵ nào trong bán kính 100 m theo dữ liệu đã có.</p>';
  const p4 = `<div class="pg"><div class="c"><b>PHỤ LỤC 3 — VỊ TRÍ VÀ HÌNH ẢNH (THAM KHẢO)</b></div>
    <p>Tọa độ tài sản: ${hasCoords() ? esc(`${S.subLat}, ${S.subLng}`) : 'chưa có'}</p>${hz}
    <p class="note">${esc(r.osmTxt || '')}. Mồ mả nhỏ lẻ thường không có trên bản đồ số; kết luận cuối cùng dựa trên khảo sát thực địa.</p>
    <div class="photos">${S.photos.length ? S.photos.map((p, i) => `<figure><img src="${esc(p.url)}" alt="Ảnh hiện trạng ${i + 1}"><figcaption class="note">Ảnh ${i + 1}</figcaption></figure>`).join('') : '<p class="note">Chưa có ảnh hiện trạng.</p>'}</div></div>`;
  return p1 + p2 + p3 + p4;
}
function regenReport(force) {
  const area = $('print-area'); if (!area) return;
  if (!force && S.reportDirty && S.renderedVersion >= 0) { renderChecklist(); return; } // giữ bản người dùng đã sửa tay
  if (!force && S.renderedVersion === S.dataVersion && area.innerHTML) { renderChecklist(); return; }
  S.comment = $('report-comment').value;
  area.innerHTML = buildReportHtml(); S.renderedVersion = S.dataVersion; S.reportDirty = false; renderChecklist();
}
document.addEventListener('DOMContentLoaded', () => { const a = $('print-area'); if (a) a.addEventListener('input', () => { S.reportDirty = true; }); });

// ============================ NHẬN XÉT ============================
function draftCommentFacts() {
  const L = S.last, sub = L.sub || getSubject(); if (!(L.grandTotal > 0)) { showToast('Chưa có kết quả để tóm tắt'); return; }
  const parts = [`Tài sản tại ${sub.street || '—'}, ${sub.ward || sub.areaZone || '—'}, diện tích đất ${sub.landArea} m², ${sub.shape.toLowerCase()}, pháp lý: ${sub.legalStatus.toLowerCase()}.`,
    `Giá trị xác định ${SV.fmtVND(L.grandTotal)} đồng theo phương pháp ${L.mode === 'framework' ? 'Khung giá NAB' : 'so sánh trực tiếp'}, đơn giá đất ${SV.fmtVND(L.unit)} đ/m². Mức tin cậy: ${L.conf.level}.`];
  if (L.marketMedian) parts.push(`Trung vị thị trường trong 2 km là ${SV.fmtVND(L.marketMedian)} đ/m² (${L.marketN} TSSS).`);
  const cur = $('report-comment').value.trim(); $('report-comment').value = (cur ? cur + '\n' : '') + parts.join(' '); onCommentInput();
  showToast('Đã điền tóm tắt số liệu — bổ sung nhận xét về pháp lý, quy hoạch, thanh khoản');
}
async function generateAIComment() {
  const L = S.last, sub = L.sub || getSubject(); if (!(L.grandTotal > 0)) { showToast('Chưa có kết quả để nhận xét'); return; }
  const btn = $('ai-cmt-btn'), old = btn.textContent; btn.textContent = 'Đang soạn...'; btn.disabled = true;
  try {
    const facts = `Phường/xã: ${sub.ward || sub.areaZone}; đường rộng ${sub.roadWidth} m; mặt tiền ${sub.frontage} m; DT ${sub.landArea} m²; hình dáng ${sub.shape}; pháp lý ${sub.legalStatus}; phương pháp ${L.mode === 'framework' ? 'Khung giá NAB' : 'so sánh'}; đơn giá ${SV.fmtVND(L.unit)} đ/m²; tin cậy ${L.conf.level}; ${L.conf.reason}`;
    const t = await callGemini([{ text: 'Viết nhận xét thẩm định tài sản bảo đảm 3-4 câu, khách quan, tiếng Việt, chỉ dựa trên dữ kiện sau, KHÔNG bịa thông tin quy hoạch/pháp lý ngoài dữ kiện:\n' + facts }]);
    const cur = $('report-comment').value.trim(); $('report-comment').value = ((cur ? cur + '\n' : '') + String(t).trim()).slice(0, 1500); onCommentInput();
    showToast('AI đã gợi ý — hãy đọc và sửa lại trước khi in');
  } catch (e) { showToast(e.message, 5000); } finally { btn.textContent = old; btn.disabled = false; }
}

// ============================ XUẤT ============================
function printReportSafe() {
  regenReport(false);
  const { blocking } = buildChecklist();
  if (blocking.length && !confirm(`Còn ${blocking.length} mục chặn:\n- ${blocking.map(b => b.text).join('\n- ')}\n\nVẫn in?`)) return;
  window.print();
}
function exportToWord() {
  regenReport(false);
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>body{font-family:'Times New Roman';font-size:13pt}table{border-collapse:collapse;width:100%}td,th{border:1px solid #444;padding:4px}.c{text-align:center}.r{text-align:right}.pg{page-break-after:always}.sign{width:100%}</style></head><body>${$('print-area').innerHTML}</body></html>`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' }));
  a.download = `To-trinh-dinh-gia-${SV.todayStr()}.doc`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function copyZaloSummary() {
  const L = S.last, sub = L.sub || getSubject(); if (!(L.grandTotal > 0)) { showToast('Chưa có kết quả'); return; }
  const t = `ĐỊNH GIÁ SƠ BỘ\n${sub.title || ''}\n${sub.street || '—'}, ${sub.ward || sub.areaZone || '—'} · ${sub.landArea} m²\nĐơn giá: ${SV.fmtVND(L.unit)} đ/m²\nTổng giá trị: ${SV.fmtVND(L.grandTotal)} đ\nCho vay tối đa (${sub.ltv}%): ${SV.fmtVND(L.maxLoan)} đ\nTin cậy: ${L.conf.level} · Phương pháp: ${L.mode === 'framework' ? 'Khung NAB' : 'So sánh 2 km'}\n(Chưa phê duyệt — chỉ để tham khảo nội bộ)`;
  try { await navigator.clipboard.writeText(t); showToast('Đã copy tóm tắt'); } catch (_) { showToast('Trình duyệt chặn copy — hãy bôi đen nội dung thủ công'); }
}
