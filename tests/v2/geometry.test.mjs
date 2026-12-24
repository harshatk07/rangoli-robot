import test from 'node:test';import assert from 'node:assert/strict';
import {fit,feasibility,simplify,plan,planBest,nozzleAt,axleAt,segmentDistance,rdp,MIN_SIDE,sampleFlower} from '../../docs/studio/geometry.mjs';
import {parseD} from '../../docs/studio/svg.mjs';
import {rasterPaths} from '../../docs/studio/raster.mjs';
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
test('aspect ratio and minimum size',()=>{const p=fit([[[0,0],[10,20]]],MIN_SIDE,MIN_SIDE);close((p[0][1][1]-p[0][0][1])/(p[0][1][0]-p[0][0][0]),2);assert.throws(()=>fit([[[0,0],[1,1]]],500,610));});
test('parallel lines flag required separation',()=>{const a=feasibility([[[0,0],[100,0]],[[0,4],[100,4]]],{lineWidth:4,error:1,minFeature:3});assert.equal(a.status,'resize');close(a.requiredScale,1.5);assert.equal(feasibility([[[0,0],[100,0]],[[0,10],[100,10]]],{lineWidth:4,error:1,minFeature:3}).status,'pass');});
test('crossing lines not classified as parallel gap',()=>assert.equal(feasibility([[[0,0],[100,0]],[[50,-50],[50,50]]]).status,'pass'));
test('comparison budget produces incomplete rather than pass',()=>assert.equal(feasibility([[[0,0],[100,0]],[[0,4],[100,4]]],{maxComparisons:0}).status,'incomplete'));
test('small feature recommendation',()=>close(feasibility([[[0,0],[2,0]]],{minFeature:6}).requiredScale,3));
test('simplification preserves endpoints and original',()=>{const p=[[[0,0],[5,.2],[10,0]],[[3,3],[3.2,3.2]]],o=JSON.stringify(p),r=simplify(p,.5,1);assert.equal(r.removed,1);assert.deepEqual(r.paths,[[[0,0],[10,0]]]);close(r.maxDeviation,.2);assert.equal(JSON.stringify(p),o);});
test('RDP closed path stays closed',()=>{const r=simplify([[[0,0],[5,0],[5,5],[0,5],[0,0]]],99,0);assert.deepEqual(r.paths[0][0],r.paths[0].at(-1));assert.ok(r.paths[0].length>=4);});
test('nozzle offset round trip at arbitrary headings',()=>{const g={forward:-48,left:8,track:212};for(const h of [0,.3,Math.PI/2,-2,Math.PI]){const p=[15,70],out=nozzleAt(axleAt(p,h,g),g);close(out[0],p[0]);close(out[1],p[1]);}assert.deepEqual(nozzleAt({x:0,y:0,a:0},g),[-48,-8]);});
test('simulated straight segment matches nozzle path',()=>{const p=plan([[[0,0],[100,0],[100,100]]],{forward:-48,left:8,track:212});close(p.drawLength,200);assert.ok(p.frames.some(f=>!f.draw));const wet=p.frames.filter(f=>f.draw);for(const f of wet)assert.ok(Math.abs(f.nozzle[1])<1e-6||Math.abs(f.nozzle[0]-100)<1e-6);assert.ok(p.travelLength>0);});
test('alternative order never increases sampled risk count',()=>{const paths=[[[0,0],[160,0]],[[0,50],[160,50]],[[0,100],[160,100]]],g={forward:-48,left:8,track:212};assert.ok(planBest(paths,g).risky<=plan(paths,g).risky);});
test('SVG subpaths preserve relative moves and closure',()=>{const p=parseD('M10 10 l10 0 m5 5 l0 10 z');assert.equal(p.length,2);assert.deepEqual(p[1].start,[25,15]);assert.deepEqual(p[1].segments.at(-1).to,[25,15]);assert.equal(p[0].closed,false);assert.equal(p[1].closed,true);});
test('SVG smooth and arc commands preserve endpoints',()=>{const p=parseD('M0 0 C1 2 3 4 5 6 s2 2 4 0 q1 2 3 4 t3 0 A10 10 0 0 1 20 20');assert.match(p[0].segments[1].d,/C 7 8 7 8 9 6/);assert.deepEqual(p[0].segments.at(-1).to,[20,20]);assert.throws(()=>parseD('M 0'))});
function rasterFixture(invert=false){let w=48,h=48,d=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=(y>=22&&y<=26&&x>=5&&x<=42)?0:255;if(invert)v=255-v;d.set([v,v,v,255],(y*w+x)*4);}return rasterPaths(d,w,h);}
test('black and white raster strokes thin to one line',()=>{for(const invert of [false,true]){const r=rasterFixture(invert);assert.equal(r.paths.length,1);const p=r.paths[0];assert.ok(p.every(v=>Math.abs(v[1]-24)<=1));assert.ok(Math.abs(p.at(-1)[0]-p[0][0])>25);}});
test('invalid raster rejected',()=>assert.throws(()=>rasterPaths(new Uint8Array(4),1,1)));
test('sample pattern has finite result',()=>{const p=fit(sampleFlower(),MIN_SIDE,MIN_SIDE),r=feasibility(p);assert.equal(r.status,'pass');assert.ok(Number.isFinite(r.requiredScale));});
import {encodeSimulation,packets,fnv1a} from '../../docs/studio/protocol.mjs';
test('diagnostic BLE packets fit default MTU and preserve data/checksum',()=>{const data=encodeSimulation([[[0,0],[123.4,234.5]],[[0,8],[1,9]]]);const p=packets(data);assert.equal(p[0][0],66);assert.equal(new DataView(p[0].buffer).getUint32(1,true),data.length);assert.equal(new DataView(p[0].buffer).getUint32(5,true),fnv1a(data));assert.ok(p.every(x=>x.length<=20));assert.deepEqual(Uint8Array.from(p.slice(1,-1).flatMap(x=>Array.from(x.slice(3)))),data);assert.equal(p.at(-1)[0],69);assert.throws(()=>packets(new Uint8Array(32769)));});

