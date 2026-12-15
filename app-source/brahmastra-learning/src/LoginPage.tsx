import {useId,type ReactNode} from 'react';
import {BookOpen,Check,CloudDownload,Mail,ShieldCheck,Sparkles,Zap} from 'lucide-react';
import './login-page.css';

function LearningAdventure(){
 const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const g=(name:string)=>'url(#'+uid+'-'+name+')';
 return <svg className="login-adventure-art" viewBox="0 0 360 254" aria-hidden="true" focusable="false">
  <defs>
   <linearGradient id={uid+'-book'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#b9a5ff"/><stop offset="1" stopColor="#7750d3"/></linearGradient>
   <linearGradient id={uid+'-page'} x1="0" y1="0" x2=".9" y2="1"><stop stopColor="#fffef9"/><stop offset="1" stopColor="#ffeecf"/></linearGradient>
   <linearGradient id={uid+'-mint'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ccfce0"/><stop offset="1" stopColor="#62c8a0"/></linearGradient>
   <linearGradient id={uid+'-gold'} x1="0" y1="0" x2=".8" y2="1"><stop stopColor="#fff0b0"/><stop offset="1" stopColor="#f4b047"/></linearGradient>
  </defs>
  <circle cx="180" cy="124" r="107" fill="#ffffff" opacity=".57"/>
  <circle cx="180" cy="124" r="88" fill="#e4d9ff" opacity=".63"/>
  <circle cx="180" cy="124" r="64" fill="#ffffff" opacity=".64"/>
  <path d="M38 145C14 109 115 37 227 38c57 0 87 20 72 51-21 44-106 101-211 110" fill="none" stroke="#a48bcf" strokeWidth="1.8" strokeDasharray="5 8" opacity=".55" strokeLinecap="round"/>
  <ellipse cx="181" cy="224" rx="97" ry="10" fill="#7753c5" opacity=".14"/>
  <g className="login-sticker login-sticker-english">
   <path d="M25 38q0-13 13-13h61q13 0 13 13v35q0 13-13 13H71l-13 13-2-13H38q-13 0-13-13Z" fill="#fff9ed" stroke="#e5c081" strokeWidth="2.4" strokeLinejoin="round"/>
   <text x="68" y="65" textAnchor="middle" fontFamily="Manrope Variable, sans-serif" fontSize="31" fontWeight="850" fill="#8e5a2f">Aa</text>
   <circle cx="104" cy="25" r="9" fill="#f7c85e" stroke="white" strokeWidth="2"/>
   <path d="m100 25 3 3 5-6" fill="none" stroke="#835621" strokeWidth="1.8" strokeLinecap="round"/>
  </g>
  <g className="login-sticker login-sticker-hindi">
   <path d="M250 30q0-12 12-12h59q12 0 12 12v40q0 12-12 12h-24l-13 14-3-14h-19q-12 0-12-12Z" fill="#e2faeb" stroke="#9acdb3" strokeWidth="2.4" strokeLinejoin="round"/>
   <text x="291" y="62" textAnchor="middle" fontFamily="Noto Sans Devanagari, sans-serif" fontSize="33" fontWeight="700" fill="#23694e">अ</text>
  </g>
  <g className="login-sticker login-sticker-star">
   <path d="m48 152 8 17 19 3-14 13 3 19-16-9-17 9 4-19-14-13 19-3Z" fill={g('gold')} stroke="#d4a14c" strokeWidth="2.2" strokeLinejoin="round"/>
   <circle cx="43" cy="180" r="2.1" fill="#855826"/><circle cx="54" cy="180" r="2.1" fill="#855826"/>
   <path d="M45 185q4 5 8 0" fill="none" stroke="#855826" strokeWidth="1.8" strokeLinecap="round"/>
  </g>
  <g className="login-book-friend">
   <path d="M96 159q-16-10-26 2-8 10-3 19M220 158q12-9 24-3" fill="none" stroke="#7256ae" strokeWidth="5.5" strokeLinecap="round"/>
   <path d="M124 207v13q-14 0-18 7h23M191 209v11q15 0 19 7h-25" fill="none" stroke="#6a4da9" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
   <rect x="90" y="84" width="134" height="132" rx="19" fill="#6c48b5" stroke="#6940ac" strokeWidth="2.5"/>
   <rect x="97" y="84" width="129" height="126" rx="17" fill={g('page')}/>
   <path d="M110 199h103m-103 5h98" stroke="#d8c39d" strokeWidth="1.6" strokeLinecap="round"/>
   <rect x="83" y="76" width="135" height="126" rx="19" fill={g('book')} stroke="#7650be" strokeWidth="2.5"/>
   <path d="M100 84v109" stroke="#dfd1ff" strokeWidth="4" strokeLinecap="round"/>
   <path d="M113 90h47" stroke="#e6dcff" strokeWidth="3.5" strokeLinecap="round"/>
   <rect x="117" y="101" width="78" height="37" rx="9" fill="#fff" opacity=".96"/>
   <text x="156" y="124" textAnchor="middle" fontFamily="Manrope Variable, sans-serif" fontSize="15" fontWeight="800" letterSpacing="1.4" fill="#7654bc">LEARN</text>
   <path d="M184 76h19q7 0 7 7v43l-13-7-13 7Z" fill="#f9ce6b" stroke="#d9aa51" strokeWidth="1.6"/>
   <g className="login-book-eyes" fill="#402e75">
    <ellipse cx="133" cy="155" rx="5.3" ry="7.1"/><ellipse cx="175" cy="155" rx="5.3" ry="7.1"/>
    <circle cx="131.5" cy="152.5" r="1.7" fill="white"/><circle cx="173.5" cy="152.5" r="1.7" fill="white"/>
   </g>
   <ellipse cx="119" cy="166" rx="7.5" ry="4" fill="#edadd9"/><ellipse cx="189" cy="166" rx="7.5" ry="4" fill="#edadd9"/>
   <path d="M143 164q11 16 22 0" fill="#fff3f8" stroke="#402e75" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"/>
   <path d="M130 184h48" stroke="#cdb5ff" strokeWidth="3" strokeLinecap="round"/>
  </g>
  <g className="login-pencil-friend">
   <path d="M265 195q-9 16-19 18M285 205q9 10 15 7" fill="none" stroke="#936a35" strokeWidth="5" strokeLinecap="round"/>
   <path d="M246 150q-14-13-25-4M282 152q15-9 21-24" fill="none" stroke="#936a35" strokeWidth="4.5" strokeLinecap="round"/>
   <rect x="244" y="95" width="40" height="91" rx="9" fill={g('gold')} stroke="#d5a452" strokeWidth="2.4"/>
   <path d="M244 107V95q0-12 12-12h16q12 0 12 12v12Z" fill="#efa2c7" stroke="#c87da8" strokeWidth="2.1"/>
   <path d="M245 111h38" stroke="#c59649" strokeWidth="3.5"/>
   <path d="M253 119v62M275 119v62" stroke="#fff0b0" strokeWidth="2.5" strokeLinecap="round"/>
   <path d="M245 180h38l-19 30Z" fill="#ffdfb6" stroke="#d5a452" strokeWidth="2.2" strokeLinejoin="round"/>
   <path d="m257 199 7 11 7-11Z" fill="#665041"/>
   <g className="login-pencil-eyes" fill="#785224"><ellipse cx="257" cy="142" rx="2.9" ry="3.7"/><ellipse cx="272" cy="142" rx="2.9" ry="3.7"/></g>
   <path d="M260 149q4.5 6 9 0" fill="none" stroke="#785224" strokeWidth="2" strokeLinecap="round"/>
   <ellipse cx="251" cy="149" rx="3.2" ry="1.8" fill="#e9999d"/><ellipse cx="279" cy="149" rx="3.2" ry="1.8" fill="#e9999d"/>
  </g>
  <g className="login-sticker login-sticker-check">
   <rect x="291" y="171" width="44" height="44" rx="13" fill={g('mint')} stroke="#55ad87" strokeWidth="2.2"/>
   <path d="m302 193 8 8 14-16" fill="none" stroke="#fffdf1" strokeWidth="5.3" strokeLinecap="round" strokeLinejoin="round"/>
  </g>
  <g className="login-sparkles">
   <path className="login-spark" d="M143 18q2 9 11 11-9 2-11 11-2-9-11-11 9-2 11-11Z" fill="#f0bc55"/>
   <path className="login-spark login-spark-delay" d="M321 115q1.5 7 8 8-7 1.5-8 8-1-7-8-8 7-1 8-8Z" fill="#d18fc7"/>
   <path className="login-spark login-spark-delay" d="M21 110q1.5 7 8 8-7 1.5-8 8-1.5-7-8-8 7-1 8-8Z" fill="#a996e2"/>
   <circle cx="119" cy="39" r="3.5" fill="#8acbc0"/><circle cx="228" cy="30" r="3" fill="#f3c66d"/><circle cx="83" cy="226" r="3" fill="#9dcbbd"/>
  </g>
 </svg>;
}

export function LoginPage({children,onOffline}:{children:ReactNode;onOffline:()=>void}){
 return <main className="auth-welcome" aria-labelledby="auth-title">
  <div className="auth-layout">
   <section className="auth-hero" aria-labelledby="auth-title">
    <div className="auth-brand"><span className="brand-logo"><Zap size={23} fill="currentColor" aria-hidden="true"/></span><div><strong>Brahmastra</strong><small>LEARNING</small></div></div>
    <div className="auth-hero-copy"><span className="auth-kicker"><Sparkles size={15} aria-hidden="true"/> YOUR LEARNING ADVENTURE</span><h1 id="auth-title">Small steps.<br/><span>Big skills.</span></h1><p>Learn English &amp; Hindi, one practice session at a time.</p></div>
    <div className="auth-scene"><LearningAdventure/></div>
    <div className="auth-benefits" aria-label="Learning features"><span><BookOpen size={15} aria-hidden="true"/> Daily practice</span><span><Check size={15} aria-hidden="true"/> Learn at your pace</span><span><Sparkles size={15} aria-hidden="true"/> Grow your skills</span></div>
   </section>
   <section className="auth-card" aria-labelledby="auth-form-title">
    <div className="auth-card-head"><span className="auth-mail-icon"><Mail size={25} strokeWidth={2.1} aria-hidden="true"/></span><span className="auth-welcome-label">WELCOME TO BRAHMASTRA</span><h2 id="auth-form-title">Sign in to begin</h2><p>Start or continue your learning journey.</p></div>
    {children}
    <div className="auth-divider"><span/> <span>Just exploring?</span> <span/></div>
    <button type="button" className="button auth-offline" onClick={onOffline}><CloudDownload size={19} aria-hidden="true"/> Offline starter lessons</button>
    <p className="auth-privacy"><ShieldCheck size={15} aria-hidden="true"/> No password needed. Sign in with your email.</p>
   </section>
  </div>
  <footer className="auth-footer">Brahmastra Learning <span aria-hidden="true">·</span> Learn · Practise · Progress</footer>
 </main>;
}
