const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA, locale:'fr-CA'}); const p = await ctx.newPage();
  const seen=[]; p.on('response', async r => { const u=r.url(); if (/gba\.lotoquebec|endpoints|anterieur|\.csv|\.txt|\.zip/i.test(u) && !/\.(css|png|svg|woff|js)(\?|$)/.test(u)) { let body=''; try{body=(await r.text()).replace(/\s+/g,' ').slice(0,1200)}catch{}; seen.push(r.status()+' '+u+'\n   '+body); } });
  for (const u of ['https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats?date=2026-11-15','https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats?outil=anterieurs#res']) {
    try { await p.goto(u,{waitUntil:'networkidle',timeout:45000}); console.log('=====PAGE',u);
      const z = await p.evaluate(()=>{const e=document.querySelector('#lqZoneOutputOutilsResultats'); return e? e.innerText.slice(0,2500) : 'nozone';}); console.log(z.replace(/\n+/g,' | '));
      const links = await p.evaluate(()=>[...document.querySelectorAll('#lqZoneOutputOutilsResultats a, #lqZoneOutputOutilsResultats option, #lqZoneOutputOutilsResultats form')].map(a=>a.tagName+' '+(a.textContent||'').trim().slice(0,40)+' | '+(a.href||a.value||a.action||'')).slice(0,60)); console.log('LINKS\n'+links.join('\n'));
    } catch(e){console.log('ERR',u,e.message.slice(0,200))}
    console.log('XHR:\n'+seen.splice(0).slice(0,15).join('\n'));
  }
  await b.close();
})();
