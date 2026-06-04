function vectorZoom(bounds){
  const span=Math.max(bounds[2]-bounds[0],bounds[3]-bounds[1]);
  if(span>28)return 5;
  if(span>14)return 6;
  if(span>8)return 7;
  if(span>3)return 8;
  return 9;
}

function osmVectorKey(){
  const b=viewportBounds();
  const z=vectorZoom(b);
  return `${state.region}:${state.scale}:${z}:${b.map(n=>n.toFixed(3)).join(',')}`;
}

function readVarint(r){
  let result=0,shift=0,b=0;
  do{
    b=r.bytes[r.pos++];
    result+=(b&0x7f)*Math.pow(2,shift);
    shift+=7;
  }while(b>=0x80&&r.pos<r.end);
  return result;
}

function readSVarint(n){return n&1?-(n+1)/2:n/2}

function readString(r){
  const len=readVarint(r),start=r.pos;
  r.pos+=len;
  return new TextDecoder().decode(r.bytes.slice(start,r.pos));
}

function skipField(r,wire){
  if(wire===0){readVarint(r);return}
  if(wire===1){r.pos+=8;return}
  if(wire===2){r.pos+=readVarint(r);return}
  if(wire===5){r.pos+=4}
}

function readPackedVarints(r){
  const len=readVarint(r),end=r.pos+len,items=[];
  while(r.pos<end)items.push(readVarint(r));
  return items;
}

function readMvtValue(bytes){
  const r={bytes,pos:0,end:bytes.length};
  let value=null;
  while(r.pos<r.end){
    const tag=readVarint(r),field=tag>>3,wire=tag&7;
    if(field===1&&wire===2)value=readString(r);
    else if(field===4&&wire===0)value=readVarint(r);
    else if(field===5&&wire===0)value=readVarint(r);
    else if(field===6&&wire===0)value=readSVarint(readVarint(r));
    else if(field===7&&wire===0)value=!!readVarint(r);
    else skipField(r,wire);
  }
  return value;
}

function decodeMvtGeometry(geometry,type,tile,extent){
  let i=0,x=0,y=0,current=[],paths=[];
  const flush=()=>{if(current.length){paths.push(current);current=[]}};
  while(i<geometry.length){
    const cmdInt=geometry[i++],cmd=cmdInt&7,count=cmdInt>>3;
    if(cmd===1){
      flush();
      for(let c=0;c<count;c++){
        x+=readSVarint(geometry[i++]);
        y+=readSVarint(geometry[i++]);
        current=[tilePointToLonLat(x,y,tile,extent)];
      }
    }else if(cmd===2){
      for(let c=0;c<count;c++){
        x+=readSVarint(geometry[i++]);
        y+=readSVarint(geometry[i++]);
        current.push(tilePointToLonLat(x,y,tile,extent));
      }
    }else if(cmd===7){
      if(type===3&&current.length)current.push(current[0]);
    }else{
      break;
    }
  }
  flush();
  return paths;
}

function parseMvtFeature(bytes,keys,values,tile,extent){
  const r={bytes,pos:0,end:bytes.length};
  let tags=[],type=0,geometry=[];
  while(r.pos<r.end){
    const tag=readVarint(r),field=tag>>3,wire=tag&7;
    if(field===2&&wire===2)tags=readPackedVarints(r);
    else if(field===3&&wire===0)type=readVarint(r);
    else if(field===4&&wire===2)geometry=readPackedVarints(r);
    else skipField(r,wire);
  }
  const props={};
  for(let i=0;i<tags.length;i+=2)props[keys[tags[i]]]=values[tags[i+1]];
  return {type,props,paths:decodeMvtGeometry(geometry,type,tile,extent)};
}

function parseMvtLayer(bytes,tile){
  const r={bytes,pos:0,end:bytes.length};
  let name='',extent=4096;
  const keys=[],values=[],features=[];
  while(r.pos<r.end){
    const tag=readVarint(r),field=tag>>3,wire=tag&7;
    if(field===1&&wire===2)name=readString(r);
    else if(field===2&&wire===2){
      const len=readVarint(r),start=r.pos;
      r.pos+=len;
      features.push({bytes:r.bytes.slice(start,r.pos)});
    }else if(field===3&&wire===2)keys.push(readString(r));
    else if(field===4&&wire===2){
      const len=readVarint(r),start=r.pos;
      r.pos+=len;
      values.push(readMvtValue(r.bytes.slice(start,r.pos)));
    }else if(field===5&&wire===0)extent=readVarint(r);
    else skipField(r,wire);
  }
  return {name,features:features.map(f=>parseMvtFeature(f.bytes,keys,values,tile,extent))};
}

