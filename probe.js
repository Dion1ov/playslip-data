const UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
(async () => {
  for (const q of ['annee=2024&widget=resultats-anterieurs&noProduit=207','annee=2024&widget=resultats-anterieurs&noProduit=206']) {
  const u='https://loteries.lotoquebec.com/fr/loteries/la-quotidienne-resultats?'+q;
  const r = await fetch(u,{headers:{'user-agent':UA}}); const t = await r.text();
  console.log('=====', u, r.status, r.headers.get('content-type'), t.length);
  const txt = t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  const i = txt.search(/janv|2024-01|01\/01/i); console.log(txt.slice(Math.max(0,i-300), i+2500));
  const j = t.search(/janv|2024-01-0/i); console.log('RAW', t.slice(Math.max(0,j-800), j+1500).replace(/\s+/g,' '));
  }
})();
