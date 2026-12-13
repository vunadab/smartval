# SmartVal Pro v5.2 — Hướng dẫn triển khai

## 0. Nguyên tắc
- v5.2 là bản MỚI, không đụng v5.1. **Không dùng lại dự án Firebase của v5.1** và **không chuyển dữ liệu cloud v5.1 sang** (có TSSS demo, tọa độ ngẫu nhiên).
- Không đưa `nab-2026-seed.json` (Khung giá nội bộ NAB) lên GitHub công khai. Chỉ nạp qua nút Import của Admin.
- Thư mục `_kiem-thu/` chỉ để kiểm thử, KHÔNG đưa lên GitHub Pages.

## 1. Tạo Firebase mới
1. Firebase Console → tạo dự án mới → Build → **Realtime Database** (chọn vùng asia-southeast1) → Start in locked mode.
2. Build → **Authentication** → bật **Email/Password**. **Tắt "Cho phép đăng ký"** (Settings → User actions → bỏ chọn *Enable create (sign-up)*). Tự tạo tài khoản từng chuyên viên ở tab Users.
3. Project settings → Your apps → Web → copy `firebaseConfig` dán vào `js/firebase-config.js`.

## 2. Cấp quyền theo EMAIL (đặt trong Firebase, app không tự cấp được)
Trong Realtime Database tạo `smartval_acl/roles`, mỗi dòng là `email : vai trò`. Email viết thường, mọi dấu chấm đổi thành dấu phẩy (Firebase không cho dấu chấm trong khóa), ví dụ `anh,vu@namabank,com,vn : "admin"`. Vai trò: `admin` (Admin, Trưởng phòng) hoặc `staff` (chuyên viên). Nhập cả danh sách bằng `acl-roles-mau.json` (Import JSON ở trang gốc khi Database còn trống). Chi tiết có hình minh họa: file PDF `Huong-dan-trien-khai-SmartVal-v522.pdf`.

## 3. Đăng Rules
Realtime Database → Rules → dán toàn bộ `firebase-rules.json` → Publish.
> Rules chưa được chạy thử trên Firebase Emulator trong quá trình build. Sau khi publish, hãy tự test bằng "Rules Playground": (1) chưa đăng nhập đọc `smartval_prod/comparables` → phải bị từ chối; (2) staff ghi `smartval_prod/framework` → từ chối; (3) staff sửa bản ghi do người khác tạo → từ chối.

## 4. Gemini key
- Admin nhập key ở tab "Khung giá & Cloud". Key được lưu ở `smartval_prod/config/geminiKey` — **mọi tài khoản có quyền đều đọc được** (rủi ro còn lại).
- Bắt buộc: Google AI Studio / Cloud Console → hạn chế key theo **HTTP referrer** (domain GitHub Pages của anh) và đặt hạn mức.
- Cách triệt để hơn (về sau): Cloud Function làm proxy, key không xuống trình duyệt.

## 5. Nạp Khung giá
Admin đăng nhập → tab Khung giá → Import → chọn `nab-2026-seed.json` hoặc file Excel KGĐC → đọc bảng tóm tắt → Xác nhận.

## 6. Triển khai
Đưa toàn bộ thư mục (trừ `_kiem-thu/`) lên GitHub Pages (HTTPS). Mở trên điện thoại → "Thêm vào màn hình chính".
Chạy thử cục bộ: `python3 -m http.server` rồi mở http://localhost:8000 (không cấu hình Firebase = chế độ cục bộ).

## 7. Cần Trưởng phòng xác nhận trước khi dùng chính thức
- Ma trận hệ số hẻm, ngưỡng kiêng kỵ 30 m / 50 m (mồ mả, đền miếu / nghĩa địa), LTV 70% — đối chiếu quy định NAB.
- Yếu tố điều chỉnh "Thời điểm" là mục thêm mới — đối chiếu biểu mẫu BM-TD.VBLQC.01.88.
- 2 đoạn đường trùng hệt (ha-57/58 Sư Vạn Hạnh, ha-71/72 Tống Văn Sương) chỉ khác giá UBND; 8 dòng NAB ≈ 4–5 lần UBND (Bến Trễ, Cồn Tập, Trà Quế, Đồng Nà, Lê Hồng Phong…) — rà lại số liệu gốc.

## 8. Từ v5.2.2
- Phân quyền theo email (xem mục 2), thay cho UID.
- Quét OSM hỏi xác nhận một lần mỗi phiên; Admin bật/tắt yếu tố "Thời điểm".
- Gói `smartval-pro-v522-deploy.zip` chỉ chứa phần được phép đưa lên GitHub Pages (không seed, không `_kiem-thu/`, không file cấp quyền).
- Rules dùng `auth.token.email` — BẮT BUỘC thử ca "email có dấu chấm" trong Rules Playground (bước 8 của PDF) trước khi cho cả phòng dùng.
