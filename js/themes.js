// Color themes. Each maps to the CSS variables in css/style.css.
// gold = primary color, orange = accent, ivory = main text, cream = soft text.
export const THEMES = [
  { id: 'dem-vang', name: 'Đêm Vàng', note: 'Theo deck giải', scheme: 'dark',
    bg: '#17130B', surface: '#221C12', surface2: '#2E2618', line: '#3E3424', gold: '#F5B700', goldDeep: '#C49304', goldDark: '#8A6410', orange: '#FF6B1A', ivory: '#FFFDF7', cream: '#FFF4D6', muted: '#A69C86', muted2: '#5A5346', onGold: '#17130B' },
  { id: 'kem-sang', name: 'Kem Sáng', note: 'Bản sáng của deck', scheme: 'light',
    bg: '#FFF4D6', surface: '#FFFDF7', surface2: '#F6E7BE', line: '#E8D7A8', gold: '#A87A00', goldDeep: '#8A6410', goldDark: '#E0B84A', orange: '#E2560A', ivory: '#17130B', cream: '#3A3020', muted: '#7A6E57', muted2: '#CBC3AB', onGold: '#FFFDF7' },
  { id: 'san-co', name: 'Sân Cỏ', note: 'Xanh sân, chanh neon', scheme: 'dark',
    bg: '#0C1F16', surface: '#132E21', surface2: '#1B3D2C', line: '#285039', gold: '#C6F432', goldDeep: '#A3CC1F', goldDark: '#5E7A12', orange: '#FFFFFF', ivory: '#F2FFF4', cream: '#D3EAD9', muted: '#8DAE98', muted2: '#3F5E4A', onGold: '#0C1F16' },
  { id: 'navy', name: 'Navy Thể Thao', note: 'Xanh navy, vàng nắng', scheme: 'dark',
    bg: '#0A1430', surface: '#111F45', surface2: '#192A58', line: '#26386C', gold: '#FFD23F', goldDeep: '#E0B21C', goldDark: '#7A6420', orange: '#3BA4FF', ivory: '#F5F8FF', cream: '#D6E0F7', muted: '#8C9BC2', muted2: '#3A4A78', onGold: '#0A1430' },
  { id: 'lua-do', name: 'Lửa Đỏ', note: 'Đỏ máu lửa, cháy hết mình', scheme: 'dark',
    bg: '#170909', surface: '#241010', surface2: '#321717', line: '#4A2222', gold: '#FF3B30', goldDeep: '#D92A20', goldDark: '#7A1E18', orange: '#FFB800', ivory: '#FFF7F5', cream: '#F5D9D4', muted: '#B08F8A', muted2: '#5C3B38', onGold: '#FFFFFF' },
  { id: 'tim-neon', name: 'Tím Neon', note: 'Không khí tiệc cuối năm', scheme: 'dark',
    bg: '#12071D', surface: '#1E0F31', surface2: '#2A1844', line: '#3D2560', gold: '#C084FC', goldDeep: '#A855F7', goldDark: '#5B2D8A', orange: '#2EF2C8', ivory: '#FBF7FF', cream: '#E4D6F5', muted: '#9E8DB8', muted2: '#4B3A66', onGold: '#12071D' },
  { id: 'xanh-trang', name: 'Trắng Xanh', note: 'Sáng, sạch, dễ đọc ngoài nắng', scheme: 'light',
    bg: '#F2F5FA', surface: '#FFFFFF', surface2: '#E6ECF5', line: '#D5DEEB', gold: '#1D4ED8', goldDeep: '#1E40AF', goldDark: '#93B4F5', orange: '#EA580C', ivory: '#0F172A', cream: '#334155', muted: '#64748B', muted2: '#CBD5E1', onGold: '#FFFFFF' },
  { id: 'hong', name: 'Hồng Pastel', note: 'Nhẹ nhàng, tươi vui', scheme: 'light',
    bg: '#FFF0F4', surface: '#FFFFFF', surface2: '#FCE1E9', line: '#F5CCD9', gold: '#DB2777', goldDeep: '#BE185D', goldDark: '#F4A3C3', orange: '#7C3AED', ivory: '#3A0F22', cream: '#5E2A40', muted: '#9A6A7E', muted2: '#E8BFD0', onGold: '#FFFFFF' },
  { id: 'hoang-hon', name: 'Hoàng Hôn', note: 'Cam ấm, kem nhạt', scheme: 'dark',
    bg: '#1B0F07', surface: '#29180B', surface2: '#382211', line: '#50331A', gold: '#FF8A00', goldDeep: '#E07400', goldDark: '#7A4410', orange: '#FFD166', ivory: '#FFF8F0', cream: '#F5DFC6', muted: '#B39A80', muted2: '#5E4630', onGold: '#1B0F07' },
  { id: 'than-chi', name: 'Than Chì', note: 'Tối giản đen trắng', scheme: 'dark',
    bg: '#0F1012', surface: '#1A1B1F', surface2: '#24262B', line: '#33363C', gold: '#F4F4F5', goldDeep: '#D4D4D8', goldDark: '#52525B', orange: '#22D3EE', ivory: '#FAFAFA', cream: '#D4D4D8', muted: '#8B8D94', muted2: '#45474D', onGold: '#0F1012' },
];

const VARS = {
  bg: '--bg', surface: '--surface', surface2: '--surface-2', line: '--line', gold: '--gold',
  goldDeep: '--gold-deep', goldDark: '--gold-dark', orange: '--orange', ivory: '--ivory',
  cream: '--cream', muted: '--muted', muted2: '--muted-2', onGold: '--on-gold',
};

export function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  const root = document.documentElement;
  for (const [k, v] of Object.entries(VARS)) root.style.setProperty(v, t[k]);
  root.style.colorScheme = t.scheme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bg);
  return t;
}
