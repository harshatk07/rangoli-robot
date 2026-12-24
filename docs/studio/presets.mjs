import {sampleFlower} from './geometry.mjs';
const ring=(radius,points=72,offset=0)=>Array.from({length:points+1},(_,i)=>[radius*Math.cos(i*2*Math.PI/points+offset),radius*Math.sin(i*2*Math.PI/points+offset)]);
const roundedLoop=(fn,points=96)=>Array.from({length:points+1},(_,i)=>fn(i*2*Math.PI/points));
function kolam(){
 const paths=[ring(12,24),ring(90,4),ring(105,4,Math.PI/4)];
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a);
  paths.push(roundedLoop(t=>{const x=31+21*Math.cos(t),y=15*Math.sin(2*t);return [x*ca-y*sa,x*sa+y*ca];},48));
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
