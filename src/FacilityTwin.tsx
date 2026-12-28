import React,{useRef,useState,useMemo} from 'react';
import {Canvas,useFrame} from '@react-three/fiber';
import {OrbitControls,Html,ContactShadows,Edges} from '@react-three/drei';
import * as THREE from 'three';

const palette:Record<string,string>={
 '정상':'#299c77','경보':'#e34d49',
 '지연':'#d79a25','오류':'#c83955','미수신':'#85939e'
};

function Solid({position=[0,0,0],size=[1,1,1],color='#b7c5cc',metal=0.2,edge=false}:any){
 return <mesh position={position} castShadow receiveShadow>
 <boxGeometry args={size}/>
 <meshStandardMaterial color={color} metalness={metal} roughness={0.55}/>
 {edge&&<Edges color="#8798a3" threshold={20}/>}
 </mesh>
}

function Pipe({points,color='#488da9',radius=.085}:any){
 const geometry=useMemo(()=>{
 const path=new THREE.CatmullRomCurve3(points.map((p:any)=>new THREE.Vector3(...p)),false,'centripetal');
 return new THREE.TubeGeometry(path,64,radius,10,false);
 },[points]);
 return <mesh geometry={geometry} castShadow>
 <meshStandardMaterial color={color} metalness={.4} roughness={.4}/>
 </mesh>
}

function Fan({position=[0,0,0],running=true}:any){
 const rotor=useRef<THREE.Group>(null);
 useFrame((_,dt)=>{if(rotor.current&&running)rotor.current.rotation.z+=dt*3});
 return <group position={position}>
 <mesh><torusGeometry args={[.31,.055,10,32]}/><meshStandardMaterial color="#596b77" metalness={.5}/></mesh>
 <group ref={rotor}>
 {Array.from({length:6},(_,i)=><group key={i} rotation={[0,0,i*Math.PI/3]}>
 <Solid position={[0,.14,0]} size={[.09,.27,.045]} color="#687c89"/>
 </group>)}
 <mesh><sphereGeometry args={[.085,12,12]}/><meshStandardMaterial color="#354b58"/></mesh>
 </group>
 </group>
}

function Equipment({asset,position,selected,onSelect,labels}:any){
 const [hover,setHover]=useState(false);
 const color=palette[asset.status]||'#85939e';
 const running=asset.status==='정상'||asset.status==='경보';
 const type=asset.name.split('-')[0];

 return <group position={position}
 onClick={e=>{e.stopPropagation();onSelect(asset.id)}}
 onPointerOver={e=>{e.stopPropagation();setHover(true)}}
 onPointerOut={()=>setHover(false)}>

 <Solid position={[0,.06,0]} size={[1.65,.12,1.15]} color="#a7b2ba"/>

 {['공조기','냉동기','환기팬'].includes(type)?<>
 <Solid position={[0,.49,0]} size={[1.48,.82,.92]} color="#d3dce1" edge/>
 <Solid position={[-.49,.49,.48]} size={[.42,.69,.035]} color="#91a3af"/>
 <Fan position={[.25,.49,.49]} running={running}/>
 {Array.from({length:7},(_,i)=><Solid key={i} position={[-.49,.24+i*.075,.51]} size={[.33,.025,.03]} color="#536b7b"/>)}
 <Solid position={[.45,.95,0]} size={[.4,.15,.5]} color="#829ba9"/>
 <Pipe points={[[.45,.95,0],[.45,1.2,0],[.45,1.2,-.75]]}/>
 </>:['급수펌프','배수펌프'].includes(type)?<>
 <mesh position={[0,.46,0]} rotation={[0,0,Math.PI/2]} castShadow>
 <cylinderGeometry args={[.34,.34,1,24]}/>
 <meshStandardMaterial color="#568aab" metalness={.5}/>
 </mesh>
 {Array.from({length:6},(_,i)=><mesh key={i} position={[-.4+i*.14,.46,0]} rotation={[0,0,Math.PI/2]}>
 <cylinderGeometry args={[.37,.37,.045,24]}/><meshStandardMaterial color="#396b8b"/>
 </mesh>)}
 <Pipe color="#489d92" radius={.13} points={[[.48,.46,0],[.8,.46,0],[.8,1,0],[.8,1,-.6]]}/>
 <Pipe color="#487da6" radius={.13} points={[[-.5,.46,0],[-.75,.46,0],[-.75,.46,-.8]]}/>
 </>:type==='배전반'?<>
 <Solid position={[0,.85,0]} size={[1.15,1.55,.65]} color="#c3cdd4" edge/>
 <Solid position={[0,1.15,.34]} size={[.65,.36,.035]} color="#344c59"/>
 {Array.from({length:3},(_,i)=><Solid key={i} position={[-.28+i*.28,.75,.35]} size={[.12,.12,.04]} color={i===0?color:'#73848e'}/>)}
 <Solid position={[.43,.7,.36]} size={[.045,.28,.04]} color="#53616a"/>
 </>:<>
 <Solid position={[0,.38,0]} size={[.7,.6,.65]} color="#e0e7eb" edge/>
 <Solid position={[0,.48,.34]} size={[.45,.25,.04]} color="#435e6b"/>
 <Solid position={[0,.74,0]} size={[.18,.13,.18]} color={color}/>
 </>}

 <mesh position={[0,.025,0]} rotation={[-Math.PI/2,0,0]}>
 <ringGeometry args={[.82,.89,48]}/>
 <meshBasicMaterial color={selected||hover?'#1676c8':color} transparent opacity={selected||hover?1:.6}/>
 </mesh>

 <mesh position={[.65,1.15,.38]}>
 <sphereGeometry args={[.09,16,16]}/>
 <meshStandardMaterial color={color} emissive={color} emissiveIntensity={.5}/>
 </mesh>

 {(labels||selected||hover)&&<Html position={[0,1.85,0]} center distanceFactor={16} style={{pointerEvents:'none'}}>
 <div className={'twin-label '+(selected?'chosen':'')}>
 <span style={{background:color}}/>
 <b>{asset.name}</b>
 <small>{asset.value==null?'미수신 / 확인 필요':asset.value+' '+asset.unit}</small>
 </div>
 </Html>}
 </group>
}

