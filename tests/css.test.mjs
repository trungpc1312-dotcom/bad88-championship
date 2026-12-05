// BUG-R15: css/style.css must still look right on iOS 15.4–16.1 (no color-mix) and iOS < 18 (backdrop-filter
// needs the -webkit- prefix).
// A declaration that contains var() is "valid at parse time", so on a browser without color-mix() it does not
// fall back to an earlier declaration: it becomes `unset`. That is why every color-mix() declaration must sit in
// an @supports (… color-mix(…)) block, and the same selector must declare the same property earlier, outside it,
// with a plain colour.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Flatten into [{ selector, atRules: [...], decls: [{ prop, value }] }] in source order.
function parse(src) {
  const rules = [];
  const stack = [];
  let buf = '';
  for (const ch of src) {
    if (ch === '{') {
      const prelude = buf.trim(); buf = '';
      if (prelude.startsWith('@')) stack.push({ at: prelude });
      else { const r = { selector: prelude.replace(/\s+/g, ' '), atRules: stack.filter((s) => s.at).map((s) => s.at), decls: [] }; rules.push(r); stack.push({ rule: r }); }
    } else if (ch === '}') {
      const top = stack.pop();
      if (top && top.rule && buf.trim()) top.rule.decls.push(buf.trim());
      buf = '';
    } else if (ch === ';' && stack.length && stack[stack.length - 1].rule) {
      stack[stack.length - 1].rule.decls.push(buf.trim()); buf = '';
    } else buf += ch;
  }
  for (const r of rules) {
    r.decls = r.decls.filter(Boolean).map((d) => { const i = d.indexOf(':'); return { prop: d.slice(0, i).trim(), value: d.slice(i + 1).trim() }; });
  }
  return rules;
}

const rules = parse(css);
assert.ok(rules.length > 50, 'đọc được style.css');

let mixes = 0;
rules.forEach((r, idx) => {
  for (const d of r.decls) {
    if (!/color-mix\(/.test(d.value)) continue;
    mixes++;
    const where = `${r.selector} { ${d.prop}: … }`;
    assert.ok(r.atRules.some((a) => /^@supports\b.*color-mix\(/.test(a)), `${where}: color-mix phải nằm trong @supports (… color-mix(…))`);
    // the fallback: same selector, same property, earlier in the file, outside any color-mix @supports, plain colour
    const fallback = rules.slice(0, idx).some((p) => p.selector === r.selector
      && !p.atRules.some((a) => /color-mix/.test(a))
      && p.decls.some((x) => x.prop === d.prop && !/color-mix\(/.test(x.value)));
    assert.ok(fallback, `${where}: thiếu màu dự phòng (khai báo ${d.prop} thường) ngay trước, cho iOS 15.4–16.1`);
  }
  r.decls.forEach((d, i) => {
    // dvh (Safari 15.4) needs a vh value just before it; inset (Safari 14.1) needs top/right/bottom/left
    if (/\d(dvh|svh|lvh)\b/.test(d.value)) {
      assert.ok(r.decls.slice(0, i).some((x) => x.prop === d.prop && /\dvh\b/.test(x.value)), `${r.selector}: ${d.prop} dùng dvh cần khai báo vh trước cho iOS < 15.4`);
    }
    if (d.prop === 'inset') {
      assert.ok(['top', 'right', 'bottom', 'left'].every((s) => r.decls.some((x) => x.prop === s)), `${r.selector}: inset cần top/right/bottom/left cho iOS 14.0–14.4`);
    }
  });
  const props = r.decls.map((d) => d.prop);
  if (props.includes('backdrop-filter')) {
    assert.ok(props.includes('-webkit-backdrop-filter'), `${r.selector}: backdrop-filter cần thêm -webkit-backdrop-filter cho Safari`);
  }
});
assert.ok(mixes > 0, 'tìm thấy khai báo color-mix');
// nothing outside an @supports block may use color-mix
assert.equal(rules.filter((r) => !r.atRules.length && r.decls.some((d) => /color-mix\(/.test(d.value))).length, 0);
console.log(`css tests passed (${mixes} color-mix declarations with fallback)`);
