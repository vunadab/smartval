// Kiểm thử logic lõi SmartVal Pro v5.2 — chạy: node _kiem-thu/unit.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const SV = require('../js/core.js');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ✔', name); } catch (e) { fail++; console.log('  ✘', name, '\n     ', e.message); } }
const eq = (a, b, m) => assert.strictEqual(a, b, m);

console.log('Bằng chữ');
const W = [
  [0, 'Không đồng'], [1, 'Một đồng'], [5, 'Năm đồng'], [10, 'Mười đồng'], [11, 'Mười một đồng'], [14, 'Mười bốn đồng'], [15, 'Mười lăm đồng'],
  [21, 'Hai mươi mốt đồng'], [24, 'Hai mươi tư đồng'], [25, 'Hai mươi lăm đồng'], [99, 'Chín mươi chín đồng'], [100, 'Một trăm đồng'],
  [101, 'Một trăm lẻ một đồng'], [105, 'Một trăm lẻ năm đồng'], [110, 'Một trăm mười đồng'], [115, 'Một trăm mười lăm đồng'],
  [999, 'Chín trăm chín mươi chín đồng'], [1000, 'Một nghìn đồng'], [1001, 'Một nghìn không trăm lẻ một đồng'], [1500, 'Một nghìn năm trăm đồng'],
  [10000, 'Mười nghìn đồng'], [1000000, 'Một triệu đồng'], [1010000, 'Một triệu không trăm mười nghìn đồng'],
  [2305000, 'Hai triệu ba trăm lẻ năm nghìn đồng'], [999999, 'Chín trăm chín mươi chín nghìn chín trăm chín mươi chín đồng'],
  [1000000000, 'Một tỷ đồng'], [1050000000, 'Một tỷ không trăm năm mươi triệu đồng'], [1500000000, 'Một tỷ năm trăm triệu đồng'],
  [4250000000, 'Bốn tỷ hai trăm năm mươi triệu đồng'], [4250000500, 'Bốn tỷ hai trăm năm mươi triệu năm trăm đồng'],
  [1234567890, 'Một tỷ hai trăm ba mươi tư triệu năm trăm sáu mươi bảy nghìn tám trăm chín mươi đồng'],
  [2005000000, 'Hai tỷ không trăm lẻ năm triệu đồng'], [12000000000, 'Mười hai tỷ đồng'], [1000000000000, 'Một nghìn tỷ đồng'],
  [3401000001, 'Ba tỷ bốn trăm lẻ một triệu không trăm lẻ một đồng']
];
W.forEach(([n, s]) => t(`${n} → ${s}`, () => eq(SV.moneyToWords(n), s)));
t('số âm / null không lỗi', () => { eq(SV.moneyToWords(null), 'Không đồng'); eq(SV.moneyToWords(-5), 'Năm đồng'); });
t('làm tròn số lẻ', () => eq(SV.moneyToWords(1000.4), 'Một nghìn đồng'));

console.log('Tọa độ');
t('lat, lng', () => { const r = SV.parseCoordInput('15.5741, 108.4755'); eq(r.lat, 15.5741); eq(r.lng, 108.4755); });
t('link @lat,lng', () => { const r = SV.parseCoordInput('https://www.google.com/maps/place/x/@15.880300,108.329000,17z'); eq(r.lat, 15.8803); eq(r.lng, 108.329); });
t('link !3d!4d', () => { const r = SV.parseCoordInput('...data=!3d15.88!4d108.33'); eq(r.lat, 15.88); });
t('cách bằng khoảng trắng', () => { const r = SV.parseCoordInput('15.5741 108.4755'); eq(r.lng, 108.4755); });
t('link rút gọn bị từ chối', () => assert.ok(SV.parseCoordInput('https://maps.app.goo.gl/abc').error));
t('rỗng / sai', () => { assert.ok(SV.parseCoordInput('').error); assert.ok(SV.parseCoordInput('abc').error); });
t('đảo lat/lng → cảnh báo ngoài VN', () => assert.ok(SV.parseCoordInput('108.4755, 15.5741').error || SV.parseCoordInput('108.4755, 15.5741').warn));
t('ngoài phạm vi', () => assert.ok(SV.parseCoordInput('95.1, 10.2').error));

