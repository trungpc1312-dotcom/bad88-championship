# Đặc tả BAD88 Championship 2026 (bản rà soát trước giải)

Mục tiêu đợt này: app chạy đúng và chắc chắn trong ngày 19/12/2026. **Không thêm tính năng.**
Nguồn: code hiện tại (commit 745e5ae) + deck giải (theo ghi chú trong code). Mục "Cần Trung chốt" là
những chỗ code chưa chắc khớp với luật giải.

## 1. Thể thức

- 34 VĐV: Danh sách 1 (17) ghép với Danh sách 2 (17) thành **17 đội** đôi hỗn hợp. Mỗi VĐV chỉ ở 1 đội.
- 4 bảng: A, B, C mỗi bảng 4 đội, D 5 đội. Vòng tròn một lượt trong bảng (bảng 4 đội: 6 trận, bảng 5: 10 trận; tổng 28 trận).
- Mỗi trận 1 set chạm 21.
- Xếp hạng bảng: thắng = 1 điểm. Bằng điểm: (1) đối đầu giữa các đội bằng điểm, (2) hiệu số, (3) tổng điểm ghi được. Ban tổ chức có thể sửa tay thứ hạng.
- Nhất, Nhì mỗi bảng vào tứ kết: TK1 A1–B2, TK2 C1–D2, TK3 B1–A2, TK4 D1–C2. BK1 = thắng TK1 vs thắng TK2, BK2 = thắng TK3 vs thắng TK4, rồi Chung kết.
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
- AC8. Khi vòng bảng chưa xong thì tứ kết hiện đội tạm tính (đánh dấu "tạm"); xong bảng thì đội chính thức.
- AC9. Đội thắng mỗi trận loại trực tiếp tự đi tiếp đúng nhánh; Chung kết có điểm thì hiện Vô địch và Á quân.
- AC10. Sửa tay thứ hạng hoặc đội trong trận loại trực tiếp thì nhánh đấu đi theo lựa chọn tay; "Tự động" trả về như cũ.

Đội
- AC11. Không thể xếp một VĐV vào 2 đội; không vượt số đội tối đa mỗi bảng.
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

## 3. Cần Trung chốt (Cổng 1)

- Q1. Luật điểm "chạm 21": hiện app chấp nhận mọi tỉ số có đội thắng ≥ 21 và ≤ 30 (vd 21–20, 25–10).
  Giải đánh **chạm 21 không deuce** (đội thắng đúng 21, đội thua ≤ 20) hay **deuce kiểu chuẩn** (thắng cách 2, tối đa 30–29)?
- Q2. Trận loại trực tiếp (tứ kết, bán kết, chung kết) có cùng luật điểm với vòng bảng không?
- Q3. Khi 3 đội bằng điểm và đối đầu vòng tròn (mỗi đội thắng 1), hiện app xét **hiệu số toàn bảng**.
  Luật giải là hiệu số toàn bảng hay chỉ tính các trận giữa 3 đội đó?

## 4. Ngoài phạm vi

Tính năng mới, đổi giao diện, đăng nhập/phân quyền, đổi cấu trúc dữ liệu Firebase.
