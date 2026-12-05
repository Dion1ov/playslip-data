const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const PAGES = {
  CA: 'https://www.calottery.com/draw-games/daily-3#section-content-2-3',
  MD: 'https://www.mdlottery.com/games/pick-3/winning-numbers/',
  DC: 'https://dclottery.com/winning-numbers',
  CT: 'https://www.ctlottery.org/Winning-Numbers',
  MA: 'https://www.masslottery.com/games/draw-and-instants/the-numbers-game',
  TN: 'https://www.tnlottery.com/games/cash-3/',
  SC: 'https://www.sceducationlottery.com/Games/Pick3',
  MO: 'https://www.molottery.com/pick-3',
  WI: 'https://wilottery.com/games/pick-3',
  KY: 'https://www.kylottery.com/apps/draw_games/pastwinning.html',
  LA: 'https://louisianalottery.com/pick-3',
  AR: 'https://www.myarkansaslottery.com/games/cash-3',
  DE: 'https://www.delottery.com/Draw-Games/Play-3',
  IA: 'https://www.ialottery.com/Games/DrawGames/pick3.aspx',
};
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA}); const p = await ctx.newPage();
  const seen=[]; p.on('response', async r => { const u=r.url(); const ct=r.headers()['content-type']||''; if (/json|csv|text\/plain|excel|octet/.test(ct) && !/google|facebook|onetrust|cookielaw|analytics|doubleclick|hotjar|segment|optimizely|newrelic|sentry|adobe|demdex|tiktok|bing|twitter|clarity|recaptcha|youtube|braze|exponea|adsrvr|userway|vimeo|i18n|dict\.|geocomply|stackadapt|cdn-cgi|evergage|qualtrics|tealium|launchdarkly|datadog|session|maintenance|token\.json|userinfo/.test(u)) { let body=''; try{body=(await r.text()).replace(/\s+/g,' ').slice(0,300)}catch{}; seen.push(`   [${r.status()}] ${r.request().method()} ${u.slice(0,230)} ${(r.request().postData()||'').slice(0,150)}\n      ${body}`); } });
  for (const [st, u] of Object.entries(PAGES)) {
    try { const resp = await p.goto(u,{waitUntil:'domcontentloaded',timeout:35000}); await p.waitForTimeout(7000); console.log(`=====${st} ${resp&&resp.status()} ${p.url().slice(0,100)} | ${(await p.title()).slice(0,60)}`);
      const links = await p.evaluate(()=>[...document.querySelectorAll('a')].map(a=>(a.textContent||'').trim().replace(/\s+/g,' ').slice(0,30)+' | '+a.href).filter(s=>/download|csv|xls|export|past|history|archive|previous/i.test(s)).slice(0,8)).catch(()=>[]); console.log('   LINKS '+links.join(' || '));
    } catch(e){console.log(`=====${st} ERR ${e.message.slice(0,120)}`)}
    console.log(seen.splice(0).slice(0,6).join('\n'));
  }
  await b.close();
})();