function decodeShortbreadTile(buffer,tile){
  const r={bytes:new Uint8Array(buffer),pos:0,end:buffer.byteLength};
  const out={roads:[],waterPolygons:[],waterLines:[],landcover:[],layers:{}};
  while(r.pos<r.end){
    const tag=readVarint(r),field=tag>>3,wire=tag&7;
    if(field!==3||wire!==2){skipField(r,wire);continue}
    const len=readVarint(r),start=r.pos;
    r.pos+=len;
    const layer=parseMvtLayer(r.bytes.slice(start,r.pos),tile);
    out.layers[layer.name]=(out.layers[layer.name]||0)+layer.features.length;
    layer.features.forEach(feature=>{
      if(layer.name==='streets'&&feature.type===2)feature.paths.forEach(points=>out.roads.push({points,kind:feature.props.kind||''}));
      if(layer.name==='water_lines'&&feature.type===2)feature.paths.forEach(points=>out.waterLines.push({points,kind:feature.props.kind||''}));
      if(layer.name==='water_polygons'&&feature.type===3)feature.paths.forEach(points=>out.waterPolygons.push({points,kind:feature.props.kind||'',tileBounds:tile.bounds}));
      if(layer.name==='land'&&feature.type===3)feature.paths.forEach(points=>out.landcover.push({points,kind:feature.props.kind||''}));
    });
  }
  return out;
}

function decodeMapboxStreetsTile(buffer,tile){
  const r={bytes:new Uint8Array(buffer),pos:0,end:buffer.byteLength};
  const out={roads:[],waterPolygons:[],waterLines:[],landcover:[],layers:{}};
  while(r.pos<r.end){
    const tag=readVarint(r),field=tag>>3,wire=tag&7;
    if(field!==3||wire!==2){skipField(r,wire);continue}
    const len=readVarint(r),start=r.pos;
    r.pos+=len;
    const layer=parseMvtLayer(r.bytes.slice(start,r.pos),tile);
    out.layers[layer.name]=(out.layers[layer.name]||0)+layer.features.length;
    layer.features.forEach(feature=>{
      const cls=feature.props.class||feature.props.type||'';
      if(layer.name==='road'&&feature.type===2&&feature.props.class!=='rail')feature.paths.forEach(points=>out.roads.push({points,kind:cls,len:Number(feature.props.len)||0}));
      if(layer.name==='waterway'&&feature.type===2)feature.paths.forEach(points=>out.waterLines.push({points,kind:cls}));
      if(layer.name==='water'&&feature.type===3)feature.paths.forEach(points=>out.waterPolygons.push({points,kind:cls,area:Number(feature.props.area)||0,tileBounds:tile.bounds}));
      if((layer.name==='landuse'||layer.name==='landuse_overlay')&&feature.type===3)feature.paths.forEach(points=>out.landcover.push({points,kind:cls}));
    });
  }
  return out;
}

function mergeOsmVectorTiles(tiles){
  const merged={roads:[],waterPolygons:[],waterLines:[],landcover:[],layers:{}};
  tiles.forEach(tile=>{
    merged.roads.push(...tile.roads);
    merged.waterPolygons.push(...tile.waterPolygons);
    merged.waterLines.push(...tile.waterLines);
    merged.landcover.push(...tile.landcover);
    Object.entries(tile.layers||{}).forEach(([name,count])=>merged.layers[name]=(merged.layers[name]||0)+count);
  });
  return merged;
}

function hasUsefulWater(features){
  return features&&features.waterLines.length>0&&features.waterPolygons.length>0;
}

