// Starting data taken from the tournament deck (BAD88 Internal Championship 2026, lần 3).
import { shortName, GROUP_SIZE } from './logic.js';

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

// Official draw announced 07/12/2026: [list-1 player, list-2 player] per team, names as BTC
// wrote them (they become the short names shown in the app). Player b17 (Hà Anh Tuấn) is not
// in the draw; Chị Hương plays in their place.
const RENAME = { b17: { name: 'Hương', short: 'Chị Hương' } };
export const OFFICIAL_DRAW = {
  A: [['a06', 'Tiến Nam', 'b06', 'Trinh'], ['a13', 'Thuận', 'b03', 'Trang'], ['a10', 'Trung', 'b10', 'Hoá'], ['a16', 'Dương', 'b01', 'Bự']],
  B: [['a11', 'Phong Hý', 'b11', 'Chị Ngân'], ['a03', 'Bảo', 'b04', 'Thư'], ['a09', 'Hiếu', 'b09', 'Chị Uyên'], ['a01', 'Minh', 'b07', 'X Giao'], ['a17', 'Duy Ân', 'b08', 'Ngọc Anh']],
  C: [['a15', 'Anh Bình', 'b15', 'Hoàng Nam'], ['a04', 'Nguyên', 'b16', 'Đạt'], ['a14', 'Hoàng Thái', 'b14', 'Tuấn Anh Uw']],
  D: [['a07', 'Trí Lõ', 'b17', 'Chị Hương'], ['a12', 'Nam 3U', 'b12', 'Bạn Nam'], ['a02', 'Thầy Thái', 'b05', 'Nga'], ['a05', 'Nhật', 'b13', 'Minh Trang'], ['a08', 'Dương Lý', 'b02', 'Thi']],
};

// Players (with the draw's short names) and teams for the official draw. Players missing
// from the current list are recreated from the seed list.
export function officialDraw(state) {
  const base = seedState().players;
  const players = JSON.parse(JSON.stringify(state.players || {}));
  const teams = {};
  let k = 0;
  for (const [g, list] of Object.entries(OFFICIAL_DRAW)) {
    list.forEach(([p1, s1, p2, s2], i) => {
      k++;
      for (const [pid, short] of [[p1, s1], [p2, s2]]) {
        players[pid] = { ...(players[pid] || base[pid]), ...(RENAME[pid] || {}), short };
      }
      teams[`t${String(k).padStart(2, '0')}`] = { p1, p2, group: g, order: i + 1 };
    });
  }
  return { players, teams };
}

// Random test draw: pairs list 1 with list 2, group sizes as GROUP_SIZE (4/5/3/5).
export function testTeams(state) {
  const l1 = Object.keys(state.players).filter((k) => state.players[k].list === 1);
  const l2 = Object.keys(state.players).filter((k) => state.players[k].list === 2);
  const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const s1 = shuffle(l1);
  const s2 = shuffle(l2);
  const sizes = GROUP_SIZE;
  const teams = {};
  let k = 0;
  for (const g of Object.keys(sizes)) {
    for (let i = 0; i < sizes[g] && k < Math.min(s1.length, s2.length); i++, k++) {
      teams[`t${String(k + 1).padStart(2, '0')}`] = { p1: s1[k], p2: s2[k], group: g, order: i + 1 };
    }
  }
  return teams;
}
