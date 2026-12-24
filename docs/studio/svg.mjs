// Parse geometry only. Never insert imported markup into the DOM.
import {MAX_POINTS} from './geometry.mjs';
const NS='http://www.w3.org/2000/svg';
const numbers=s=>{const re=/[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/g;const m=String(s).match(re)||[];if(String(s).replace(re,'').replace(/[\s,]/g,'')!=='')throw Error('Invalid SVG number list');return m.map(Number);};
function matrix(s=''){
 let m=new DOMMatrix(),match;const re=/([a-zA-Z]+)\s*\(([^)]*)\)/g;
 if(s.replace(re,'').replace(/[\s,]/g,''))throw Error('Unsupported SVG transform');
 while((match=re.exec(s))){const n=numbers(match[2]);let t=new DOMMatrix();
  switch(match[1]){case'matrix':if(n.length!==6)throw Error('Invalid matrix');t=new DOMMatrix(n);break;
  case'translate':if(n.length<1||n.length>2)throw Error('Invalid translate');t=t.translate(n[0],n[1]||0);break;
  case'scale':if(n.length<1||n.length>2)throw Error('Invalid scale');t=t.scale(n[0],n[1]??n[0]);break;
  case'rotate':if(n.length!==1&&n.length!==3)throw Error('Invalid rotate');t=t.translate(n[1]||0,n[2]||0).rotate(n[0]).translate(-(n[1]||0),-(n[2]||0));break;
  case'skewX':if(n.length!==1)throw Error('Invalid skew');t=t.skewX(n[0]);break;
  case'skewY':if(n.length!==1)throw Error('Invalid skew');t=t.skewY(n[0]);break;
  default:throw Error('Unsupported SVG transform');
  }m=m.multiply(t);
 }return m;
}
// Return one subpath per M command, each containing absolute, independent segments.
// Preserves relative moves, explicit corners, closure and smooth control reflection.
export function parseD(d){
 const tok=String(d).match(/[a-df-zA-DF-Z]|[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/g)||[];
 if(String(d).replace(/[a-df-zA-DF-Z]|[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][+-]?\d+)?/g,'').replace(/[\s,]/g,''))throw Error('Malformed SVG path');
 if(tok.length>100000)throw Error('SVG path too large');
 const arity={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,A:7,Z:0},out=[];
 let i=0,cmd='',cur=[0,0],start=[0,0],sub=null,last='',ctrl=null;
 const isCmd=x=>/^[a-z]$/i.test(x||'');
 while(i<tok.length){
  if(isCmd(tok[i]))cmd=tok[i++];else if(!cmd)throw Error('Expected SVG path command');
  const c=cmd.toUpperCase(),rel=c!==cmd;if(!(c in arity))throw Error('Unsupported SVG path command '+cmd);
  const n=arity[c];if(i+n>tok.length||tok.slice(i,i+n).some(isCmd))throw Error('Incomplete SVG path');
  const p=tok.slice(i,i+n).map(Number);i+=n;if(!p.every(Number.isFinite))throw Error('Invalid SVG coordinate');
  const x=j=>p[j]+(rel?cur[0]:0),y=j=>p[j]+(rel?cur[1]:0),pt=j=>[x(j),y(j+1)];
  if(c==='M'){cur=pt(0);start=[...cur];sub={start:[...cur],segments:[],closed:false};out.push(sub);cmd=rel?'l':'L';last='M';ctrl=null;continue;}
  if(!sub)throw Error('Path must begin with M');
  let to,seg,control=null;
  switch(c){
   case'L':to=pt(0);seg='L '+to.join(' ');break;
   case'H':to=[x(0),cur[1]];seg='L '+to.join(' ');break;
   case'V':to=[cur[0],y(0)];seg='L '+to.join(' ');break;
   case'C':to=pt(4);control=pt(2);seg='C '+[...pt(0),...control,...to].join(' ');break;
   case'S':to=pt(2);control=pt(0);seg='C '+[...(last==='C'||last==='S'?[2*cur[0]-ctrl[0],2*cur[1]-ctrl[1]]:cur),...control,...to].join(' ');break;
   case'Q':to=pt(2);control=pt(0);seg='Q '+[...control,...to].join(' ');break;
   case'T':to=pt(0);control=last==='Q'||last==='T'?[2*cur[0]-ctrl[0],2*cur[1]-ctrl[1]]:cur;seg='Q '+[...control,...to].join(' ');break;
   case'A':if(![0,1].includes(p[3])||![0,1].includes(p[4]))throw Error('Unsupported arc flags');to=pt(5);seg='A '+[Math.abs(p[0]),Math.abs(p[1]),...p.slice(2,5),...to].join(' ');break;
   case'Z':to=[...start];seg='L '+to.join(' ');sub.closed=true;cmd='';break;
  }
  sub.segments.push({from:[...cur],to:[...to],d:'M '+cur.join(' ')+' '+seg,linear:seg.startsWith('L')});cur=to;last=c;ctrl=control;
 }return out;
}
function shapeD(el){
 const val=(name,def=0)=>{const s=el.getAttribute(name);if(s===null)return def;if(!/^[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?(?:px)?$/i.test(s.trim()))throw Error('Unsupported SVG unit: '+name);return Number(s.replace(/px$/i,''));};
 switch(el.localName){
  case'path':return el.getAttribute('d')||'';
  case'line':return 'M '+val('x1')+' '+val('y1')+' L '+val('x2')+' '+val('y2');
  case'polyline':case'polygon':{const p=numbers(el.getAttribute('points')||'');if(p.length<4||p.length%2)throw Error('Invalid polygon');return 'M '+p.join(' ')+(el.localName==='polygon'?' Z':'');}
  case'circle':case'ellipse':{const x=val('cx'),y=val('cy'),r=el.localName==='circle'?val('r'):val('rx'),s=el.localName==='circle'?r:val('ry');if(r<=0||s<=0)return '';return 'M '+(x+r)+' '+y+' A '+r+' '+s+' 0 1 0 '+(x-r)+' '+y+' A '+r+' '+s+' 0 1 0 '+(x+r)+' '+y+' Z';}
  case'rect':{const x=val('x'),y=val('y'),w=val('width'),h=val('height');if(w<=0||h<=0)return '';if(el.hasAttribute('rx')||el.hasAttribute('ry'))throw Error('Convert rounded rectangles to paths before import.');return 'M '+x+' '+y+' h '+w+' v '+h+' h '+(-w)+' Z';}
  default:return null;
 }
}
export function readSVG(source){
 if(source.length>1_500_000)throw Error('SVG exceeds 1.5 MB.');
 if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('SVG declarations are not supported.');
 const doc=new DOMParser().parseFromString(source,'image/svg+xml'),root=doc.documentElement;
 if(root.localName!=='svg'||doc.querySelector('parsererror'))throw Error('Invalid SVG file.');
 const subs=[],warnings=new Set();
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,segments=0;
 const host=document.createElementNS(NS,'svg');host.setAttribute('width','0');host.setAttribute('height','0');host.style.cssText='position:absolute;visibility:hidden;pointer-events:none;overflow:hidden';document.body.append(host);
 const pathEl=document.createElementNS(NS,'path');host.append(pathEl);
 const trans=(m,p)=>{const q=m.transformPoint(new DOMPoint(p[0],p[1]));return [q.x,q.y];};
 try{
 function visit(el,parent,depth=0,paint={stroke:'none',fill:'black'}){
  if(depth>32)throw Error('SVG nesting too deep.');
  const tag=el.localName;
  if(['defs','title','desc','metadata','script'].includes(tag))return;
  if(['style','use','image','text','foreignObject','mask','clipPath','symbol','filter','pattern'].includes(tag))throw Error('Unsupported SVG element: '+tag+'. Export simple outlines/paths.');
  const inline=Object.fromEntries((el.getAttribute('style')||'').split(';').filter(s=>s.includes(':')).map(s=>{const i=s.indexOf(':');return [s.slice(0,i).trim(),s.slice(i+1).trim()]}));
  const get=k=>inline[k]??el.getAttribute(k);if(get('display')==='none'||get('visibility')==='hidden'||get('opacity')==='0')return;
  if(['clip-path','mask','filter'].some(k=>get(k)&&get(k)!=='none'))throw Error('Convert SVG effects to paths first.');
  const next={stroke:get('stroke')??paint.stroke,fill:get('fill')??paint.fill};
  const m=parent.multiply(matrix(el.getAttribute('transform')||''));
  if(tag==='g'||(tag==='svg'&&depth===0)){for(const ch of el.children)visit(ch,m,depth+1,next);return;}
  const d=shapeD(el);if(d===null)throw Error('Unsupported SVG element: '+tag);
  if(next.stroke==='none'&&next.fill==='none')return;
  if(next.stroke==='none'&&next.fill!=='none')warnings.add('Filled SVG shapes are traced as outlines; filled areas are not reproduced.');
  // White-only shapes generally represent a background. Explicit white strokes remain outlines.
  if(next.stroke==='none'&&/^(white|#fff|#ffffff|rgb\(255,\s*255,\s*255\))$/i.test(next.fill))return;
  for(const sub of parseD(d)){
   if(!sub.segments.length)continue;segments+=sub.segments.length;if(segments>5000)throw Error('SVG segment limit exceeded.');
   for(const seg of sub.segments){pathEl.setAttribute('d',seg.d);const b=pathEl.getBBox();for(const x of [b.x,b.x+b.width])for(const y of [b.y,b.y+b.height]){const q=trans(m,[x,y]);minX=Math.min(minX,q[0]);maxX=Math.max(maxX,q[0]);minY=Math.min(minY,q[1]);maxY=Math.max(maxY,q[1]);}}
   subs.push({sub,m});
  }
 }
 visit(root,new DOMMatrix());const extent=Math.max(maxX-minX,maxY-minY);
 if(!(extent>0))throw Error('No supported SVG strokes found.');
 const paths=[];let count=0;
 // Adaptive curve sampling in source units. UI scales physical tolerance separately.
 const tolerance=extent/2000,maxStep=extent/150;
 for(const {sub,m} of subs){const pts=[trans(m,sub.start)];for(const seg of sub.segments){
  if(seg.linear){pts.push(trans(m,seg.to));continue;}
  pathEl.setAttribute('d',seg.d);const l=pathEl.getTotalLength(),stretch=Math.hypot(m.a,m.b,m.c,m.d);const n=Math.min(1000,Math.max(4,Math.ceil(l*stretch/maxStep),Math.ceil(Math.sqrt(l*stretch/tolerance))));
  for(let i=1;i<n;i++){const p=pathEl.getPointAtLength(l*i/n);pts.push(trans(m,[p.x,p.y]));}pts.push(trans(m,seg.to));
 }count+=pts.length;if(count>MAX_POINTS)throw Error('SVG requires too many sample points. Simplify its curves.');paths.push(pts);}
 return {paths,warnings:[...warnings],source:'SVG'};
 }finally{host.remove();}
}
