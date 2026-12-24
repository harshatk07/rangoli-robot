import {sampleFlower} from './geometry.mjs';
const ring=(radius,points=72,offset=0)=>Array.from({length:points+1},(_,i)=>[radius*Math.cos(i*2*Math.PI/points+offset),radius*Math.sin(i*2*Math.PI/points+offset)]);
const roundedLoop=(fn,points=96)=>Array.from({length:points+1},(_,i)=>fn(i*2*Math.PI/points));
function kolam(){
 // Original symmetric diamond-and-dot kolam. Separate the loops from the
 // center and frame so a dense ornamental sample does not force a huge area.
 const paths=[ring(14,4),ring(118,4)];
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
  paths.push(roundedLoop(t=>{const x=52+25*Math.cos(t),y=11*Math.sin(t)*(1-.22*Math.cos(t));return [x*ca-y*sa,x*sa+y*ca];},32));
  const d=a+Math.PI/4,cx=29*Math.cos(d),cy=29*Math.sin(d);
  paths.push(ring(4,20).map(([x,y])=>[x+cx,y+cy]));
 }
 return paths;
}
function mandala(){
 const paths=[ring(16,32),ring(32,8,Math.PI/8),ring(98,72),ring(108,12)];
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6,ca=Math.cos(a),sa=Math.sin(a);
  paths.push(roundedLoop(t=>{const x=62+24*Math.cos(t),y=9*Math.sin(t);return [x*ca-y*sa,x*sa+y*ca];},28));
 }
 return paths;
}
const definitions={flower:['Lotus rosette',sampleFlower],kolam:['Diamond kolam',kolam],mandala:['Geometric mandala',mandala]};
export function getPreset(key){const [source,make]=definitions[key]??definitions.flower;return {paths:make(),source,warnings:[]};}
