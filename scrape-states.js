/**
 * PlaySlip — Ohio + other states results updater
 *
 * Runs in GitHub Actions right after the Michigan updater (scrape.js).
 * Official sources only:
 *
 *   data/oh-draws.json  Ohio Pick 3 / Pick 4 / Pick 5 (midday + evening),
 *                       same shape as mi-draws.json so the app's lookup,
 *                       Hot list and Lining Up engines work on it unchanged.
 *                       Source: Ohio Lottery "Winning Numbers Annual Archive"
 *                       spreadsheet — the same year button a person clicks.
 *                       2011 to today.
 *
 *   data/us-draws.json  Other states' Pick 3 / Pick 4 for "All states tonight"
 *                       and the "Other states" follow record.
 *                       New York  — NY State Open Data (Numbers / Win 4)
 *                       Texas     — Texas Lottery CSV downloads
 *                       Pennsylvania — PA Lottery results feed (recent draws;
 *                                      history builds from here forward)
 *                       Québec    — Loto-Québec La Quotidienne 3 / 4 results
 *
 * Every source is wrapped on its own: one state failing never blocks the rest
 * and never wipes data we already have.
 *
 * BACKFILL_STATES=1 pulls every Ohio year from 2011 (one time, ~2 min).
 */

const fs = require('fs');
const path = require('path');

const OH_PATH = path.join(__dirname, 'data', 'oh-draws.json');
const US_PATH = path.join(__dirname, 'data', 'us-draws.json');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const BACKFILL = process.env.BACKFILL_STATES === '1';
/** Other-state history kept from this date on (keeps the file phone-sized). */
const US_SINCE = '2010-01-01';

const etNow = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function readJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}

/** Merge rows into a stream: newest first, one row per date (latest source wins). */
function mergeRows(existing = [], incoming = []) {
  const byDate = new Map(existing.map((r) => [r[0], r]));
  let fresh = 0;
  for (const r of incoming) {
    const had = byDate.get(r[0]);
    if (!had) fresh++;
    if (!had || had[1] !== r[1]) byDate.set(r[0], r);
  }
  const rows = [...byDate.values()].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
  return { rows, fresh };
}

// ── Ohio ──────────────────────────────────────────────────────────────────

const OH_ARCHIVE = 'https://www.ohiolottery.com/winning-numbers/check-your-numbers/winning-numbers-archive';

/**
 * Annual CSV: "Day - Draw, Date, Pick 3, Pick 4, Pick 5, Classic Lotto, ..."
 *   WED - EVE,1/1/2025,381,3475,94598,,,...
 * Pick numbers keep their leading zeros in the raw file ("0952", "07324").
 */
function parseOhioCsv(text) {
  const out = { d3m: [], d3e: [], d4m: [], d4e: [], d5m: [], d5e: [] };
  for (const line of text.split(/\r?\n/).slice(1)) {
    const c = line.split(',');
    if (c.length < 5) continue;
    const draw = /-\s*(MID|EVE)/i.exec(c[0]);
    const dm = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((c[1] || '').trim());
    if (!draw || !dm) continue;
    const date = iso(dm[3], dm[1], dm[2]);
    const t = draw[1].toUpperCase() === 'MID' ? 'm' : 'e';
    [[3, c[2]], [4, c[3]], [5, c[4]]].forEach(([n, v]) => {
      const s = String(v || '').trim();
      if (!/^\d+$/.test(s) || s.length > n) return;
      out[`d${n}${t}`].push([date, s.padStart(n, '0')]);
    });
  }
  return out;
}

async function pullOhio() {
  const { chromium } = require('playwright');
  const data = readJson(OH_PATH, {
    generated: '', source: 'Ohio Lottery official Winning Numbers Annual Archive (ohiolottery.com)',
    coverage: '', streams: {},
  });
  const now = etNow();
  const year = now.getFullYear();
  const haveAny = Object.keys(data.streams).length > 0;
  let years;
  if (BACKFILL || !haveAny) {
    years = [];
    for (let y = year; y >= 2011; y--) years.push(y);
  } else {
    years = [year];
    if (now.getMonth() === 0 && now.getDate() <= 7) years.push(year - 1);
  }

  const browser = await chromium.launch();
  let added = 0;
  try {
    const ctx = await browser.newContext({ acceptDownloads: true, userAgent: UA });
    const page = await ctx.newPage();
    await page.goto(OH_ARCHIVE, { waitUntil: 'domcontentloaded', timeout: 60000 });
    for (const y of years) {
      try {
        const btn = page.locator('button', { hasText: new RegExp(`^\\s*${y}\\s*$`) }).first();
        await btn.waitFor({ timeout: 30000 });
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), btn.click()]);
        const text = fs.readFileSync(await dl.path(), 'utf8');
        const parsed = parseOhioCsv(text);
        const n = Object.values(parsed).reduce((a, r) => a + r.length, 0);
        if (n < 10) throw new Error(`only ${n} rows`);
        for (const [k, rows] of Object.entries(parsed)) {
          const m = mergeRows(data.streams[k], rows);
          data.streams[k] = m.rows;
          added += m.fresh;
        }
        console.log(`OH ${y}: ${n} rows`);
      } catch (err) {
        console.error(`OH ${y}: FAILED — ${err.message}`);
      }
    }
  } finally {
    await browser.close();
  }

  const firsts = Object.values(data.streams).map((r) => r.at(-1)?.[0]).filter(Boolean).sort();
  const lasts = Object.values(data.streams).map((r) => r[0]?.[0]).filter(Boolean).sort();
  if (lasts.length) {
    data.generated = lasts.at(-1);
    data.coverage = `${firsts[0]} to ${lasts.at(-1)}`;
    fs.writeFileSync(OH_PATH, JSON.stringify(data));
  }
  console.log(`OH: +${added} new`);
  return added;
}

// ── Other states ──────────────────────────────────────────────────────────

