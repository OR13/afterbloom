// Isolated speculative replay; no persistence or writes to the live colony.
// A new PNG-derived design cannot use the main thread's canvas decoder;
// stop conservatively rather than substitute a different design.
importScripts('./design.js','./sim.js?v=performance5');
const designUnavailable={};
renderDesign=()=>{throw designUnavailable;};
function manualDrive(b,dt){
  const player=S.bots.find(b=>b.unitId===S.v1Player&&alive(b))||S.bots.find(alive)||S.bots[0];
  if(player&&player.unitId!==S.v1Player){S.v1Player=player.unitId;if(alive(player))signal("LINK / NEW UNIT");}
  return false;
}
function topology(state){return [state.art?.seed??0,...state.land.map(c=>[c.x,c.y,c.t,!!c.site,!!c.pile,c.born!==undefined,!!(c.integrity<=0),!!(c.health<=0),!!traversable(c)].join(','))].join(';');}
const forecastKey=c=>c.x+','+c.y;
const fixtureKeys=()=>S.land.filter(buildingFixtureOn).map(forecastKey);
self.onmessage=({data})=>{
 const start=performance.now();
 try{
  S=data.state;invalidateRoutes();prints=new WeakMap();
  if(!S.v1Auto||S.ended){self.postMessage({skip:'inactive'});return;}
  const initial=topology(S);
  for(let i=1;i<=Math.min(160,data.steps??160);i++){
   update(.025);
   if(topology(S)!==initial){
    self.postMessage({state:S,ticks:i,operational:S.land.filter(operational).map(forecastKey),fixtures:fixtureKeys(),elapsed:performance.now()-start});
    return;
   }
   if(S.ended)break;
  }
  self.postMessage({skip:'no event',elapsed:performance.now()-start});
 }catch(e){self.postMessage(e===designUnavailable?{skip:'design unavailable',elapsed:performance.now()-start}:{error:String(e?.stack??e)});}
 finally{S=undefined;invalidateRoutes();prints=new WeakMap();fixtureWorld=undefined;fixtureAge=-1;fixtureList.clear();}
};
