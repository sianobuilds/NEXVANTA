import OperationsStudio from './OperationsStudio';
import './operations.css';
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import ReactECharts from 'echarts-for-react';
import {
 Activity,LayoutDashboard,Building2,Layers,Database,
 Network,Bell,ChartNoAxesCombined,ShieldCheck,Settings,
 Radio,Clock,Server,CheckCircle2,AlertTriangle,Search,
 ChevronRight,Power,FileText,Box,Menu
} from 'lucide-react';
import './style.css';
import ControlRoom from './ControlRoom';
import './professional.css';

const menus=[
 ['통합관제센터',LayoutDashboard],
 ['공간 관제',Building2],
 ['설비 관리',Layers],
 ['실시간 트렌드',ChartNoAxesCombined],
 ['경보 관리',Bell],
 ['데이터 원본',Database],
 ['항목 매핑',Network],
 ['데이터 품질',ShieldCheck],
 ['장애 검증센터',Activity],
 ['시스템 아키텍처',Server],
 ['운영 이력',Clock],
 ['운영 인수',FileText],
 ['운영 관리',Settings]
] as const;

const colors:any={'정상':'#36e4b1','경보':'#ff637d',
 '미수신':'#8b9bb4','지연':'#f6bd60','오류':'#ff637d'};
const time=(t:number)=>t?new Date(t).toLocaleTimeString('ko-KR',{hour12:false}):'—';

function Status({value}:any){
 return <span className="status" style={{color:colors[value]||'#7faaff'}}>
 <i style={{background:colors[value]||'#7faaff'}}/>{value}</span>;
}

function Panel({title,sub,children,extra}:any){
 return <section className="panel"><header><div><h3>{title}</h3>
 {sub&&<small>{sub}</small>}</div>{extra}</header>{children}</section>;
}

function Floor({assets,onSelect,floor}:any){
 const list=assets.filter((p:any)=>p.floor===floor).slice(0,12);
 return <div className="floor">
 <svg viewBox="0 0 800 380">
 <defs>
 <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
 <path d="M24 0H0V24" fill="none" stroke="#193149" strokeWidth=".7"/>
 </pattern>
 <linearGradient id="room"><stop stopColor="#17364c"/><stop offset="1" stopColor="#102335"/></linearGradient>
 </defs>
 <rect width="800" height="380" fill="url(#grid)"/>
 <g transform="translate(90,35) skewX(-12)">
 <rect width="640" height="300" rx="8" fill="#10293b" stroke="#315c78" strokeWidth="2"/>
 <rect x="8" y="137" width="624" height="30" fill="#1a4054"/>
 <text x="320" y="156" textAnchor="middle" fill="#6eacc5" fontSize="10">CENTRAL CORRIDOR · 공용 통로</text>
 {list.map((p:any,i:number)=>{
 const x=15+(i%6)*104,y=i<6?14:180;
 const c=colors[p.status];
 return <g key={p.id} onClick={()=>onSelect(p.id)} style={{cursor:'pointer'}}>
 <rect x={x} y={y} width="96" height="105" rx="4" fill="url(#room)" stroke={c} strokeOpacity=".7"/>
 <rect x={x+29} y={y+18} width="38" height="29" rx="3" fill="#1b5268" stroke={c}/>
 <path d={`M${x+35} ${y+27}h26m-26 7h26m-26 7h26`} stroke={c} opacity=".6"/>
 <circle cx={x+82} cy={y+12} r="4" fill={c}/>
 <text x={x+48} y={y+65} fill="#c2d8e9" textAnchor="middle" fontSize="11">{p.name}</text>
 <text x={x+48} y={y+83} fill={c} textAnchor="middle" fontSize="12">{p.value??'—'} {p.unit}</text>
 </g>;
 })}
 </g>
 </svg>
 <div className="floorlegend">{Object.keys(colors).map(x=><Status key={x} value={x}/>)}</div>
 </div>;
}