const STATES = {
  NY: { name: 'New York', games: { 3: 'Numbers', 4: 'Win 4' }, times: { m: 'Midday', e: 'Evening' } },
  TX: { name: 'Texas', games: { 3: 'Pick 3', 4: 'Daily 4' }, times: { mo: 'Morning', d: 'Day', e: 'Evening', n: 'Night' } },
  PA: { name: 'Pennsylvania', games: { 3: 'Pick 3', 4: 'Pick 4', 5: 'Pick 5' }, times: { m: 'Day', e: 'Evening' } },
  QC: { name: 'Québec', games: { 3: 'Quotidienne 3', 4: 'Quotidienne 4' }, times: { e: 'Evening' } },
  FL: { name: 'Florida', games: { 3: 'Pick 3', 4: 'Pick 4', 5: 'Pick 5' }, times: { m: 'Midday', e: 'Evening' } },
  NC: { name: 'North Carolina', games: { 3: 'Pick 3', 4: 'Pick 4' }, times: { m: 'Daytime', e: 'Evening' } },
  VA: { name: 'Virginia', games: { 3: 'Pick 3', 4: 'Pick 4' }, times: { m: 'Day', e: 'Night' } },
  NJ: { name: 'New Jersey', games: { 3: 'Pick-3', 4: 'Pick-4' }, times: { m: 'Midday', e: 'Evening' } },
  CA: { name: 'California', games: { 3: 'Daily 3', 4: 'Daily 4' }, times: { m: 'Midday', e: 'Evening' } },
  LA: { name: 'Louisiana', games: { 3: 'Pick 3', 4: 'Pick 4', 5: 'Pick 5' }, times: { e: 'Evening' } },
  WI: { name: 'Wisconsin', games: { 3: 'Pick 3', 4: 'Pick 4' }, times: { m: 'Midday', e: 'Evening' } },
  DC: { name: 'Washington DC', games: { 3: 'DC 3', 4: 'DC 4', 5: 'DC 5' }, times: { m: 'Midday', e: 'Evening', n: 'Night' } },
  MO: { name: 'Missouri', games: { 3: 'Pick 3', 4: 'Pick 4' }, times: { m: 'Midday', e: 'Evening' } },
  MA: { name: 'Massachusetts', games: { 4: 'Numbers Game' }, times: { m: 'Midday', e: 'Evening' } },
  WA: { name: 'Washington', games: { 3: 'Pick 3' }, times: { e: 'Evening' } },
  CT: { name: 'Connecticut', games: { 3: 'Play3', 4: 'Play4' }, times: { m: 'Day', e: 'Night' } },
  KS: { name: 'Kansas', games: { 3: 'Pick 3' }, times: { m: 'Midday', e: 'Evening' } },
  WV: { name: 'West Virginia', games: { 3: 'Daily 3', 4: 'Daily 4' }, times: { e: 'Evening' } },
  SC: { name: 'South Carolina', games: { 3: 'Pick 3', 4: 'Pick 4' }, times: { m: 'Midday', e: 'Evening' } },
  IA: { name: 'Iowa', games: { 3: 'Pick 3', 4: 'Pick 4' }, times: { m: 'Midday', e: 'Evening' } },
  OK: { name: 'Oklahoma', games: { 3: 'Pick 3' }, times: { e: 'Evening' } },
  TS: { name: 'Tri-State (ME · NH · VT)', games: { 3: 'Pick 3', 4: 'Pick 4' }, times: { m: 'Day', e: 'Evening' } },
  CO: { name: 'Colorado', games: { 3: 'Pick 3' }, times: { m: 'Midday', e: 'Evening' } },
  MN: { name: 'Minnesota', games: { 3: 'Pick 3' }, times: { e: 'Evening' } },
  IN: { name: 'Indiana', games: { 3: 'Daily 3', 4: 'Daily 4' }, times: { m: 'Midday', e: 'Evening' } },
  AZ: { name: 'Arizona', games: { 3: 'Pick 3' }, times: { m: 'Midday', e: 'Evening' } },
  DE: { name: 'Delaware', games: { 3: 'Play 3', 4: 'Play 4' }, times: { m: 'Day', e: 'Night' } },
};

