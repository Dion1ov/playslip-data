const UA='Mozilla/5.0';
(async()=>{ const h=await (await fetch('https://dclottery.com/winning-numbers/past-draw-numbers?game=10&drawing_date=custom_range&date%5Bmin%5D=2026-11-01&date%5Bmax%5D=2026-12-31&page=0',{headers:{'user-agent':UA}})).text(); const i=h.indexOf('<tbody'); console.log('=====DC', h.slice(i,i+2500).replace(/\s+/g,' ')); })();
