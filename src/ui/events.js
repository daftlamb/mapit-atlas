let terrainLoadTimer=null;
let vectorLoadTimer=null;
let bioLoadTimer=null;
let annotationDrag=null;
let currentBioAudio=null;
let panState=null;
function playBioAudio(record){
  if(!record||!record.audio){
    state.audioStatus='No audio URL on this record';
    renderAnnotationPanel();
    return;
  }
  if(currentBioAudio){
    currentBioAudio.pause();
    currentBioAudio.src='';
    currentBioAudio=null;
  }
  state.audioStatus='Loading audio...';
  renderAnnotationPanel();
  const audio=new Audio(record.audio);
  currentBioAudio=audio;
  audio.addEventListener('playing',()=>{
    state.audioStatus='Playing: '+record.title;
    renderAnnotationPanel();
  },{once:true});
  audio.addEventListener('error',()=>{
    state.audioStatus='Audio failed in browser';
    renderAnnotationPanel();
  },{once:true});
  audio.addEventListener('ended',()=>{
    if(currentBioAudio===audio)currentBioAudio=null;
    state.audioStatus='Finished: '+record.title;
    renderAnnotationPanel();
  },{once:true});
  audio.play().catch(err=>{
    if(currentBioAudio===audio)currentBioAudio=null;
    state.audioStatus=err.message||'Audio playback blocked';
    renderAnnotationPanel();
  });
}

function scheduleTerrainLoad(){
  clearTimeout(terrainLoadTimer);
  terrainLoadTimer=setTimeout(()=>loadMapboxTerrain(),700);
  scheduleVectorLoad();
}

function scheduleVectorLoad(){
  clearTimeout(vectorLoadTimer);
  vectorLoadTimer=setTimeout(()=>loadVectorSources(),1100);
}

