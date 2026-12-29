import http from 'node:http';
import crypto from 'node:crypto';
import {WebSocketServer,WebSocket} from 'ws';
const KEY=process.env.SARVAM_API_KEY, TWILIO_TOKEN=process.env.TWILIO_AUTH_TOKEN, TWILIO_SID=process.env.TWILIO_ACCOUNT_SID, TWILIO_FROM=process.env.TWILIO_FROM_NUMBER||'+19129153618', PORT=process.env.PORT||8787;
const START=Date.now();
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
export const mediaToken=()=>TWILIO_TOKEN?crypto.createHmac('sha256',TWILIO_TOKEN).update('kavach-media').digest('hex').slice(0,32):'';
// Twilio does not pass a query string through on <Stream url> — the token
// MUST be in the path, otherwise verifyClient 401s, <Connect> ends and the
// call hangs up right after the greeting (Pintu test, 27 Dec).
export const twiml=(host,lang='hi-IN')=>{lang=normalizeWarningLanguage(lang);const w=WARNINGS[lang];return `<?xml version="1.0" encoding="UTF-8"?><Response><Say language="${lang}">${w.greeting}</Say><Connect><Stream url="wss://${host}/media/${mediaToken()}"/></Connect><Say language="${lang}">${w.bye}</Say></Response>`};
export const mediaAuthOk=(pathname,searchParams,token=mediaToken())=>!!token&&(pathname==='/media/'+token||(pathname==='/media'&&searchParams?.get('t')===token));
export function validTwilioSignature(url,params,signature,token){
 if(!token||!signature)return false;
 let data=url; for(const k of Object.keys(params).sort())data+=k+params[k];
 const expected=crypto.createHmac('sha1',token).update(Buffer.from(data,'utf-8')).digest('base64');
 try{const a=Buffer.from(expected),b=Buffer.from(signature);return a.length===b.length&&crypto.timingSafeEqual(a,b)}catch{return false}}
// Risk policy: hysteresis so one noisy score neither misses nor false-alarms.
export const tierOf=r=>r==null?'unknown':r>=0.7?'high':r>=0.45?'medium':'low';
export function shouldWarn(risk,state,now=Date.now()){
 if(risk==null)return false;
 state.medStreak=risk>=0.55?(state.medStreak||0)+1:0;
 if(state.warnCount>=3)return false;
 if(state.warnCount===2&&!(risk>=0.8))return false;
 if(state.lastWarnAt&&now-state.lastWarnAt<60000)return false;
 return risk>=0.7||state.medStreak>=2}
const SIGNAL=/otp|o\.t\.p|pin\b|upi|cvv|password|bank|police|arrest|digital arrest|account band|band ho|paise|transfer|kyc|aadhaar|otp bata|mat batana|kisi ko mat|turant|abhi/i;
export const hasSignal=t=>SIGNAL.test(t||'');
export function rollingWindow(segments,now=Date.now(),maxAgeMs=45000,maxChars=900){
 const fresh=segments.filter(s=>now-s.at<=maxAgeMs);
 let txt=fresh.map(s=>s.text).join(' ');
 if(txt.length>maxChars)txt=txt.slice(-maxChars);
 return txt}
export function normalizeIndiaMobile(raw){
 const d=String(raw||'').replace(/[\s()-]/g,'');
 const m=d.match(/^(?:\+91|091|91|0)?([6-9][0-9]{9})$/);
 return m?'+91'+m[1]:null}
export const maskPhone=n=>n?n.slice(0,5)+'***'+n.slice(-2):'unknown';
// Abuse guard for real outbound calls: per-IP, per-number and global caps (in-memory).
export function makeCallGuard({perIpPerHour=3,perNumberPerDay=2,globalPerDay=30,cooldownMs=120000}={}){
 const ipHits=new Map(),numHits=new Map();let globalDay='',globalCount=0;
 return function check(ip,number,now=Date.now()){
  const day=new Date(now).toISOString().slice(0,10);
  if(day!==globalDay){globalDay=day;globalCount=0;numHits.clear()}
  const ips=(ipHits.get(ip)||[]).filter(t=>now-t<3600000);
  if(ips.length>=perIpPerHour)return{ok:false,error:'Bahut zyada try ho gaya. Ek ghante baad phir try karo.'};
  const nums=numHits.get(number)||[];
  if(nums.length&&now-nums[nums.length-1]<cooldownMs)return{ok:false,error:'Is number par abhi call gaya tha. 2 minute ruko.'};
  if(nums.length>=perNumberPerDay)return{ok:false,error:'Is number par aaj ke test call khatam. Kal phir try karo.'};
  if(globalCount>=globalPerDay)return{ok:false,error:'Aaj ke free test call khatam ho gaye. Kal phir aao.'};
  ips.push(now);ipHits.set(ip,ips);nums.push(now);numHits.set(number,nums);globalCount++;
  if(ipHits.size>5000)ipHits.clear();
  return{ok:true}}}
