import {
  GROUPS, QUARTERS, matchKey, scoreFor, teamLabel, teamsInGroup, groupMatches,
  standings, groupProgress, validateScore, shortName,
  KO, resolveKO, champion, sourceLabel,
} from './logic.js';
import { validateSet, validateBestOf3, setsWon, setsText, koPickError, GROUP_SIZE, ADVANCE, THIRD_FROM, bestThird } from './logic.js';
import { createStore, DELETE, setWriteErrorHandler, setSyncErrorHandler, IS_TEST } from './store.js';
import { seedState, testTeams, officialDraw } from './seed.js';
import { THEMES, applyTheme } from './themes.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

let store;
let state = seedState();
let logs = [];
let ui = {
  tab: lsGet('bad88-tab', 'home'),
  group: lsGet('bad88-group', 'A'),
};

const MAP_URL = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Sân cầu lông T-SMASH, Đường Số 8, Thủ Đức, TP. Hồ Chí Minh');
// Only http(s) links from the database; anything else (javascript:, data:, …) falls back to MAP_URL.
const safeUrl = (u) => { const s = String(u ?? '').trim(); return /^https?:\/\//i.test(s) ? s : MAP_URL; };

const ICON = {
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  shuttle: '<svg viewBox="0 0 48 48"><circle cx="24" cy="38" r="6"/><path d="M19 34L10 8h28l-9 26M16 8l5 26M32 8l-5 26M12 16h24M14 24h20"/></svg>',
};

// ---------- helpers ----------
function toast(msg) {
  // Saved but not yet on the server (offline, or earlier writes still waiting): say so.
  if (msg === 'Đã lưu kết quả' && (!navigator.onLine || pendingVisible())) msg = 'Đã lưu trên máy, chờ gửi';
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
// dd/mm/yyyy HH:MM in local time (CSV "Giờ nhập": results from different days stay distinguishable).
function fmtDateTime(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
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
  const ko = resolveKO(state);
  const koReady = KO.filter((m) => (!ko[m.id].score || ko[m.id].stale) && ko[m.id].A.teamId && ko[m.id].B.teamId && ko[m.id].A.final && ko[m.id].B.final);
  const koDone = KO.filter((m) => ko[m.id].score).map((m) => ko[m.id]).sort((a, b) => (b.score.at || 0) - (a.score.at || 0));
  const champ = champion(state);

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
      <a class="map-link" href="${esc(safeUrl(info.mapUrl))}" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>
        <span><b>Sân cầu lông T-SMASH</b><small>Đường Số 8, Thủ Đức · Mở Google Maps</small></span>
      </a>
      ${cd && !champ ? `<div class="countdown">${cd}</div>` : ''}
    </section>

    ${champ ? `
    <section class="card champ">
      <div class="trophy">🏆</div>
      <div class="eyebrow">Nhà vô địch 2026</div>
      <div class="champ-name">${esc(teamLabel(state, champ.winner))}</div>
      <div class="small muted">1.000.000đ + HCV</div>
      <div class="runner">Á quân: <b>${esc(teamLabel(state, champ.runnerUp))}</b> · 700.000đ</div>
    </section>` : ''}

    ${koReady.length ? `<h2>Vòng loại trực tiếp</h2>${koReady.map((m) => koCard(ko[m.id])).join('')}` : ''}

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
      ${koDone.slice(0, 3).map((m) => `
        <div class="recent">
          <span><span class="tag orange">${esc(m.label)}</span> ${esc(teamLabel(state, m.A.teamId))} <span class="muted">vs</span> ${esc(teamLabel(state, m.B.teamId))}${m.stale ? ' <span class="ko-stale">Đội đã thay đổi, kiểm tra lại</span>' : ''}</span>
          <b>${esc(m.score.a)}–${esc(m.score.b)}${setsText(m.score) ? `<small class="sets">${esc(setsText(m.score))}</small>` : ''}</b>
        </div>`).join('')}
      ${recent.length ? recent.slice(0, 6).map((m) => `
        <div class="recent">
          <span><span class="tag gold">${esc(m.group)}</span> ${esc(teamLabel(state, m.a))} <span class="muted">vs</span> ${esc(teamLabel(state, m.b))}</span>
          <b>${esc(m.score.a)}–${esc(m.score.b)}</b>
        </div>`).join('') : (koDone.length ? '' : `<div class="empty">${ICON.shuttle}<div>Chưa có trận nào kết thúc</div></div>`)}
    </div>
    <button class="btn block" style="margin-top:14px" data-history>Lịch sử thay đổi${logs.length ? ` (${logs.length})` : ''}</button>`;
}

function koCard(m) {
  const s = m.score;
  const a = m.A.teamId;
  const b = m.B.teamId;
  // Until the group stage decides a slot, show its place (Nhất A, Hạng 3 tốt nhất B/D…), not a tentative team.
  const name = (side, src) => side.teamId && side.final
    ? `${esc(teamLabel(state, side.teamId))}${side.manual ? ' <span class="tag">sửa tay</span>' : ''}`
    : `<span class="muted">${esc(sourceLabel(src))}</span>`;
  const aw = s && m.winner && m.winner === a;
  const bw = s && m.winner && m.winner === b;
  const res = s && !m.stale;
  return `
    <button class="match ko ${s ? 'done' : ''} ${m.round === 'F' ? 'final' : ''}" data-ko="${esc(m.id)}">
      <span class="side ${res ? (aw ? 'win' : 'lose') : ''}">${name(m.A, m.a)}</span>
      <span class="mid">
        <span class="no">${esc(m.label)}</span>
        ${s ? `<span class="score">${esc(s.a)}–${esc(s.b)}</span>${setsText(s) ? `<span class="sets">${esc(setsText(s))}</span>` : ''}${m.stale ? '<span class="ko-stale">Đội đã thay đổi, kiểm tra lại</span>' : ''}` : (a && b ? '<span class="enter">Nhập điểm</span>' : '<span class="no">Chờ</span>')}
      </span>
      <span class="side r ${res ? (bw ? 'win' : 'lose') : ''}">${name(m.B, m.b)}</span>
    </button>`;
}

function matchCard(m) {
  const s = m.score;
  const aw = s && s.a > s.b;
  const bw = s && s.b > s.a;
  return `
    <button class="match ${s ? 'done' : ''}" data-match="${esc(m.a)}|${esc(m.b)}|${esc(m.group)}">
      <span class="side ${s ? (aw ? 'win' : 'lose') : ''}">${esc(teamLabel(state, m.a))}</span>
      <span class="mid">
        <span class="no">Bảng ${esc(m.group)} · Trận ${esc(m.no)}</span>
        ${s ? `<span class="score">${esc(s.a)}–${esc(s.b)}</span>` : '<span class="enter">Nhập điểm</span>'}
      </span>
      <span class="side r ${s ? (bw ? 'win' : 'lose') : ''}">${esc(teamLabel(state, m.b))}</span>
    </button>`;
}

function viewGroups() {
  const g = ui.group;
  const st = standings(state, g);
  const ms = groupMatches(state, g);
  const third = THIRD_FROM.includes(g) ? bestThird(state) : null;
  const qualifies = (r) => r.rank <= ADVANCE[g] || (third && r.rank === 3 && third.teamId === r.id);
  const legend = `${ADVANCE[g] === 1 ? 'Nhất' : 'Nhất, Nhì'} vào tứ kết${third ? ` · Hạng 3 tốt hơn của bảng ${THIRD_FROM.join(' và ')} cũng vào` : ''}${ADVANCE[g] === 1 && THIRD_FROM.length ? ` · Hạng 3 tốt nhất ${THIRD_FROM.join('/')} thay Nhì ${g}` : ''} · Bằng điểm xét đối đầu, rồi hiệu số`;
  const seg = GROUPS.map((x) => {
    const n = teamsInGroup(state, x).length;
    return `<button data-group="${x}" class="${x === g ? 'active' : ''}">${x}<small>${n} đội</small></button>`;
  }).join('');

  if (!st.rows.length) {
    return `<div class="seg">${seg}</div>
      <div class="card" style="margin-top:14px"><div class="empty">${ICON.shuttle}
      <div>Bảng ${esc(g)} chưa có đội.</div><div class="small" style="margin-top:6px">Nhập kết quả bốc thăm ở tab <b>Đội</b>.</div></div></div>`;
  }

  return `
    <div class="seg">${seg}</div>
    <h2>Bảng xếp hạng ${esc(g)}${st.done ? ' · <span class="tag gold">Đã xong</span>' : ''}</h2>
    <div class="card">
      <table class="st">
        <thead><tr><th>#</th><th>Đội</th><th>Tr</th><th>T</th><th>B</th><th>HS</th><th>Đ</th></tr></thead>
        <tbody>
          ${st.rows.map((r) => `
            <tr class="${qualifies(r) ? 'q' : ''}">
              <td><span class="rank">${esc(r.rank)}</span></td>
              <td class="team">${esc(teamLabel(state, r.id))}</td>
              <td>${esc(r.played)}</td><td>${esc(r.won)}</td><td>${esc(r.lost)}</td>
              <td>${r.diff > 0 ? '+' : ''}${esc(r.diff)}</td>
              <td class="pts">${esc(r.pts)}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      <div class="legend"><span class="rank"></span> ${esc(legend)}</div>
      ${st.manual ? '<div class="small" style="color:var(--orange);margin-top:6px">Thứ hạng đang được sửa tay.</div>' : ''}
      <button class="btn block" style="margin-top:12px;padding:10px" data-rank="${esc(g)}">Sửa thứ hạng</button>
    </div>
    <h2>Các trận bảng ${esc(g)} (${ms.filter((m) => m.score).length}/${ms.length})</h2>
    ${ms.map(matchCard).join('')}`;
}

function bracketCard(m) {
  const s = m.score;
  const line = (side, src, val) => {
    const won = s && m.winner && m.winner === side.teamId;
    // Place name (Nhất bảng A, Hạng 3 tốt nhất B/D…) until the slot is final; then the team.
    const name = side.teamId && side.final
      ? `<span class="nm">${esc(teamLabel(state, side.teamId))}</span>`
      : `<span class="nm src">${esc(sourceLabel(src).replace(/^(Nhất|Nhì) /, '$1 bảng '))}</span>`;
    return `<div class="bt ${s && !m.stale ? (won ? 'win' : 'lose') : ''}">${name}${s ? `<b>${esc(val)}</b>` : ''}</div>`;
  };
  const label = m.label;
  return `<button class="bcard ${m.round === 'F' ? 'final' : ''}" data-ko="${esc(m.id)}">
    <div class="bl">${esc(label)}</div>
    ${line(m.A, m.a, s?.a)}${line(m.B, m.b, s?.b)}
    ${setsText(s) ? `<div class="sets">${esc(setsText(s))}</div>` : ''}
    ${m.stale ? '<div class="ko-stale">Đội đã thay đổi, kiểm tra lại</div>' : ''}
  </button>`;
}

function viewBracket() {
  // Phones: vertical diagram (no sideways swiping). Wide screens: two-sided diagram.
  return window.innerWidth >= 760 ? viewBracketWide() : viewBracketVertical();
}

function champBlock() {
  const champ = champion(state);
  return champ ? `<div class="card champ"><div class="trophy">🏆</div><div class="eyebrow">Nhà vô địch 2026</div>
      <div class="champ-name">${esc(teamLabel(state, champ.winner))}</div><div class="small muted">1.000.000đ + HCV</div>
      <div class="runner">Á quân: <b>${esc(teamLabel(state, champ.runnerUp))}</b> · 700.000đ</div></div>` : '';
}

// Best 3rd of B/D fully level on points, difference and points scored: BTC decides by hand.
function thirdTieNote() {
  const t = bestThird(state);
  if (!t.tie || !t.final || state.ko?.QF1?.b) return '';
  return `<div class="banner ko-stale-box" style="margin-top:12px">Hạng 3 bảng ${esc(THIRD_FROM.join(' và '))} bằng nhau cả điểm, hiệu số và điểm ghi được.
    BTC chạm vào Tứ kết 1 để chọn đội vào vòng trong.</div>`;
}

function viewBracketVertical() {
  const ko = resolveKO(state);
  const c = (id) => bracketCard(ko[id]);
  return `
    <h2>Sơ đồ vòng chung kết</h2>
    <div class="vb">
      <div class="vrow two">${c('QF1')}${c('QF2')}</div>
      <div class="vjoin down"></div>
      <div class="vrow one">${c('SF1')}</div>
      <div class="vstem"></div>
      <div class="vrow one fin"><div class="trophy">🏆</div>${c('F')}</div>
      <div class="vstem"></div>
      <div class="vrow one">${c('SF2')}</div>
      <div class="vjoin up"></div>
      <div class="vrow two">${c('QF3')}${c('QF4')}</div>
    </div>
    ${thirdTieNote()}
    <div class="small muted" style="margin:12px 4px 0;text-align:center">Chạm vào trận để nhập điểm hoặc đổi đội.<br>Nhánh trên: bảng A và C. Nhánh dưới: bảng B và D. Hạng 3 tốt nhất B/D được tính là Nhì bảng C.</div>
    ${champBlock()}`;
}

function viewBracketWide() {
  const ko = resolveKO(state);
  const champ = champion(state);
  const c = (id) => bracketCard(ko[id]);
  return `
    <h2>Sơ đồ vòng chung kết</h2>
    <div class="bk-scroll" id="bk-scroll"><div class="bk">
      <div class="bcol qf">${c('QF1')}${c('QF2')}</div>
      <div class="conn l"><i></i></div>
      <div class="bcol">${c('SF1')}</div>
      <div class="hl"></div>
      <div class="bcol fcol">
        <div class="fwrap">
          <div class="trophy">🏆</div>
          ${c('F')}
          <div class="champ-cap">Nhà vô địch 2026</div>
          <div class="champ-who">${champ ? esc(teamLabel(state, champ.winner)) : ''}</div>
        </div>
      </div>
      <div class="hl"></div>
      <div class="bcol">${c('SF2')}</div>
      <div class="conn r"><i></i></div>
      <div class="bcol qf">${c('QF3')}${c('QF4')}</div>
    </div></div>
    <div class="card small muted" style="margin-top:12px">
      Chạm vào một trận để nhập điểm hoặc đổi đội. Vòng bảng chưa xong thì ghi vị trí (Nhất A, Nhì B…), xong thì hiện tên đội.
      Nhánh trên: bảng A và C. Nhánh dưới: bảng B và D. Hạng 3 tốt nhất B/D được tính là Nhì bảng C.
    </div>
    ${thirdTieNote()}
    ${champ ? `<div class="card champ"><div class="trophy">🏆</div><div class="eyebrow">Nhà vô địch 2026</div>
      <div class="champ-name">${esc(teamLabel(state, champ.winner))}</div><div class="small muted">1.000.000đ + HCV</div>
      <div class="runner">Á quân: <b>${esc(teamLabel(state, champ.runnerUp))}</b> · 700.000đ</div></div>` : ''}`;
}

function viewTeams() {
  const teams = state.teams || {};
  const used = new Set(Object.values(teams).flatMap((t) => [t.p1, t.p2]));
  const players = Object.entries(state.players || {});
  const list = (n) => players.filter(([, p]) => p.list === n)
    .map(([id, p]) => `<li class="${used.has(id) ? 'used' : ''}"><button class="linkish" data-player="${esc(id)}">${esc(p.short || shortName(p.name))}</button></li>`).join('');

  const groupBlocks = GROUPS.map((g) => {
    const ids = teamsInGroup(state, g);
    return `<div class="card">
      <div class="row" style="align-items:center"><b>Bảng ${g}</b><span class="muted small" style="text-align:right">${ids.length} đội</span></div>
      ${ids.length ? ids.map((id) => {
        const t = teams[id];
        return `<div class="team-row">
          <span class="gbadge">${g}${esc(t.order)}</span>
          <div class="names"><b>${esc(teamLabel(state, id))}</b>
          <span>${esc(state.players[t.p1]?.name)} · ${esc(state.players[t.p2]?.name)}</span></div>
          <button class="icon-btn" data-edit-team="${esc(id)}" aria-label="Sửa đội">${ICON.edit}</button>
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
      <button class="btn block" data-history>Lịch sử thay đổi</button>
      <button class="btn block" data-official-draw>Nạp kết quả bốc thăm chính thức (17 đội)</button>
      <button class="btn block" data-test-data>Tạo dữ liệu thử (bốc thăm ngẫu nhiên)</button>
      <button class="btn danger block" data-reset>Xóa toàn bộ đội và điểm</button>
    </div>`;
}

function render() {
  if (!store || !stateReady) return renderWaiting();
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));
  const v = { home: viewHome, groups: viewGroups, bracket: viewBracket, teams: viewTeams }[ui.tab] || viewHome;
  const scrollY = window.scrollY;
  $('#view').innerHTML = v();
  $('#view').classList.toggle('wide', ui.tab === 'bracket');
  window.scrollTo(0, scrollY);
}

// ---------- sheets ----------
function scoreSheet(a, b, g) {
  const sc = scoreFor(state.scores, a, b);
  const la = teamLabel(state, a);
  const lb = teamLabel(state, b);
  openSheet(`
    <h3>Bảng ${esc(g)}</h3>
    <div class="sub">1 set, chạm 21</div>
    <div class="score-entry">
      <div><label for="sa">${esc(la)}</label><input id="sa" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${sc ? esc(sc.a) : ''}">
        <div class="quick"><button data-q="sa">21</button></div></div>
      <div class="dash">–</div>
      <div><label for="sb">${esc(lb)}</label><input id="sb" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${sc ? esc(sc.b) : ''}">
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
    // The sheet may be closed or replaced within these 50 ms (BUG-T12): focus only this sheet's box.
    const saBox = $('#sa', p);
    if (!sc) setTimeout(() => { if (saBox && saBox.isConnected && !$('#sheet').hidden) saBox.focus(); }, 50);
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
    .map(([id, p]) => `<option value="${esc(id)}" ${id === cur ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  const defGroup = t?.group || GROUPS.find((g) => teamsInGroup(state, g).length < GROUP_SIZE[g]) || 'A';
  openSheet(`
    <h3>${t ? 'Sửa đội' : 'Thêm đội'}</h3>
    <div class="sub">Nhập theo kết quả bốc thăm</div>
    <label class="field"><span>VĐV danh sách 1</span><select id="p1"><option value="">Chọn VĐV</option>${opts(1, t?.p1)}</select></label>
    <label class="field"><span>VĐV danh sách 2</span><select id="p2"><option value="">Chọn VĐV</option>${opts(2, t?.p2)}</select></label>
    <div class="row">
      <label class="field"><span>Bảng</span><select id="grp">${GROUPS.map((g) => `<option ${g === defGroup ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label class="field"><span>Số thứ tự trong bảng</span><input id="ord" inputmode="numeric" value="${esc(t?.order)}" placeholder="Tự động"></label>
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
      // Re-check against the CURRENT state: another phone may have changed teams
      // since this sheet was opened (the option lists above can be stale).
      const err = (msg) => { $('#err', p).textContent = msg; };
      const nowTeams = state.teams || {};
      const curT = teamId ? nowTeams[teamId] ?? null : null;
      if (teamId && !curT) return err('Đội này vừa bị xóa trên máy khác. Đóng và mở lại.');
      if (!state.players?.[p1] || !state.players?.[p2]) return err('VĐV không còn trong danh sách.');
      const others = Object.entries(nowTeams).filter(([id]) => id !== teamId).map(([, x]) => x);
      if (others.length >= 17) return err('Đã đủ 17 đội, không thêm được nữa.');
      const cap = GROUP_SIZE[group] ?? 0;
      if (others.filter((x) => x.group === group).length >= cap) return err(`Bảng ${group} đã đủ ${cap} đội.`);
      const taken = new Set(others.flatMap((x) => [x.p1, x.p2]));
      const dup = [p1, p2].find((pid) => taken.has(pid));
      if (dup) return err(`VĐV ${state.players[dup].name} đã ở đội khác.`);
      let order = parseInt($('#ord', p).value, 10);
      if (!Number.isInteger(order)) {
        order = curT && curT.group === group ? curT.order : teamsInGroup(state, group).length + 1;
      }
      const id = teamId || `t${Date.now().toString(36)}`;
      closeSheet();
      await store.update({ [`teams.${id}`]: { p1, p2, group, order } });
      await store.log({ by: myName(), text: `${t ? 'Sửa' : 'Thêm'} đội bảng ${group}: ${state.players[p1].name} – ${state.players[p2].name}`, path: `teams.${id}`, prev: curT });
      toast(t ? 'Đã lưu đội' : 'Đã thêm đội');
    };
    const del = $('#del', p);
    if (del) del.onclick = () => confirmSheet('Xóa đội này? Điểm các trận của đội sẽ không còn tính. Các lựa chọn tay liên quan (đội trong nhánh đấu, thứ hạng sửa tay) sẽ được xóa.', async () => {
      const curT = state.teams?.[teamId];
      if (!curT) { toast('Đội này đã bị xóa'); return; }
      // Same update: drop manual KO picks and manual rankings that reference this team,
      // and keep their old values in the history entry so "Khôi phục" brings them back.
      const patch = { [`teams.${teamId}`]: DELETE };
      const also = [];
      for (const [kid, rec] of Object.entries(state.ko || {})) {
        for (const side of ['a', 'b']) {
          if (rec?.[side] === teamId) { patch[`ko.${kid}.${side}`] = DELETE; also.push({ path: `ko.${kid}.${side}`, prev: teamId }); }
        }
      }
      for (const [g, ord] of Object.entries(state.rankOverride || {})) {
        if (Array.isArray(ord) && ord.includes(teamId)) { patch[`rankOverride.${g}`] = DELETE; also.push({ path: `rankOverride.${g}`, prev: ord }); }
      }
      const label = teamLabel(state, teamId);
      await store.update(patch);
      const entry = { by: myName(), text: `Xóa đội ${label}`, path: `teams.${teamId}`, prev: curT };
      if (also.length) entry.also = also;
      await store.log(entry);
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
      // Re-read: another phone may have edited this player since the sheet opened.
      const prev = state.players?.[pid] ?? pl;
      closeSheet();
      const oldShort = prev.short || shortName(prev.name);
      await store.update({ [`players.${pid}`]: { ...prev, name, short } });
      const parts = [];
      if (name !== prev.name) parts.push(`${prev.name} → ${name}`);
      if (short !== oldShort) parts.push(`tên gọi tắt ${oldShort} → ${short}`);
      // Nothing visible changed (Lưu without edits): no history entry.
      if (parts.length) await store.log({ by: myName(), text: `Đổi tên VĐV: ${parts.join(', ')}`, path: `players.${pid}`, prev });
      toast('Đã lưu');
    };
  });
}

function koSheet(id) {
  const m = resolveKO(state)[id];
  const rec = state.ko?.[id] || {};
  const sc = m.score;
  const a = m.A.teamId;
  const b = m.B.teamId;
  const fmt = m.format || { bestOf: 1, target: 21 };
  const bo3 = fmt.bestOf === 3;
  const T = fmt.target;
  const teamOpts = (cur) => `<option value="">Tự động</option>` + GROUPS.flatMap((g) => teamsInGroup(state, g))
    .map((t) => `<option value="${esc(t)}" ${t === cur ? 'selected' : ''}>${esc(state.teams[t].group)} · ${esc(teamLabel(state, t))}</option>`).join('');
  const num = () => 'inputmode="numeric" pattern="[0-9]*" maxlength="2"';
  const ready = !!(a && b && m.A.final && m.B.final);
  const stale = !!m.stale;
  const old = sc?.sets?.length && !stale ? sc.sets : [];
  const setVal = (i, k) => (old[i] ? esc(Array.isArray(old[i]) ? old[i][k === 'a' ? 0 : 1] : old[i][k]) : '');
  const entry = bo3 ? `
    <div class="score-entry set-head">
      <div><label>${esc(teamLabel(state, a))}</label></div><div class="dash"></div><div><label>${esc(teamLabel(state, b))}</label></div>
    </div>
    ${[0, 1, 2].map((i) => `
    <div class="set-row" data-set="${i}">
      <div class="set-lbl">Set ${i + 1}</div>
      <div class="score-entry set">
        <div><input id="s${i}a" aria-label="Set ${i + 1} ${esc(teamLabel(state, a))}" ${num()} value="${setVal(i, 'a')}">
          <div class="quick"><button data-q="s${i}a">${T}</button></div></div>
        <div class="dash">–</div>
        <div><input id="s${i}b" aria-label="Set ${i + 1} ${esc(teamLabel(state, b))}" ${num()} value="${setVal(i, 'b')}">
          <div class="quick"><button data-q="s${i}b">${T}</button></div></div>
      </div>
    </div>`).join('')}
    ${sc && !stale && !old.length ? `<div class="small muted" style="margin-bottom:8px">Tỉ số cũ (1 tỉ số): ${esc(sc.a)}–${esc(sc.b)}</div>` : ''}` : `
    <div class="score-entry">
      <div><label for="sa">${esc(teamLabel(state, a))}</label><input id="sa" ${num()} value="${sc && !stale ? esc(sc.a) : ''}">
        <div class="quick"><button data-q="sa">${T}</button></div></div>
      <div class="dash">–</div>
      <div><label for="sb">${esc(teamLabel(state, b))}</label><input id="sb" ${num()} value="${sc && !stale ? esc(sc.b) : ''}">
        <div class="quick"><button data-q="sb">${T}</button></div></div>
    </div>`;
  openSheet(`
    <h3>${esc(m.label)}</h3>
    <div class="sub">${bo3 ? `3 set, chạm ${T} · thắng 2 set là thắng trận` : `1 set, chạm ${T}`}</div>
    ${stale ? `<div class="banner ko-stale-box">Đội đã thay đổi sau khi nhập điểm — kiểm tra lại.
      Điểm đã lưu: ${esc(sc.teamA ? teamLabel(state, sc.teamA) : '?')} ${esc(sc.a)}–${esc(sc.b)}${setsText(sc) ? ` (${esc(setsText(sc, ', '))})` : ''} ${esc(sc.teamB ? teamLabel(state, sc.teamB) : '?')}.
      Xóa kết quả hoặc nhập lại.</div>` : ''}
    ${ready ? `
    ${entry}
    <label class="field"><span>Người nhập</span><input id="by" value="${esc(myName())}" placeholder="Tên bạn (không bắt buộc)"></label>
    <div class="err" id="err"></div>` : `<div class="banner">${a && b ? 'Chờ xác định đội (vòng trước chưa xong). BTC có thể chọn đội tay.' : 'Chưa đủ hai đội. Đội sẽ tự điền khi có kết quả trận trước, hoặc chọn tay bên dưới.'}</div>`}
    ${ready || sc ? `
    <div class="stack">
      ${ready ? '<button class="btn primary block" id="save">Lưu kết quả</button>' : ''}
      ${sc ? '<button class="btn danger block" id="clear">Xóa kết quả trận này</button>' : ''}
    </div>` : ''}
    <h2 style="margin-top:20px">Đổi đội (khi cần)</h2>
    <label class="field"><span>${esc(sourceLabel(m.a))}</span><select id="oa">${teamOpts(rec.a)}</select></label>
    <label class="field"><span>${esc(sourceLabel(m.b))}</span><select id="ob">${teamOpts(rec.b)}</select></label>
    <div class="err" id="perr"></div>
    <div class="stack">
      <button class="btn block" id="teams">Lưu đội</button>
      <button class="btn block" data-close>Đóng</button>
    </div>`, (p) => {
    const val = (sel) => parseInt($(sel, p).value, 10);
    const readSet = (i) => ({ a: val(`#s${i}a`), b: val(`#s${i}b`) });
    const set3 = bo3 ? $('.set-row[data-set="2"]', p) : null;
    // Set 3 only after 1–1 in the first two sets.
    const refresh = () => {
      if (!set3) return;
      const won = [readSet(0), readSet(1)].map((x) => (validateSet(x.a, x.b, T) ? 0 : x.a > x.b ? 1 : -1));
      const show = won[0] !== 0 && won[1] !== 0 && won[0] !== won[1];
      set3.hidden = !show;
      set3.querySelectorAll('input, button').forEach((el) => (el.disabled = !show));
    };
    if (bo3) {
      refresh();
      p.querySelectorAll('.set-row input').forEach((inp) => inp.addEventListener('input', refresh));
    }
    p.querySelectorAll('[data-q]').forEach((btn) => btn.onclick = () => { $(`#${btn.dataset.q}`, p).value = T; refresh(); });
    const save = $('#save', p);
    if (save) save.onclick = async () => {
      let score;
      let txt;
      if (bo3) {
        const sets = [readSet(0), readSet(1)];
        if (!set3.hidden) sets.push(readSet(2));
        const err = validateBestOf3(sets, T);
        if (err) { $('#err', p).textContent = err; return; }
        const w = setsWon(sets);
        score = { a: w.a, b: w.b, sets };
        txt = `${w.a}–${w.b} (${setsText(score, ', ')})`;
      } else {
        const va = val('#sa');
        const vb = val('#sb');
        const err = validateScore(va, vb);
        if (err) { $('#err', p).textContent = err; return; }
        score = { a: va, b: vb };
        txt = `${va}–${vb}`;
      }
      const by = $('#by', p).value.trim();
      if (by) lsSet('bad88-name', by);
      const prevSc = rec.score ?? null;
      const prevTxt = prevSc && prevSc.a != null ? ` (trước: ${prevSc.a}–${prevSc.b}${setsText(prevSc) ? `, ${setsText(prevSc, ', ')}` : ''})` : '';
      closeSheet();
      // teamA/teamB: the score belongs to these teams, not to the slot (BUG-R1).
      await store.update({ [`ko.${id}.score`]: { ...score, teamA: a, teamB: b, at: Date.now(), by } });
      await store.log({ by, text: `${m.label}: ${teamLabel(state, a)} ${txt} ${teamLabel(state, b)}${prevTxt}`, path: `ko.${id}.score`, prev: prevSc });
      toast('Đã lưu kết quả');
    };
    const clr = $('#clear', p);
    if (clr) clr.onclick = async () => {
      const by = $('#by', p)?.value.trim() || myName();
      closeSheet();
      await store.update({ [`ko.${id}.score`]: DELETE });
      await store.log({ by, text: `${m.label}: xóa kết quả`, path: `ko.${id}.score`, prev: rec.score ?? null });
      toast('Đã xóa kết quả');
    };
    $('#teams', p).onclick = async () => {
      const oa = $('#oa', p).value;
      const ob = $('#ob', p).value;
      const err = koPickError(state, id, oa, ob);
      if (err) { $('#perr', p).textContent = err; return; }
      // Write and log only the slots that changed, so restoring this entry never touches the score (BUG-R5/R21).
      const changed = [['a', oa, m.a], ['b', ob, m.b]].filter(([k, v]) => (rec[k] || '') !== v);
      if (!changed.length) { closeSheet(); toast('Không có thay đổi'); return; }
      const patch = {};
      for (const [k, v] of changed) patch[`ko.${id}.${k}`] = v || DELETE;
      const items = changed.map(([k]) => ({ path: `ko.${id}.${k}`, prev: rec[k] ?? null }));
      const desc = changed.map(([, v, src]) => `${sourceLabel(src)} → ${v ? teamLabel(state, v) : 'tự động'}`).join(', ');
      closeSheet();
      await store.update(patch);
      const entry = { by: myName(), text: `${m.label}: đổi đội ${desc}`, path: items[0].path, prev: items[0].prev };
      if (items.length > 1) entry.also = items.slice(1);
      await store.log(entry);
      toast('Đã lưu đội');
    };
  });
}

function rankSheet(g) {
  let order = standings(state, g).rows.map((r) => r.id);
  const draw = (p) => {
    $('#rl', p).innerHTML = order.map((id, i) => `
      <div class="team-row">
        <span class="rank" style="${i < 2 ? 'background:var(--gold);color:var(--on-gold)' : ''}">${i + 1}</span>
        <div class="names"><b>${esc(teamLabel(state, id))}</b></div>
        <button class="icon-btn" data-mv="${i}|-1" ${i === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="Lên">▲</button>
        <button class="icon-btn" data-mv="${i}|1" ${i === order.length - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="Xuống">▼</button>
      </div>`).join('');
    p.querySelectorAll('[data-mv]').forEach((btn) => btn.onclick = (e) => {
      e.stopPropagation();
      const [i, d] = btn.dataset.mv.split('|').map(Number);
      [order[i], order[i + d]] = [order[i + d], order[i]];
      draw(p);
    });
  };
  const prev = state.rankOverride?.[g] ?? null;
  openSheet(`
    <h3>Sửa thứ hạng bảng ${esc(g)}</h3>
    <div class="sub">Dùng khi BTC quyết định khác với cách tính tự động (ví dụ sau bốc thăm hoặc đánh thêm).</div>
    <div id="rl"></div>
    <div class="stack" style="margin-top:16px">
      <button class="btn primary block" id="save">Lưu thứ hạng</button>
      ${prev ? '<button class="btn block" id="auto">Dùng lại thứ hạng tự động</button>' : ''}
      <button class="btn block" data-close>Hủy</button>
    </div>`, (p) => {
    draw(p);
    $('#save', p).onclick = async () => {
      closeSheet();
      await store.update({ [`rankOverride.${g}`]: order });
      await store.log({ by: myName(), text: `Sửa tay thứ hạng bảng ${g}: ${order.map((id) => teamLabel(state, id)).join(', ')}`, path: `rankOverride.${g}`, prev });
      toast('Đã lưu thứ hạng');
    };
    const auto = $('#auto', p);
    if (auto) auto.onclick = async () => {
      closeSheet();
      await store.update({ [`rankOverride.${g}`]: DELETE });
      await store.log({ by: myName(), text: `Bảng ${g}: dùng lại thứ hạng tự động`, path: `rankOverride.${g}`, prev });
      toast('Đã dùng thứ hạng tự động');
    };
  });
}

function historySheet() {
  const when = (ms) => {
    const d = new Date(ms);
    return `${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} ${fmtTime(ms)}`;
  };
  // Snapshot of the entries as rendered: `logs` can change (another phone writes) while the
  // sheet is open, so buttons must point into this copy, not into the live array.
  const entries = logs.slice();
  openSheet(`
    <h3>Lịch sử thay đổi</h3>
    <div class="sub">Mới nhất ở trên. Bấm "Khôi phục" để đưa mục đó về như trước lần sửa.</div>
    ${entries.length ? entries.map((l, i) => `
      <div class="log">
        <div class="log-text">${esc(l.text)}</div>
        <div class="log-meta"><span>${esc(when(l.at))}${l.by ? ` · ${esc(l.by)}` : ''}</span>
          ${l.path ? `<button class="btn restore" data-restore="${i}">Khôi phục</button>` : ''}</div>
      </div>`).join('') : '<div class="empty">Chưa có thay đổi nào</div>'}
    <button class="btn block" style="margin-top:16px" data-close>Đóng</button>`, (p) => {
    p.querySelectorAll('[data-restore]').forEach((btn) => btn.onclick = (e) => {
      e.stopPropagation();
      const l = entries[Number(btn.dataset.restore)];
      if (!l) return;
      const whole = l.path === '*';
      confirmSheet(`Khôi phục về trước lần sửa: "${l.text}"?${whole ? ' Toàn bộ đội và điểm sẽ bị thay.' : ''}`, async () => {
        if (whole) {
          const now = snapshot();
          await store.update({ ...l.prev });
          await store.log({ by: myName(), text: `Khôi phục: ${l.text}`, path: '*', prev: now });
          toast('Đã khôi phục');
          return;
        }
        // An entry may carry extra paths changed in the same update (`also`, e.g. manual
        // picks cleared when a team was deleted): restore them together.
        const items = [{ path: l.path, prev: l.prev }, ...(Array.isArray(l.also) ? l.also : [])];
        const getAt = (path) => path.split('.').reduce((o, k) => o?.[k], state) ?? null;
        const now = items.map((x) => ({ path: x.path, prev: getAt(x.path) }));
        const patch = {};
        for (const x of items) patch[x.path] = x.prev == null ? DELETE : x.prev;
        await store.update(patch);
        const entry = { by: myName(), text: `Khôi phục: ${l.text}`, path: l.path, prev: now[0].prev };
        if (now.length > 1) entry.also = now.slice(1);
        await store.log(entry);
        toast('Đã khôi phục');
      }, whole ? 'XOA' : undefined);
    });
  });
}

// ---------- export ----------
function resultsText() {
  const lines = [`🏸 BAD88 Championship 2026 · cập nhật ${fmtTime(Date.now())}`];
  const champ = champion(state);
  if (champ) lines.push('', `🏆 Vô địch: ${teamLabel(state, champ.winner)}`, `🥈 Á quân: ${teamLabel(state, champ.runnerUp)}`);
  const ko = resolveKO(state);
  const koLines = KO.filter((m) => ko[m.id].A.teamId || ko[m.id].B.teamId).map((m) => {
    const x = ko[m.id];
    const n = (side, src) => (side.teamId ? teamLabel(state, side.teamId) : sourceLabel(src));
    const sets = setsText(x.score, ', ');
    return `${x.label}: ${n(x.A, x.a)} ${x.score ? `${x.score.a}–${x.score.b}` : 'vs'} ${n(x.B, x.b)}${sets ? ` (${sets})` : ''}${x.stale ? ' ⚠ đội đã thay đổi, kiểm tra lại' : ''}`;
  });
  const groupsDone = GROUPS.every((g) => !teamsInGroup(state, g).length || standings(state, g).done);
  if (koLines.length && (groupsDone || KO.some((m) => ko[m.id].score))) lines.push('', 'VÒNG LOẠI TRỰC TIẾP', ...koLines);
  for (const g of GROUPS) {
    const st = standings(state, g);
    if (!st.rows.length) continue;
    const ms = groupMatches(state, g);
    lines.push('', `BẢNG ${g} (${ms.filter((m) => m.score).length}/${ms.length} trận)`);
    st.rows.forEach((r) => lines.push(`${r.rank}. ${teamLabel(state, r.id)}: ${r.pts}đ, ${r.won}T-${r.lost}B, HS ${r.diff > 0 ? '+' : ''}${r.diff}`));
  }
  lines.push('', location.origin + location.pathname);
  return lines.join('\n');
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function resultsCSV() {
  // Text starting with = + - @ (or tab/CR) would run as a formula in Excel: prefix it with ' (BUG-R24).
  // Numbers (scores, match numbers) are left as they are.
  const q = (v) => {
    let s = String(v ?? '');
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows = [['Vòng', 'Trận', 'Đội 1', 'Điểm đội 1', 'Điểm đội 2', 'Đội 2', 'Người nhập', 'Giờ nhập', 'Điểm từng set']];
  for (const g of GROUPS) for (const m of groupMatches(state, g)) {
    rows.push([`Bảng ${g}`, m.no, teamLabel(state, m.a), m.score?.a ?? '', m.score?.b ?? '', teamLabel(state, m.b), m.score?.by ?? '', m.score?.at ? fmtDateTime(m.score.at) : '', '']);
  }
  const ko = resolveKO(state);
  for (const d of KO) {
    const m = ko[d.id];
    rows.push([m.stale ? `${m.label} (đội đã thay đổi, kiểm tra lại)` : m.label, '', m.A.teamId ? teamLabel(state, m.A.teamId) : '', m.score?.a ?? '', m.score?.b ?? '', m.B.teamId ? teamLabel(state, m.B.teamId) : '', m.score?.by ?? '', m.score?.at ? fmtDateTime(m.score.at) : '', setsText(m.score, ', ')]);
  }
  return '\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n');
}

let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

function settingsSheet() {
  const cur = lsGet('bad88-theme', THEMES[0].id);
  openSheet(`
    <h3>Cài đặt</h3>
    <div class="sub">Chỉ áp dụng trên điện thoại của bạn.</div>
    <h2 style="margin-top:8px">Giao diện</h2>
    <div class="theme-grid">
      ${THEMES.map((t) => `
        <button class="theme-opt ${t.id === cur ? 'on' : ''}" data-theme-id="${t.id}" style="background:${t.bg};border-color:${t.id === cur ? t.gold : t.line}">
          <span class="sw"><i style="background:${t.gold}"></i><i style="background:${t.orange}"></i><i style="background:${t.surface2}"></i></span>
          <b style="color:${t.ivory}">${esc(t.name)}</b>
          <small style="color:${t.muted}">${esc(t.note)}</small>
          ${t.id === cur ? `<span class="tick" style="background:${t.gold};color:${t.onGold}">✓</span>` : ''}
        </button>`).join('')}
    </div>
    <h2>Của bạn</h2>
    <label class="field"><span>Tên (ghi vào lịch sử khi nhập điểm)</span><input id="set-name" value="${esc(myName())}" placeholder="Ví dụ: Trung"></label>
    ${isStandalone() ? '' : `<h2>Cài app lên điện thoại</h2>
    <div class="card small" style="margin-bottom:10px">
      ${installPrompt ? '<button class="btn primary block" id="install">Cài app lên màn hình chính</button>'
        : isIOS() ? 'Trên iPhone: mở bằng <b>Safari</b>, bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên lên), chọn <b>Thêm vào MH chính</b>.'
        : 'Trên Android: bấm <b>⋮</b> góc trên Chrome, chọn <b>Cài đặt ứng dụng</b> hoặc <b>Thêm vào màn hình chính</b>.'}
    </div>`}
    <h2>Kết quả</h2>
    <div class="stack" style="margin-bottom:16px">
      <button class="btn block" id="copy">Copy kết quả để gửi nhóm chat</button>
      <button class="btn block" id="csv">Tải file Excel các trận</button>
      <button class="btn block" id="backup">Tải bản sao lưu dữ liệu</button>
    </div>
    <button class="btn block" data-close>Xong</button>`, (p) => {
    const inst = $('#install', p);
    if (inst) inst.onclick = async () => { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; closeSheet(); };
    $('#copy', p).onclick = async () => {
      const text = resultsText();
      try {
        if (navigator.share && /android|iphone|ipad/i.test(navigator.userAgent)) await navigator.share({ text });
        else { await navigator.clipboard.writeText(text); toast('Đã copy, dán vào nhóm chat là xong'); }
      } catch (e) {
        if (e?.name !== 'AbortError') { try { await navigator.clipboard.writeText(text); toast('Đã copy'); } catch { toast('Không copy được'); } }
      }
    };
    $('#csv', p).onclick = () => download('bad88-ket-qua.csv', resultsCSV(), 'text/csv;charset=utf-8');
    $('#backup', p).onclick = () => download(`bad88-sao-luu-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`, JSON.stringify({ state, logs }, null, 2), 'application/json');
    p.querySelectorAll('[data-theme-id]').forEach((btn) => btn.onclick = (e) => {
      e.stopPropagation();
      lsSet('bad88-theme', btn.dataset.themeId);
      applyTheme(btn.dataset.themeId);
      settingsSheet();
    });
    $('#set-name', p).onchange = (e) => { lsSet('bad88-name', e.target.value.trim()); toast('Đã lưu tên'); };
  });
}

function confirmSheet(msg, onYes, word) {
  openSheet(`<h3>Xác nhận</h3><div class="sub" style="font-size:15px;color:var(--cream)">${esc(msg)}</div>
    ${word ? `<label class="field"><span>Gõ chữ <b>${word}</b> để xác nhận</span><input id="cw" autocomplete="off" autocapitalize="characters"></label>` : ''}
    <div class="stack"><button class="btn danger block" id="yes">Đồng ý</button><button class="btn block" data-close>Hủy</button></div>`, (p) => {
    $('#yes', p).onclick = async () => {
      if (word && $('#cw', p).value.trim().toUpperCase() !== word) { toast(`Gõ đúng chữ ${word}`); return; }
      closeSheet(); await onYes();
    };
  });
}

function snapshot() {
  return { teams: state.teams || {}, scores: state.scores || {}, rankOverride: state.rankOverride || {}, ko: state.ko || {} };
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('button, [data-close]');
  if (!el) return;
  if (el.dataset.retry !== undefined) return location.reload();
  if (!store || !stateReady) return; // still loading: ignore taps until data is there
  if (el.dataset.close !== undefined) return closeSheet();
  if (el.dataset.tab) { ui.tab = el.dataset.tab; lsSet('bad88-tab', ui.tab); window.scrollTo(0, 0); return render(); }
  if (el.dataset.group) { ui.group = el.dataset.group; lsSet('bad88-group', ui.group); return render(); }
  if (el.dataset.match) { const [a, b, g] = el.dataset.match.split('|'); return scoreSheet(a, b, g); }
  if (el.dataset.ko) return koSheet(el.dataset.ko);
  if (el.dataset.rank) return rankSheet(el.dataset.rank);
  if (el.dataset.history !== undefined) return historySheet();
  if (el.dataset.settings !== undefined) return settingsSheet();
  if (el.dataset.editTeam) return teamSheet(el.dataset.editTeam);
  if (el.dataset.addTeam !== undefined) return teamSheet(null);
  if (el.dataset.player) return playerSheet(el.dataset.player);
  if (el.dataset.officialDraw !== undefined) {
    return confirmSheet('Nạp kết quả bốc thăm chính thức (A 4 đội, B 5, C 3, D 5)? Đội và điểm hiện có sẽ bị thay, tên VĐV theo danh sách bốc thăm (vẫn khôi phục được trong Lịch sử).', async () => {
      const prev = { ...snapshot(), players: state.players || {} };
      const draw = officialDraw(state);
      await store.update({ players: draw.players, teams: draw.teams, scores: {}, rankOverride: {}, ko: {} });
      await store.log({ by: myName(), text: 'Nạp kết quả bốc thăm chính thức (thay toàn bộ đội và điểm)', path: '*', prev });
      toast('Đã nạp 17 đội chính thức');
    }, 'XOA');
  }
  if (el.dataset.testData !== undefined) {
    return confirmSheet('Tạo 17 đội ngẫu nhiên để chạy thử? Đội và điểm hiện có sẽ bị thay (vẫn khôi phục được trong Lịch sử).', async () => {
      const prev = snapshot();
      await store.update({ teams: testTeams(state), scores: {}, rankOverride: {}, ko: {} });
      await store.log({ by: myName(), text: 'Tạo dữ liệu thử (thay toàn bộ đội và điểm)', path: '*', prev });
      toast('Đã tạo 17 đội thử');
    }, 'XOA');
  }
  if (el.dataset.reset !== undefined) {
    return confirmSheet('Xóa toàn bộ đội và điểm? Danh sách VĐV vẫn giữ nguyên (vẫn khôi phục được trong Lịch sử).', async () => {
      const prev = snapshot();
      await store.update({ teams: {}, scores: {}, rankOverride: {}, ko: {} });
      await store.log({ by: myName(), text: 'Xóa toàn bộ đội và điểm', path: '*', prev });
      toast('Đã xóa');
    }, 'XOA');
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'my-name') { lsSet('bad88-name', e.target.value.trim()); toast('Đã lưu tên'); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
let lastWide = window.innerWidth >= 760;
window.addEventListener('resize', () => {
  const wide = window.innerWidth >= 760;
  if (wide !== lastWide && ui.tab === 'bracket' && $('#sheet').hidden) render();
  lastWide = wide;
});

// ---------- start ----------
let stateReady = false; // store created and first data received
let blocked = false; // could not reach tournament data: show "Thử lại"
let syncPending = false;
let pendingSince = 0;
let syncError = false;
const PENDING_SHOW_MS = 1000; // writes normally reach the server faster; avoid a flicker on every save
const pendingVisible = () => syncPending && Date.now() - pendingSince >= PENDING_SHOW_MS;

function renderWaiting() {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));
  $('#view').classList.remove('wide');
  $('#view').innerHTML = blocked
    ? `<div class="blocker" role="alert"><p class="blocker-title">Chưa kết nối được dữ liệu giải.</p>
        <p>Kiểm tra mạng rồi bấm Thử lại.</p><button class="btn primary block" data-retry>Thử lại</button></div>`
    : '<div class="loading">Đang tải dữ liệu giải…</div>';
}

const modeEl = $('#mode');
function setMode() {
  const off = !navigator.onLine;
  let cls; let text; let title = '';
  if (!store || !stateReady) { cls = blocked ? 'err' : 'wait'; text = blocked ? 'Chưa kết nối' : 'Đang tải'; }
  else if (syncError) { cls = 'err'; text = 'Lỗi kết nối'; title = 'Chưa nhận được dữ liệu mới, app đang tự thử lại'; }
  else if (pendingVisible()) { cls = 'pending'; text = 'Chờ gửi'; title = 'Điểm đã lưu trên máy, sẽ gửi khi có mạng'; }
  else if (off) { cls = 'off'; text = 'Mất mạng'; title = 'Điểm nhập lúc này sẽ tự gửi khi có mạng lại'; }
  else { cls = store.mode === 'firebase' ? 'live' : 'demo'; text = store.mode === 'firebase' ? 'Trực tiếp' : 'Chế độ thử'; }
  modeEl.className = `mode ${cls}`;
  modeEl.textContent = text;
  modeEl.title = title;
}

function registerSW() {
  const hadController = !!navigator.serviceWorker?.controller;
  if (IS_TEST || !('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost')) return;
  // Reload for a new version only when no sheet is open (never lose a score being typed),
  // and only after the sheet has been closed for a moment so a just-saved write is stored.
  let sheetChangedAt = 0;
  new MutationObserver(() => { sheetChangedAt = Date.now(); }).observe($('#sheet'), { attributes: true, attributeFilter: ['hidden'] });
  const reloadWhenIdle = () => {
    const t = setInterval(() => {
      if ($('#sheet').hidden && Date.now() - sheetChangedAt >= 1500) { clearInterval(t); location.reload(); }
    }, 500);
  };
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    reg.update().catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && hadController) { reloaded = true; reloadWhenIdle(); } });
  }).catch(() => {});
}

applyTheme(new URLSearchParams(location.search).get('theme') || lsGet('bad88-theme', THEMES[0].id));
(async () => {
  setMode();
  render(); // loading state at once
  window.addEventListener('online', () => { setMode(); toast('Đã có mạng, đang đồng bộ'); });
  window.addEventListener('offline', () => { setMode(); toast('Mất mạng: điểm vẫn lưu, sẽ tự gửi khi có mạng'); });
  // No data after 15 s (no network and nothing cached): say so, keep waiting in the background.
  const slow = setTimeout(() => { if (!stateReady) { blocked = true; setMode(); render(); } }, 15000);
  try {
    store = await createStore();
  } catch (e) {
    console.warn('Không tải được Firebase', e);
    clearTimeout(slow);
    blocked = true;
    setMode();
    render();
    registerSW(); // still install the SW so the Firebase SDK gets cached for next time
    return;
  }
  setWriteErrorHandler((e) => { console.error(e); toast('Không lưu được lên máy chủ, thử lại sau'); });
  setSyncErrorHandler((e) => { console.error(e); syncError = true; setMode(); toast('Lỗi kết nối dữ liệu, đang thử lại'); });
  store.subscribe((s) => {
    state = s;
    syncError = false;
    if (!stateReady) { stateReady = true; blocked = false; clearTimeout(slow); setMode(); return render(); }
    setMode();
    if ($('#sheet').hidden) render();
  });
  store.subscribeLog((l) => { logs = l; if (stateReady && $('#sheet').hidden && ui.tab === 'home') render(); });
  let pendingTimer;
  store.subscribePending?.((p) => {
    if (p && !syncPending) pendingSince = Date.now();
    syncPending = p;
    clearTimeout(pendingTimer);
    if (p) pendingTimer = setTimeout(setMode, PENDING_SHOW_MS + 50);
    setMode();
  });
  setMode();
  render();
  setInterval(() => { if (ui.tab === 'home' && $('#sheet').hidden) render(); }, 60000);
  registerSW();
})();
