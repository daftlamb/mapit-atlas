if(!window.NATURAL_EARTH_REGIONS) window.NATURAL_EARTH_REGIONS = {};
if(!window.GSHHG_COASTLINES) window.GSHHG_COASTLINES = {};
if(!window.GSHHG_LAND_POLYGONS) window.GSHHG_LAND_POLYGONS = {};
if(!window.MAPIT_ATLAS_DATA) window.MAPIT_ATLAS_DATA = {countries:{},aliases:{}};
function currentRegion(){return REGIONS[state.region]}
function currentTheme(){return THEMES[state.theme]}
function currentBoundary(){return state.boundaries[state.region]||null}
function atlasCountryForRegion(name=state.region){
  const region=REGIONS[name];
  if(!region)return null;
  if(region.atlasId&&window.MAPIT_ATLAS_DATA.countries[region.atlasId])return window.MAPIT_ATLAS_DATA.countries[region.atlasId];
  const id=window.MAPIT_ATLAS_DATA.aliases[(region.label||name).toLowerCase()]||window.MAPIT_ATLAS_DATA.aliases[(region.boundaryQuery||'').toLowerCase()];
  return id?window.MAPIT_ATLAS_DATA.countries[id]:null;
}
function atlasCountryForName(name){
  const id=window.MAPIT_ATLAS_DATA.aliases[String(name).toLowerCase()];
  return id?window.MAPIT_ATLAS_DATA.countries[id]:null;
}
function gshhgRegionKey(){return currentRegion().gshhgKey||atlasCountryForRegion()?.id||state.region}
function currentLandPolygons(){
  const boundary=currentBoundary();
  const atlas=atlasCountryForRegion();
  const mask=currentRegion().landMask||atlas?.landMask;
  if(mask==='boundary'||mask==='admin'){
    if(atlas&&atlas.admin&&atlas.admin.length)return atlas.admin;
    if(boundary&&boundary.polygons)return boundary.polygons;
    return currentRegion().land;
  }
  if(atlas&&atlas.land&&atlas.land.length)return atlas.land;
  const gshhg=window.GSHHG_LAND_POLYGONS[gshhgRegionKey()];
  if(gshhg&&gshhg.length)return gshhg;
  if(boundary&&boundary.polygons)return boundary.polygons;
  return currentRegion().land;
}
function placeKey(name){return 'place:'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
function matchPlaceOverride(name){
  const atlas=atlasCountryForName(name);
  if(atlas)return {
    label:atlas.label,
    query:atlas.query,
    subtitle:'Local atlas data pack',
    bounds:atlas.bounds,
    aliases:atlas.aliases||[],
    includeBoundaryQueries:atlas.include||[],
    landMask:atlas.landMask,
    atlasId:atlas.id
  };
  const q=name.toLowerCase();
  return PLACE_OVERRIDES.find(item=>item.label.toLowerCase()===q||item.query.toLowerCase()===q||(item.aliases||[]).some(alias=>alias.toLowerCase()===q));
}
function ensurePlaceRegion(name){
  const override=matchPlaceOverride(name);
  const label=override?override.label:name;
  const existing=Object.keys(REGIONS).find(key=>REGIONS[key].label.toLowerCase()===label.toLowerCase());
  if(existing)return existing;
  const key=placeKey(label);
  if(!REGIONS[key]){
    REGIONS[key]={
      label,
      subtitle:override?override.subtitle:'Region atlas sheet',
      boundaryQuery:override?override.query:name,
      includeBoundaryQueries:override?override.includeBoundaryQueries:null,
      gshhgKey:override?override.gshhgKey:null,
      landMask:override?override.landMask:null,
      atlasId:override?override.atlasId:null,
      bounds:override?override.bounds:[-180,-60,180,84],
      source:'Boundary lookup',
      land:[],
      rivers:[],
      lakes:[],
      cities:[]
    };
  }
  return key;
}
function placeSearchItems(){
  const preset=Object.keys(REGIONS).map(key=>{
    const r=REGIONS[key];
    const override=PLACE_OVERRIDES.find(item=>item.label.toLowerCase()===r.label.toLowerCase()||item.query.toLowerCase()===(r.boundaryQuery||'').toLowerCase());
    return {key,label:r.label,subtitle:r.subtitle,preset:true,aliases:override?override.aliases||[]:[]};
  });
  const presetLabels=new Set(preset.map(item=>item.label.toLowerCase()));
  const overrides=PLACE_OVERRIDES
    .filter(item=>!presetLabels.has(item.label.toLowerCase()))
    .map(item=>({key:placeKey(item.label),label:item.label,subtitle:item.subtitle,place:item.query,aliases:item.aliases||[]}));
  const atlasItems=Object.values(window.MAPIT_ATLAS_DATA.countries)
    .filter(item=>!presetLabels.has(item.label.toLowerCase()))
    .map(item=>({key:placeKey(item.label),label:item.label,subtitle:'Local atlas data pack',place:item.query,aliases:item.aliases||[]}));
  const overrideNames=new Set(PLACE_OVERRIDES.flatMap(item=>[item.label,item.query,...(item.aliases||[])]).map(name=>name.toLowerCase()));
  const countries=COUNTRY_NAMES
    .filter(name=>!presetLabels.has(name.toLowerCase())&&!overrideNames.has(name.toLowerCase()))
    .map(name=>({key:placeKey(name),label:name,subtitle:'Region boundary lookup',place:name,aliases:[]}));
  const seen=new Set();
  return preset.concat(atlasItems,overrides,countries)
    .filter(item=>{
      const id=item.label.toLowerCase();
      if(seen.has(id))return false;
      seen.add(id);
      return true;
    })
    .sort((a,b)=>a.label.localeCompare(b.label));
}
function placeSearchMatches(item,q){
  return item.key.toLowerCase().includes(q)
    || item.label.toLowerCase().includes(q)
    || (item.aliases||[]).some(alias=>alias.toLowerCase().includes(q));
}
function resolvePlaceSearchItem(item){
  return item.place?ensurePlaceRegion(item.place):item.key;
}
function mapDataQuality(){
  if(state.terrain&&state.terrain.contours&&state.terrain.contours.length)return `z${state.terrain.z} dem contour`;
  if(state.terrain&&state.terrain.tiles&&state.terrain.tiles.length)return `z${state.terrain.z} dem hillshade`;
  return 'terrain pending';
}
async function osmVectorTileTemplate(){
  if(osmVectorTileTemplate.value)return osmVectorTileTemplate.value;
  if(!osmVectorTileTemplate.promise){
    osmVectorTileTemplate.promise=fetch(OSM_VECTOR_TILEJSON_URL)
      .then(res=>{
        if(!res.ok)throw new Error(`OSM vector tilejson ${res.status}`);
        return res.json();
      })
      .then(data=>data.tiles&&data.tiles[0]?data.tiles[0]:'https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt');
  }
  osmVectorTileTemplate.value=await osmVectorTileTemplate.promise;
  return osmVectorTileTemplate.value;
}
async function fetchOsmVectorTile(tile,urlTemplate){
  const cacheKey=`${tile.z}/${tile.x}/${tile.y}`;
  if(fetchOsmVectorTile.cache&&fetchOsmVectorTile.cache.has(cacheKey))return fetchOsmVectorTile.cache.get(cacheKey);
  if(!fetchOsmVectorTile.cache)fetchOsmVectorTile.cache=new Map();
  const url=urlTemplate.replace('{z}',tile.z).replace('{x}',tile.x).replace('{y}',tile.y);
  const res=await fetch(url);
  if(!res.ok)throw new Error(`OSM vector tile ${res.status}`);
  const decoded=decodeShortbreadTile(await res.arrayBuffer(),tile);
  fetchOsmVectorTile.cache.set(cacheKey,decoded);
  return decoded;
}
async function fetchMapboxStreetsTile(tile){
  const cacheKey=`${tile.z}/${tile.x}/${tile.y}:${state.mapboxToken.slice(-8)}`;
  if(fetchMapboxStreetsTile.cache&&fetchMapboxStreetsTile.cache.has(cacheKey))return fetchMapboxStreetsTile.cache.get(cacheKey);
  if(!fetchMapboxStreetsTile.cache)fetchMapboxStreetsTile.cache=new Map();
  const url=`https://api.mapbox.com/v4/mapbox.mapbox-streets-v8/${tile.z}/${tile.x}/${tile.y}.mvt?access_token=${encodeURIComponent(state.mapboxToken)}`;
  const res=await fetch(url);
  if(!res.ok)throw new Error(`Mapbox Streets tile ${res.status}`);
  const decoded=decodeMapboxStreetsTile(await res.arrayBuffer(),tile);
  fetchMapboxStreetsTile.cache.set(cacheKey,decoded);
  return decoded;
}
wire();
render();
loadBoundary(state.region);
loadMapboxTerrain();
loadBioAnnotations();
loadGbifPhotos();
loadVectorSources();
