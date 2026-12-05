# Bảng việc — đợt rà soát trước giải (nhánh `harden`)

| # | Việc | Agent | Vùng file | Trạng thái |
|---|------|-------|-----------|------------|
| 0 | Bộ khung: CLAUDE.md, spec.md, agents, chế độ `?test`, Playwright, CI | Agent chính | toàn repo | Xong |
| 1 | Test giao diện tự động 360/390px, báo lỗi (12 lỗi) | Tester | `tests/e2e/` | Xong |
| 2 | Rà code đối chiếu spec.md, báo lỗi (25 lỗi) | Reviewer | (chỉ đọc) | Xong |
| 3 | Sửa lỗi Nặng/Vừa + AC20 (3 set) | Builder ×5 | theo từng lỗi | Xong |
| 4 | Ghép, test toàn bộ, bản thử (Cổng 2), quy tắc Firestore | Agent chính | — | Xong |
| 5 | Lỗi Nhẹ Trung chọn | Builder | — | Chờ Trung |
