function pathFrom(coords,proj){return coords.map((p,i)=>`${i?'L':'M'}${proj(p)[0].toFixed(2)} ${proj(p)[1].toFixed(2)}`).join(' ')+'Z'}

function lineFrom(coords,proj){return coords.map((p,i)=>`${i?'L':'M'}${proj(p)[0].toFixed(2)} ${proj(p)[1].toFixed(2)}`).join(' ')}

function openPathFrom(coords,proj){return coords.map((p,i)=>`${i?'L':'M'}${proj(p)[0].toFixed(2)} ${proj(p)[1].toFixed(2)}`).join(' ')}

function smoothPathFrom(coords,proj,closed=true){
  if(coords.length<4)return closed?pathFrom(coords,proj):lineFrom(coords,proj);
  const pts=dedupeScreenPoints(coords.map(proj),1.6);
  const source=closed?pts.slice(0,-1):pts;
  const midpoint=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  if(source.length<3)return closed?pathFrom(coords,proj):lineFrom(coords,proj);
  let d='';
  if(closed){
    const last=source[source.length-1],first=source[0];
    const start=midpoint(last,first);
    d=`M${start[0].toFixed(2)} ${start[1].toFixed(2)}`;
    for(let i=0;i<source.length;i++){
      const p=source[i],next=source[(i+1)%source.length];
      const end=midpoint(p,next);
      d+=` Q${p[0].toFixed(2)} ${p[1].toFixed(2)} ${end[0].toFixed(2)} ${end[1].toFixed(2)}`;
    }
    return d+' Z';
  }
  d=`M${source[0][0].toFixed(2)} ${source[0][1].toFixed(2)}`;
  for(let i=1;i<source.length-1;i++){
    const end=midpoint(source[i],source[i+1]);
    d+=` Q${source[i][0].toFixed(2)} ${source[i][1].toFixed(2)} ${end[0].toFixed(2)} ${end[1].toFixed(2)}`;
  }
  const last=source[source.length-1];
  return d+` L${last[0].toFixed(2)} ${last[1].toFixed(2)}`;
}

function dedupeScreenPoints(points,minDist){
  if(points.length<3)return points;
  const out=[points[0]];
  for(let i=1;i<points.length;i++){
    const prev=out[out.length-1],p=points[i];
    if(Math.hypot(p[0]-prev[0],p[1]-prev[1])>=minDist)out.push(p);
  }
  if(out.length>2&&Math.hypot(out[0][0]-out[out.length-1][0],out[0][1]-out[out.length-1][1])<minDist)out[out.length-1]=out[0];
  return out;
}

function boundsPad(bounds,pct=.08){const [x0,y0,x1,y1]=bounds;const dx=x1-x0,dy=y1-y0;return [x0-dx*pct,y0-dy*pct,x1+dx*pct,y1+dy*pct]}

function pointLineDistance(p,a,b){
  const x=p[0],y=p[1],x1=a[0],y1=a[1],x2=b[0],y2=b[1];
  const dx=x2-x1,dy=y2-y1;
  if(dx===0&&dy===0)return Math.hypot(x-x1,y-y1);
  const t=Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(x-(x1+t*dx),y-(y1+t*dy));
}

function simplifyRing(points,tolerance){
  if(points.length<=12)return points;
  const keep=new Uint8Array(points.length);
  keep[0]=1;keep[points.length-1]=1;
  const stack=[[0,points.length-1]];
  while(stack.length){
    const [first,last]=stack.pop();
    let maxDist=0,index=0;
    for(let i=first+1;i<last;i++){
      const dist=pointLineDistance(points[i],points[first],points[last]);
      if(dist>maxDist){maxDist=dist;index=i}
    }
    if(maxDist>tolerance){
      keep[index]=1;
      stack.push([first,index],[index,last]);
    }
  }
  const simplified=points.filter((_,i)=>keep[i]);
  if(simplified.length&&(
    simplified[0][0]!==simplified[simplified.length-1][0]||
    simplified[0][1]!==simplified[simplified.length-1][1]
  )) simplified.push(simplified[0]);
  return simplified;
}

function ringTouchesBounds(ring,bounds){
  const [x0,y0,x1,y1]=boundsPad(bounds,.18);
  return ring.some(([x,y])=>x>=x0&&x<=x1&&y>=y0&&y<=y1);
}

function polygonBounds(polygons){
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  polygons.forEach(ring=>ring.forEach(([x,y])=>{
    if(x<minX)minX=x;if(x>maxX)maxX=x;
    if(y<minY)minY=y;if(y>maxY)maxY=y;
  }));
  return Number.isFinite(minX)?[minX,minY,maxX,maxY]:null;
}

function geojsonToPolygons(geojson,region){
  const raw=geojson.type==='Polygon'
    ? [geojson.coordinates[0]]
    : geojson.type==='MultiPolygon'
      ? geojson.coordinates.map(poly=>poly[0])
      : [];
  const rawBounds=polygonBounds(raw.map(ring=>ring.map(p=>[Number(p[0]),Number(p[1])])))||region.bounds;
  const span=Math.max(rawBounds[2]-rawBounds[0],rawBounds[3]-rawBounds[1]);
  const tolerance=span/12000;
  const polygons=raw
    .filter(ring=>ring&&ring.length>4)
    .map(ring=>simplifyRing(ring.map(p=>[Number(p[0]),Number(p[1])]),tolerance))
    .filter(ring=>ring.length>4);
  return polygons;
}
const BOUNDARY_CACHE_PREFIX='mapitAtlasBoundary:';

function clampPointToRect(p,rect,pad=0){
  return [
    Math.max(rect.x+pad,Math.min(rect.x+rect.w-pad,p[0])),
    Math.max(rect.y+pad,Math.min(rect.y+rect.h-pad,p[1]))
  ];
}

function pointInRect(p,rect,pad=0){
  return p[0]>=rect.x+pad&&p[0]<=rect.x+rect.w-pad&&p[1]>=rect.y+pad&&p[1]<=rect.y+rect.h-pad;
}

function cardEdgePoint(box,anchor){
  const cx=box.x+box.w/2,cy=box.y+box.h/2;
  const dx=anchor[0]-cx,dy=anchor[1]-cy;
  if(Math.abs(dx/box.w)>Math.abs(dy/box.h)){
    const x=dx>0?box.x+box.w:box.x;
    return [x,cy+dy*((x-cx)/(dx||1))];
  }
  const y=dy>0?box.y+box.h:box.y;
  return [cx+dx*((y-cy)/(dy||1)),y];
}
