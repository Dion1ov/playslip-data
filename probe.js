const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const PAGES = {
  FL: ['https://floridalottery.com/games/draw-games/pick-3', 'https://files.floridalottery.com/exptkt/p3.pdf'],
  NC: ['https://nclottery.com/pick3-past-draws', 'https://nclottery.com/pick4-past-draws'],
  VA: ['https://www.valottery.com/Data/Draw-Games/Pick3?scrollto=pastnumbers'],
  GA: ['https://www.galottery.com/en-us/games/draw-games/cash-three.html'],
  NJ: ['https://www.njlottery.com/en-us/drawgames/pick3.html'],
  KY: ['https://www.kylottery.com/apps/draw_games/pick3/index.html'],
  IN: ['https://hoosierlottery.com/games/draw/daily-3/'],
};
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA}); const p = await ctx.newPage();
  const seen=[]; p.on('response', async r => { const u=r.url(); const ct=r.headers()['content-type']||''; if (/json|csv|pdf|text\/plain|xml/.test(ct) && !/google|facebook|onetrust|cookielaw|analytics|doubleclick|hotjar|segment|optimizely|newrelic|sentry|adobe|demdex|tiktok|bing|twitter|clarity|cdn-cgi|recaptcha/.test(u)) { let body=''; try{ if(!/pdf/.test(ct)) body=(await r.text()).replace(/\s+/g,' ').slice(0,400)}catch{}; seen.push(`   [${r.status()} ${ct.split(';')[0]}] ${u.slice(0,220)}\n      ${body}`); } });
  for (const [st, urls] of Object.entries(PAGES)) for (const u of urls) {
    try { const resp = await p.goto(u,{waitUntil:'networkidle',timeout:40000}); console.log(`=====${st} ${u} -> ${resp&&resp.status()} ${resp&&resp.headers()['content-type']} | ${await p.title().catch(()=>'')}`);
      const txt = await p.evaluate(()=>document.body ? document.body.innerText : '').catch(()=> ''); console.log('   TEXT', txt.replace(/\s+/g,' ').slice(0,500));
      const links = await p.evaluate(()=>[...document.querySelectorAll('a')].map(a=>(a.textContent||'').trim().slice(0,30)+' | '+a.href).filter(s=>/download|csv|past|history|archive|xls|txt|search|pdf/i.test(s)).slice(0,12)).catch(()=>[]); console.log('   LINKS '+links.join(' || '));
    } catch(e){console.log(`=====${st} ${u} ERR ${e.message.slice(0,150)}`)}
    console.log(seen.splice(0).slice(0,8).join('\n'));
  }
  await b.close();
})();
