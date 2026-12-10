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
  await run('SC', async (p) => {
    await p.goto('https://www.sceducationlottery.com/Games/Pick3', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.evaluate(() => { const c = document.getElementById('collapseDatesP3'); if (c) c.classList.add('in', 'show'); document.getElementById('p3InitDate').value = '2015-01-01'; document.getElementById('p3EndDate').value = '2015-03-31'; });
    await Promise.all([p.waitForNavigation({ timeout: 60000 }).catch(() => {}), p.click('#p3DatesButton', { force: true })]);
    await p.waitForTimeout(4000);
    return { url: p.url(), text: (await p.evaluate(() => document.body.innerText)).slice(0, 30000) };
  });
  await run('IA', async (p) => {
    await p.goto('https://www.ialottery.com/Pages/Games-Online/Pick3MWin.aspx', { waitUntil: 'domcontentloaded', timeout: 60000 });
    const c = await controls(p);
    await p.fill('#ctl00_ContentPlaceHolder1_txtStartDate, [name="ctl00$ContentPlaceHolder1$txtStartDate"]', '01/01/2015');
    await Promise.all([p.waitForNavigation({ timeout: 60000 }).catch(() => {}), p.click('[name="ctl00$ContentPlaceHolder1$btnSubmit"]', { force: true })]);
    await p.waitForTimeout(4000);
    return { controls: c, url: p.url(), text: (await p.evaluate(() => document.body.innerText)).slice(0, 30000) };
  });
  await run('MD', async (p) => {
    await p.goto('https://www.mdlottery.com/player-tools/winning-numbers/', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(3000);
    return { controls: await controls(p), text: (await p.evaluate(() => document.body.innerText)).slice(0, 15000) };
  });
  await b.close();
})();
