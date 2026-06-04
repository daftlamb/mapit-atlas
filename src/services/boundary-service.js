async function loadBoundary(name){
  const region=REGIONS[name];
  if(!region.boundaryQuery||state.boundaries[name])return;
  const atlas=atlasCountryForRegion(name);
  if(atlas&&atlas.admin&&atlas.admin.length){
    const polygons=atlas.admin;
    const bounds=polygonBounds(polygons);
    if(bounds){region.bounds=bounds;resetView()}
    state.boundaries[name]={polygons,source:'Local atlas admin pack'};
    state.terrain=null;
    state.osm=null;
    render();
    scheduleTerrainLoad();
    return;
  }
  if(window.NATURAL_EARTH_REGIONS[name]){
    const polygons=window.NATURAL_EARTH_REGIONS[name];
    const bounds=polygonBounds(polygons);
    if(bounds){region.bounds=bounds;resetView()}
    state.boundaries[name]={polygons,source:'Natural Earth 10m local'};
    state.terrain=null;
    state.osm=null;
    render();
    scheduleTerrainLoad();
    return;
  }
  const cached=readBoundaryCache(region);
  if(cached){
    if(cached.bounds){region.bounds=cached.bounds;resetView()}
    state.boundaries[name]={polygons:cached.polygons,source:'Cached boundary'};
    state.terrain=null;
    state.osm=null;
    render();
    scheduleTerrainLoad();
    return;
  }
  state.loadingBoundary=true;
  render();
  try{
    const queries=[region.boundaryQuery,...(region.includeBoundaryQueries||[])];
    const boundaryResults=await Promise.allSettled(queries.map(async query=>{
      const url='https://nominatim.openstreetmap.org/search?format=json&polygon_geojson=1&limit=1&q='+encodeURIComponent(query);
      const res=await fetch(url,{headers:{'Accept-Language':'en'}});
      if(!res.ok)throw new Error('Boundary request failed: '+query);
      const data=await res.json();
      const item=data.find(d=>d.geojson&&(d.geojson.type==='Polygon'||d.geojson.type==='MultiPolygon'));
      if(!item)throw new Error('No polygon in result: '+query);
      return geojsonToPolygons(item.geojson,region);
    }));
    const polygons=boundaryResults
      .filter(result=>result.status==='fulfilled')
      .flatMap(result=>result.value);
    if(!polygons.length)throw new Error('No polygon in combined boundary result');
    if(polygons.length){
      const bounds=polygonBounds(polygons);
      if(bounds){region.bounds=bounds;resetView()}
      writeBoundaryCache(region,polygons,bounds);
      state.boundaries[name]={polygons,source:'Nominatim polygon preview'};
      state.terrain=null;
      state.osm=null;
      scheduleTerrainLoad();
    }
  }catch(err){
    console.warn(err);
    state.boundaries[name]={polygons:null,source:'Bundled simplified fallback'};
  }finally{
    state.loadingBoundary=false;
    render();
  }
}
