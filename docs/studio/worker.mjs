import {fit,feasibility,simplify,planBest} from './geometry.mjs?v=8';
import {rasterPaths} from './raster.mjs';
self.onmessage=({data:m})=>{try{
 if(m.type==='raster'){self.postMessage({id:m.id,result:rasterPaths(m.pixels,m.width,m.height,m.options)});return;}
 if(m.type==='analyze'){
 const paths=fit(m.paths,m.width,m.height);
 const original=feasibility(paths,m.calibration);
 const simplification=m.simplify? simplify(paths,m.tolerance,m.calibration.minFeature):null;
 const selected=simplification?.paths??paths;
 if(!selected.length)throw Error('Simplification removed every stroke. Reduce strength.');
 const analysis=feasibility(selected,m.calibration),simulation=planBest(selected,m.geometry,{lineWidth:m.calibration.lineWidth,error:m.calibration.error,speed:m.speed,travelSpeed:m.travelSpeed,turnRate:m.turnRate});
 self.postMessage({id:m.id,result:{originalPaths:paths,paths:selected,original,analysis,simplification,simulation}});return;
 }
 throw Error('Unsupported worker operation');
}catch(e){self.postMessage({id:m.id,error:e.message||String(e)});}};
