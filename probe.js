const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => {
  const r = await fetch('https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats?date=2026-11-15',{headers:{'user-agent':UA}}); const t = await r.text();
  console.log('STATUS', r.status, t.length);
  const sel = t.indexOf('<select'); console.log('SELECT', t.slice(sel, sel+2500).replace(/\s+/g,' '));
  for (const k of ['603','3452']) { const i = t.indexOf('>'+k[0]); let j=t.indexOf(k); console.log('AROUND',k, t.slice(j-1500,j+300).replace(/\s+/g,' ')); }
  const files=[...new Set([...t.matchAll(/(?:href|value)="([^"]*(?:\.csv|\.xls|\.zip|\.txt|\.pdf|annee|statist)[^"]*)"/gi)].map(m=>m[1]))]; console.log('FILES', files.join('\n'));
  const r2 = await fetch('https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats?date=2014-06-15',{headers:{'user-agent':UA}}); const t2=await r2.text(); const m=t2.match(/class="date">([^<]+)</g); console.log('OLD', r2.status, m && m.slice(0,3));
})();
