function sheetSize(){
  if(state.size==='square')return [1200,1200,.999];
  if(state.size==='poster')return [1080,1440,.75];
  if(state.size==='wide')return [1400,900,1.555];
  return [1000,1414,.707];
}

function layout(){
  const [w,h,aspect]=sheetSize();
  document.documentElement.style.setProperty('--sheet-aspect',aspect);
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
  const m=state.margin;
  if(state.template==='mosaic')return {w,h,map:{x:m*.72,y:m*.72,w:w-m*1.44,h:h-m*2.85},titleY:h-m*.86,subY:h-m*.58,notesY:h-m*.36};
  if(state.template==='travel')return {w,h,map:{x:m,y:h*.27,w:w-m*2,h:h*.55},titleY:h*.14,subY:h*.20,notesY:h*.86};
  if(state.template==='field')return {w,h,map:{x:m,y:m,w:w*.62,h:h-m*2},titleY:m+20,subY:m+54,notesX:w*.72,notesY:m+92};
  if(state.template==='minimal')return {w,h,map:{x:m*1.2,y:m*1.2,w:w-m*2.4,h:h-m*2.4},titleY:h-m*.92,subY:h-m*.55,notesY:h-m*.25};
  return {w,h,map:{x:m,y:m+120,w:w-m*2,h:h-m*2-160},titleY:m+34,subY:m+68,notesY:h-m*.72};
}
