// Starting data taken from the tournament deck (BAD88 Internal Championship 2026, lần 3).
import { shortName } from './logic.js';

const LIST1 = [
  'Hồ Văn Minh', 'Phạm Việt Thái', 'Trần Gia Bảo', 'Phan Nguyễn Khôi Nguyên', 'Nguyễn Quang Nhật',
  'Nguyễn Huỳnh Tiến Nam', 'Trần Lê Thiên Trí', 'Lý Thanh Dương', 'Trần Huỳnh Minh Hiếu', 'Phùng Chí Trung',
  'Lê Thanh Phong', 'Phạm Thanh Nam', 'Trần Minh Thuận', 'Dương Hoàng Thái', 'Vũ Văn Bình',
  'Hùng Dương', 'Nguyễn Huỳnh Duy Ân',
];
const LIST2 = [
  'Tôn Nữ Vân Anh (Bự êu)', 'Nguyễn Bảo Thi', 'Trần Thị Minh Trang', 'Lê Anh Thư', 'Bùi Phương Nga',
  'Phạm Tố Trinh', 'Xuân Giao', 'Võ Hoàng Ngọc Anh', 'Lâm Diệu Uyên', 'Nguyễn Thị Hóa',
  'Nguyễn Thị Bảo Ngân', 'Bạn Nam', 'Nguyễn Minh Trang', 'Hoàng Tuấn Anh', 'Hoàng Nam',
  'Lê Tiến Đạt', 'Hà Anh Tuấn',
];

export function seedState() {
  const players = {};
  LIST1.forEach((name, i) => {
    players[`a${String(i + 1).padStart(2, '0')}`] = { name, short: shortName(name), list: 1 };
  });
  LIST2.forEach((name, i) => {
    players[`b${String(i + 1).padStart(2, '0')}`] = { name, short: shortName(name), list: 2 };
  });
  return {
    info: {
      name: 'BAD88 Championship 2026',
      date: '2026-12-19',
      start: '13:30',
      venue: 'Sân T-SMASH · Thủ Đức',
    },
    players,
    teams: {},
    scores: {},
    rankOverride: {},
  };
}

// Random test draw: pairs list 1 with list 2, groups of 4/4/4/5.
export function testTeams(state) {
  const l1 = Object.keys(state.players).filter((k) => state.players[k].list === 1);
  const l2 = Object.keys(state.players).filter((k) => state.players[k].list === 2);
  const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const s1 = shuffle(l1);
  const s2 = shuffle(l2);
  const sizes = { A: 4, B: 4, C: 4, D: 5 };
  const teams = {};
  let k = 0;
  for (const g of Object.keys(sizes)) {
    for (let i = 0; i < sizes[g] && k < Math.min(s1.length, s2.length); i++, k++) {
      teams[`t${String(k + 1).padStart(2, '0')}`] = { p1: s1[k], p2: s2[k], group: g, order: i + 1 };
    }
  }
  return teams;
}