function mergeFeatureSets(primary,secondary){
  if(!primary)return secondary;
  if(!secondary)return primary;
  return {
    roads:primary.roads.length?primary.roads:secondary.roads,
    waterPolygons:primary.waterPolygons.length?primary.waterPolygons:secondary.waterPolygons,
    waterLines:primary.waterLines.length?primary.waterLines:secondary.waterLines,
    landcover:primary.landcover.length?primary.landcover:secondary.landcover,
    layers:{...(secondary.layers||{}),...(primary.layers||{})}
  };
}

async function loadMapboxStreetsTiles(){
  if(!state.mapboxToken)return false;
  const b=viewportBounds();
  const z=Math.min(12,Math.max(9,vectorZoom(b)+(state.layers.rivers?3:1)));
  const key=`mapbox:${z}:${state.layers.rivers}:${b.map(n=>n.toFixed(3)).join(',')}:${state.mapboxToken.slice(-8)}`;
  if(state.osm&&state.osm.key===key)return true;
  state.osmLoading=true;
  state.osmError=null;
  render();
  const tiles=sampleTileGrid(b,z,state.layers.rivers?72:24);
  try{
    const decoded=[];
    for(let i=0;i<tiles.length;i+=4){
      const batch=tiles.slice(i,i+4);
      const results=await Promise.all(batch.map(async tile=>{
        try{
          return await fetchMapboxStreetsTile(tile);
        }catch(err){
          console.warn(err);
          return null;
        }
      }));
      decoded.push(...results.filter(Boolean));
    }
    if(key===`mapbox:${z}:${state.layers.rivers}:${viewportBounds().map(n=>n.toFixed(3)).join(',')}:${state.mapboxToken.slice(-8)}`){
      state.osm={key,z,tiles:decoded.length,features:mergeOsmVectorTiles(decoded),source:'Mapbox Streets v8 vector tiles'};
      state.osmError=decoded.length?null:'Mapbox Streets tiles failed';
    }
    return decoded.length>0;
  }catch(err){
    console.warn(err);
    if(key===`mapbox:${z}:${state.layers.rivers}:${viewportBounds().map(n=>n.toFixed(3)).join(',')}:${state.mapboxToken.slice(-8)}`){
      state.osm=null;
      state.osmError=err.message||'Mapbox Streets load failed';
    }
    return false;
  }finally{
    if(key===`mapbox:${z}:${state.layers.rivers}:${viewportBounds().map(n=>n.toFixed(3)).join(',')}:${state.mapboxToken.slice(-8)}`){
      state.osmLoading=false;
      render();
    }
  }
}

async function loadOsmVectorTiles(){
  const key=osmVectorKey();
  if(state.osm&&state.osm.key===key)return;
  state.osmLoading=true;
  state.osmError=null;
  render();
  const b=viewportBounds();
  const z=vectorZoom(b);
  const tileBudget=(state.layers.lakes||state.layers.rivers)?14:8;
  const tiles=sampleTileGrid(b,z,tileBudget);
  try{
    const template=await osmVectorTileTemplate();
    const decoded=[];
    for(let i=0;i<tiles.length;i+=4){
      const batch=tiles.slice(i,i+4);
      const results=await Promise.all(batch.map(async tile=>{
        try{
          return await fetchOsmVectorTile(tile,template);
        }catch(err){
          console.warn(err);
          return null;
        }
      }));
      decoded.push(...results.filter(Boolean));
    }
    if(key===osmVectorKey()){
      const osmFeatures=mergeOsmVectorTiles(decoded);
      state.osm={
        key,
        z,
        tiles:decoded.length,
        features:osmFeatures,
        source:'OpenStreetMap Shortbread vector tiles'
      };
      state.osmError=decoded.length?null:'OSM vector tiles failed';
    }
  }catch(err){
    console.warn(err);
    if(key===osmVectorKey()){
      state.osm=null;
      state.osmError=err.message||'OSM vector load failed';
    }
  }finally{
    if(key===osmVectorKey()){
      state.osmLoading=false;
      render();
    }
  }
}

function vectorLayersActive(){
  return state.layers.roads||state.layers.rivers||state.layers.lakes;
}

function loadVectorSources(){
  if(!vectorLayersActive())return;
  if(state.mapboxToken)loadMapboxStreetsTiles();
  else loadOsmVectorTiles();
}