console.log('Khoảng cách');
t('haversine ~111 km / độ vĩ', () => { const d = SV.haversineMeters(15, 108, 16, 108); assert.ok(Math.abs(d - 111195) < 300); });
t('null → null', () => eq(SV.haversineMeters(null, 1, 2, 3), null));
const sq = (lat, lng, h) => [{ lat: lat - h, lon: lng - h }, { lat: lat - h, lon: lng + h }, { lat: lat + h, lon: lng + h }, { lat: lat + h, lon: lng - h }, { lat: lat - h, lon: lng - h }];
t('điểm trong đa giác → 0', () => eq(SV.distToGeometry(15, 108, sq(15, 108, 0.001)), 0));
t('điểm ngoài đa giác ~ khoảng cách cạnh', () => { const d = SV.distToGeometry(15, 108.002, sq(15, 108, 0.001)); assert.ok(d > 100 && d < 130, 'd=' + d); });
t('đường hở (polyline) không coi là trong', () => { const g = sq(15, 108, 0.001).slice(0, 4); assert.ok(SV.distToGeometry(15, 108, g) > 50); });
t('1 điểm', () => assert.ok(SV.distToGeometry(15, 108, [{ lat: 15.0001, lon: 108 }]) > 10));

console.log('Ngày');
t('daysSince', () => eq(SV.daysSince('2026-12-01', new Date('2026-12-12T10:00:00').getTime()), 11));
t('ngày sai → null', () => { eq(SV.daysSince('abc'), null); eq(SV.daysSince('2026-13-40'), null); });

console.log('Làm sạch dữ liệu');
const goodComp = { id: 'a b/c', street: 'Phan Châu Trinh', landArea: '100', askingPrice: 4.25e9, lat: 15.57, lng: 108.47, infoDate: '2026-12-01', sourceType: 'Web BĐS' };
t('comp hợp lệ + làm sạch id', () => { const r = SV.sanitizeComp(goodComp); assert.ok(r.ok); eq(r.comp.id, 'a_b_c'); eq(r.comp.constructionQuality, 100); });
t('thiếu tọa độ bị loại', () => { const r = SV.sanitizeComp({ ...goodComp, lat: null }); assert.ok(!r.ok); assert.ok(r.errors.join().includes('tọa độ')); });
t('thiếu giá bị loại', () => assert.ok(!SV.sanitizeComp({ ...goodComp, askingPrice: 0 }).ok));
t('thương lượng > chào +20% bị loại', () => assert.ok(!SV.sanitizeComp({ ...goodComp, negotiatedPrice: 6e9 }).ok));
t('nguồn lạ → Khác', () => eq(SV.sanitizeComp({ ...goodComp, sourceType: '<script>' }).comp.sourceType, 'Khác'));
t('chuỗi chứa HTML được giữ nguyên chữ (escape ở tầng hiển thị)', () => { const c = SV.sanitizeComp({ ...goodComp, street: '<img src=x onerror=alert(1)>' }).comp; eq(SV.esc(c.street), '&lt;img src=x onerror=alert(1)&gt;'); });
t('esc đủ ký tự', () => eq(SV.esc(`<a href="x" onclick='y'>&\``), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&#96;'));
t('framework row lạ bị loại', () => { eq(SV.sanitizeFrameworkRow({ street: 'x', unitPrice: -1 }), null); eq(SV.sanitizeFrameworkRow(null), null); });
t('toList object/array', () => { eq(SV.toList({ a: 1, b: 2 }).length, 2); eq(SV.toList([1, null, 2]).length, 2); eq(SV.toList(null).length, 0); });

console.log('Khung giá NAB (dữ liệu seed thật)');
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'nab-2026-seed.json'), 'utf8')).map(SV.sanitizeFrameworkRow);
t('727 dòng đều hợp lệ', () => { eq(seed.length, 727); assert.ok(seed.every(Boolean)); });
t('tên đường sai KHÔNG tự chọn dòng khác', () => { const r = SV.findFrameworkCandidates(seed, 'Phường Tam Kỳ', 'Đường Không Tồn Tại'); eq(r.matches.length, 0); assert.ok(r.zoneInFramework); });
t('bỏ trống đường → không có kết quả', () => eq(SV.findFrameworkCandidates(seed, 'Phường Tam Kỳ', '').matches.length, 0));
t('Hùng Vương ở Phường Tam Kỳ khớp', () => assert.ok(SV.findFrameworkCandidates(seed, 'Phường Tam Kỳ', 'Hùng Vương').matches.length >= 1));
t('có tiền tố "Đường" vẫn khớp', () => eq(SV.findFrameworkCandidates(seed, 'Phường Tam Kỳ', 'Đường Hùng Vương').matches.length, SV.findFrameworkCandidates(seed, 'Phường Tam Kỳ', 'Hùng Vương').matches.length));
t('khớp không dấu', () => assert.ok(SV.findFrameworkCandidates(seed, 'Phường Tam Kỳ', 'hung vuong').matches.length >= 1));
t('Điện Bàn không thuộc Khung giá', () => eq(SV.findFrameworkCandidates(seed, 'Điện Bàn', 'ĐT607').zoneInFramework, false));
t('ưu tiên khớp chính xác', () => { const r = SV.findFrameworkCandidates(seed, 'Phường Tam Kỳ', 'Hùng Vương'); assert.ok(r.matches.every(x => /hung vuong$/.test(SV.normTxt(x.street)))); });

