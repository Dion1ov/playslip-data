const UA='Mozilla/5.0';
(async()=>{ const r=await fetch(`https://www.njlottery.com/api/v1/draw-games/draws/page?date-from=${Date.UTC(2010,0,1)}&date-to=${Date.now()}&game-names=Pick%203&status=CLOSED&size=1000&page=0`,{headers:{'user-agent':UA}}); const j=await r.json();
 const d=j.draws; console.log('=====', d.length, JSON.stringify(d[0]).slice(0,600)); console.log('=====LAST', JSON.stringify(d[d.length-1]).slice(0,600));
 const types={}; for (const x of d) for (const rr of x.results||[]) types[rr.drawType+':'+(rr.primary||[]).length]=(types[rr.drawType+':'+(rr.primary||[]).length]||0)+1; console.log('=====TYPES', JSON.stringify(types)); })();
