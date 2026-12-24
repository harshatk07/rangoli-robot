import {encodeSimulation,packets} from './protocol.mjs';
// Diagnostic transport only: there is deliberately no start/motion command.
export const SERVICE='67980000-184b-4f25-aa1a-35f9fbcc0010';
export const STATUS='67980001-184b-4f25-aa1a-35f9fbcc0010';
export const CONTROL='67980002-184b-4f25-aa1a-35f9fbcc0010';
export class RobotConnection{
 constructor(notify){this.notify=notify;this.device=null;this.control=null;this.status=null;this.generation=0;}
 async connect(){
  if(!window.isSecureContext||!navigator.bluetooth)throw Error('Use an HTTPS page in a browser with Web Bluetooth support.');
  const device=await navigator.bluetooth.requestDevice({filters:[{services:[SERVICE]}]});
  this.device=device;device.addEventListener('gattserverdisconnected',()=>{this.generation++;this.control=null;this.status=null;this.notify('Disconnected. No motion authorized.',false);},{once:true});
  try{const server=await device.gatt.connect(),service=await server.getPrimaryService(SERVICE),status=await service.getCharacteristic(STATUS);this.control=await service.getCharacteristic(CONTROL);this.status=status;
   const msg=new TextDecoder().decode(await status.readValue());if(msg!=='R2:LOCKED')throw Error('Unexpected firmware status. No commands sent.');
   this.notify((device.name||'RANGOLI')+' connected · diagnostics only · motion locked',true);
  }catch(e){this.disconnect();throw e;}
 }
 async write(data){if(!this.control)throw Error('Not connected');if(this.control.writeValueWithResponse)await this.control.writeValueWithResponse(data);else await this.control.writeValue(data);}
 async transfer(paths,onProgress){if(!this.control||!this.status)throw Error('Not connected');const token=++this.generation,all=packets(encodeSimulation(paths));for(let i=0;i<all.length;i++){if(token!==this.generation)throw Error('Transfer cancelled.');await this.write(all[i]);onProgress?.(Math.round((i+1)/all.length*100));}if(token!==this.generation)throw Error('Transfer cancelled.');const response=new TextDecoder().decode(await this.status.readValue());if(response!=='R2:VERIFIED')throw Error('Robot rejected diagnostic payload: '+response);this.notify('Diagnostic geometry verified in robot RAM. Motion remains locked.',true);}
 async stop(){this.generation++;await this.write(new TextEncoder().encode('STOP'));const status=new TextDecoder().decode(await this.status.readValue());if(status!=='R2:LOCKED')throw Error('Stop status not confirmed');this.notify('Robot diagnostic buffer cleared. Motion remains locked.',true);}
 disconnect(){this.generation++;this.control=null;this.status=null;if(this.device?.gatt?.connected)this.device.gatt.disconnect();this.device=null;this.notify('Disconnected. No motion authorized.',false);}
}
