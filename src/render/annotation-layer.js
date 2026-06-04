function vegetationNote(region){
  const gbif=state.gbif.plants[0];
  if(gbif)return {...gbif,id:'vegetation',kind:'vegetation',type:'GBIF still image'};
  const r=seededRandom(region.label+'vegetation');
  const x=region.bounds[0]+(region.bounds[2]-region.bounds[0])*(.22+r()*.18);
  const y=region.bounds[1]+(region.bounds[3]-region.bounds[1])*(.28+r()*.22);
  return {id:'vegetation',kind:'vegetation',title:'Vegetation texture',scientific:'NDVI / land cover note',place:region.label,type:'remote-sensing annotation',credit:'NASA vegetation-index source later',point:[x,y]};
}

function vegetationNotes(region,count=14){
  const r=seededRandom(region.label+'vegetation-icons');
  const gbifPlants=state.gbif.plants.slice(0,count).map((item,i)=>({...item,id:'vegetation-'+i,kind:'vegetation',type:'GBIF still image'}));
  if(gbifPlants.length)return gbifPlants;
  return Array.from({length:count},(_,i)=>({
    id:'vegetation-'+i,
    kind:'vegetation',
    title:i===0?'Vegetation texture':'Vegetation patch',
    scientific:'NDVI / land cover note',
    place:region.label,
    type:'remote-sensing annotation',
    credit:'NASA vegetation-index source later',
    point:[
      region.bounds[0]+(region.bounds[2]-region.bounds[0])*(.16+r()*.68),
      region.bounds[1]+(region.bounds[3]-region.bounds[1])*(.16+r()*.68)
    ]
  }));
}

function annotationNotes(region){
  const birds=(state.bio.records.length?state.bio.records:fallbackBioRecords(region)).slice(0,2);
  const gbifBirds=state.gbif.birds.slice(0,2);
  const mergedBirds=birds.map((bird,index)=>({
    ...bird,
    image:(gbifBirds[index]||gbifBirds[0]||{}).image,
    imageCredit:(gbifBirds[index]||gbifBirds[0]||{}).credit,
    imagePage:(gbifBirds[index]||gbifBirds[0]||{}).page
  }));
  return [vegetationNote(region),...mergedBirds];
}

function annotationLayout(l,index,total){
  const map=l.map;
  const w=Math.min(176,map.w*.28);
  const h=index===0?136:150;
  const slots=[
    {x:map.x+map.w*.08,y:map.y+map.h*.40,w:w*1.08,h:136},
    {x:map.x+map.w*.56,y:map.y+map.h*.22,w,h:150},
    {x:map.x+map.w*.66,y:map.y+map.h*.55,w:h*.78,h:158}
  ];
  const slot=slots[index%slots.length];
  return {
    x:Math.max(8,Math.min(l.w-slot.w-8,slot.x)),
    y:Math.max(8,Math.min(l.h-slot.h-8,slot.y)),
    w:slot.w,
    h:slot.h
  };
}

function annotationOffset(index){
  const group=state.annotationOffsets[state.region]||{};
  return group[index]||{dx:0,dy:0};
}

function setAnnotationOffset(index,dx,dy){
  if(!state.annotationOffsets[state.region])state.annotationOffsets[state.region]={};
  state.annotationOffsets[state.region][index]={dx,dy};
}

function positionedAnnotationBox(l,index,total){
  const box=annotationLayout(l,index,total);
  const off=annotationOffset(index);
  return {
    ...box,
    x:Math.max(4,Math.min(l.w-box.w-4,box.x+off.dx)),
    y:Math.max(4,Math.min(l.h-box.h-4,box.y+off.dy))
  };
}

function printFxAttrs(){
  if(state.annotationFx==='none'||fxStrength()<=0)return '';
  if(state.annotationFx==='duotone')return 'filter="url(#printDuotone)"';
  if(state.annotationFx==='halftone')return 'filter="url(#printHalftone)"';
  return 'filter="url(#printDither)"';
}

