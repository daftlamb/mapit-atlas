function terrainTileRange(bounds,z){
  const n=Math.pow(2,z);
  const x0=Math.max(0,Math.min(n-1,lonToTileX(bounds[0],z)));
  const x1=Math.max(0,Math.min(n-1,lonToTileX(bounds[2],z)));
  const y0=Math.max(0,Math.min(n-1,latToTileY(bounds[3],z)));
  const y1=Math.max(0,Math.min(n-1,latToTileY(bounds[1],z)));
  return {x0:Math.min(x0,x1),x1:Math.max(x0,x1),y0:Math.min(y0,y1),y1:Math.max(y0,y1)};
}

function terrainTileCount(bounds,z){
  const r=terrainTileRange(bounds,z);
  return (r.x1-r.x0+1)*(r.y1-r.y0+1);
}

function staggerScore(tile){
  const jitter=(Math.sin(tile.x*12.9898+tile.y*78.233+tile.z*37.719)*43758.5453)%1;
  const checker=((tile.x+tile.y)&1)===0?.18:0;
  return Math.abs(jitter)+tile.d*.16+checker;
}

function selectTerrainTiles(bounds,z){
  const all=sampleTileGrid(bounds,z);
  if(state.layers.contours)return all.slice(0,180).sort((a,b)=>a.y-b.y||a.x-b.x);
  const maxTiles=Math.max(state.terrainMinTiles,Math.min(state.terrainMaxTiles,all.length));
  const minTiles=Math.min(state.terrainMinTiles,maxTiles);
  const core=all.slice(0,minTiles);
  const rest=all.slice(minTiles).sort((a,b)=>staggerScore(a)-staggerScore(b));
  return core.concat(rest.slice(0,maxTiles-minTiles)).sort((a,b)=>a.y-b.y||a.x-b.x);
}

function terrainZoom(bounds){
  const span=Math.max(bounds[2]-bounds[0],bounds[3]-bounds[1]);
  if(span>26)return 6;
  if(span>12)return 7;
  if(span>6)return 8;
  if(span>3)return 9;
  return 10;
}

function terrainKey(region){
  const b=viewportBounds();
  const z=terrainZoom(b);
  return `${state.region}:${state.scale}:${z}:${state.layers.contours}:${state.terrainMinTiles}:${state.terrainMaxTiles}:${b.map(n=>n.toFixed(3)).join(',')}:${state.mapboxToken.slice(-8)}`;
}

function detailTerrainZoom(){
  return terrainZoom(viewportBounds());
}

function decodeMapboxElevation(data,i){
  return -10000+((data[i]*256*256+data[i+1]*256+data[i+2])*.1);
}

function makeHillshadeDataUrl(sourceCanvas){
  const w=sourceCanvas.width,h=sourceCanvas.height;
  const ctx=sourceCanvas.getContext('2d',{willReadFrequently:true});
  const src=ctx.getImageData(0,0,w,h);
  const out=document.createElement('canvas');
  out.width=w;out.height=h;
  const octx=out.getContext('2d');
  const dst=octx.createImageData(w,h);
  const elevations=new Float32Array(w*h);
  for(let p=0;p<w*h;p++)elevations[p]=decodeMapboxElevation(src.data,p*4);
  for(let y=1;y<h-1;y++){
    for(let x=1;x<w-1;x++){
      const idx=y*w+x;
      const dzdx=(elevations[idx+1]-elevations[idx-1])*.5;
      const dzdy=(elevations[idx+w]-elevations[idx-w])*.5;
      const relief=Math.min(1,Math.hypot(dzdx,dzdy)/90);
      const light=Math.max(-1,Math.min(1,(-dzdx*.62-dzdy*.78)/120));
      const a=Math.round(18+relief*96+Math.max(0,light)*42);
      const d=idx*4;
      dst.data[d]=18;dst.data[d+1]=18;dst.data[d+2]=18;dst.data[d+3]=a;
    }
  }
  octx.putImageData(dst,0,0);
  return out.toDataURL('image/png');
}

