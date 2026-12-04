import {
  GROUPS, QUARTERS, matchKey, scoreFor, teamLabel, teamsInGroup, groupMatches,
  standings, groupProgress, qualifier, validateScore, shortName,
} from './logic.js';
import { createStore, DELETE } from './store.js';
import { seedState, testTeams } from './seed.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

let store;
let state = seedState();
let ui = {
  tab: lsGet('bad88-tab', 'home'),
  group: lsGet('bad88-group', 'A'),
};

const ICON = {
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  shuttle: '<svg viewBox="0 0 48 48"><circle cx="24" cy="38" r="6"/><path d="M19 34L10 8h28l-9 26M16 8l5 26M32 8l-5 26M12 16h24M14 24h20"/></svg>',
};

// ---------- helpers ----------
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), 2200);
}

function openSheet(html, onMount) {
  const sheet = $('#sheet');
  $('.sheet-panel', sheet).innerHTML = html;
  sheet.hidden = false;
  onMount?.($('.sheet-panel', sheet));
}
function closeSheet() { $('#sheet').hidden = true; render(); }

function myName() { return lsGet('bad88-name', ''); }

function fmtTime(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

// ---------- views ----------
function viewHome() {
  const { total, done } = groupProgress(state);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const info = state.info || {};
  const start = new Date(`${info.date}T${info.start}:00+07:00`);
  const diff = start - Date.now();
  let cd = '';
  if (diff > 0) {
    const days = Math.floor(diff / 86400000);
    const hrs = Math.floor((diff % 86400000) / 3600000);
    cd = days > 0 ? `Còn ${days} ngày ${hrs} giờ` : `Còn ${hrs} giờ ${Math.floor((diff % 3600000) / 60000)} phút`;
  } else if (done < total || !total) cd = 'Giải đang diễn ra';

  const recent = [];
  for (const g of GROUPS) for (const m of groupMatches(state, g)) if (m.score) recent.push(m);
  recent.sort((a, b) => (b.score.at || 0) - (a.score.at || 0));

  const next = [];
  for (const g of GROUPS) {
    const m = groupMatches(state, g).find((x) => !x.score);
    if (m) next.push(m);
  }

  const teamCount = Object.keys(state.teams || {}).length;

  return `
    ${store.mode === 'local' ? '<div class="banner">Đang chạy chế độ thử: dữ liệu chỉ lưu trên máy này cho tới khi kết nối Firebase.</div>' : ''}
    <section class="card hero">
      <div class="eyebrow">Giải nội bộ thường niên · Lần 3</div>
      <div class="title">BAD88 Internal Championship 2026</div>
      <div class="slogan">“Trẻ người – Nonstop”</div>
      <div class="hero-facts">
        <div class="fact"><b>${esc(info.start)}</b><span>Thứ Bảy 19.12.2026</span></div>
        <div class="fact"><b>Đôi hỗn hợp</b><span>${esc(info.venue)}</span></div>
      </div>
      ${cd ? `<div class="countdown">${cd}</div>` : ''}
    </section>

    <h2>Vòng bảng</h2>
    <div class="card">
      <div class="row" style="align-items:baseline">
        <div><b style="font-size:22px">${done}</b><span class="muted"> / ${total} trận</span></div>
        <div style="text-align:right" class="muted small">${teamCount} đội · 4 bảng</div>
      </div>
      <div class="progress"><i style="width:${pct}%"></i></div>
    </div>

    ${next.length ? `<h2>Trận kế tiếp mỗi bảng</h2>${next.map(matchCard).join('')}` : ''}

    <h2>Kết quả mới nhất</h2>
    <div class="card">
      ${recent.length ? recent.slice(0, 6).map((m) => `
        <div class="recent">
          <span><span class="tag gold">${m.group}</span> ${esc(teamLabel(state, m.a))} <span class="muted">vs</span> ${esc(teamLabel(state, m.b))}</span>
          <b>${m.score.a}–${m.score.b}</b>
        </div>`).join('') : `<div class="empty">${ICON.shuttle}<div>Chưa có trận nào kết thúc</div></div>`}
    </div>`;
}

function matchCard(m) {
  const s = m.score;
  const aw = s && s.a > s.b;
  const bw = s && s.b > s.a;
  return `
    <button class="match ${s ? 'done' : ''}" data-match="${m.a}|${m.b}|${m.group}">
      <span class="side ${s ? (aw ? 'win' : 'lose') : ''}">${esc(teamLabel(state, m.a))}</span>
      <span class="mid">
        <span class="no">Bảng ${m.group} · Trận ${m.no}</span>
        ${s ? `<span class="score">${s.a}–${s.b}</span>` : '<span class="enter">Nhập điểm</span>'}
      </span>
      <span class="side r ${s ? (bw ? 'win' : 'lose') : ''}">${esc(teamLabel(state, m.b))}</span>
    </button>`;
}

function viewGroups() {
  const g = ui.group;
  const st = standings(state, g);
  const ms = groupMatches(state, g);
  const seg = GROUPS.map((x) => {
    const n = teamsInGroup(state, x).length;
    return `<button data-group="${x}" class="${x === g ? 'active' : ''}">${x}<small>${n} đội</small></button>`;
  }).join('');

  if (!st.rows.length) {
    return `<div class="seg">${seg}</div>
      <div class="card" style="margin-top:14px"><div class="empty">${ICON.shuttle}
      <div>Bảng ${g} chưa có đội.</div><div class="small" style="margin-top:6px">Nhập kết quả bốc thăm ở tab <b>Đội</b>.</div></div></div>`;
  }

  return `
    <div class="seg">${seg}</div>
    <h2>Bảng xếp hạng ${g}${st.done ? ' · <span class="tag gold">Đã xong</span>' : ''}</h2>
    <div class="card">
      <table class="st">
        <thead><tr><th>#</th><th>Đội</th><th>Tr</th><th>T</th><th>B</th><th>HS</th><th>Đ</th></tr></thead>
        <tbody>
          ${st.rows.map((r) => `
            <tr class="${r.rank <= 2 ? 'q' : ''}">
              <td><span class="rank">${r.rank}</span></td>
              <td class="team">${esc(teamLabel(state, r.id))}</td>
              <td>${r.played}</td><td>${r.won}</td><td>${r.lost}</td>
              <td>${r.diff > 0 ? '+' : ''}${r.diff}</td>
              <td class="pts">${r.pts}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      <div class="legend"><span class="rank"></span> Nhất, Nhì vào tứ kết · Bằng điểm xét đối đầu, rồi hiệu số</div>
    </div>
    <h2>Các trận bảng ${g} (${ms.filter((m) => m.score).length}/${ms.length})</h2>
    ${ms.map(matchCard).join('')}`;
}

function viewBracket() {
  const slot = (g, p) => {
    const q = qualifier(state, g, p);
    return `<div class="slot"><span class="seed">${p === 1 ? 'Nhất' : 'Nhì'} ${g}</span>
      <span class="name">${q.teamId ? esc(teamLabel(state, q.teamId)) : '<span class="muted">Chờ vòng bảng</span>'}
      ${q.teamId && !q.final ? ' <span class="tag orange">tạm</span>' : ''}</span></div>`;
  };
  return `
    <div class="banner">Nhánh đấu tự điền đội theo bảng xếp hạng. Nhập điểm tứ kết, bán kết, chung kết sẽ có ở giai đoạn 2.</div>
    <h2>Tứ kết</h2>
    ${QUARTERS.map((q) => `<div class="card"><div class="small muted" style="margin-bottom:4px">${q.label}</div>${slot(...q.a)}${slot(...q.b)}</div>`).join('')}
    <h2>Bán kết</h2>
    <div class="card"><div class="slot"><span class="seed">Bán kết 1</span><span class="name muted">Thắng TK1 – Thắng TK2</span></div>
    <div class="slot"><span class="seed">Bán kết 2</span><span class="name muted">Thắng TK3 – Thắng TK4</span></div></div>
    <h2>Chung kết</h2>
    <div class="card"><div class="slot"><span class="seed">Chung kết</span><span class="name muted">Thắng BK1 – Thắng BK2</span></div>
    <div class="small muted" style="margin-top:8px">Vô địch 1.000.000đ + HCV · Á quân 700.000đ</div></div>`;
}

function viewTeams() {
  const teams = state.teams || {};
  const used = new Set(Object.values(teams).flatMap((t) => [t.p1, t.p2]));
  const players = Object.entries(state.players || {});
  const list = (n) => players.filter(([, p]) => p.list === n)
    .map(([id, p]) => `<li class="${used.has(id) ? 'used' : ''}"><button class="linkish" data-player="${id}" style="all:unset;cursor:pointer">${esc(p.short || shortName(p.name))}</button></li>`).join('');

  const groupBlocks = GROUPS.map((g) => {
    const ids = teamsInGroup(state, g);
    return `<div class="card">
      <div class="row" style="align-items:center"><b>Bảng ${g}</b><span class="muted small" style="text-align:right">${ids.length} đội</span></div>
      ${ids.length ? ids.map((id) => {
        const t = teams[id];
        return `<div class="team-row">
          <span class="gbadge">${g}${t.order ?? ''}</span>
          <div class="names"><b>${esc(teamLabel(state, id))}</b>
          <span>${esc(state.players[t.p1]?.name)} · ${esc(state.players[t.p2]?.name)}</span></div>
          <button class="icon-btn" data-edit-team="${id}" aria-label="Sửa đội">${ICON.edit}</button>
        </div>`;
      }).join('') : '<div class="muted small" style="padding-top:8px">Chưa có đội</div>'}
    </div>`;
  }).join('');

  return `
    <button class="btn primary block" data-add-team>${ICON.plus.replace('<svg', '<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"')} Thêm đội (kết quả bốc thăm)</button>
    <h2>Đội theo bảng · ${Object.keys(teams).length}/17</h2>
    ${groupBlocks}
    <h2>Vận động viên · ${players.length}</h2>
    <div class="card">
      <div class="small muted" style="margin-bottom:8px">Chạm vào tên để sửa tên gọi tắt. Tên mờ là đã có đội.</div>
      <div class="row" style="align-items:flex-start">
        <div><div class="small" style="color:var(--gold);font-weight:700;margin-bottom:4px">Danh sách 1</div><ul class="players" style="columns:1">${list(1)}</ul></div>
        <div><div class="small" style="color:var(--gold);font-weight:700;margin-bottom:4px">Danh sách 2</div><ul class="players" style="columns:1">${list(2)}</ul></div>
      </div>
    </div>
    <h2>Cài đặt</h2>
    <div class="card stack">
      <label class="field"><span>Tên của bạn (ghi vào lịch sử khi nhập điểm)</span>
        <input id="my-name" value="${esc(myName())}" placeholder="Ví dụ: Trung"></label>
      <button class="btn block" data-test-data>Tạo dữ liệu thử (bốc thăm ngẫu nhiên)</button>
      <button class="btn danger block" data-reset>Xóa toàn bộ đội và điểm</button>
    </div>`;
}

function render() {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));
  const v = { home: viewHome, groups: viewGroups, bracket: viewBracket, teams: viewTeams }[ui.tab] || viewHome;
  const scrollY = window.scrollY;
  $('#view').innerHTML = v();
  window.scrollTo(0, scrollY);
}

// ---------- sheets ----------
function scoreSheet(a, b, g) {
  const sc = scoreFor(state.scores, a, b);
  const la = teamLabel(state, a);
  const lb = teamLabel(state, b);
  openSheet(`
    <h3>Bảng ${g}</h3>
    <div class="sub">1 set, chạm 21</div>
    <div class="score-entry">
      <div><label for="sa">${esc(la)}</label><input id="sa" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${sc ? sc.a : ''}">
        <div class="quick"><button data-q="sa">21</button></div></div>
      <div class="dash">–</div>
      <div><label for="sb">${esc(lb)}</label><input id="sb" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${sc ? sc.b : ''}">
        <div class="quick"><button data-q="sb">21</button></div></div>
    </div>
    <label class="field"><span>Người nhập</span><input id="by" value="${esc(myName())}" placeholder="Tên bạn (không bắt buộc)"></label>
    <div class="err" id="err"></div>
    <div class="stack">
      <button class="btn primary block" id="save">Lưu kết quả</button>
      ${sc ? '<button class="btn danger block" id="clear">Xóa kết quả trận này</button>' : ''}
      <button class="btn block" data-close>Hủy</button>
    </div>
    ${sc?.at ? `<div class="small muted" style="margin-top:12px;text-align:center">Nhập lúc ${fmtTime(sc.at)}${sc.by ? ` bởi ${esc(sc.by)}` : ''}</div>` : ''}
  `, (p) => {
    p.querySelectorAll('[data-q]').forEach((btn) => btn.onclick = () => { $(`#${btn.dataset.q}`, p).value = 21; });
    if (!sc) setTimeout(() => $('#sa', p).focus(), 50);
    const key = matchKey(a, b);
    const prev = state.scores?.[key] ?? null;
    $('#save', p).onclick = async () => {
      const va = parseInt($('#sa', p).value, 10);
      const vb = parseInt($('#sb', p).value, 10);
      const err = validateScore(va, vb);
      if (err) { $('#err', p).textContent = err; return; }
      const by = $('#by', p).value.trim();
      if (by) lsSet('bad88-name', by);
      const [s1, s2] = a < b ? [va, vb] : [vb, va];
      const val = { s1, s2, at: Date.now(), by };
      closeSheet();
      try {
        await store.update({ [`scores.${key}`]: val });
        await store.log({ by, text: `Bảng ${g}: ${la} ${va}–${vb} ${lb}${prev ? ` (trước: ${a < b ? prev.s1 : prev.s2}–${a < b ? prev.s2 : prev.s1})` : ''}`, path: `scores.${key}`, prev });
        toast('Đã lưu kết quả');
      } catch (e) { console.error(e); toast('Lưu không được, thử lại'); }
    };
    const clr = $('#clear', p);
    if (clr) clr.onclick = async () => {
      closeSheet();
      const by = $('#by', p).value.trim();
      await store.update({ [`scores.${key}`]: DELETE });
      await store.log({ by, text: `Bảng ${g}: xóa kết quả ${la} – ${lb}`, path: `scores.${key}`, prev });
      toast('Đã xóa kết quả');
    };
  });
}

