import assert from 'node:assert';import crypto from 'node:crypto';
import {twiml,mediaAuthOk,mulawEncode,wavToMulaw8k,validTwilioSignature,tierOf,shouldWarn,hasSignal,rollingWindow,WARNING_TEXT,WARNINGS,normalizeWarningLanguage,warningModel,mayuraAlertRequest,normalizeIndiaMobile,makeCallGuard,maskPhone,createSessionStore,sessionStore,server} from './server.mjs';
import fs from 'node:fs';
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};
ok(/wss:\/\/x\.example\/media/.test(twiml('x.example')),'twiml stream');
// Regression 27 Dec: Twilio drops the query string on <Stream url>, so a
// ?t= token 401s the media leg and the call dies after the greeting.
ok(!/Stream url="[^"]*\?/.test(twiml('x.example')),'twiml stream url has no query string');
ok(/\/media\/[0-9a-f]*"/.test(twiml('x.example')),'twiml token in path');
ok(mediaAuthOk('/media/abc123',new URLSearchParams(),'abc123'),'media path token ok');
ok(mediaAuthOk('/media',new URLSearchParams('t=abc123'),'abc123'),'media query token fallback ok');
ok(!mediaAuthOk('/media',new URLSearchParams(),'abc123'),'media no token rejected');
ok(!mediaAuthOk('/media/wrong',new URLSearchParams(),'abc123'),'media wrong token rejected');
assert.equal(mulawEncode(0),0xff);n++;
const wav=Buffer.alloc(44+4410);wav.write('RIFF',0);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(22050,24);wav.write('data',36);wav.writeUInt32LE(4410,40);
ok(Math.abs(wavToMulaw8k(wav).length-800)<5,'wav mulaw');
const url='https://x.example/twiml',params={CallSid:'CA1',From:'+91'},tok='testtoken';
const sig=crypto.createHmac('sha1',tok).update(url+'CallSidCA1From+91').digest('base64');
ok(validTwilioSignature(url,params,sig,tok),'sig ok');
ok(!validTwilioSignature(url,params,'bad',tok),'sig bad');
ok(tierOf(0.9)==='high'&&tierOf(0.5)==='medium'&&tierOf(0.1)==='low','tiers');
let st={warnCount:0,lastWarnAt:0,medStreak:0};
ok(!shouldWarn(0.6,st,1000),'single medium no warn');
ok(shouldWarn(0.6,st,2000),'two medium warn hysteresis');
st={warnCount:0,lastWarnAt:0,medStreak:0};
ok(shouldWarn(0.85,st,1000),'high warns');
st.warnCount=1;st.lastWarnAt=1000;
ok(!shouldWarn(0.9,st,30000),'cooldown 60s');
ok(shouldWarn(0.9,st,70000),'second warn after cooldown');
st.warnCount=2;ok(shouldWarn(0.95,st,200000),'third rearm high');st.warnCount=3;ok(!shouldWarn(0.95,st,300000),'max 3 warnings');
ok(hasSignal('abhi OTP bataiye'),'signal otp');
ok(hasSignal('account band ho jayega'),'signal band');
ok(!hasSignal('kal milte hain dost'),'no false signal');
const now=Date.now();
ok(rollingWindow([{text:'old',at:now-60000},{text:'new line',at:now}],now)==='new line','window age');
ok(WARNING_TEXT.includes('1930')===false&&WARNING_TEXT.includes('OTP'),'warning text');

ok(normalizeIndiaMobile('98765 43210')==='+919876543210','india mobile plain');
ok(normalizeIndiaMobile('+91-9876543210')==='+919876543210','india mobile +91');
ok(normalizeIndiaMobile('09876543210')==='+919876543210','india mobile 0');
ok(normalizeIndiaMobile('919876543210')==='+919876543210','india mobile 91');
ok(normalizeIndiaMobile('0919876543210')==='+919876543210','india mobile 091');
ok(normalizeIndiaMobile('+91 98765 43210')==='+919876543210','india mobile +91 spaced');
ok(normalizeIndiaMobile('9198765432')==='+919198765432','india mobile starting 91 not stripped');
ok(normalizeIndiaMobile('12345')===null,'reject short');
ok(normalizeIndiaMobile('+1 912 915 3618')===null,'reject non-india');
ok(normalizeIndiaMobile('5876543210')===null,'reject bad start digit');
ok(maskPhone('+919876543210')==='+9198***10','mask phone');
const g=makeCallGuard({perIpPerHour:2,perNumberPerDay:2,globalPerDay:3,cooldownMs:1000});
ok(g('1.1.1.1','+919876543210',100000).ok,'guard first ok');
ok(!g('1.1.1.1','+919876543210',100500).ok,'guard cooldown');
ok(g('1.1.1.1','+919876543210',102000).ok,'guard second ok');
ok(!g('1.1.1.1','+918765432109',103000).ok,'guard per-ip cap');
const g2=makeCallGuard({globalPerDay:1});
ok(g2('2.2.2.2','+919876543210',100000).ok&&!g2('3.3.3.3','+918765432109',200000).ok,'guard global cap');
// SSE per-call isolation
const store=createSessionStore({ttlMs:1000,maxEvents:3});
const a=store.create('CA_A',1000),b=store.create('CA_B',1000);
ok(a.token!==b.token&&a.token.length===64,'session tokens unique');
ok(store.getByToken('unknown',1000)===null&&store.getByToken('',1000)===null,'unknown/missing token rejected in store');
ok(store.emit('CA_A',{type:'transcript',text:'only A'},1001),'emit A');
ok(store.emit('CA_B',{type:'transcript',text:'only B'},1002),'emit B');
ok(a.events.length===1&&a.events[0].text==='only A','A buffer isolated');
ok(b.events.length===1&&b.events[0].text==='only B','B buffer isolated, no cross replay');
ok(store.emit('CA_UNBOUND',{type:'transcript',text:'leak'},1003)===false,'unassociated event dropped');
for(let i=0;i<5;i++)store.emit('CA_A',{type:'risk',risk:i},1010+i);
ok(a.events.length===3,'session buffer capped');
ok(store.getByToken(a.token,2001)===null,'session expires');
// HTTP: missing/unknown token 401; two live SSE streams stay isolated.
const s1=sessionStore.create('CA_HTTP_1'),s2=sessionStore.create('CA_HTTP_2');
sessionStore.emit('CA_HTTP_1',{type:'transcript',text:'replay-one'});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
ok((await fetch(base+'/events')).status===401,'events missing token 401');
ok((await fetch(base+'/events?session=unknown')).status===401,'events unknown token 401');
async function readSse(token,ms=350){const c=new AbortController();const r=await fetch(base+'/events?session='+token,{signal:c.signal});
 const reader=r.body.getReader();let txt='';const dec=new TextDecoder();
 const timer=setTimeout(()=>c.abort(),ms);
 try{while(true){const {done,value}=await reader.read();if(done)break;txt+=dec.decode(value)}}catch{}
 clearTimeout(timer);return txt}
const p1=readSse(s1.token),p2=readSse(s2.token);
await new Promise(r=>setTimeout(r,80));
sessionStore.emit('CA_HTTP_1',{type:'transcript',text:'live-one'});
sessionStore.emit('CA_HTTP_2',{type:'transcript',text:'live-two'});
const [t1,t2]=await Promise.all([p1,p2]);
ok(t1.includes('replay-one')&&t1.includes('live-one')&&!t1.includes('live-two'),'SSE session 1 isolated with own replay');
ok(t2.includes('live-two')&&!t2.includes('replay-one')&&!t2.includes('live-one'),'SSE session 2 no cross replay');
await new Promise(r=>server.close(r));
// Frontend: EventSource only inside openEvents(session), prefix-safe input.
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
ok(html.includes('maxlength="16"'),'phone maxlength allows +91');
ok(html.includes("d.startsWith('091')")&&html.includes("d.startsWith('91')")&&html.includes("d.startsWith('0')"),'frontend strips 091/91/0');
ok((html.match(/new EventSource/g)||[]).length===1&&html.includes('openEvents(d.session)'),'frontend opens SSE only after session token');
ok(Object.keys(WARNINGS).length===11,'11 warning languages');
for(const [code,w] of Object.entries(WARNINGS)){ok(w.first.includes('OTP')&&w.second.includes('OTP')&&w.greeting.length>5,'warning text '+code)}
ok(normalizeWarningLanguage('ta-IN')==='ta-IN'&&normalizeWarningLanguage('xx')==='hi-IN','warning language validation');
ok(warningModel('ml-IN')==='bulbul:v3'&&warningModel('od-IN')==='bulbul:v3'&&warningModel('mr-IN')==='bulbul:v4-flash','bulbul model per language');
ok(twiml('x.example','ta-IN').includes('language="ta-IN"'),'twiml tamil greeting');
ok(html.includes('id="warningLanguage"')&&html.includes('value="mr-IN"')&&html.includes('value="od-IN"')&&html.includes('warningLanguage:$'), 'frontend warning language selector sent');
// Mayura family-alert translation (29 Dec): English skips translation, every
// other warning language gets a mayura:v1 request in native script, and the
// 1,000-char Mayura input limit is respected.
ok(mayuraAlertRequest('Hang up now.','en-IN')===null,'mayura skipped for English alert');
for(const code of Object.keys(WARNINGS).filter(c=>c!=='en-IN')){const r=mayuraAlertRequest('Hang up now. Report to 1930.',code);ok(r.model==='mayura:v1'&&r.target_language_code===code&&r.output_script==='fully-native','mayura request '+code)}
ok(mayuraAlertRequest('x'.repeat(1500),'hi-IN').input.length===1000,'mayura input capped at 1000 chars');
console.log(`live tests ${n}/${n}`);
