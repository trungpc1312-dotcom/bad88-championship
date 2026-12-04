// Cấu hình Firebase (không phải mật khẩu; quyền truy cập do Firestore Rules quyết định).
// Để null thì app chạy ở chế độ thử (dữ liệu chỉ lưu trên máy).
export const firebaseConfig = {
  apiKey: 'AIzaSyDrmjmyTCiLi6eDcmZcmhxAMwaVySlUus0',
  authDomain: 'hcvn-badminton.firebaseapp.com',
  projectId: 'hcvn-badminton',
  storageBucket: 'hcvn-badminton.firebasestorage.app',
  messagingSenderId: '560864340747',
  appId: '1:560864340747:web:ec6b9204bc3e5d4367900e',
};

// Mã giải: đổi nếu muốn tạo một giải mới tách biệt dữ liệu.
export const TOURNAMENT_ID = 'bad88-2026';