const callGuard=makeCallGuard();
// Per-call SSE isolation: a session token is issued only by POST /api/call-me
// and bound to that Twilio CallSid. Events without a bound session are dropped,
// never broadcast. Buffers are capped and sessions expire.
export function createSessionStore({ttlMs=30*60*1000,maxEvents=80,maxSessions=200}={}){
 const byToken=new Map(),byCallSid=new Map();
 const prune=(now=Date.now())=>{for(const [token,s] of byToken)if(s.expiresAt<=now){byToken.delete(token);if(s.callSid)byCallSid.delete(s.callSid);for(const r of s.clients)try{r.end()}catch{}}};
 return{
  create(callSid,now=Date.now()){prune(now);if(!callSid)return null;
   while(byToken.size>=maxSessions){const oldest=byToken.keys().next().value;const s=byToken.get(oldest);byToken.delete(oldest);if(s?.callSid)byCallSid.delete(s.callSid)}
   const token=crypto.randomBytes(32).toString('hex');
   const s={token,callSid,clients:new Set(),events:[],expiresAt:now+ttlMs};
   byToken.set(token,s);byCallSid.set(callSid,token);return s},
  getByToken(token,now=Date.now()){prune(now);return token?byToken.get(token)||null:null},
  getByCallSid(callSid,now=Date.now()){prune(now);const token=callSid?byCallSid.get(callSid):null;return token?byToken.get(token)||null:null},
  emit(callSid,o,now=Date.now()){const s=this.getByCallSid(callSid,now);if(!s)return false;
   const event={...o,at:new Date(now).toISOString()};s.events=[...s.events.slice(-(maxEvents-1)),event];
   for(const r of s.clients)try{r.write(`data: ${JSON.stringify(event)}\n\n`)}catch{}return true},
  size(){prune();return byToken.size}}}
export const sessionStore=createSessionStore();
const emit=(callSid,o)=>sessionStore.emit(callSid,o);
const hits=new Map();
const rateOk=ip=>{const now=Date.now(),a=(hits.get(ip)||[]).filter(t=>now-t<60000);a.push(now);hits.set(ip,a);if(hits.size>5000)hits.clear();return a.length<=60};
async function sarvam(path,body,timeoutMs=6000){
 const c=new AbortController();const t=setTimeout(()=>c.abort(),timeoutMs);
 try{const r=await fetch('https://api.sarvam.ai'+path,{method:'POST',signal:c.signal,headers:{'content-type':'application/json','api-subscription-key':KEY},body:JSON.stringify(body)});
  if(!r.ok)throw new Error(path+' '+r.status);return await r.json()}finally{clearTimeout(t)}}
async function prism(state){
 const d=await sarvam('/v2/systemone',{model:'sarvam-prism',state,questions:{coercion:{type:'noul',instructions:'Is the caller coercing, threatening or scamming the listener into sharing OTP/PIN/UPI, sending money, or keeping secrets from family? Consider fake bank/police authority, digital-arrest threats, urgency and isolation.'}}},5000);
 const v=d.answers?.coercion?.noul;return typeof v==='number'?v:null}
