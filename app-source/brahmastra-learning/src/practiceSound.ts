export type PracticeCue='start'|'tap'|'correct'|'wrong'|'combo'|'next'|'pass'|'retry';
let audio:AudioContext|null=null;
const cues:Record<PracticeCue,{notes:number[];duration:number;type:OscillatorType;gain:number;spacing:number}>={
 start:{notes:[392,523,659,784],duration:.17,type:'triangle',gain:.18,spacing:.095},
 tap:{notes:[540],duration:.065,type:'sine',gain:.16,spacing:.05},
 correct:{notes:[659,880,1047],duration:.15,type:'sine',gain:.22,spacing:.075},
 wrong:{notes:[330,247],duration:.13,type:'triangle',gain:.16,spacing:.11},
 combo:{notes:[523,659,784,1047,1319],duration:.15,type:'triangle',gain:.19,spacing:.07},
 next:{notes:[480,680],duration:.065,type:'sine',gain:.13,spacing:.04},
 pass:{notes:[523,659,784,1047,784,1047],duration:.2,type:'triangle',gain:.21,spacing:.115},
 retry:{notes:[392,330,440],duration:.15,type:'triangle',gain:.15,spacing:.12},
};
export function readPracticeVolume(){
 try{const saved=localStorage.getItem('brahmastra-practice-volume');if(saved===null)return .8;const n=Number(saved);return Number.isFinite(n)?Math.min(1,Math.max(0,n)):.8;}catch{return .8;}
}
export function savePracticeVolume(value:number){try{localStorage.setItem('brahmastra-practice-volume',String(value));}catch{/* optional */}}
export function playPracticeSound(cue:PracticeCue,volume:number){
 if(volume<=0||typeof window==='undefined'||!window.AudioContext)return;
 try {
  audio??=new AudioContext();
  const context=audio;
  const play=()=>{
    if(context.state!=='running')return;
    const c=cues[cue],now=context.currentTime;
    const compressor=context.createDynamicsCompressor();
    compressor.threshold.value=-14;compressor.ratio.value=5;compressor.connect(context.destination);
    for(let i=0;i<c.notes.length;i++){
     const at=now+i*c.spacing,osc=context.createOscillator(),gain=context.createGain();
     osc.type=c.type;osc.frequency.setValueAtTime(c.notes[i],at);
     if(cue==='tap'||cue==='next')osc.frequency.exponentialRampToValueAtTime(c.notes[i]*1.3,at+c.duration);
     gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(Math.max(.0001,c.gain*Math.min(1,volume)),at+.009);
     gain.gain.exponentialRampToValueAtTime(.0001,at+c.duration);
     osc.connect(gain).connect(compressor);osc.start(at);osc.stop(at+c.duration+.01);
     osc.onended=()=>{osc.disconnect();gain.disconnect();if(i===c.notes.length-1)compressor.disconnect();};
    }
  };
  if(context.state==='suspended')void context.resume().then(play).catch(()=>{});else play();
 }catch{/* device audio is optional; never block studying */}
}
