function scalePadding(){
  if(state.scale==='1:110m')return .34;
  if(state.scale==='1:10m')return -.08;
  if(state.scale==='1:5m')return -.18;
  if(state.scale==='1:1m')return -.32;
  if(state.scale==='Custom')return .02;
  return .12;
}

function resetView(){
  const b=boundsPad(currentRegion().bounds,scalePadding());
  state.view={region:state.region,cx:(b[0]+b[2])/2,cy:(b[1]+b[3])/2,zoom:1};
  state.terrain=null;
}

function ensureView(){
  if(!state.view||state.view.region!==state.region)resetView();
  return state.view;
}

function viewportBounds(){
  const region=currentRegion();
  const base=boundsPad(region.bounds,scalePadding());
  const view=ensureView();
  const zoom=Math.max(1,Math.min(24,view.zoom||1));
  const dx=(base[2]-base[0])/zoom;
  const dy=(base[3]-base[1])/zoom;
  return [view.cx-dx/2,view.cy-dy/2,view.cx+dx/2,view.cy+dy/2];
}

function makeMapContext(mapRect){
  const bounds=viewportBounds();
  const projection=createProjection(bounds,mapRect,state.projection);
  return {
    bounds,
    map:mapRect,
    project:projection.project,
    unproject:p=>unprojectPoint(p,mapRect,bounds),
    tileGrid:(z,maxTiles=Infinity)=>sampleTileGrid(bounds,z,maxTiles)
  };
}

function createProjection(bounds,rect,mode){
  const [x0,y0,x1,y1]=bounds;
  const lonScale=mode==='Equirectangular'?Math.max(.32,Math.cos(((y0+y1)/2)*Math.PI/180)):1;
  const width=(x1-x0)*lonScale,height=y1-y0;
  const sx=rect.w/width,sy=rect.h/height,s=Math.min(sx,sy);
  const ox=rect.x+(rect.w-width*s)/2;
  const oy=rect.y+(rect.h-(y1-y0)*s)/2;
  const project=([lon,lat])=>{
    let x=ox+(lon-x0)*lonScale*s;
    let y=oy+(y1-lat)*s;
    if(mode==='Atlas pseudo-conic'){
      const cx=rect.x+rect.w/2;
      const t=(y-rect.y)/rect.h-.5;
      x+=(x-cx)*t*.10;
    }
    if(mode==='Orthographic plate'){
      const cx=rect.x+rect.w/2,cy=rect.y+rect.h/2;
      const dx=(x-cx)/rect.w,dy=(y-cy)/rect.h;
      x=cx+Math.sin(dx*2.2)*rect.w/2.2;
      y=cy+Math.sin(dy*2.0)*rect.h/2.0;
    }
    return [x,y];
  };
  return {project};
}

function unprojectPoint(p,map,bounds){
  const tx=(p.x-map.x)/map.w;
  const ty=(p.y-map.y)/map.h;
  const lonScale=Math.max(.32,Math.cos(((bounds[1]+bounds[3])/2)*Math.PI/180));
  const width=(bounds[2]-bounds[0])*lonScale,height=bounds[3]-bounds[1];
  const s=Math.min(map.w/width,map.h/height);
  const ox=map.x+(map.w-width*s)/2;
  const oy=map.y+(map.h-height*s)/2;
  return [bounds[0]+((p.x-ox)/(lonScale*s)),bounds[3]-((p.y-oy)/s)];
}

function lonToTileX(lon,z){return Math.floor((lon+180)/360*Math.pow(2,z))}

function latToTileY(lat,z){
  const rad=lat*Math.PI/180,n=Math.pow(2,z);
  return Math.floor((1-Math.log(Math.tan(rad)+1/Math.cos(rad))/Math.PI)/2*n);
}

function tileBounds(x,y,z){
  const n=Math.pow(2,z);
  const west=x/n*360-180;
  const east=(x+1)/n*360-180;
  const north=Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
  const south=Math.atan(Math.sinh(Math.PI*(1-2*(y+1)/n)))*180/Math.PI;
  return [west,south,east,north];
}

function tilePointToLonLat(x,y,tile,extent){
  const n=Math.pow(2,tile.z);
  const lon=(tile.x+x/extent)/n*360-180;
  const mercY=(tile.y+y/extent)/n;
  const lat=Math.atan(Math.sinh(Math.PI*(1-2*mercY)))*180/Math.PI;
  return [lon,lat];
}

function sampleTileGrid(bounds,z,maxTiles=Infinity){
  const {x0,x1,y0,y1}=terrainTileRange(bounds,z);
  const cx=(x0+x1)/2,cy=(y0+y1)/2;
  const tiles=[];
  for(let y=y0;y<=y1;y++){
    for(let x=x0;x<=x1;x++){
      tiles.push({x,y,z,bounds:tileBounds(x,y,z),d:Math.hypot(x-cx,y-cy)});
    }
  }
  tiles.sort((a,b)=>a.d-b.d);
  return tiles.slice(0,maxTiles);
}

function viewportTileGrid(z,maxTiles=Infinity){
  return sampleTileGrid(viewportBounds(),z,maxTiles);
}