export const WARNINGS={
 'hi-IN':{name:'Hindi',greeting:'KavachCall chalu hai. Boliye.',bye:'KavachCall band ho gaya.',first:'Savdhaan! Yeh call fraud ho sakti hai. Bank ya police phone par OTP, PIN, UPI ya paise nahi maangte. Call abhi kaatiye. Parivaar ko bataiye. Report ek nau teen shunya.',second:'Yeh doosri warning hai. Line par mat rahiye. Call kaatiye. OTP, PIN ya paise mat dijiye. Cyber fraud report ek nau teen shunya.'},
 'en-IN':{name:'English',greeting:'KavachCall is on. Please speak.',bye:'KavachCall has ended.',first:'Warning! This call may be fraud. Banks and police never ask for OTP, PIN, UPI or money on the phone. Hang up now. Tell your family. Report to one nine three zero.',second:'This is the second warning. Do not stay on the line. Hang up. Do not share OTP, PIN or money. Report cyber fraud to one nine three zero.'},
 'mr-IN':{name:'Marathi',greeting:'KavachCall सुरू आहे. बोला.',bye:'KavachCall बंद झाला आहे.',first:'सावधान! हा कॉल फसवणुकीचा असू शकतो. बँक किंवा पोलीस फोनवर OTP, PIN, UPI किंवा पैसे मागत नाहीत. कॉल लगेच कापा. कुटुंबाला सांगा. एक नऊ तीन शून्य वर तक्रार करा.',second:'ही दुसरी सूचना आहे. लाइनवर राहू नका. कॉल कापा. OTP, PIN किंवा पैसे देऊ नका. सायबर फसवणूक एक नऊ तीन शून्य वर कळवा.'},
 'bn-IN':{name:'Bengali',greeting:'KavachCall চালু আছে। বলুন।',bye:'KavachCall বন্ধ হয়ে গেছে।',first:'সাবধান! এই কলটি প্রতারণা হতে পারে। ব্যাংক বা পুলিশ ফোনে OTP, PIN, UPI বা টাকা চায় না। এখনই কল কেটে দিন। পরিবারকে জানান। এক নয় তিন শূন্য নম্বরে রিপোর্ট করুন।',second:'এটি দ্বিতীয় সতর্কতা। লাইনে থাকবেন না। কল কেটে দিন। OTP, PIN বা টাকা দেবেন না। সাইবার প্রতারণা এক নয় তিন শূন্য নম্বরে জানান।'},
 'ta-IN':{name:'Tamil',greeting:'KavachCall இயங்குகிறது. பேசுங்கள்.',bye:'KavachCall முடிந்தது.',first:'எச்சரிக்கை! இந்த அழைப்பு மோசடியாக இருக்கலாம். வங்கி அல்லது காவல்துறை தொலைபேசியில் OTP, PIN, UPI அல்லது பணம் கேட்காது. உடனே அழைப்பைத் துண்டிக்கவும். குடும்பத்திடம் சொல்லுங்கள். ஒன்று ஒன்பது மூன்று பூஜ்ஜியத்தில் புகார் செய்யுங்கள்.',second:'இது இரண்டாவது எச்சரிக்கை. இணைப்பில் இருக்காதீர்கள். அழைப்பைத் துண்டிக்கவும். OTP, PIN அல்லது பணம் கொடுக்காதீர்கள். இணைய மோசடியை ஒன்று ஒன்பது மூன்று பூஜ்ஜியத்தில் தெரிவிக்கவும்.'},
 'te-IN':{name:'Telugu',greeting:'KavachCall ఆన్‌లో ఉంది. మాట్లాడండి.',bye:'KavachCall ముగిసింది.',first:'జాగ్రత్త! ఈ కాల్ మోసం కావచ్చు. బ్యాంకు లేదా పోలీసులు ఫోన్‌లో OTP, PIN, UPI లేదా డబ్బు అడగరు. వెంటనే కాల్ కట్ చేయండి. కుటుంబానికి చెప్పండి. ఒకటి తొమ్మిది మూడు సున్నాకు రిపోర్ట్ చేయండి.',second:'ఇది రెండవ హెచ్చరిక. లైన్‌లో ఉండకండి. కాల్ కట్ చేయండి. OTP, PIN లేదా డబ్బు ఇవ్వకండి. సైబర్ మోసాన్ని ఒకటి తొమ్మిది మూడు సున్నాకు తెలియజేయండి.'},
 'gu-IN':{name:'Gujarati',greeting:'KavachCall ચાલુ છે. બોલો.',bye:'KavachCall બંધ થઈ ગયો છે.',first:'સાવધાન! આ કૉલ છેતરપિંડી હોઈ શકે છે. બેંક કે પોલીસ ફોન પર OTP, PIN, UPI કે પૈસા માંગતા નથી. કૉલ હમણાં જ કાપો. પરિવારને જણાવો. એક નવ ત્રણ શૂન્ય પર ફરિયાદ કરો.',second:'આ બીજી ચેતવણી છે. લાઇન પર રહેશો નહીં. કૉલ કાપો. OTP, PIN કે પૈસા આપશો નહીં. સાયબર છેતરપિંડી એક નવ ત્રણ શૂન્ય પર જણાવો.'},
 'kn-IN':{name:'Kannada',greeting:'KavachCall ಆನ್ ಆಗಿದೆ. ಮಾತನಾಡಿ.',bye:'KavachCall ಮುಗಿದಿದೆ.',first:'ಎಚ್ಚರಿಕೆ! ಈ ಕರೆ ವಂಚನೆಯಾಗಿರಬಹುದು. ಬ್ಯಾಂಕ್ ಅಥವಾ ಪೊಲೀಸರು ಫೋನ್‌ನಲ್ಲಿ OTP, PIN, UPI ಅಥವಾ ಹಣ ಕೇಳುವುದಿಲ್ಲ. ಕರೆಯನ್ನು ಈಗಲೇ ಕತ್ತರಿಸಿ. ಕುಟುಂಬಕ್ಕೆ ತಿಳಿಸಿ. ಒಂದು ಒಂಬತ್ತು ಮೂರು ಸೊನ್ನೆಗೆ ವರದಿ ಮಾಡಿ.',second:'ಇದು ಎರಡನೇ ಎಚ್ಚರಿಕೆ. ಲೈನ್‌ನಲ್ಲಿ ಇರಬೇಡಿ. ಕರೆಯನ್ನು ಕತ್ತರಿಸಿ. OTP, PIN ಅಥವಾ ಹಣ ನೀಡಬೇಡಿ. ಸೈಬರ್ ವಂಚನೆಯನ್ನು ಒಂದು ಒಂಬತ್ತು ಮೂರು ಸೊನ್ನೆಗೆ ತಿಳಿಸಿ.'},
 'pa-IN':{name:'Punjabi',greeting:'KavachCall ਚਾਲੂ ਹੈ। ਬੋਲੋ।',bye:'KavachCall ਬੰਦ ਹੋ ਗਿਆ ਹੈ।',first:'ਸਾਵਧਾਨ! ਇਹ ਕਾਲ ਧੋਖਾਧੜੀ ਹੋ ਸਕਦੀ ਹੈ। ਬੈਂਕ ਜਾਂ ਪੁਲਿਸ ਫ਼ੋਨ ਉੱਤੇ OTP, PIN, UPI ਜਾਂ ਪੈਸੇ ਨਹੀਂ ਮੰਗਦੇ। ਕਾਲ ਹੁਣੇ ਕੱਟੋ। ਪਰਿਵਾਰ ਨੂੰ ਦੱਸੋ। ਇੱਕ ਨੌਂ ਤਿੰਨ ਜ਼ੀਰੋ ਉੱਤੇ ਰਿਪੋਰਟ ਕਰੋ।',second:'ਇਹ ਦੂਜੀ ਚੇਤਾਵਨੀ ਹੈ। ਲਾਈਨ ਉੱਤੇ ਨਾ ਰਹੋ। ਕਾਲ ਕੱਟੋ। OTP, PIN ਜਾਂ ਪੈਸੇ ਨਾ ਦਿਓ। ਸਾਈਬਰ ਧੋਖਾਧੜੀ ਇੱਕ ਨੌਂ ਤਿੰਨ ਜ਼ੀਰੋ ਉੱਤੇ ਦੱਸੋ।'},
 'ml-IN':{name:'Malayalam',greeting:'KavachCall ഓണാണ്. സംസാരിക്കൂ.',bye:'KavachCall അവസാനിച്ചു.',first:'ശ്രദ്ധിക്കുക! ഈ കോൾ തട്ടിപ്പായിരിക്കാം. ബാങ്കോ പോലീസോ ഫോണിൽ OTP, PIN, UPI അല്ലെങ്കിൽ പണം ചോദിക്കില്ല. കോൾ ഇപ്പോൾ തന്നെ കട്ട് ചെയ്യുക. കുടുംബത്തെ അറിയിക്കുക. ഒന്ന് ഒമ്പത് മൂന്ന് പൂജ്യത്തിൽ റിപ്പോർട്ട് ചെയ്യുക.',second:'ഇത് രണ്ടാമത്തെ മുന്നറിയിപ്പാണ്. ലൈനിൽ തുടരരുത്. കോൾ കട്ട് ചെയ്യുക. OTP, PIN അല്ലെങ്കിൽ പണം നൽകരുത്. സൈബർ തട്ടിപ്പ് ഒന്ന് ഒമ്പത് മൂന്ന് പൂജ്യത്തിൽ അറിയിക്കുക.'},
 'od-IN':{name:'Odia',greeting:'KavachCall ଚାଲୁ ଅଛି। କୁହନ୍ତୁ।',bye:'KavachCall ବନ୍ଦ ହୋଇଗଲା।',first:'ସାବଧାନ! ଏହି କଲ୍ ଠକେଇ ହୋଇପାରେ। ବ୍ୟାଙ୍କ କିମ୍ବା ପୋଲିସ ଫୋନରେ OTP, PIN, UPI କିମ୍ବା ଟଙ୍କା ମାଗନ୍ତି ନାହିଁ। ଏବେ କଲ୍ କାଟନ୍ତୁ। ପରିବାରକୁ ଜଣାନ୍ତୁ। ଏକ ନଅ ତିନି ଶୂନରେ ରିପୋର୍ଟ କରନ୍ତୁ।',second:'ଏହା ଦ୍ୱିତୀୟ ଚେତାବନୀ। ଲାଇନରେ ରୁହନ୍ତୁ ନାହିଁ। କଲ୍ କାଟନ୍ତୁ। OTP, PIN କିମ୍ବା ଟଙ୍କା ଦିଅନ୍ତୁ ନାହିଁ। ସାଇବର ଠକେଇ ଏକ ନଅ ତିନି ଶୂନରେ ଜଣାନ୍ତୁ।'}};
