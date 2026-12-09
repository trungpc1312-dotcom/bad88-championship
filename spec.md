# Đặc tả BAD88 Championship 2026 (bản rà soát trước giải)

Mục tiêu đợt này: app chạy đúng và chắc chắn trong ngày 19/12/2026. **Không thêm tính năng.**
Nguồn: code hiện tại (commit 745e5ae) + deck giải (theo ghi chú trong code). Mục "Cần Trung chốt" là
những chỗ code chưa chắc khớp với luật giải.

## 1. Thể thức

- 34 VĐV: Danh sách 1 (17) ghép với Danh sách 2 (17) thành **17 đội** đôi hỗn hợp. Mỗi VĐV chỉ ở 1 đội.
- 4 bảng theo kết quả bốc thăm 07/12/2026: **A 4 đội, B 5, C 3, D 5**. Vòng tròn một lượt trong bảng
  (bảng 3 đội: 3 trận, 4 đội: 6, 5 đội: 10; tổng 29 trận). Danh sách đội: `OFFICIAL_DRAW` trong `js/seed.js`,
  nạp vào app bằng nút "Nạp kết quả bốc thăm chính thức" (tab Đội, phải gõ XOA, khôi phục được).
- Vòng bảng + tứ kết: 1 set chạm 21 (không deuce). Bán kết + chung kết: 3 set chạm 15 (xem Q2).
- Xếp hạng bảng: thắng = 1 điểm. Bằng điểm: (1) đối đầu giữa các đội bằng điểm, (2) hiệu số, (3) tổng điểm ghi được. Ban tổ chức có thể sửa tay thứ hạng.
- 8 đội vào vòng loại trực tiếp (Trung gọi là "vòng 1/8", app ghi Tứ kết): Nhất + Nhì bảng A, B, D; Nhất bảng C;
  và **đội hạng 3 tốt nhất của bảng B và D** (hai bảng cùng 5 đội, cùng 4 trận). So hạng 3: điểm, rồi hiệu số,
  rồi tổng điểm ghi được (không có đối đầu vì khác bảng). Vẫn bằng hết: app hiện đội bảng B kèm cảnh báo,
  BTC chọn tay ở Tứ kết 1.
- Cặp đấu (Trung chốt 09/12, nhánh A–C và B–D): Hạng 3 tốt nhất B/D được tính là Nhì bảng C.
  TK1 A1–Hạng 3 tốt nhất B/D (Nhì C), TK2 C1–A2, TK3 B1–D2, TK4 D1–B2. BK1 = thắng TK1 vs thắng TK2 (nhánh A–C),
  BK2 = thắng TK3 vs thắng TK4 (nhánh B–D), rồi Chung kết. Hai đội cùng bảng không gặp nhau ở trận đầu;
  Nhất và Nhì cùng bảng có thể gặp lại ở Bán kết (Trung đã biết và chấp nhận).
- Giải thưởng hiển thị: Vô địch 1.000.000đ + HCV, Á quân 700.000đ.

## 2. Tiêu chí nghiệm thu (AC)

Nhập điểm
- AC1. Khi nhập điểm hợp lệ cho một trận bảng thì điểm hiện ngay ở trận đó, bảng xếp hạng và "Kết quả mới nhất".
- AC2. Khi nhập điểm không hợp lệ (bằng nhau, thiếu, ngoài 0–30, đội thắng chưa tới 21) thì không lưu và báo lỗi rõ trong khung nhập.
- AC3. Khi sửa điểm một trận đã có điểm thì điểm mới thay điểm cũ, lịch sử ghi cả điểm trước.
- AC4. Khi xóa kết quả một trận thì trận trở về "Nhập điểm" và bảng xếp hạng tính lại.
- AC5. Khi hai người cùng nhập điểm cho hai trận khác nhau gần như cùng lúc thì cả hai điểm đều được giữ.
- AC6. Khi mất mạng lúc nhập điểm thì app báo rõ, điểm vẫn lưu trên máy và tự gửi khi có mạng lại.

