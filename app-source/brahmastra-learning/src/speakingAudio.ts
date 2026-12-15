// Safari typically records MP4/AAC; Chromium and Firefox commonly prefer WebM/Opus.
export function preferredRecorderMime(){
 if(typeof MediaRecorder==='undefined'||typeof MediaRecorder.isTypeSupported!=='function')return '';
 for(const type of ['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm']){if(MediaRecorder.isTypeSupported(type))return type;}
 return '';
}
export function createAudioContext(){
 const legacy=window as Window & {webkitAudioContext?:typeof AudioContext};
 const Context=window.AudioContext||legacy.webkitAudioContext;
 if(!Context)throw new Error('Audio processing is unavailable in this browser.');
 return new Context();
}
export function encodeWav(samples:Float32Array):ArrayBuffer {
  const count=Math.min(samples.length,480000),buffer=new ArrayBuffer(44+count*2),view=new DataView(buffer);
  const tag=(offset:number,s:string)=>{for(let i=0;i<s.length;i++)view.setUint8(offset+i,s.charCodeAt(i));};
  tag(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);
  view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,16000,true);view.setUint32(28,32000,true);
  view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,count*2,true);
  for(let i=0;i<count;i++){const n=Math.max(-1,Math.min(1,samples[i]||0));view.setInt16(44+i*2,n<0?n*32768:n*32767,true);}
  return buffer;
}
export async function recordingToWav(blob:Blob):Promise<ArrayBuffer>{
  const ctx=createAudioContext();
  try{
    const decoded=await ctx.decodeAudioData(await blob.arrayBuffer());
    const frames=Math.min(480000,Math.floor(decoded.duration*16000));
    if(frames<16000)throw new Error('Record for at least one second.');
    const legacy=window as Window & {webkitOfflineAudioContext?:typeof OfflineAudioContext};
    const Offline=window.OfflineAudioContext||legacy.webkitOfflineAudioContext;
    if(!Offline)throw new Error('Audio conversion is unavailable in this browser.');
    const offline=new Offline(1,frames,16000),source=offline.createBufferSource();
    source.buffer=decoded;source.connect(offline.destination);source.start();
    return encodeWav((await offline.startRendering()).getChannelData(0));
  }finally{await ctx.close().catch(()=>undefined);}
}
export function wavBase64(buffer:ArrayBuffer){
  const bytes=new Uint8Array(buffer);let result='';
  for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(result);
}
