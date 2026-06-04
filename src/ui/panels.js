function renderRegions(){
  const wrap=$('#quickRegions');
  wrap.innerHTML=QUICK_REGION_KEYS.map(k=>`<button class="pill ${k===state.region?'active':''}" data-region="${k}">${REGIONS[k].label}</button>`).join('');
}

function renderLayers(){
  const groups=window.groupedLayers||{'Layers':Object.keys(layerLabels)};
  $('#layerControls').innerHTML=Object.entries(groups).map(([group,keys])=>{
    const rows=keys
      .filter(key=>layerLabels[key])
      .map(key=>`<label class="toggle-row"><span>${layerLabels[key]}</span><span class="switch"><input type="checkbox" data-layer="${key}" ${state.layers[key]?'checked':''}/><i class="track"></i><i class="thumb"></i></span></label>`)
      .join('');
    return `<div class="layer-group"><div class="layer-group-title">${esc(group)}</div>${rows}</div>`;
  }).join('');
}

function renderThemes(){
  $('#themeGrid').innerHTML=Object.entries(THEMES).map(([key,t])=>`<div class="theme-card ${key===state.theme?'active':''}" data-theme-id="${key}"><div class="theme-swatch"><i style="background:${t.paper}"></i><i style="background:${t.land}"></i><i style="background:${t.water}"></i><i style="background:${t.accent}"></i></div><div class="theme-name">${t.name}</div></div>`).join('');
}

function renderDataInfo(){
  const r=currentRegion();
  const boundary=currentBoundary();
  const atlas=atlasCountryForRegion();
  const gshhgLines=atlas&&atlas.coastline&&atlas.coastline.length?atlas.coastline:(window.GSHHG_COASTLINES[gshhgRegionKey()]||[]);
  const gshhgPoints=gshhgLines.reduce((sum,line)=>sum+line.length,0);
  const gshhgLand=atlas&&atlas.land&&atlas.land.length?atlas.land:(window.GSHHG_LAND_POLYGONS[gshhgRegionKey()]||[]);
  const gshhgLandPoints=gshhgLand.reduce((sum,poly)=>sum+poly.length,0);
  const terrainSummary=state.terrainLoading
    ? 'Loading Mapbox terrain...'
    : state.terrain&&state.terrain.tiles.length
      ? `${state.terrain.source} z${state.terrain.z} / ${state.terrain.tiles.length}${state.terrain.expected?'/'+state.terrain.expected:''} tiles / ${state.terrain.contours?state.terrain.contours.length:0} contours`
      : state.terrainError||'Mapbox Terrain-RGB not loaded';
  const osmSummary=state.osmLoading
    ? 'Loading vector tiles...'
    : state.osm&&state.osm.features
      ? `${state.osm.source} z${state.osm.z} / ${state.osm.tiles} tiles / ${state.osm.features.roads.length} roads / ${state.osm.features.waterLines.length ? state.osm.features.waterLines.length+' rivers' : 'no river line layer'} / ${state.osm.features.waterPolygons.length} lakes / layers ${Object.keys(state.osm.features.layers||{}).slice(0,5).join(', ')||'none'}`
      : state.osmError||'Vector tiles not loaded';
  $('#dataInfo').innerHTML=[
    ['Region',r.label],
    ['Layers',Object.entries(state.layers).filter(x=>x[1]).length+' active'],
    ['Cities',r.cities.length+' bundled points'],
    ['Boundary',gshhgLand.length?`GSHHG h L1 / ${gshhgLand.length} polygons / ${gshhgLandPoints} points`:(state.loadingBoundary?'Loading...':(boundary&&boundary.polygons?'High precision polygon':'Simplified fallback'))],
    ['Coastline',gshhgLines.length?`GSHHG h L1 / ${gshhgLines.length} lines / ${gshhgPoints} points`:'GSHHG not loaded'],
    ['Terrain',terrainSummary],
    ['Vector layers',osmSummary],
    ['Source mode',gshhgLand.length?'GSHHG h L1 local':(boundary?boundary.source:'Natural Earth-ready MVP')]
  ].map(([a,b])=>`<div class="data-card"><strong>${a}</strong><span>${b}</span></div>`).join('');
  renderAnnotationPanel();
}

function renderAnnotationPanel(){
  const panel=$('#annotationInfo');
  if(!panel)return;
  const records=state.bio.records||[];
  const status=state.bio.loading?'Loading xeno-canto...':state.bio.error||`${records.length} bird sound records`;
  const gbifStatus=state.gbif.loading?'Loading GBIF photos...':state.gbif.error||`${state.gbif.birds.length} bird photos / ${state.gbif.plants.length} plant photos`;
  const rows=[
    `<div class="data-card"><strong>Bird sounds</strong><span>${esc(status)}${state.audioStatus?'<br>'+esc(state.audioStatus):''}</span></div>`,
    `<div class="data-card"><strong>GBIF photos</strong><span>${esc(gbifStatus)}</span></div>`,
    `<div class="data-card"><strong>Vegetation</strong><span>Icon: ${esc(state.annotationPlantIcon)} / photos cropped to frame.</span></div>`
  ];
  records.slice(0,3).forEach(record=>{
    rows.push(`<div class="data-card"><strong>${esc(record.title)}</strong><span>${esc(record.place)}${record.quality?' / q'+esc(record.quality):''}${record.audio?'<br>Use the play button on the card.':''}</span></div>`);
  });
  panel.innerHTML=rows.join('');
}