function elevationGridFromCanvas(sourceCanvas,step=4){
  const w=sourceCanvas.width,h=sourceCanvas.height;
  const ctx=sourceCanvas.getContext('2d',{willReadFrequently:true});
  const src=ctx.getImageData(0,0,w,h).data;
  const cols=Math.floor((w-1)/step)+1;
  const rows=Math.floor((h-1)/step)+1;
  const values=new Float32Array(cols*rows);
  for(let row=0;row<rows;row++){
    for(let col=0;col<cols;col++){
      const x=Math.min(w-1,col*step),y=Math.min(h-1,row*step);
      values[row*cols+col]=decodeMapboxElevation(src,(y*w+x)*4);
    }
  }
  return {cols,rows,step,w,h,values};
}

function edgePoint(a,b,va,vb,level){
  const t=vb===va ? .5 : (level-va)/(vb-va);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}

function contourSegmentsFromGrid(grid,level){
  const segs=[];
  const {cols,rows,step,values}=grid;
  for(let y=0;y<rows-1;y++){
    for(let x=0;x<cols-1;x++){
      const v0=values[y*cols+x],v1=values[y*cols+x+1],v2=values[(y+1)*cols+x+1],v3=values[(y+1)*cols+x];
      const p0=[x*step,y*step],p1=[(x+1)*step,y*step],p2=[(x+1)*step,(y+1)*step],p3=[x*step,(y+1)*step];
      const pts=[];
      if((v0<level)!==(v1<level))pts.push(edgePoint(p0,p1,v0,v1,level));
      if((v1<level)!==(v2<level))pts.push(edgePoint(p1,p2,v1,v2,level));
      if((v2<level)!==(v3<level))pts.push(edgePoint(p2,p3,v2,v3,level));
      if((v3<level)!==(v0<level))pts.push(edgePoint(p3,p0,v3,v0,level));
      if(pts.length===2)segs.push([pts[0],pts[1]]);
      if(pts.length===4){segs.push([pts[0],pts[1]],[pts[2],pts[3]])}
    }
  }
  return segs;
}

function stitchSegments(segs){
  const buckets=new Map(),lines=[];
  const segIndex=new Map(segs.map((seg,i)=>[seg,i]));
  const key=p=>`${Math.round(p[0]*10)/10},${Math.round(p[1]*10)/10}`;
  segs.forEach(seg=>{
    const a=key(seg[0]),b=key(seg[1]);
    if(!buckets.has(a))buckets.set(a,[]);
    if(!buckets.has(b))buckets.set(b,[]);
    buckets.get(a).push(seg);
    buckets.get(b).push(seg);
  });
  const used=new Set();
  segs.forEach((seg,startIndex)=>{
    if(used.has(startIndex))return;
    used.add(startIndex);
    let line=[seg[0],seg[1]];
    let changed=true;
    while(changed){
      changed=false;
      for(const atStart of [true,false]){
        const p=atStart?line[0]:line[line.length-1];
        const candidates=buckets.get(key(p))||[];
        for(const next of candidates){
          const idx=segIndex.get(next);
          if(used.has(idx))continue;
          const ka=key(next[0]),kb=key(next[1]),kp=key(p);
          const add=ka===kp?next[1]:kb===kp?next[0]:null;
          if(!add)continue;
          used.add(idx);
          if(atStart)line.unshift(add);else line.push(add);
          changed=true;
          break;
        }
        if(changed)break;
      }
    }
    if(line.length>2)lines.push(line);
  });
  return lines;
}

