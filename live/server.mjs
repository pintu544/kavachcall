import http from 'node:http';
import crypto from 'node:crypto';
import {WebSocketServer,WebSocket} from 'ws';
const KEY=process.env.SARVAM_API_KEY, TWILIO_TOKEN=process.env.TWILIO_AUTH_TOKEN, PORT=process.env.PORT||8787;
export const mulawEncode=s=>{s=Math.max(-32635,Math.min(32635,s));const sign=s<0?0x80:0;if(sign)s=-s;s+=0x84;let e=7;for(let m=0x4000;!(s&m)&&e>0;e--,m>>=1){}return ~(sign|(e<<4)|((s>>(e+3))&0xf))&0xff};
export function wavToMulaw8k(buf){
 let off=12,rate=22050,ch=1,data=null;
 while(off+8<=buf.length){const id=buf.toString('ascii',off,off+4),sz=buf.readUInt32LE(off+4);
  if(id==='fmt '){ch=buf.readUInt16LE(off+10);rate=buf.readUInt32LE(off+12)}
  if(id==='data')data=buf.subarray(off+8,off+8+sz); off+=8+sz+(sz%2)}
 if(!data)throw new Error('no wav data');
 const frames=Math.floor(data.length/(2*ch)),out=[];
 for(let i=0;i<frames*8000/rate;i++){const f=Math.floor(i*rate/8000);let s=0;for(let c=0;c<ch;c++)s+=data.readInt16LE((f*ch+c)*2);out.push(mulawEncode(s/ch))}
 return Buffer.from(out)}
export const twiml=host=>`<?xml version="1.0" encoding="UTF-8"?><Response><Say language="hi-IN">KavachCall suraksha chalu hai. Baat jaari rakhein.</Say><Connect><Stream url="wss://${host}/media"/></Connect></Response>`;
// Twilio signature: HMAC-SHA1(url + sorted params) base64
export function validTwilioSignature(url,params,signature,token){
 if(!token||!signature)return false;
 let data=url; for(const k of Object.keys(params).sort())data+=k+params[k];
 const expected=crypto.createHmac('sha1',token).update(Buffer.from(data,'utf-8')).digest('base64');
 try{return crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(signature))}catch{return false}}
const clients=new Set(); let lastEvents=[];
const emit=o=>{o.at=new Date().toISOString();lastEvents=[...lastEvents.slice(-49),o];for(const r of clients)r.write(`data: ${JSON.stringify(o)}\n\n`)};
const hits=new Map();
const rateOk=ip=>{const now=Date.now(),a=(hits.get(ip)||[]).filter(t=>now-t<60000);a.push(now);hits.set(ip,a);return a.length<=30};
async function prism(state){const r=await fetch('https://api.sarvam.ai/v2/systemone',{method:'POST',headers:{'content-type':'application/json','api-subscription-key':KEY},body:JSON.stringify({model:'sarvam-prism',state,questions:{coercion:{type:'noul',instructions:'Is caller coercing/threatening/scamming listener into OTP, money or secrets?'}}})});
 if(!r.ok)throw new Error('prism '+r.status);const d=await r.json();return d.answers?.coercion?.noul??null}
async function warningAudio(){const r=await fetch('https://api.sarvam.ai/text-to-speech',{method:'POST',headers:{'content-type':'application/json','api-subscription-key':KEY},body:JSON.stringify({text:'Savdhaan! Yeh caller OTP maang raha hai. OTP kisi ko mat bataiye. Call kaat dijiye.',target_language_code:'hi-IN',model:'bulbul:v4-flash'})});
 if(!r.ok)throw new Error('bulbul '+r.status);const d=await r.json();return wavToMulaw8k(Buffer.from(d.audios[0],'base64'))}
async function summary105b(transcript){const r=await fetch('https://api.sarvam.ai/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json','api-subscription-key':KEY},body:JSON.stringify({model:'sarvam-105b-conversations',messages:[{role:'user',content:'Family alert in Hinglish, 2 lines, from this real call transcript. State risk and action. Transcript: '+transcript}]})});
 if(!r.ok)throw new Error('105b '+r.status);const d=await r.json();return d.choices?.[0]?.message?.content||''}
