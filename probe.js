const UA='Mozilla/5.0';
const src=require('fs').readFileSync('scrape-states.js','utf8'); const fn=src.slice(src.indexOf('function parseQcYear'), src.indexOf('const FR_MONTHS'));
const parseQcYear = eval('('+fn+')');
(async () => { for (const y of [2025, 2024]) {
  const t=await (await fetch(`https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats?annee=${y}&widget=resultats-anterieurs&noProduit=207`,{headers:{'user-agent':UA}})).text();
  const s=parseQcYear(t); console.log('=====',y,s['3e'].length,s['4e'].length,JSON.stringify(s['3e'].slice(0,3)),JSON.stringify(s['4e'].slice(-2)));
}})();