export const WARNING_TEXT=WARNINGS['hi-IN'].first;
export const WARNING_TEXT_2=WARNINGS['hi-IN'].second;
export const normalizeWarningLanguage=v=>Object.hasOwn(WARNINGS,v)?v:'hi-IN';
export const warningModel=lang=>(lang==='ml-IN'||lang==='od-IN')?'bulbul:v3':'bulbul:v4-flash';
const warningCache=new Map(),warningPromises=new Map();
async function warningAudio(lang='hi-IN',second=false){
 lang=normalizeWarningLanguage(lang);const key=lang+(second?':2':':1');
 if(warningCache.has(key))return warningCache.get(key);
 if(!warningPromises.has(key))warningPromises.set(key,(async()=>{
  const d=await sarvam('/text-to-speech',{text:second?WARNINGS[lang].second:WARNINGS[lang].first,target_language_code:lang,model:warningModel(lang)},12000);
  if(!d.audios?.[0])throw new Error('bulbul empty');
  const audio=wavToMulaw8k(Buffer.from(d.audios[0],'base64'));warningCache.set(key,audio);return audio})()
  .catch(e=>{warningPromises.delete(key);throw e}));
 return warningPromises.get(key)}
const callLanguages=new Map();
if(KEY)Promise.all([warningAudio('hi-IN'),warningAudio('hi-IN',true)]).then(()=>console.log('warning cached')).catch(e=>console.log('warning precache failed',e.message));
// Mayura translates the 105B family alert into the language the family chose
// on kavachcall.xyz (its 10 Indian languages + English match WARNINGS exactly).
// English needs no translation; any Mayura failure falls back to the English
// alert, so the alert is never lost because translation hiccuped.
export const mayuraAlertRequest=(text,lang)=>lang==='en-IN'?null:{input:String(text).slice(0,1000),source_language_code:'en-IN',target_language_code:lang,model:'mayura:v1',mode:'modern-colloquial',output_script:'fully-native'};
async function summary105b(transcript,maxRisk,lang='hi-IN'){lang=normalizeWarningLanguage(lang);
 const d=await sarvam('/v1/chat/completions',{model:'sarvam-105b-conversations',messages:[{role:'user',content:`Family alert in English, exactly 2 short lines. Line1: what happened (risk ${maxRisk==null?'unknown':Math.round(maxRisk*100)+'%'}). Line2: what to do (hang up, report to 1930 if money/OTP was shared). No invented facts beyond transcript. Transcript: ${transcript}`}]},10000);
 const english=d.choices?.[0]?.message?.content||'';
 const req=mayuraAlertRequest(english,lang);
 if(!english||!req)return english;
 try{const t=await sarvam('/translate',req,8000);return t.translated_text||english}catch{return english}}
