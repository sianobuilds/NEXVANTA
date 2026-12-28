import Plant from './Plant';
import React,{useState} from 'react';
import FacilityTwin from './FacilityTwin';
import ReactECharts from 'echarts-for-react';

const colors:Record<string,string>={
 '정상':'#16845d','경보':'#cf3838','미수신':'#798693',
 '지연':'#b77c12','오류':'#c1354d'
};
const fmt=(t:number)=>t?new Date(t).toLocaleTimeString('ko-KR',{hour12:false}):'—';

export default function ControlRoom({assets,sources,events,history,selected,setSelected,site,setSite,go}:any){
 const [floor,setFloor]=useState('B1');
 const [labels,setLabels]=useState(true);
 const [explode,setExplode]=useState(false);
 const [top,setTop]=useState(false);
 const [revision,setRevision]=useState(0);
 const [search,setSearch]=useState('');
 const [consoleOpen,setConsoleOpen]=useState(true);
 const [tab,setTab]=useState('전체 이벤트');
 const [view,setView]=useState('공간 모델');

 const sites=[...new Set(assets.map((p:any)=>p.site))] as string[];
 const scoped=assets.filter((p:any)=>site==='전체 시설'||p.site===site);
 const point=assets.find((p:any)=>p.id===selected);
 const alarms=scoped.filter((p:any)=>p.status==='경보');
 const issues=scoped.filter((p:any)=>!['정상','경보'].includes(p.status));

 function selectAsset(p:any){
 setSelected(p.id);
 setFloor(p.floor);
 if(site!=='전체 시설')setSite(p.site);
 }

 const chart={
 animation:false,
 grid:{left:35,right:12,top:12,bottom:26},
 tooltip:{trigger:'axis'},
 xAxis:{type:'category',data:history.map((p:any)=>fmt(p.ts)),axisLabel:{fontSize:9,color:'#81909c'}},
 yAxis:{type:'value',scale:true,axisLabel:{fontSize:10,color:'#81909c'},splitLine:{lineStyle:{color:'#e6ebef'}}},
 series:[{type:'line',data:history.map((p:any)=>p.value),showSymbol:false,lineStyle:{color:'#1674b9',width:2},areaStyle:{color:'#dbeaf5'}}]
 };

 return <div className="bms">
 <div className="bms-title">
 <div><strong>시설 통합관제 워크스테이션</strong><small>Facility Management / Live Operations</small></div>
 <div className="bms-health">
 <span><i style={{background:'#198c66'}}/>정상 {scoped.length-alarms.length-issues.length}</span>
 <span><i style={{background:'#d74b45'}}/>경보 {alarms.length}</span>
 <span><i style={{background:'#c49a43'}}/>통신 이상 {issues.length}</span>
 </div>
 </div>

 <div className="bms-menu">
 {['공간 모델','설비 계통','설비 목록','경보 관리','데이터 원본','장애 검증센터'].map(x=>
 <button key={x} className={view===x?'on':''}
 onClick={()=>['공간 모델','설비 계통'].includes(x)?setView(x):go(x==='설비 목록'?'설비 관리':x)}>{x}</button>)}
 </div>

 <div className="bms-workspace">
 <div className="bms-tree">
 <div className="bms-panel-title">시설 탐색기 <span>EXPLORER</span></div>
 <div className="bms-search"><input placeholder="설비명 또는 포인트 검색" value={search} onChange={e=>setSearch(e.target.value)}/></div>
 <button className="tree-root" onClick={()=>setSite('전체 시설')}>▾ 통합 관리 시설</button>
 {sites.map(s=><div key={s}>
 <button className={'tree-site '+(site===s?'chosen':'')} onClick={()=>setSite(s)}>▾ ▣ {s}</button>
 {(site===s||site==='전체 시설')&&['B1','B2','B3'].map(f=><div key={f}>
 <button className={'tree-floor '+(floor===f&&site===s?'chosen':'')} onClick={()=>{setSite(s);setFloor(f);setExplode(false)}}>▸ {f}층</button>
 {site===s&&floor===f&&assets.filter((p:any)=>p.site===s&&p.floor===f&&[p.name,p.id].join(' ').includes(search)).map((p:any)=>
 <button key={p.id} className={'tree-asset '+(selected===p.id?'chosen':'')} onClick={()=>selectAsset(p)}>
 <i style={{background:colors[p.status]}}/>{p.name}</button>)}
 </div>)}
 </div>)}
 </div>

 <div className="bms-viewport">
 <div className="bms-toolbar">
 <span>{site} / {explode?'전체 층':floor+'층'}</span>
 <div>
 <button className={!top?'on':''} onClick={()=>setTop(false)}>3D</button>
 <button className={top?'on':''} onClick={()=>setTop(true)}>평면</button>
 <button className={explode?'on':''} onClick={()=>setExplode(!explode)}>층 분리</button>
 <button className={labels?'on':''} onClick={()=>setLabels(!labels)}>태그</button>
 <button onClick={()=>setRevision(v=>v+1)}>초기화</button>
 </div>
 </div>

 <div className="bms-model">
 {view==='공간 모델'?<FacilityTwin assets={scoped} floor={floor} selected={selected}
 onSelect={setSelected} labels={labels} explode={explode} top={top} revision={revision}/>:<Plant assets={scoped} onSelect={setSelected}/>}
 <div className="model-badge">시험용 시설 모델 · LIVE TELEMETRY</div>
 </div>

 <div className="bms-model-footer">
 <span>마우스 드래그: 회전 · 휠: 확대 · 우클릭: 이동</span>
 <div>{['B1','B2','B3'].map(f=><button key={f} className={floor===f?'on':''} onClick={()=>{setFloor(f);setExplode(false)}}>{f}</button>)}</div>
 </div>
 </div>

 <div className="bms-inspector">
 <div className="bms-panel-title">설비 속성 <span>INSPECTOR</span></div>
 {point?<div className="inspector-body">
 <div className="asset-type">EQUIPMENT / {point.id}</div>
 <h2>{point.name}</h2>
 <p>{point.site} · {point.floor}층</p>
 <div className="inspector-status" style={{color:colors[point.status]}}>
 <i style={{background:colors[point.status]}}/>{point.status}
 </div>
 <div className="inspector-reading">
 <small>{point.metric} · 현재 측정값</small>
 <strong>{point.value??'—'} <em>{point.unit}</em></strong>
 <small>임계치 {point.limit} {point.unit}</small>
 </div>
 <div className="property-table">
 {[
 ['포인트 ID',point.id],['원본 태그',point.tag],
 ['데이터 원본',point.source],['표준 단위',point.unit],
 ['변환 배율','× '+point.scale],['최근 수신',fmt(point.ts)],
 ['데이터 품질',point.status]
 ].map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}
 </div>
 <h4>실시간 측정 추이</h4>
 <ReactECharts option={chart} style={{height:145}}/>
 <button className="detail-btn" onClick={()=>go('실시간 트렌드')}>상세 트렌드 분석 →</button>
 </div>:<p style={{padding:20}}>설비를 선택하세요.</p>}
 </div>
 </div>

 <div className="bms-console">
 <div className="console-tabs">
 {['전체 이벤트','활성 경보','데이터 이상'].map(x=><button key={x} className={tab===x?'on':''} onClick={()=>{setTab(x);setConsoleOpen(true)}}>{x} {x==='활성 경보'?alarms.length:x==='데이터 이상'?issues.length:''}</button>)}
 <button style={{marginLeft:'auto'}} onClick={()=>setConsoleOpen(!consoleOpen)}>{consoleOpen?'접기 ▾':'펼치기 ▴'}</button>
 </div>
 {consoleOpen&&<div className="console-table">
 <table><thead><tr><th>발생 / 수신 시각</th><th>상태</th><th>원본</th><th>설비 / 이벤트</th><th>내용</th></tr></thead>
 <tbody>
 {tab==='전체 이벤트'?events.slice(0,20).map((e:any)=><tr key={e.id}>
 <td>{fmt(e.ts)}</td><td style={{color:e.level==='WARN'?'#bc741a':'#16845d'}}>{e.level}</td><td>{e.source}</td><td>수집 시스템</td><td>{e.message}</td></tr>):
 (tab==='활성 경보'?alarms:issues).map((p:any)=><tr key={p.id} onClick={()=>selectAsset(p)}>
 <td>{fmt(p.ts)}</td><td style={{color:colors[p.status]}}>{p.status}</td><td>{p.source}</td><td>{p.name}</td><td>{p.status==='경보'?`${p.metric} 임계치 초과 (${p.value} ${p.unit})`:'원본 데이터 상태 확인 필요'}</td></tr>)}
 </tbody></table>
 </div>}
 </div>
 </div>
}
