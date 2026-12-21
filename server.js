// Monkey Night room server: relays player state between players in the same room.
const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const srv=http.createServer((q,r)=>{
 // serves the game page (index.html) from this same folder
 fs.readFile(path.join(__dirname,'index.html'),(e,d)=>{
  if(e){r.writeHead(200,{'Content-Type':'text/plain'});r.end('Monkey Night server is running');return}
  r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(d)})});
const wss=new WebSocketServer({server:srv}),rooms=new Map();let n=0;
wss.on('connection',(ws,req)=>{
 const u=new URL(req.url,'http://x'),room=(u.searchParams.get('room')||'PUBLIC').slice(0,12);
 let R=rooms.get(room);if(!R){R={pres:new Map(),socks:new Map()};rooms.set(room,R)}
 if(R.socks.size>=16){ws.close();return}
 const id='p'+(++n).toString(36)+Math.random().toString(36).slice(2,6);
 R.socks.set(id,ws);R.pres.set(id,{});
 const all={};R.pres.forEach((v,k)=>{if(k!==id)all[k]=v});
 ws.send(JSON.stringify({t:'full',me:id,all}));
 ws.on('message',d=>{
  if(d.length>8000)return;let m;try{m=JSON.parse(d)}catch(e){return}
  if(!m||m.t!=='s'||!m.d||typeof m.d!=='object')return;
  const o=R.pres.get(id);if(!o)return;
  for(const k in m.d){if(m.d[k]===null)delete o[k];else o[k]=m.d[k]}
  const msg=JSON.stringify({t:'s',id,d:m.d});
  R.socks.forEach((s,k)=>{if(k!==id&&s.readyState===1)s.send(msg)});
 });
 ws.on('close',()=>{
  R.socks.delete(id);R.pres.delete(id);
  const msg=JSON.stringify({t:'l',id});R.socks.forEach(s=>{if(s.readyState===1)s.send(msg)});
  if(!R.socks.size)rooms.delete(room);
 });
});
srv.listen(process.env.PORT||8080,()=>console.log('listening'));
