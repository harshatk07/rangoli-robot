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
// Exact straight nozzle segments with gate-off turns and repositioning. Curves are
// polylines; this deliberately conservative simulator does not assume smooth tracking.
export function plan(paths,g,{lineWidth=5,step=5,speed=35,travelSpeed=80,turnRate=1.4,ordering="nearest"}={}){
 if(!paths.length)throw Error('No paths.');if(![g.forward,g.left,g.track,lineWidth,step,speed,travelSpeed,turnRate].every(Number.isFinite)||Math.min(g.track,lineWidth,step,speed,travelSpeed,turnRate)<=0)throw Error('Invalid geometry.');
 const ordered=ordering==="nearest"?orderPaths(paths):paths.slice().reverse(),frames=[],moves=[];const start=ordered[0][0];let pose={...axleAt(start,0,g)},elapsed=0,drawLength=0,travelLength=0,risky=0,crossings=0,minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 const grid=new Set(),cell=4;const mark=(p,r)=>{for(let x=Math.floor((p[0]-r)/cell);x<=Math.floor((p[0]+r)/cell);x++)for(let y=Math.floor((p[1]-r)/cell);y<=Math.floor((p[1]+r)/cell);y++)grid.add(x+','+y);};
 const touch=(p,r)=>{for(let x=Math.floor((p[0]-r)/cell);x<=Math.floor((p[0]+r)/cell);x++)for(let y=Math.floor((p[1]-r)/cell);y<=Math.floor((p[1]+r)/cell);y++)if(grid.has(x+','+y))return true;return false;};
 function sample(q,draw,dt){if(frames.length>=100000)throw Error('Plan is too complex for this preview. Simplify the design.');const n=nozzleAt(q,g),wheel=(s)=>[q.x-Math.sin(q.a)*g.track*s/2,q.y+Math.cos(q.a)*g.track*s/2],caster=[q.x+Math.cos(q.a)*84,q.y+Math.sin(q.a)*84];
  const hit=touch(wheel(-1),23)||touch(wheel(1),23)||touch(caster,10);if(hit){risky++;if(!frames.at(-1)?.risk)crossings++;}
  if(draw)mark(n,lineWidth/2);elapsed+=dt;
  // Conservative bounding circle of chassis, wheels and offset, not exact footprint.
  const radius=Math.max(150,g.track/2+25);minX=Math.min(minX,q.x-radius);minY=Math.min(minY,q.y-radius);maxX=Math.max(maxX,q.x+radius);maxY=Math.max(maxY,q.y+radius);
  frames.push({...q,nozzle:n,draw,risk:hit,t:elapsed});
 }
 function turn(a){const d=angleDiff(a,pose.a);if(Math.abs(d)<1e-7)return;const n=Math.max(1,Math.ceil(Math.abs(d)*Math.max(g.track/2,Math.hypot(g.forward,g.left),84)/step)),dt=Math.abs(d)/turnRate/n,from={...pose};for(let i=1;i<=n;i++)sample({...from,a:from.a+d*i/n},false,dt);pose.a=a;moves.push({type:'turn',radians:d});}
 function straight(target,draw){const d=Math.hypot(target.x-pose.x,target.y-pose.y);if(d<1e-7)return;const n=Math.ceil(d/step),from={...pose},dt=d/(draw?speed:travelSpeed)/n;if(draw){drawLength+=d;mark(nozzleAt(from,g),lineWidth/2);}else travelLength+=d;
  for(let i=1;i<=n;i++)sample({x:from.x+(target.x-from.x)*i/n,y:from.y+(target.y-from.y)*i/n,a:pose.a},draw,dt);pose={...target,a:pose.a};moves.push({type:draw?'draw':'travel',mm:d});}
 function reposition(target){const d=Math.hypot(target.x-pose.x,target.y-pose.y);if(d>1e-7){const f=Math.atan2(target.y-pose.y,target.x-pose.x),r=f+Math.PI;const cost=a=>Math.abs(angleDiff(a,pose.a))+Math.abs(angleDiff(target.a,a));turn(cost(r)<cost(f)?r:f);straight(target,false);}turn(target.a);}
 sample(pose,false,0);
 for(const p of ordered)for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];if(distance(a,b)<1e-7)continue;const h=Math.atan2(b[1]-a[1],b[0]-a[0]);reposition(axleAt(a,h,g));straight(axleAt(b,h,g),true);}
 return {frames,moves,drawLength,travelLength,elapsed,risky,crossings,ordering,operatingBounds:{minX,minY,maxX,maxY},start:frames[0]};
}
export function planBest(paths,g,options={}){const first=plan(paths,g,options);try{const alt=plan(paths,g,{...options,ordering:'reverse'});return alt.risky<first.risky||alt.risky===first.risky&&alt.travelLength<first.travelLength?alt:first;}catch{return first;}}
export function sampleFlower(){const paths=[];for(let i=0;i<8;i++){const a=i*Math.PI/4,p=[];for(let j=0;j<=24;j++){const t=j*2*Math.PI/24,x=11*Math.sin(t),y=55+26*Math.cos(t);p.push([x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)]);}paths.push(p);}
 for(const r of [13,22,92])paths.push(Array.from({length:41},(_,i)=>[r*Math.cos(i*Math.PI/20),r*Math.sin(i*Math.PI/20)]));return paths;}
