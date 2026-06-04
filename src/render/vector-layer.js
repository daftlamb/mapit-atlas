function renderClippedLineSet(lines,mapCtx,attrs){
  if(!lines.length)return '';
  const paths=lines.map(line=>`<path d="${smoothPathFrom(line,mapCtx.project,false)}" ${attrs}/>`).join('');
  return `<g clip-path="url(#mapClip)"><g clip-path="url(#landClip)">${paths}</g></g>`;
}

function riverInk(theme){
  if(state.theme==='etching'||state.theme==='graphite')return '#315f68';
  return theme.river;
}

function renderRiverNetwork(lines,mapCtx,theme){
  if(!lines.length)return '';
  const ink=riverInk(theme);
  const weighted=lines.map(line=>({line,len:featureScreenLength({points:line},mapCtx)})).sort((a,b)=>b.len-a.len);
  const major=weighted.filter((_,i)=>i<Math.ceil(weighted.length*.42)).map(item=>item.line);
  const minor=weighted.filter((_,i)=>i>=Math.ceil(weighted.length*.42)).map(item=>item.line);
  let out=renderClippedLineSet(major,mapCtx,`fill="none" stroke="${theme.paper}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" opacity=".9"`);
  out+=renderClippedLineSet(minor,mapCtx,`fill="none" stroke="${theme.paper}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".76"`);
  out+=renderClippedLineSet(major,mapCtx,`fill="none" stroke="${ink}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" opacity=".96"`);
  out+=renderClippedLineSet(minor,mapCtx,`fill="none" stroke="${ink}" stroke-width=".68" stroke-linecap="round" stroke-linejoin="round" opacity=".74"`);
  return out;
}

function renderFeaturePolygons(features,mapCtx,attrs,maxPoints=OSM_RENDER_LIMITS.maxPoints,smooth=false){
  return features.map(feature=>{
    const pts=simplifyRenderPoints(feature.points,true,maxPoints);
    const d=smooth?smoothPathFrom(pts,mapCtx.project,true):pathFrom(pts,mapCtx.project);
    return `<path d="${d}" ${attrs}/>`;
  }).join('');
}

function renderFeatureLines(features,mapCtx,attrs,maxPoints=OSM_RENDER_LIMITS.maxPoints,smooth=false){
  return features.map(feature=>{
    const pts=simplifyRenderPoints(feature.points,false,maxPoints);
    const d=smooth?smoothPathFrom(pts,mapCtx.project,false):lineFrom(pts,mapCtx.project);
    return `<path d="${d}" ${attrs}/>`;
  }).join('');
}

function simplifyRenderPoints(points,closed,max=OSM_RENDER_LIMITS.maxPoints){
  if(points.length<=max)return points;
  const last=closed?points.length-2:points.length-1;
  const simplified=[];
  for(let i=0;i<=last;i+=Math.max(1,Math.ceil((last+1)/max)))simplified.push(points[i]);
  if(!closed&&simplified[simplified.length-1]!==points[last])simplified.push(points[last]);
  if(closed&&simplified.length&&simplified[simplified.length-1]!==simplified[0])simplified.push(simplified[0]);
  return simplified;
}

function featureScreenLength(feature,mapCtx){
  let length=0,last=null;
  simplifyRenderPoints(feature.points,false).forEach(point=>{
    const p=mapCtx.project(point);
    if(last)length+=Math.hypot(p[0]-last[0],p[1]-last[1]);
    last=p;
  });
  return length;
}

function featureScreenBounds(feature,mapCtx){
  const pts=simplifyRenderPoints(feature.points,false);
  const projected=pts.map(mapCtx.project);
  return {
    w:Math.max(...projected.map(p=>p[0]))-Math.min(...projected.map(p=>p[0])),
    h:Math.max(...projected.map(p=>p[1]))-Math.min(...projected.map(p=>p[1]))
  };
}

function maxScreenSegment(feature,mapCtx){
  let max=0,last=null;
  simplifyRenderPoints(feature.points,false).forEach(point=>{
    const p=mapCtx.project(point);
    if(last)max=Math.max(max,Math.hypot(p[0]-last[0],p[1]-last[1]));
    last=p;
  });
  return max;
}

function featureScreenArea(feature,mapCtx){
  const pts=simplifyRenderPoints(feature.points,true,48).map(mapCtx.project);
  let area=0;
  for(let i=0;i<pts.length-1;i++)area+=pts[i][0]*pts[i+1][1]-pts[i+1][0]*pts[i][1];
  return Math.abs(area)/2;
}

function selectWaterPolygons(polygons,mapCtx){
  return polygons
    .map(feature=>({...feature,screenArea:featureScreenArea(feature,mapCtx)}))
    .filter(feature=>feature.screenArea>3&&feature.screenArea<mapCtx.map.w*mapCtx.map.h*.08)
    .sort((a,b)=>b.screenArea-a.screenArea)
    .slice(0,OSM_RENDER_LIMITS.waterPolygons);
}