console.log('Hệ số hẻm / định giá Khung');
const row = { unitPrice: 30e6, ubndPrice: 15e6 };
t('VT1 làm tròn 100k', () => eq(SV.calcFramework({ row: { unitPrice: 30_040_000, ubndPrice: 1 }, posKey: 'vt1' }).unitApplied, 30_000_000));
t('hẻm ≥7m, 20–40tr → 0.65', () => eq(SV.getNabMainAlleyCoef(30e6, 'vt2_7').coef, 0.65));
t('mốc biên 20tr thuộc >10–20', () => eq(SV.getNabMainAlleyCoef(20e6, 'vt2_7').coef, 0.70));
t('hẻm tổng hợp', () => { const r = SV.calcFramework({ row, posKey: 'vt2_5', kSurf: 0.85, kSub: 0.9, kDist: 0.95 }); eq(r.unitApplied, SV.roundTo(30e6 * 0.60 * 0.85 * 0.9 * 0.95, 1e5)); });
t('không có đường vào → giá UBND', () => eq(SV.calcFramework({ row, posKey: 'no_access' }).unitApplied, 15e6));
t('không có row → null', () => eq(SV.calcFramework({ row: null, posKey: 'vt1' }), null));

console.log('So sánh');
const mk = (id, ask, area, extra) => ({ id, landArea: area, askingPrice: ask, constructionArea: 0, constructionUnitCost: 0, constructionQuality: 100, roadWidth: 10, frontage: 5, shape: 'Vuông vắn', legalStatus: SV.LEGALS[0], sourceType: 'Web BĐS', ...extra });
const A = mk('a', 4.0e9, 100), B = mk('b', 4.2e9, 100), C = mk('c', 4.1e9, 100);
t('đủ 3 TSSS tính giá', () => { const r = SV.calcCompare({ comps: [A, B, C], adjs: [SV.defaultAdj(), SV.defaultAdj(), SV.defaultAdj()], effectiveArea: 100, buildValue: 0, ltv: 70 }); assert.ok(r.ready); eq(r.unitApplied, 41_000_000); eq(r.grandTotal, 4.1e9); eq(r.maxLoan, 2_870_000_000); });
t('chỉ 2 TSSS → KHÔNG ra giá', () => { const r = SV.calcCompare({ comps: [A, B, null], adjs: [SV.defaultAdj(), SV.defaultAdj(), SV.defaultAdj()], effectiveArea: 100, buildValue: 0, ltv: 70 }); assert.ok(!r.ready); eq(r.grandTotal, 0); eq(r.missing, 1); });
t('điều chỉnh cộng dồn', () => { const a = SV.defaultAdj(); a.negotiation = -5; a.location = 2; const r = SV.calcCompare({ comps: [A, B, C], adjs: [a, SV.defaultAdj(), SV.defaultAdj()], effectiveArea: 100, buildValue: 0, ltv: 70 }); eq(r.items[0].adjU, Math.round(40_000_000 * 0.97)); });
t('cảnh báo >30% đỏ, >25% vàng', () => { const a = SV.defaultAdj(); a.negotiation = 15; a.location = 15; a.legal = 5; const r = SV.calcCompare({ comps: [A, B, C], adjs: [a, SV.defaultAdj(), SV.defaultAdj()], effectiveArea: 100, buildValue: 0, ltv: 70 }); assert.ok(r.hasRed); });
t('trừ giá trị công trình khỏi giá chào', () => eq(SV.calcPureUnit(mk('x', 5e9, 100, { constructionArea: 100, constructionUnitCost: 6e6, constructionQuality: 50 })), 47_000_000));
t('giá công trình > giá chào → 0, không âm', () => eq(SV.calcPureUnit(mk('x', 1e9, 100, { constructionArea: 300, constructionUnitCost: 6e6 })), 0));
t('spread > 15% cảnh báo', () => { const r = SV.calcCompare({ comps: [A, mk('b', 6e9, 100), C], adjs: [SV.defaultAdj(), SV.defaultAdj(), SV.defaultAdj()], effectiveArea: 100, buildValue: 0, ltv: 70 }); assert.ok(r.spreadPct > 15); assert.ok(r.warnings.some(w => w.includes('> 15%'))); });
t('DT quy đổi đất NN', () => eq(SV.effectiveArea(110, 10, 30), 103));
t('DT NN > tổng DT bị chặn', () => eq(SV.effectiveArea(50, 80, 100), 50));
t('LTV 0 hợp lệ (không bị đổi thành 70)', () => eq(SV.maxLoan(1e9, 0), 0));
t('LTV làm tròn xuống triệu', () => eq(SV.maxLoan(1_234_567_890, 70), 864_000_000));

