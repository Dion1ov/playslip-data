const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => {
  for (const u of ['https://data.ny.gov/api/views/hsys-3def/columns.json','https://data.ny.gov/resource/hsys-3def.json?$limit=5&$order=draw_date%20DESC',
    'https://www.texaslottery.com/export/sites/lottery/Games/Pick_3/Winning_Numbers/pick3night.csv','https://www.texaslottery.com/export/sites/lottery/Games/Daily_4/Winning_Numbers/download.html']) {
    try { const r = await fetch(u,{headers:{'user-agent':UA}}); const t = await r.text(); console.log('=====',u,r.status,t.length); console.log(u.endsWith('.csv')? t.split('\n').slice(0,4).join('\n')+'\n...\n'+t.split('\n').slice(-4).join('\n') : t.slice(0,2500)); } catch(e){console.log('ERR',u,e.message)}
  }
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA}); const p = await ctx.newPage();
  const seen=[]; p.on('response', async r => { const ct=r.headers()['content-type']||''; if (/json/.test(ct)) { let body=''; try{body=(await r.text()).slice(0,600)}catch{}; seen.push(r.url()+'\n   '+body.replace(/\s+/g,' ')); } });
  for (const u of ['https://www.illinoislottery.com/dbg/results/pick4', 'https://www.palottery.state.pa.us/Draw-Games/Pick-4.aspx', 'https://hoosierlottery.com/games/draw/daily-4/']) {
    try { await p.goto(u,{waitUntil:'networkidle',timeout:45000}); console.log('=====PAGE',u,await p.title()); console.log((await p.locator('body').innerText()).slice(0,1200).replace(/\n+/g,' | ')); } catch(e){console.log('ERR',u,e.message)}
    console.log('JSON CALLS:\n'+seen.splice(0).filter(s=>!/google|facebook|onetrust|cookielaw|analytics|doubleclick/.test(s)).slice(0,15).join('\n'));
  }
  await b.close();
})();
