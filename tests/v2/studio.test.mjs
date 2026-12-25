import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fit,feasibility,planBest,simplify,MIN_SIDE,validatePaths} from '../../docs/studio/geometry.mjs';
import {getPreset} from '../../docs/studio/presets.mjs';
import {viewTransform} from '../../docs/studio/preview.mjs';
import {RobotConnection,bluetoothSupport,connectionError,DEVICE_NAME,SERVICE,STATUS,CONTROL} from '../../docs/studio/ble.mjs';
import {parseD} from '../../docs/studio/svg.mjs';
test('all three built-in designs produce finite plans',()=>{
 for(const key of ['flower','kolam','mandala']){
  const model=getPreset(key);validatePaths(model.paths);const p=fit(model.paths,MIN_SIDE,MIN_SIDE);
  const a=feasibility(p);assert.ok(Number.isFinite(a.requiredScale));
  const s=planBest(p,{track:212,forward:-48,left:8});assert.ok(s.elapsed>0&&s.drawLength>0&&s.frames.length<=100000);
 }
});
test('downloadable SVG contains all original sample paths',()=>{
 const source=fs.readFileSync(new URL('../../docs/samples/lotus.svg',import.meta.url),'utf8');
 const paths=[...source.matchAll(/<path d="([^"]+)"/g)].map(m=>parseD(m[1]));
 assert.equal(paths.length,getPreset('flower').paths.length);assert.ok(paths.every(p=>p.length===1&&p[0].segments.length>=2));
});
test('preview scale and center finite at tiny and large sizes',()=>{
 const ext={minX:-50,minY:0,maxX:610,maxY:610};
 for(const [w,h] of [[10,10],[320,335],[1000,550]]){
  const tr=viewTransform(w,h,ext);assert.ok(tr.scale>0);assert.ok([tr.scale,tr.ox,tr.oy].every(Number.isFinite));assert.ok(Math.abs(tr.ox+280*tr.scale-w/2)<1e-9);
 }
});
test('fit and simplify preserve valid geometry at alternate sizes',()=>{
 const p=fit(getPreset('mandala').paths,MIN_SIDE,MIN_SIDE*1.5);const s=simplify(p,2,8);assert.ok(s.paths.length);assert.ok(s.pointsAfter<=s.pointsBefore);assert.doesNotThrow(()=>validatePaths(s.paths));
});
test('BLE clear waits for active chunk and cancels transfer',async()=>{
 const events=[];const c=new RobotConnection(()=>{});let release,begin=true;
 c.control={writeValueWithResponse:async(bytes)=>{events.push(bytes[0]);if(begin){begin=false;await new Promise(r=>release=r);}}};
 c.status={readValue:async()=>new TextEncoder().encode('R2:LOCKED')};
 const transfer=c.transfer([[[0,0],[10,10]]]);const failure=assert.rejects(transfer,/cancelled/);
 const clear=c.stop();assert.deepEqual(events,[66]);release();await failure;await clear;
 assert.deepEqual(events,[66,83]);assert.equal(c.pending,null);
});
test('studio HTML contains unique IDs, module entry and sample downloads',()=>{
 const html=fs.readFileSync(new URL('../../docs/index.html',import.meta.url),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(ids.length,new Set(ids).size);
 for(const id of ['file','canvas','analyze','verdict','play','export','connect','stopRobot','connectionDialog','scanRobot','dialogStatus','preset','zoomIn','resetSettings'])assert.ok(ids.includes(id),id);
 assert.match(html,/samples\/lotus\.svg/);assert.match(html,/samples\/lotus\.png/);assert.match(html,/type="module" src="\.\/studio\/main\.mjs(?:\?v=\d+)?"/);
});
test('offline manifest includes each shipped module and download',()=>{
 const sw=fs.readFileSync(new URL('../../docs/sw.js',import.meta.url),'utf8');
 const paths=['main.mjs','preview.mjs','presets.mjs','geometry.mjs','worker.mjs','ble.mjs','raster.mjs','svg.mjs','protocol.mjs'];
 for(const path of paths)assert.ok(sw.includes('./studio/'+path),path);
 assert.ok(sw.includes('./samples/lotus.svg'));assert.ok(sw.includes('./samples/lotus.png'));
});
import {inflateSync} from 'node:zlib';
import {rasterPaths,cleanJunctions} from '../../docs/studio/raster.mjs';
// Decoder limited to the repository's 8-bit, RGB, noninterlaced PNG test fixture.
function decodeFixturePNG(buffer){
 let cursor=8,w,h;const chunks=[];
 while(cursor<buffer.length){const n=buffer.readUInt32BE(cursor),t=buffer.toString('ascii',cursor+4,cursor+8),data=buffer.subarray(cursor+8,cursor+8+n);cursor+=12+n;
  if(t==='IHDR'){w=data.readUInt32BE(0);h=data.readUInt32BE(4);assert.equal(data[8],8);assert.equal(data[9],2);assert.equal(data[12],0);}
  else if(t==='IDAT')chunks.push(data);else if(t==='IEND')break;
 }
 const bytes=inflateSync(Buffer.concat(chunks)),stride=w*3,raw=Buffer.alloc(stride*h);let si=0;
 for(let y=0;y<h;y++){const f=bytes[si++];for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=3?raw[i-3]:0,b=y?raw[i-stride]:0,c=y&&x>=3?raw[i-stride-3]:0,p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);const d=f===0?0:f===1?a:f===2?b:f===3?Math.floor((a+b)/2):pa<=pb&&pa<=pc?a:pb<=pc?b:c;raw[i]=(bytes[si++]+d)&255;}}
 const rgba=new Uint8ClampedArray(w*h*4);for(let i=0;i<w*h;i++)rgba.set([raw[3*i],raw[3*i+1],raw[3*i+2],255],4*i);return {rgba,w,h};
}
test('downloadable black-white lotus PNG traces to eleven clean strokes',()=>{
 const {rgba,w,h}=decodeFixturePNG(fs.readFileSync(new URL('../../docs/samples/lotus.png',import.meta.url)));
 const r=rasterPaths(rgba,w,h);assert.equal(r.paths.length,11);assert.ok(r.warnings.some(w=>w.includes('pixel artifacts')));
 const p=fit(r.paths,MIN_SIDE,MIN_SIDE);assert.equal(feasibility(p).status,'pass');
});
test('isolated short raster stroke is not discarded as junction noise',()=>{
 assert.deepEqual(cleanJunctions([[10,11],[90,91,92,93]],100),{chains:[[10,11],[90,91,92,93]],removed:0});
});

