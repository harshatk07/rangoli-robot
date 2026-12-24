// Pure geometry in millimetres. Simulation only; no hardware command authority.
export const FT=304.8, MIN_SIDE=2*FT, MAX_POINTS=12000;
export const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function validatePaths(paths){
 if(!Array.isArray(paths)||!paths.length) throw Error('No drawable strokes found.');
 let count=0;
 for(const p of paths){if(!Array.isArray(p)||p.length<2)throw Error('Invalid stroke.');for(const v of p){if(!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite)||v.some(n=>Math.abs(n)>1e8))throw Error('Invalid coordinate.');count++;}}
 if(count>MAX_POINTS)throw Error('Pattern has too many points. Reduce image resolution or SVG complexity.');
 return paths;
}
export function bounds(paths){let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;for(const p of paths)for(const [x,y] of p){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}return {l,t,r,b,w:r-l,h:b-t};}
export function fit(paths,width,height,padding=10){
 validatePaths(paths);if(![width,height,padding].every(Number.isFinite)||Math.min(width,height)<MIN_SIDE||padding<0||padding*2>=Math.min(width,height))throw Error('Invalid drawing area.');
 const b=bounds(paths),s=Math.min(b.w? (width-2*padding)/b.w:Infinity,b.h?(height-2*padding)/b.h:Infinity);
 if(!Number.isFinite(s)||s<=0)throw Error('Empty pattern.');
 return paths.map(p=>p.map(([x,y])=>[(width-b.w*s)/2+(x-b.l)*s,(height-b.h*s)/2+(y-b.t)*s]));
}
export function pointSegment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy;return distance(p,lerp(a,b,d?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d,0,1):0));}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function intersects(a,b,c,d){return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0;}
export function segmentDistance(a,b,c,d){return intersects(a,b,c,d)?0:Math.min(pointSegment(a,c,d),pointSegment(b,c,d),pointSegment(c,a,b),pointSegment(d,a,b));}
export function length(p){return p.slice(1).reduce((s,v,i)=>s+distance(p[i],v),0);}
export function rdp(p,tol){
 if(p.length<=2)return p.map(x=>[...x]);
 const keep=new Uint8Array(p.length);keep[0]=keep[p.length-1]=1;const stack=[[0,p.length-1]];
 while(stack.length){const [a,b]=stack.pop();let best=tol,idx=-1;for(let i=a+1;i<b;i++){const d=pointSegment(p[i],p[a],p[b]);if(d>best){best=d;idx=i;}}if(idx>=0){keep[idx]=1;stack.push([a,idx],[idx,b]);}}
 return p.filter((_,i)=>keep[i]).map(v=>[...v]);
}
function simplifyStroke(p,tol){const closed=distance(p[0],p.at(-1))<1e-7;if(!closed)return rdp(p,tol);
 let far=1;for(let i=2;i<p.length-1;i++)if(distance(p[i],p[0])>distance(p[far],p[0]))far=i;
 const a=rdp(p.slice(0,far+1),tol),b=rdp(p.slice(far),tol);const out=[...a,...b.slice(1)];return out.length>=4?out:p;
}
export function simplify(paths,tolerance,minFeature){
 const kept=[],removed=[];let maxDeviation=0;
 for(const p of paths){const b=bounds([p]);if(Math.max(b.w,b.h)<minFeature && length(p)<minFeature*4){removed.push(p);continue;}
  const q=simplifyStroke(p,tolerance);if(length(q)<1e-8){removed.push(p);continue;}
  for(const v of p){let d=Infinity;for(let j=1;j<q.length;j++)d=Math.min(d,pointSegment(v,q[j-1],q[j]));maxDeviation=Math.max(maxDeviation,d);}
  kept.push(q);
 }
 return {paths:kept,removed:removed.length,maxDeviation,pointsBefore:paths.reduce((n,p)=>n+p.length,0),pointsAfter:kept.reduce((n,p)=>n+p.length,0)};
}
// Local near-pair scan using spatial buckets. Ignores intentional crossings/touching
// and nearby along-stroke neighbors; reports estimates, not a physical proof.
export function feasibility(paths,{lineWidth=5,error=1.5,minFeature=8,maxComparisons=260000}={}){
 if(![lineWidth,error,minFeature].every(Number.isFinite)||lineWidth<=0||error<0||minFeature<=0)throw Error('Invalid calibration.');
 if(!paths.length)return {status:'empty',requiredScale:Infinity,issues:[],incomplete:false};
 const gap=lineWidth+2*error,cell=Math.max(gap,4),grid=new Map(),segments=[],issues=[];let requiredScale=1,closest=Infinity,comparisons=0,incomplete=false;
 for(let k=0;k<paths.length;k++){
  const p=paths[k],b=bounds([p]),size=Math.max(b.w,b.h);
  if(size>0&&size<minFeature){requiredScale=Math.max(requiredScale,minFeature/size);if(issues.length<150)issues.push({kind:'small feature',point:p[0],a: k});}
  let arc=0;const total=length(p),closed=distance(p[0],p.at(-1))<1e-7;
  for(let j=1;j<p.length;j++){const a=p[j-1],b=p[j],len=distance(a,b);if(len<1e-8)continue;
   // Subdivide long segments for bounded spatial index.
   const n=Math.ceil(len/cell);
   if(segments.length+n>80000){incomplete=true;break;}
   for(let z=0;z<n;z++)segments.push({a:lerp(a,b,z/n),b:lerp(a,b,(z+1)/n),stroke:k,edge:j,arc:arc+len*(z+.5)/n,total,closed});
   arc+=len;
  }if(incomplete)break;
 }
 for(let i=0;i<segments.length&&!incomplete;i++){
  const s=segments[i],x0=Math.floor((Math.min(s.a[0],s.b[0])-gap)/cell),x1=Math.floor((Math.max(s.a[0],s.b[0])+gap)/cell),y0=Math.floor((Math.min(s.a[1],s.b[1])-gap)/cell),y1=Math.floor((Math.max(s.a[1],s.b[1])+gap)/cell);
  const candidates=new Set();for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){for(const other of grid.get(x+','+y)||[])candidates.add(other);}
  for(const j of candidates){if(++comparisons>maxComparisons){incomplete=true;break;}const q=segments[j];if(s.stroke===q.stroke){let along=Math.abs(s.arc-q.arc);if(s.closed)along=Math.min(along,s.total-along);if(along<gap*2||Math.abs(s.edge-q.edge)<=1)continue;}
   const d=segmentDistance(s.a,s.b,q.a,q.b);if(d<1e-6)continue; // possible intentional junction; flagged separately by full simulator
   if(d<gap){
    // Ignore nonparallel near contacts: these may be intended junctions.
    const u=[s.b[0]-s.a[0],s.b[1]-s.a[1]],v=[q.b[0]-q.a[0],q.b[1]-q.a[1]];
    const parallel=Math.abs(u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v));if(parallel<.85)continue;
    closest=Math.min(closest,d);requiredScale=Math.max(requiredScale,gap/d);if(issues.length<150)issues.push({kind:'close strokes',point:s.a,a:s.stroke,b:q.stroke});
   }
  }
  for(let x=Math.floor(Math.min(s.a[0],s.b[0])/cell);x<=Math.floor(Math.max(s.a[0],s.b[0])/cell);x++)for(let y=Math.floor(Math.min(s.a[1],s.b[1])/cell);y<=Math.floor(Math.max(s.a[1],s.b[1])/cell);y++){const key=x+','+y;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(i);}
 }
 return {status:incomplete?'incomplete':requiredScale>1.00001?'resize':'pass',gap,requiredScale,closest:Number.isFinite(closest)?closest:null,issues,incomplete,comparisons};
}
export function orderPaths(paths,start=[0,0]){
 const left=paths.map(p=>p.map(v=>[...v])),out=[];let at=start;
 while(left.length){let index=0,best=Infinity,rev=false;for(let i=0;i<left.length;i++){const p=left[i];for(const flip of [false,true]){const d=distance(at,flip?p.at(-1):p[0]);if(d<best){best=d;index=i;rev=flip;}}}
  const p=left.splice(index,1)[0];if(rev)p.reverse();out.push(p);at=p.at(-1);
 }return out;
}
export function nozzleAt(pose,g){const {x,y,a}=pose;return [x+Math.cos(a)*g.forward+Math.sin(a)*g.left,y+Math.sin(a)*g.forward-Math.cos(a)*g.left];}
export function axleAt(p,a,g){return {x:p[0]-Math.cos(a)*g.forward-Math.sin(a)*g.left,y:p[1]-Math.sin(a)*g.forward+Math.cos(a)*g.left,a};}
export const angleDiff=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
// Risk-aware simulator. Powder is accumulated in a conservative grid. Both
// wheel footprints and the caster are tested throughout translation and turns.
const CELL=4, KEY_STRIDE=67108864;
const cellKey=(x,y)=>x*KEY_STRIDE+y;
const keyPoint=k=>{const x=Math.round(k/KEY_STRIDE),y=k-x*KEY_STRIDE;return [(x+.5)*CELL,(y+.5)*CELL];};
const CONTACT_NAMES=['left','right','caster'];
function strokeOrder(paths,mode){
 if(mode==='nearest')return orderPaths(paths);
 if(mode==='reverse')return paths.slice().reverse().map(p=>p.map(v=>[...v]));
 const b=bounds(paths),cx=(b.l+b.r)/2,cy=(b.t+b.b)/2;
 const info=paths.map((p,i)=>{const q=bounds([p]);return {p,i,x:(q.l+q.r)/2,y:(q.t+q.b)/2,r:Math.hypot((q.l+q.r)/2-cx,(q.t+q.b)/2-cy),size:Math.max(q.w,q.h)};});
 const compare=mode==='inside-out'||mode==='inside-reverse'?(a,b)=>a.size-b.size||a.r-b.r||a.i-b.i:
   mode==='outside-in'?(a,b)=>b.size-a.size||b.r-a.r||a.i-b.i:
   mode==='bottom-up'?(a,b)=>b.y-a.y||a.x-b.x||a.i-b.i:(a,b)=>a.y-b.y||a.x-b.x||a.i-b.i;
 info.sort(compare);let at=[0,0];const out=[];
 for(const {p} of info){
  let q=p.map(v=>[...v]);const closed=distance(q[0],q.at(-1))<1e-7;
  if(closed&&q.length>3){const body=q.slice(0,-1);let closest=0;for(let i=1;i<body.length;i++)if(distance(at,body[i])<distance(at,body[closest]))closest=i;
   const rotated=[...body.slice(closest),...body.slice(0,closest)];q=[...rotated,[...rotated[0]]];if(mode==='inside-reverse')q.reverse();
  }else if((distance(at,q.at(-1))<distance(at,q[0]))!==(mode==='inside-reverse'))q.reverse();
  out.push(q);at=q.at(-1);
 }
 return out;
}
// AABB broad-phase and conservative circle/cell intersection. A cell counts as
// potentially contacted only if it has already been marked with modeled powder.
class PowderGrid{
 constructor(){this.cells=new Set();this.affected=new Set();this.minX=Infinity;this.minY=Infinity;this.maxX=-Infinity;this.maxY=-Infinity;}
 visit(p,r,mode){
  let x0=Math.floor((p[0]-r)/CELL),x1=Math.floor((p[0]+r)/CELL),y0=Math.floor((p[1]-r)/CELL),y1=Math.floor((p[1]+r)/CELL);
  if(mode!=='mark'){
   x0=Math.max(x0,this.minX);x1=Math.min(x1,this.maxX);y0=Math.max(y0,this.minY);y1=Math.min(y1,this.maxY);
   if(x0>x1||y0>y1)return false;
  }
  let hit=false;
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
   const key=cellKey(x,y);if(mode!=='mark'&&!this.cells.has(key))continue;
   const dx=Math.max(x*CELL-p[0],0,p[0]-(x+1)*CELL),dy=Math.max(y*CELL-p[1],0,p[1]-(y+1)*CELL);
   if(dx*dx+dy*dy>r*r)continue;
   if(mode==='mark'){
    this.cells.add(key);this.minX=Math.min(this.minX,x);this.maxX=Math.max(this.maxX,x);this.minY=Math.min(this.minY,y);this.maxY=Math.max(this.maxY,y);
   }else{hit=true;if(mode==='probe')return true;this.affected.add(key);}
  }
  return hit;
 }
}
function tupleLess(a,b){for(let i=0;i<a.length;i++){if(a[i]<b[i]-1e-9)return true;if(a[i]>b[i]+1e-9)return false;}return false;}
// The default plan is a direct-travel baseline; planBest compares bounded
// powder-aware alternatives. No movement commands are sent to hardware.
export function plan(paths,g,{lineWidth=5,error=1.5,step=5,speed=35,travelSpeed=80,turnRate=1.4,ordering='nearest',avoidPowder=false,maxProbes=55000}={}){
 validatePaths(paths);
 const wheelRadius=g.wheelRadius??23,casterRadius=g.casterRadius??10,casterForward=g.casterForward??84;
 if(![g.forward,g.left,g.track,wheelRadius,casterRadius,casterForward,lineWidth,error,step,speed,travelSpeed,turnRate,maxProbes].every(Number.isFinite)||
    Math.min(g.track,wheelRadius,casterRadius,lineWidth,step,speed,travelSpeed,turnRate)<=0||error<0||maxProbes<0)
  throw Error('Invalid geometry or speed.');
 // Inputs are physical millimetres and bounded to keep allocations and grid keys safe.
 if(Math.max(wheelRadius,casterRadius,Math.abs(casterForward),g.track,Math.abs(g.forward),Math.abs(g.left),lineWidth,error)>1000||step>50)
  throw Error('Geometry exceeds the simulator limits.');
 const ordered=strokeOrder(paths,ordering),frames=[],moves=[],start=ordered[0][0];
 let pose={...axleAt(start,0,g)},elapsed=0,drawLength=0,travelLength=0,risky=0,crossings=0,contactTime=0,minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 let probes=0,searchLimited=false,detours=0;
 const powder=new PowderGrid(),partEvents={left:0,right:0,caster:0},phaseEvents={draw:0,travel:0,turn:0},phaseTime={draw:0,travel:0,turn:0},phaseRiskTime={draw:0,travel:0,turn:0};
 // Half the sampling interval plus position uncertainty covers the swept gap.
 const margin=error+step/2,wr=wheelRadius+margin,cr=casterRadius+margin,powderRadius=lineWidth/2+step/2;
 const envelope=Math.max(150,g.track/2+wr,Math.abs(casterForward)+cr,Math.hypot(g.forward,g.left)+powderRadius);
 const reach=Math.max(g.track/2,Math.hypot(g.forward,g.left),Math.abs(casterForward),1);
 function contacts(q,mode){
  const c=Math.cos(q.a),s=Math.sin(q.a),half=g.track/2;
  const positions=[[q.x+s*half,q.y-c*half],[q.x-s*half,q.y+c*half],[q.x+c*casterForward,q.y+s*casterForward]];
  let bits=0;for(let i=0;i<3;i++)if(powder.visit(positions[i],i===2?cr:wr,mode)){bits|=1<<i;if(mode==='probe')return bits;}
  return bits;
 }
 function sample(q,phase,dt){
  if(frames.length>=100000)throw Error('Plan is too complex for this preview. Simplify the design.');
  const n=nozzleAt(q,g),draw=phase==='draw';
  if(draw)powder.visit(n,powderRadius,'mark');
  const mask=contacts(q,'record'),hit=mask!==0,previous=frames.at(-1);
  if(hit){risky++;contactTime+=dt;phaseRiskTime[phase]+=dt;
   if(!previous?.risk)crossings++;
   if(!previous?.risk||previous.phase!==phase)phaseEvents[phase]++;
   for(let i=0;i<3;i++)if(mask&(1<<i)&&!(previous?.contactMask&(1<<i)))partEvents[CONTACT_NAMES[i]]++;
  }
  elapsed+=dt;phaseTime[phase]+=dt;
  minX=Math.min(minX,q.x-envelope);minY=Math.min(minY,q.y-envelope);maxX=Math.max(maxX,q.x+envelope);maxY=Math.max(maxY,q.y+envelope);
  frames.push({...q,nozzle:n,draw,risk:hit,contactMask:mask,phase,t:elapsed});
 }
 function samples(from,to,kind,fn){
  const d=kind==='turn'?angleDiff(to.a,from.a):Math.hypot(to.x-from.x,to.y-from.y);
  if(Math.abs(d)<1e-7)return true;
  const count=Math.max(1,Math.ceil((kind==='turn'?Math.abs(d)*reach:d)/step));
  const dt=kind==='turn'?Math.abs(d)/turnRate/count:d/(kind==='draw'?speed:travelSpeed)/count;
  for(let i=1;i<=count;i++){
   const q=kind==='turn'?{x:from.x,y:from.y,a:from.a+d*i/count}:{x:from.x+(to.x-from.x)*i/count,y:from.y+(to.y-from.y)*i/count,a:from.a};
   if(fn(q,kind,dt)===false)return false;
  }
  return true;
 }
 function execute(to,kind){
  const d=kind==='turn'?angleDiff(to.a,pose.a):Math.hypot(to.x-pose.x,to.y-pose.y);
  if(Math.abs(d)<1e-7)return;
  if(kind==='draw'){drawLength+=d;powder.visit(nozzleAt(pose,g),powderRadius,'mark');}
  else if(kind==='travel')travelLength+=d;
  samples(pose,to,kind,(q,phase,dt)=>sample(q,phase,dt));
  pose={...to};moves.push(kind==='turn'?{type:'turn',radians:d}:{type:kind,mm:d});
 }
 function makeRoute(target,waypoints=[],firstDirection=null){
  const route=[];let q={...pose};
  const points=[...waypoints,[target.x,target.y]];
  function turnTo(a){if(Math.abs(angleDiff(a,q.a))>1e-7){const to={...q,a};route.push({to,kind:'turn'});q=to;}}
  for(let i=0;i<points.length;i++){
   const [x,y]=points[i];if(Math.hypot(x-q.x,y-q.y)<1e-7)continue;
   const f=Math.atan2(y-q.y,x-q.x),r=f+Math.PI;
   const next=points[i+1],heading=next?Math.atan2(next[1]-y,next[0]-x):target.a;
   const cost=a=>Math.abs(angleDiff(a,q.a))+Math.abs(angleDiff(heading,a));
   const a=i===0&&firstDirection!==null?(firstDirection?r:f):cost(r)<cost(f)?r:f;
   turnTo(a);const to={x,y,a};route.push({to,kind:'travel'});q=to;
  }
  turnTo(target.a);return route;
 }
 function routeScore(route,bestHits=Infinity){
  let q=pose,hits=0,length=0,seconds=0,finished=true;
  for(const move of route){
   if(move.kind==='travel')length+=Math.hypot(move.to.x-q.x,move.to.y-q.y);
   if(!samples(q,move.to,move.kind,(p,kind,dt)=>{
    if(probes>=maxProbes){searchLimited=true;finished=false;return false;}
    probes++;seconds+=dt;if(contacts(p,'probe'))hits++;
    // If a zero/lower-contact alternative already exists, abandon worse scans.
    if(hits>bestHits){finished=false;return false;}
   }))return null;
   q=move.to;
  }
  return finished?[hits,seconds,length]:null;
 }
 function reposition(target,betweenStrokes){
  let chosen=makeRoute(target),isDetour=false;
  if(avoidPowder&&powder.cells.size&&probes<maxProbes){
   let score=routeScore(chosen);
   if(score){
    const consider=(route,detour)=>{const candidate=routeScore(route,score[0]);if(candidate&&tupleLess(candidate,score)){chosen=route;score=candidate;isDetour=detour;}};
    if(score[0]>0){
     consider(makeRoute(target,[],false),false);consider(makeRoute(target,[],true),false);
     if(betweenStrokes&&score[0]>0){
      // Two L-shaped passages and four perimeter corridors keep the ground
      // contact footprints outside the currently drawn powder when possible.
      const pad=envelope+CELL*2,x0=powder.minX*CELL-pad,x1=(powder.maxX+1)*CELL+pad,y0=powder.minY*CELL-pad,y1=(powder.maxY+1)*CELL+pad;
      const waypoints=[[[pose.x,target.y]],[[target.x,pose.y]],[[pose.x,y0],[target.x,y0]],[[pose.x,y1],[target.x,y1]],[[x0,pose.y],[x0,target.y]],[[x1,pose.y],[x1,target.y]]];
      for(const w of waypoints){if(searchLimited)break;consider(makeRoute(target,w),true);if(score[0]===0)break;}
     }
    }
   }
  }else if(avoidPowder&&powder.cells.size)searchLimited=true;
  if(isDetour)detours++;for(const move of chosen)execute(move.to,move.kind);
 }
 sample(pose,'travel',0);
 for(const p of ordered)for(let i=1;i<p.length;i++){
  const a=p[i-1],b=p[i];if(distance(a,b)<1e-7)continue;
  const h=Math.atan2(b[1]-a[1],b[0]-a[0]);reposition(axleAt(a,h,g),i===1);execute(axleAt(b,h,g),'draw');
 }
 // Compact risk preview: retain a bounded, representative subset of affected grid cells.
 const affectedCells=powder.affected.size,markedCells=powder.cells.size,locations=[],stride=Math.max(1,Math.ceil(affectedCells/1400));let index=0;
 for(const k of powder.affected)if(index++%stride===0)locations.push(keyPoint(k));
 return {frames,moves,drawLength,travelLength,elapsed,risky,crossings,ordering,avoidPowder,detours,searchLimited,phaseTime,contactTime,phaseRiskTime,partEvents,phaseEvents,
  powderContact:{cellMm:CELL,affectedCells,markedCells,areaMm2:affectedCells*CELL*CELL,fraction:markedCells?affectedCells/markedCells:0,locations},
  operatingBounds:{minX,minY,maxX,maxY},start:frames[0]};
}
export function planBest(paths,g,options={}){
 const baseline=plan(paths,g,{...options,avoidPowder:false,ordering:'nearest'});let best=baseline,tried=1,failed=0,anyLimited=false;
 const count=paths.reduce((n,p)=>n+p.length,0);
 // Bounded search retains the exact original stroke geometry and prioritizes
 // lower modeled powder exposure without increasing baseline contact samples.
 const strategies=count<=650&&baseline.frames.length<24000?['nearest','inside-out','outside-in','inside-reverse','bottom-up']:count<=2200&&baseline.frames.length<45000?['nearest','inside-out']:['nearest'];
 for(const ordering of strategies){
  if(best.risky===0)break;
  try{
   const alt=plan(paths,g,{...options,avoidPowder:true,ordering,maxProbes:count<=650?55000:24000});tried++;anyLimited||=alt.searchLimited;
   const a=[alt.powderContact.affectedCells,alt.risky,alt.crossings,alt.elapsed],b=[best.powderContact.affectedCells,best.risky,best.crossings,best.elapsed];
   if(alt.risky<=best.risky&&tupleLess(a,b))best=alt;
  }catch{failed++;}
 }
 return {...best,routeSearch:{tried,failed,baselineSamples:baseline.risky,baselineEvents:baseline.crossings,baselineCells:baseline.powderContact.affectedCells,baselineTravelMm:baseline.travelLength,baselineSeconds:baseline.elapsed,contactFree:best.risky===0,limited:best.risky>0&&(anyLimited||strategies.length<5||failed>0)}};
}
export function sampleFlower(){const paths=[];for(let i=0;i<8;i++){const a=i*Math.PI/4,p=[];for(let j=0;j<=24;j++){const t=j*2*Math.PI/24,x=11*Math.sin(t),y=55+26*Math.cos(t);p.push([x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)]);}paths.push(p);}
 for(const r of [13,22,92])paths.push(Array.from({length:41},(_,i)=>[r*Math.cos(i*Math.PI/20),r*Math.sin(i*Math.PI/20)]));return paths;}