function selectWaterLines(lines,mapCtx){
  return lines
    .map(feature=>({...feature,screenLength:featureScreenLength(feature,mapCtx),maxSegment:maxScreenSegment(feature,mapCtx)}))
    .filter(feature=>feature.screenLength>20&&feature.maxSegment<Math.min(mapCtx.map.w,mapCtx.map.h)*.18)
    .sort((a,b)=>b.screenLength-a.screenLength)
    .slice(0,OSM_RENDER_LIMITS.waterLines);
}

function roadRank(kind){
  if(kind==='motorway'||kind==='trunk')return 5;
  if(kind==='primary'||kind==='trunk_link'||kind==='motorway_link')return 4;
  if(kind==='secondary'||kind==='secondary_link'||kind==='primary_link'||kind==='rail')return 3;
  if(kind==='tertiary'||kind==='tertiary_link'||kind==='street')return 2;
  if(kind==='residential'||kind==='unclassified'||kind==='service'||kind==='track')return 1;
  return 0;
}

function selectRoadFeatures(roads,mapCtx){
  return roads
    .map(feature=>({...feature,rank:roadRank(feature.kind),screenLength:featureScreenLength(feature,mapCtx),screenBounds:featureScreenBounds(feature,mapCtx),maxSegment:maxScreenSegment(feature,mapCtx)}))
    .filter(feature=>feature.rank>=3||feature.screenLength>150)
    .filter(feature=>feature.maxSegment<Math.min(mapCtx.map.w,mapCtx.map.h)*.24)
    .filter(feature=>feature.screenBounds.w<mapCtx.map.w*.45&&feature.screenBounds.h<mapCtx.map.h*.45)
    .sort((a,b)=>(b.rank-a.rank)||(b.screenLength-a.screenLength))
    .slice(0,OSM_RENDER_LIMITS.roads);
}

function renderRoadNetwork(features,mapCtx,theme){
  return renderFeatureLines(features,mapCtx,`fill="none" stroke="${theme.ink}" stroke-width=".32" opacity=".34" stroke-linecap="round" stroke-linejoin="round" clip-path="url(#mapClip)"`);
}

function renderNetworkNodes(features,mapCtx,theme){
  const nodes=[];
  features.forEach(feature=>{
    const pts=simplifyRenderPoints(feature.points,false);
    for(let i=0;i<pts.length;i+=Math.max(2,Math.floor(pts.length/3))){
      const [x,y]=mapCtx.project(pts[i]);
      nodes.push({x,y,r:feature.rank>=4?.85:.55});
    }
  });
  return limitFeatures(nodes,OSM_RENDER_LIMITS.nodes).map(node=>`<circle cx="${node.x.toFixed(1)}" cy="${node.y.toFixed(1)}" r="${node.r}" fill="${theme.ink}" opacity="${node.r>.7?.36:.22}" clip-path="url(#mapClip)"/>`).join('');
}

function renderOsmWaterLayer(mapCtx,theme){
  if(!state.osm||!state.osm.features)return '';
  const data=state.osm.features;
  let out='';
  if(state.layers.lakes&&data.waterPolygons.length){
    out+=renderFeaturePolygons(selectWaterPolygons(data.waterPolygons,mapCtx),mapCtx,`fill="${theme.water}" stroke="${theme.river}" stroke-width=".24" opacity=".5" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#landClip)"`,OSM_RENDER_LIMITS.waterPoints,true);
  }
  if(state.layers.rivers&&data.waterLines.length){
    const lines=selectWaterLines(data.waterLines,mapCtx).map(feature=>simplifyRenderPoints(feature.points,false,OSM_RENDER_LIMITS.maxPoints));
    out+=renderRiverNetwork(lines,mapCtx,theme);
  }
  return out;
}

function renderOsmRoadLayer(mapCtx,theme){
  if(!state.osm||!state.osm.features)return '';
  const data=state.osm.features;
  let out='';
  if(state.layers.roads&&data.roads.length){
    const roads=selectRoadFeatures(data.roads,mapCtx);
    out+=renderRoadNetwork(roads,mapCtx,theme);
    out+=renderNetworkNodes(roads,mapCtx,theme);
  }
  return out;
}

function renderOsmStatus(l,theme){
  const active=vectorLayersActive();
  if(!active)return '';
  let label='Vectors off';
  if(state.osmLoading)label='Vector loading';
  else if(state.osm&&state.osm.features){
    const f=state.osm.features;
    const riverText=state.layers.rivers&&f.waterLines.length===0?'no river line layer':`${f.waterLines.length} rivers`;
    label=`${state.osm.source.includes('Mapbox')?'Mapbox':'OSM'} z${state.osm.z}: ${f.roads.length} roads / ${riverText} / ${f.waterPolygons.length} lakes`;
  }else if(state.osmError)label=`Vectors: ${state.osmError}`;
  return textEl(label,l.map.x+8,l.map.y+18,9,`font-family="Outfit,Noto Sans SC,sans-serif" fill="${theme.muted}" opacity=".46"`);
}
