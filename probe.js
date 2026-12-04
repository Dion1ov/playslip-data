const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => { for (const y of [2025, 2026]) {
  const r = await fetch(`https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats?annee=${y}&widget=resultats-anterieurs&noProduit=207`,{headers:{'user-agent':UA}}); const t=await r.text();
  console.log('=====',y,r.status,t.length); const j=t.search(/class="date"/); console.log(j, t.slice(Math.max(0,j-1500), j+800).replace(/\s+/g,' '));
  const k=t.search(/Aucun|aucun|disponible/); console.log('MSG', k, t.slice(Math.max(0,k-300),k+300).replace(/\s+/g,' '));
}})();