const dashboard=`<!doctype html><html lang="hi"><meta charset="utf-8"><meta name=viewport content="width=device-width,initial-scale=1"><title>KavachCall Live</title>
<style>*{box-sizing:border-box}body{font-family:system-ui,-apple-system;background:#0b141a;color:#e9edef;margin:0;min-height:100vh}
header{background:#1f2c34;padding:14px 18px;display:flex;gap:12px;align-items:center;position:sticky;top:0}
.avatar{width:44px;height:44px;border-radius:50%;background:#00a884;display:grid;place-items:center;font-size:22px}
h1{font-size:18px;margin:0}.sub{color:#8696a0;font-size:13px}main{max-width:640px;margin:auto;padding:16px}
.pill{display:inline-block;padding:4px 12px;border-radius:999px;background:#1f2c34;color:#8696a0;font-size:13px}
.pill.live{background:#005c4b;color:#d9fdd3}.meter{height:14px;background:#1f2c34;border-radius:999px;overflow:hidden;margin:10px 0}
#bar{height:100%;width:0;background:#00a884;transition:width .5s,background .5s}
#risk{font-size:44px;font-weight:800}.card{background:#1f2c34;border-radius:12px;padding:12px 14px;margin:8px 0;line-height:1.45;word-wrap:break-word}
.partial{opacity:.65;font-style:italic}.warn{background:#7a1f1f;border:1px solid #f15c6d;font-weight:700}
.alert{background:#005c4b}.err{background:#3b2f13;color:#ffd279}.meta{color:#8696a0;font-size:12px}
footer{color:#8696a0;font-size:13px;text-align:center;padding:18px;line-height:1.6}</style>
<header><div class=avatar>🛡️</div><div><h1>KavachCall Live</h1><div class=sub>Real call only · Saaras → Prism → Bulbul</div></div></header>
<main><span class=pill id=st>Real call ka intezaar… website par number daalo</span>
<div id=risk>—</div><div class=meter><div id=bar></div></div><div class=meta id=tier>Risk yahan live dikhega</div>
<div id=log aria-live=polite></div></main>
<footer>Real test call: website par apna number daalo, KavachCall +1 912-915-3618 se call karega<br>OTP/PIN kabhi kisi ko mat bataiye · Fraud report: 1930</footer>
<script>const $=id=>document.getElementById(id);let timer=null,t0=null;
function setRisk(r){if(r==null)return;const p=Math.round(r*100);$('risk').textContent=p+'% risk';
$('bar').style.width=p+'%';$('bar').style.background=p>=70?'#f15c6d':p>=45?'#ffb020':'#00a884';
window._peak=Math.max(window._peak||0,p);$('tier').textContent='Peak '+window._peak+'% · '+(p>=70?'HIGH — warning bajegi':p>=45?'MEDIUM — dhyaan dein':'LOW — abhi surakshit lag raha hai')}
const session=new URLSearchParams(location.search).get('session');
if(!session)$('st').textContent='Private live view: start your own test call on kavachcall.xyz';
const es=session?new EventSource('/events?session='+encodeURIComponent(session)):null;
if(es)es.onmessage=e=>{const d=JSON.parse(e.data);
if(d.type==='call-start'){$('log').innerHTML='';$('risk').textContent='—';$('bar').style.width='0'}
if(d.type==='call-start'||d.type==='stream-start'){$('st').textContent='● Live call';$('st').className='pill live';t0=Date.now()}
if(d.type==='call-end'){$('st').textContent='Call ended';$('st').className='pill'}
setRisk(d.risk);
if(['partial','final','transcript','warning','family-alert','error'].includes(d.type)){
const div=document.createElement('div');div.className='card '+(d.type==='warning'?'warn':d.type==='family-alert'?'alert':d.type==='error'?'err':d.type==='partial'?'partial':'');
div.textContent=(d.text||d.alert||d.error||d.type)+(d.risk!=null?' · '+Math.round(d.risk*100)+'%':'');
if(d.type==='partial'){const old=document.querySelector('.partial');if(old)old.remove()}
$('log').prepend(div)}};
if(es)es.onerror=()=>{$('st').textContent='Reconnecting…'};</script></html>`;
const HEADERS={'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer'};
const server=http.createServer((req,res)=>{
 const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
 if(!rateOk(ip)){res.writeHead(429,HEADERS);return res.end('rate limited')}
 const url=new URL(req.url,'http://x');
 if(url.pathname==='/health'){res.writeHead(200,{'content-type':'application/json',...HEADERS});
  return res.end(JSON.stringify({ok:true,service:'kavachcall-live',version:'3.4',warningLanguages:Object.keys(WARNINGS),warningLanguageNames:Object.values(WARNINGS).map(w=>w.name),uptimeSec:Math.round((Date.now()-START)/1000),sarvamKey:!!KEY,twilioValidation:!!TWILIO_TOKEN,warningCached:warningCache.has('hi-IN:1'),warningCachedLanguages:[...warningCache.keys()],outboundCall:!!(TWILIO_SID&&TWILIO_TOKEN)}))}
 if(url.pathname==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8',...HEADERS});return res.end(dashboard)}
 if(url.pathname==='/events'){
  const session=sessionStore.getByToken(url.searchParams.get('session'));
  const corsEvents=new Set(['https://kavachcall.xyz','https://www.kavachcall.xyz','https://kavachcall-beta.vercel.app']).has(req.headers.origin)?{'access-control-allow-origin':req.headers.origin,'vary':'Origin'}:{};
  if(!session){res.writeHead(401,{'content-type':'application/json',...HEADERS,...corsEvents});return res.end(JSON.stringify({error:'valid session required'}))}
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache',connection:'keep-alive',...HEADERS,...corsEvents});
  session.clients.add(res);for(const o of session.events)res.write(`data: ${JSON.stringify(o)}\n\n`);
  const hb=setInterval(()=>{try{res.write(': ping\n\n')}catch{}},25000);
  req.on('close',()=>{clearInterval(hb);session.clients.delete(res)});return}
 const ORIGINS=new Set(['https://kavachcall.xyz','https://www.kavachcall.xyz','https://kavachcall-beta.vercel.app']);
 const cors=ORIGINS.has(req.headers.origin)?{'access-control-allow-origin':req.headers.origin,'access-control-allow-methods':'POST,GET,OPTIONS','access-control-allow-headers':'content-type','vary':'Origin'}:{};
 if(req.method==='OPTIONS'){res.writeHead(204,{...HEADERS,...cors});return res.end()}
 if(url.pathname==='/api/call-me'&&req.method==='POST'){
  let body='',tooBig=false;req.on('data',c=>{body+=c;if(body.length>4096)tooBig=true});
  req.on('end',async()=>{const json=(code,o)=>{res.writeHead(code,{'content-type':'application/json',...HEADERS,...cors});res.end(JSON.stringify(o))};
   if(tooBig)return json(413,{error:'too large'});
   let j;try{j=JSON.parse(body||'{}')}catch{return json(400,{error:'Galat request'})}
   if(j.consent!==true)return json(400,{error:'Pehle consent tick karo — call sirf tumhare number par jayegi.'});
   const to=normalizeIndiaMobile(j.phone);const warningLanguage=normalizeWarningLanguage(j.warningLanguage);
   if(!to)return json(400,{error:'Sahi 10-digit India mobile number daalo.'});
   if(!TWILIO_SID||!TWILIO_TOKEN)return json(503,{error:'Call service abhi taiyaar nahi hai. Thodi der baad try karo.'});
   const g=callGuard(ip,to);if(!g.ok)return json(429,{error:g.error});
   try{
    const form=new URLSearchParams({To:to,From:TWILIO_FROM,Url:`https://${req.headers.host}/twiml`,Method:'POST',StatusCallback:`https://${req.headers.host}/call-status`,StatusCallbackMethod:'POST',TimeLimit:'180'});
    const r=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/Calls.json`,{method:'POST',headers:{authorization:'Basic '+Buffer.from(TWILIO_SID+':'+TWILIO_TOKEN).toString('base64'),'content-type':'application/x-www-form-urlencoded'},body:form});
    const d=await r.json().catch(()=>({}));
    if(!r.ok){console.log('twilio call failed',r.status,d.code||'');return json(502,{error:'Call nahi lag payi. Number check karke phir try karo.'})}
    const session=sessionStore.create(d.sid);callLanguages.set(d.sid,warningLanguage);setTimeout(()=>callLanguages.delete(d.sid),30*60*1000);warningAudio(warningLanguage).catch(e=>console.log('warning precache',warningLanguage,e.message));warningAudio(warningLanguage,true).catch(()=>{});
    if(!session)return json(502,{error:'Call session nahi ban payi. Phir try karo.'});
    emit(d.sid,{type:'call-requested',text:'📞 Real call ja rahi hai '+maskPhone(to)+' par — phone uthao aur scammer jaise bolo.'});
    return json(200,{ok:true,to:maskPhone(to),status:d.status||'queued',session:session.token,warningLanguage})}
   catch(e){console.log('twilio call error',e.message);return json(502,{error:'Call nahi lag payi. Phir try karo.'})}});return}
 if(url.pathname==='/call-status'&&req.method==='POST'){
  let body='';req.on('data',c=>{body+=c;if(body.length>65536)body=body.slice(0,65536)});
  req.on('end',()=>{const params=Object.fromEntries(new URLSearchParams(body));
   if(!validTwilioSignature(`https://${req.headers.host}/call-status`,params,req.headers['x-twilio-signature'],TWILIO_TOKEN)){res.writeHead(403,HEADERS);return res.end('invalid signature')}
   emit(params.CallSid,{type:'call-status',text:'Call status: '+(params.CallStatus||'unknown')});
   res.writeHead(200,HEADERS);res.end('ok')});return}
 if(url.pathname==='/twiml'&&req.method==='POST'){
  let body='',tooBig=false;req.on('data',c=>{body+=c;if(body.length>65536)tooBig=true});
  req.on('end',()=>{if(tooBig){res.writeHead(413,HEADERS);return res.end('too large')}
   const params=Object.fromEntries(new URLSearchParams(body));
   const full=`https://${req.headers.host}/twiml`;
   if(!TWILIO_TOKEN){res.writeHead(503,HEADERS);return res.end('twilio token missing')}if(!validTwilioSignature(full,params,req.headers['x-twilio-signature'],TWILIO_TOKEN)){res.writeHead(403,HEADERS);return res.end('invalid signature')}
   emit(params.CallSid,{type:'call-start',from:params.From?params.From.slice(0,4)+'***'+params.From.slice(-2):'unknown'});
   res.writeHead(200,{'content-type':'text/xml',...HEADERS});res.end(twiml(req.headers.host,callLanguages.get(params.CallSid)||'hi-IN'))});return}
 res.writeHead(404,HEADERS);res.end('not found')});
const wss=new WebSocketServer({noServer:true});
server.on('upgrade',(req,socket,head)=>{try{const u=new URL(req.url,'http://x');
 const ok=mediaAuthOk(u.pathname,u.searchParams);
 console.log('media upgrade',u.pathname.replace(/\/media\/.*/,'/media/<token>'),ok?'ok':'reject');
 if(!ok){socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');socket.destroy();return}
 wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req))}catch(e){console.log('upgrade err',e.message);socket.destroy()}});
wss.on('connection',tw=>{console.log('media connected');
 let streamSid=null,callSid=null,segments=[],full='',maxRisk=null,lastPrismAt=0,prismBusy=false,closed=false,pending=null;
 const state={warnCount:0,lastWarnAt:0,medStreak:0};
 const queue=[];let sar=null,reconnects=0;
 async function score(text,source){
  const now=Date.now();if(prismBusy||now-lastPrismAt<2000){pending={text,source};return}prismBusy=true;lastPrismAt=now;
  try{const longWin=rollingWindow(segments,Date.now(),180000,1800);let risk=await prism(text);
   if(longWin.length>text.length+80){const r2=await prism(longWin);if(r2!=null&&(risk==null||r2>risk))risk=r2}if(risk!=null&&risk>(maxRisk??-1))maxRisk=risk;
   emit(callSid,{type:'risk',risk,tier:tierOf(risk)});
   if(shouldWarn(risk,state)&&streamSid&&tw.readyState===1){
    const lang=callLanguages.get(callSid)||'hi-IN';const a=await warningAudio(lang,state.warnCount>=1);state.warnCount++;state.lastWarnAt=Date.now();
    for(let i=0;i<a.length;i+=1600)tw.send(JSON.stringify({event:'media',streamSid,media:{payload:a.subarray(i,i+1600).toString('base64')}}));
    tw.send(JSON.stringify({event:'mark',streamSid,mark:{name:'warning-played'}}));
    emit(callSid,{type:'warning',risk,text:'⚠️ Bulbul warning played on call in '+WARNINGS[lang].name+': '+WARNINGS[lang].first,warningLanguage:lang})}
  }catch(e){emit(callSid,{type:'error',error:'prism: '+String(e.message||e)})}finally{prismBusy=false;if(pending&&!closed){const p=pending;pending=null;setTimeout(()=>score(p.text,p.source),Math.max(0,2000-(Date.now()-lastPrismAt)))}}}
 function connectSar(){
  if(!KEY){emit(callSid,{type:'error',error:'saaras key missing'});return}
  sar=new WebSocket('wss://api.sarvam.ai/speech-to-text-realtime/ws?language_code=auto&model=saaras:v4&encoding=mulaw&sample_rate=8000&mode=codemix&stream_type=fast',{headers:{'API-SUBSCRIPTION-KEY':KEY}});
  sar.on('open',()=>{reconnects=0;emit(callSid,{type:'saaras-connected'});while(queue.length&&sar.readyState===1)sar.send(queue.shift())});
  sar.on('error',e=>emit(callSid,{type:'error',error:'saaras '+e.message}));
  sar.on('close',()=>{if(!closed&&reconnects<5){reconnects++;emit(callSid,{type:'error',error:'saaras reconnecting'});setTimeout(connectSar,Math.min(500*2**reconnects,5000))}});
  sar.on('message',async m=>{try{const d=JSON.parse(m);const t=(d.transcript||d.text||d.data?.transcript||'').trim();const kind=String(d.event||d.type||'');
   if(!t)return;
   if(kind.includes('partial')){emit(callSid,{type:'partial',text:t});
    const win=rollingWindow([...segments,{text:t,at:Date.now()}]);
    if(hasSignal(win))score(win,'partial');return}
   if(kind.includes('final')||d.is_final){
    if(segments.length&&segments[segments.length-1].text===t)return;
    segments.push({text:t,at:Date.now()});full+=' '+t;emit(callSid,{type:'transcript',text:t});
    await score(rollingWindow(segments),'final')}
  }catch(e){emit(callSid,{type:'error',error:String(e.message||e)})}})}
 connectSar();
 tw.on('message',m=>{try{const d=JSON.parse(m);
  if(d.event==='start'){streamSid=d.start.streamSid;callSid=d.start.callSid||null;emit(callSid,{type:'stream-start'})}
  if(d.event==='media'){const frame=JSON.stringify({event:'audio_input',audio:d.media.payload});
   if(sar&&sar.readyState===1)sar.send(frame);else if(queue.length<250)queue.push(frame)}
  if(d.event==='stop'){closed=true;try{sar&&sar.close()}catch{}}
 }catch{}});
 tw.on('close',async()=>{closed=true;try{sar&&sar.close()}catch{}
  emit(callSid,{type:'call-end',maxRisk});
  if(full.trim()){try{emit(callSid,{type:'family-alert',risk:maxRisk,alert:await summary105b(full.slice(-3000),maxRisk,callLanguages.get(callSid)||'hi-IN')})}
   catch(e){emit(callSid,{type:'error',error:'105b: '+String(e.message||e)})}}
  else emit(callSid,{type:'error',error:'No transcript received on this call — check Saaras/media leg.'})})});
if(process.argv[1]?.endsWith('server.mjs'))server.listen(PORT,()=>console.log('kavachcall-live',PORT));
export {server};
