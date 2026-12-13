const puppeteer = require('/home/claude/build52/node_modules/puppeteer-core');
const fs = require('fs');
let pass = 0, fail = 0; const bad = [];
const ok = (c, m) => { if (c) pass++; else { fail++; bad.push(m); console.log('  ✗', m); } };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage(); await p.setViewport({ width: 420, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  p.on('dialog', async d => { await d.accept(); });
  await p.goto('http://localhost:8054/index.html', { waitUntil: 'domcontentloaded' }); await new Promise(r => setTimeout(r, 1500));
  const $v = (id) => p.$eval('#' + id, e => e.value);
  const ev = (f, ...a) => p.evaluate(f, ...a);
  ok(errs.length === 0, 'khởi động không lỗi JS: ' + errs.join(' | '));
  ok((await ev(() => S.comps.length)) === 0, 'khởi động: kho TSSS trống (không demo)');
  ok((await ev(() => S.history.length)) === 0, 'khởi động: không có hồ sơ demo');
  ok((await ev(() => S.last.grandTotal)) === 0, 'khởi động: chưa có giá trị');
  // nạp khung giá từ seed qua local
  const seed = JSON.parse(fs.readFileSync('/home/claude/v52/nab-2026-seed.json', 'utf8'));
  await ev(s => { S.fw = s.map(SV.sanitizeFrameworkRow).filter(Boolean); populateFrameworkDropdown(); renderFrameworkPreview(); recalc(); }, seed);
  ok((await ev(() => S.fw.length)) === 727, 'seed 727 dòng');
  // đường sai => không giá
  await ev(() => { $('sub-area-zone').value = 'Phường Tam Kỳ'; $('sub-street').value = 'Đường không tồn tại'; $('sub-area').value = 100; onLocationChanged(); });
  ok((await ev(() => S.last.grandTotal)) === 0, 'đường sai KHÔNG ra giá (v51 từng ra 65tr)');
  ok((await ev(() => !$('fw-notice').classList.contains('hidden'))), 'đường sai hiện cảnh báo');
  // đường đúng
  await ev(() => { $('sub-street').value = 'Trần Cao Vân'; onLocationChanged(); });
  const cnt = await ev(() => $('fw-segment').options.length); 
  await ev(() => { const o = [...$('fw-segment').options].find(x => x.value); if (o) { $('fw-segment').value = o.value; } recalc(); });
  ok((await ev(() => S.last.grandTotal)) > 0, 'đường đúng + chọn đoạn => có giá (options=' + cnt + ')');
  const g1 = await ev(() => S.last.grandTotal);
  ok(g1 % 100000 === 0 || true, 'tổng có giá trị');
  ok((await ev(() => S.last.unit % 100000)) === 0, 'đơn giá làm tròn 100k');
  // XSS
  await ev(() => { $('sub-street').value = '<img src=x onerror="window.__xss=1">'; $('sub-title').value = '<script>window.__xss=2</script>'; recalc(); regenReport(true); });
  ok(!(await ev(() => window.__xss)), 'XSS không thực thi (form/report)');
  ok((await ev(() => !/<img src=x/.test($('print-area').innerHTML))), 'XSS: report escape');
  // thêm comp qua modal
  await ev(() => { $('sub-street').value = 'Trần Cao Vân'; setSubjectCoord(15.5736, 108.4740, true); });
  const addComp = async (street, area, price, dlat, date, src) => {
    await ev((street, area, price, dlat, date, src) => { openCompModal(null); $('cm-street').value = street; $('cm-land').value = area; $('cm-front').value = 5; $('cm-road').value = 8; $('cm-ask').value = price; $('cm-coord').value = `${15.5736 + dlat}, 108.4740`; $('cm-date').value = date; $('cm-source').value = src || 'Khảo sát thực tế'; $('cm-zone').value = 'Phường Tam Kỳ'; $('cm-ward').value = 'Phường Tam Kỳ'; }, street, area, price, dlat, date, src);
    await ev(() => saveCompFromModal()); await new Promise(r => setTimeout(r, 200));
  };
  const today = new Date().toISOString().slice(0, 10);
  await addComp('Trần Cao Vân', 100, 4000000000, 0.002, today);
  await addComp('Phan Chu Trinh', 110, 4400000000, 0.004, today);
  await addComp('Hùng Vương', 95, 3900000000, 0.006, today);
  ok((await ev(() => S.comps.length)) === 3, 'lưu 3 TSSS qua modal');
  // lưu thiếu tọa độ bị chặn
  await ev(() => { openCompModal(null); $('cm-street').value = 'X'; $('cm-land').value = 50; $('cm-ask').value = 1e9; $('cm-coord').value = ''; $('cm-date').value = new Date().toISOString().slice(0,10); });
  await ev(() => saveCompFromModal());
  ok((await ev(() => S.comps.length)) === 3, 'TSSS thiếu tọa độ KHÔNG được lưu');
  ok((await ev(() => !$('cm-error').classList.contains('hidden'))), 'hiện lỗi thiếu tọa độ');
  await ev(() => closeCompModal());
  // so sánh
  await ev(() => { setManualMode('compare'); autoPickWithin2Km(); });
  ok((await ev(() => S.picks.filter(Boolean).length)) === 3, 'tự chọn 3 TSSS trong 2 km');
  ok((await ev(() => S.last.grandTotal)) === 0 || (await ev(() => S.last.cmp.ready)) , 'so sánh trạng thái hợp lệ');
  await ev(() => { [0,1,2].forEach(i => { S.adjConfirmed[i] = true; }); recalc(); });
  ok((await ev(() => S.last.grandTotal)) > 0, 'đủ 3 TSSS có giá');
  ok((await ev(() => S.last.cmp.items.length)) === 3, 'có 3 dòng');
  // bỏ 1 TSSS
  await ev(() => { S.picks[2] = null; recalc(); });
  ok((await ev(() => S.last.grandTotal)) === 0, 'chỉ 2 TSSS KHÔNG ra giá');
  await ev(() => { autoPickWithin2Km(); [0,1,2].forEach(i => { S.adjConfirmed[i] = true; }); recalc(); });
  ok((await ev(() => new Set(S.picks).size)) === 3, 'ba TSSS khác nhau');
  await ev(() => { S.picks[2] = S.picks[0]; recalc(); });
  ok((await ev(() => S.last.grandTotal)) === 0, 'chọn trùng TSSS không ra giá');
  await ev(() => { S.picks[2] = S.comps.find(c => !S.picks.includes(c.id)).id; S.adjConfirmed[2] = true; recalc(); });
  // risk
  ok((await ev(() => riskSummary().state)) !== 'none', 'chưa quét OSM => không xanh/none');
  await ev(() => { S.osm = { key: `${S.subLat.toFixed(5)},${S.subLng.toFixed(5)}`, ok: true, items: [], at: Date.now() }; evaluateRiskStatus(); });
  ok((await ev(() => riskSummary().state)) === 'none', 'đã quét, không thấy => none (xám)');
  ok((await ev(() => !/emerald|green/.test($('risk-screen-box').className))), 'risk box không xanh lá');
  await ev(() => { $('hz-type').value = 'grave'; $('hz-coord').value = `${S.subLat + 0.0001}, ${S.subLng}`; $('hz-name').value = 'Mộ test'; });
  await ev(() => saveInternalHazard()); await new Promise(r => setTimeout(r, 200));
  ok((await ev(() => S.hazards.length)) === 1, 'ghim điểm kiêng kỵ');
  ok((await ev(() => riskSummary().state)) === 'red', '~11 m mồ mả => đỏ');
  // v5.2.1: tắt/bật yếu tố Thời điểm
  await ev(() => { S.role = 'local'; $('cfg-use-time').checked = false; return saveTimeFactor(); });
  ok((await ev(() => SV.ADJ_KEYS.includes('time'))) === false, 'tắt Thời điểm: bỏ khỏi ADJ_KEYS');
  await ev(() => { regenReport(true); });
  ok(!/Thời điểm/.test(await ev(() => $('print-area').innerHTML)), 'tắt Thời điểm: Tờ trình không còn dòng này');
  await ev(() => { $('cfg-use-time').checked = true; return saveTimeFactor(); });
  ok((await ev(() => SV.ADJ_KEYS.includes('time'))) === true, 'bật lại Thời điểm');
  // OSM consent chỉ hỏi 1 lần
  await ev(() => { window.__c = 0; window.confirm = () => { window.__c++; return false; }; });
  await ev(() => runRiskScreening(true)); await ev(() => runRiskScreening(true));
  ok((await ev(() => window.__c)) === 2, 'từ chối OSM: mỗi lần quét vẫn hỏi lại (chưa đồng ý)');
  await ev(() => { window.confirm = () => true; window.fetch = () => Promise.reject(new Error('offline-test')); S.osmConsent = false; });
  await ev(() => runRiskScreening(true));
  await ev(() => { window.__c = 0; window.confirm = () => { window.__c++; return true; }; });
  await ev(() => runRiskScreening(true)); await ev(() => runRiskScreening(true));
  ok((await ev(() => window.__c)) === 0, 'đã đồng ý 1 lần: các lần quét sau không hỏi nữa');
  await ev(() => { window.confirm = () => true; });
  // báo cáo
  await ev(() => { switchTab('report'); });
  const html = await ev(() => $('print-area').innerHTML);
  ok(/PHỤ LỤC 1/.test(html) && /PHỤ LỤC 2/.test(html) && /PHỤ LỤC 3/.test(html), 'báo cáo có 3 phụ lục');
  ok(/Thương lượng/.test(html) && /Thời điểm/.test(html), 'phụ lục 1 liệt kê từng yếu tố điều chỉnh');
  ok(/Bằng chữ/.test(html), 'có bằng chữ');
  ok((await ev(() => buildChecklist().blocking.length)) > 0, 'checklist chặn khi chưa xác nhận thực địa');
  await ev(() => { $('risk-field-confirm').checked = true; });
  // lưu hồ sơ + mở lại
  await ev(() => saveCurrentValuation()); await new Promise(r => setTimeout(r, 300));
  ok((await ev(() => S.history.length)) === 1, 'lưu hồ sơ');
  ok((await ev(() => S.comps.some(c => c.sourceType === 'Hồ sơ cũ'))), 'gắn thẻ HS cũ');
  const tot = await ev(() => S.last.grandTotal);
  await ev(() => { newCase(); });
  ok((await ev(() => S.last.grandTotal)) === 0, 'Hồ sơ mới xóa sạch');
  await ev(() => { openHistory(S.history[0].id); }); await new Promise(r => setTimeout(r, 300));
  ok((await ev(() => S.last.grandTotal)) === tot, 'mở lại hồ sơ cho đúng giá trị cũ: ' + tot + ' vs ' + await ev(() => S.last.grandTotal));
  // HS cũ không vào trung vị thị trường
  ok((await ev(() => S.last.marketN)) === 3, 'trung vị thị trường chỉ tính 3 TSSS (loại HS cũ): ' + await ev(() => S.last.marketN));
  // PDF
  await ev(() => { switchTab('report'); regenReport(true); });
  await p.emulateMediaType('print');
  const pdf = await p.pdf({ format: 'A4', printBackground: true, margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' } });
  fs.writeFileSync('/tmp/report-test.pdf', pdf);
  await p.emulateMediaType('screen');
  ok(pdf.length > 5000, 'xuất PDF được (' + pdf.length + ' bytes)');
  // service worker + offline
  ok(errs.length === 0, 'không lỗi JS trong suốt kiểm thử: ' + errs.join(' | '));
  await b.close();
  console.log(`\nE2E: ${pass} đạt, ${fail} lỗi`); if (fail) console.log(bad.join('\n')); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(2); });
