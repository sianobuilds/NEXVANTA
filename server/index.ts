import fastifyStatic from '@fastify/static';
import { resolve } from 'node:path';
import { registerOperations } from './modules/operations';
import Fastify from 'fastify';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';

mkdirSync('data', { recursive: true });

const app = Fastify({ logger: false });
const upstream = Fastify({ logger: false });
const db = new Database('data/nexvanta.db');
const raw = new Database('data/source-a.db');

db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS samples (
 point TEXT, ts INTEGER, value REAL,
 PRIMARY KEY(point, ts)
);
CREATE TABLE IF NOT EXISTS events (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 ts INTEGER, source TEXT, message TEXT, level TEXT
);
CREATE TABLE IF NOT EXISTS acknowledgements (
 point TEXT PRIMARY KEY, ts INTEGER
);
`);
raw.exec(`CREATE TABLE IF NOT EXISTS telemetry (
 tag TEXT PRIMARY KEY, reading REAL, ts INTEGER
)`);
const reader = new Database('data/source-a.db', { readonly: true });

const types = [
 ['공조기','온도','°C',24,30],
 ['급수펌프','압력','bar',3.5,5],
 ['배전반','전력','kW',48,65],
 ['환기팬','풍량','m³/h',850,1100],
 ['냉동기','냉수온도','°C',7,12],
 ['조명설비','전력','kW',12,18],
 ['환경센서','CO₂','ppm',650,1000],
 ['배수펌프','수위','cm',35,55]
] as const;

const sites = ['중앙 지하상가','시민문화센터','공공청사',
 '도시교통센터','복합체육시설','서부 지하상가'];

const points = Array.from({length:128},(_,i)=>{
 const t=types[i%8];
 return {
 id:'PT-'+String(i+1).padStart(4,'0'),
 tag:'TAG_'+String(i+1).padStart(4,'0'),
 name:t[0]+'-'+String(i+1).padStart(3,'0'),
 metric:t[1],unit:t[2],base:t[3],limit:t[4],
 site:sites[i%6],floor:'B'+(Math.floor(i/6)%3+1),
 source:i%2===0?'DB-A':'API-B',
 scale:i%2===0?0.1:1
 };
});

type Mode = 'normal'|'offline'|'delay'|'error';
const sources = [
 {id:'DB-A',name:'시설관리 DB',protocol:'SQLite / Read only',
 mode:'normal' as Mode,status:'미수신',count:0,last:0,latency:0,busy:false},
 {id:'API-B',name:'설비 제조사 API',protocol:'HTTP / JSON',
 mode:'normal' as Mode,status:'미수신',count:0,last:0,latency:0,busy:false}
];

function event(source:string,message:string,level='INFO'){
 db.prepare('INSERT INTO events(ts,source,message,level) VALUES(?,?,?,?)')
 .run(Date.now(),source,message,level);
}

function reading(p:typeof points[number]){
 return +(p.base*(0.92+Math.random()*0.16)*(Number(p.id.slice(-4))%19===0?1.65:1)).toFixed(2);
}

function generate(source:string){
 return points.filter(p=>p.source===source).map(p=>({
 tag:p.tag,reading:reading(p)/p.scale,ts:Date.now()
 }));
}

upstream.get('/telemetry',async(_,reply)=>{
 const s=sources[1];
 if(s.mode==='offline')return reply.code(503).send({error:'unavailable'});
 if(s.mode==='delay')await new Promise(r=>setTimeout(r,3000));
 if(s.mode==='error')return [{tag:'INVALID',reading:'NaN',ts:Date.now()}];
 return generate('API-B');
});

const insert=db.prepare('INSERT OR IGNORE INTO samples VALUES(?,?,?)');
const ingest=db.transaction((rows:any[],source:string)=>{
 if(!Array.isArray(rows)||!rows.length)throw Error('Empty payload');
 const normalized=rows.map(row=>{
 const p=points.find(x=>x.tag===row.tag&&x.source===source);
 if(!p||typeof row.reading!=='number'||!Number.isFinite(row.reading)
 ||!Number.isFinite(row.ts)||row.ts>Date.now()+5000)
 throw Error('Invalid telemetry');
 return {id:p.id,ts:row.ts,value:+(row.reading*p.scale).toFixed(2)};
 });
 let count=0;
 for(const r of normalized)count+=insert.run(r.id,r.ts,r.value).changes;
 return count;
});

async function collect(s:typeof sources[number]){
 if(s.busy)return;
 s.busy=true;
 const started=Date.now();
 const previous=s.status;
 try{
 let rows:any[];
 if(s.id==='DB-A'){
 if(s.mode==='offline')throw Error('offline');
 if(s.mode==='delay'){
 await new Promise(r=>setTimeout(r,1600));
 throw Error('timeout');
 }
 if(s.mode==='error')throw Error('invalid');
 const write=raw.prepare('INSERT OR REPLACE INTO telemetry VALUES(?,?,?)');
 raw.transaction(()=>{
 for(const r of generate(s.id))write.run(r.tag,r.reading,r.ts);
 })();
 rows=reader.prepare('SELECT * FROM telemetry').all();
 }else{
 const response=await fetch('http://127.0.0.1:8081/telemetry',{
 signal:AbortSignal.timeout(1500)
 });
 if(!response.ok)throw Error('offline');
 rows=await response.json() as any[];
 }
 s.count+=ingest(rows,s.id);
 s.last=Date.now();
 s.status='정상';
 }catch(e:any){
 s.status=e.name==='TimeoutError'||e.message==='timeout'?'지연':
 e.message==='offline'?'미수신':'오류';
 }finally{
 s.latency=Date.now()-started;
 s.busy=false;
 if(previous!==s.status)
 event(s.id,previous+' → '+s.status,s.status==='정상'?'INFO':'WARN');
 }
}

const latest=db.prepare('SELECT value,ts FROM samples WHERE point=? ORDER BY ts DESC LIMIT 1');
function snapshot(){
 const assets=points.map(p=>{
 const r=latest.get(p.id) as any;
 const s=sources.find(x=>x.id===p.source)!;
 const status=s.status!=='정상'?s.status:
 !r?'미수신':Date.now()-r.ts>10000?'지연':
 r.value>p.limit?'경보':'정상';
 return {...p,value:status==='정상'||status==='경보'?r?.value??null:null,
 lastValue:r?.value??null,ts:r?.ts??null,status,
 acknowledged:!!db.prepare('SELECT 1 FROM acknowledgements WHERE point=?').get(p.id)};
 });
 return {assets,sources,events:db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 100').all(),
 total:db.prepare('SELECT COUNT(*) AS n FROM samples').get(),
 time:Date.now()};
}

app.get('/api/state',()=>snapshot());
app.get('/api/health',()=>({ok:true,service:'NEXVANTA'}));
app.get('/api/history/:id',(req)=>{
 const {id}=req.params as {id:string};
 return (db.prepare('SELECT ts,value FROM samples WHERE point=? ORDER BY ts DESC LIMIT 100')
 .all(id) as any[]).reverse();
});
app.post('/api/source/:id',(req,reply)=>{
 const {id}=req.params as {id:string};
 const {mode}=req.body as {mode:Mode};
 const s=sources.find(x=>x.id===id);
 if(!s||!['normal','offline','delay','error'].includes(mode))
 return reply.code(400).send({error:'Invalid request'});
 s.mode=mode;
 event(id,'시험 모드 변경: '+mode);
 return {ok:true};
});
app.post('/api/ack/:id',(req,reply)=>{
 const {id}=req.params as {id:string};
 if(!points.some(p=>p.id===id))return reply.code(404).send();
 db.prepare('INSERT OR REPLACE INTO acknowledgements VALUES(?,?)').run(id,Date.now());
 event(id,'운영자 경보 확인');
 return {ok:true};
});


registerOperations(app,db,{
 points,sources,snapshot
});

await upstream.listen({port:8081,host:'127.0.0.1'});
// NEXVANTA_PRODUCTION_STATIC
if (process.env.NODE_ENV === 'production') {
 await app.register(fastifyStatic, {
   root: resolve('dist'),
   prefix: '/'
 });
 app.setNotFoundHandler((req, reply) => {
   if (req.url.startsWith('/api/')) {
     return reply.code(404).send({error:'Not found'});
   }
   return reply.sendFile('index.html');
 });
}

await app.listen({
 port: Number(process.env.PORT || 8080),
 host: '0.0.0.0'
});
for(const s of sources){
 void collect(s);
 setInterval(()=>void collect(s),2500);
}
console.log('NEXVANTA telemetry engine online');
