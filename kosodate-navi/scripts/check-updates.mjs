// Fetches each official page and compares its "更新日" with the date in data/seido.json.
// Prints a Markdown report. Exit code 2 when a page changed or could not be read.
// Usage: node scripts/check-updates.mjs [--fixtures dir]  (fixtures: <id>.html files, for tests)
import { readFileSync, existsSync } from 'node:fs';

const args = process.argv.slice(2);
const fx = args.includes('--fixtures') ? args[args.indexOf('--fixtures') + 1] : null;
const data = JSON.parse(readFileSync(new URL('../data/seido.json', import.meta.url), 'utf8'));

export function pickDate(html) {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  let m = text.match(/更新日\s*[：:]?\s*(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = text.match(/更新日\s*[：:]?\s*令和\s*(\d{1,2}|元)\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (m) return iso(2018 + (m[1] === '元' ? 1 : +m[1]), +m[2], +m[3]);
  m = text.match(/(?:最終)?更新\s*[：:]?\s*(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  return null;
}
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

async function load(item) {
  if (fx) {
    const p = `${fx}/${item.id}.html`;
    if (!existsSync(p)) throw new Error('fixture missing');
    return readFileSync(p, 'utf8');
  }
  const res = await fetch(item.url, { headers: { 'user-agent': 'kosodate-navi-checker/1.0' }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

const rows = [];
let bad = 0;
for (const item of data.items) {
  try {
    const found = pickDate(await load(item));
    if (!found) { rows.push(['読めない', item, '更新日が見つからない']); bad++; }
    else if (found > item.updated) { rows.push(['更新あり', item, `${item.updated} → ${found}`]); bad++; }
    else rows.push(['変わらず', item, found]);
  } catch (e) { rows.push(['読めない', item, e.message]); bad++; }
}
const out = [`# 公式ページの更新チェック（${new Date().toISOString().slice(0, 10)}）`, '',
  bad ? `${bad}件の確認が必要です。内容を読み直し、data/seido.json を直してください。` : 'すべて前回の確認から変わっていません。', '',
  '| 状態 | 制度 | 詳細 |', '|---|---|---|',
  ...rows.map(([s, it, d]) => `| ${s} | [${it.name}](${it.url}) | ${d} |`)].join('\n');
console.log(out);
process.exitCode = bad ? 2 : 0;
