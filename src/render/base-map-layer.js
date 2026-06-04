function renderSurveySheets(l,theme){
  const tile=Math.min(l.map.w,l.map.h)/10;
  const cols=Math.ceil(l.map.w/tile),rows=Math.ceil(l.map.h/tile);
  const ox=l.map.x+(l.map.w-cols*tile)/2;
  const oy=l.map.y+(l.map.h-rows*tile)/2;
  const terrainActive=state.layers.relief||state.layers.contours;
  let out=`<g opacity="${terrainActive ? .18 : .42}" clip-path="url(#mapClip)" stroke-linejoin="bevel" stroke-linecap="butt">`;
  for(let row=0;row<rows;row++){
    for(let col=0;col<cols;col++){
      const x=ox+col*tile;
      const y=oy+row*tile;
      const edge=row===0||col===0||row===rows-1||col===cols-1;
      out+=rectEl(x,y,tile,tile,`fill="none" stroke="${theme.ink}" stroke-width=".28" stroke-dasharray="${edge?'3 5':'0'}"`);
    }
  }
  out+='</g>';
  return out;
}

function renderImageTiles(l,theme){
  if(state.layers.relief||state.layers.contours)return '';
  const r=seededRandom(state.region+'tiles');
  const tile=Math.min(l.map.w,l.map.h)/5.2;
  const cols=Math.ceil(l.map.w/tile),rows=Math.ceil(l.map.h/tile);
  const ox=l.map.x+(l.map.w-cols*tile)/2,oy=l.map.y+(l.map.h-rows*tile)/2;
  const tileOpacity=.42;
  let out='<g clip-path="url(#mapClip)">';
  for(let row=0;row<rows;row++){
    for(let col=0;col<cols;col++){
      if(r()>.34)continue;
      const x=ox+col*tile,y=oy+row*tile,w=tile,h=tile;
      out+=`<g opacity="${tileOpacity}" clip-path="url(#landClip)">`;
      out+=rectEl(x,y,w,h,`fill="${theme.ink}" opacity=".06" stroke="${theme.ink}" stroke-width=".22"`);
      for(let k=0;k<8;k++){
        const yy=y+h*(k+.5)/8;
        out+=`<path d="M${x.toFixed(1)} ${yy.toFixed(1)}c${(w*.22).toFixed(1)} ${(r()*18-9).toFixed(1)} ${(w*.58).toFixed(1)} ${(r()*18-9).toFixed(1)} ${w.toFixed(1)} ${(r()*18-9).toFixed(1)}" stroke="${theme.paper}" stroke-width=".24" fill="none" opacity=".55"/>`;
      }
      out+='</g>';
    }
  }
  out+='</g>';
  return out;
}

function renderSurveyGlyphs(l,theme){
  const x=Math.max(34,l.map.x-32),y=l.map.y+36;
  let out=`<g fill="none" stroke="${theme.ink}" opacity=".56" stroke-linejoin="bevel" stroke-linecap="butt">`;
  out+=`<circle cx="${x}" cy="${y}" r="28" stroke-width=".55"/><circle cx="${x}" cy="${y}" r="16" stroke-width=".38"/>`;
  for(let a=0;a<360;a+=15){
    const rad=a*Math.PI/180;
    const r1=a%45===0?5:16,r2=28;
    out+=`<path d="M${(x+Math.cos(rad)*r1).toFixed(1)} ${(y+Math.sin(rad)*r1).toFixed(1)}L${(x+Math.cos(rad)*r2).toFixed(1)} ${(y+Math.sin(rad)*r2).toFixed(1)}" stroke-width="${a % 45 === 0 ? .7 : .32}"/>`;
  }
  out+=`</g>`;
  out+=textEl('N',x,y-38,12,`text-anchor="middle" fill="${theme.ink}" font-family="Outfit"`);
  out+=textEl('S',x,y+48,12,`text-anchor="middle" fill="${theme.ink}" font-family="Outfit"`);
  return out;
}

function renderPolygonLayer(polygons,mapCtx,attrs){
  return polygons.map(poly=>`<path d="${smoothPathFrom(poly,mapCtx.project,true)}" ${attrs}/>`).join('');
}

function renderLineLayer(lines,mapCtx,attrs){
  return lines.map(line=>`<path d="${smoothPathFrom(line,mapCtx.project,false)}" ${attrs}/>`).join('');
}

