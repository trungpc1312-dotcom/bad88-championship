# BAD88 Championship 2026 — hướng dẫn cho agent

App theo dõi giải cầu lông nội bộ BAD88 (đôi hỗn hợp, **19/12/2026**). Web app tĩnh, không build,
ES modules thuần. Dữ liệu dùng chung qua Firebase Firestore (`js/firebase-config.js`).
Người dùng: vài người nhập điểm bằng điện thoại (iPhone + Android), người chơi/khán giả xem trên điện thoại.

Đặc tả và tiêu chí nghiệm thu: `spec.md`. Bảng việc: `tasks.md`.

## Lệnh

- Test logic: `node tests/logic.test.mjs`
- Test giao diện (Playwright): `npm run test:e2e` (cần `npm ci` trước; trong sandbox không tải được
  trình duyệt thì đặt `CHROME_PATH=/usr/bin/google-chrome`)
- Tất cả: `npm test`
- Chạy tay: `python3 -m http.server 8123` rồi mở `http://localhost:8123/?test`

## Luật bắt buộc

1. **Không bao giờ ghi vào Firebase khi test.** Luôn mở app với `?test` trong URL: app dùng kho dữ liệu
   riêng trên máy (`bad88-test-*`), không tải Firebase, không đăng ký service worker.
   Ngoại lệ duy nhất: test mở app không có `?test` nhưng chặn MỌI request ra ngoài localhost và chặn
   service worker (xem `tests/e2e/sync.spec.mjs`), để kiểm tra màn hình "Chưa kết nối".
2. Chỉ sửa file trong vùng được giao ở `tasks.md`. File dùng chung (`js/logic.js` API công khai,
   `js/store.js`, `spec.md`, `CLAUDE.md`) chỉ agent chính sửa, trừ khi task ghi rõ.
3. Giữ nguyên giao diện và cách dùng hiện tại. Thay đổi giao diện chỉ khi task ghi rõ.
4. Sửa file trong danh sách `SHELL` của `sw.js` thì tăng số `CACHE` (vd `bad88-v8` → `bad88-v9`).
5. Mỗi bug sửa xong phải có ít nhất 1 test chặn bug đó quay lại (logic → `tests/logic.test.mjs`,
   giao diện → `tests/e2e/`).
6. Giá trị hiển thị từ dữ liệu luôn qua `esc()` trước khi ghép vào HTML.
7. **Đóng băng code từ 16/12/2026**: sau ngày này chỉ sửa lỗi Nặng, có Trung duyệt.

## Điều kiện "Xong" của mỗi phần việc

- Đạt đúng tiêu chí nghiệm thu được giao (mã AC trong `spec.md`)
- Chỉ sửa file trong vùng của mình
- `npm test` đạt, dán phần cuối kết quả vào báo cáo
- Không vỡ bố cục ở khổ 360px và 390px, không lỗi console
- Ghi chú ngắn: đã làm gì, giả định gì

## Mức độ lỗi

- **Nặng**: sai thứ hạng/nhánh đấu, mất hoặc ghi sai điểm, app treo/trắng trang, lộ/ghi đè dữ liệu
- **Vừa**: vỡ bố cục trên điện thoại, dễ bấm nhầm khi nhập điểm, thông báo sai, lỗi khi mất mạng
- **Nhẹ**: chữ, màu, khoảng cách, gợi ý cải thiện cách dùng → chỉ liệt kê, không tự sửa

## Bài học (cập nhật sau mỗi đợt)

- Agent chạy song song phải dùng cổng test riêng: `PW_PORT=<số> npm test`. Dùng chung cổng 8123 thì
  `reuseExistingServer` có thể chạy test nhầm sang code của worktree khác.
- Firestore không lưu được mảng lồng mảng (`[[15,10],…]`): dùng mảng object (`[{a:15,b:10}]`).
  Chế độ `?test` không phát hiện lỗi này vì lưu trên máy → với dữ liệu mới, kiểm tra kiểu Firestore hỗ trợ.
- Quy tắc Firestore của dự án `hcvn-badminton` dùng chung với app hcvn-badminton (`app/data`, `meta/leader`).
  Sửa quy tắc phải giữ phần đó; bản đang chạy lưu ở `firestore.rules`.
- Không đổi kích thước viewport trong test chạy trên iPhone Safari giả lập: WebKit mobile coi thanh tab
  cố định là "ngoài màn hình" → test treo, không phải lỗi app.
