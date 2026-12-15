// One-off: find where pa lottery moved PICK 3/4/5 past numbers. Prints to the log only.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const urls = ['https://www.palottery.pa.gov/winning-numbers', 'https://www.palottery.pa.gov/draw-games/', 'https://www.pailottery.com/draw-games/pick-3', 'https://www.palottery.pa.gov/Draw-Games/PICK-3.aspx', 'https://www.palottery.pa.gov/sitemap/'];
  for (const u of urls) {
    const p = await b.newPage(); const net = [];
    p.on('response', async (r) => { const t = r.request().resourceType(); if (['xhr', 'fetch', 'document'].includes(t)) { let body = ''; try { body = (await r.text()).slice(0, 260).replace(/\s+/g, ' '); } catch {} net.push(`${r.request().method()} ${r.status()} ${r.url().slice(0, 260)} POST=${(r.request().postData() || '').slice(0, 200)} :: ${/json/.test(r.headers()['content-type'] || '') ? body : ''}`); } });
    try { const r = await p.goto(u, { waitUntil: 'networkidle', timeout: 45000 }).catch((e) => ({ status: () => e.message })); await p.waitForTimeout(3000);
      console.log('\n#####', u, r && r.status(), p.url());
      console.log((await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 2500));
      console.log('LINKS', (await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.href))].filter((h) => /pick|number|result|past|print|search/i.test(h)).slice(0, 60))).join('\n'));
      console.log('CTRL', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('select,input,button')].slice(0, 40).map((e) => [e.tagName, e.id, e.name, (e.innerText || e.value || '').slice(0, 60), e.options ? [...e.options].slice(0, 25).map((o) => o.value + '=' + o.text) : 0]))).slice(0, 3500));
      console.log(net.filter((n) => !/google|doubleclick|facebook|tiktok/.test(n)).join('\n'));
    } catch (e) { console.log('FAIL', u, e.message); }
    await p.close();
  }
  for (const u of ['https://www.palottery.pa.gov/Games/Print-Past-Winning-Numbers.aspx?id=1&year=2026&print=1', 'https://www.palottery.pa.gov/Custom/uploads/rssfeeds/PickNumbers.xml', 'https://www.palottery.pa.gov/winning-numbers/past', 'https://www.palottery.pa.gov/sitemap.xml']) { try { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' } }); const t = await r.text(); console.log(u, r.status, t.length, (t.match(/<loc>[^<]*(pick|number|result)[^<]*/gi) || []).slice(0, 40).join(' ')); } catch (e) { console.log(u, e.message); } }
  await b.close();
})();
