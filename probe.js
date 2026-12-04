const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA, locale:'fr-CA'}); const p = await ctx.newPage();
  const seen=[]; p.on('response', async r => { const ct=r.headers()['content-type']||''; if (/json|xml|csv/.test(ct) && /lotoquebec/.test(r.url())) { let body=''; try{body=(await r.text()).slice(0,700)}catch{}; seen.push(r.status()+' '+r.url()+'\n   '+body.replace(/\s+/g,' ')); } });
  for (const u of ['https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-3','https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-4','https://loteries.lotoquebec.com/fr/resultats','https://loteries.lotoquebec.com/en/results']) {
    try { const resp = await p.goto(u,{waitUntil:'networkidle',timeout:45000}); console.log('=====PAGE',u,resp && resp.status(),await p.title(), p.url()); console.log((await p.locator('body').innerText()).slice(0,1500).replace(/\n+/g,' | '));
      const links = await p.evaluate(()=>[...document.querySelectorAll('a')].map(a=>a.textContent.trim().slice(0,40)+' | '+a.href).filter(s=>/sultat|result|archive|tirage|draw|histor/i.test(s)).slice(0,30)); console.log('LINKS\n'+links.join('\n'));
    } catch(e){console.log('ERR',u,e.message.slice(0,200))}
    console.log('JSON:\n'+seen.splice(0).slice(0,20).join('\n'));
  }
  await b.close();
})();
