// Isolated speculative replay; no persistence or writes to the live colony.
// On demand, the actual CPU decoder/rasterizer can run in a worker with
// OffscreenCanvas. No new GPU context; exact live-state comparison still
// rejects any device-dependent raster difference or stale prediction.
importScripts('./model.js?v=performance7','./decoder.js?v=performance7','./architecture.js?v=performance7','./design.js?v=performance7','./sim.js?v=performance7');
const designUnavailable={},actualRender=renderDesign;
let decoderUnavailable=false;
renderDesign=(...args)=>{if(!cpu)throw designUnavailable;return actualRender(...args);};
async function prepareCPU(){
 if(decoderUnavailable||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap==='undefined')return false;
 try{
  const image=await createImageBitmap(await (await fetch(weights)).blob());
  try{const c=new OffscreenCanvas(256,5120),ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);cpu=ctx.getImageData(0,0,256,5120).data;}
  finally{image.close();}
  return true;
 }catch{decoderUnavailable=true;return false;}
}
function manualDrive(b,dt){
  const player=S.bots.find(b=>b.unitId===S.v1Player&&alive(b))||S.bots.find(alive)||S.bots[0];
  if(player&&player.unitId!==S.v1Player){S.v1Player=player.unitId;if(alive(player))signal("LINK / NEW UNIT");}
  return false;
}
function topology(state){return [state.art?.seed??0,...state.land.map(c=>[c.x,c.y,c.t,!!c.site,!!c.pile,c.born!==undefined,!!(c.integrity<=0),!!(c.health<=0),!!traversable(c)].join(','))].join(';');}
const forecastKey=c=>c.x+','+c.y;
const fixtureKeys=()=>S.land.filter(buildingFixtureOn).map(forecastKey);
function replay(data){
 S=structuredClone(data.state);invalidateRoutes();prints=new WeakMap();fixtureWorld=undefined;fixtureAge=-1;fixtureList.clear();
 if(!S.v1Auto||S.ended)return {skip:'inactive'};
 const initial=topology(S);
 for(let i=1;i<=Math.min(240,data.steps??240);i++){
  update(.025);
  if(topology(S)!==initial){
   const first={state:structuredClone(S),ticks:i,operational:S.land.filter(operational).map(forecastKey),fixtures:fixtureKeys()};
   if(data.follow){
    const next=topology(S);
    for(let k=1;k<=2&&!S.ended;k++){
     update(.025);
     if(topology(S)!==next){first.follow={state:S,ticks:i+k,operational:S.land.filter(operational).map(forecastKey),fixtures:fixtureKeys()};break;}
    }
   }
   return first;
  }
  if(S.ended)break;
 }
 return {skip:'no event'};
}
self.onmessage=async({data})=>{
 const start=performance.now();
 try{
  let result;
  try{result=replay(data);}
  catch(e){if(e!==designUnavailable)throw e;if(!await prepareCPU()){if(!data.follow)throw e;result=replay({...data,follow:false});}else result=replay(data);}
  self.postMessage({...result,elapsed:performance.now()-start});
 }catch(e){self.postMessage(e===designUnavailable?{skip:'design unavailable',elapsed:performance.now()-start}:{error:String(e?.stack??e)});}
 finally{S=undefined;invalidateRoutes();prints=new WeakMap();tiles.clear();fixtureWorld=undefined;fixtureAge=-1;fixtureList.clear();}
};
