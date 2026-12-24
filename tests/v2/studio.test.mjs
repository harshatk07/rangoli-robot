import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fit,feasibility,planBest,simplify,MIN_SIDE,validatePaths} from '../../docs/studio/geometry.mjs';
import {getPreset} from '../../docs/studio/presets.mjs';
import {viewTransform} from '../../docs/studio/preview.mjs';
import {RobotConnection} from '../../docs/studio/ble.mjs';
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
 for(const id of ['file','canvas','analyze','verdict','play','export','connect','stopRobot','preset','zoomIn','resetSettings'])assert.ok(ids.includes(id),id);
 assert.match(html,/samples\/lotus\.svg/);assert.match(html,/samples\/lotus\.png/);assert.match(html,/type="module" src="\.\/studio\/main\.mjs"/);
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
