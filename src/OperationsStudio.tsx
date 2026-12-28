import React,{useEffect,useState} from 'react';

const dt=(v:any)=>v?new Date(v).toLocaleString('ko-KR'):'—';

const menu=[
 ['sources','원본 연결 설정'],
 ['mappings','데이터 매핑 스튜디오'],
 ['alarms','경보 발생·복구 이력'],
 ['audit','운영 감사 로그'],
 ['tests','자동 통합 검증'],
 ['health','서버 상태 모니터링'],
 ['users','사용자·권한 관리'],
 ['backups','데이터 백업']
];

export default function OperationsStudio(){
 const [token,setToken]=useState(sessionStorage.getItem('nexa-token')||'');
 const [role,setRole]=useState(sessionStorage.getItem('nexa-role')||'');
 const [username,setUsername]=useState('admin');
 const [password,setPassword]=useState('Nexa2027!');
 const [tab,setTab]=useState('sources');
 const [rows,setRows]=useState<any[]>([]);
 const [health,setHealth]=useState<any>(null);
 const [edit,setEdit]=useState<any>(null);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [search,setSearch]=useState('');

 async function api(path:string,body?:any){
  const response=await fetch('/api/ops/'+path,{
   method:body===undefined?'GET':'POST',
   headers:{
    'Content-Type':'application/json',
    Authorization:'Bearer '+token
   },
   ...(body===undefined?{}:{body:JSON.stringify(body)})
  });
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'요청 실패');
  return data;
 }

 async function login(){
  try{
   const data=await api('login',{username,password});
   sessionStorage.setItem('nexa-token',data.token);
   sessionStorage.setItem('nexa-role',data.role);
   setToken(data.token);
   setRole(data.role);
   setMessage('');
  }catch(e:any){setMessage(e.message)}
 }

 async function load(){
  if(!token)return;
  try{
   const data=await api(tab);
   if(tab==='health')setHealth(data);
   else setRows(Array.isArray(data)?data:[]);
  }catch(e:any){setMessage(e.message)}
 }

 useEffect(()=>{
  setRows([]);setEdit(null);setMessage('');setSearch('');
  load();
 },[tab,token]);

 useEffect(()=>{
  if(!token||!['health','alarms'].includes(tab))return;
  const t=setInterval(load,3000);
  return()=>clearInterval(t);
 },[tab,token]);

 async function run(path:string,body:any={}){
  setBusy(true);setMessage('');
  try{
   const result=await api(path,body);
   setMessage(result.message||'요청이 완료되었습니다.');
   await load();
   return result;
  }catch(e:any){setMessage(e.message)}
  finally{setBusy(false)}
 }

 const visible=rows.filter(r=>
  JSON.stringify(r).toLowerCase().includes(search.toLowerCase())
 );

 function table(columns:[string,string][],actions?:(r:any)=>any){
  return <div className="ops-table"><table>
   <thead><tr>{columns.map(([k,label])=><th key={k}>{label}</th>)}
   {actions&&<th>관리</th>}</tr></thead>
   <tbody>{visible.map((r,i)=><tr key={r.id||r.point_id||i}>
    {columns.map(([k])=><td key={k}>
     {k.endsWith('_at')||k==='ts'?dt(r[k]):
      k==='passed'?<span className={r[k]?'ops-pass':'ops-fail'}>{r[k]?'PASS':'FAIL'}</span>:
      String(r[k]??'—')}
    </td>)}
    {actions&&<td>{actions(r)}</td>}
   </tr>)}</tbody>
  </table>{visible.length===0&&<div className="ops-empty">조회된 데이터가 없습니다.</div>}</div>
 }

 if(!token)return <div className="ops-login">
  <div className="ops-login-mark">N</div>
  <h2>운영 관리 워크스테이션</h2>
  <p>관리 기능에 접근하려면 로그인하세요.</p>
  <label>사용자 계정<input value={username} onChange={e=>setUsername(e.target.value)}/></label>
  <label>비밀번호<input type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
  <button className="ops-primary" onClick={login}>로그인</button>
  <small>시험 계정: admin / operator / viewer</small>
  <small>공통 시험 비밀번호: Nexa2027!</small>
  {message&&<p>{message}</p>}
 </div>;

 return <div className="ops-studio">
  <div className="ops-header">
   <div><strong>운영 관리 워크스테이션</strong><small>ENGINEERING & SYSTEM ADMINISTRATION</small></div>
   <div>{role.toUpperCase()} <button onClick={async()=>{
    try{await api('logout',{})}catch{}
    sessionStorage.removeItem('nexa-token');
    sessionStorage.removeItem('nexa-role');
    setToken('');
   }}>로그아웃</button></div>
  </div>
  <div className="ops-layout">
   <div className="ops-nav">
    {menu.filter(([k])=>role==='admin'||!['users','backups'].includes(k))
    .filter(([k])=>role!=='viewer'||k!=='audit')
    .map(([k,label])=><button key={k}
     className={tab===k?'on':''}
     onClick={()=>setTab(k)}>{label}</button>)}
   </div>
   <div className="ops-content">
    <div className="ops-toolbar">
     <h3>{menu.find(x=>x[0]===tab)?.[1]}</h3>
     <input placeholder="데이터 검색" value={search} onChange={e=>setSearch(e.target.value)}/>
     <button onClick={load}>새로고침</button>
    </div>
    {message&&<div className="ops-message">{message}</div>}

    {tab==='sources'&&<>
     <div className="ops-notice">원본 연결 설정 레지스트리 · 저장된 설정의 수집 엔진 적용은 별도 단계입니다.</div>
     {role==='admin'&&<button className="ops-primary" onClick={()=>setEdit({
      id:'',name:'',protocol:'HTTP',endpoint:'',
      interval_ms:2500,timeout_ms:1500,enabled:1
     })}>+ 원본 등록</button>}
     {table([
      ['id','원본 ID'],['name','원본명'],['protocol','연결 방식'],
      ['endpoint','연결 주소'],['interval_ms','수집 주기(ms)'],
      ['timeout_ms','타임아웃(ms)']
     ],role==='admin'?r=><button onClick={()=>setEdit({...r})}>설정</button>:undefined)}
    </>}

    {tab==='mappings'&&<>
     <div className="ops-pipeline">
      <div>원본 태그<small>RAW SOURCE</small></div><span>→</span>
      <div>배율 · 오프셋<small>TRANSFORMATION</small></div><span>→</span>
      <div>표준 포인트<small>CANONICAL POINT</small></div>
     </div>
     {table([
      ['point_id','표준 ID'],['source_id','원본'],
      ['raw_tag','원본 태그'],['equipment','설비'],
      ['unit','단위'],['scale','배율'],['offset','오프셋']
     ],role==='admin'?r=><button onClick={()=>setEdit({...r})}>편집</button>:undefined)}
    </>}

    {tab==='alarms'&&table([
     ['id','번호'],['equipment','설비'],['site','시설'],
     ['opened_at','발생 시각'],['peak','최대값'],
     ['status','상태'],['acknowledged_by','확인자'],
     ['recovered_at','복구 시각'],['note','조치 기록']
    ],role!=='viewer'?r=><button disabled={!!r.acknowledged_at}
     onClick={()=>{
      const note=window.prompt('경보 확인 및 조치 기록','상태 확인');
      if(note!==null)run('alarms/'+r.id+'/ack',{note});
     }}>확인</button>:undefined)}

    {tab==='audit'&&table([
     ['ts','발생 시각'],['actor','사용자'],
     ['action','작업'],['detail','상세 내용']
    ])}

    {tab==='tests'&&<>
     <div className="ops-notice">시험용 DB/API 원본에 실제 장애를 주입합니다. 약 1분 소요되며 운영 환경에서는 실행하지 마세요.</div>
     {role==='admin'&&<button className="ops-primary" disabled={busy}
      onClick={()=>run('tests/run')}>{busy?'통합 시험 진행 중…':'자동 통합 시험 실행'}</button>}
     <div className="ops-test-summary">
      <div>저장된 시험 결과<strong>{rows.length}</strong></div>
      <div>통과<strong className="ops-pass">{rows.filter(r=>r.passed).length}</strong></div>
      <div>실패<strong className="ops-fail">{rows.filter(r=>!r.passed).length}</strong></div>
     </div>
     {table([
      ['ts','시험 시각'],['name','검증 항목'],
      ['passed','결과'],['duration','소요 시간(ms)'],['detail','검증 근거']
     ])}
    </>}

    {tab==='health'&&health&&<>
     <div className="ops-test-summary">
      <div>가동 시간<strong>{health.uptime}s</strong></div>
      <div>메모리 사용량<strong>{health.memory} MB</strong></div>
      <div>시계열 저장<strong>{health.records?.n?.toLocaleString()}</strong></div>
     </div>
     <h4>데이터베이스 무결성</h4>
     <pre>{JSON.stringify(health.database,null,2)}</pre>
     <h4>수집 어댑터 상태</h4>
     {health.sources.map((s:any)=><div className="ops-health-row" key={s.id}>
      <b>{s.id}</b><span>{s.status}</span>
      <span>{s.count}건 수집</span><span>{s.latency}ms</span>
     </div>)}
    </>}

    {tab==='users'&&table([
     ['username','계정'],['name','사용자'],['role','접근 권한']
    ])}

    {tab==='backups'&&<>
     <div className="ops-notice">SQLite 온라인 백업 API를 사용하여 일관된 데이터베이스 복사본을 생성합니다. 복구는 서버 중지 후 별도 절차로 수행합니다.</div>
     <button className="ops-primary" disabled={busy} onClick={()=>run('backup')}>데이터베이스 백업 생성</button>
     {table([['file','백업 파일'],['size','파일 크기(bytes)']])}
    </>}

    {edit&&<div className="ops-overlay">
     <div className="ops-dialog">
      <h3>{tab==='sources'?'원본 연결 설정':'포인트 매핑 편집'}</h3>
      {(tab==='sources'?[
       ['id','원본 ID'],['name','원본명'],['endpoint','연결 주소'],
       ['interval_ms','수집 주기(ms)'],['timeout_ms','타임아웃(ms)']
      ]:[
       ['point_id','표준 포인트'],['raw_tag','원본 태그'],
       ['unit','표준 단위'],['scale','변환 배율'],['offset','오프셋']
      ]).map(([k,label])=><label key={k}>{label}
       <input value={edit[k]??''} disabled={k==='point_id'}
        onChange={e=>setEdit({...edit,[k]:e.target.value})}/>
      </label>)}
      {tab==='sources'&&<label>연결 방식
       <select value={edit.protocol} onChange={e=>setEdit({...edit,protocol:e.target.value})}>
        <option>SQLite</option><option>HTTP</option><option>CSV</option>
       </select>
      </label>}
      {tab==='mappings'&&<div className="ops-notice">
       원본값 100 변환 예시: {100*Number(edit.scale)+Number(edit.offset)} {edit.unit}
      </div>}
      <div className="ops-dialog-actions">
       <button onClick={()=>setEdit(null)}>취소</button>
       <button className="ops-primary" disabled={busy} onClick={async()=>{
        const result=await run(tab,edit);
        if(result?.ok)setEdit(null);
       }}>설정 저장</button>
      </div>
     </div>
    </div>}
   </div>
  </div>
 </div>;
}