function svgPointFromEvent(e){
  const pt=svg.createSVGPoint();
  pt.x=e.clientX;pt.y=e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

function startAnnotationDrag(e){
  if(e.target.closest&&e.target.closest('[data-audio-index]'))return false;
  const node=e.target.closest&&e.target.closest('[data-note-index]');
  if(!node)return false;
  const index=Number(node.dataset.noteIndex);
  const l=layout();
  const box=positionedAnnotationBox(l,index,annotationNotes(currentRegion()).length);
  const base=annotationLayout(l,index,annotationNotes(currentRegion()).length);
  const p=svgPointFromEvent(e);
  annotationDrag={index,startX:p.x,startY:p.y,baseX:base.x,baseY:base.y,boxX:box.x,boxY:box.y,w:box.w,h:box.h,sheetW:l.w,sheetH:l.h};
  svg.style.cursor='move';
  e.preventDefault();
  e.stopPropagation();
  return true;
}

function pointInMap(p,map){
  return p.x>=map.x&&p.x<=map.x+map.w&&p.y>=map.y&&p.y<=map.y+map.h;
}

function pointToGeo(p,map){
  return makeMapContext(map).unproject(p);
}

function applyZoomAt(p,map,factor){
  const view=ensureView();
  const base=boundsPad(currentRegion().bounds,scalePadding());
  const before=pointToGeo(p,map);
  const tx=(p.x-map.x)/map.w;
  const ty=(p.y-map.y)/map.h;
  view.zoom=Math.max(1,Math.min(24,view.zoom*factor));
  const spanX=(base[2]-base[0])/view.zoom;
  const spanY=(base[3]-base[1])/view.zoom;
  view.cx=before[0]-tx*spanX+spanX/2;
  view.cy=before[1]+ty*spanY-spanY/2;
  if(!state.mapboxToken)state.terrain=null;
  render();
  scheduleTerrainLoad();
}

function startPan(e){
  const l=layout();
  const p=svgPointFromEvent(e);
  if(!pointInMap(p,l.map))return;
  panState={x:p.x,y:p.y,bounds:viewportBounds(),cx:ensureView().cx,cy:ensureView().cy};
  svg.style.cursor='grabbing';
}

function movePan(e){
  if(annotationDrag){
    const p=svgPointFromEvent(e);
    const nextX=Math.max(4,Math.min(annotationDrag.sheetW-annotationDrag.w-4,annotationDrag.boxX+p.x-annotationDrag.startX));
    const nextY=Math.max(4,Math.min(annotationDrag.sheetH-annotationDrag.h-4,annotationDrag.boxY+p.y-annotationDrag.startY));
    setAnnotationOffset(annotationDrag.index,nextX-annotationDrag.baseX,nextY-annotationDrag.baseY);
    render();
    return;
  }
  if(!panState)return;
  const l=layout();
  const p=svgPointFromEvent(e);
  const dx=(p.x-panState.x)/l.map.w*(panState.bounds[2]-panState.bounds[0]);
  const dy=(p.y-panState.y)/l.map.h*(panState.bounds[3]-panState.bounds[1]);
  const view=ensureView();
  view.cx=panState.cx-dx;
  view.cy=panState.cy+dy;
  if(!state.mapboxToken)state.terrain=null;
  render();
}

function endPan(){
  if(annotationDrag){
    annotationDrag=null;
    svg.style.cursor='';
    return;
  }
  if(!panState)return;
  panState=null;
  svg.style.cursor='';
  scheduleTerrainLoad();
}

function setRegion(name){
  if(!REGIONS[name])name=ensurePlaceRegion(name);
  state.region=name;
  state.terrain=null;
  state.osm=null;
  state.bio={records:[],loading:false,error:null,region:null};
  state.gbif={birds:[],plants:[],loading:false,error:null,region:null};
  resetView();
  const r=currentRegion();
  state.title=r.label.toUpperCase();
  state.subtitle=r.subtitle;
  $('#regionSearch').value=r.label;
  $('#titleInput').value=state.title;
  $('#subtitleInput').value=state.subtitle;
  renderRegions();
  render();
  loadBoundary(name);
  loadMapboxTerrain();
  loadVectorSources();
  loadBioAnnotations();
  loadGbifPhotos();
}

function wire(){
  renderRegions();renderLayers();renderThemes();
  $('#mapboxTokenInput').value=state.mapboxToken;
  $('#xenoKeyInput').value=state.xenoKey;
  $('#plantIconSelect').value=state.annotationPlantIcon;
  $('#annotationFxSelect').value=state.annotationFx;
  $('#annotationFxStrength').value=state.annotationFxStrength;
  $('#annotationFxStrength').nextElementSibling.value=state.annotationFxStrength;
  $('#quickRegions').addEventListener('click',e=>{const b=e.target.closest('[data-region]');if(b)setRegion(b.dataset.region)});
  $('#layerControls').addEventListener('change',e=>{
    if(!e.target.dataset.layer)return;
    const key=e.target.dataset.layer;
    state.layers[key]=e.target.checked;
    if(['roads','rivers','lakes'].includes(key)){
      if(vectorLayersActive())scheduleVectorLoad();else state.osm=null;
    }
    if(['relief','contours'].includes(key)&&e.target.checked)scheduleTerrainLoad();
    if(key==='annotations'&&e.target.checked)loadBioAnnotations();
    render();
  });
  $('#templateGrid').addEventListener('click',e=>{const c=e.target.closest('[data-template]');if(!c)return;state.template=c.dataset.template;document.querySelectorAll('.template-card').forEach(el=>el.classList.toggle('active',el===c));render()});
  $('#themeGrid').addEventListener('click',e=>{const c=e.target.closest('[data-theme-id]');if(!c)return;state.theme=c.dataset.themeId;renderThemes();render()});
  $('#titleInput').addEventListener('input',e=>{state.title=e.target.value;render()});
  $('#subtitleInput').addEventListener('input',e=>{state.subtitle=e.target.value;render()});
  $('#notesInput').addEventListener('input',e=>{state.notes=e.target.value;render()});
  $('#sizeSelect').addEventListener('change',e=>{state.size=e.target.value;render()});
  $('#scaleSelect').addEventListener('change',e=>{state.scale=e.target.value;resetView();render();scheduleTerrainLoad()});
  $('#projectionSelect').addEventListener('change',e=>{state.projection=e.target.value;render()});
  $('#mapboxTokenInput').addEventListener('change',e=>{
    state.mapboxToken=e.target.value.trim();
    localStorage.setItem('mapitAtlasMapboxToken',state.mapboxToken);
    state.terrain=null;
    state.osm=null;
    scheduleTerrainLoad();
  });
  $('#labelDensity').addEventListener('input',e=>{state.density=Number(e.target.value);e.target.nextElementSibling.value=e.target.value;render()});
  $('#terrainMinInput').addEventListener('input',e=>{
    state.terrainMinTiles=Number(e.target.value);
    if(state.terrainMinTiles>state.terrainMaxTiles){
      state.terrainMaxTiles=state.terrainMinTiles;
      $('#terrainMaxInput').value=state.terrainMaxTiles;
      $('#terrainMaxInput').nextElementSibling.value=state.terrainMaxTiles;
    }
    e.target.nextElementSibling.value=e.target.value;
    state.terrain=null;
    scheduleTerrainLoad();
  });
  $('#terrainMaxInput').addEventListener('input',e=>{
    state.terrainMaxTiles=Number(e.target.value);
    if(state.terrainMaxTiles<state.terrainMinTiles){
      state.terrainMinTiles=state.terrainMaxTiles;
      $('#terrainMinInput').value=state.terrainMinTiles;
      $('#terrainMinInput').nextElementSibling.value=state.terrainMinTiles;
    }
    e.target.nextElementSibling.value=e.target.value;
    state.terrain=null;
    scheduleTerrainLoad();
  });
  $('#marginInput').addEventListener('input',e=>{state.margin=Number(e.target.value);e.target.nextElementSibling.value=e.target.value;render()});
  $('#plantIconSelect').addEventListener('change',e=>{
    state.annotationPlantIcon=e.target.value;
    localStorage.setItem('mapitAtlasPlantIcon',state.annotationPlantIcon);
    render();
  });
  $('#annotationFxSelect').addEventListener('change',e=>{state.annotationFx=e.target.value;render()});
  $('#annotationFxStrength').addEventListener('input',e=>{
    state.annotationFxStrength=Number(e.target.value);
    localStorage.setItem('mapitAtlasFxStrength',state.annotationFxStrength);
    e.target.nextElementSibling.value=e.target.value;
    render();
  });
  $('#xenoKeyInput').addEventListener('input',e=>{
    state.xenoKey=e.target.value.trim();
    localStorage.setItem('mapitAtlasXenoKey',state.xenoKey);
    state.bio={records:[],loading:false,error:null,region:null};
    clearTimeout(bioLoadTimer);
    bioLoadTimer=setTimeout(()=>loadBioAnnotations(true),500);
  });
  $('#refreshAnnotations').addEventListener('click',()=>{
    loadBioAnnotations(true);
    loadGbifPhotos(true);
  });
  $('#annotationInfo').addEventListener('click',e=>{
    const btn=e.target.closest('[data-audio-index]');
    if(!btn)return;
    const record=state.bio.records[Number(btn.dataset.audioIndex)];
    if(record)playBioAudio(record);
  });
  svg.addEventListener('click',e=>{
    const btn=e.target.closest&&e.target.closest('[data-audio-index]');
    if(!btn)return;
    e.preventDefault();
    e.stopPropagation();
    const record=state.bio.records[Number(btn.dataset.audioIndex)];
    if(record)playBioAudio(record);
  });
  $('#btnTheme').addEventListener('click',()=>document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark');
  $('#fitBtn').addEventListener('click',()=>{$('#sheetWrap').style.width='min(78vh,72vw)'});
  $('#randomBtn').addEventListener('click',()=>{
    const regions=QUICK_REGION_KEYS,themes=Object.keys(THEMES),templates=['plate','travel','field','minimal'];
    setRegion(regions[Math.floor(Math.random()*regions.length)]);
    state.theme=themes[Math.floor(Math.random()*themes.length)];
    state.template=templates[Math.floor(Math.random()*templates.length)];
    document.querySelectorAll('.template-card').forEach(el=>el.classList.toggle('active',el.dataset.template===state.template));
    renderThemes();render();
    scheduleTerrainLoad();
  });
  $('#regionSearch').addEventListener('input',e=>{
    const q=e.target.value.toLowerCase().trim();
    const matches=placeSearchItems().filter(item=>placeSearchMatches(item,q)).slice(0,14);
    $('#searchList').style.display=matches.length&&q?'block':'none';
    $('#searchList').innerHTML=matches.map(item=>`<div class="search-item" data-region="${item.key}" data-place="${esc(item.place||'')}">${esc(item.label)}<br><span style="color:var(--muted);font-size:11px">${esc(item.subtitle)}</span></div>`).join('');
  });
  $('#regionSearch').addEventListener('keydown',e=>{
    if(e.key!=='Enter')return;
    const q=e.target.value.toLowerCase().trim();
    const items=placeSearchItems();
    const match=items.find(item=>item.label.toLowerCase()===q||(item.aliases||[]).some(alias=>alias.toLowerCase()===q))||items.find(item=>placeSearchMatches(item,q));
    if(!match)return;
    setRegion(resolvePlaceSearchItem(match));
    $('#searchList').style.display='none';
  });
  $('#searchList').addEventListener('click',e=>{
    const item=e.target.closest('[data-region]');
    if(!item)return;
    const key=item.dataset.place?ensurePlaceRegion(item.dataset.place):item.dataset.region;
    setRegion(key);
    $('#searchList').style.display='none';
  });
  $('#downloadSvg').addEventListener('click',downloadSvg);
  $('#downloadPng').addEventListener('click',downloadPng);
  svg.addEventListener('wheel',e=>{
    const l=layout();
    const p=svgPointFromEvent(e);
    if(!pointInMap(p,l.map))return;
    e.preventDefault();
    applyZoomAt(p,l.map,e.deltaY<0?1.28:.78);
  },{passive:false});
  svg.addEventListener('mousedown',e=>{if(e.button===0&&!startAnnotationDrag(e))startPan(e)});
  window.addEventListener('mousemove',movePan);
  window.addEventListener('mouseup',endPan);
}
