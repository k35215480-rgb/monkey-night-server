// ApeX room server: relays player state between players in the same room.
// Also handles owner commands (ban / gift / unban). The owner word is checked here, never sent to other players.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{WebSocketServer}=require('ws');
// SHA-256 of 'mk|' + the owner word (the word itself is not stored here). You can override it with an OWNER_H setting on Render.
const OWNER_H=process.env.OWNER_H||'4e3666f20a5783fd6596660ff716a444e9b51cdef9c01bd54eb74386dfc1d462';
const sha=t=>crypto.createHash('sha256').update('mk|'+t).digest('hex');
const FILES={'/':['index.html','text/html; charset=utf-8'],'/index.html':['index.html','text/html; charset=utf-8'],'/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],'/sw.js':['sw.js','application/javascript'],'/icon-192.png':['icon-192.png','image/png'],'/icon-512.png':['icon-512.png','image/png'],'/privacy.html':['privacy.html','text/html; charset=utf-8']};
const srv=http.createServer((q,r)=>{
 // serves the game page and its store files from this same folder
 const f=FILES[(q.url||'/').split('?')[0]];
 if(!f){r.writeHead(404,{'Content-Type':'text/plain'});r.end('Not found');return}
 fs.readFile(path.join(__dirname,f[0]),(e,d)=>{
  if(e){r.writeHead(200,{'Content-Type':'text/plain'});r.end('ApeX server is running');return}
  r.writeHead(200,{'Content-Type':f[1],'Cache-Control':f[0]==='sw.js'?'no-cache':'public, max-age=300'});r.end(d)})});
const wss=new WebSocketServer({server:srv}),rooms=new Map(),all=new Map(),bans=new Map(),reports=[];let n=0;
const send=(ws,o)=>{try{if(ws.readyState===1)ws.send(JSON.stringify(o))}catch(e){}};
wss.on('connection',(ws,req)=>{
 const u=new URL(req.url,'http://x'),room=(u.searchParams.get('room')||'PUBLIC').slice(0,12),did=(u.searchParams.get('did')||'').replace(/[^a-zA-Z0-9]/g,'').slice(0,60);
 const until=did&&bans.get(did);
 if(until&&until>Date.now()){send(ws,{t:'ban',until});setTimeout(()=>{try{ws.close()}catch(e){}},300);return}
 let R=rooms.get(room);if(!R){R={pres:new Map(),socks:new Map()};rooms.set(room,R)}
 if(R.socks.size>=16){ws.close();return}
 const id='p'+(++n).toString(36)+Math.random().toString(36).slice(2,6);
 R.socks.set(id,ws);R.pres.set(id,{});all.set(id,{ws,did,owner:false});
 const full={};R.pres.forEach((v,k)=>{if(k!==id)full[k]=v});
 ws.send(JSON.stringify({t:'full',me:id,all:full}));
 ws.on('message',d=>{
  if(d.length>8000)return;let m;try{m=JSON.parse(d)}catch(e){return}
  if(!m)return;
  if(m.t==='own'){
   if(typeof m.w!=='string'||sha(m.w.toUpperCase())!==OWNER_H){send(ws,{t:'err'});return}
   const me=all.get(id);if(me)me.owner=true;
   if(m.a==='unban'){bans.clear();send(ws,{t:'ok',a:'unban'});return}
   const tg=all.get(String(m.to||''));
   if(!tg||tg.owner||tg.ws===ws){send(ws,{t:'ok',a:m.a,r:'no'});return}
   if(m.a==='ban'){const ms=Math.max(60000,Math.min(Number(m.ms)||0,3.2e11)),until2=Date.now()+ms;if(tg.did)bans.set(tg.did,until2);send(tg.ws,{t:'ban',until:until2});setTimeout(()=>{try{tg.ws.close()}catch(e){}},300);send(ws,{t:'ok',a:'ban'})}
   else if(m.a==='gift'){const coins=Math.max(0,Math.min(Number(m.coins)||0,1e15)),item=typeof m.item==='string'?m.item.slice(0,40):'';send(tg.ws,{t:'gift',coins,item});send(ws,{t:'ok',a:'gift'})}
   return}
  if(m.t==='rep'){const tg=all.get(String(m.to||'')),me2=all.get(id);reports.push({at:new Date().toISOString(),room,why:String(m.why||'').slice(0,40),reported:tg?tg.did:'?',by:me2?me2.did:'?'});if(reports.length>500)reports.shift();console.log('REPORT',JSON.stringify(reports[reports.length-1]));return}
  if(m.t!=='s'||!m.d||typeof m.d!=='object')return;
  const o=R.pres.get(id);if(!o)return;
  for(const k in m.d){if(m.d[k]===null)delete o[k];else o[k]=m.d[k]}
  const msg=JSON.stringify({t:'s',id,d:m.d});
  R.socks.forEach((s,k)=>{if(k!==id&&s.readyState===1)s.send(msg)});
 });
 ws.on('close',()=>{
  R.socks.delete(id);R.pres.delete(id);all.delete(id);
  const msg=JSON.stringify({t:'l',id});R.socks.forEach(s=>{if(s.readyState===1)s.send(msg)});
  if(!R.socks.size)rooms.delete(room);
 });
});
srv.listen(process.env.PORT||8080,()=>console.log('listening'));
