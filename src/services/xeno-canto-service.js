function xenoCountryTerm(region){
  const query=(region.boundaryQuery||region.label||state.region).split(',')[0].trim();
  if(query==='Macao')return 'Macau';
  return query;
}

function normalizeAudioUrl(file){
  if(!file)return '';
  if(file.startsWith('//'))return 'https:'+file;
  if(file.startsWith('/'))return 'https://xeno-canto.org'+file;
  return file;
}

function normalizeBioRecord(record,index){
  const lon=Number(record.lng??record.lon);
  const lat=Number(record.lat);
  return {
    id:record.id||String(index),
    kind:'bird',
    title:record.en||`${record.gen||''} ${record.sp||''}`.trim()||'Bird sound',
    scientific:`${record.gen||''} ${record.sp||''}`.trim(),
    place:record.loc||record.cnt||currentRegion().label,
    country:record.cnt||xenoCountryTerm(currentRegion()),
    quality:record.q||'',
    type:record.type||'song',
    date:record.date||'',
    credit:record.rec||'xeno-canto recordist',
    license:record.lic||'',
    audio:normalizeAudioUrl(record.file),
    page:record.url||'',
    point:Number.isFinite(lon)&&Number.isFinite(lat)?[lon,lat]:null
  };
}

function normalizeGbifRecord(record){
  const media=(record.media||[]).find(item=>item.type==='StillImage'&&item.identifier)||{};
  const lon=Number(record.decimalLongitude);
  const lat=Number(record.decimalLatitude);
  return {
    id:String(record.gbifID||record.key||media.identifier),
    title:record.vernacularName||record.species||record.scientificName||'GBIF image',
    scientific:record.scientificName||record.species||'',
    place:record.locality||record.stateProvince||record.country||currentRegion().label,
    credit:media.creator||record.recordedBy||record.datasetName||'GBIF occurrence',
    license:media.license||record.license||'',
    image:media.identifier||'',
    page:`https://www.gbif.org/occurrence/${record.gbifID||record.key}`,
    point:Number.isFinite(lon)&&Number.isFinite(lat)?[lon,lat]:null
  };
}

function gbifGeometry(bounds){
  const [w,s,e,n]=boundsPad(bounds,.04);
  return `POLYGON((${w} ${s},${e} ${s},${e} ${n},${w} ${n},${w} ${s}))`;
}

async function fetchGbifImages(kind,region,limit=32){
  const params=new URLSearchParams({
    mediaType:'StillImage',
    hasCoordinate:'true',
    limit:String(limit),
    geometry:gbifGeometry(region.bounds)
  });
  if(kind==='bird')params.set('classKey','212');
  else params.set('kingdomKey','6');
  const res=await fetch('https://api.gbif.org/v1/occurrence/search?'+params.toString());
  if(!res.ok)throw new Error('GBIF image request failed');
  const data=await res.json();
  const seen=new Set();
  return (data.results||[])
    .map(normalizeGbifRecord)
    .filter(item=>item.image&&item.point)
    .filter(item=>{
      const key=item.image;
      if(seen.has(key))return false;
      seen.add(key);
      return true;
    });
}

async function loadGbifPhotos(force=false){
  if(!state.layers.annotations)return;
  const region=currentRegion();
  if(!force&&state.gbif.region===state.region&&(state.gbif.birds.length||state.gbif.plants.length))return;
  state.gbif={...state.gbif,loading:true,error:null,region:state.region};
  renderAnnotationPanel();
  try{
    const [birds,plants]=await Promise.all([
      fetchGbifImages('bird',region,36),
      fetchGbifImages('plant',region,36)
    ]);
    state.gbif={birds,plants,loading:false,error:null,region:state.region};
  }catch(err){
    state.gbif={birds:[],plants:[],loading:false,error:err.message||'GBIF image unavailable',region:state.region};
  }
  render();
}

function fallbackBioRecords(region){
  const cities=region.cities.length?region.cities:[[region.bounds[0]+(region.bounds[2]-region.bounds[0])*.5,region.bounds[1]+(region.bounds[3]-region.bounds[1])*.5,region.label]];
  return Array.from({length:10},(_,i)=>{
    const city=cities[i%cities.length];
    const jitter=seededRandom(region.label+'fallback-bird-'+i);
    const lon=city[0]+(jitter()-.5)*(region.bounds[2]-region.bounds[0])*.08;
    const lat=city[1]+(jitter()-.5)*(region.bounds[3]-region.bounds[1])*.08;
    return {
      id:'fallback-'+i,
      kind:'bird',
      title:i<2?['Local bird sound','Regional dawn chorus'][i]:'Field bird note',
      scientific:'field recording',
      place:city[2]||region.label,
      country:region.label,
      quality:'',
      type:'song / call',
      date:'',
      credit:'xeno-canto search pending',
      license:'',
      audio:'',
      page:'',
      point:[lon,lat]
    };
  });
}

async function loadBioAnnotations(force=false){
  if(!state.layers.annotations)return;
  const region=currentRegion();
  if(!force&&state.bio.region===state.region&&state.bio.records.length)return;
  if(!state.xenoKey){
    state.bio={records:fallbackBioRecords(region),loading:false,error:'Add xeno-canto API key for live bird sounds',region:state.region};
    render();
    return;
  }
  state.bio={records:state.bio.records,loading:true,error:null,region:state.region};
  renderAnnotationPanel();
  const country=xenoCountryTerm(region);
  const query=`cnt:"${country}" q:A`;
  const url='https://xeno-canto.org/api/3/recordings?query='+encodeURIComponent(query)+(state.xenoKey?'&key='+encodeURIComponent(state.xenoKey):'');
  try{
    const res=await fetch(url);
    if(!res.ok)throw new Error(res.status===401?'xeno-canto API key required':'xeno-canto request failed');
    const data=await res.json();
    const bounds=boundsPad(region.bounds,.25);
    const records=(data.recordings||[])
      .map(normalizeBioRecord)
      .filter(record=>record.audio)
      .filter(record=>!record.point||(record.point[0]>=bounds[0]&&record.point[0]<=bounds[2]&&record.point[1]>=bounds[1]&&record.point[1]<=bounds[3]))
      .slice(0,36);
    state.bio={records:records.length?records:fallbackBioRecords(region),loading:false,error:null,region:state.region};
  }catch(err){
    state.bio={records:fallbackBioRecords(region),loading:false,error:err.message||'Bird API unavailable',region:state.region};
  }
  render();
}