function teamSheet(teamId) {
  const teams = state.teams || {};
  const t = teamId ? teams[teamId] : null;
  const used = new Set(Object.entries(teams).filter(([id]) => id !== teamId).flatMap(([, x]) => [x.p1, x.p2]));
  const opts = (n, cur) => Object.entries(state.players)
    .filter(([id, p]) => p.list === n && (!used.has(id) || id === cur))
    .map(([id, p]) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  const defGroup = t?.group || GROUPS.find((g) => teamsInGroup(state, g).length < (g === 'D' ? 5 : 4)) || 'A';
  openSheet(`
    <h3>${t ? 'Sửa đội' : 'Thêm đội'}</h3>
    <div class="sub">Nhập theo kết quả bốc thăm</div>
    <label class="field"><span>VĐV danh sách 1</span><select id="p1"><option value="">Chọn VĐV</option>${opts(1, t?.p1)}</select></label>
    <label class="field"><span>VĐV danh sách 2</span><select id="p2"><option value="">Chọn VĐV</option>${opts(2, t?.p2)}</select></label>
    <div class="row">
      <label class="field"><span>Bảng</span><select id="grp">${GROUPS.map((g) => `<option ${g === defGroup ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label class="field"><span>Số thứ tự trong bảng</span><input id="ord" inputmode="numeric" value="${t?.order ?? ''}" placeholder="Tự động"></label>
    </div>
    <div class="err" id="err"></div>
    <div class="stack">
      <button class="btn primary block" id="save">${t ? 'Lưu' : 'Thêm đội'}</button>
      ${t ? '<button class="btn danger block" id="del">Xóa đội này</button>' : ''}
      <button class="btn block" data-close>Hủy</button>
    </div>`, (p) => {
    $('#save', p).onclick = async () => {
      const p1 = $('#p1', p).value;
      const p2 = $('#p2', p).value;
      const group = $('#grp', p).value;
      if (!p1 || !p2) { $('#err', p).textContent = 'Chọn đủ 2 VĐV.'; return; }
      let order = parseInt($('#ord', p).value, 10);
      if (!Number.isInteger(order)) {
        order = t && t.group === group ? t.order : teamsInGroup(state, group).length + 1;
      }
      const id = teamId || `t${Date.now().toString(36)}`;
      closeSheet();
      await store.update({ [`teams.${id}`]: { p1, p2, group, order } });
      await store.log({ by: myName(), text: `${t ? 'Sửa' : 'Thêm'} đội bảng ${group}: ${state.players[p1].name} – ${state.players[p2].name}`, path: `teams.${id}`, prev: t ?? null });
      toast(t ? 'Đã lưu đội' : 'Đã thêm đội');
    };
    const del = $('#del', p);
    if (del) del.onclick = () => confirmSheet('Xóa đội này? Điểm các trận của đội sẽ không còn tính.', async () => {
      await store.update({ [`teams.${teamId}`]: DELETE });
      await store.log({ by: myName(), text: `Xóa đội ${teamLabel(state, teamId)}`, path: `teams.${teamId}`, prev: t });
      toast('Đã xóa đội');
    });
  });
}

function playerSheet(pid) {
  const pl = state.players[pid];
  openSheet(`
    <h3>${esc(pl.name)}</h3>
    <div class="sub">Tên gọi tắt hiện trong bảng đấu</div>
    <label class="field"><span>Họ và tên</span><input id="full" value="${esc(pl.name)}"></label>
    <label class="field"><span>Tên gọi tắt</span><input id="short" value="${esc(pl.short || shortName(pl.name))}"></label>
    <div class="stack"><button class="btn primary block" id="save">Lưu</button><button class="btn block" data-close>Hủy</button></div>`, (p) => {
    $('#save', p).onclick = async () => {
      const name = $('#full', p).value.trim() || pl.name;
      const short = $('#short', p).value.trim() || shortName(name);
      closeSheet();
      await store.update({ [`players.${pid}`]: { ...pl, name, short } });
      toast('Đã lưu');
    };
  });
}

function confirmSheet(msg, onYes) {
  openSheet(`<h3>Xác nhận</h3><div class="sub" style="font-size:15px;color:var(--cream)">${esc(msg)}</div>
    <div class="stack"><button class="btn danger block" id="yes">Đồng ý</button><button class="btn block" data-close>Hủy</button></div>`, (p) => {
    $('#yes', p).onclick = async () => { closeSheet(); await onYes(); };
  });
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('button, [data-close]');
  if (!el) return;
  if (el.dataset.close !== undefined) return closeSheet();
  if (el.dataset.tab) { ui.tab = el.dataset.tab; lsSet('bad88-tab', ui.tab); window.scrollTo(0, 0); return render(); }
  if (el.dataset.group) { ui.group = el.dataset.group; lsSet('bad88-group', ui.group); return render(); }
  if (el.dataset.match) { const [a, b, g] = el.dataset.match.split('|'); return scoreSheet(a, b, g); }
  if (el.dataset.editTeam) return teamSheet(el.dataset.editTeam);
  if (el.dataset.addTeam !== undefined) return teamSheet(null);
  if (el.dataset.player) return playerSheet(el.dataset.player);
  if (el.dataset.testData !== undefined) {
    return confirmSheet('Tạo 17 đội ngẫu nhiên để chạy thử? Đội và điểm hiện có sẽ bị thay.', async () => {
      await store.update({ teams: testTeams(state), scores: {}, rankOverride: {} });
      await store.log({ by: myName(), text: 'Tạo dữ liệu thử', path: null, prev: null });
      toast('Đã tạo 17 đội thử');
    });
  }
  if (el.dataset.reset !== undefined) {
    return confirmSheet('Xóa toàn bộ đội và điểm? Danh sách VĐV vẫn giữ nguyên.', async () => {
      await store.update({ teams: {}, scores: {}, rankOverride: {} });
      await store.log({ by: myName(), text: 'Xóa toàn bộ đội và điểm', path: null, prev: null });
      toast('Đã xóa');
    });
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'my-name') { lsSet('bad88-name', e.target.value.trim()); toast('Đã lưu tên'); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

// ---------- start ----------
(async () => {
  store = await createStore();
  const mode = $('#mode');
  mode.className = `mode ${store.mode === 'firebase' ? 'live' : 'demo'}`;
  mode.textContent = store.mode === 'firebase' ? 'Trực tiếp' : 'Chế độ thử';
  store.subscribe((s) => { state = s; if ($('#sheet').hidden) render(); });
  render();
  setInterval(() => { if (ui.tab === 'home' && $('#sheet').hidden) render(); }, 60000);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