console.log('Độ tin cậy');
t('Khung: thiếu TSSS thị trường → Trung bình', () => eq(SV.computeConfidence({ mode: 'framework', marketN: 1, marketMedian: 1 }).level, 'Trung bình'));
t('Khung: lệch >20% → Trung bình', () => eq(SV.computeConfidence({ mode: 'framework', marketN: 5, marketMedian: 1, marketDiffPct: 25 }).level, 'Trung bình'));
t('Khung: đủ dữ liệu, lệch nhỏ → Cao', () => eq(SV.computeConfidence({ mode: 'framework', marketN: 5, marketMedian: 1, marketDiffPct: 5 }).level, 'Cao'));
t('So sánh: <3 → Thấp', () => eq(SV.computeConfidence({ mode: 'compare', validPicks: 2 }).level, 'Thấp'));
t('So sánh: tốt → Cao', () => eq(SV.computeConfidence({ mode: 'compare', validPicks: 3, spreadPct: 4, maxAbsAdj: 10, freshMarketPicks: 3, undatedPicks: 0 }).level, 'Cao'));
t('So sánh: TSSS thiếu ngày → không Cao', () => assert.notStrictEqual(SV.computeConfidence({ mode: 'compare', validPicks: 3, spreadPct: 4, maxAbsAdj: 10, freshMarketPicks: 3, undatedPicks: 1 }).level, 'Cao'));

console.log('Gợi ý điều chỉnh');
const sub = { roadWidth: 13, frontage: 5, landArea: 100, shape: 'Vuông vắn', legalStatus: SV.LEGALS[0] };
t('thương lượng theo giá thực tế', () => eq(SV.suggestAdj(sub, mk('x', 4e9, 100, { negotiatedPrice: 3.8e9 }), null).adj.negotiation, -5));
t('dùng trung vị tự học khi có', () => eq(SV.suggestAdj(sub, mk('x', 4e9, 100), { 'Web BĐS': -8.3 }).adj.negotiation, -8.3));
t('Hồ sơ cũ → thương lượng 0', () => eq(SV.suggestAdj(sub, mk('x', 4e9, 100, { sourceType: 'Hồ sơ cũ' }), null).adj.negotiation, 0));
t('mọi yếu tố trong ±15', () => { const r = SV.suggestAdj({ ...sub, roadWidth: 40, legalStatus: 'Giấy tờ khác' }, mk('x', 4e9, 100, { roadWidth: 2, legalStatus: SV.LEGALS[0] }), null).adj; Object.values(r).forEach(v => assert.ok(Math.abs(v) <= 15)); });

console.log('Rà soát kiêng kỵ');
t('mồ mả 29m đỏ, 30m vàng', () => { eq(SV.hazardSeverity('grave', 29).severity, 'red'); eq(SV.hazardSeverity('grave', 30).severity, 'amber'); });
t('nghĩa địa 49m đỏ, 50m vàng, 81m thông tin', () => { eq(SV.hazardSeverity('cemetery', 49).severity, 'red'); eq(SV.hazardSeverity('cemetery', 50).severity, 'amber'); eq(SV.hazardSeverity('cemetery', 81).severity, 'info'); });

console.log('Bóc tách tin rao (không tự bịa)');
t('đọc đủ thông số', () => { const r = SV.parseListingText('Bán đất Phan Châu Trinh, 100m2 ngang 5m đường 13m sổ đỏ riêng giá 4,25 tỷ.').fields; eq(r.landArea, 100); eq(r.frontage, 5); eq(r.roadWidth, 13); eq(r.askingPrice, 4.25e9); });
t('thiếu giá → KHÔNG điền mặc định', () => eq(SV.parseListingText('Bán đất 100m2 ngang 5m').fields.askingPrice, undefined));
t('thiếu DT → không điền', () => eq(SV.parseListingText('Bán đất giá 2 tỷ').fields.landArea, undefined));
t('"850 triệu" → 850e6 kèm ghi chú', () => { const r = SV.parseListingText('Đất 80m² giá 850 triệu'); eq(r.fields.askingPrice, 850e6); assert.ok(r.notes.length); });
t('"2 tỷ 350" = 2,35 tỷ kèm ghi chú', () => { const r = SV.parseListingText('Nhà 90m2 giá 2 tỷ 350'); eq(r.fields.askingPrice, 2.35e9); assert.ok(r.notes.length); });
t('m² ký hiệu', () => eq(SV.parseListingText('đất 75,5 m² giá 3 tỷ').fields.landArea, 75.5));

