import WaveSurfer from '/assets/vendor/wavesurfer.esm.js';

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

  const wavesurfer = WaveSurfer.create({
    container, media: audio, height: 58,
    waveColor: 'rgba(91,133,128,.34)', progressColor: '#197b6d',
    cursorColor: '#155f56', cursorWidth: 2, barWidth: 2, barGap: 2,
    barRadius: 2, normalize: true, interact: true
  });
  wavesurfer.on('ready', () => status?.remove());
  wavesurfer.on('error', () => { if (status) status.textContent = 'No se pudo generar la forma de onda; puedes reproducir el audio.'; });

  try {
    const url = audio.currentSrc || audio.src;
    const total = Number(audio.dataset.size || 0);
    const head = await fetch(url, { headers: { Range: 'bytes=0-65535' } });
    if (head.status !== 206) throw new Error('range unsupported');
    const buffer = await head.arrayBuffer(), v = new DataView(buffer);
    if (v.byteLength < 44 || v.getUint32(0, false) !== 0x52494646 || v.getUint32(8, false) !== 0x57415645) throw new Error('not wav');
    let p = 12, format = 0, channels = 0, rate = 0, bits = 0, align = 0, dataAt = -1, dataSize = 0;
    while (p + 8 <= v.byteLength) {
      const id = String.fromCharCode(v.getUint8(p), v.getUint8(p+1), v.getUint8(p+2), v.getUint8(p+3));
      const size = v.getUint32(p+4, true), body = p+8;
      if (id === 'fmt ' && size >= 16 && body+16 <= v.byteLength) {
        format=v.getUint16(body,true); channels=v.getUint16(body+2,true); rate=v.getUint32(body+4,true); align=v.getUint16(body+12,true); bits=v.getUint16(body+14,true);
        if (format===0xfffe && size>=40 && body+26<=v.byteLength) format=v.getUint16(body+24,true);
      }
      if (id==='data') { dataAt=body; dataSize=Math.min(size,Math.max(0,total-body)); break; }
      p=body+size+(size%2);
    }
    if (dataAt < 0 || dataAt >= 65536 || !channels || !rate || !align || ![1,3].includes(format) || ![8,16,24,32].includes(bits)) throw new Error('unsupported wav');
    const duration=dataSize/(align*rate), count=64, peaks=new Float32Array(count), windowBytes=Math.max(4096,align*256);
    let next=0, ok=true;
    await Promise.all(Array.from({length:8},async()=>{ while(ok) {
      const index=next++; if(index>=count) return;
      let start=dataAt+Math.floor((index+.5)*dataSize/count)-Math.floor(windowBytes/2);
      start=Math.max(dataAt,start); start+=((align-(start-dataAt)%align)%align);
      const end=Math.min(dataAt+dataSize-1,start+windowBytes-1);
      try {
        const res=await fetch(url,{headers:{Range:'bytes='+start+'-'+end}});
        if(res.status!==206){ok=false;return}
        const b=new DataView(await res.arrayBuffer()), bytes=bits/8; let peak=0;
        for(let f=0;f+align<=b.byteLength;f+=align) for(let c=0;c<channels;c++) {
          const x=f+c*bytes; let n=0;
          if(format===3&&bits===32)n=b.getFloat32(x,true);
          else if(bits===8)n=(b.getUint8(x)-128)/128;
          else if(bits===16)n=b.getInt16(x,true)/32768;
          else if(bits===24){let q=b.getUint8(x)|(b.getUint8(x+1)<<8)|(b.getUint8(x+2)<<16);if(q&0x800000)q|=0xff000000;n=q/8388608}
          else if(bits===32)n=b.getInt32(x,true)/2147483648;
          peak=Math.max(peak,Math.abs(n));
        }
        peaks[index]=peak;
      } catch { ok=false; }
    }}));
    if(!ok) throw new Error('range failed');
    const max=Math.max(...peaks); if(max) for(let i=0;i<count;i++) peaks[i]/=max;
    await wavesurfer.load(url,[peaks],duration);
  } catch {
    try { await wavesurfer.load(audio.currentSrc || audio.src); }
    catch { if(status) status.textContent='No se pudo generar la forma de onda; puedes reproducir el audio.'; }
  }
}
