# BAD88 Championship 2026

App theo dõi giải cầu lông nội bộ BAD88 (đôi hỗn hợp, 19/12/2026, sân T-SMASH Thủ Đức).
Web app tĩnh, không cần build. Dữ liệu dùng chung qua Firebase Firestore; nếu chưa cấu hình
(`js/firebase-config.js` để `null`) thì chạy ở chế độ thử, lưu trên máy.

- Chạy thử trên máy: `python3 -m http.server` rồi mở http://localhost:8000
- Kiểm thử logic xếp hạng: `node tests/logic.test.mjs`
