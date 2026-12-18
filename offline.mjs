import { writeFileSync, readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const assets = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && !["sw.js", "ember-project.zip"].includes(f.name))
  .map((f) => f.parentPath.replace(/^dist/, "") + "/" + f.name);
const hash = createHash("sha256");
for (const asset of assets) hash.update(readFileSync("dist" + asset));
writeFileSync(
  "dist/sw.js",
  `const name='ember-static-${hash.digest("hex").slice(0, 16)}'
const assets=${JSON.stringify(assets)}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(name)
 await Promise.all(assets.map(async url=>{const res=await fetch(url==='/index.html'?'/':url,{cache:'no-cache'});if(!res.ok||res.redirected||(!url.endsWith('.html')&&res.headers.get('content-type')?.includes('text/html')))throw Error();await cache.put(url,res)}))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const n of await caches.keys())if(n.startsWith('ember-static-')&&n!==name)await caches.delete(n)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url)
 if(req.method!=='GET'||u.origin!==self.location.origin||u.search||u.pathname.startsWith('/api/'))return
 if(req.mode==='navigate'){e.respondWith(fetch(req).catch(()=>caches.match('/index.html')));return}
 if(!assets.includes(u.pathname))return
 e.respondWith((async()=>{
  const hit=await caches.match(u.pathname)
  if(!hit)return fetch(req)
  const range=req.headers.get('range')?.match(/^bytes=(\\d+)-(\\d*)$/)
  if(!range)return hit
  const bytes=await hit.arrayBuffer(),start=Number(range[1]),end=range[2]?Math.min(bytes.byteLength-1,Number(range[2])):bytes.byteLength-1
  if(start>end)return new Response(null,{status:416})
  return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Type':hit.headers.get('content-type'),'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+bytes.byteLength,'Content-Length':String(end-start+1)}})
 })())
})`,
);
