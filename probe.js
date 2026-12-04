const urls = process.argv.slice(2);
(async()=>{for (const u of urls){try{const r=await fetch(u,{headers:{'user-agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36','accept':'text/html'}});const t=await r.text();console.log('=====',u,r.status,t.length);
const i=t.indexOf('<table');console.log(t.slice(i,i+3000).replace(/\s+/g,' '));
const yrs=[...new Set([...t.matchAll(/href="([^"]*year[^"]*)"/g)].map(m=>m[1]))].slice(0,40);console.log('YEARLINKS',yrs.join(' '));
}catch(e){console.log('ERR',u,e.message)}}})();
