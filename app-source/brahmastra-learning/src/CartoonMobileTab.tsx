import { useId, useState, type ReactNode } from 'react';
import { playSound } from './appSound';

type TabProps = {
  kind: string;
  label: string;
  active: boolean;
  onSelect: () => void;
  current?: boolean;
  expanded?: boolean;
  controls?: string;
  accessibleLabel?: string;
};

function Face({ x = 32, y = 33, ink = '#49345f' }: {x?:number;y?:number;ink?:string}) {
  return <g className="cartoon-face" strokeLinecap="round">
    <g className="cartoon-eyes" fill={ink}><ellipse cx={x-6.5} cy={y} rx="2.25" ry="3"/><ellipse cx={x+6.5} cy={y} rx="2.25" ry="3"/>
      <circle cx={x-7} cy={y-1} r=".8" fill="white"/><circle cx={x+6} cy={y-1} r=".8" fill="white"/></g>
    <ellipse cx={x-10} cy={y+5} rx="3.2" ry="1.6" fill="#ef8faa" opacity=".78"/>
    <ellipse cx={x+10} cy={y+5} rx="3.2" ry="1.6" fill="#ef8faa" opacity=".78"/>
    <path d={'M'+(x-3.8)+' '+(y+4)+' Q'+x+' '+(y+10)+' '+(x+3.8)+' '+(y+4)} fill="none" stroke={ink} strokeWidth="1.8"/>
  </g>;
}
function Star({x,y,size=3,fill='#ffce65',className=''}:{x:number;y:number;size?:number;fill?:string;className?:string}){
 return <path className={className} d={'M'+x+' '+(y-size)+' Q'+(x+size*.3)+' '+(y-size*.3)+' '+(x+size)+' '+y+' Q'+(x+size*.3)+' '+(y+size*.3)+' '+x+' '+(y+size)+' Q'+(x-size*.3)+' '+(y+size*.3)+' '+(x-size)+' '+y+' Q'+(x-size*.3)+' '+(y-size*.3)+' '+x+' '+(y-size)+'Z'} fill={fill}/>;
}
function CartoonArt({kind}:{kind:string}){
 const id=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const g=(name:string)=>'url(#'+id+'-'+name+')';
 const gradients=[['purple','#c8b4ff','#7951db'],['cream','#fff0b7','#ffc365'],['green','#96efc4','#23b585'],['blue','#a1e8ff','#3994de'],['gold','#fff0a7','#f5ab35'],['pink','#ffd2eb','#df73bc']];
 let art:ReactNode;
 switch(kind){
 case 'home':
  art=<g className="cartoon-character cartoon-house">
   <path d="M13 29 Q13 25 17 25H47Q51 25 51 29V49Q51 55 45 55H19Q13 55 13 49Z" fill={g('cream')} stroke="#dc984a" strokeWidth="1.6"/>
   <path d="M8 29 28 10Q32 6 36 10L56 29Q58 33 53 35L32 17 11 35Q6 34 8 29Z" fill={g('purple')} stroke="#7650c7" strokeWidth="1.7" strokeLinejoin="round"/>
   <path d="M40 14V9H47V20" fill="#b398ed" stroke="#7650c7" strokeWidth="1.5" strokeLinejoin="round"/>
   <path d="M10 29 32 10" stroke="#f0e7ff" strokeWidth="2.2" strokeLinecap="round"/>
   <rect x="27" y="43" width="11" height="12" rx="3.5" fill="#6b4db0"/>
   <g className="cartoon-door"><rect x="27" y="43" width="11" height="12" rx="3.5" fill="#a988ee" stroke="#7854c7" strokeWidth="1"/><circle cx="35" cy="49" r="1.3" fill="#fff4b9"/></g>
   <Face y={32}/>
  </g>; break;
 case 'practice':
  art=<g className="cartoon-character cartoon-book">
   <rect x="11" y="12" width="38" height="43" rx="8" fill="#198f69" stroke="#198560" strokeWidth="1.5"/>
   <rect x="14" y="13" width="35" height="39" rx="6" fill="#fff9dd"/>
   <rect x="10" y="8" width="38" height="42" rx="8" fill={g('green')} stroke="#23976d" strokeWidth="1.7"/>
   <path d="M17 12V44" stroke="#d3ffea" strokeWidth="2.7" strokeLinecap="round"/>
   <path d="M23 15H39M23 19H33" stroke="#e1fff2" strokeWidth="2" strokeLinecap="round"/>
   <g className="cartoon-page"><path d="M29 9H41Q48 9 48 16V36L39 32 29 36Z" fill="#d4ffec" opacity=".95"/><path d="M34 15H43M34 19H41" stroke="#75d3ad" strokeWidth="1.6" strokeLinecap="round"/></g>
   <Face x={30} y={31} ink="#205b49"/>
   <g className="cartoon-pencil"><path d="M44 40 52 15 58 17 50 43 44 49Z" fill={g('gold')} stroke="#b98239" strokeWidth="1.4" strokeLinejoin="round"/><path d="M52 15 53.5 11Q55 8 58 10L60 11 58 17Z" fill="#f295ba"/><path d="m44 40 6 3-6 6Z" fill="#ffe6c3"/><path d="m44 45 2 1-2 3Z" fill="#755642"/></g>
  </g>; break;
 case 'current-affairs':
  art=<g className="cartoon-character cartoon-earth">
   <circle cx="32" cy="30" r="23" fill={g('blue')} stroke="#3688bc" strokeWidth="1.7"/>
   <g className="cartoon-continents" fill="#76dfa2" stroke="#5fc88e" strokeWidth=".6" strokeLinejoin="round">
    <path d="m16 14 10-5 5 8-6 6-7 1-3 9-6-4 2-9Z"/>
    <path d="m36 8 11 6 5 10-6 5-9-3-4-9Z"/>
    <path d="m28 39 8-5 11 7-3 8-14 4-7-6Z"/>
   </g>
   <path d="M14 21Q17 12 27 10" fill="none" stroke="#e2f9ff" strokeWidth="2.6" strokeLinecap="round"/>
   <Face y={30} ink="#244b75"/>
   <g className="cartoon-news"><rect x="42" y="39" width="15" height="17" rx="3" transform="rotate(12 49 48)" fill="#fffdf5" stroke="#3777b5" strokeWidth="1.4"/><path d="M46 44 53 45M45 48 53 49M45 51 50 52" stroke="#7da2ce" strokeWidth="1.3" strokeLinecap="round"/></g>
  </g>; break;
 case 'quiz':
  art=<g className="cartoon-character cartoon-trophy">
   <path d="M17 19H9V28Q9 37 22 38M47 19H55V28Q55 37 42 38" fill="none" stroke="#d99b35" strokeWidth="5.6" strokeLinecap="round"/>
   <path d="M17 19H9V28Q9 34 17 35M47 19H55V28Q55 34 47 35" fill="none" stroke="#ffe6a1" strokeWidth="1.9" strokeLinecap="round"/>
   <path d="M16 11H48V27Q48 42 32 44 16 42 16 27Z" fill={g('gold')} stroke="#d79a34" strokeWidth="1.6"/>
   <path d="M19 14H45" stroke="#fff8d5" strokeWidth="2.5" strokeLinecap="round"/>
   <path d="M32 44V50M23 53H41" stroke="#d79a34" strokeWidth="6" strokeLinecap="round"/>
   <path d="M25 51H39" stroke="#ffe398" strokeWidth="2.3" strokeLinecap="round"/>
   <Face y={27} ink="#80551d"/>
   <Star x={32} y={16} size={3} fill="#fff9dc"/>
  </g>; break;
 default:
  art=<g className="cartoon-character cartoon-more">
   <g className="cartoon-blocks">
    <rect x="9" y="9" width="21" height="21" rx="7" fill={g('pink')} stroke="#c76ba6" strokeWidth="1.5"/>
    <rect x="34" y="9" width="21" height="21" rx="7" fill={g('purple')} stroke="#8c66cc" strokeWidth="1.5"/>
    <rect x="9" y="34" width="21" height="21" rx="7" fill={g('gold')} stroke="#dba447" strokeWidth="1.5"/>
    <rect x="34" y="34" width="21" height="21" rx="7" fill={g('green')} stroke="#36a678" strokeWidth="1.5"/>
    <path d="M14 14H24M39 14H49M14 39H24M39 39H49" stroke="white" strokeOpacity=".62" strokeWidth="2" strokeLinecap="round"/>
    <g fill="#774062"><circle cx="16" cy="21" r="1.6"/><circle cx="23" cy="21" r="1.6"/></g>
    <path d="M17 24Q20 28 23 24" fill="none" stroke="#774062" strokeWidth="1.5" strokeLinecap="round"/>
    <path d="M41 20H48M44.5 16.5V23.5" stroke="#fff2ff" strokeWidth="2" strokeLinecap="round"/>
    <Star x={19.5} y={46} size={4} fill="#fff7dc"/>
    <path d="M40 45 43 48 49 42" fill="none" stroke="#e7fff4" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/>
   </g>
  </g>;
 }
 return <svg className="cartoon-nav-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <defs>{gradients.map(([name,from,to])=><linearGradient key={name} id={id+'-'+name} x1="0" x2=".85" y1="0" y2="1"><stop stopColor={from}/><stop offset="1" stopColor={to}/></linearGradient>)}</defs>
  <ellipse className="cartoon-ground" cx="32" cy="59" rx="20" ry="3.6" fill="currentColor" opacity=".14"/>
  {art}
  <g className="cartoon-sparkles"><Star x={6} y={9} size={4}/><Star x={58} y={7} size={3.5} fill="#c7a8ff"/><Star x={59} y={36} size={3} fill="#ffcd68"/><circle cx="5" cy="43" r="1.8" fill="#a9dcf5"/><circle cx="52" cy="59" r="1.6" fill="#dba5ef"/></g>
 </svg>;
}

export function CartoonMobileTab({kind,label,active,onSelect,current,expanded,controls,accessibleLabel}:TabProps) {
 const [pulse,setPulse]=useState(0);
 function select(){
  setPulse(n=>n+1);
  playSound('nav');
  onSelect();
 }
 return <button type="button" className={'mobile-nav-item cartoon-tab cartoon-tab--'+kind+(active?' active':'')}
  aria-current={current?'page':undefined} aria-expanded={expanded} aria-controls={controls}
  aria-label={accessibleLabel} data-sound="off" onClick={select}>
  <span key={pulse} className={'cartoon-nav-stage'+(pulse?' cartoon-replay':'')}><CartoonArt kind={kind}/></span>
  <span className="cartoon-nav-label">{label}</span>
  <span className="cartoon-nav-indicator" aria-hidden="true"/>
 </button>;
}
