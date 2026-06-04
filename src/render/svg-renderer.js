function render(){
  const region=currentRegion(),theme=currentTheme(),l=layout();
  const boundary=currentBoundary();
  const landPolygons=currentLandPolygons();
  const isSurvey=state.template==='mosaic'||state.theme==='etching';
  const mapCtx=makeMapContext(l.map);
  $('#sheet').style.background=theme.paper;
  $('#sheet').style.color=theme.ink;
  $('#statusLeft').textContent=`${state.loadingBoundary?'Loading boundary':(boundary?boundary.source:region.source)} / WGS84`;
  $('#statusRight').textContent=state.scale;
  const proj=mapCtx.project;
  const b=mapCtx.bounds;
  const clipPaths=landPolygons.map(poly=>`<path d="${smoothPathFrom(poly,proj,true)}"/>`).join('');
  const fx=fxStrength();
  const ditherSat=(1-fx*.82).toFixed(2);
  const ditherGamma=(1-fx*.1).toFixed(2);
  const ditherAmp=(1+fx*.08).toFixed(2);
  const ditherSlope=(1+fx*1.8).toFixed(2);
  const ditherIntercept=(-.5*fx).toFixed(2);
  const poster='0 '+(0.22-fx*.04).toFixed(2)+' '+(0.45+fx*.02).toFixed(2)+' '+(0.72+fx*.05).toFixed(2)+' 1';
  const duoA=(1-fx*.68).toFixed(2);
  const duoB=(fx*.48).toFixed(2);
  const duoC=(fx*.18).toFixed(2);
  const duoG1=(fx*.42).toFixed(2);
  const duoG2=(1-fx*.7).toFixed(2);
  const duoG3=(fx*.18).toFixed(2);
  const duoB1=(fx*.16).toFixed(2);
  const duoB2=(fx*.26).toFixed(2);
  const duoB3=(1-fx*.9).toFixed(2);
  let out=`<defs>
    <pattern id="paperGrid" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0V18" fill="none" stroke="${theme.ink}" stroke-width=".2" opacity=".045"/></pattern>
    <pattern id="fineGrid" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M9 0H0V9" fill="none" stroke="${theme.ink}" stroke-width=".16" opacity=".08"/></pattern>
    <pattern id="bioDither" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M1 1h1M4 2h1M2 4h1M5 5h1" stroke="${theme.ink}" stroke-width=".75" opacity=".44"/></pattern>
    <pattern id="bioHalftone" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.1" fill="${theme.ink}" opacity=".32"/><circle cx="6" cy="6" r=".75" fill="${theme.ink}" opacity=".2"/></pattern>
    <filter id="printDither" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="${ditherSat}"/><feComponentTransfer><feFuncR type="linear" slope="${ditherSlope}" intercept="${ditherIntercept}"/><feFuncG type="linear" slope="${ditherSlope}" intercept="${ditherIntercept}"/><feFuncB type="linear" slope="${ditherSlope}" intercept="${ditherIntercept}"/></feComponentTransfer><feComponentTransfer><feFuncR type="gamma" amplitude="${ditherAmp}" exponent="${ditherGamma}"/><feFuncG type="gamma" amplitude="${ditherAmp}" exponent="${ditherGamma}"/><feFuncB type="gamma" amplitude="${ditherAmp}" exponent="${ditherGamma}"/></feComponentTransfer></filter>
    <filter id="printHalftone" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".32 .42 .12 0 0 .32 .42 .12 0 0 .32 .42 .12 0 0 0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues="${poster}"/><feFuncG type="table" tableValues="${poster}"/><feFuncB type="table" tableValues="${poster}"/></feComponentTransfer></filter>
    <filter id="printDuotone" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${duoA} ${duoB} ${duoC} 0 0 ${duoG1} ${duoG2} ${duoG3} 0 0 ${duoB1} ${duoB2} ${duoB3} 0 0 0 0 0 1 0"/></filter>
    <clipPath id="sheetClip">${rectEl(0,0,l.w,l.h)}</clipPath>
    <clipPath id="mapClip">${rectEl(l.map.x,l.map.y,l.map.w,l.map.h)}</clipPath>
    <clipPath id="landClip">${clipPaths}</clipPath>
  </defs>`;
  out+=rectEl(0,0,l.w,l.h,`fill="${theme.paper}"`);
  out+=rectEl(0,0,l.w,l.h,`fill="url(#paperGrid)" opacity="${isSurvey ? .55 : 1}"`);
  const frame=`fill="none" stroke="${theme.ink}" stroke-width=".42" opacity=".8" stroke-linejoin="bevel" stroke-linecap="butt" shape-rendering="geometricPrecision"`;
  out+=rectEl(l.map.x,l.map.y,l.map.w,l.map.h,frame);
  if(state.layers.grid)out+=renderAnalyticalGrid(l,theme);
  if(isSurvey&&state.layers.grid)out+=renderSurveySheets(l,theme);
  if(state.layers.water)out+=rectEl(l.map.x,l.map.y,l.map.w,l.map.h,`fill="${theme.water}" opacity="${isSurvey ? .42 : .76}"`);
  if(isSurvey&&state.layers.grid)out+=rectEl(l.map.x,l.map.y,l.map.w,l.map.h,`fill="url(#fineGrid)" clip-path="url(#mapClip)" opacity="${(state.layers.relief||state.layers.contours) ? .12 : .34}"`);
  if(state.layers.graticule)out+=renderCoordinateFrame(l,theme,mapCtx);
  if(state.layers.land){
    out+=renderPolygonLayer(landPolygons,mapCtx,`fill="${theme.land}" stroke="none" opacity="${isSurvey ? .42 : .78}" stroke-linejoin="bevel" stroke-linecap="butt" shape-rendering="geometricPrecision" clip-path="url(#mapClip)"`);
  }
  if(state.layers.relief)out+=renderHillshade(l,theme,mapCtx);
  if(state.layers.contours)out+=renderContours(l,theme,mapCtx);
  out+=renderOsmWaterLayer(mapCtx,theme);
  if(state.layers.coastline)out+=renderGshhgCoastlineLayer(mapCtx,theme,isSurvey);
  if(state.layers.borders){
    landPolygons.forEach(poly=>{
      const mid=Math.floor(poly.length/2);
      const seg=[poly[0],poly[mid]];
      out+=`<path d="${lineFrom(seg,proj)}" fill="none" stroke="${theme.ink}" stroke-width=".28" stroke-dasharray="4 6" opacity=".18" stroke-linejoin="bevel" stroke-linecap="butt" clip-path="url(#mapClip)"/>`;
    });
  }
  const vectorLakesReady=state.osm&&state.osm.features&&state.osm.features.waterPolygons.length;
  if(state.layers.lakes&&!vectorLakesReady)out+=renderPolygonLayer(region.lakes,mapCtx,`fill="${theme.water}" stroke="${theme.river}" stroke-width=".34" opacity=".62" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#mapClip)"`);
  out+=renderOsmRoadLayer(mapCtx,theme);
  if(state.layers.cities){
    const maxCities=Math.round(1+region.cities.length*state.density/100);
    out+=renderCityLayer(region.cities.slice(0,maxCities),mapCtx,theme,isSurvey);
  }
  if(state.layers.scale){
    const sx=l.map.x+22,sy=l.map.y+l.map.h-30;
    out+=`<g opacity=".82" stroke-linecap="butt"><path d="M${sx} ${sy}h110" stroke="${theme.ink}" stroke-width=".9"/><path d="M${sx} ${sy-7}v14M${sx+55} ${sy-5}v10M${sx+110} ${sy-7}v14" stroke="${theme.ink}" stroke-width=".55"/>${textEl('0',sx,sy+22,12,`fill="${theme.muted}"`)}${textEl('250 km',sx+78,sy+22,12,`fill="${theme.muted}"`)}</g>`;
  }
  if(state.osm){
    out+=textEl('© OpenStreetMap',l.map.x+l.map.w-8,l.map.y+l.map.h-10,10,`text-anchor="end" font-family="Outfit,Noto Sans SC,sans-serif" fill="${theme.muted}" opacity=".68"`);
  }
  out+=renderOsmStatus(l,theme);
  out+=renderAnnotations(l,theme,mapCtx);
  if(state.layers.inset && state.template!=='minimal'){
    const ix=l.w-state.margin-118,iy=state.template==='field'?l.h-state.margin-118:state.margin+8;
    out+=`<g font-family="Outfit,Noto Sans SC,sans-serif" fill="${theme.muted}" opacity=".62">${textEl('LOCATOR',ix,iy+8,9,`letter-spacing="2"`)}${textEl(region.label.toUpperCase(),ix,iy+24,13,`letter-spacing="2" fill="${theme.ink}"`)}</g>`;
  }
  if(state.template==='mosaic'){
    out+=renderSurveyGlyphs(l,theme);
    out+=`<g font-family="Outfit,Noto Sans SC,sans-serif" fill="${theme.ink}" opacity=".82">${textEl(state.title,l.map.x+8,l.map.y+l.map.h+42,17,`letter-spacing="4"`)}${textEl(`${state.projection.toUpperCase()} / ${state.scale} / ${mapDataQuality().toUpperCase()}`,l.map.x+8,l.map.y+l.map.h+66,10,`fill="${theme.muted}" letter-spacing="2"`)}${textEl('MAPBOX TERRAIN + GSHHG COASTLINE',l.map.x+l.map.w-8,l.map.y+l.map.h+66,10,`text-anchor="end" fill="${theme.muted}" letter-spacing="2"` )}</g>`;
  }
  if(state.template==='field'){
    const tx=l.w*.72;
    out+=textEl(state.title,tx,l.titleY,34,`font-family="Outfit, Noto Sans SC, sans-serif" font-weight="600" fill="${theme.ink}" letter-spacing="1"`);
    out+=textEl(state.subtitle,tx,l.subY,15,`font-family="Outfit, Noto Sans SC, sans-serif" fill="${theme.muted}"`);
    out+=`<foreignObject x="${tx}" y="${l.notesY}" width="${l.w-tx-state.margin}" height="320"><div xmlns="http://www.w3.org/1999/xhtml" style="font: 15px/1.55 Outfit,Noto Sans SC,sans-serif;color:${theme.ink};opacity:.82">${esc(state.notes)}</div></foreignObject>`;
    out+=textEl(region.label.toUpperCase(),l.map.x,l.h-state.margin+38,20,`fill="${theme.muted}" font-family="Outfit" letter-spacing="4"`);
  }else if(state.template==='mosaic'){
    if(state.layers.legend){
      const lx=l.map.x+state.margin*.8,ly=l.map.y+l.map.h-state.margin*.35;
      out+=`<g font-family="Outfit,Noto Sans SC,sans-serif" font-size="11" fill="${theme.ink}" opacity=".68" stroke-linecap="butt"><path d="M${lx} ${ly}h28" stroke="${theme.ink}" stroke-width=".65"/><text x="${lx+38}" y="${ly+4}">coastline</text><path d="M${lx+126} ${ly}h28" stroke="${theme.ink}" stroke-width=".42" stroke-dasharray="3 5"/><text x="${lx+164}" y="${ly+4}">sheet edge</text><path d="M${lx+258} ${ly-5}h10M${lx+263} ${ly-10}v10" stroke="${theme.ink}" stroke-width=".65"/><text x="${lx+278}" y="${ly+4}">settlement</text></g>`;
    }
  }else if(state.template==='travel'){
    out+=textEl(state.title,l.w/2,l.titleY,64,`text-anchor="middle" font-family="Outfit, Noto Sans SC, sans-serif" font-weight="600" fill="${theme.ink}" letter-spacing="3"`);
    out+=textEl(state.subtitle,l.w/2,l.subY,18,`text-anchor="middle" font-family="Outfit, Noto Sans SC, sans-serif" fill="${theme.muted}"`);
    out+=textEl(state.notes,l.w/2,l.notesY,16,`text-anchor="middle" font-family="Outfit, Noto Sans SC, sans-serif" fill="${theme.ink}" opacity=".72"`);
  }else if(state.template==='minimal'){
    out+=textEl(state.title,l.w/2,l.titleY,34,`text-anchor="middle" font-family="Outfit, Noto Sans SC, sans-serif" font-weight="600" fill="${theme.ink}" letter-spacing="2"`);
    out+=textEl(state.subtitle,l.w/2,l.subY,15,`text-anchor="middle" font-family="Outfit, Noto Sans SC, sans-serif" fill="${theme.muted}"`);
  }else{
    out+=textEl(state.title,state.margin,l.titleY,38,`font-family="Outfit, Noto Sans SC, sans-serif" font-weight="600" fill="${theme.ink}" letter-spacing="2"`);
    out+=textEl(state.subtitle,state.margin,l.subY,16,`font-family="Outfit, Noto Sans SC, sans-serif" fill="${theme.muted}"`);
    out+=textEl(`${region.label.toUpperCase()} / ${state.projection.toUpperCase()} / ${state.scale}`,state.margin,l.h-state.margin+22,13,`font-family="Outfit" fill="${theme.muted}" letter-spacing="2"`);
    if(state.layers.legend){
      const ly=l.h-state.margin+48;
      out+=`<g font-family="Outfit,Noto Sans SC,sans-serif" font-size="13" fill="${theme.muted}" stroke-linecap="butt"><circle cx="${state.margin+4}" cy="${ly-4}" r="3" fill="${theme.accent}"/><text x="${state.margin+16}" y="${ly}">settlement</text><path d="M${state.margin+118} ${ly-4}h36" stroke="${theme.river}" stroke-width=".65"/><text x="${state.margin+164}" y="${ly}">river</text><path d="M${state.margin+230} ${ly-4}h36" stroke="${theme.line}" stroke-width=".65"/><text x="${state.margin+276}" y="${ly}">coastline</text></g>`;
    }
  }
  svg.innerHTML=out;
  renderDataInfo();
}
