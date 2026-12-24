// Paint the fixed grid, paths and dry travel once; accumulate the drawn trail as playback advances.
const FT=304.8;
export function viewTransform(w,h,ext,zoom=1){
 const availableW=Math.max(1,w-48),availableH=Math.max(1,h-98);
 const scale=Math.min(availableW/(ext.maxX-ext.minX),availableH/(ext.maxY-ext.minY))*zoom;
 return {scale,ox:w/2-(ext.maxX+ext.minX)*scale/2,oy:h/2+4-(ext.maxY+ext.minY)*scale/2};
}
function drawLine(context,path,color,width){
 if(path.length<2)return;
 context.beginPath();context.moveTo(...path[0]);for(let i=1;i<path.length;i++)context.lineTo(...path[i]);
 context.strokeStyle=color;context.lineWidth=width;context.lineCap='round';context.lineJoin='round';context.stroke();
}
function circle(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
export class Preview{
 constructor(canvas){
  this.canvas=canvas;this.ctx=canvas.getContext('2d');
  this.base=document.createElement('canvas');this.trail=document.createElement('canvas');this.hazards=document.createElement('canvas');
  this.signature=null;this.previous=null;this.painted=0;
 }
 clear(){this.signature=null;this.previous=null;this.painted=0;this.ctx.setTransform(1,0,0,1,0,0);this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);}
 draw(result,config,view,frameIndex,zoom){
  const r=this.canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
  if(r.width<=0||r.height<=0)return;
  const pw=Math.round(r.width*dpr),ph=Math.round(r.height*dpr);
  if(this.canvas.width!==pw||this.canvas.height!==ph){this.canvas.width=pw;this.canvas.height=ph;this.signature=null;}
  if(!result||!config){this.clear();return;}
  const simulation=result.simulation,b=view==='motion'?simulation.operatingBounds:{minX:0,minY:0,maxX:config.width,maxY:config.height};
  const ext={minX:Math.min(0,b.minX),minY:Math.min(0,b.minY),maxX:Math.max(config.width,b.maxX),maxY:Math.max(config.height,b.maxY)};
  const tr=viewTransform(r.width,r.height,ext,zoom),{scale,ox,oy}=tr,key=[pw,ph,dpr,view,zoom].join(':');
  const transform=c=>c.setTransform(dpr*scale,0,0,dpr*scale,dpr*ox,dpr*oy);
  const fresh=result!==this.previous||key!==this.signature;
  if(fresh){
   this.previous=result;this.signature=key;this.base.width=pw;this.base.height=ph;this.trail.width=pw;this.trail.height=ph;this.hazards.width=pw;this.hazards.height=ph;this.painted=0;
   const c=this.base.getContext('2d');transform(c);
   c.fillStyle='#fdfcf8';c.fillRect(0,0,config.width,config.height);
   const gridStep=Math.max(25,Math.ceil(Math.max(config.width,config.height)/12/25)*25);
   c.strokeStyle='#e3e5dc';c.lineWidth=.75/scale;c.beginPath();
   for(let x=0;x<=config.width;x+=gridStep){c.moveTo(x,0);c.lineTo(x,config.height);}
   for(let y=0;y<=config.height;y+=gridStep){c.moveTo(0,y);c.lineTo(config.width,y);}
   c.stroke();c.strokeStyle='#aab7aa';c.lineWidth=1/scale;c.strokeRect(0,0,config.width,config.height);
   const paths=view==='original'?result.originalPaths:result.paths;
   for(const path of paths)drawLine(c,path,view==='motion'?'#bdcfc0':'#29362c',Math.max(config.calibration.lineWidth,.75/scale));
   if(view!=='original')for(const issue of result.analysis.issues)circle(c,...issue.point,Math.max(2/scale,2),'#d09b4a');
   if(view==='motion'){
    const frames=simulation.frames;c.beginPath();
    for(let i=1;i<frames.length;i++)if(!frames[i].draw){c.moveTo(frames[i-1].x,frames[i-1].y);c.lineTo(frames[i].x,frames[i].y);}
    c.strokeStyle='#9dafa5b0';c.lineWidth=.9/scale;c.stroke();
    const contact=simulation.powderContact;
    if(contact){const half=Math.max(contact.cellMm/2,1.6/scale),hazards=this.hazards.getContext('2d');transform(hazards);hazards.fillStyle='#bd5329b0';for(const [x,y] of contact.locations)hazards.fillRect(x-half,y-half,half*2,half*2);}
   }
   // Draw dimension labels in screen coordinates so that they stay readable at any scale.
   c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#687e70';c.font='10px system-ui';c.textAlign='center';c.textBaseline='bottom';
   c.fillText((config.width/FT).toFixed(1)+' ft',ox+config.width*scale/2,oy-5);
   c.save();c.translate(ox-7,oy+config.height*scale/2);c.rotate(-Math.PI/2);c.fillText((config.height/FT).toFixed(1)+' ft',0,0);c.restore();
  }
  const c=this.ctx;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,pw,ph);c.drawImage(this.base,0,0);
  if(view==='motion'){
   const frames=simulation.frames,idx=Math.min(frameIndex,frames.length-1),trail=this.trail.getContext('2d');
   if(idx<this.painted){trail.setTransform(1,0,0,1,0,0);trail.clearRect(0,0,pw,ph);this.painted=0;}
   if(idx>this.painted){transform(trail);trail.beginPath();for(let i=this.painted+1;i<=idx;i++){if(frames[i].draw){trail.moveTo(...frames[i-1].nozzle);trail.lineTo(...frames[i].nozzle);}}
    trail.strokeStyle='#477d58';trail.lineCap='round';trail.lineJoin='round';trail.lineWidth=Math.max(config.calibration.lineWidth,.75/scale);trail.stroke();this.painted=idx;}
   c.drawImage(this.trail,0,0);c.drawImage(this.hazards,0,0);const f=frames[idx];
   if(f){transform(c);c.save();c.translate(f.x,f.y);c.rotate(f.a);
    c.fillStyle='#dcecdfcc';c.strokeStyle=f.risk?'#b34f32':'#365f50';c.lineWidth=1.3/scale;c.beginPath();
    if(c.roundRect)c.roundRect(-70,-80,175,160,14);else c.rect(-70,-80,175,160);
    c.fill();c.stroke();c.fillStyle='#34483e';
    for(const [index,side] of [[0,-1],[1,1]])circle(c,0,side*config.geometry.track/2,config.geometry.wheelRadius??23,f.contactMask&(1<<index)?'#b34f32':'#34483e');
    circle(c,config.geometry.casterForward??84,0,config.geometry.casterRadius??10,f.contactMask&4?'#b34f32':'#819b89');circle(c,config.geometry.forward,-config.geometry.left,6,f.draw?'#c48936':'#265e46');
    c.strokeStyle='#4f7862';c.beginPath();c.moveTo(55,0);c.lineTo(75,0);c.lineTo(67,-7);c.moveTo(75,0);c.lineTo(67,7);c.stroke();c.restore();}
  }
 }
}
