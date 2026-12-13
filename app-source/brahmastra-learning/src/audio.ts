const sampleRate = 16_000;

export async function wavBase64(recording: Blob): Promise<string> {
  const context = new AudioContext();
  let decoded: AudioBuffer;
  try { decoded = await context.decodeAudioData(await recording.arrayBuffer()); }
  finally { await context.close(); }
  const audio = new OfflineAudioContext(1,Math.ceil(decoded.duration*sampleRate),sampleRate);
  const source = audio.createBufferSource();
  source.buffer = decoded;
  source.connect(audio.destination);
  source.start();
  const samples = (await audio.startRendering()).getChannelData(0);
  const buffer = new ArrayBuffer(44+samples.length*2);
  const bytes = new DataView(buffer);
  const word = (offset: number, value: string) => {
    for (let index=0; index<value.length; index++) bytes.setUint8(offset+index,value.charCodeAt(index));
  };
  word(0,'RIFF');bytes.setUint32(4,buffer.byteLength-8,true);word(8,'WAVE');
  word(12,'fmt ');bytes.setUint32(16,16,true);bytes.setUint16(20,1,true);bytes.setUint16(22,1,true);
  bytes.setUint32(24,sampleRate,true);bytes.setUint32(28,sampleRate*2,true);bytes.setUint16(32,2,true);bytes.setUint16(34,16,true);
  word(36,'data');bytes.setUint32(40,samples.length*2,true);
  for (let index=0; index<samples.length; index++) {
    const sample = Math.max(-1,Math.min(1,samples[index]));
    bytes.setInt16(44+index*2,Math.round(sample*(sample<0?32768:32767)),true);
  }
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = reject;
    reader.readAsDataURL(new Blob([buffer],{type:'audio/wav'}));
  });
}