function contoursFromTerrainCanvas(sourceCanvas,tile){
  const grid=elevationGridFromCanvas(sourceCanvas,8);
  let min=Infinity,max=-Infinity;
  for(const v of grid.values){if(v<min)min=v;if(v>max)max=v}
  if(!Number.isFinite(min)||!Number.isFinite(max)||max-min<80)return [];
  const interval=ensureView().zoom>=8?100:200;
  const first=Math.ceil(min/interval)*interval;
  const contours=[];
  for(let level=first;level<=max;level+=interval){
    const segs=contourSegmentsFromGrid(grid,level);
    stitchSegments(segs).forEach(line=>{
      if(line.length<4)return;
      const points=line.map(([x,y])=>{
        const lon=tile.bounds[0]+(x/grid.w)*(tile.bounds[2]-tile.bounds[0]);
        const lat=tile.bounds[3]-(y/grid.h)*(tile.bounds[3]-tile.bounds[1]);
        return [lon,lat];
      });
      contours.push({points,level,major:level%(interval*5)===0});
    });
  }
  return contours.slice(0,160);
}

function contoursFromTerrainTiles(tiles){
  const canvases=tiles.filter(tile=>tile.canvas);
  if(!canvases.length)return [];
  const z=canvases[0].z;
  const minX=Math.min(...canvases.map(tile=>tile.x));
  const maxX=Math.max(...canvases.map(tile=>tile.x));
  const minY=Math.min(...canvases.map(tile=>tile.y));
  const maxY=Math.max(...canvases.map(tile=>tile.y));
  const tileSize=canvases[0].canvas.width;
  const w=(maxX-minX+1)*tileSize;
  const h=(maxY-minY+1)*tileSize;
  const merged=document.createElement('canvas');
  merged.width=w;merged.height=h;
  const ctx=merged.getContext('2d');
  canvases.forEach(tile=>ctx.drawImage(tile.canvas,(tile.x-minX)*tileSize,(tile.y-minY)*tileSize));
  const grid=elevationGridFromCanvas(merged,8);
  let min=Infinity,max=-Infinity;
  for(const v of grid.values){if(v<min)min=v;if(v>max)max=v}
  if(!Number.isFinite(min)||!Number.isFinite(max)||max-min<80)return [];
  const interval=ensureView().zoom>=8?100:200;
  const first=Math.ceil(min/interval)*interval;
  const contours=[];
  const west=minX/Math.pow(2,z)*360-180;
  const east=(maxX+1)/Math.pow(2,z)*360-180;
  const north=Math.atan(Math.sinh(Math.PI*(1-2*minY/Math.pow(2,z))))*180/Math.PI;
  const south=Math.atan(Math.sinh(Math.PI*(1-2*(maxY+1)/Math.pow(2,z))))*180/Math.PI;
  for(let level=first;level<=max;level+=interval){
    const segs=contourSegmentsFromGrid(grid,level);
    stitchSegments(segs).forEach(line=>{
      if(line.length<6)return;
      const points=line.map(([x,y])=>{
        const px=(minX*tileSize+x)/(Math.pow(2,z)*tileSize);
        const py=(minY*tileSize+y)/(Math.pow(2,z)*tileSize);
        return [
          px*360-180,
          Math.atan(Math.sinh(Math.PI*(1-2*py)))*180/Math.PI
        ];
      });
      contours.push({points,level,major:level%(interval*5)===0});
    });
  }
  return contours.slice(0,900);
}

function terrainMosaicFrame(tiles){
  const canvases=tiles.filter(tile=>tile.canvas);
  if(!canvases.length)return null;
  const z=canvases[0].z;
  const minX=Math.min(...canvases.map(tile=>tile.x));
  const maxX=Math.max(...canvases.map(tile=>tile.x));
  const minY=Math.min(...canvases.map(tile=>tile.y));
  const maxY=Math.max(...canvases.map(tile=>tile.y));
  const tileSize=canvases[0].canvas.width;
  const bounds=[
    minX/Math.pow(2,z)*360-180,
    Math.atan(Math.sinh(Math.PI*(1-2*(maxY+1)/Math.pow(2,z))))*180/Math.PI,
    (maxX+1)/Math.pow(2,z)*360-180,
    Math.atan(Math.sinh(Math.PI*(1-2*minY/Math.pow(2,z))))*180/Math.PI
  ];
  return {canvases,z,minX,maxX,minY,maxY,tileSize,width:(maxX-minX+1)*tileSize,height:(maxY-minY+1)*tileSize,bounds};
}

