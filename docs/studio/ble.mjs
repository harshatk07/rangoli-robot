import {encodeSimulation,packets} from './protocol.mjs';
// Diagnostic transport only: there is deliberately no start/motion command.
export const SERVICE='67980000-184b-4f25-aa1a-35f9fbcc0010';
export const STATUS='67980001-184b-4f25-aa1a-35f9fbcc0010';
export const CONTROL='67980002-184b-4f25-aa1a-35f9fbcc0010';
export class RobotConnection{
 constructor(notify){this.notify=notify;this.device=null;this.control=null;this.status=null;this.generation=0;this.pending=null;this.clearing=false;}
 async connect(){
  if(!globalThis.isSecureContext||!navigator.bluetooth)throw Error('Web Bluetooth is unavailable. Try a compatible browser on HTTPS or localhost.');
  const device=await navigator.bluetooth.requestDevice({filters:[{services:[SERVICE]}]});this.device=device;
  device.addEventListener('gattserverdisconnected',()=>{if(this.device!==device)return;this.generation++;this.control=null;this.status=null;this.device=null;this.notify('Disconnected. No motion authorized.',false);},{once:true});
  try{const server=await device.gatt.connect(),service=await server.getPrimaryService(SERVICE),status=await service.getCharacteristic(STATUS),control=await service.getCharacteristic(CONTROL);
   const msg=new TextDecoder().decode(await status.readValue());
   if(msg!=='R2:LOCKED')throw Error('Unexpected firmware status. No commands sent.');
   if(this.device!==device||!device.gatt.connected)throw Error('Robot disconnected during setup.');
   this.control=control;this.status=status;this.notify((device.name||'RANGOLI')+' connected · diagnostic mode',true);
  }catch(e){this.disconnect();throw e;}
 }
 async write(data){const c=this.control;if(!c)throw Error('Not connected');if(c.writeValueWithResponse)await c.writeValueWithResponse(data);else await c.writeValue(data);}
 async transfer(paths,onProgress){
  if(!this.control||!this.status)throw Error('Not connected');
  if(this.pending||this.clearing)throw Error('Another diagnostic operation is running.');
  const token=++this.generation,status=this.status,all=packets(encodeSimulation(paths));
  const check=()=>{if(token!==this.generation)throw Error('Transfer cancelled.');};
  const run=(async()=>{for(let i=0;i<all.length;i++){check();await this.write(all[i]);check();onProgress?.(Math.round((i+1)/all.length*100));}const response=new TextDecoder().decode(await status.readValue());check();if(response!=='R2:VERIFIED')throw Error('Robot rejected diagnostic payload: '+response);this.notify('Diagnostic geometry verified in robot RAM. Motion remains locked.',true);})();
  this.pending=run;try{await run;}finally{if(this.pending===run)this.pending=null;}
 }
 async stop(){
  if(this.clearing)return;this.clearing=true;this.generation++;
  try{
   if(this.pending)await this.pending.catch(()=>{});
   if(!this.status)throw Error('Not connected');
   const status=this.status;await this.write(new TextEncoder().encode('STOP'));const msg=new TextDecoder().decode(await status.readValue());
   if(msg!=='R2:LOCKED')throw Error('Buffer clear not confirmed');
   this.notify('Robot diagnostic buffer cleared. Motion remains locked.',true);
  }finally{this.clearing=false;}
 }
 disconnect(){this.generation++;this.control=null;this.status=null;const device=this.device;this.device=null;if(device?.gatt?.connected)device.gatt.disconnect();this.notify('Disconnected. No motion authorized.',false);}
}
