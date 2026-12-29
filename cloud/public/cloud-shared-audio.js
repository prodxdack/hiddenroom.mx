const audio = document.querySelector('#cloud-share-audio');
const container = document.querySelector('#cloud-share-waveform');
const toggle = document.querySelector('#cloud-share-toggle');
const status = document.querySelector('#cloud-share-status');

if (audio && container && toggle) {
  const sync = () => {
    const playing = !audio.paused;
    toggle.setAttribute('aria-label', playing ? 'Pausar audio' : 'Reproducir audio');
    toggle.textContent = playing ? 'Ⅱ' : '▶';
  };
  toggle.addEventListener('click', () => audio.paused ? audio.play().catch(() => {}) : audio.pause());
  audio.addEventListener('play', sync);
  audio.addEventListener('pause', sync);
  sync();

  const drawWave = (peaks) => {
    const width = 640, height = 58, mid = height / 2, gap = 3, bar = (width - gap * (peaks.length - 1)) / peaks.length;
    const lines = peaks.map((peak, index) => {
      const amplitude = Math.max(3, Math.min(mid - 2, peak * (mid - 3)));
      const x = index * (bar + gap) + bar / 2;
      return '<line data-wave-bar="' + index + '" x1="' + x.toFixed(2) + '" x2="' + x.toFixed(2) + '" y1="' + (mid-amplitude).toFixed(2) + '" y2="' + (mid+amplitude).toFixed(2) + '" stroke-width="' + Math.max(2,bar).toFixed(2) + '" stroke-linecap="round"/>';
    }).join('');
    container.insertAdjacentHTML('afterbegin', '<svg class="shared-wave-svg" viewBox="0 0 '+width+' '+height+'" preserveAspectRatio="none" width="100%" height="58" style="display:block;width:100%;height:58px" aria-hidden="true">'+lines+'</svg>');
    const bars = [...container.querySelectorAll('[data-wave-bar]')];
    const update = () => {
      const fraction = audio.duration > 0 ? audio.currentTime / audio.duration : 0;
      const played = Math.floor(fraction * bars.length);
      bars.forEach((line, index) => line.setAttribute('stroke', index < played ? '#197b6d' : 'rgba(91,133,128,.48)'));
    };
    audio.addEventListener('timeupdate', update);
    audio.addEventListener('loadedmetadata', update);
    container.addEventListener('click', (event) => {
      if (event.target.closest('.audio-toggle')) return;
      const rect = container.getBoundingClientRect();
      if (rect.width && Number.isFinite(audio.duration)) audio.currentTime = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * audio.duration;
    });
    update();
  };

  const parseWavPeaks = async (url, total) => {
    const head = await fetch(url, { headers: { Range: 'bytes=0-1048575' } });
    if (head.status !== 206) throw new Error('Range requests unavailable');
    const v = new DataView(await head.arrayBuffer());
    if (v.byteLength < 44 || v.getUint32(0, false) !== 0x52494646 || v.getUint32(8, false) !== 0x57415645) throw new Error('Unsupported WAV');
    let p=12, format=0, channels=0, rate=0, bits=0, align=0, dataAt=-1, dataSize=0;
    while (p+8<=v.byteLength) {
      const id=String.fromCharCode(v.getUint8(p),v.getUint8(p+1),v.getUint8(p+2),v.getUint8(p+3));
      const size=v.getUint32(p+4,true), body=p+8;
      if(id==='fmt '&&size>=16&&body+16<=v.byteLength){
        format=v.getUint16(body,true);channels=v.getUint16(body+2,true);rate=v.getUint32(body+4,true);align=v.getUint16(body+12,true);bits=v.getUint16(body+14,true);
        if(format===0xfffe&&size>=40&&body+26<=v.byteLength)format=v.getUint16(body+24,true);
      }
      if(id==='data'){dataAt=body;dataSize=Math.min(size,Math.max(0,total-body));break}
      p=body+size+(size%2);
    }
    if(dataAt<0||dataAt>=v.byteLength||!channels||!rate||!align||![1,3].includes(format)||![8,16,24,32].includes(bits))throw new Error('Unsupported WAV encoding');
    const count=96, peaks=new Float32Array(count), windowBytes=Math.max(4096,align*256);
    let next=0,ok=true;
    await Promise.all(Array.from({length:8},async()=>{while(ok){
      const index=next++;if(index>=count)return;
      let start=dataAt+Math.floor((index+.5)*dataSize/count)-Math.floor(windowBytes/2);
      start=Math.max(dataAt,start);start+=((align-(start-dataAt)%align)%align);
      const end=Math.min(dataAt+dataSize-1,start+windowBytes-1);
      try{
        const res=await fetch(url,{headers:{Range:'bytes='+start+'-'+end}});
        if(res.status!==206){ok=false;return}
        const b=new DataView(await res.arrayBuffer()),sampleBytes=bits/8;let peak=0;
        for(let f=0;f+align<=b.byteLength;f+=align)for(let c=0;c<channels;c++){
          const x=f+c*sampleBytes;let n=0;
          if(format===3&&bits===32)n=b.getFloat32(x,true);
          else if(bits===8)n=(b.getUint8(x)-128)/128;
          else if(bits===16)n=b.getInt16(x,true)/32768;
          else if(bits===24){let q=b.getUint8(x)|(b.getUint8(x+1)<<8)|(b.getUint8(x+2)<<16);if(q&0x800000)q|=0xff000000;n=q/8388608}
          else if(bits===32)n=b.getInt32(x,true)/2147483648;
          peak=Math.max(peak,Math.abs(n));
        }
        peaks[index]=peak;
      }catch{ok=false}
    }}));
    if(!ok)throw new Error('Could not read WAV ranges');
    const max=Math.max(...peaks);
    if(max>0)for(let i=0;i<peaks.length;i++)peaks[i]/=max;
    return peaks;
  };

  const url=audio.currentSrc||audio.src;
  const originalName=document.querySelector('h1')?.textContent?.trim()||'';
  const isWav=audio.dataset.wav==='true'||/\.wav(?:$|\?)/i.test(url)||/\.wav$/i.test(originalName);
  try {
    if(isWav) {
      drawWave(await parseWavPeaks(url,Number(audio.dataset.size||0)));
    } else {
      const module=await import('/assets/vendor/wavesurfer.esm.js');
      const WaveSurfer=module.default||module.WaveSurfer||module;
      const ws=WaveSurfer.create({container,media:audio,height:58,waveColor:'rgba(91,133,128,.48)',progressColor:'#197b6d',cursorColor:'#155f56',cursorWidth:2,barWidth:2,barGap:3,barRadius:2,normalize:true,interact:true});
      ws.on('ready',()=>status?.remove());
      await ws.load(url);
    }
    status?.remove();
  } catch (error) {
    if(status) status.textContent='No se pudo generar la onda: ' + (error?.message || 'formato no compatible') + '. Puedes reproducir o descargar el audio.';
    console.error('MysAuth shared waveform failed', error);
  }
}
