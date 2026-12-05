const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => {
  for (const q of ['game=10&drawing_date=past_year&_format=csv','game=11&drawing_date=past_year&_format=csv','game=10&drawing_date=custom_range&start_date=2010-01-01&end_date=2026-12-04&_format=csv']) { const r=await fetch('https://dclottery.com/winning-numbers/past-draw-numbers/export?'+q,{headers:{'user-agent':UA}}); const t=await r.text(); const L=t.split(/\r?\n/); console.log('=====DC',q,r.status,r.headers.get('content-type'),L.length,'\n   '+L.slice(0,5).join(' // ').slice(0,500),'\n   ...'+L.slice(-3).join(' // ').slice(0,300)); }
  const r=await fetch('https://dclottery.com/winning-numbers/past-draw-numbers',{headers:{'user-agent':UA}}); const h=await r.text(); const i=h.indexOf('custom_range'); console.log('=====DC html', h.slice(i, i+2500).replace(/\s+/g,' '));
})();
