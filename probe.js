const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA, locale:'fr-CA'}); const p = await ctx.newPage();
  const seen=[]; p.on('request', r => { const u=r.url(); if (/lotoquebec/.test(u) && !/\.(css|png|svg|woff2?|js|jpg|gif)(\?|$)/.test(u) && !/mel\/|didomi|endpoints\/avis/.test(u)) seen.push(r.method()+' '+u+' '+(r.postData()||'').slice(0,200)); });
  await p.goto('https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats?outil=anterieurs#res',{waitUntil:'networkidle',timeout:45000});
  const sel = p.locator('#lqZoneOutputOutilsResultats select').first();
  console.log('SELECT HTML', (await sel.evaluate(e=>e.outerHTML.slice(0,300)+' name='+e.name+' form='+(e.form&&e.form.outerHTML.slice(0,300)))));
  await sel.selectOption('2024'); await p.waitForTimeout(4000); await p.waitForLoadState('networkidle').catch(()=>{});
  console.log('URL', p.url());
  const z = await p.evaluate(()=>{const e=document.querySelector('#lqZoneOutputOutilsResultats'); return e? e.innerText : 'nozone';});
  console.log('LEN', z.length); console.log(z.slice(0,1500).replace(/\n+/g,' | ')); console.log('...'); console.log(z.slice(-600).replace(/\n+/g,' | '));
  const html = await p.evaluate(()=>{const e=document.querySelector('#lqZoneOutputOutilsResultats'); return e? e.innerHTML : '';});
  const i = html.indexOf('2024'); console.log('HTML', html.slice(i, i+2500).replace(/\s+/g,' '));
  console.log('REQS\n'+seen.slice(-15).join('\n'));
  await b.close();
})();