test('Bluetooth support detection and actionable errors',()=>{
 assert.equal(bluetoothSupport(false,{}).title,'Secure connection required');
 assert.equal(bluetoothSupport(true,{}).title,'Bluetooth not supported here');
 assert.equal(bluetoothSupport(true,{requestDevice(){}}).ok,true);
 assert.match(connectionError({name:'NotFoundError'}),/No matching robot/);
 assert.match(connectionError({name:'NetworkError'}),/disconnected/);
});
test('BLE discovery verifies service and diagnostic lock before accepting connection',async()=>{
 const previousSecure=Object.getOwnPropertyDescriptor(globalThis,'isSecureContext'),previousNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
 const messages=[],stages=[];let request,device,handler;
 const status={readValue:async()=>new TextEncoder().encode('R2:LOCKED')},control={};
 const gatt={connected:false,connect:async()=>{gatt.connected=true;return {getPrimaryService:async(uuid)=>{assert.equal(uuid,SERVICE);return {getCharacteristic:async(id)=>id===STATUS?status:id===CONTROL?control:null};}};},disconnect:()=>{gatt.connected=false;handler?.();}};
 device={name:DEVICE_NAME,gatt,addEventListener:(name,callback)=>{assert.equal(name,'gattserverdisconnected');handler=callback;}};
 try{
  Object.defineProperty(globalThis,'isSecureContext',{configurable:true,value:true});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{bluetooth:{requestDevice:async(options)=>{request=options;return device;}}}});
  const c=new RobotConnection((message,on)=>messages.push({message,on}));
  await c.connect(message=>stages.push(message));assert.equal(c.control,control);assert.equal(messages.at(-1).on,true);
  assert.deepEqual(request,{filters:[{services:[SERVICE]},{name:DEVICE_NAME}],optionalServices:[SERVICE]});assert.match(stages.at(-1),/Verifying/);
  c.disconnect();assert.equal(c.control,null);assert.equal(messages.at(-1).on,false);
 }finally{if(previousSecure)Object.defineProperty(globalThis,'isSecureContext',previousSecure);else delete globalThis.isSecureContext;if(previousNavigator)Object.defineProperty(globalThis,'navigator',previousNavigator);else delete globalThis.navigator;}
});
test('Bluetooth connection modal replaces hidden footer error',()=>{
 const html=fs.readFileSync(new URL('../../docs/index.html',import.meta.url),'utf8');assert.ok(!html.includes('Local processing · No paid backend · Hardware validation pending'));assert.match(html,/<dialog id="connectionDialog"/);assert.match(html,/id="scanRobot"/);
});