t('calcCompare: TSSS trùng id không được tính 2 lần', () => {
  const c = { id: 'a', landArea: 100, askingPrice: 4e9, constructionArea: 0, constructionUnitCost: 0, constructionQuality: 100 };
  const c2 = Object.assign({}, c, { id: 'b' });
  const r = SV.calcCompare({ comps: [c, c, c2], adjs: [SV.defaultAdj(), SV.defaultAdj(), SV.defaultAdj()], effectiveArea: 100, buildValue: 0, ltv: 70 });
  eq(r.validPicks, 2); eq(r.ready, false);
});

// ===== Đối chiếu trực tiếp với ảnh Quy định NAB do Trưởng phòng gửi (12/12/2026) =====
const REG = { 200e6: [.45,.40,.35,.30,.25,.20], 120e6: [.50,.45,.40,.35,.30,.25], 80e6: [.55,.50,.45,.40,.35,.30], 50e6: [.60,.55,.50,.45,.35,.30], 30e6: [.65,.60,.55,.45,.40,.35], 15e6: [.70,.65,.60,.55,.50,.45], 8e6: [.75,.70,.65,.60,.55,.50] };
const COLS = ['vt2_7','vt2_5','vt3_4','vt3_3','vt4_2','vt4_1'];
Object.keys(REG).forEach(p => COLS.forEach((c, i) => t(`Quy định: giá MT ${p/1e6} tr, cột ${c} = ${REG[p][i]}`, () => eq(SV.getNabMainAlleyCoef(+p, c).coef, REG[p][i]))));
[[150e6, .45, 'biên 150 tr thuộc hàng >100–150'], [100e6, .50, 'biên 100 tr thuộc hàng >60–100'], [60e6, .55, 'biên 60 tr thuộc hàng >40–60'], [40e6, .60, 'biên 40 tr thuộc hàng >20–40'], [20e6, .65, 'biên 20 tr thuộc hàng >10–20'], [10e6, .70, 'biên 10 tr thuộc hàng ≤10']]
  .forEach(([p, v, n]) => t('Quy định: ' + n, () => eq(SV.getNabMainAlleyCoef(p, 'vt2_5').coef, v)));
t('Quy định: hẻm đất/sỏi ×0,85 so với hẻm nhựa', () => { const r = { id: 'x', area: 'Tam Kỳ', ward: 'P', street: 'S', segment: 'a', ubndPrice: 1e6, oldNabPrice: 1e6, unitPrice: 50e6 }; const a = SV.calcFramework({ row: r, posKey: 'vt2_7' }), b = SV.calcFramework({ row: r, posKey: 'vt2_7', kSurf: 0.85 }); assert.ok(Math.abs(b.totalCoef / a.totalCoef - 0.85) < 1e-9); });
t('Quy định: hẻm phụ 0,90/0,85/0,80 và khoảng cách 0,95…0,80 nhân dồn', () => { const r = { id: 'x', area: 'Tam Kỳ', ward: 'P', street: 'S', segment: 'a', ubndPrice: 1e6, oldNabPrice: 1e6, unitPrice: 50e6 }; const f = SV.calcFramework({ row: r, posKey: 'vt3_4', kSub: 0.85, kDist: 0.9 }); assert.ok(Math.abs(f.totalCoef - 0.50 * 0.85 * 0.9) < 1e-9); });

t('setTimeFactor: tắt "Thời điểm" thì tổng điều chỉnh bỏ qua yếu tố đó, bật lại thì có', () => {
  const a = Object.assign(SV.defaultAdj(), { time: 5, location: 3 });
  eq(SV.adjTotal(a), 8); SV.setTimeFactor(false); eq(SV.ADJ_KEYS.length, 6); eq(SV.adjTotal(a), 3);
  SV.setTimeFactor(false); eq(SV.ADJ_KEYS.length, 6); SV.setTimeFactor(true); eq(SV.ADJ_KEYS.length, 7); eq(SV.adjTotal(a), 8); eq(SV.ADJ_KEYS[1], 'time');
});

t('emailKey: viết thường, dấu chấm đổi thành phẩy', () => { eq(SV.emailKey('  Anh.Vu@NamABank.com.vn '), 'anh,vu@namabank,com,vn'); eq(SV.emailKey(null), ''); });

console.log(`\nKết quả: ${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
