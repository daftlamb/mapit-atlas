window.BOUNDARY_CACHE_PREFIX='mapitAtlasBoundary:';
function boundaryCacheKey(region){
  const queries=[region.boundaryQuery,...(region.includeBoundaryQueries||[])].join('|');
  return BOUNDARY_CACHE_PREFIX+queries;
}

function readBoundaryCache(region){
  try{
    const cached=JSON.parse(localStorage.getItem(boundaryCacheKey(region))||'null');
    if(!cached||!Array.isArray(cached.polygons)||!cached.polygons.length)return null;
    return cached;
  }catch(err){
    return null;
  }
}

function writeBoundaryCache(region,polygons,bounds){
  try{
    localStorage.setItem(boundaryCacheKey(region),JSON.stringify({polygons,bounds,storedAt:Date.now()}));
  }catch(err){}
}
