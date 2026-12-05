const { chromium } = require('playwright');
const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => {
  for (const sz of [50, 20]) { const r = await fetch(`https://www.calottery.com/api/DrawGameApi/DrawGamePastDrawResults/9/1/${sz}`,{headers:{'user-agent':UA}}); const j = (await r.json())||{}; const pd=j.PreviousDraws||[]; console.log('=====CA size',sz,r.status,pd.length, JSON.stringify(pd[0]).slice(0,700)); console.log('=====CA last', JSON.stringify(pd[pd.length-1]).slice(0,300)); }
  const b = await chromium.launch(); const ctx = await b.newContext({userAgent:UA, acceptDownloads:true}); const p = await ctx.newPage();
  const seen=[]; p.on('request', r => { const u=r.url(); if (/masslottery\.com\/api|dclottery\.com|wilottery\.com\/(api|winners)|mdlottery\.com\/(wp-json|api|wp-admin)/.test(u) && !/\.(js|css|svg|png|jpg|woff2?)(\?|$)/.test(u)) seen.push('   REQ '+r.method()+' '+u.slice(0,260)+' '+(r.postData()||'').slice(0,200)); });
  // MA: pick game + search
  try { await p.goto('https://www.masslottery.com/tools/past-results/mass-3',{waitUntil:'domcontentloaded',timeout:35000}); await p.waitForTimeout(8000); console.log('=====MA mass-3', (await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' '))).slice(300,900)); } catch(e){console.log('MA ERR',e.message.slice(0,100))}
  console.log(seen.splice(0).join('\n'));
  try { await p.goto('https://www.masslottery.com/tools/past-results/the-numbers-game',{waitUntil:'domcontentloaded',timeout:35000}); await p.waitForTimeout(8000); console.log('=====MA numbers', (await p.evaluate(()=>document.body.innerText.replace(/\s+/g,' '))).slice(300,900)); } catch(e){console.log('MA ERR',e.message.slice(0,100))}
  console.log(seen.splice(0).join('\n'));
  // WI download list
  try { await p.goto('https://wilottery.com/winners/draw-history?game=pick-3',{waitUntil:'domcontentloaded',timeout:35000}); await p.waitForTimeout(5000);
    const btn = p.getByText('DOWNLOAD LIST').first(); const html = await btn.evaluate(e=>e.outerHTML.slice(0,300)+' parent:'+e.parentElement.outerHTML.slice(0,400)); console.log('=====WI btn', html);
    const [dl] = await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null), btn.click()]); if (dl) { const t=require('fs').readFileSync(await dl.path(),'utf8'); console.log('=====WI dl', dl.suggestedFilename(), t.split(/\r?\n/).length, t.split(/\r?\n/).slice(0,4).join(' // '), ' ... ', t.split(/\r?\n/).slice(-3).join(' // ')); } else console.log('=====WI no download'); } catch(e){console.log('WI ERR',e.message.slice(0,150))}
  console.log(seen.splice(0).join('\n'));
  // DC games list
  try { await p.goto('https://dclottery.com/winning-numbers/past-draw-numbers',{waitUntil:'domcontentloaded',timeout:35000}); await p.waitForTimeout(5000); const opts = await p.evaluate(()=>[...document.querySelectorAll('select option')].map(o=>o.value+'='+o.textContent.trim()).join(' | ')); console.log('=====DC opts', opts.slice(0,900)); const dls = await p.evaluate(()=>[...document.querySelectorAll('a')].filter(a=>/download/i.test(a.textContent)).map(a=>a.href+' '+a.outerHTML.slice(0,200)).join(' || ')); console.log('=====DC dl', dls.slice(0,600)); } catch(e){console.log('DC ERR',e.message.slice(0,150))}
  console.log(seen.splice(0).join('\n'));
  // MD: select pick 3 game and year 2025 
  try { await p.goto('https://www.mdlottery.com/player-tools/winning-numbers/',{waitUntil:'domcontentloaded',timeout:35000}); await p.waitForTimeout(5000); const sels = await p.evaluate(()=>[...document.querySelectorAll('select')].map(s=>s.name+'#'+s.id+':'+[...s.options].slice(0,12).map(o=>o.value).join(',')).join(' | ')); console.log('=====MD selects', sels.slice(0,900)); const forms = await p.evaluate(()=>[...document.querySelectorAll('form')].map(f=>f.action+' '+f.method).join(' | ')); console.log('=====MD forms', forms); } catch(e){console.log('MD ERR',e.message.slice(0,150))}
  console.log(seen.splice(0).join('\n'));
  await b.close();
})();