test('approved two-column robot layout retains functional controls, sample cards and progress',()=>{
 const html=fs.readFileSync(new URL('../../docs/index.html',import.meta.url),'utf8');
 assert.match(html,/<title>Rangoli Robot — Team 12<\/title>/);
 assert.ok(!html.includes('Rangoli Studio'));
 assert.ok(html.indexOf('id="workspace"')<html.indexOf('id="design"'));
 assert.deepEqual([...html.matchAll(/data-preset="([^"]+)"/g)].map(m=>m[1]),['flower','kolam','mandala']);
 for(const id of ['file','preset','progress','progressPercent','progressLabel','workspaceSize','width','height','analyze','connect','resize','export','simplify','transfer','stopRobot'])
  assert.ok(html.includes('id="'+id+'"'),id);
 for(const n of [3,4,5])assert.ok(html.includes('data-gate="'+n+'"'));
 const main=fs.readFileSync(new URL('../../docs/studio/main.mjs',import.meta.url),'utf8');
 assert.match(main,/for\(const b of presetCards\)b\.onclick/);
 assert.match(main,/markPreset\(null\)/);
 assert.match(main,/progressPercent/);
});
test('cache version matches the changed module and stylesheet URLs',()=>{
 const html=fs.readFileSync(new URL('../../docs/index.html',import.meta.url),'utf8');
 const main=fs.readFileSync(new URL('../../docs/studio/main.mjs',import.meta.url),'utf8');
 const sw=fs.readFileSync(new URL('../../docs/sw.js',import.meta.url),'utf8');
 for(const match of html.matchAll(/(?:href|src)="(\.\/studio\/[^"]+\?v=\d+)"/g))assert.ok(sw.includes(match[1]),match[1]);
 for(const match of main.matchAll(/from '(\.\/[^']+\?v=\d+)'/g))assert.ok(sw.includes('./studio/'+match[1].slice(2)),match[1]);
});

test('each built-in pattern has adequate estimated spacing at the default 2 ft area',()=>{
 for(const key of ['flower','kolam','mandala'])assert.equal(feasibility(fit(getPreset(key).paths,MIN_SIDE,MIN_SIDE)).status,'pass',key);
});

test('powder contact, timing and calibration controls are visible and invalidated',()=>{
 const html=fs.readFileSync(new URL('../../docs/index.html',import.meta.url),'utf8'),main=fs.readFileSync(new URL('../../docs/studio/main.mjs',import.meta.url),'utf8'),worker=fs.readFileSync(new URL('../../docs/studio/worker.mjs',import.meta.url),'utf8'),sw=fs.readFileSync(new URL('../../docs/sw.js',import.meta.url),'utf8');
 for(const id of ['riskVerdict','riskArea','riskFraction','riskDuration','riskParts','riskPhases','riskImprovement','riskRoute','riskAdvice','powderEstimate','timingBreakdown','totalTravel','travelSpeed','turnRate','wheelRadius','casterRadius','casterForward','powderFlow']){assert.ok(html.includes('id="'+id+'"'),id);assert.ok(main.includes("'"+id+"'"),id);}
 assert.match(main,/real_motion_enabled:false/);
 assert.match(main,/no contact-free route found/);
 assert.match(worker,/error:m.calibration.error/);
 assert.match(worker,/travelSpeed:m.travelSpeed/);
 assert.ok(sw.includes('./studio/worker.mjs?v=8')&&sw.includes('./studio/geometry.mjs?v=8'));
});

test('heritage frame is noninteractive, responsive and cached offline',()=>{
 const html=fs.readFileSync(new URL('../../docs/index.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../../docs/studio/studio.css',import.meta.url),'utf8');
 const sw=fs.readFileSync(new URL('../../docs/sw.js',import.meta.url),'utf8');
 assert.match(html,/class="ornaments temple-frame" aria-hidden="true"/);
 assert.ok(html.indexOf('</header>')<html.indexOf('class="ornaments temple-frame"'));
 assert.equal([...html.matchAll(/id="workspace"/g)].length,1);
 for(const text of ['RANGOLI ROBOT','Design and Development of an IoT Based Autonomous Rangoli Design Robot with Web Control','Potti Sriramulu Chalavadi Mallikarjunarao College of Engineering &amp; Technology (Autonomous)','Department of CSE (IoT) · Team Number: 12'])assert.ok(html.includes(text));
 assert.match(css,/border-image-source:url\("temple-frame\.webp"\)/);
 assert.match(css,/\.ornaments\s*\{[^}]*pointer-events:none/);
 assert.match(css,/\.temple-frame\s*\{[^}]*temple-frame\.webp/);
 assert.match(css,/@media\(max-width:1100px\)\s*\{\s*\.temple-frame\s*\{\s*display:none/);
 assert.ok(sw.includes('./studio/temple-frame.webp'));
 assert.ok(fs.statSync(new URL('../../docs/studio/temple-frame.webp',import.meta.url)).size<500000);
});

test('project heading is aligned with the left edge of the dashboard and remains readable on mobile',()=>{
 const css=fs.readFileSync(new URL('../../docs/studio/studio.css',import.meta.url),'utf8');
 assert.match(css,/\.top-inner \{ width:calc\(100% - 20vw\); max-width:1360px; justify-content:flex-start;/);
 assert.match(css,/\.brand \{ justify-content:flex-start; align-items:flex-start; text-align:left;/);
 assert.match(css,/\.brand-copy \{ border:0; padding:0; max-width:790px;/);
 assert.match(css,/\.top-inner \{ width:100%; padding:19px 22px 16px;/);
 assert.match(css,/\.brand-copy \.college,\.brand-copy \.department \{ font-size:12px; line-height:1.45;/);
});

test('heritage background and installed app share the same warm palette and balanced desktop frame',()=>{
 const html=fs.readFileSync(new URL('../../docs/index.html',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../../docs/studio/studio.css',import.meta.url),'utf8');
 const manifest=JSON.parse(fs.readFileSync(new URL('../../docs/manifest.webmanifest',import.meta.url),'utf8'));
 const cream=css.match(/--cream: (#[a-f0-9]{6});/i)[1].toLowerCase();
 assert.equal(manifest.background_color.toLowerCase(),cream);
 assert.equal(manifest.theme_color.toLowerCase(),cream);
 assert.equal(html.match(/name="theme-color" content="([^"]+)"/)[1].toLowerCase(),cream);
 assert.match(css,/\.temple-frame \{[^}]*mix-blend-mode:multiply/);
 assert.match(css,/\.temple-frame \{[^}]*1548px/);
 assert.match(css,/@media\(min-width:1250px\)[^]*?#brandMark \{ display:block; order:2;/);
});