function terrainMosaicCanvas(frame){
  const merged=document.createElement('canvas');
  merged.width=frame.width;merged.height=frame.height;
  const ctx=merged.getContext('2d');
  frame.canvases.forEach(tile=>ctx.drawImage(tile.canvas,(tile.x-frame.minX)*frame.tileSize,(tile.y-frame.minY)*frame.tileSize));
  return merged;
}

function hillshadeFromTerrainTiles(tiles){
  const frame=terrainMosaicFrame(tiles);
  if(!frame)return null;
  return {href:makeHillshadeDataUrl(terrainMosaicCanvas(frame)),bounds:frame.bounds};
}

async function fetchTerrainTile(tile){
  const cacheKey=`${tile.z}/${tile.x}/${tile.y}:${state.mapboxToken.slice(-8)}`;
  if(fetchTerrainTile.cache&&fetchTerrainTile.cache.has(cacheKey))return fetchTerrainTile.cache.get(cacheKey);
  if(!fetchTerrainTile.cache)fetchTerrainTile.cache=new Map();
  const url=`https://api.mapbox.com/v4/mapbox.terrain-rgb/${tile.z}/${tile.x}/${tile.y}.pngraw?access_token=${encodeURIComponent(state.mapboxToken)}`;
  const res=await fetch(url);
  if(!res.ok)throw new Error(`Terrain tile ${res.status}`);
  const blob=await res.blob();
  const bmp=await createImageBitmap(blob);
  const c=document.createElement('canvas');
  c.width=bmp.width;c.height=bmp.height;
  c.getContext('2d').drawImage(bmp,0,0);
  const decoded={canvas:c,hillshade:makeHillshadeDataUrl(c)};
  fetchTerrainTile.cache.set(cacheKey,decoded);
  return decoded;
}

async function loadMapboxTerrain(){
  if(!state.mapboxToken){
    state.terrain=null;
    state.terrainError='Mapbox DEM token required';
    render();
    return;
  }
  const key=terrainKey(currentRegion());
  if(state.terrain&&state.terrain.key===key)return;
  state.terrainLoading=true;
  state.terrainError=null;
  render();
  const b=viewportBounds();
  const z=terrainZoom(b);
  const tiles=selectTerrainTiles(b,z);
  try{
    const loaded=[];
    for(let i=0;i<tiles.length;i+=4){
      const batch=tiles.slice(i,i+4);
      const results=await Promise.all(batch.map(async tile=>{
        try{
          return {...tile,...await fetchTerrainTile(tile)};
        }catch(err){
          console.warn(err);
          return null;
        }
      }));
      loaded.push(...results.filter(Boolean));
    }
    if(key===terrainKey(currentRegion())){
      const complete=loaded.length===tiles.length;
      const contours=complete&&state.layers.contours?contoursFromTerrainTiles(loaded):[];
      const hillshade=complete?hillshadeFromTerrainTiles(loaded):null;
      state.terrain=loaded.length?{key,z,tiles:loaded,contours,hillshade,expected:tiles.length,source:'Mapbox Terrain-RGB mosaic contours'}:null;
      state.terrainError=loaded.length?null:'Mapbox Terrain-RGB tiles failed';
    }
  }catch(err){
    console.warn(err);
    if(key===terrainKey(currentRegion())){
      state.terrain=null;
      state.terrainError=err.message||'Mapbox terrain load failed';
    }
  }finally{
    if(key===terrainKey(currentRegion())){
      state.terrainLoading=false;
      render();
    }
  }
}

function loadTerrainSources(){
  loadMapboxTerrain();
  if(vectorLayersActive())loadVectorSources();
}
