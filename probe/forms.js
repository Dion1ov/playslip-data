// One-off: submit each state's public search form like a visitor would and save what shows.
const { chromium } = require('playwright'); const fs = require('fs');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
const out = (n, o) => fs.writeFileSync(`out/${n}.json`, JSON.stringify(o, null, 1));
async function controls(p) {
  return p.evaluate(() => [...document.querySelectorAll('input,select,button')].map((e) => ({ tag: e.tagName, id: e.id, name: e.name, type: e.type, text: (e.innerText || e.value || '').slice(0, 40), opts: e.tagName === 'SELECT' ? [...e.options].slice(0, 30).map((o) => o.value + '=' + o.text) : undefined })).filter((c) => c.type !== 'hidden'));
}
(async () => {
  const b = await chromium.launch();
  const run = async (name, fn) => {
    const ctx = await b.newContext({ userAgent: UA }); const p = await ctx.newPage(); const net = [];
    p.on('response', (r) => { const t = r.request().resourceType(); if (t === 'xhr' || t === 'fetch' || t === 'document') net.push(`${r.request().method()} ${r.status()} ${r.url().slice(0, 200)}`); });
    try { const r = await fn(p); out(name, { ...r, net }); console.log('ok', name); } catch (e) { out(name, { error: e.message, net, text: await p.evaluate(() => document.body.innerText).catch(() => '') }); console.log('fail', name, e.message); }
    await ctx.close();
  };
  await run('IN', async (p) => {
    await p.goto('https://hoosierlottery.com/games/draw/past-game-results/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.selectOption('#SelectedGame', '13');
    await p.waitForTimeout(2000);
    await Promise.all([p.waitForNavigation({ timeout: 60000 }).catch(() => {}), p.evaluate(() => {
      document.getElementById('StartDrawingDate').value = '2025-07-01T00:00';
      document.getElementById('EndDrawingDate').value = '2025-08-15T23:59';
      document.getElementById('form-pastgameresults').submit();
    })]);
    await p.waitForTimeout(3000);
    return { url: p.url(), text: (await p.evaluate(() => document.body.innerText)).slice(0, 20000), html: (await p.content()).slice(0, 4000) };
  });
  await b.close();
})();
