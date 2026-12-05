const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const J = async (u, opt={}) => { try { const r = await fetch(u,{...opt, headers:{'user-agent':UA,...(opt.headers||{})}}); const t = await r.text(); return r.status+' '+t.replace(/\s+/g,' ').slice(0,900);} catch(e){return 'ERR '+e.message} };
(async () => {
  console.log('=====FL latest', (await J('https://apim-website-prod-eastus.azure-api.net/drawgamesapp/getLatestDrawGames')).replace(/"DrawNumbers":\[[^\]]*\]/g,'').slice(0,900));
  console.log('=====FL search 104 2010', await J('https://apim-website-prod-eastus.azure-api.net/drawgamesapp/searchgames?id=104&startDate=01-JAN-2010&endDate=05-JAN-2010'));
  console.log('=====GA page', await J('https://gas-v2.p1.awc.lotteryservices.net/api/v2/draw-games/draws/page?game-names=CASH%203&date-from=1262322000000&date-to=1262754000000&page=0&size=20&status=CLOSED'));
  console.log('=====GA prev', await J('https://gas-v2.p1.awc.lotteryservices.net/api/v2/draw-games/draws/?previous-draws=2&next-draws=0&game-names=CASH%203&status=PAYABLE'));
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA}); const p = await ctx.newPage();
  const seen=[]; p.on('request', r => { const u=r.url(); if (/api|draws|drawnumbers|past|results|winning/i.test(u) && !/\.(js|css|svg|png|jpg|woff2?)(\?|$)/.test(u) && !/google|youtube|adsrvr|braze|exponea|facebook|geocomply|cookielaw|onetrust/.test(u)) seen.push('  REQ '+r.method()+' '+u.slice(0,300)+' '+(r.postData()||'').slice(0,300)); });
  for (const [st,u] of [['VA','https://www.valottery.com/Data/Draw-Games/Pick3?scrollto=pastnumbers'],['GA','https://www.galottery.com/en-us/winning-numbers.html'],['NJ','https://www.njlottery.com/en-us/drawgames/pick3.html'],['KY','https://www.kylottery.com/apps/draw_games/pastwinning.html?game=16'],['IN','https://hoosierlottery.com/Games/draw/past-game-results/13'],['NC','https://nclottery.com/pick3-past-draws']]) {
    try { await p.goto(u,{waitUntil:'domcontentloaded',timeout:40000}); await p.waitForTimeout(8000); console.log('=====PAGE',st,u); const t = await p.evaluate(()=>document.body.innerText); const i=t.search(/\d{1,2}\/\d{1,2}\/20\d\d|20\d\d-\d\d-\d\d|December|Dec/); console.log('   TEXT', t.slice(Math.max(0,i-200), i+700).replace(/\s+/g,' '));
      const links = await p.evaluate(()=>[...document.querySelectorAll('a,button,select')].map(a=>a.tagName+':'+(a.textContent||'').trim().slice(0,25)+'|'+(a.href||a.name||'')).filter(s=>/download|csv|export|xls|next|page|year|date/i.test(s)).slice(0,10)); console.log('   LINKS '+links.join(' || '));
    } catch(e){console.log('=====PAGE',st,'ERR',e.message.slice(0,120))}
    console.log(seen.splice(0).slice(0,8).join('\n'));
  }
  await b.close();
})();