function fxStrength(){
  return Math.max(0,Math.min(1,(Number(state.annotationFxStrength)||0)/100));
}

function renderMiniAnnotationIcon(note,mapCtx,theme,index){
  if(!note.point)return '';
  const p=mapCtx.project(note.point);
  if(!pointInRect(p,mapCtx.map,8))return '';
  const isBird=note.kind==='bird';
  const r=isBird?3.8:3.5;
  const label=index<10?(note.title||note.scientific||'').slice(0,18):'';
  let out=`<g clip-path="url(#mapClip)" font-family="Outfit,Noto Sans SC,sans-serif">`;
  out+=`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r+2}" fill="${theme.paper}" opacity=".82" stroke="${theme.ink}" stroke-width=".28"/>`;
  const href=isBird?ANNOTATION_ASSETS.birdIcon:(ANNOTATION_ASSETS.plantIcons[state.annotationPlantIcon]||ANNOTATION_ASSETS.plantIcons.leaf);
  const size=isBird?12:13;
  out+=`<image href="${href}" x="${(p[0]-size/2).toFixed(1)}" y="${(p[1]-size/2).toFixed(1)}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" opacity="${isBird?.86:.72}"/>`;
  if(label)out+=textEl(label,p[0]+5,p[1]+2.5,5.8,`fill="${theme.muted}" opacity=".52" letter-spacing=".45"`);
  out+='</g>';
  return out;
}

function renderImageFxOverlay(x,y,w,h,theme){
  const s=fxStrength();
  if(state.annotationFx==='none'||s<=0)return '';
  if(state.annotationFx==='halftone')return rectEl(x,y,w,h,`fill="url(#bioHalftone)" opacity="${(.06+s*.3).toFixed(2)}"`);
  if(state.annotationFx==='duotone')return rectEl(x,y,w,h,`fill="#b9c8aa" opacity="${(.06+s*.3).toFixed(2)}" style="mix-blend-mode:multiply"`);
  return rectEl(x,y,w,h,`fill="url(#bioDither)" opacity="${(.08+s*.46).toFixed(2)}"`);
}

function renderCreditText(note){
  const credit=note.imageCredit||note.credit||note.license||'';
  return credit.replace(/^https?:\/\/\S+/,'').slice(0,34);
}

function renderBirdPlate(x,y,w,h,note,theme,index){
  const imgH=h-30;
  const fallback=ANNOTATION_ASSETS.birds[Math.abs(String(note.id||note.title).split('').reduce((sum,ch)=>sum+ch.charCodeAt(0),0))%ANNOTATION_ASSETS.birds.length];
  const href=note.image||fallback;
  const clip=`noteImageClip${index}`;
  let out=`<clipPath id="${clip}">${rectEl(x,y,w,imgH)}</clipPath><g clip-path="url(#${clip})">`;
  out+=rectEl(x,y,w,imgH,`fill="${theme.paper}"`);
  out+=`<image href="${esc(href)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${imgH.toFixed(1)}" preserveAspectRatio="xMidYMid slice" ${printFxAttrs()}/>`;
  out+=renderImageFxOverlay(x,y,w,imgH,theme);
  out+=`</g>`;
  return out;
}

function renderVegetationPlate(x,y,w,h,note,theme,index){
  const imgH=h-30;
  const clip=`noteImageClip${index}`;
  let out=`<clipPath id="${clip}">${rectEl(x,y,w,imgH)}</clipPath><g clip-path="url(#${clip})">`;
  out+=rectEl(x,y,w,imgH,`fill="${theme.land}" opacity=".9"`);
  out+=`<image href="${esc(note.image||ANNOTATION_ASSETS.plant)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${imgH.toFixed(1)}" preserveAspectRatio="xMidYMid slice" ${printFxAttrs()}/>`;
  out+=renderImageFxOverlay(x,y,w,imgH,theme);
  out+='</g>';
  return out;
}