async function getText(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function pullNY() {
  const rows = JSON.parse(await getText(
    `https://data.ny.gov/resource/hsys-3def.json?$limit=50000&$order=draw_date%20DESC&$where=draw_date>='${US_SINCE}T00:00:00'`));
  const s = { '3m': [], '3e': [], '4m': [], '4e': [] };
  for (const r of rows) {
    const d = String(r.draw_date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    // Open Data drops leading zeros ("88" is 088), so pad back.
    const put = (k, v, n) => { const t = String(v ?? '').trim(); if (/^\d+$/.test(t) && t.length <= n) s[k].push([d, t.padStart(n, '0')]); };
    put('3m', r.midday_daily, 3); put('3e', r.evening_daily, 3);
    put('4m', r.midday_win_4, 4); put('4e', r.evening_win_4, 4);
  }
  if (s['3e'].length < 100) throw new Error(`only ${s['3e'].length} rows`);
  return s;
}

async function pullTX() {
  const base = 'https://www.texaslottery.com/export/sites/lottery/Games';
  const files = [
    ['3', 'Pick_3', 'pick3', 3], ['4', 'Daily_4', 'daily4', 4],
  ];
  const times = { mo: 'morning', d: 'day', e: 'evening', n: 'night' };
  const s = {};
  for (const [g, dir, stem, n] of files) {
    for (const [t, word] of Object.entries(times)) {
      try {
        const csv = await getText(`${base}/${dir}/Winning_Numbers/${stem}${word}.csv`);
        // "Pick 3 Night,10,25,1993,3,2,9,,"  →  game, month, day, year, digits..., extras
        const rows = [];
        for (const line of csv.split(/\r?\n/)) {
          const c = line.split(',');
          if (c.length < 4 + n) continue;
          const d = iso(c[3].trim(), c[1].trim(), c[2].trim());
          const digits = c.slice(4, 4 + n).map((x) => x.trim());
          if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || digits.some((x) => !/^\d$/.test(x)) || d < US_SINCE) continue;
          rows.push([d, digits.join('')]);
        }
        s[g + t] = rows.sort((a, b) => (a[0] < b[0] ? 1 : -1));
      } catch (err) {
        console.error(`TX ${stem}${word}: FAILED — ${err.message}`);
      }
    }
  }
  if (!Object.keys(s).length) throw new Error('no Texas files');
  return s;
}

async function pullPA(existing) {
  // Pennsylvania Lottery's printable Past Winning Numbers pages: one game and
  // drawing per id, a whole year per page (id 1/2 PICK 3 Day/Evening, 3/4
  // PICK 4, 5/6 PICK 5). Rows read "12/31/2025 2 2 1 Wild Ball: 2"; the Wild
  // Ball is left out.
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const now = etNow();
  const years = [];
  if (BACKFILL || have < 500) for (let y = 2010; y <= now.getFullYear(); y++) years.push(y);
  else { years.push(now.getFullYear()); if (now.getMonth() === 0) years.push(now.getFullYear() - 1); }
  for (const [id, n, t] of [[1, 3, 'm'], [2, 3, 'e'], [3, 4, 'm'], [4, 4, 'e'], [5, 5, 'm'], [6, 5, 'e']]) {
    for (const y of years) {
      const html = await getText(`https://www.palottery.pa.gov/Games/Print-Past-Winning-Numbers.aspx?id=${id}&year=${y}&print=1`);
      const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
      const re = new RegExp(`(\\d{1,2})/(\\d{1,2})/(\\d{4})\\s+((?:\\d\\s+){${n - 1}}\\d)(?!\\s+\\d\\b)`, 'g');
      for (const m of text.matchAll(re)) {
        const d = iso(Number(m[3]), Number(m[1]), Number(m[2]));
        if (d >= US_SINCE) push(s, `${n}${t}`, [d, m[4].replace(/\D/g, '')]);
      }
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Loto-Québec: one drawing a day at 10:30 pm ET. Past years come from the
// official "Résultats des dernières années" table (plain HTML: date, Q2, Q3,
// Q4). The current year isn't in that table, so recent days are read from the
// official results page for each date (rendered in a browser).
const QC_BASE = 'https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats';

function parseQcYear(html) {
  // Works for both page styles (quoted and minified attributes): strip to
  // text, then walk it. A date starts a row; the first 3-digit and first
  // 4-digit numbers after it are that day's Quotidienne 3 and 4.
  const s = { '3e': [], '4e': [] };
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  let date = null, got3 = false, got4 = false;
  for (const tok of text.split(/\s+/)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(tok)) { date = tok; got3 = got4 = false; continue; }
    if (!date || !/^\d+$/.test(tok)) continue;
    if (tok.length === 3 && !got3) { s['3e'].push([date, tok]); got3 = true; }
    else if (tok.length === 4 && !got4) { s['4e'].push([date, tok]); got4 = true; }
  }
  return s;
}

const FR_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

async function pullQC(existing) {
  const s = { '3e': [], '4e': [] };
  const add = (got) => { for (const k of ['3e', '4e']) s[k].push(...got[k]); };
  const nowY = etNow().getFullYear();
  const have = existing?.streams?.['3e']?.length || 0;
  const firstYear = BACKFILL || have < 1000 ? 2010 : nowY - 1;
  for (let y = firstYear; y <= nowY; y++) {
    try {
      const got = parseQcYear(await getText(`${QC_BASE}?annee=${y}&widget=resultats-anterieurs&noProduit=207`));
      add(got);
      console.log(`QC ${y}: ${got['3e'].length} days`);
    } catch (err) {
      console.error(`QC ${y}: FAILED — ${err.message}`);
    }
  }
  // Recent days: anything we don't have yet in the last 40 days (or, on a
  // backfill, since Jan 1 — the current year isn't in the yearly table).
  const known = new Set([...(existing?.streams?.['3e'] || []), ...s['3e']].map((r) => r[0]));
  const want = [];
  const today = etNow();
  const today0 = etNow();
  const back = BACKFILL ? Math.ceil((today0 - new Date(today0.getFullYear(), 0, 1)) / 86400000) : 40;
  for (let i = 0; i <= back; i++) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const iso_ = iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
    if (!known.has(iso_)) want.push(iso_);
  }
  if (want.length) {
    const { chromium } = require('playwright');
    const browser = await chromium.launch();
    try {
      const page = await (await browser.newContext({ userAgent: UA, locale: 'fr-CA' })).newPage();
      for (const d of want) {
        try {
          const [y, mo, da] = d.split('-').map(Number);
          const label = `${da === 1 ? "1er" : da} ${FR_MONTHS[mo - 1]} ${y}`;   // French: "1er décembre"
          await page.goto(`${QC_BASE}?date=${d}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
          await page.waitForFunction((l) => document.body.innerText.includes(l), label, { timeout: 15000 }).catch(() => {});
          const text = await page.evaluate(() => (document.querySelector('#lqZoneOutputOutilsResultats') || document.body).innerText);
          if (!text.includes(label)) continue;            // no drawing that day (or not posted yet)
          const nums = [...text.slice(text.indexOf(label)).matchAll(/^\s*(\d{2,7})\s*$/gm)].map((m) => m[1]);
          const q3 = nums.find((n) => n.length === 3);
          const q4 = nums.find((n) => n.length === 4);
          if (q3) s['3e'].push([d, q3]);
          if (q4) s['4e'].push([d, q4]);
        } catch (err) {
          console.error(`QC ${d}: FAILED — ${err.message}`);
        }
      }
    } finally {
      await browser.close();
    }
  }
  if (!s['3e'].length && !have) throw new Error('no rows');
  return s;
}

// Florida: official "Winning Number History" PDFs (every drawing back to the
// 1980s). Rows look like "12/03/26   E   6-   8-   4   FB 2", three columns
// to a line, so match every occurrence rather than whole lines.
async function pullFL() {
  const { execFileSync } = require('child_process');
  const os = require('os');
  const s = {};
  for (const n of [3, 4, 5]) {
    try {
      const res = await fetch(`https://files.floridalottery.com/exptkt/p${n}.pdf`, { headers: { 'user-agent': UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const tmp = path.join(os.tmpdir(), `fl-p${n}.pdf`);
      fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
      const text = execFileSync('pdftotext', ['-layout', tmp, '-'], { maxBuffer: 64 * 1024 * 1024 }).toString();
      const digit = '(\\d)\\s*-\\s*';
      const re = new RegExp(`(\\d\\d)/(\\d\\d)/(\\d\\d)\\s+([EM])\\s+${digit.repeat(n - 1)}(\\d)`, 'g');
      for (const m of text.matchAll(re)) {
        const yy = Number(m[3]);
        const d = iso(yy >= 80 ? 1900 + yy : 2000 + yy, m[1], m[2]);
        if (d < US_SINCE) continue;
        const k = `${n}${m[4] === 'M' ? 'm' : 'e'}`;
        (s[k] = s[k] || []).push([d, m.slice(5, 5 + n).join('')]);
      }
      console.log(`FL p${n}: ${(s[n + 'm'] || []).length + (s[n + 'e'] || []).length} drawings`);
    } catch (err) {
      console.error(`FL p${n}: FAILED — ${err.message}`);
    }
  }
  if (!Object.keys(s).length) throw new Error('no Florida files');
  return s;
}

// North Carolina: official CSV downloads. "Date","Day/Eve","Ball 1",…
async function pullNC() {
  const s = {};
  for (const n of [3, 4]) {
    const csv = await getText(`https://nclottery.com/pick${n}-download`);
    for (const line of csv.split(/\r?\n/)) {
      const c = line.split(',').map((x) => x.replace(/"/g, '').trim());
      const dm = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(c[0] || '');
      if (!dm || !/^[DE]$/.test(c[1] || '')) continue;
      const digits = c.slice(2, 2 + n);
      if (digits.some((x) => !/^\d$/.test(x))) continue;
      const d = iso(dm[3], dm[1], dm[2]);
      if (d < US_SINCE) continue;
      const k = `${n}${c[1] === 'D' ? 'm' : 'e'}`;
      (s[k] = s[k] || []).push([d, digits.join('')]);
    }
  }
  return s;
}

// Virginia: official "Download All" text files.
//   12/3/2026; Day: 8,9,9; Fireball: 0; Night: 5,5,7; Fireball: 1
async function pullVA() {
  const s = {};
  for (const [n, id] of [[3, 1050], [4, 1040]]) {
    const txt = await getText(`https://www.valottery.com/api/v1/downloadall?gameId=${id}`);
    for (const line of txt.split(/\r?\n/)) {
      const dm = /^(\d{1,2})\/(\d{1,2})\/(\d{4});/.exec(line);
      if (!dm) continue;
      const d = iso(dm[3], dm[1], dm[2]);
      if (d < US_SINCE) continue;
      for (const [word, t] of [['Day', 'm'], ['Night', 'e']]) {
        const m = new RegExp(`${word}:\\s*([\\d,]+)`).exec(line);
        if (!m) continue;
        const digits = m[1].split(',').filter(Boolean);
        if (digits.length !== n) continue;
        const k = `${n}${t}`;
        (s[k] = s[k] || []).push([d, digits.join('')]);
      }
    }
  }
  return s;
}

// New Jersey: the results search on njlottery.com (its own draws feed).
// History there goes back about two years; it grows from here.
async function pullNJ(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const from = BACKFILL || have < 500 ? Date.UTC(2010, 0, 1) : Date.now() - 45 * 86400000;
  // The feed only answers about a year and a half per request, so walk it in
  // one-year windows.
  const YEAR = 365 * 86400000;
  for (const [n, name] of [[3, 'Pick 3'], [4, 'Pick 4']]) {
    for (let a = from; a < Date.now(); a += YEAR) {
      const b = Math.min(a + YEAR, Date.now());
      let url = `https://www.njlottery.com/api/v1/draw-games/draws/page?date-from=${a}&date-to=${b}&game-names=${encodeURIComponent(name)}&status=CLOSED&size=1000&page=0`;
      for (let guard = 0; url && guard < 10; guard++) {
        const j = JSON.parse(await getText(url));
        for (const dr of j.draws || []) {
          const reg = (dr.results || []).find((r) => /^regular$/i.test(r.drawType || ''));
          const digits = String(reg?.primary?.[0] || '');
          if (!new RegExp(`^\\d{${n}}$`).test(digits)) continue;
          const d = new Date(dr.drawTime).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
          const t = /MID/i.test(dr.name) ? 'm' : 'e';
          (s[`${n}${t}`] = s[`${n}${t}`] || []).push([d, digits]);
        }
        url = j.nextItems > 0 && j.nextPageUrl ? `https://www.njlottery.com${j.nextPageUrl.replace(/ /g, '%20')}` : null;
      }
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

const push = (s, k, row) => { (s[k] = s[k] || []).push(row); };

// California: the past-results feed behind calottery.com (50 drawings a
// page, newest first). Daily 3 draws twice a day; on a date with two draws
// the lower draw number is midday.
async function pullCA(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const maxPages = BACKFILL || have < 500 ? 400 : 3;
  for (const [n, id] of [[3, 9], [4, 14]]) {
    const byDate = new Map();
    for (let page = 1; page <= maxPages; page++) {
      let rows = [];
      for (let attempt = 0; attempt < 4 && !rows.length; attempt++) {
        if (attempt) await new Promise((r) => setTimeout(r, 2000 * attempt));
        try {
          const j = JSON.parse((await getText(`https://www.calottery.com/api/DrawGameApi/DrawGamePastDrawResults/${id}/${page}/50`)) || 'null') || {};
          rows = j.PreviousDraws || [];
        } catch { rows = []; }
      }
      if (!rows.length) break;
      await new Promise((r) => setTimeout(r, 250));
      let old = false;
      for (const dr of rows) {
        const d = String(dr.DrawDate || '').slice(0, 10);
        if (d < US_SINCE) { old = true; continue; }
        const digits = Object.keys(dr.WinningNumbers || {}).sort((a, b) => a - b).map((k) => dr.WinningNumbers[k].Number).join('');
        if (!new RegExp(`^\\d{${n}}$`).test(digits)) continue;
        byDate.set(d, [...(byDate.get(d) || []), [dr.DrawNumber, digits]]);
      }
      if (old) break;
    }
    const todayET = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    for (const [d, list] of byDate) {
      list.sort((a, b) => a[0] - b[0]);
      if (n === 4) { push(s, '4e', [d, list[list.length - 1][1]]); continue; }
      if (list.length >= 2) { push(s, '3m', [d, list[0][1]]); push(s, '3e', [d, list[list.length - 1][1]]); }
      else push(s, d >= todayET ? '3m' : '3e', [d, list[0][1]]);   // only one so far today = midday
    }
  }
  return s;
}

// Louisiana: official "Download All" CSVs, one drawing a day.
async function pullLA() {
  const s = {};
  for (const n of [3, 4, 5]) {
    const csv = await getText(`https://louisianalottery.com/csv/pick-${n}.csv`);
    for (const line of csv.split(/\r?\n/).slice(1)) {
      const c = line.split(',').map((x) => x.replace(/"/g, '').trim());
      const d = (c[0] || '').slice(0, 10);
      const digits = c.slice(1, 1 + n);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < US_SINCE || digits.some((x) => !/^\d$/.test(x))) continue;
      push(s, `${n}e`, [d, digits.join('')]);
    }
  }
  return s;
}

// Wisconsin: the "Download List" CSV on wilottery.com (date range).
//   2026-12-04,Midday,7,5,0   (older rows have no draw name: evening)
async function pullWI() {
  const s = {};
  const end = etNow();
  const endS = `${String(end.getMonth() + 1).padStart(2, '0')}/${String(end.getDate()).padStart(2, '0')}/${end.getFullYear()}`;
  for (const n of [3, 4]) {
    const csv = await getText(`https://wilottery.com/winners/draw-history?csv=1&game=pick-${n}&start=01/01/2010&end=${endS}`);
    for (const line of csv.split(/\r?\n/)) {
      const c = line.split(',').map((x) => x.replace(/"/g, '').trim());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c[0] || '') || c[0] < US_SINCE) continue;
      const digits = c.slice(2, 2 + n);
      if (digits.some((x) => !/^\d$/.test(x))) continue;
      push(s, `${n}${/mid/i.test(c[1]) ? 'm' : 'e'}`, [c[0], digits.join('')]);
    }
  }
  return s;
}

// Washington DC: the past draw numbers search on dclottery.com (HTML table,
// paged). Walked a year at a time.
async function pullDC(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const nowY = etNow().getFullYear();
  const firstY = BACKFILL || have < 500 ? 2010 : nowY - (etNow().getMonth() === 0 ? 1 : 0);
  for (const [n, game] of [[3, 10], [4, 11], [5, 12]]) {
    for (let y = firstY; y <= nowY; y++) {
      let lastFirst = '';
      for (let page = 0; page < 60; page++) {
        const html = await getText(`https://dclottery.com/winning-numbers/past-draw-numbers?game=${game}&drawing_date=custom_range&date%5Bmin%5D=${y}-01-01&date%5Bmax%5D=${y}-12-31&page=${page}`);
        let found = 0;
        const first = /datetime="([^"]+)"/.exec(html)?.[1] || '';
        if (!first || first === lastFirst) break;   // past the last page
        lastFirst = first;
        for (const tr of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
          const dt = /datetime="(\d{4}-\d{2}-\d{2})/.exec(tr[1]);
          if (!dt) continue;
          const cells = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
          const draw = cells[1] || '';
          const digits = (cells[2] || '').split(' ').filter((x) => /^\d$/.test(x)).slice(0, n);
          if (digits.length !== n || dt[1] < US_SINCE) continue;
          // Draw column is the time: 1:50pm midday, 7:50pm evening, 11:30pm night.
          const tm = /(\d{1,2}):(\d{2})\s*([ap])m/i.exec(draw);
          let hr = tm ? Number(tm[1]) % 12 + (/p/i.test(tm[3]) ? 12 : 0) : 19;
          const t = hr < 17 ? 'm' : hr < 22 ? 'e' : 'n';
          push(s, `${n}${t}`, [dt[1], digits.join('')]);
          found++;
        }
        if (!found) break;
      }
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Missouri: the "Download Excel Spreadsheet" on molottery.com's past numbers
// page — every drawing back to 1998, one row each:
//   07-12-2026 | Evening | 3 -- 5 -- 9 | 7 (Wild Ball)   (day-month-year)
function xlsxRows(buf) {
  const { execFileSync } = require('child_process');
  const os = require('os');
  const f = path.join(os.tmpdir(), `x${Date.now()}${Math.random().toString(36).slice(2)}.xlsx`);
  fs.writeFileSync(f, buf);
  const part = (name) => { try { return execFileSync('unzip', ['-p', f, name], { maxBuffer: 1 << 28 }).toString('utf8'); } catch { return ''; } };
  const unx = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const shared = [...part('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => unx([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const rows = [];
  for (const r of part('xl/worksheets/sheet1.xml').matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /r="([A-Z]+)\d+"/.exec(c[1])?.[1] || 'A';
      const col = [...ref].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1];
      const inl = /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[2] || '')?.[1];
      row[col] = /t="s"/.test(c[1]) ? shared[Number(v)] : unx(inl ?? v ?? '');
    }
    rows.push(row);
  }
  try { fs.unlinkSync(f); } catch {}
  return rows;
}

async function pullMO() {
  const s = {};
  for (const n of [3, 4]) {
    const res = await fetch(`https://www.molottery.com/pick${n}/past-winning-numbers.do?order=desc`, { headers: { 'user-agent': UA } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    for (const r of xlsxRows(Buffer.from(await res.arrayBuffer()))) {
      const dm = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(r[0] || '').trim());
      if (!dm) continue;
      const d = `${dm[3]}-${dm[2]}-${dm[1]}`;
      const digits = String(r[2] || '').split('--').map((x) => x.trim());
      if (digits.length !== n || digits.some((x) => !/^\d$/.test(x)) || d < US_SINCE) continue;
      push(s, `${n}${/mid/i.test(r[1] || '') ? 'm' : 'e'}`, [d, digits.join('')]);
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Massachusetts: The Numbers Game results feed behind masslottery.com
// (a year per request). drawSequence 1 = midday, 0 = evening (before
// midday drawings began every drawing is 0).
async function pullMA(existing) {
  const s = {};
  const have = existing?.streams?.['4e']?.length || 0;
  const now = etNow();
  const today = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const spans = [];
  if (BACKFILL || have < 500) {
    for (let y = 2010; y <= now.getFullYear(); y++) spans.push([`${y}-01-01`, `${y}-12-31`]);
  } else {
    const a = new Date(now); a.setDate(a.getDate() - 45);
    spans.push([iso(a.getFullYear(), a.getMonth() + 1, a.getDate()), today]);
  }
  for (const [a, b] of spans) {
    const j = JSON.parse(await getText(`https://www.masslottery.com/api/v1/draw-results/the_numbers_game?draw_date_min=${a}&draw_date_max=${b}`));
    for (const dr of j.winningNumbers || []) {
      const digits = (dr.winningNumbers || []).join('');
      if (!/^\d{4}$/.test(digits) || !/^\d{4}-\d{2}-\d{2}$/.test(dr.drawDate || '')) continue;
      push(s, `4${dr.drawSequence === 1 ? 'm' : 'e'}`, [dr.drawDate, digits]);
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Delaware: the printable month pages on delottery.com (Search Winners).
// Two columns per day: Day (sun icon) then Night (moon icon); an empty cell
// means no drawing that time.
async function pullDE(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const now = etNow();
  const months = [];
  const start = BACKFILL || have < 500 ? new Date(2010, 0, 1) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
  for (let d = new Date(start); d <= now; d.setMonth(d.getMonth() + 1)) months.push([d.getFullYear(), d.getMonth() + 1]);
  for (const n of [3, 4]) {
    for (const [y, m] of months) {
      const html = await getText(`https://www.delottery.com/Winning-Numbers/Search-Winners-Printable/${y}/${m}/Play${n}`);
      const head = /<thead>([\s\S]*?)<\/thead>/.exec(html)?.[1] || '';
      const cols = [...head.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].slice(1).map((c) => (/moon/.test(c[1]) ? 'e' : 'm'));
      for (const tr of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
        const cells = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1].replace(/<[^>]+>/g, '').trim());
        const dm = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(cells[0] || '');
        if (!dm) continue;
        const d = iso(Number(dm[3]), Number(dm[1]), Number(dm[2]));
        cells.slice(1).forEach((v, i) => {
          if (new RegExp(`^\\d{${n}}$`).test(v) && cols[i] && d >= US_SINCE) push(s, `${n}${cols[i]}`, [d, v]);
        });
      }
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Washington: Past Drawings on walottery.com, a whole year per page
// (unittype=year&unitcount=2016). One drawing a night; each drawing is a
// small table: a header with the date, then the three balls.
async function pullWA(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const now = etNow();
  const years = [];
  if (BACKFILL || have < 500) for (let y = 2010; y <= now.getFullYear(); y++) years.push(y);
  else { years.push(now.getFullYear()); if (now.getMonth() === 0) years.push(now.getFullYear() - 1); }
  const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  for (const y of years) {
    const html = await getText(`https://walottery.com/WinningNumbers/PastDrawings.aspx?gamename=pick3&unittype=year&unitcount=${y}`);
    for (const t of html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/g)) {
      const dm = /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w* (\d{1,2}), (\d{4})/.exec(t[1]);
      if (!dm) continue;
      const balls = [...t[1].matchAll(/<li[^>]*>\s*(\d)\s*<\/li>/g)].map((m) => m[1]);
      if (balls.length !== 3) continue;
      const d = iso(Number(dm[3]), MON[dm[1]], Number(dm[2]));
      if (d >= US_SINCE) push(s, '3e', [d, balls.join('')]);
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Connecticut: the results feed behind ctlottery.com's All Winning Numbers
// page (a year at a time). History there starts around 2022.
async function pullCT(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const now = etNow();
  const today = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const spans = [];
  if (BACKFILL || have < 500) for (let y = 2019; y <= now.getFullYear(); y++) spans.push([`${y}-01-01`, `${y}-12-31`]);
  else { const a = new Date(now); a.setDate(a.getDate() - 45); spans.push([iso(a.getFullYear(), a.getMonth() + 1, a.getDate()), today]); }
  for (const [game, n, t] of [['play3day', 3, 'm'], ['play3night', 3, 'e'], ['play4day', 4, 'm'], ['play4night', 4, 'e']]) {
    for (const [a, b] of spans) {
      for (let offset = 0; offset < 5000; offset += 1000) {
        const j = JSON.parse(await getText(`https://ctlottery.com/api/winning-numbers?game=${game}&from=${a}&to=${b}&limit=1000&offset=${offset}`));
        for (const dr of j.draws || []) {
          const digits = (dr.whiteBalls || []).join('');
          if (new RegExp(`^\\d{${n}}$`).test(digits) && /^\d{4}-\d{2}-\d{2}$/.test(dr.drawDate || '') && dr.drawDate >= US_SINCE) push(s, `${n}${t}`, [dr.drawDate, digits]);
        }
        if (!j.draws || j.draws.length < 1000) break;
      }
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Kansas and West Virginia: the public results feed behind each lottery's own
// site (Pick 3 / Daily 3 / Daily 4 pages). Pages of up to 500 drawings,
// newest first. Its drawingDate is the UTC date, so a 9:10 pm Central
// drawing would land on the next day; the date is taken from the drawing's
// time in Eastern instead. History there starts in fall 2023.
function etDate(isoTime) {
  return new Date(isoTime).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}
async function pullGateway(host, games, existing) {
  const s = {};
  const have = existing?.streams?.[games[0].stream]?.length || 0;
  const full = BACKFILL || have < 300;
  for (const g of games) {
    for (let page = 0; page < 40; page++) {
      const size = full ? 500 : 60;
      const j = JSON.parse(await getText(`https://${host}/services/jackpot/api/v1/jackpot-results?gameId=${g.id}&jackpotStatus=${g.status}&page=${page}&size=${size}&sort=externalId,drawDate,desc${g.extra || ''}`));
      for (const dr of j.content || []) {
        const digits = (dr.resultData || []).filter((r) => r.type === 'NORMAL' || r.type === 'REGULAR')
          .sort((a, b) => a.order - b.order).map((r) => r.data).join('');
        if (!dr.drawDate || digits.length !== g.n || !/^\d+$/.test(digits)) continue;
        const d = etDate(dr.drawDate);
        if (d >= US_SINCE) push(s, g.stream, [d, digits]);
      }
      if (!full || j.last || !(j.content || []).length) break;
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}
const pullKS = (ex) => pullGateway('gateway-web.loyalty.playonkansas.com', [
  { id: 9, n: 3, stream: '3m', status: 'COMPLETE', extra: '&doublePlay=FALSE' },
  { id: 10, n: 3, stream: '3e', status: 'COMPLETE', extra: '&doublePlay=FALSE' },
], ex);
const pullOK = (ex) => pullGateway('gateway-web.oklottery.com', [
  { id: 5, n: 3, stream: '3e', status: 'COMPLETE' },
], ex);
const pullWV = (ex) => pullGateway('gateway.loyalty.wvlottery.com', [
  { id: 9, n: 3, stream: '3e', status: 'PAYABLE' },
  { id: 14, n: 4, stream: '4e', status: 'PAYABLE' },
], ex);

// South Carolina: the Advanced Search Dates form on each game's page at
// sceducationlottery.com, filled in a year at a time the way a visitor does.
// Rows read "3/27/2015 - Midday   5 - 9 - 9".
async function pullSC(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const now = etNow();
  const today = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const spans = [];
  if (BACKFILL || have < 500) for (let y = 2010; y <= now.getFullYear(); y++) spans.push([`${y}-01-01`, `${y}-12-31` < today ? `${y}-12-31` : today]);
  else { const a = new Date(now); a.setDate(a.getDate() - 40); spans.push([iso(a.getFullYear(), a.getMonth() + 1, a.getDate()), today]); }
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ userAgent: UA })).newPage();
    for (const n of [3, 4]) {
      for (const [a, b] of spans) {
        await page.goto(`https://www.sceducationlottery.com/Games/Pick${n}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.evaluate(([n, a, b]) => {
          const c = document.getElementById(`collapseDatesP${n}`); if (c) c.classList.add('in', 'show');
          document.getElementById(`p${n}InitDate`).value = a; document.getElementById(`p${n}EndDate`).value = b;
        }, [n, a, b]);
        await Promise.all([page.waitForNavigation({ timeout: 60000 }).catch(() => {}), page.click(`#p${n}DatesButton`, { force: true })]);
        await page.waitForTimeout(1500);
        const text = await page.evaluate(() => document.body.innerText);
        const re = new RegExp(`(\\d{1,2})/(\\d{1,2})/(\\d{4}) - (Midday|Evening)\\s+(\\d(?:\\s*-\\s*\\d){${n - 1}})`, 'g');
        for (const m of text.matchAll(re)) {
          const d = iso(Number(m[3]), Number(m[1]), Number(m[2]));
          const digits = m[5].replace(/\D/g, '');
          if (d >= US_SINCE) push(s, `${n}${m[4] === 'Midday' ? 'm' : 'e'}`, [d, digits]);
        }
      }
    }
  } finally { await browser.close(); }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Iowa: each game's page on ialottery.com shows 15 drawings ending on the date
// typed in its "GO" box. Every run gets the newest 15, then steps further back
// from the oldest drawing on file (a set number of searches per run), so the
// history fills in over several runs instead of thousands of searches at once.
async function pullIA(existing) {
  const s = {};
  const PAGES = [['Pick3MWin', 3, 'm'], ['Pick3Win', 3, 'e'], ['Pick4MWin', 4, 'm'], ['Pick4Win', 4, 'e']];
  const STEPS = BACKFILL ? 120 : 45;
  const deadline = Date.now() + 6 * 60 * 1000;   // never hold up the rest of the run
  const now = etNow();
  const us = (d) => `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ userAgent: UA })).newPage();
    const search = async (name, n, date) => {
      if (Date.now() > deadline) return [];
      await page.goto(`https://www.ialottery.com/Pages/Games-Online/${name}.aspx`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.fill('[name="ctl00$ContentPlaceHolder1$txtStartDate"]', us(date), { timeout: 15000 });
      await Promise.all([page.waitForNavigation({ timeout: 30000 }).catch(() => {}), page.click('[name="ctl00$ContentPlaceHolder1$btnSubmit"]', { force: true, timeout: 15000 })]);
      const text = await page.evaluate(() => document.body.innerText);
      const re = new RegExp(`(\\d{1,2})/(\\d{1,2})/(\\d{4})\\s+(\\d(?:\\s*-\\s*\\d){${n - 1}})(?!\\s*-)`, 'g');
      return [...text.matchAll(re)].map((m) => [iso(Number(m[3]), Number(m[1]), Number(m[2])), m[4].replace(/\D/g, '')]);
    };
    for (const [name, n, t] of PAGES) {
      const key = `${n}${t}`;
      const add = (rows) => { for (const r of rows) if (r[0] >= US_SINCE) push(s, key, r); };
      try { add(await search(name, n, now)); } catch { continue; }
      const known = (existing?.streams?.[key] || []).map((r) => r[0]).concat((s[key] || []).map((r) => r[0]));
      let oldest = known.length ? known.reduce((a, b) => (a < b ? a : b)) : null;
      for (let i = 0; i < STEPS && oldest && oldest > US_SINCE; i++) {
        const d = new Date(`${oldest}T12:00:00`); d.setDate(d.getDate() - 1);
        let rows = [];
        try { rows = await search(name, n, d); } catch { break; }
        if (!rows.length) break;
        add(rows);
        const o = rows.map((r) => r[0]).reduce((a, b) => (a < b ? a : b));
        if (o >= oldest) break;
        oldest = o;
      }
    }
  } finally { await browser.close(); }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Tri-State (Maine, New Hampshire, Vermont): the Maine Lottery's Previous
// Winning Numbers pages, about a year of Day and Eve drawings. History grows
// from there.
async function pullTS() {
  const s = {};
  for (const [page, n] of [['pickThreeHistory', 3], ['pickFourHistory', 4]]) {
    const html = await getText(`https://www.mainelottery.com/games/${page}.shtml`);
    for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const c = [...tr[1].matchAll(/<td[^>]*>\s*([^<]*?)\s*<\/td>/g)].map((m) => m[1]);
      const dm = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(c[0] || '');
      if (!dm || !/^(Day|Eve)/i.test(c[1] || '')) continue;
      const digits = c.slice(2, 2 + n).join('');
      if (!new RegExp(`^\\d{${n}}$`).test(digits)) continue;
      const d = iso(Number(dm[3]), Number(dm[1]), Number(dm[2]));
      if (d >= US_SINCE) push(s, `${n}${/^day/i.test(c[1]) ? 'm' : 'e'}`, [d, digits]);
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Colorado: the Winning History page on coloradolottery.com, "Since game
// start", up to 1,000 drawings a page. Each row links to its drawing
// (".../drawings/2026-12-07:EV/") and then shows the digits "7 - 3 - 8".
async function pullCO(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const full = BACKFILL || have < 500;
  for (let page = 1; page <= (full ? 20 : 1); page++) {
    let html;
    try { html = await getText(`https://www.coloradolottery.com/en/player-tools/winning-history/?game=pick3&timeframe=sincestart&page=${page}&page_size=${full ? 1000 : 100}`); }
    catch (err) { if (page > 1) break; throw err; }   // past the last page: 404
    let got = 0;
    for (const m of html.matchAll(/drawings\/(\d{4}-\d{2}-\d{2}):(MD|EV)\/[\s\S]{0,700}?(\d)\s*-\s*(\d)\s*-\s*(\d)/g)) {
      if (m[1] >= US_SINCE) push(s, `3${m[2] === 'MD' ? 'm' : 'e'}`, [m[1], m[3] + m[4] + m[5]]);
      got++;
    }
    if (!got) break;
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Minnesota: the Winning Numbers page on mnlottery.com takes a date range and
// a game (12 drawings shown at a time), so it's read in 10-day windows. The
// site keeps results from early 2026 on.
async function pullMN(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const now = etNow();
  const start = BACKFILL || have < 200 ? new Date(2025, 0, 1) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 20);
  for (let a = new Date(start); a <= now; a.setDate(a.getDate() + 10)) {
    const b = new Date(a); b.setDate(b.getDate() + 9);
    const f = (d) => iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
    const html = await getText(`https://www.mnlottery.com/winning-numbers/?start=${f(a)}&end=${f(b)}&games=pick-3`);
    for (const m of html.matchAll(/<article class="c-game c-game--pick-3"([\s\S]*?)<\/article>/g)) {
      const digits = [...m[1].matchAll(/<span class="game-number">\s*<span>(\d)<\/span>/g)].map((x) => x[1]).join('');
      const d = /datetime="(\d{4}-\d{2}-\d{2})/.exec(m[1])?.[1];
      if (d && digits.length === 3 && d >= US_SINCE) push(s, '3e', [d, digits]);
    }
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Indiana: the Past Game Results form on hoosierlottery.com (up to 180 days
// per search, back about 18 months), one search per game and window. Rows
// read "8/15/25  9 - 5 - 8  3" (the last number is the Superball, left out).
async function pullIN(existing) {
  const s = {};
  const have = existing?.streams?.['3e']?.length || 0;
  const now = etNow();
  const back = BACKFILL || have < 300 ? 540 : 20;
  const f = (d) => `${iso(d.getFullYear(), d.getMonth() + 1, d.getDate())}T00:00`;
  const windows = [];
  for (let a = back; a > 0; a -= 175) {
    const from = new Date(now); from.setDate(from.getDate() - a);
    const to = new Date(now); to.setDate(to.getDate() - Math.max(0, a - 175));
    windows.push([f(from), `${f(to).slice(0, 10)}T23:59`]);
  }
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ userAgent: UA })).newPage();
    for (const [id, n, t] of [['13', 3, 'm'], ['3', 3, 'e'], ['14', 4, 'm'], ['4', 4, 'e']]) {
      for (const [from, to] of windows) {
        await page.goto('https://hoosierlottery.com/games/draw/past-game-results/', { waitUntil: 'domcontentloaded', timeout: 45000 });
        await page.selectOption('#SelectedGame', id);
        await Promise.all([page.waitForNavigation({ timeout: 45000 }).catch(() => {}), page.evaluate(([a, b]) => {
          document.getElementById('StartDrawingDate').value = a;
          document.getElementById('EndDrawingDate').value = b;
          document.getElementById('form-pastgameresults').submit();
        }, [from, to])]);
        const text = await page.evaluate(() => document.body.innerText);
        const re = new RegExp(`(\\d{1,2})/(\\d{1,2})/(\\d{2})\\s+(\\d(?:\\s*-\\s*\\d){${n - 1}})(?!\\s*-)`, 'g');
        for (const m of text.matchAll(re)) {
          const d = iso(2000 + Number(m[3]), Number(m[1]), Number(m[2]));
          if (d >= US_SINCE) push(s, `${n}${t}`, [d, m[4].replace(/\D/g, '')]);
        }
      }
    }
  } finally { await browser.close(); }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

// Arizona: the Arizona Lottery's "Past 180 Days" Pick 3 PDF, turned to text
// with pdftotext. Rows read "6/14/2026  SUN  MID  12/11/2026  2-3-0 …".
// History grows from there.
async function pullAZ() {
  const s = {};
  const { execFileSync } = require('child_process');
  const os = require('os');
  const res = await fetch('https://files.arizonalottery.com/past-180-days/Past180Days_Pick_3_One_Play.pdf', { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const f = path.join(os.tmpdir(), `az${Date.now()}.pdf`);
  fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  const text = execFileSync('pdftotext', ['-layout', f, '-'], { maxBuffer: 1 << 26 }).toString('utf8');
  try { fs.unlinkSync(f); } catch {}
  for (const m of text.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+[A-Z]{3}\s+(MID|EVE)\s+\S+\s+(\d)-(\d)-(\d)\b/g)) {
    const d = iso(Number(m[3]), Number(m[1]), Number(m[2]));
    if (d >= US_SINCE) push(s, `3${m[4] === 'MID' ? 'm' : 'e'}`, [d, m[5] + m[6] + m[7]]);
  }
  if (!Object.keys(s).length) throw new Error('no rows');
  return s;
}

async function pullOthers() {
  const data = readJson(US_PATH, { generated: '', note: '', states: {} });
  const pulls = {
    NY: pullNY, TX: pullTX, PA: () => pullPA(data.states.PA), QC: () => pullQC(data.states.QC),
    FL: pullFL, NC: pullNC, VA: pullVA, NJ: () => pullNJ(data.states.NJ),
    CA: () => pullCA(data.states.CA), LA: pullLA, WI: pullWI, DC: () => pullDC(data.states.DC),
    MO: pullMO, MA: () => pullMA(data.states.MA), DE: () => pullDE(data.states.DE),
    WA: () => pullWA(data.states.WA), CT: () => pullCT(data.states.CT),
    KS: () => pullKS(data.states.KS), WV: () => pullWV(data.states.WV), OK: () => pullOK(data.states.OK), TS: pullTS,
    CO: () => pullCO(data.states.CO), MN: () => pullMN(data.states.MN), IN: () => pullIN(data.states.IN), AZ: pullAZ,
    SC: () => pullSC(data.states.SC), IA: () => pullIA(data.states.IA),
  };
  let added = 0;
  for (const [code, fn] of Object.entries(pulls)) {
    try {
      // A slow or stuck state site can't hold up every other state (or the
      // Michigan update queued behind this run).
      const limit = (BACKFILL ? 40 : 10) * 60 * 1000;
      let timer;
      const got = await Promise.race([fn(), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`timed out after ${limit / 60000} min`)), limit); })]);
      clearTimeout(timer);
      const st = data.states[code] || { ...STATES[code], streams: {} };
      Object.assign(st, STATES[code]);
      for (const [k, rows] of Object.entries(got)) {
        const m = mergeRows(st.streams[k], rows.filter((r) => r[0] >= US_SINCE));
        st.streams[k] = m.rows;
        added += m.fresh;
      }
      data.states[code] = st;
      const total = Object.values(st.streams).reduce((a, r) => a + r.length, 0);
      console.log(`${code}: ${total} drawings`);
    } catch (err) {
      console.error(`${code}: FAILED — ${err.message}`);
    }
  }
  const lasts = Object.values(data.states).flatMap((st) => Object.values(st.streams).map((r) => r[0]?.[0])).filter(Boolean).sort();
  data.generated = lasts.at(-1) || data.generated;
  data.note = 'Official sources: NY State Open Data, Texas Lottery downloads, PA Lottery past winning numbers, Loto-Québec, Florida Lottery history files, NC Education Lottery downloads, Virginia Lottery downloads, NJ Lottery results, California Lottery results, Louisiana Lottery downloads, Wisconsin Lottery downloads, DC Lottery results, Missouri Lottery downloads, Mass Lottery results, Delaware Lottery results, Washington Lottery results, CT Lottery results, Kansas Lottery results, West Virginia Lottery results, Oklahoma Lottery results, Maine Lottery (Tri-State) results, Colorado Lottery winning history, Minnesota Lottery winning numbers, Hoosier Lottery past game results, Arizona Lottery past 180 days, SC Education Lottery searches, Iowa Lottery searches. Rows [date, digits], newest first.';
  fs.writeFileSync(US_PATH, JSON.stringify(data));
  console.log(`US: +${added} new`);
  return added;
}

// A small "last few days, every state" file (Dec 4 2026) so the app's home
// screen can say "your pet fell in Texas last night" without downloading the
// whole history. Michigan and Ohio are in it too: an Ohio player wants to
// know when their pet falls in Michigan.
const LATEST_PATH = path.join(__dirname, 'data', 'states-latest.json');
function writeLatest() {
  const since = (() => { const d = etNow(); d.setDate(d.getDate() - 4); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); })();
  const draws = [];
  const TIMES = { m: 'Midday', e: 'Evening' };
  const add = (state, stateName, n, game, time, rows) => {
    for (const r of rows || []) { if (r[0] < since) break; draws.push([state, n, time, r[0], r[1]]); }
  };
  const meta = { MI: { name: 'Michigan', games: { 3: 'Daily 3', 4: 'Daily 4', 5: 'Daily 5' } }, OH: { name: 'Ohio', games: { 3: 'Pick 3', 4: 'Pick 4', 5: 'Pick 5' } } };
  const mi = readJson(path.join(__dirname, 'data', 'mi-draws.json'), { streams: {} });
  const oh = readJson(OH_PATH, { streams: {} });
  for (const [code, d] of [['MI', mi], ['OH', oh]]) {
    for (const [k, rows] of Object.entries(d.streams || {})) {
      const m = /^d([345])([me])$/.exec(k);
      if (m) add(code, meta[code].name, Number(m[1]), meta[code].games[m[1]], TIMES[m[2]], rows);
    }
  }
  const us = readJson(US_PATH, { states: {} });
  for (const [code, st] of Object.entries(us.states || {})) {
    meta[code] = { name: st.name, games: st.games, times: st.times };
    for (const [k, rows] of Object.entries(st.streams || {})) {
      const m = /^([345])([a-z]+)$/.exec(k);
      if (m) add(code, st.name, Number(m[1]), st.games[m[1]], st.times[m[2]] || m[2], rows);
    }
  }
  draws.sort((a, b) => (a[3] < b[3] ? 1 : a[3] > b[3] ? -1 : 0));
  // draws: [state, digits count, draw time, date, digits]; names in meta.
  fs.writeFileSync(LATEST_PATH, JSON.stringify({ generated: new Date().toISOString(), since, meta, draws }));
  console.log(`latest: ${draws.length} drawings since ${since}`);
}

/**
 * One file per state in the app's own shape (data/st/NY.json …): the same
 * streams the Michigan file uses (d3m = 3 digits midday, d4e = 4 digits
 * evening …, plus a = morning and n = night for Texas and DC), so the app can
 * switch its whole view to that state.
 */
function writeStateFiles() {
  const us = readJson(US_PATH, { states: {} });
  const dir = path.join(__dirname, 'data', 'st');
  fs.mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const [code, st] of Object.entries(us.states || {})) {
    // The app's draw slots: a = morning, m = midday (Texas "Day"), e = evening, n = night.
    const SLOT = { mo: 'a', d: 'm', m: 'm', e: 'e', n: 'n' };
    const times = Object.keys(st.times || {});
    if (!times.length || times.some((t) => !SLOT[t])) continue;
    const streams = {};
    let oldest = '', newest = '';
    for (const [k, rows] of Object.entries(st.streams || {})) {
      const m = /^([345])(mo|d|m|e|n)$/.exec(k);
      if (!m || !rows || !rows.length) continue;
      streams[`d${m[1]}${SLOT[m[2]]}`] = rows;
      if (!newest || rows[0][0] > newest) newest = rows[0][0];
      if (m[1] !== '5' && (!oldest || rows.at(-1)[0] < oldest)) oldest = rows.at(-1)[0];
    }
    if (!Object.keys(streams).length) continue;
    fs.writeFileSync(path.join(dir, `${code}.json`), JSON.stringify({
      generated: new Date().toISOString(), source: `${st.name} Lottery (official results)`,
      coverage: `${oldest} to ${newest}`, name: st.name, games: st.games, streams, winners: {},
    }));
    n++;
  }
  console.log(`state files: ${n}`);
}

(async () => {
  try { await pullOhio(); } catch (err) { console.error('OH: FAILED —', err.message); }
  try { await pullOthers(); } catch (err) { console.error('US: FAILED —', err.message); }
  try { writeLatest(); } catch (err) { console.error('latest: FAILED —', err.message); }
  try { writeStateFiles(); } catch (err) { console.error('state files: FAILED —', err.message); }
  process.exit(0);   // a timed-out state's browser may still be open; don't wait on it
})();
