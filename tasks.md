# Bảng việc — đợt rà soát trước giải (nhánh `harden`)

| # | Việc | Agent | Vùng file | Trạng thái |
|---|------|-------|-----------|------------|
| 0 | Bộ khung: CLAUDE.md, spec.md, agents, chế độ `?test`, Playwright, CI | Agent chính | toàn repo | Xong |
| 1 | Test giao diện tự động 360/390px, báo lỗi | Tester | `tests/e2e/` | Đang làm |
| 2 | Rà code đối chiếu spec.md, báo lỗi | Reviewer | (chỉ đọc) | Đang làm |
| 3 | Sửa lỗi Nặng/Vừa | Builder ×N | theo từng lỗi | Chờ |
| 4 | Ghép, test toàn bộ, bản thử (Cổng 2) | Agent chính | — | Chờ |
