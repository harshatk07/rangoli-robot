import {encodeSimulation,packets} from './protocol.mjs';
// Diagnostic transport only: there is deliberately no start/motion command.
export const SERVICE='67980000-184b-4f25-aa1a-35f9fbcc0010';
export const STATUS='67980001-184b-4f25-aa1a-35f9fbcc0010';
export const CONTROL='67980002-184b-4f25-aa1a-35f9fbcc0010';
export const DEVICE_NAME='RANGOLI_V2_DIAG';
// Check the API separately from the physical adapter; a browser may report an
// unavailable adapter even when it has the API.
export function bluetoothSupport(secure=globalThis.isSecureContext,bluetooth=globalThis.navigator?.bluetooth){
 if(!secure)return {ok:false,title:'Secure connection required',message:'Open Rangoli Studio using HTTPS or localhost.'};
 if(typeof bluetooth?.requestDevice!=='function')return {ok:false,title:'Bluetooth not supported here',message:'This browser does not expose Web Bluetooth. Try a compatible browser on a Bluetooth-enabled Windows or Android device, such as Chrome. Simulation still works.'};
 return {ok:true,title:'Ready to scan',message:'Select Scan for robot to open the browser’s Bluetooth chooser.'};
}
export function connectionError(error){
 const messages={NotFoundError:'No matching robot was selected. Check that RANGOLI_V2_DIAG is nearby and advertising, then scan again.',NotAllowedError:'Bluetooth permission was not granted. Allow access if you want to connect, then try again.',SecurityError:'The browser blocked Bluetooth access. Use the HTTPS website directly in a compatible browser.',NetworkError:'The robot could not be reached or disconnected during setup. Check its Bluetooth connection and try again.',NotSupportedError:'The required Bluetooth feature or RANGOLI V2 service is unavailable.'};
 return messages[error?.name]||error?.message||'Could not connect to the robot. Try again.';
}
export class RobotConnection{
 constructor(notify){this.notify=notify;this.device=null;this.control=null;this.status=null;this.generation=0;this.pending=null;this.clearing=false;}
 async connect(onStage=()=>{}){
  const support=bluetoothSupport();if(!support.ok)throw Error(support.message);
  // requestDevice must run in the direct user gesture; do not await availability first.
  const device=await navigator.bluetooth.requestDevice({filters:[{services:[SERVICE]},{name:DEVICE_NAME}],optionalServices:[SERVICE]});this.device=device;onStage('Connecting to '+(device.name||'robot')+'…');
  device.addEventListener('gattserverdisconnected',()=>{if(this.device!==device)return;this.generation++;this.control=null;this.status=null;this.device=null;this.notify('Disconnected. No motion authorized.',false);},{once:true});
  try{const server=await device.gatt.connect(),service=await server.getPrimaryService(SERVICE),status=await service.getCharacteristic(STATUS),control=await service.getCharacteristic(CONTROL);
   onStage('Verifying RANGOLI V2 diagnostic firmware…');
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
