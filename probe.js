const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA, locale:'fr-CA'}); const p = await ctx.newPage();
  const seen=[]; p.on('response', async r => { if (/loteries-endpoints|resultats\?|\.rest/.test(r.url())) { let body=''; try{body=(await r.text()).replace(/\s+/g,' ').slice(0,1500)}catch{}; seen.push(r.status()+' '+r.url()+'\n   '+body); } });
  for (const u of ['https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats','https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats?date=2026-11-15']) {
    try { const resp = await p.goto(u,{waitUntil:'networkidle',timeout:45000}); console.log('=====PAGE',u,resp && resp.status(), p.url());
      const main = await p.evaluate(()=> (document.querySelector('#page-content')||document.body).innerText);
      console.log(main.slice(0,2500).replace(/\n+/g,' | '));
      const links = await p.evaluate(()=>[...document.querySelectorAll('a, select, input')].map(a=>a.tagName+' '+(a.textContent||'').trim().slice(0,40)+' | '+(a.href||a.name||a.id||'')).filter(s=>/quotidienne|date|statist|archive|precedent|précédent|outil/i.test(s)).slice(0,40)); console.log('LINKS\n'+links.join('\n'));
    } catch(e){console.log('ERR',u,e.message.slice(0,200))}
    console.log('XHR:\n'+seen.splice(0).slice(0,12).join('\n'));
  }
  await b.close();
})();
