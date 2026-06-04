function esc(str){return String(str).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}

function rectEl(x,y,w,h,attrs=''){return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${attrs}/>`}

function textEl(text,x,y,size,attrs=''){return `<text x="${x}" y="${y}" font-size="${size}" ${attrs}>${esc(text)}</text>`}

function seededRandom(seed){
  let h=2166136261;
  for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619)}
  return ()=>{h+=0x6D2B79F5;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}
}

function limitFeatures(features,max){
  if(features.length<=max)return features;
  const step=features.length/max;
  const picked=[];
  for(let i=0;picked.length<max&&Math.floor(i)<features.length;i+=step)picked.push(features[Math.floor(i)]);
  return picked;
}
