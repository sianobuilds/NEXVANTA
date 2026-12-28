import Database from 'better-sqlite3';
import type { FastifyInstance } from 'fastify';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

type Role = 'admin' | 'operator' | 'viewer';

export function registerOperations(
 app: FastifyInstance,
 db: Database.Database,
 context: {
  points: any[];
  sources: any[];
  snapshot: () => any;
 }
) {
 const {points,sources,snapshot}=context;

 db.exec(`
 CREATE TABLE IF NOT EXISTS ops_users (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL,
  name TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS ops_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  protocol TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  interval_ms INTEGER NOT NULL,
  timeout_ms INTEGER NOT NULL,
  enabled INTEGER DEFAULT 1
 );
 CREATE TABLE IF NOT EXISTS ops_mappings (
  point_id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  raw_tag TEXT NOT NULL,
  site TEXT NOT NULL,
  floor TEXT NOT NULL,
  equipment TEXT NOT NULL,
  metric TEXT NOT NULL,
  unit TEXT NOT NULL,
  scale REAL NOT NULL,
  offset REAL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  UNIQUE(source_id,raw_tag)
 );
 CREATE TABLE IF NOT EXISTS ops_alarms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  point_id TEXT NOT NULL,
  equipment TEXT NOT NULL,
  site TEXT NOT NULL,
  opened_at INTEGER NOT NULL,
  recovered_at INTEGER,
  acknowledged_at INTEGER,
  acknowledged_by TEXT,
  note TEXT DEFAULT '',
  peak REAL,
  status TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS ops_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT
 );
 CREATE TABLE IF NOT EXISTS ops_tests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  name TEXT NOT NULL,
  passed INTEGER NOT NULL,
  duration INTEGER NOT NULL,
  detail TEXT
 );
 `);

 function hash(password:string,salt=randomBytes(16).toString('hex')){
  return salt+':'+scryptSync(password,salt,64).toString('hex');
 }

 function verify(password:string,stored:string){
  const [salt,key]=stored.split(':');
  return timingSafeEqual(
   Buffer.from(key,'hex'),
   scryptSync(password,salt,64)
  );
 }

 const seedUser=db.prepare(`
 INSERT OR IGNORE INTO ops_users(username,password,role,name)
 VALUES(?,?,?,?)
 `);

 // Public demo credentials only.
 seedUser.run('admin',hash('Nexa2027!'),'admin','시스템 관리자');
 seedUser.run('operator',hash('Nexa2027!'),'operator','관제 운영자');
 seedUser.run('viewer',hash('Nexa2027!'),'viewer','조회 담당자');

 const seedSource=db.prepare(`
 INSERT OR IGNORE INTO ops_sources
 (id,name,protocol,endpoint,interval_ms,timeout_ms)
 VALUES(?,?,?,?,?,?)
 `);

 seedSource.run('DB-A','시설관리 DB','SQLite',
 'data/source-a.db',2500,1500);
 seedSource.run('API-B','설비 제조사 API','HTTP',
 'http://127.0.0.1:8081/telemetry',2500,1500);

 const seedMapping=db.prepare(`
 INSERT OR IGNORE INTO ops_mappings
 (point_id,source_id,raw_tag,site,floor,equipment,
 metric,unit,scale,offset,updated_at)
 VALUES(?,?,?,?,?,?,?,?,?,?,?)
 `);

 for(const p of points){
  seedMapping.run(
   p.id,p.source,p.tag,p.site,p.floor,p.name,
   p.metric,p.unit,p.scale,0,Date.now()
  );
 }

 const sessions=new Map<string,{
  username:string;role:Role;name:string;expires:number
 }>();

 function audit(actor:string,action:string,detail:string){
  db.prepare(`
  INSERT INTO ops_audit(ts,actor,action,detail)
  VALUES(?,?,?,?)
  `).run(Date.now(),actor,action,detail);
 }

 function authorize(req:any,reply:any,roles:Role[]){
  const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
  const session=sessions.get(token);
  if(!session||session.expires<Date.now()){
   reply.code(401).send({error:'로그인이 필요합니다.'});
   return null;
  }
  if(!roles.includes(session.role)){
   reply.code(403).send({error:'접근 권한이 없습니다.'});
   return null;
  }
  return session;
 }

 const all:Role[]=['admin','operator','viewer'];

 app.post('/api/ops/login',(req:any,reply)=>{
  const {username,password}=req.body||{};
  const user=db.prepare(`
  SELECT * FROM ops_users WHERE username=?
  `).get(String(username||'')) as any;

  if(!user||!verify(String(password||''),user.password)){
   return reply.code(401).send({error:'계정 정보를 확인하세요.'});
  }

  const token=randomBytes(32).toString('hex');
  const session={
   username:user.username,
   role:user.role as Role,
   name:user.name,
   expires:Date.now()+8*60*60*1000
  };
  sessions.set(token,session);
  audit(user.username,'LOGIN','운영 관리 로그인');
  return {token,...session};
 });

 app.post('/api/ops/logout',(req:any)=>{
  sessions.delete(String(req.headers.authorization||'').replace(/^Bearer /,''));
  return {ok:true};
 });

 app.get('/api/ops/sources',(req,reply)=>{
  if(!authorize(req,reply,all))return;
  return db.prepare('SELECT * FROM ops_sources').all();
 });

 app.post('/api/ops/sources',(req:any,reply)=>{
  const u=authorize(req,reply,['admin']);
  if(!u)return;
  const s=req.body||{};

  if(!['SQLite','HTTP','CSV'].includes(s.protocol)
   ||!s.id||!s.name||!s.endpoint
   ||!Number.isFinite(Number(s.interval_ms))
   ||Number(s.interval_ms)<1000
   ||!Number.isFinite(Number(s.timeout_ms))
   ||Number(s.timeout_ms)<100){
   return reply.code(400).send({error:'원본 설정값을 확인하세요.'});
  }

  db.prepare(`
  INSERT INTO ops_sources
  (id,name,protocol,endpoint,interval_ms,timeout_ms,enabled)
  VALUES(?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET
  name=excluded.name,protocol=excluded.protocol,
  endpoint=excluded.endpoint,
  interval_ms=excluded.interval_ms,
  timeout_ms=excluded.timeout_ms,
  enabled=excluded.enabled
  `).run(
   s.id,s.name,s.protocol,s.endpoint,
   Number(s.interval_ms),Number(s.timeout_ms),s.enabled?1:0
  );

  audit(u.username,'SOURCE_CONFIG',s.id+' 설정 저장');
  return {ok:true,applied:false,message:'설정 저장 완료. 수집 어댑터 적용은 별도 단계입니다.'};
 });

 app.get('/api/ops/mappings',(req,reply)=>{
  if(!authorize(req,reply,all))return;
  return db.prepare(`
  SELECT * FROM ops_mappings ORDER BY point_id
  `).all();
 });

 app.post('/api/ops/mappings',(req:any,reply)=>{
  const u=authorize(req,reply,['admin']);
  if(!u)return;
  const m=req.body||{};

  if(!m.point_id||!m.raw_tag||!m.unit
   ||!Number.isFinite(Number(m.scale))
   ||Number(m.scale)===0
   ||!Number.isFinite(Number(m.offset))){
   return reply.code(400).send({error:'매핑값을 확인하세요.'});
  }

  try{
   const result=db.prepare(`
   UPDATE ops_mappings SET
   raw_tag=?,unit=?,scale=?,offset=?,updated_at=?
   WHERE point_id=?
   `).run(
    m.raw_tag,m.unit,Number(m.scale),
    Number(m.offset),Date.now(),m.point_id
   );

   if(!result.changes)return reply.code(404).send({error:'포인트 없음'});
   audit(u.username,'MAPPING_UPDATE',m.point_id);
   return {ok:true,applied:false};
  }catch{
   return reply.code(409).send({error:'원본 태그 충돌'});
  }
 });

 // Persistent alarm lifecycle.
 function evaluateAlarms(){
  const state=snapshot();
  for(const p of state.assets){
   const current=db.prepare(`
   SELECT * FROM ops_alarms
   WHERE point_id=? AND recovered_at IS NULL
   ORDER BY id DESC LIMIT 1
   `).get(p.id) as any;

   if(p.status==='경보'){
    if(!current){
     db.prepare(`
     INSERT INTO ops_alarms
     (point_id,equipment,site,opened_at,peak,status)
     VALUES(?,?,?,?,?,?)
     `).run(p.id,p.name,p.site,Date.now(),p.value,'발생');
    }else{
     db.prepare(`
     UPDATE ops_alarms SET peak=MAX(peak,?) WHERE id=?
     `).run(p.value,current.id);
    }
   }else if(p.status==='정상'&&current){
    db.prepare(`
    UPDATE ops_alarms SET recovered_at=?,status='복구'
    WHERE id=?
    `).run(Date.now(),current.id);
   }
   // Missing or invalid data must never close an alarm.
  }
 }

 setInterval(()=>{
  try{evaluateAlarms()}catch(e){console.error(e)}
 },2500);

 app.get('/api/ops/alarms',(req,reply)=>{
  if(!authorize(req,reply,all))return;
  return db.prepare(`
  SELECT * FROM ops_alarms ORDER BY id DESC LIMIT 500
  `).all();
 });

 app.post('/api/ops/alarms/:id/ack',(req:any,reply)=>{
  const u=authorize(req,reply,['admin','operator']);
  if(!u)return;

  const result=db.prepare(`
  UPDATE ops_alarms SET
  acknowledged_at=?,acknowledged_by=?,
  note=?,status=CASE
   WHEN recovered_at IS NULL THEN '확인'
   ELSE '복구' END
  WHERE id=? AND acknowledged_at IS NULL
  `).run(Date.now(),u.username,String(req.body?.note||''),req.params.id);

  if(!result.changes)return reply.code(409).send({error:'이미 확인되었거나 없는 경보'});
  audit(u.username,'ALARM_ACK',String(req.params.id));
  return {ok:true};
 });

 app.get('/api/ops/audit',(req,reply)=>{
  if(!authorize(req,reply,['admin','operator']))return;
  return db.prepare(`
  SELECT * FROM ops_audit ORDER BY id DESC LIMIT 500
  `).all();
 });

 app.get('/api/ops/users',(req,reply)=>{
  if(!authorize(req,reply,['admin']))return;
  return db.prepare(`
  SELECT id,username,role,name FROM ops_users
  `).all();
 });

 app.get('/api/ops/history',(req:any,reply)=>{
  if(!authorize(req,reply,all))return;
  const q=req.query;
  const from=Number(q.from)||Date.now()-86400000;
  const to=Number(q.to)||Date.now();

  return db.prepare(`
  SELECT ts,value FROM samples
  WHERE point=? AND ts BETWEEN ? AND ?
  ORDER BY ts DESC LIMIT 5000
  `).all(String(q.point||''),from,to).reverse();
 });

 app.get('/api/ops/health',(req,reply)=>{
  if(!authorize(req,reply,all))return;
  return {
   uptime:Math.round(process.uptime()),
   memory:Math.round(process.memoryUsage().rss/1024/1024),
   node:process.version,
   records:db.prepare('SELECT COUNT(*) AS n FROM samples').get(),
   database:db.pragma('quick_check'),
   sources:sources.map(s=>({
    id:s.id,status:s.status,count:s.count,latency:s.latency
   }))
  };
 });

 mkdirSync('data/backups',{recursive:true});

 app.post('/api/ops/backup',async(req,reply)=>{
  const u=authorize(req,reply,['admin']);
  if(!u)return;
  const file='nexvanta-'+Date.now()+'.db';
  await db.backup(join('data/backups',file));
  audit(u.username,'BACKUP',file);
  return {ok:true,file};
 });

 app.get('/api/ops/backups',(req,reply)=>{
  if(!authorize(req,reply,['admin']))return;
  return readdirSync('data/backups')
   .filter(x=>x.endsWith('.db'))
   .map(file=>({
    file,size:statSync(join('data/backups',file)).size
   }));
 });

 app.get('/api/ops/tests',(req,reply)=>{
  if(!authorize(req,reply,all))return;
  return db.prepare(`
  SELECT * FROM ops_tests ORDER BY id DESC LIMIT 100
  `).all();
 });

 let testing=false;

 app.post('/api/ops/tests/run',async(req,reply)=>{
  const u=authorize(req,reply,['admin']);
  if(!u)return;
  if(testing)return reply.code(409).send({error:'시험 진행 중'});

  testing=true;
  const results:any[]=[];
  const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));

  async function test(name:string,fn:()=>any){
   const started=Date.now();
   let passed=false,detail='';
   try{
    const result=await fn();
    passed=Boolean(result.passed);
    detail=String(result.detail);
   }catch(e:any){detail=e.message}
   const row={name,passed,duration:Date.now()-started,detail};
   results.push(row);
   db.prepare(`
   INSERT INTO ops_tests(ts,name,passed,duration,detail)
   VALUES(?,?,?,?,?)
   `).run(Date.now(),name,passed?1:0,row.duration,detail);
  }

  const original=sources.map(s=>s.mode);

  try{
   sources.forEach(s=>s.mode='normal');
   await wait(6000);

   await test('DB 원본 정상 수집',()=>({
    passed:sources[0].status==='정상'&&sources[0].count>0,
    detail:'누적 수집 '+sources[0].count+'건'
   }));

   await test('HTTP 원본 정상 수집',()=>({
    passed:sources[1].status==='정상'&&sources[1].count>0,
    detail:'누적 수집 '+sources[1].count+'건'
   }));

   await test('DB 원본 장애 격리',async()=>{
    const before=sources[1].count;
    sources[0].mode='offline';
    await wait(6500);
    return {
     passed:sources[0].status==='미수신'
      &&sources[1].count>before,
     detail:'API 수집 증가 '+(sources[1].count-before)+'건'
    };
   });

   await test('결측값 보호',()=>{
    const affected=snapshot().assets.filter((p:any)=>p.source==='DB-A');
    return {
     passed:affected.length>0&&affected.every((p:any)=>
      p.value===null&&p.status!=='정상'),
     detail:affected.length+'개 포인트 검사'
    };
   });

   await test('DB 원본 복구',async()=>{
    sources[0].mode='normal';
    const before=sources[0].count;
    await wait(6500);
    return {
     passed:sources[0].status==='정상'&&sources[0].count>before,
     detail:'복구 후 '+(sources[0].count-before)+'건 수집'
    };
   });

   await test('HTTP 지연 감지',async()=>{
    sources[1].mode='delay';
    await wait(6500);
    return {
     passed:sources[1].status==='지연',
     detail:'상태 '+sources[1].status
    };
   });

   await test('HTTP 오류 감지',async()=>{
    sources[1].mode='error';
    await wait(6500);
    return {
     passed:sources[1].status==='오류',
     detail:'상태 '+sources[1].status
    };
   });

   await test('HTTP 복구',async()=>{
    sources[1].mode='normal';
    const before=sources[1].count;
    await wait(6500);
    return {
     passed:sources[1].status==='정상'&&sources[1].count>before,
     detail:'복구 후 '+(sources[1].count-before)+'건 수집'
    };
   });

   await test('시계열 중복 검사',()=>{
    const row=db.prepare(`
    SELECT COUNT(*) AS n FROM (
     SELECT point,ts FROM samples
     GROUP BY point,ts HAVING COUNT(*)>1
    )
    `).get() as any;
    return {passed:row.n===0,detail:'중복 그룹 '+row.n+'건'};
   });

   await test('DB 무결성 검사',()=>{
    const check=db.pragma('quick_check',{simple:true});
    return {passed:check==='ok',detail:String(check)};
   });

   audit(u.username,'INTEGRATION_TEST',
    results.filter(r=>r.passed).length+'/'+results.length+' 통과');

   return results;
  }finally{
   sources.forEach((s,i)=>s.mode=original[i]);
   testing=false;
  }
 });
}
