import {MAX_POINTS,rdp} from './geometry.mjs';
// Zhang–Suen thinning with bounded image dimensions and iterations.
export function rasterPaths(data,w,h,{polarity='auto',threshold=0}={}){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<3||h<3||w*h>800*800||data.length!==w*h*4)throw Error('Unsupported image dimensions.');
 const gray=new Uint8Array(w*h),hist=new Uint32Array(256);let border=0,bn=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=i*4,a=data[k+3]/255;const v=Math.round((.299*data[k]+.587*data[k+1]+.114*data[k+2])*a+255*(1-a));gray[i]=v;hist[v]++;if(x===0||y===0||x===w-1||y===h-1){border+=v;bn++;}}
 let t=threshold;if(t<=0){let total=0;for(let i=0;i<256;i++)total+=i*hist[i];let sum=0,n=0,best=-1;for(let i=0;i<255;i++){n+=hist[i];sum+=i*hist[i];if(!n||n===gray.length)continue;const v=n*(gray.length-n)*(sum/n-(total-sum)/(gray.length-n))**2;if(v>best){best=v;t=i;}}}
 const dark=polarity==='dark'||(polarity==='auto'&&border/bn>t),bin=new Uint8Array(w*h);let foreground=0;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;bin[i]=dark?Number(gray[i]<=t):Number(gray[i]>t);foreground+=bin[i];}
 if(!foreground)throw Error('Image contains no detected strokes.');
 if(foreground>bin.length*.72)throw Error('Most of the image is foreground. Change polarity or use a black-and-white line drawing.');
 const active=[];for(let i=0;i<bin.length;i++)if(bin[i])active.push(i);
 const offsets=[-w,-w+1,1,w+1,w,w-1,-1,-w-1];let changed=true,iterations=0;
 while(changed&&iterations<100){changed=false;iterations++;for(let phase=0;phase<2;phase++){const remove=[];for(const i of active){if(!bin[i])continue;const p=offsets.map(d=>bin[i+d]),n=p.reduce((a,b)=>a+b,0);if(n<2||n>6)continue;let trans=0;for(let j=0;j<8;j++)if(!p[j]&&p[(j+1)%8])trans++;if(trans!==1)continue;
 const [N,NE,E,SE,S,SW,W]=p;if(phase===0?(N*E*S||E*S*W):(N*E*W||N*S*W))continue;remove.push(i);}for(const i of remove)bin[i]=0;if(remove.length)changed=true;}}
 const nodes=active.filter(i=>bin[i]);if(nodes.length>65000)throw Error('Image has too much fine detail. Resize or simplify.');
 const neighbors=i=>offsets.map((d,k)=>[i+d,k]).filter(([j,k])=>bin[j]&&(!(k%2)||(!bin[i+offsets[(k+7)%8]]&&!bin[i+offsets[(k+1)%8]]))).map(([j])=>j);
 const visited=new Set(),raw=[];let dots=0;
 const key=(a,b)=>Math.min(a,b)*bin.length+Math.max(a,b);
 function trace(a,b){const p=[a];let prev=a,cur=b;visited.add(key(a,b));for(let guard=0;guard<=nodes.length;guard++){p.push(cur);const adj=neighbors(cur);if(adj.length!==2||cur===a)break;const next=adj.find(v=>v!==prev);if(next===undefined||visited.has(key(cur,next)))break;visited.add(key(cur,next));prev=cur;cur=next;}
 raw.push(p);
 }
 for(const i of nodes){const n=neighbors(i);if(!n.length){dots++;continue;}if(n.length!==2)for(const j of n)if(!visited.has(key(i,j)))trace(i,j);}
 for(const i of nodes)for(const j of neighbors(i))if(!visited.has(key(i,j)))trace(i,j);
 // Compress short branches at multi-pixel skeleton junctions before tracing
 // longer continuous curves. Keep isolated small strokes; they may be genuine.
 const {chains,removed}=cleanJunctions(raw,w);
 const paths=[];
 for(const chain of chains){const points=chain.map(i=>[i%w,Math.floor(i/w)]),q=rdp(points,.85);
  if(q.length>=2&&(q[0][0]!==q.at(-1)[0]||q[0][1]!==q.at(-1)[1]||q.length>=4))paths.push(q);
  else if(points.length>2)paths.push(points);
 }
 if(!paths.length)throw Error('No drawable line strokes detected. Try a larger, clearer image.');
 if(paths.reduce((n,p)=>n+p.length,0)>MAX_POINTS)throw Error('Too much detail after tracing. Try a smaller image.');
 return {paths,source:'Raster centreline',warnings:[...(dots?[dots+' isolated dots omitted; dot dispensing is not supported.']:[]),...(removed?[removed+' tiny raster-junction branches merged or removed as pixel artifacts. Inspect the preview for any lost details.']:[]),...(changed?['Thinning reached its iteration cap. Inspect the preview.']:[]),'Filled regions are reduced to centrelines, not filled.'],threshold:t};
}

// Trace endpoints form a small multigraph. Merge only short edges meeting a
// junction, then join the remaining edges at degree-two nodes.
export function cleanJunctions(raw,w){
 const degree=new Map(),parent=new Map();
 const inc=i=>degree.set(i,(degree.get(i)||0)+1);
 for(const p of raw){inc(p[0]);inc(p.at(-1));}
 function root(i){let r=i;while(parent.has(r))r=parent.get(r);while(parent.has(i)&&parent.get(i)!==r){const next=parent.get(i);parent.set(i,r);i=next;}return r;}
 function union(a,b){const x=root(a),y=root(b);if(x!==y)parent.set(y,x);}
 const drop=new Set();
 for(let i=0;i<raw.length;i++){
  const p=raw[i];if(p.length>8)continue;const a=p[0],b=p.at(-1),xs=p.map(n=>n%w),ys=p.map(n=>Math.floor(n/w));
  const box=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
  if(p.length<=8&&box<=3&&((degree.get(a)||0)>2||(degree.get(b)||0)>2)){
   drop.add(i);union(a,b);
  }
 }
 if(drop.size===raw.length)return {chains:raw,removed:0};
 const edges=raw.filter((_,i)=>!drop.has(i)).map(p=>[root(p[0]),...p.slice(1,-1),root(p.at(-1))]);
 const adj=new Map(),used=new Set(),chains=[];
 for(let i=0;i<edges.length;i++){const p=edges[i];for(const n of [p[0],p.at(-1)]){if(!adj.has(n))adj.set(n,[]);adj.get(n).push(i);}}
 function join(index,start){let path=[],cur=start,edge=index;while(edge!==undefined&&!used.has(edge)){
  used.add(edge);let p=edges[edge];if(p[0]!==cur)p=p.slice().reverse();
  path.push(...(path.length?p.slice(1):p));cur=p.at(-1);const next=adj.get(cur)||[];
  if(next.length!==2)break;edge=next.find(j=>!used.has(j));
 }return path;}
 for(const [node,list] of adj)if(list.length!==2)for(const edge of list)if(!used.has(edge))chains.push(join(edge,node));
 for(let i=0;i<edges.length;i++)if(!used.has(i))chains.push(join(i,edges[i][0]));
 return {chains,removed:drop.size};
}