function App(){
 const [page,setPage]=useState('통합관제센터');
 const [state,setState]=useState<any>({assets:[],sources:[],events:[],total:{n:0}});
 const [selected,setSelected]=useState('PT-0001');
 const [history,setHistory]=useState<any[]>([]);
 const [floor,setFloor]=useState('B1');
 const [query,setQuery]=useState('');
 const [site,setSite]=useState('전체 시설');
 const [online,setOnline]=useState(false);
 const [error,setError]=useState('');
 const [collapsed,setCollapsed]=useState(false);

 useEffect(()=>{
 let active=true;
 async function load(){
 try{
 const r=await fetch('/api/state');
 if(!r.ok)throw Error();
 const data=await r.json();
 if(active){setState(data);setOnline(true);}
 }catch{if(active)setOnline(false);}
 }
 load();const t=setInterval(load,2000);
 return()=>{active=false;clearInterval(t)};
 },[]);

 useEffect(()=>{
 let active=true;
 async function load(){
 try{
 const r=await fetch('/api/history/'+selected);
 const data=await r.json();
 if(active)setHistory(data);
 }catch{}
 }
 load();const t=setInterval(load,2500);
 return()=>{active=false;clearInterval(t)};
 },[selected]);

 async function action(url:string,body:any){
 try{
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok)throw Error();
 setError('');
 }catch{setError('요청 실패: 서버 연결을 확인하세요.')}
 }

 const assets=state.assets.filter((p:any)=>site==='전체 시설'||p.site===site);
 const alarm=assets.filter((p:any)=>p.status==='경보');
 const abnormal=assets.filter((p:any)=>!['정상','경보'].includes(p.status));
 const point=state.assets.find((p:any)=>p.id===selected);
 const filtered=assets.filter((p:any)=>
 [p.name,p.id,p.site,p.status,p.tag].join(' ').includes(query));
 const counts=Object.keys(colors).map(name=>({name,value:assets.filter((p:any)=>p.status===name).length,itemStyle:{color:colors[name]}}));
 const line={
 animation:false,backgroundColor:'transparent',
 grid:{left:45,right:20,top:25,bottom:35},
 tooltip:{trigger:'axis'},
 xAxis:{type:'category',data:history.map(x=>time(x.ts)),axisLabel:{color:'#718ba5'},axisLine:{lineStyle:{color:'#25425b'}}},
 yAxis:{type:'value',scale:true,axisLabel:{color:'#718ba5'},splitLine:{lineStyle:{color:'#20364b'}}},
 series:[{type:'line',data:history.map(x=>x.value),smooth:true,showSymbol:false,
 lineStyle:{color:'#37d9ed',width:2},areaStyle:{color:{type:'linear',x:0,y:0,x2:0,y2:1,colorStops:[{offset:0,color:'#26c5df55'},{offset:1,color:'#26c5df00'}]}}}]
 };
 const donut={tooltip:{trigger:'item'},series:[{type:'pie',radius:['70%','88%'],label:{show:false},data:counts}],graphic:[{type:'text',left:'center',top:'40%',style:{text:String(assets.length),fill:'#edf8ff',fontSize:32,fontWeight:700}},{type:'text',left:'center',top:'58%',style:{text:'전체 설비',fill:'#7c9bb4',fontSize:12}}]};
 const selectPoint=(id:string)=>{setSelected(id);setPage('실시간 트렌드')};

 function assetTable(rows:any[],mapping=false){
 return <div className="tablewrap"><table><thead><tr>
 <th>설비 / 포인트</th><th>시설 · 공간</th><th>원본</th>
 {mapping?<><th>원본 태그</th><th>배율</th><th>표준 단위</th></>:<><th>현재 측정값</th><th>상태</th><th>수신 시각</th></>}
 </tr></thead><tbody>{rows.map(p=><tr key={p.id} onClick={()=>selectPoint(p.id)}>
 <td><b>{p.name}</b><small>{p.id}</small></td><td>{p.site} · {p.floor}</td><td>{p.source}</td>
 {mapping?<><td>{p.tag}</td><td>× {p.scale}</td><td>{p.unit}</td></>:<><td className="mono">{p.value===null?'—':p.value+' '+p.unit}</td><td><Status value={p.status}/></td><td>{time(p.ts)}</td></>}
 </tr>)}</tbody></table></div>;
 }

 function sourceCards(controls=false){
 return <div className="two">{state.sources.map((s:any)=><Panel key={s.id} title={s.name} sub={s.protocol} extra={<Status value={s.status}/>}>
 <div className="sourcegrid">
 <div><small>누적 수집</small><strong>{s.count.toLocaleString()}</strong></div>
 <div><small>응답 시간</small><strong>{s.latency} ms</strong></div>
 <div><small>최근 정상 수신</small><strong>{time(s.last)}</strong></div>
 </div>
 {controls&&<div className="actions">{[['normal','정상 복구'],['offline','연결 단절'],['delay','응답 지연'],['error','오류 주입']].map(([m,label])=><button key={m} className={s.mode===m?'active':''} onClick={()=>action('/api/source/'+s.id,{mode:m})}>{label}</button>)}</div>}
 </Panel>)}</div>;
 }

 function logs(){
 return <div className="tablewrap"><table><thead><tr><th>발생 시각</th><th>원본</th><th>등급</th><th>이벤트</th></tr></thead>
 <tbody>{state.events.map((e:any)=><tr key={e.id}><td>{time(e.ts)}</td><td>{e.source}</td><td style={{color:e.level==='WARN'?'#ffbd66':'#36e4b1'}}>{e.level}</td><td>{e.message}</td></tr>)}</tbody></table></div>;
 }

 return <div className={'shell '+(collapsed?'collapsed':'')}>
 <aside>
 <div className="brand"><div className="logo"><Box size={26}/></div><div><b>NEXVANTA</b><small>FACILITY INTELLIGENCE</small></div></div>
 <div className="navlabel">OPERATIONS PLATFORM</div>
 <nav>{menus.map(([name,Icon])=><button key={name} className={page===name?'selected':''} onClick={()=>{setPage(name);setQuery('')}}><Icon size={18}/><span>{name}</span>{page===name&&<ChevronRight size={14}/>}</button>)}</nav>
 <div className="sidebarfoot"><Radio size={18}/><div>관제 운영 시스템<small>DEMO ENVIRONMENT · v1.0</small></div></div>
 </aside>
 <main>
 <div className="topbar"><button onClick={()=>setCollapsed(!collapsed)}><Menu size={20}/></button><span>운영 플랫폼 / {page}</span><div className="grow"/><Status value={online?'정상':'미수신'}/><span className="mono">{time(state.time)}</span><div className="avatar">OP</div></div>
 <div className="content">
 <div className="heading"><div><div className="eyebrow">NEXVANTA / CONTROL OPERATIONS</div><h1>{page}</h1><p>공공시설 이기종 데이터 통합 운영 플랫폼</p></div>
 <select value={site} onChange={e=>setSite(e.target.value)}>{['전체 시설',...new Set(state.assets.map((p:any)=>p.site))].map((s:any)=><option key={s}>{s}</option>)}</select></div>
 {!online&&<div className="notice">수집 서버 연결 대기 중 · 표시 데이터는 실시간 상태가 아닙니다.</div>}
 {error&&<div className="notice">{error}</div>}


 {page==='통합관제센터'&&
 <ControlRoom
 assets={state.assets}
 sources={state.sources}
 events={state.events}
 history={history}
 selected={selected}
 setSelected={setSelected}
 site={site}
 setSite={setSite}
 go={setPage}
 />}
 
 {page==='공간 관제'&&<Panel title="공간별 설비 배치" sub="경량 평면 관제 · 설비 선택 시 측정 이력 조회" extra={<select value={floor} onChange={e=>setFloor(e.target.value)}>{['B1','B2','B3'].map(f=><option key={f}>{f}</option>)}</select>}><Floor assets={assets} floor={floor} onSelect={selectPoint}/>{assetTable(assets.filter((p:any)=>p.floor===floor))}</Panel>}

 {['설비 관리','항목 매핑','데이터 품질'].includes(page)&&<Panel title={page} sub="통합 포인트 레지스트리" extra={<div className="search"><Search size={16}/><input placeholder="설비, 태그, 상태 검색" value={query} onChange={e=>setQuery(e.target.value)}/></div>}>{assetTable(page==='데이터 품질'?filtered.filter((p:any)=>!['정상','경보'].includes(p.status)):filtered,page==='항목 매핑')}</Panel>}

 {page==='실시간 트렌드'&&<Panel title="포인트 시계열 분석" sub="저장된 실제 시험 수집 데이터" extra={<select value={selected} onChange={e=>setSelected(e.target.value)}>{state.assets.map((p:any)=><option key={p.id} value={p.id}>{p.name} · {p.metric}</option>)}</select>}>
 <div className="metric"><strong>{point?.value??'—'} {point?.unit}</strong><Status value={point?.status}/></div>
 <ReactECharts option={line} style={{height:420}}/>{assetTable(point?[point]:[])}</Panel>}

 {page==='경보 관리'&&<Panel title="활성 경보 목록" sub="설비별 임계치 초과 및 운영자 확인">
 <div className="tablewrap"><table><thead><tr><th>설비</th><th>현재값</th><th>임계치</th><th>상태</th><th>조치</th></tr></thead><tbody>{alarm.map(p=><tr key={p.id}><td>{p.name}</td><td>{p.value} {p.unit}</td><td>{p.limit}</td><td><Status value="경보"/></td><td><button disabled={p.acknowledged} onClick={()=>action('/api/ack/'+p.id,{})}>{p.acknowledged?'확인 완료':'경보 확인'}</button></td></tr>)}</tbody></table></div></Panel>}

 {page==='데이터 원본'&&<>{sourceCards()}<Panel title="수집 이벤트">{logs()}</Panel></>}

 {page==='장애 검증센터'&&<>
 <div className="notice">FAULT INJECTION LAB · 원본별 장애를 발생시키고 다른 원본의 누적 수집량을 확인하세요.</div>
 {sourceCards(true)}
 <Panel title="장애 격리 검증" sub="독립 수집 루프 · 결측값 보호"><div className="two">{state.sources.map((s:any)=><div className="testresult" key={s.id}><Radio color={colors[s.status]}/><b>{s.id}</b><Status value={s.status}/><span>{s.count.toLocaleString()}건 수집</span></div>)}</div></Panel>
 <Panel title="장애 및 복구 이벤트">{logs()}</Panel></>}

 {page==='시스템 아키텍처'&&<Panel title="데이터 통합 아키텍처" sub="독립 어댑터 · 정규화 · 저장 · 운영">
 <div className="architecture"><div className="two"><div>SQLite 읽기 전용 DB</div><div>HTTP JSON API</div></div><span>↓</span><div className="two"><div>독립 수집 어댑터 A</div><div>독립 수집 어댑터 B</div></div><span>↓</span><div>데이터 정규화 · 태그 매핑 · 품질 검증</div><span>↓</span><div>SQLite WAL · 시계열 저장 · 중복 제거</div><span>↓</span><div>Fastify API · 상태 판정</div><span>↓</span><div>React 통합관제센터</div></div></Panel>}

 {page==='운영 관리'&&<OperationsStudio/>}
 {page==='운영 이력'&&<Panel title="시스템 이벤트 로그">{logs()}</Panel>}
 {page==='운영 인수'&&<Panel title="1차 통합 검수 항목" sub="시험용 원본 기준 · 실제 현장 검수 별도">
 {['SQLite 읽기 전용 연결','HTTP API 수집','단위 및 배율 정규화','원본별 장애 격리','미수신·지연·오류 구분','중복 저장 방지','최신값 조회','실제 현장 연동 및 권한 검증','백업·복구 및 운영 교육'].map((x,i)=><div className="checkrow" key={x}><span>{String(i+1).padStart(2,'0')} · {x}</span><span>{i<7?'데모 검증 대상':'본사업 검증 대상'}</span></div>)}
 </Panel>}
 <footer>NEXVANTA · 시설 통합관제 기술 검증 데모 · 시험용 데이터 환경</footer>
 </div></main></div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
