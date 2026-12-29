const WAV_RANGE_HEADER = 1024 * 1024;
const isWavType = (audio) => audio.dataset.wav === 'true' || /\.wav(?:$|\?)/i.test(audio.currentSrc || audio.src);

async function sampleWavPeaks(url, total, count = 64) {
  const response = await fetch(url, { headers: { Range: 'bytes=0-' + (WAV_RANGE_HEADER - 1) } });
  if (response.status !== 206) throw new Error('El servidor no permitió leer fragmentos del WAV.');
  const view = new DataView(await response.arrayBuffer());
  if (view.byteLength < 44 || view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) throw new Error('El WAV tiene una cabecera no compatible.');
  let offset=12,format=0,channels=0,rate=0,bits=0,align=0,dataOffset=-1,dataSize=0;
  while(offset+8<=view.byteLength){
    const id=String.fromCharCode(view.getUint8(offset),view.getUint8(offset+1),view.getUint8(offset+2),view.getUint8(offset+3));
    const size=view.getUint32(offset+4,true),body=offset+8;
    if(id==='fmt '&&size>=16&&body+16<=view.byteLength){
      format=view.getUint16(body,true);channels=view.getUint16(body+2,true);rate=view.getUint32(body+4,true);align=view.getUint16(body+12,true);bits=view.getUint16(body+14,true);
      if(format===0xfffe&&size>=40&&body+26<=view.byteLength)format=view.getUint16(body+24,true);
    }
    if(id==='data'){dataOffset=body;dataSize=Math.min(size,Math.max(0,total-body));break}
    offset=body+size+(size%2);
  }
  if(dataOffset<0||dataOffset>=view.byteLength||!channels||!rate||!align||![1,3].includes(format)||![8,16,24,32].includes(bits))throw new Error('El formato interno del WAV no es compatible.');
  const duration=dataSize/(align*rate),windowBytes=Math.max(4096,align*256),peaks=new Float32Array(count);
  if(!Number.isFinite(duration)||duration<=0)throw new Error('El WAV no contiene audio legible.');
  let next=0,ok=true;
  await Promise.all(Array.from({length:8},async()=>{while(ok){
    const index=next++;if(index>=count)return;
    let start=dataOffset+Math.floor((index+.5)*dataSize/count)-Math.floor(windowBytes/2);
    start=Math.max(dataOffset,start);start+=((align-(start-dataOffset)%align)%align);
    const end=Math.min(dataOffset+dataSize-1,start+windowBytes-1);
    try{
      const part=await fetch(url,{headers:{Range:'bytes='+start+'-'+end}});
      if(part.status!==206){ok=false;return}
      const bytes=new DataView(await part.arrayBuffer()),sampleBytes=bits/8;let peak=0;
      for(let frame=0;frame+align<=bytes.byteLength;frame+=align)for(let channel=0;channel<channels;channel++){
        const pos=frame+channel*sampleBytes;let value=0;
        if(format===3&&bits===32)value=bytes.getFloat32(pos,true);
        else if(bits===8)value=(bytes.getUint8(pos)-128)/128;
        else if(bits===16)value=bytes.getInt16(pos,true)/32768;
        else if(bits===24){let n=bytes.getUint8(pos)|(bytes.getUint8(pos+1)<<8)|(bytes.getUint8(pos+2)<<16);if(n&0x800000)n|=0xff000000;value=n/8388608}
        else if(bits===32)value=bytes.getInt32(pos,true)/2147483648;
        peak=Math.max(peak,Math.abs(value));
      }
      peaks[index]=peak;
    }catch{ok=false}
  }}));
  if(!ok)throw new Error('Falló la lectura de los fragmentos del WAV.');
  let max=0;for(const peak of peaks)max=Math.max(max,peak);if(max)for(let i=0;i<count;i++)peaks[i]/=max;
  return{peaks,duration};
}

export function mountCloudAudioPreview(root) {
  const component = root.matches?.('.cloud-audio-preview') ? root : root.querySelector('.cloud-audio-preview');
  if(!component||component.dataset.mounted==='true')return()=>{};
  const container=component.querySelector('.cloud-audio-waveform');
  const audio=component.querySelector('.cloud-audio-media');
  const toggle=component.querySelector('.cloud-audio-toggle');
  const status=component.querySelector('.cloud-audio-waveform-status');
  if(!container||!audio||!toggle)return()=>{};
  component.dataset.mounted='true';
  let destroyed=false,waveSurfer=null;
  const sync=()=>{const playing=!audio.paused;toggle.setAttribute('aria-label',playing?'Pausar audio':'Reproducir audio');toggle.textContent=playing?'Ⅱ':'▶'};
  const onToggle=(event)=>{event.stopPropagation();if(audio.paused)audio.play().catch(()=>{});else audio.pause()};
  toggle.addEventListener('click',onToggle);audio.addEventListener('play',sync);audio.addEventListener('pause',sync);sync();
  const draw=(peaks)=>{
    const bars=document.createElement('div');bars.className='cloud-audio-bars';bars.setAttribute('aria-hidden','true');
    for(let i=0;i<peaks.length;i++){const bar=document.createElement('i');bar.style.height=Math.max(5,Math.min(52,peaks[i]*52))+'px';bars.appendChild(bar)}
    container.insertBefore(bars,container.firstChild);
    const update=()=>{const played=audio.duration>0?Math.floor(audio.currentTime/audio.duration*peaks.length):0;for(let i=0;i<bars.children.length;i++){const bar=bars.children[i];if(bar)bar.style.backgroundColor=i<played?'#197b6d':'#a2b8b2'}};
    audio.addEventListener('timeupdate',update);audio.addEventListener('loadedmetadata',update);
    container.addEventListener('click',seek);update();
  };
  const seek=(event)=>{if(event.target.closest('.cloud-audio-toggle'))return;const rect=container.getBoundingClientRect();if(rect.width&&Number.isFinite(audio.duration))audio.currentTime=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width))*audio.duration};
  (async()=>{
    try{
      const url=audio.currentSrc||audio.src;
      if(isWavType(audio)){const sampled=await sampleWavPeaks(url,Number(audio.dataset.size||0));if(destroyed)return;draw(sampled.peaks)}
      else{
        const module=await import('/assets/vendor/wavesurfer.esm.js');if(destroyed)return;
        const WaveSurfer=module.default||module.WaveSurfer||module;
        waveSurfer=WaveSurfer.create({container,media:audio,height:58,waveColor:'rgba(91,133,128,.48)',progressColor:'#197b6d',cursorColor:'#155f56',cursorWidth:2,barWidth:2,barGap:2,barRadius:2,normalize:true,interact:true});
        waveSurfer.on('ready',()=>status?.remove());waveSurfer.on('error',()=>{if(status)status.textContent='No se pudo generar la forma de onda; puedes reproducir el audio.'});
        await waveSurfer.load(url);
      }
      if(!destroyed)status?.remove();
    }catch(error){if(status)status.textContent='No se pudo generar la onda: '+(error?.message||'formato no compatible')+'.';console.error('MysAuth Cloud audio preview failed',error)}
  })();
  return()=>{destroyed=true;toggle.removeEventListener('click',onToggle);audio.removeEventListener('play',sync);audio.removeEventListener('pause',sync);container.removeEventListener('click',seek);if(waveSurfer){try{waveSurfer.destroy()}catch{}}audio.pause();component.dataset.mounted='false'};
}

if(document.querySelector('#cloud-share-audio'))mountCloudAudioPreview(document);
