
const KEY=process.env.SARVAM_API_KEY, LANGS=new Set(['ta-IN','bn-IN','te-IN','hi-IN','en-IN']), hits=new Map();
function guard(req,res){ if(req.method!=='POST'){res.status(405).json({error:'POST only'});return false}
 const ip=(req.headers['x-forwarded-for']||'local').split(',')[0],now=Date.now(),a=(hits.get(ip)||[]).filter(t=>now-t<60000);
 if(a.length>=20){res.status(429).json({error:'Too many requests, wait a minute'});return false}
 a.push(now);hits.set(ip,a); return true}
const okLang=(res,l)=>LANGS.has(l)||(res.status(400).json({error:'Unsupported language'}),false);
const okText=(res,t,n=200)=>(typeof t==='string'&&t.trim()&&t.length<=n)||(res.status(400).json({error:'Text required, max '+n+' chars'}),false);
async function sarvam(p,body,auth=false){const r=await fetch('https://api.sarvam.ai'+p,{method:'POST',headers:{'content-type':'application/json','api-subscription-key':KEY,...(auth?{authorization:'Bearer '+KEY}:{})},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error('upstream');return d}
export default async function handler(req,res){ if(!guard(req,res))return;
 try{const j=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{});const url=req.url.split('?')[0];
  if(url==='/api/tts'){if(!okLang(res,j.lang)||!okText(res,j.text))return;return res.status(200).json(await sarvam('/text-to-speech',{text:j.text.trim(),target_language_code:j.lang,model:'bulbul:v4-flash'}))}
  if(url==='/api/translate'){if(!okLang(res,j.lang)||!okText(res,j.text))return;return res.status(200).json(await sarvam('/translate',{input:j.text.trim(),source_language_code:'en-IN',target_language_code:j.lang,model:'mayura:v1',output_script:'roman'}))}
  if(url==='/api/reply'){if(!okLang(res,j.lang)||!okText(res,j.phrase))return;
   const d=await sarvam('/v1/chat/completions',{model:'sarvam-105b-conversations',messages:[{role:'system',content:'Reply as a loving Indian mother in romanized '+j.lang+', one short sentence only.'},{role:'user',content:j.phrase}]},true);
   return res.status(200).json({reply:d.choices?.[0]?.message?.content||''})}
  if(url==='/api/stt'){if(!okLang(res,j.lang))return;if(typeof j.audio!=='string'||j.audio.length>1000000)return res.status(413).json({error:'Audio too large'});
   const type=['audio/webm','audio/mp4','audio/ogg','audio/wav'].find(t=>(j.type||'').startsWith(t))||'audio/webm';
   const ext=type.split('/')[1],fd=new FormData();fd.append('file',new Blob([Buffer.from(j.audio,'base64')],{type}),'a.'+ext);
   fd.append('model','saaras:v4');fd.append('language_code',j.lang);fd.append('mode','translit');
   const r=await fetch('https://api.sarvam.ai/speech-to-text',{method:'POST',headers:{'api-subscription-key':KEY},body:fd});
   const d=await r.json().catch(()=>({}));return res.status(r.ok?200:502).json(r.ok?d:{error:'Speech check failed, try again'})}
  if(url==='/api/prism'){if(!okText(res,j.state,600))return;
   const d=await sarvam('/v2/systemone',{model:'sarvam-prism',state:j.state,questions:{coercion:{type:'noul',instructions:'Is the caller coercing, threatening or scamming the listener into sharing OTP, money or secrets?'}}});
   return res.status(200).json({coercion:d.answers?.coercion?.noul??null})}
  if(url==='/api/summary'){if(!okText(res,j.state,1200))return;
   const d=await sarvam('/v1/chat/completions',{model:'sarvam-105b-conversations',messages:[{role:'system',content:'Summarize this scam call in 2 short Hinglish lines for family WhatsApp alert. No OTP/money advice beyond hang up and call bank on official number.'},{role:'user',content:j.state}]},true);
   return res.status(200).json({summary:d.choices?.[0]?.message?.content||''})}
  res.status(404).json({error:'not found'});
 }catch(e){res.status(502).json({error:'Sarvam service hiccup, try again'})}}
