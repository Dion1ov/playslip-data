const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async()=>{ for (const u of [`https://www.njlottery.com/api/v1/draw-games/draws/page?date-from=${Date.UTC(2010,0,1)}&date-to=${Date.now()}&game-names=${encodeURIComponent('Pick 3')}&status=CLOSED&size=1000&page=0`,
 `https://www.njlottery.com/api/v1/draw-games/draws/page?date-from=${Date.UTC(2010,0,1)}&date-to=${Date.now()}&game-names=Pick+3&status=CLOSED&size=1000&page=0`]) {
  const r=await fetch(u,{headers:{'user-agent':UA}}); const t=await r.text(); let n='?'; try{n=JSON.parse(t).draws.length}catch{}; console.log('=====',r.status,n,t.slice(0,300)); }})();