function renderAnnotationCard(note,box,anchor,theme,index){
  const {x,y,w,h}=box;
  const cardStroke=theme.ink;
  const labelBg=state.theme==='night'?'#f2f0e8':'#f8f5eb';
  const labelInk='#171717';
  const labelMuted='#737373';
  const edge=cardEdgePoint(box,anchor);
  const audioIndex=note.kind==='bird'?state.bio.records.findIndex(record=>record.id===note.id&&record.audio):'-1';
  let out=`<g data-note-index="${index}" font-family="Outfit,Noto Sans SC,sans-serif" clip-path="url(#sheetClip)" style="cursor:move">`;
  out+=`<path d="M${anchor[0].toFixed(1)} ${anchor[1].toFixed(1)}L${edge[0].toFixed(1)} ${edge[1].toFixed(1)}" stroke="${theme.ink}" stroke-width=".48" opacity=".58" fill="none"/>`;
  out+=rectEl(anchor[0]-3,anchor[1]-3,6,6,`fill="${theme.paper}" stroke="${theme.ink}" stroke-width=".7"`);
  out+=rectEl(x,y,w,h,`fill="${theme.paper}" stroke="${cardStroke}" stroke-width="${index===2?1.5:.8}"`);
  out+=note.kind==='vegetation'?renderVegetationPlate(x,y,w,h,note,theme,index):renderBirdPlate(x,y,w,h,note,theme,index);
  out+=rectEl(x+1,y+h-30,w-2,29,`fill="${labelBg}" opacity=".96"`);
  out+=textEl(note.kind==='vegetation'?'VEGETATION':'BIRD SOUND',x+8,y+h-18,8,`fill="${labelMuted}" letter-spacing="1.4" font-weight="600"`);
  out+=textEl(note.title,x+8,y+h-7,10,`fill="${labelInk}" font-weight="600"`);
  if(note.image)out+=textEl(renderCreditText(note)||'GBIF',x+w-8,y+h-18,6.5,`text-anchor="end" fill="${labelMuted}" opacity=".72" letter-spacing=".4"`);
  if(audioIndex>=0){
    const bx=x+w-36,by=y+h-25;
    out+=`<g data-audio-index="${audioIndex}" style="cursor:pointer"><rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="24" height="18" rx="3" fill="${labelInk}" opacity=".92"/><path d="M${(bx+9).toFixed(1)} ${(by+5).toFixed(1)}L${(bx+9).toFixed(1)} ${(by+13).toFixed(1)}L${(bx+16).toFixed(1)} ${(by+9).toFixed(1)}Z" fill="${labelBg}"/></g>`;
  }
  out+=`</g>`;
  return out;
}

function renderAnnotations(l,theme,mapCtx){
  if(!state.layers.annotations)return '';
  const region=currentRegion();
  const soundBirds=(state.bio.records.length?state.bio.records:fallbackBioRecords(region));
  const birds=(state.gbif.birds.length?state.gbif.birds.map((item,index)=>({...item,id:'gbif-bird-'+index,kind:'bird'})):soundBirds).slice(0,28);
  const plants=vegetationNotes(region,18);
  const notes=annotationNotes(region).slice(0,3);
  let out='<g id="fieldNotes">';
  out+=plants.map((note,index)=>renderMiniAnnotationIcon(note,mapCtx,theme,index)).join('');
  out+=birds.map((note,index)=>renderMiniAnnotationIcon(note,mapCtx,theme,index)).join('');
  notes.forEach((note,index)=>{
    const box=positionedAnnotationBox(l,index,notes.length);
    const point=note.point||[(mapCtx.bounds[0]+mapCtx.bounds[2])/2,(mapCtx.bounds[1]+mapCtx.bounds[3])/2];
    const projected=clampPointToRect(mapCtx.project(point),mapCtx.map,10);
    out+=renderAnnotationCard(note,box,projected,theme,index);
  });
  out+='</g>';
  return out;
}