const dashboard=`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>KavachCall Live</title>
<style>body{font-family:system-ui;background:#0b141a;color:#e9edef;margin:0;padding:20px}h1{font-size:22px}.risk{font-size:48px;font-weight:800}#log div{background:#1f2c34;border-radius:12px;padding:12px;margin:8px 0}.warn{background:#7a1f1f!important}</style>
<h1>🛡️ KavachCall Live — real call only</h1><p id=st>Waiting for real Twilio call…</p><div class=risk id=risk>—</div><div id=log></div>
<script>const es=new EventSource('/events');es.onmessage=e=>{const d=JSON.parse(e.data);document.getElementById('st').textContent=d.type+' '+d.at;
if(d.risk!=null)document.getElementById('risk').textContent=Math.round(d.risk*100)+'% risk';
const div=document.createElement('div');if(d.type==='warning')div.className='warn';div.textContent=(d.text||d.alert||d.type)+(d.risk!=null?' · '+Math.round(d.risk*100)+'%':'');document.getElementById('log').prepend(div)};</script>`;
const server=http.createServer((req,res)=>{
 const ip=req.headers['x-forwarded-for']?.split(',')[0]||req.socket.remoteAddress;
 if(!rateOk(ip)){res.writeHead(429);return res.end('rate limited')}
 const url=new URL(req.url,'http://x');
 if(url.pathname==='/health'){res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify({ok:true,service:'kavachcall-live',sarvamKey:!!KEY,twilioValidation:!!TWILIO_TOKEN}))}
 if(url.pathname==='/'){res.writeHead(200,{'content-type':'text/html'});return res.end(dashboard)}
 if(url.pathname==='/events'){res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache',connection:'keep-alive'});clients.add(res);for(const o of lastEvents)res.write(`data: ${JSON.stringify(o)}\n\n`);req.on('close',()=>clients.delete(res));return}
 if(url.pathname==='/twiml'){
  let body='';req.on('data',c=>body+=c);req.on('end',()=>{
   const params=Object.fromEntries(new URLSearchParams(body));
   const full=`https://${req.headers.host}/twiml`;
   if(TWILIO_TOKEN&&!validTwilioSignature(full,params,req.headers['x-twilio-signature'],TWILIO_TOKEN)){res.writeHead(403);return res.end('invalid signature')}
   emit({type:'call-start',from:params.From?params.From.slice(0,4)+'***'+params.From.slice(-2):'unknown',callSid:params.CallSid||null});
   res.writeHead(200,{'content-type':'text/xml'});res.end(twiml(req.headers.host))});return}
 res.writeHead(404);res.end('not found')});
const wss=new WebSocketServer({server,path:'/media'});
wss.on('connection',tw=>{
 let streamSid=null,warned=false,window='',full='';
 const sar=new WebSocket('wss://api.sarvam.ai/speech-to-text-realtime/ws?language_code=auto&model=saaras:v4&encoding=mulaw&sample_rate=8000&mode=codemix&stream_type=fast',{headers:{'API-SUBSCRIPTION-KEY':KEY}});
 sar.on('open',()=>emit({type:'saaras-connected'}));
 sar.on('error',e=>emit({type:'error',error:'saaras '+e.message}));
 sar.on('message',async m=>{try{const d=JSON.parse(m);const t=d.transcript||d.text||d.data?.transcript||'';const kind=String(d.event||d.type||'');
   if(t&&kind.includes('partial'))emit({type:'partial',text:t});
   if(t&&(kind.includes('final')||d.is_final)){full+=' '+t;window=(window+' '+t).slice(-1200);
    const risk=await prism(window);emit({type:'final',text:t,risk});
    if(risk>=0.7&&!warned&&streamSid){warned=true;const a=await warningAudio();
     for(let i=0;i<a.length;i+=1600)tw.send(JSON.stringify({event:'media',streamSid,media:{payload:a.subarray(i,i+1600).toString('base64')}}));
     tw.send(JSON.stringify({event:'mark',streamSid,mark:{name:'warning-played'}}));
     emit({type:'warning',risk,text:'Bulbul warning played on call'})}}}catch(e){emit({type:'error',error:String(e.message||e)})}});
 tw.on('message',m=>{try{const d=JSON.parse(m);
  if(d.event==='start'){streamSid=d.start.streamSid;emit({type:'stream-start',streamSid})}
  if(d.event==='media'&&sar.readyState===1)sar.send(JSON.stringify({event:'audio_input',audio:d.media.payload}));
  if(d.event==='stop')sar.close()}catch{}});
 tw.on('close',async()=>{try{sar.close()}catch{}
  emit({type:'call-end'});
  if(full.trim()){try{emit({type:'family-alert',alert:await summary105b(full.slice(-3000))})}catch(e){emit({type:'error',error:String(e.message||e)})}}})});
if(process.argv[1]?.endsWith('server.mjs'))server.listen(PORT,()=>console.log('kavachcall-live',PORT));
export {server};
