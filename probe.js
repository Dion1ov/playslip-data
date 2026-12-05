const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const T = async (u, opt={}) => { try { const r = await fetch(u,{...opt, headers:{'user-agent':UA,...(opt.headers||{})}}); const t = await r.text(); const L=t.split(/\r?\n/); return r.status+' '+r.headers.get('content-type')+' lines='+L.length+'\n      '+L.slice(0,4).join(' // ').slice(0,400)+'\n      ...'+L.slice(-3).join(' // ').slice(0,200);} catch(e){return 'ERR '+e.message} };
(async () => {
  for (const q of ['csv=1&game=pick-3&start=2010-01-01&end=2026-12-04','csv=1&game=pick-4&start=01/01/2010&end=12/04/2026','csv=1&game=pick-3&start=2024-01-01&end=2024-12-31']) console.log('=====WI '+q, await T('https://wilottery.com/winners/draw-history?'+q));
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA}); const p = await ctx.newPage();
  const seen=[]; p.on('request', r => { const u=r.url(); if (/dclottery\.com\/winning-numbers|mdlottery\.com/.test(u) && !/\.(js|css|svg|png|jpg|webp|woff2?)(\?|$)/.test(u)) seen.push('   REQ '+r.method()+' '+u.slice(0,300)+' '+(r.postData()||'').slice(0,300)); });
  try { await p.goto('https://dclottery.com/winning-numbers/past-draw-numbers',{waitUntil:'domcontentloaded',timeout:35000}); await p.waitForTimeout(4000);
    const sels = await p.evaluate(()=>[...document.querySelectorAll('select')].map(s=>s.name+'#'+s.id).join(' | ')); console.log('=====DC selects', sels);
    const form = await p.evaluate(()=>{const f=document.querySelector('form[id*=past], form[action*=past], .views-exposed-form'); return f? f.outerHTML.replace(/\s+/g,' ').slice(0,1500):'noform';}); console.log('=====DC form', form);
  } catch(e){console.log('DC ERR',e.message.slice(0,150))}
  console.log(seen.splice(0).slice(0,5).join('\n'));
  try { await p.goto('https://www.mdlottery.com/player-tools/winning-numbers/',{waitUntil:'domcontentloaded',timeout:35000}); await p.waitForTimeout(4000);
    await p.selectOption('#winning_numbers_game','pick-3-4-5'); await p.selectOption('#winning_numbers_month','11'); await p.selectOption('#winning_numbers_year','2025');
    await Promise.all([p.waitForLoadState('domcontentloaded').catch(()=>{}), p.getByText('View Results').first().click()]); await p.waitForTimeout(6000);
    const t = await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ')); const i=t.search(/11\/\d\d\/2025|Nov(ember)? \d/); console.log('=====MD result', p.url(), t.slice(Math.max(0,i-300), i+900));
  } catch(e){console.log('MD ERR',e.message.slice(0,150))}
  console.log(seen.splice(0).slice(0,8).join('\n'));
  await b.close();
})();
