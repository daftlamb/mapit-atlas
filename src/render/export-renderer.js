function svgMarkup(){
  const clone=svg.cloneNode(true);
  clone.setAttribute('xmlns','http://www.w3.org/2000/svg');
  return '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n'+clone.outerHTML;
}

function downloadBlob(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),800);
}

function downloadSvg(){downloadBlob(new Blob([svgMarkup()],{type:'image/svg+xml'}),`mapit-atlas-${state.region.toLowerCase()}.svg`)}

function downloadPng(){
  const [w,h]=sheetSize();
  const img=new Image();
  const url=URL.createObjectURL(new Blob([svgMarkup()],{type:'image/svg+xml'}));
  img.onload=()=>{
    const c=document.createElement('canvas');c.width=w*2;c.height=h*2;
    const ctx=c.getContext('2d');ctx.fillStyle=currentTheme().paper;ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
    c.toBlob(blob=>downloadBlob(blob,`mapit-atlas-${state.region.toLowerCase()}.png`),'image/png');
    URL.revokeObjectURL(url);
  };
  img.src=url;
}
