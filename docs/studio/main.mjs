import {FT} from './geometry.mjs?v=8';
import {readSVG} from './svg.mjs';
import {RobotConnection,bluetoothSupport,connectionError} from './ble.mjs?v=6';
import {getPreset} from './presets.mjs?v=7';
import {Preview} from './preview.mjs?v=8';
const $=id=>document.getElementById(id);
const preview=new Preview($('canvas'));
let input=getPreset('flower'),result=null,shown=null,shownConfig=null,gate=4,view='selected',zoom=1,worker=null,serial=0;
let playing=false,playToken=0,playTime=0,last=0,frameIndex=0,config=null,loadedRaster=null,busy=false,connecting=false,transferring=false,clearing=false;
const defaults={width:2,height:2,speed:35,travelSpeed:80,turnRate:1.4,wheelRadius:23,casterRadius:10,casterForward:84,powderFlow:'',lineWidth:5,error:1.5,feature:8,track:212,forward:-48,left:8,tolerance:1,polarity:'auto',resolution:'640'};
const controls=['analyze','applySimplify','file','width','height','speed','travelSpeed','turnRate','wheelRadius','casterRadius','casterForward','powderFlow','lineWidth','error','feature','track','forward','left','simplify','tolerance','polarity','resolution','resetSettings'];
let support=bluetoothSupport(),supportCheck=0;
function syncConnection(){
 const on=Boolean(connection.control);
 $('connect').textContent=on?'Robot connected':'Connect robot';$('connect').dataset.connected=String(on);
 $('deviceStatus').textContent=on?'Connected':connecting?'Connecting…':'Disconnected';$('deviceStatus').classList.toggle('connected',on);
 $('scanRobot').hidden=on||!support.ok;$('scanRobot').disabled=connecting||clearing;
 $('scanRobot').textContent=connecting?'Connecting…':'Scan for robot';
 $('disconnectRobot').hidden=!on;$('disconnectRobot').disabled=clearing;
 $('retrySupport').hidden=on||support.ok;$('retrySupport').disabled=connecting;
 $('stopRobot').disabled=!on||clearing;$('transfer').disabled=!on||!result||transferring||clearing||busy;
}
function dialogStatus(state,title,message){
 $('dialogState').dataset.state=state;$('dialogStateTitle').textContent=title;$('dialogStatus').textContent=message;
 $('connectionStatus').textContent=message;
}
const connection=new RobotConnection((s,on)=>{
 dialogStatus(on?'connected':'idle',on?'Robot connected':'Disconnected',s);syncConnection();
});
async function checkSupport(){
 const token=++supportCheck;support=bluetoothSupport();syncConnection();
 if(connection.control||connecting)return;
 dialogStatus(support.ok?'idle':'error',support.title,support.message);
 if(!support.ok)return;
 try{
  const bluetooth=navigator.bluetooth;
  if(typeof bluetooth.getAvailability==='function'&&!await bluetooth.getAvailability()&&token===supportCheck&&!connecting&&!connection.control){
   dialogStatus('error','Bluetooth adapter not reported','The browser reports no available Bluetooth adapter. Enable Bluetooth and retry scanning, or use another supported device.');
  }
 }catch{ /* scanning still allowed when availability is unknown */ }
}
$('connect').onclick=()=>{
 const dialog=$('connectionDialog');if(!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
 if(!connection.control&&!connecting)checkSupport();else syncConnection();
};
function closeDialog(){const dialog=$('connectionDialog');if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}
$('closeConnection').onclick=closeDialog;$('doneConnection').onclick=closeDialog;$('retrySupport').onclick=checkSupport;
$('disconnectRobot').onclick=()=>connection.disconnect();
$('scanRobot').onclick=async()=>{
 if(connection.control||connecting||!support.ok)return;connecting=true;++supportCheck;syncConnection();
 dialogStatus('scanning','Scanning for robot','Choose RANGOLI_V2_DIAG in the Bluetooth device chooser.');
 try{
  await connection.connect(message=>dialogStatus('scanning','Connecting to robot',message));
 }catch(e){dialogStatus('error','Connection not completed',connectionError(e));}
 finally{connecting=false;syncConnection();}
};
$('stopRobot').onclick=async()=>{
 if(clearing)return;clearing=true;syncConnection();$('connectionStatus').textContent='Clearing diagnostic buffer…';
 try{await connection.stop();}catch(e){$('connectionStatus').textContent=e.message;}finally{clearing=false;syncConnection();}
};
$('transfer').onclick=async()=>{
 if(!result||transferring||clearing)return;
 transferring=true;syncConnection();try{await connection.transfer(result.paths,p=>{$('connectionStatus').textContent='Transferring diagnostic data: '+p+'%';});}
 catch(e){if(!clearing)$('connectionStatus').textContent=e.message;}
 finally{transferring=false;syncConnection();}
};
function ask(type,payload){
 if(worker)throw Error('Processing is already running.');
 const active=new Worker(new URL('./worker.mjs?v=8',import.meta.url),{type:'module'}),id=++serial;worker=active;
 return new Promise((resolve,reject)=>{
  let finished=false;const timeout=setTimeout(()=>finish(Error('Processing took too long. Try a simpler design or lower raster resolution.')),30000);
  function finish(error,value){if(finished)return;finished=true;clearTimeout(timeout);active.terminate();if(worker===active)worker=null;error?reject(error):resolve(value);}
  active.onmessage=({data})=>{if(data.id===id)finish(data.error?Error(data.error):null,data.result);};active.onerror=e=>finish(Error(e.message||'Worker unavailable'));
  active.onmessageerror=()=>finish(Error('Processing result could not be read.'));try{active.postMessage({id,type,...payload});}catch(e){finish(e);}
 });
}
const fieldNames={width:'drawing width',height:'drawing height',speed:'drawing speed',travelSpeed:'dry travel speed',turnRate:'turn rate',wheelRadius:'wheel contact radius',casterRadius:'caster contact radius',casterForward:'caster offset',powderFlow:'measured powder flow',lineWidth:'deposited line width',error:'position error',feature:'minimum feature size',track:'wheel track',forward:'nozzle forward offset',left:'nozzle lateral offset',tolerance:'geometry tolerance'};
const n=id=>{const a=$(id),v=a.valueAsNumber;if(!Number.isFinite(v)||!a.checkValidity()){if(a.closest('details'))a.closest('details').open=true;a.reportValidity();throw Error('Check the '+fieldNames[id]+'.');}return v;};
function readSettings(){return {width:n('width')*FT,height:n('height')*FT,speed:n('speed'),travelSpeed:n('travelSpeed'),turnRate:n('turnRate'),powderFlow:$('powderFlow').value===''?null:n('powderFlow'),calibration:{lineWidth:n('lineWidth'),error:n('error'),minFeature:n('feature')},geometry:{track:n('track'),forward:n('forward'),left:n('left'),wheelRadius:n('wheelRadius'),casterRadius:n('casterRadius'),casterForward:n('casterForward')},simplify:$('simplify').checked,tolerance:n('tolerance'),gate};}
function setBusy(on){
 busy=on;for(const id of controls)$(id).disabled=on;for(const b of document.querySelectorAll('#gate button,[data-size],[data-preset]'))b.disabled=on;
 $('analyze').innerHTML=on?'Processing…':'Analyze design <span aria-hidden="true">→</span>';syncConnection();
}
function setView(next){view=next;for(const b of $('viewMode').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.view===view);render();}
function setZoom(next){zoom=Math.max(.75,Math.min(2.5,Math.round(next*100)/100));$('zoomReset').textContent=Math.round(zoom*100)+'%';$('zoomOut').disabled=zoom<=.75;$('zoomIn').disabled=zoom>=2.5;render();}
$('zoomOut').onclick=()=>setZoom(zoom-.25);$('zoomIn').onclick=()=>setZoom(zoom+.25);$('zoomReset').onclick=()=>setZoom(1);
function overlay(state,title='',sub=''){
 const el=$('canvasEmpty');el.hidden=state==='ready';el.classList.toggle('loading',state==='loading');$('canvasMessage').textContent=title;$('canvasSub').textContent=sub;
}
function stopPlayback(reset=true){playing=false;++playToken;if(reset){playTime=0;frameIndex=0;$('progress').value=0;$('progressPercent').textContent='0%';}$('pause').disabled=true;}
function invalidate({clear=false}={}){
 stopPlayback();result=null;config=null;if(clear){shown=null;shownConfig=null;}
 for(const id of ['play','pause','stop','resize','export','transfer'])$(id).disabled=true;
 $('play').textContent='▶ Simulate';$('progressLabel').textContent='Needs analysis';$('verdict').className='verdict pending';$('verdict').textContent='Settings changed. Analyze to update the plan.';
 $('riskVerdict').className='verdict pending';$('riskVerdict').textContent='Analyze to update powder-contact estimates.';$('riskAdvice').textContent='Analyze to compare routes.';
 $('canvasState').textContent=shown?'Previous preview — settings changed':'Analysis needed';overlay(shown?'ready':'idle','Ready for a pattern','Analyze to generate a drawing preview');
 for(const id of ['recommendation','gap','issues','operating','mDraw','mTravel','mTime','mRisk','strokeCount','timingBreakdown','powderEstimate','totalTravel','riskArea','riskFraction','riskDuration','riskParts','riskPhases','riskImprovement','riskRoute'])$(id).textContent='—';$('simplificationInfo').textContent='Analyze to update simplification results.';
 $('warnings').replaceChildren(Object.assign(document.createElement('li'),{textContent:'Analyze the current settings before reviewing.'}));render();
}
async function analyze(){
 if(busy)return;invalidate();setBusy(true);$('verdict').textContent='Analyzing geometry and movement…';$('canvasState').textContent='Analyzing';overlay('loading','Analyzing pattern…','Comparing wheel-clearance routes and estimating movement');
 try{
  config=readSettings();
  result=await ask('analyze',{paths:input.paths,...config});
  shown=result;shownConfig=config;update();overlay('ready');render();
 }catch(e){
  result=null;config=null;$('verdict').className='verdict warn';$('verdict').textContent=e.message;
  $('riskVerdict').className='verdict warn';$('riskVerdict').textContent='Route assessment unavailable.';
  $('canvasState').textContent=shown?'Previous preview — analysis failed':'Analysis failed';overlay(shown?'ready':'idle','Could not analyze pattern',e.message);render();
 }finally{setBusy(false);}
}
async function raster(file){
 const bitmap=await createImageBitmap(file);try{
  const lim=Number($('resolution').value),scale=Math.min(1,lim/Math.max(bitmap.width,bitmap.height)),w=Math.max(3,Math.round(bitmap.width*scale)),h=Math.max(3,Math.round(bitmap.height*scale));
  const cn=document.createElement('canvas');cn.width=w;cn.height=h;const c=cn.getContext('2d',{willReadFrequently:true});c.drawImage(bitmap,0,0,w,h);
  return await ask('raster',{pixels:c.getImageData(0,0,w,h).data,width:w,height:h,options:{polarity:$('polarity').value}});
 }finally{bitmap.close();}
}
const presetCards=[...document.querySelectorAll('[data-preset]')];
function markPreset(key){for(const b of presetCards)b.setAttribute('aria-pressed',String(b.dataset.preset===key));}
function updateFileLabel(name,type){$('fileName').textContent=name;$('fileName').title=name;$('fileType').textContent=type;$('previewSource').textContent=name;}
async function importFile(f){
 if(!f||busy)return;setBusy(true);stopPlayback();$('canvasState').textContent='Importing pattern';overlay('loading','Importing pattern…','Your file stays on this device');
 try{
  if(f.size>8*1024*1024)throw Error('File exceeds the 8 MB limit.');
  const svg=f.name.toLowerCase().endsWith('.svg');let next;
  if(svg){next=readSVG(await f.text());loadedRaster=null;}
  else if(/\.(png|jpe?g|webp)$/i.test(f.name)){next=await raster(f);loadedRaster=f;}
  else throw Error('Choose SVG, PNG, JPEG or WebP.');
  input={...next,source:f.name};markPreset(null);updateFileLabel(f.name,svg?'SVG':'Raster');invalidate({clear:true});setView('selected');setZoom(1);
 }catch(e){
  $('verdict').className='verdict warn';$('verdict').textContent='Import failed: '+e.message+' Previous pattern retained.';$('canvasState').textContent=shown?'Previous pattern retained':'Import failed';overlay(shown?'ready':'idle','Could not import pattern',e.message);
  $('file').value='';if(result){$('play').disabled=false;$('stop').disabled=false;}setBusy(false);return;
 }
 $('file').value='';setBusy(false);await analyze();
}
$('file').onchange=()=>importFile($('file').files[0]);
for(const event of ['dragenter','dragover'])$('dropzone').addEventListener(event,e=>{e.preventDefault();if(!busy)$('dropzone').classList.add('drag-over');});
for(const event of ['dragleave','drop'])$('dropzone').addEventListener(event,e=>{e.preventDefault();$('dropzone').classList.remove('drag-over');});
$('dropzone').addEventListener('drop',e=>{if(!busy)importFile(e.dataTransfer.files[0]);});
for(const b of presetCards)b.onclick=()=>{if(busy)return;input=getPreset(b.dataset.preset);markPreset(b.dataset.preset);loadedRaster=null;$('file').value='';updateFileLabel(input.source,'Sample');invalidate({clear:true});setView('selected');setZoom(1);analyze();};
async function retrace(){
 if(!loadedRaster||busy)return;invalidate();setBusy(true);overlay('loading','Tracing raster strokes…','Converting the image to a centreline drawing');
 try{input={...await raster(loadedRaster),source:loadedRaster.name};invalidate({clear:true});}catch(e){$('verdict').className='verdict warn';$('verdict').textContent=e.message;overlay(shown?'ready':'idle','Could not retrace pattern',e.message);setBusy(false);return;}
 setBusy(false);await analyze();
}
for(const id of ['polarity','resolution'])$(id).onchange=retrace;
function setGate(next,{resetWidth=true}={}){gate=next;for(const b of $('gate').querySelectorAll('button'))b.setAttribute('aria-pressed',Number(b.dataset.gate)===gate);if(resetWidth)$('lineWidth').value=gate+1;}
for(const b of $('gate').querySelectorAll('button'))b.onclick=()=>{setGate(Number(b.dataset.gate));invalidate();};
function syncSizes(){for(const b of document.querySelectorAll('[data-size]'))b.setAttribute('aria-pressed',Number(b.dataset.size)===$('width').valueAsNumber&&Number(b.dataset.size)===$('height').valueAsNumber);}
for(const b of document.querySelectorAll('[data-size]'))b.onclick=()=>{$('width').value=$('height').value=b.dataset.size;syncSizes();analyze();};
for(const b of $('viewMode').querySelectorAll('button'))b.onclick=()=>{if(playing&&b.dataset.view!=='motion'){stopPlayback(false);$('progressLabel').textContent='Paused';$('play').disabled=!result;$('play').textContent='▶ Resume';}setView(b.dataset.view);};
for(const id of ['width','height','speed','travelSpeed','turnRate','wheelRadius','casterRadius','casterForward','powderFlow','lineWidth','error','feature','track','forward','left','simplify','tolerance'])$(id).oninput=()=>{$('tolText').textContent=$('tolerance').value+' mm';syncSizes();invalidate();};
$('analyze').onclick=analyze;$('applySimplify').onclick=analyze;
$('resetSettings').onclick=()=>{
 const retraceNeeded=loadedRaster&&($('polarity').value!==defaults.polarity||$('resolution').value!==defaults.resolution);
 for(const [key,val] of Object.entries(defaults))$(key).value=val;$('simplify').checked=false;setGate(4,{resetWidth:false});$('tolText').textContent=defaults.tolerance+' mm';syncSizes();setZoom(1);setView('selected');retraceNeeded?retrace():analyze();
};
function recommend(){const s=result?.analysis.requiredScale;if(!Number.isFinite(s))return null;const roundUp=x=>Math.max(2,Math.ceil((x-1e-8)*10)/10);return [roundUp(config.width/FT*s),roundUp(config.height/FT*s)];}
$('resize').onclick=()=>{const rec=recommend();if(rec&&rec.every(x=>x<=30)){$('width').value=rec[0];$('height').value=rec[1];syncSizes();analyze();}};
const fmt=n=>n.toLocaleString(undefined,{maximumFractionDigits:1});
const duration=s=>Math.floor(Math.round(s)/60)+'m '+Math.round(s)%60+'s';
function update(){
 const a=result.analysis,p=result.simulation,rec=recommend();
 $('verdict').className='verdict '+(a.status==='pass'?'pass':'warn');$('verdict').textContent=a.incomplete?'Analysis incomplete — simplify and recheck.':a.status==='resize'?'Details may be too close. Resize or simplify.':'Estimated stroke spacing passes. Physical feasibility is not verified.';
 $('canvasState').textContent=a.incomplete?'Partial analysis':a.status==='resize'?'Review spacing':p.risky?'Powder contact predicted':'Preview ready';
 $('recommendation').textContent=rec?rec.map(x=>x.toFixed(1)).join(' × ')+' ft'+(a.incomplete?' (partial)':''):'Unknown';
 $('gap').textContent=fmt(a.gap)+' mm';$('issues').textContent=(a.issues.length>=150?'150+':a.issues.length)+' flagged';
 const b=p.operatingBounds;$('operating').textContent=fmt((b.maxX-b.minX)/FT)+' × '+fmt((b.maxY-b.minY)/FT)+' ft';$('strokeCount').textContent=String(result.paths.length);
 $('mDraw').textContent=fmt(p.drawLength/1000)+' m';$('mTravel').textContent=fmt(p.travelLength/1000)+' m';$('mTime').textContent=duration(p.elapsed);$('mRisk').textContent=String(p.crossings);
 $('totalTravel').textContent=fmt((p.drawLength+p.travelLength)/1000)+' m';
 $('timingBreakdown').textContent=[p.phaseTime.draw,p.phaseTime.travel,p.phaseTime.turn].map(duration).join(' / ');
 $('powderEstimate').textContent=config.powderFlow===null?'Flow not measured':fmt(config.powderFlow*p.phaseTime.draw)+' g';
 const pc=p.powderContact,rs=p.routeSearch;
 $('riskVerdict').className='verdict '+(p.risky?'warn':'pass');
 $('riskVerdict').textContent=p.risky?'Powder contact predicted — no contact-free route found.':'No contact detected in this model — not physically verified.';
 $('riskArea').textContent=fmt(pc.areaMm2/100)+' cm²';
 $('riskFraction').textContent=fmt(pc.fraction*100)+'%';
 $('riskDuration').textContent=duration(p.contactTime);
 $('riskParts').textContent=[p.partEvents.left,p.partEvents.right,p.partEvents.caster].join(' / ');
 $('riskPhases').textContent=[p.phaseEvents.draw,p.phaseEvents.travel,p.phaseEvents.turn].join(' / ');
 $('riskImprovement').textContent=rs.baselineCells?fmt((1-pc.affectedCells/rs.baselineCells)*100)+'% fewer modeled cells':'Direct route had no contact';
 $('riskRoute').textContent=rs.tried+' / '+p.detours+(rs.limited?' (bounded)':'');
 $('riskAdvice').textContent=p.risky?'Try a larger drawing or simpler design, then analyze again. Orange marks in Robot view show modeled contact; percentages are not measured damage.':'Orange marks in Robot view indicate modeled contact if present. Clearance and speed still require supervised physical validation.';
 $('resize').disabled=!rec||a.requiredScale<=1.00001||a.incomplete||rec.some(x=>x>30);
 const s=result.simplification;$('simplificationInfo').textContent=s?s.removed+' removed strokes · '+s.pointsBefore+' → '+s.pointsAfter+' points · '+fmt(s.maxDeviation)+' mm retained-vertex deviation. Compare original.':'Original preserved; no simplification applied.';
 const notes=[...input.warnings,'Geometry and deposited line widths are provisional until physical calibration.','Spacing is heuristic: review crossings, joins, curves and flagged samples.',p.risky?'No contact-free route found in this bounded search. Speed changes alone do not remove geometric contact.':'No contact detected in this approximate preview; physical results can differ.','Contact estimates use conservative 4 mm grid cells and circular wheel/caster footprints with position uncertainty. Actual smudging is not measured.','Operating bounds can extend beyond the drawing area. Check free floor space; the model starts on a blank floor at the first stroke and does not include docking or exit.','Simulation includes gate-off turning/repositioning between straight segments. Actual curvature tracking and gate timing are not implemented.',...(rec?.some(x=>x>30)?['Estimated size exceeds the 30 ft UI limit. Try simplifying.']:[])];
 $('warnings').replaceChildren(...notes.map(text=>Object.assign(document.createElement('li'),{textContent:text})));$('play').disabled=false;$('stop').disabled=false;$('export').disabled=false;syncConnection();$('progressLabel').textContent='Ready';
}
function render(){
 preview.draw(shown,shownConfig,view,frameIndex,zoom);
 if(!shown||!shownConfig){$('workspaceSize').textContent='—';$('canvasInfo').textContent='Upload artwork or load a sample';return;}
 const c=shownConfig;$('workspaceSize').textContent=fmt(c.width/FT)+' × '+fmt(c.height/FT)+' ft';$('canvasInfo').textContent=fmt(c.width/FT)+' × '+fmt(c.height/FT)+' ft · '+(view==='motion'?'Estimated motion':view==='original'?'Original strokes':'Planned strokes')+' · '+c.gate+' mm gate';
}
$('play').onclick=()=>{
 if(!result||playing)return;if(playTime>=result.simulation.elapsed){playTime=0;frameIndex=0;}
 setView('motion');playing=true;const token=++playToken;last=performance.now();$('play').disabled=true;$('pause').disabled=false;
 requestAnimationFrame(now=>tick(now,token));
};
$('pause').onclick=()=>{stopPlayback(false);$('progressLabel').textContent='Paused';$('play').disabled=!result;$('play').textContent='▶ Resume';};
$('stop').onclick=()=>{stopPlayback();$('progressLabel').textContent='Ready';$('play').textContent='▶ Simulate';$('play').disabled=!result;render();};
function tick(now,token){
 if(!playing||!result||token!==playToken)return;const p=result.simulation;
 playTime=Math.min(p.elapsed,playTime+Math.min(.2,Math.max(0,now-last)/1000)*Number($('rate').value));last=now;
 while(frameIndex+1<p.frames.length&&p.frames[frameIndex+1].t<=playTime)frameIndex++;
 $('progress').value=p.elapsed?playTime/p.elapsed*100:100;$('progressPercent').textContent=Math.round($('progress').value)+'%';$('progressLabel').textContent='Simulating';render();
 if(playTime>=p.elapsed){stopPlayback(false);$('play').disabled=false;$('play').textContent='▶ Replay';$('progressLabel').textContent='Complete';}
 else requestAnimationFrame(t=>tick(t,token));
}
$('export').onclick=()=>{
 if(!result)return;
 const file={format:'rangoli-simulation-v2',real_motion_enabled:false,source:input.source,configuration:config,paths_mm:result.paths,analysis:result.analysis,simulation:{draw_mm:result.simulation.drawLength,travel_mm:result.simulation.travelLength,time_s:result.simulation.elapsed,estimated_contact_events:result.simulation.crossings,powder_contact:result.simulation.powderContact,contact_time_s:result.simulation.contactTime,phase_time_s:result.simulation.phaseTime,phase_contact_time_s:result.simulation.phaseRiskTime,contact_episodes_by_part:result.simulation.partEvents,contact_episodes_by_phase:result.simulation.phaseEvents,route_search:result.simulation.routeSearch,operating_bounds_mm:result.simulation.operatingBounds,estimated_powder_g:config.powderFlow===null?null:config.powderFlow*result.simulation.phaseTime.draw},note:'Simulation only; not executable robot commands.'};
 const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='rangoli-simulation.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
if('ResizeObserver'in window)new ResizeObserver(render).observe($('canvas'));else window.addEventListener('resize',render);
function network(){ $('onlineState').textContent=navigator.onLine?'Website online':'Offline';}
window.addEventListener('online',network);window.addEventListener('offline',network);network();
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
async function boot(){
 setBusy(true);overlay('loading','Preparing workspace…','Loading your robot’s simulation baseline');
 try{const r=await fetch('./hardware.json',{signal:AbortSignal.timeout(4000)});if(r.ok){const h=await r.json(),g=h.geometry_mm;if(g){defaults.track=g.wheel_track??g.wheel_track_estimate??212;defaults.forward=g.nozzle_offset_forward??g.nozzle_offset_forward_estimate??-48;defaults.left=g.nozzle_offset_left??g.nozzle_offset_left_estimate??8;defaults.wheelRadius=g.wheel_contact_radius??g.wheel_contact_radius_estimate??23;defaults.casterRadius=g.caster_contact_radius??g.caster_contact_radius_estimate??10;defaults.casterForward=g.caster_offset_forward??g.caster_offset_forward_estimate??84;}}}catch{}
 for(const k of ['track','forward','left','wheelRadius','casterRadius','casterForward'])$(k).value=defaults[k];setBusy(false);syncSizes();analyze();
}
function drawMotif(canvas,paths,color='#29362c',lineWidth=2.5){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const points=paths.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const scale=Math.min((w-14)/(maxX-minX),(h-14)/(maxY-minY)),ox=w/2-(minX+maxX)*scale/2,oy=h/2-(minY+maxY)*scale/2;
 c.clearRect(0,0,w,h);c.strokeStyle=color;c.lineWidth=lineWidth;c.lineCap='round';c.lineJoin='round';
 for(const path of paths){c.beginPath();c.moveTo(ox+path[0][0]*scale,oy+path[0][1]*scale);for(const [x,y] of path.slice(1))c.lineTo(ox+x*scale,oy+y*scale);c.stroke();}
}
for(const canvas of document.querySelectorAll('[data-motif]'))drawMotif(canvas,getPreset(canvas.dataset.motif).paths,canvas.classList.contains('ornament')?'#6b826f':'#29362c',canvas.classList.contains('ornament')?2:3);
// A simple original lotus brand mark, independent from the drawable preset.
const mark=$('brandMark'),m=mark.getContext('2d');
m.strokeStyle='#30473b';m.lineWidth=3.6;m.lineCap='round';m.lineJoin='round';
m.beginPath();m.moveTo(56,91);m.bezierCurveTo(26,68,37,40,56,16);m.bezierCurveTo(75,40,86,68,56,91);m.stroke();
for(const side of [-1,1]){m.save();m.translate(56,91);m.scale(side,1);m.beginPath();m.moveTo(0,0);m.bezierCurveTo(30,-9,38,-30,30,-57);m.bezierCurveTo(12,-54,4,-42,0,-32);m.stroke();m.beginPath();m.moveTo(0,0);m.bezierCurveTo(25,6,44,-7,51,-23);m.bezierCurveTo(38,-29,28,-26,20,-20);m.stroke();m.restore();}
syncConnection();boot();