Xếp hạng và nhánh đấu
- AC7. Bảng xếp hạng tính đúng theo mục 1, kể cả 2 hoặc 3 đội bằng điểm.
- AC8. Khi vòng bảng chưa xong thì tứ kết ghi vị trí vòng bảng (Nhất A, Nhì B, Hạng 3 tốt nhất B/D…), không hiện
  tên đội tạm (Trung chốt 08/12); xong bảng thì hiện tên đội chính thức.
  Đội hạng 3 tốt nhất B/D chỉ chính thức khi cả bảng B và D xong.
- AC9. Đội thắng mỗi trận loại trực tiếp tự đi tiếp đúng nhánh; Chung kết có điểm thì hiện Vô địch và Á quân.
- AC10. Sửa tay thứ hạng hoặc đội trong trận loại trực tiếp thì nhánh đấu đi theo lựa chọn tay; "Tự động" trả về như cũ.

Đội
- AC11. Không thể xếp một VĐV vào 2 đội; không vượt số đội tối đa mỗi bảng (A 4, B 5, C 3, D 5).
- AC12. Xóa một đội thì các trận của đội không còn tính, app không lỗi.

Lịch sử và an toàn dữ liệu
- AC13. Mọi thay đổi điểm/đội/thứ hạng đều vào Lịch sử và khôi phục được.
- AC14. Thao tác xóa hàng loạt (tạo dữ liệu thử, xóa toàn bộ) phải gõ chữ XOA để xác nhận.
- AC15. Tên VĐV/người nhập có ký tự đặc biệt (`<`, `&`, `"`) hiển thị đúng, không chạy thành mã.

Hiển thị và vận hành
- AC16. Ở khổ 360px và 390px: không cuộn ngang, chữ không bị cắt mất thông tin, nút đủ lớn để bấm (≥ 40px).
- AC17. Không có lỗi trong console khi dùng các luồng chính.
- AC18. Khi có bản mới trên GitHub Pages thì người dùng thấy bản mới ở lần mở kế tiếp; app vẫn mở được khi mất mạng.
- AC19. Copy kết quả gửi nhóm chat và tải file Excel cho nội dung đúng với dữ liệu.

## 3. Quyết định của Trung (Cổng 1 — đã duyệt 05/12/2026)

- Q1. ✅ Đã chốt (05/12): **chạm 21 không deuce** — đội thắng đúng 21 điểm, đội thua 0–20.
  App hiện chấp nhận 21–20 tới 30–x là SAI so với luật này → AC2 áp dụng luật mới.
- Q2. ✅ Đã chốt (05/12): vòng bảng + tứ kết: **1 set chạm 21**. Bán kết + chung kết: **3 set chạm 15**
  (thắng 2 set là thắng trận; giả định không deuce: thắng set đúng 15, thua 0–14).
  App hiện chỉ nhập được 1 tỉ số cho mọi trận loại trực tiếp → thiếu, xếp **Nặng** (AC20).
  - AC20. Khi nhập bán kết/chung kết thì nhập được điểm từng set (2 hoặc 3 set); đội thắng 2 set là thắng trận
    và đi tiếp; set 3 chỉ nhập khi sau 2 set hòa 1–1; hiển thị tỉ số set (vd 2–1) kèm điểm từng set.
    Copy kết quả/Excel ghi đủ điểm từng set. Dữ liệu cũ dạng 1 tỉ số vẫn đọc được.
- Q3. ✅ Đã chốt (05/12): 3 đội bằng điểm, đối đầu vòng tròn → xét **hiệu số toàn bảng** (như app đang làm),
  rồi tổng điểm ghi được.

## 4. Ngoài phạm vi

Tính năng mới, đổi giao diện, đăng nhập/phân quyền, đổi cấu trúc dữ liệu Firebase.
