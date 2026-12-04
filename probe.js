const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ acceptDownloads: true, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36' });
  const p = await ctx.newPage();
  await p.goto('https://www.ohiolottery.com/winning-numbers/check-your-numbers/winning-numbers-archive', { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (const y of ['2025', '2011']) {
    const btn = p.locator('button', { hasText: new RegExp('^\\s*' + y + '\\s*$') }).first();
    await btn.waitFor({ timeout: 30000 });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), btn.click()]);
    const path = await dl.path();
    const t = require('fs').readFileSync(path, 'utf8');
    const lines = t.split(/\r?\n/);
    console.log('=====', y, 'lines', lines.length);
    console.log(lines.slice(0, 12).join('\n'));
    const games = {};
    for (const l of lines.slice(1)) { const g = l.split(',').slice(0, 2).join(','); games[g] = (games[g] || 0) + 1; }
    console.log(Object.entries(games).filter(([k,v])=>v>20).slice(0,60).map(([k,v])=>k+' x'+v).join('\n'));
    const pk = lines.filter(l => /pick/i.test(l)).slice(0, 8); console.log('PICK SAMPLE\n' + pk.join('\n'));
  }
  await b.close();
})().catch(e => { console.error('ERR', e); process.exit(1); });
