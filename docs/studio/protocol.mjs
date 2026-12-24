// Default ATT MTU allows writes of at most 20 bytes. RAM-only diagnostic transfer.
export const MAX_BYTES=32768;
export function fnv1a(bytes){let h=2166136261;for(const b of bytes)h=Math.imul(h^b,16777619)>>>0;return h;}
export function encodeSimulation(paths){
 // Minimal diagnostic binary format: path count, point count per path, x/y in tenths of mm.
 const points=paths.reduce((n,p)=>n+p.length,0),bytes=new Uint8Array(4+4*paths.length+8*points);
 if(bytes.length>MAX_BYTES)throw Error('Simulation plan exceeds the 32 KB diagnostic buffer. Simplify or enlarge tolerance.');
 const d=new DataView(bytes.buffer);d.setUint32(0,paths.length,true);let o=4;
 for(const p of paths){d.setUint32(o,p.length,true);o+=4;for(const v of p)for(const x of v){if(!Number.isFinite(x)||Math.abs(x)>214748364)throw Error('Invalid coordinate');d.setInt32(o,Math.round(x*10),true);o+=4;}}
 return bytes;
}
export function packets(bytes){if(!bytes.length||bytes.length>MAX_BYTES)throw Error('Invalid diagnostic payload length.');const header=new Uint8Array(9),d=new DataView(header.buffer);header[0]=66;d.setUint32(1,bytes.length,true);d.setUint32(5,fnv1a(bytes),true);const result=[header];for(let i=0,seq=0;i<bytes.length;i+=17,seq++){const b=bytes.subarray(i,i+17),pkt=new Uint8Array(3+b.length);pkt[0]=68;pkt[1]=seq&255;pkt[2]=seq>>>8;pkt.set(b,3);result.push(pkt);}result.push(Uint8Array.of(69));return result;}