function Level({floor,assets,y,selected,onSelect,labels}:any){
 return <group position={[0,y,0]}>
 <Solid position={[0,-.18,0]} size={[24,.36,15]} color="#c4cdd4" edge/>
 <Solid position={[0,.025,0]} size={[23.6,.05,14.6]} color="#edf0f2"/>

 {Array.from({length:9},(_,i)=><Solid key={'tile'+i} position={[-10.4+i*2.6,.06,0]} size={[2.55,.025,3.3]} color={i%2?'#dce3e7':'#e6ebee'}/>)}

 {[-7.3,7.3].map(z=><Solid key={z} position={[0,.7,z]} size={[24,1.4,.18]} color="#d5dde3"/>)}
 {[-11.9,11.9].map(x=><Solid key={x} position={[x,.7,0]} size={[.18,1.4,15]} color="#d5dde3"/>)}

 {[-6,0,6].map(x=><group key={x}>
 <Solid position={[x,.7,-4.6]} size={[.16,1.4,5.3]} color="#d4dce2"/>
 <Solid position={[x,.7,4.6]} size={[.16,1.4,5.3]} color="#d4dce2"/>
 </group>)}

 {[-4.8,4.8].map(z=><group key={z}>
 <Pipe color="#4a91b4" radius={.12} points={[[-11,2.15,z],[-5,2.15,z],[0,2.15,z],[5,2.15,z],[11,2.15,z]]}/>
 <Pipe color="#5aab9a" radius={.095} points={[[-11,2.15,z+.4],[-5,2.15,z+.4],[0,2.15,z+.4],[5,2.15,z+.4],[11,2.15,z+.4]]}/>
 {[-9,-3,3,9].map(x=><group key={x}>
 <Solid position={[x,1.85,z-.5]} size={[.42,.38,1.6]} color="#aebec9"/>
 <Pipe color="#4a91b4" points={[[x,2.15,z],[x,2.15,z*.55],[x,1.1,z*.55]]}/>
 </group>)}
 </group>)}

 {[-9,-3,3,9].map(x=><group key={x}>
 <Solid position={[x,1.35,-1.9]} size={[.32,2.7,.32]} color="#b7c4cd"/>
 <Solid position={[x,1.35,1.9]} size={[.32,2.7,.32]} color="#b7c4cd"/>
 </group>)}

 {assets.slice(0,24).map((asset:any,i:number)=>{
 const row=Math.floor(i/12);
 const col=i%12;
 return <Equipment key={asset.id} asset={asset}
 position={[-10.6+col*1.92,.08,row===0?-3.1:3.1]}
 selected={asset.id===selected} onSelect={onSelect} labels={labels}/>;
 })}

 <Html position={[-12.5,.4,0]} center>
 <div className="level-label">{floor}F</div>
 </Html>
 <Html position={[0,.1,0]} rotation={[-Math.PI/2,0,0]} transform>
 <div style={{fontSize:22,color:'#8496a4',letterSpacing:4,whiteSpace:'nowrap'}}>CENTRAL CONCOURSE</div>
 </Html>
 </group>
}

export default function FacilityTwin({assets,floor,selected,onSelect,labels=true,explode=false,top=false,revision=0}:any){
 const levels=explode?['B3','B2','B1']:[floor];
 return <Canvas key={`${top}-${explode}-${revision}`} shadows
 camera={{position:top?[0,35,.01]:[25,22,27],fov:42}}
 gl={{antialias:true}} dpr={[1,1.5]}>
 <color attach="background" args={['#e8edf1']}/>
 <ambientLight intensity={1.9}/>
 <directionalLight position={[12,24,15]} intensity={2.4} castShadow
 shadow-mapSize-width={2048} shadow-mapSize-height={2048}
 shadow-camera-left={-25} shadow-camera-right={25}
 shadow-camera-top={25} shadow-camera-bottom={-25}/>
 <directionalLight position={[-10,10,-15]} intensity={.8}/>

 {levels.map((f:string,i:number)=><Level key={f}
 floor={f} y={explode?i*4.5:0}
 assets={assets.filter((p:any)=>p.floor===f)}
 selected={selected} onSelect={onSelect} labels={labels&&!explode}/>)}

 <gridHelper args={[100,100,'#c5d0d9','#d6dfe6']} position={[0,-.39,0]}/>
 <ContactShadows position={[0,-.38,0]} opacity={.25} scale={40} blur={2.5} far={10}/>
 <OrbitControls makeDefault enableDamping dampingFactor={.08}
 minDistance={9} maxDistance={75}
 maxPolarAngle={Math.PI/2.05} target={[0,explode?4:0,0]}/>
 </Canvas>
}
