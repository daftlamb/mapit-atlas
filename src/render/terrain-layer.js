function terrainTileFrame(tile,mapCtx){
  const [w,s,e,n]=tile.bounds;
  const [x0,y0]=mapCtx.project([w,n]);
  const [x1,y1]=mapCtx.project([e,s]);
  const x=Math.min(x0,x1),y=Math.min(y0,y1),width=Math.abs(x1-x0),height=Math.abs(y1-y0);
  return {
    x,
    y,
    width,
    height,
    project:([lon,lat])=>[
      x+((lon-w)/(e-w))*width,
      y+((n-lat)/(n-s))*height
    ]
  };
}

function renderHillshade(l,theme,mapCtx){
  if(state.terrain&&state.terrain.tiles&&state.terrain.tiles.some(tile=>tile.hillshade)){
    let out='<g clip-path="url(#mapClip)"><g clip-path="url(#landClip)" opacity=".9">';
    state.terrain.tiles.forEach(tile=>{
      const frame=terrainTileFrame(tile,mapCtx);
      const bleed=.8;
      out+=`<image href="${tile.hillshade}" x="${(frame.x-bleed).toFixed(1)}" y="${(frame.y-bleed).toFixed(1)}" width="${(frame.width+bleed*2).toFixed(1)}" height="${(frame.height+bleed*2).toFixed(1)}" preserveAspectRatio="none" opacity=".5" style="mix-blend-mode:multiply"/>`;
    });
    out+='</g></g>';
    return out;
  }
  return '';
}

function renderContours(l,theme,mapCtx){
  if(state.terrain&&state.terrain.contours&&state.terrain.contours.length){
    let out='<g clip-path="url(#mapClip)"><g clip-path="url(#landClip)" fill="none" stroke-linejoin="bevel" stroke-linecap="butt">';
    state.terrain.contours.forEach(contour=>{
      out+=`<path d="${openPathFrom(contour.points,mapCtx.project)}" stroke="${theme.ink}" stroke-width="${contour.major ? .5 : .32}" opacity="${contour.major ? .58 : .38}"/>`;
    });
    out+='</g></g>';
    return out;
  }
  if(state.terrain&&state.terrain.tiles&&state.terrain.tiles.some(tile=>tile.contours&&tile.contours.length)){
    let out='<g clip-path="url(#mapClip)"><g clip-path="url(#landClip)" fill="none" stroke-linejoin="bevel" stroke-linecap="butt">';
    state.terrain.tiles.forEach(tile=>{
      const frame=terrainTileFrame(tile,mapCtx);
      (tile.contours||[]).forEach(contour=>{
        out+=`<path d="${openPathFrom(contour.points,frame.project)}" stroke="${theme.ink}" stroke-width="${contour.major ? .5 : .32}" opacity="${contour.major ? .58 : .38}"/>`;
      });
    });
    out+='</g></g>';
    return out;
  }
  return '';
}