test('isolated stroke has no modeled wheel/caster contact and preserves drawing length',()=>{
 const p=planBest([[[0,0],[100,0]]],{forward:-48,left:8,track:212});
 assert.equal(p.risky,0);assert.equal(p.powderContact.affectedCells,0);assert.equal(p.routeSearch.contactFree,true);assert.equal(p.routeSearch.limited,false);close(p.drawLength,100);
});
test('powder grid detects contact during drawing, dry travel and turns',()=>{
 const p=plan([[[0,0],[200,0]],[[0,106],[200,106]]],{forward:0,left:0,track:212});
 assert.ok(p.powderContact.affectedCells>0);assert.ok(p.powderContact.affectedCells<=p.powderContact.markedCells);
 close(p.powderContact.areaMm2,p.powderContact.affectedCells*p.powderContact.cellMm**2);
 assert.ok(p.powderContact.fraction>0&&p.powderContact.fraction<=1);
 assert.ok(p.partEvents.right>0);assert.ok(p.frames.some(f=>f.contactMask&2));
 for(const phase of ['draw','travel','turn']){assert.ok(p.phaseEvents[phase]>0);assert.ok(p.phaseRiskTime[phase]<=p.phaseTime[phase]+1e-9);}
 close(Object.values(p.phaseTime).reduce((a,b)=>a+b),p.elapsed);
 close(Object.values(p.phaseRiskTime).reduce((a,b)=>a+b),p.contactTime);
 assert.ok(p.powderContact.locations.length<=1400);
});
test('slower movement changes elapsed time but does not eliminate geometric powder contact',()=>{
 const paths=[[[0,0],[200,0]],[[0,106],[200,106]]],g={forward:0,left:0,track:212};
 const a=plan(paths,g,{speed:20,travelSpeed:40,turnRate:.7}),b=plan(paths,g,{speed:40,travelSpeed:80,turnRate:1.4});
 close(a.elapsed,2*b.elapsed);assert.equal(a.risky,b.risky);assert.equal(a.powderContact.affectedCells,b.powderContact.affectedCells);assert.deepEqual(a.partEvents,b.partEvents);close(a.contactTime,2*b.contactTime);
});
test('bounded route search finds fewer affected cells on a two-line fixture',()=>{
 const paths=[[[0,0],[200,0]],[[0,106],[200,106]]],g={forward:0,left:0,track:212};
 const p=planBest(paths,g);
 assert.ok(p.powderContact.affectedCells<p.routeSearch.baselineCells);assert.ok(p.risky<=p.routeSearch.baselineSamples);
 assert.ok(p.detours>0);assert.equal(p.routeSearch.contactFree,false);close(p.drawLength,400);
});
test('caster and uncertainty are included in modeled footprint',()=>{
 const paths=[[[0,0],[200,0]],[[100,-100],[100,100]]],g={forward:-48,left:8,track:212};
 const p=plan(paths,g,{error:0}),q=plan(paths,g,{error:10});
 assert.ok(q.powderContact.affectedCells>=p.powderContact.affectedCells);assert.ok(q.partEvents.caster>0);assert.ok(q.operatingBounds.maxX>=p.operatingBounds.maxX);
});