function renderGshhgCoastlineLayer(mapCtx,theme,isSurvey){
  const boundary=currentBoundary();
  const atlas=atlasCountryForRegion();
  const gshhg=atlas&&atlas.coastline&&atlas.coastline.length?atlas.coastline:(window.GSHHG_COASTLINES[gshhgRegionKey()]||[]);
  const lines=gshhg.length?gshhg:(boundary&&boundary.polygons?boundary.polygons:[]);
  const attrs=isSurvey
    ? [`stroke="${theme.paper}" stroke-width="1.12" opacity=".7"`,`stroke="${theme.ink}" stroke-width=".42" opacity=".78"`]
    : [`stroke="${theme.paper}" stroke-width="1.34" opacity=".75"`,`stroke="${theme.line}" stroke-width=".56" opacity=".9"`];
  return attrs.map(attr=>lines.map(line=>`<path d="${smoothPathFrom(line,mapCtx.project,false)}" fill="none" ${attr} stroke-linejoin="round" stroke-linecap="round" shape-rendering="geometricPrecision" clip-path="url(#mapClip)"/>`).join('')).join('');
}

function renderAnalyticalGrid(l,theme){
  const step=Math.min(l.map.w,l.map.h)/8;
  const terrainActive=state.layers.relief||state.layers.contours;
  let out=`<g clip-path="url(#mapClip)" stroke="${theme.ink}" opacity="${terrainActive ? .04 : .085}" stroke-linecap="butt">`;
  for(let x=l.map.x+step;x<l.map.x+l.map.w;x+=step)out+=`<path d="M${x.toFixed(1)} ${l.map.y}V${(l.map.y+l.map.h).toFixed(1)}" stroke-width="${terrainActive ? .18 : .26}"/>`;
  for(let y=l.map.y+step;y<l.map.y+l.map.h;y+=step)out+=`<path d="M${l.map.x} ${y.toFixed(1)}H${(l.map.x+l.map.w).toFixed(1)}" stroke-width="${terrainActive ? .18 : .26}"/>`;
  out+='</g>';
  return out;
}

function niceGeoStep(span,target=7){
  const raw=span/target;
  const pow=Math.pow(10,Math.floor(Math.log10(raw)));
  const scaled=raw/pow;
  const nice=scaled<=1?1:scaled<=2?2:scaled<=5?5:10;
  return nice*pow;
}

function renderCoordinateFrame(l,theme,mapCtx){
  const b=mapCtx.bounds;
  const lonStep=niceGeoStep(b[2]-b[0],8);
  const latStep=niceGeoStep(b[3]-b[1],8);
  let out=`<g clip-path="url(#mapClip)" stroke="${theme.ink}" opacity=".16" stroke-linecap="butt" fill="${theme.muted}" font-family="Outfit,Noto Sans SC,sans-serif" font-size="7">`;
  for(let lon=Math.ceil(b[0]/lonStep)*lonStep;lon<=b[2];lon+=lonStep){
    const d=lineFrom([[lon,b[1]],[lon,b[3]]],mapCtx.project);
    const [x]=mapCtx.project([lon,b[1]]);
    out+=`<path d="${d}" fill="none" stroke-width=".22"/>`;
    out+=`<text x="${x.toFixed(1)}" y="${(l.map.y+l.map.h-4).toFixed(1)}" text-anchor="middle" opacity=".55">${Math.abs(lon).toFixed(lonStep<1?1:0)}${lon<0?'W':'E'}</text>`;
  }
  for(let lat=Math.ceil(b[1]/latStep)*latStep;lat<=b[3];lat+=latStep){
    const d=lineFrom([[b[0],lat],[b[2],lat]],mapCtx.project);
    const [,y]=mapCtx.project([b[0],lat]);
    out+=`<path d="${d}" fill="none" stroke-width=".22"/>`;
    out+=`<text x="${(l.map.x+4).toFixed(1)}" y="${(y-2).toFixed(1)}" opacity=".55">${Math.abs(lat).toFixed(latStep<1?1:0)}${lat<0?'S':'N'}</text>`;
  }
  out+='</g>';
  return out;
}

function renderCityLayer(cities,mapCtx,theme,isSurvey){
  let out='';
  cities.forEach(([lon,lat,name,rank])=>{
    const [x,y]=mapCtx.project([lon,lat]),r=rank===1?4.2:3;
    if(isSurvey){
      out+=`<path d="M${x-r} ${y}h${r*2}M${x} ${y-r}v${r*2}" stroke="${theme.ink}" stroke-width=".8" opacity=".74" stroke-linecap="butt"/>`;
    }else{
      out+=`<circle cx="${x}" cy="${y}" r="${r}" fill="${theme.accent}" stroke="${theme.paper}" stroke-width=".8"/>`;
    }
    out+=textEl(name,x+8,y+4,rank===1?14:12,`font-family="Outfit, Noto Sans SC, sans-serif" fill="${theme.ink}" font-weight="${rank===1?600:500}" opacity="${isSurvey ? .62 : .9}" letter-spacing="${isSurvey?1:0}" clip-path="url(#mapClip)"`);
  });
  return out;
}
