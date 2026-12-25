import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const KEY=process.env.SARVAM_API_KEY,port=process.env.PORT||3000;
const send=(res,c,b,t='application/json')=>{res.writeHead(c,{'content-type':t});res.end(typeof b==='string'||Buffer.isBuffer(b)?b:JSON.stringify(b))};
async function sarvam(p,body,auth=false){const r=await fetch('https://api.sarvam.ai'+p,{method:'POST',headers:{'content-type':'application/json','api-subscription-key':KEY,...(auth?{authorization:'Bearer '+KEY}:{})},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(JSON.stringify(d));return d;}
http.createServer(async(req,res)=>{
 try{
  if(req.url==='/'||req.url==='/index.html')return send(res,200,fs.readFileSync(path.join(import.meta.dirname,'public/index.html')),'text/html');
  if(req.url==='/lib.js')return send(res,200,fs.readFileSync(path.join(import.meta.dirname,'lib.js')),'text/javascript');
  let body='';for await(const c of req)body+=c;const j=body?JSON.parse(body):{};
  if(req.url==='/api/tts')return send(res,200,await sarvam('/text-to-speech',{text:j.text,target_language_code:j.lang,model:'bulbul:v3',speaker:'priya'}));
  if(req.url==='/api/translate')return send(res,200,await sarvam('/translate',{input:j.text,source_language_code:'en-IN',target_language_code:j.lang,model:'mayura:v1',output_script:'roman'}));
  if(req.url==='/api/chat')return send(res,200,await sarvam('/v1/chat/completions',{model:'sarvam-105b-conversations',messages:[{role:'user',content:j.prompt}]},true));
  if(req.url==='/api/stt'){const fd=new FormData();fd.append('file',new Blob([Buffer.from(j.audio,'base64')],{type:j.type||'audio/webm'}),'a.webm');fd.append('model','saaras:v4');fd.append('language_code',j.lang);fd.append('mode','translit');
   const r=await fetch('https://api.sarvam.ai/speech-to-text',{method:'POST',headers:{'api-subscription-key':KEY},body:fd});return send(res,r.status,await r.json());}
  send(res,404,{error:'not found'});
 }catch(e){send(res,500,{error:String(e.message||e)})}
}).listen(port,()=>console.log('Maa Boli http://localhost:'+port));
