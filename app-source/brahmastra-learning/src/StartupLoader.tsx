import { UiText } from './learnerLanguage';
import { useId } from 'react';

export function StartupLoader({ message }: { message: string }) {
  const gradientId = useId();

  return <main className="startup-screen" role="status" aria-live="polite" aria-label={message}>
    <div className="startup-scene" aria-hidden="true">
      <span className="startup-glyph startup-glyph-english">A</span>
      <span className="startup-glyph startup-glyph-hindi">अ</span>
      <span className="startup-star startup-star-one">✦</span>
      <span className="startup-star startup-star-two">✦</span>
      <svg className="startup-mascot" viewBox="0 0 280 250" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id={gradientId} x1="34" y1="75" x2="242" y2="202" gradientUnits="userSpaceOnUse">
            <stop stopColor="#9B78FF"/><stop offset="1" stopColor="#6843DB"/>
          </linearGradient>
        </defs>
        <ellipse cx="140" cy="225" rx="76" ry="12" fill="#DCD2F9"/>
        <g className="startup-book">
          <path d="M64 121C48 110 38 108 29 121" stroke="#5434B6" strokeWidth="10" strokeLinecap="round"/>
          <path d="M216 121C232 110 242 108 251 121" stroke="#5434B6" strokeWidth="10" strokeLinecap="round"/>
          <path d="M107 193L99 216M173 193L181 216" stroke="#5434B6" strokeWidth="10" strokeLinecap="round"/>
          <path d="M84 217H107M173 217H196" stroke="#5434B6" strokeWidth="10" strokeLinecap="round"/>
          <path d="M42 72C79 65 112 70 140 88C168 70 201 65 238 72V188C201 181 169 185 140 203C111 185 79 181 42 188V72Z" fill={`url(#${gradientId})`} stroke="#4E2FB8" strokeWidth="6" strokeLinejoin="round"/>
          <path d="M50 79C83 73 111 78 136 95V191C110 176 82 174 50 180V79ZM230 79C197 73 169 78 144 95V191C170 176 198 174 230 180V79Z" fill="#FFFDF8"/>
          <path d="M140 89V200" stroke="#4E2FB8" strokeWidth="6" strokeLinecap="round"/>
          <path d="M65 98C84 95 100 98 116 105M164 105C180 98 196 95 215 98" stroke="#E8DDFB" strokeWidth="5" strokeLinecap="round"/>
          <g className="startup-face">
            <ellipse cx="108" cy="131" rx="5" ry="7" fill="#392667"/>
            <ellipse cx="172" cy="131" rx="5" ry="7" fill="#392667"/>
            <ellipse cx="84" cy="148" rx="10" ry="5" fill="#F9B8C5" opacity=".75"/>
            <ellipse cx="196" cy="148" rx="10" ry="5" fill="#F9B8C5" opacity=".75"/>
            <path d="M126 147Q140 163 154 147" stroke="#392667" strokeWidth="5" strokeLinecap="round"/>
          </g>
        </g>
      </svg>
    </div>
    <div className="startup-copy">
      <span className="startup-eyebrow">BRAHMASTRA</span>
      <h1><UiText text={"Ready to learn something new?"}/></h1>
      <p>{<UiText text={message}/>}</p>
      <span className="startup-dots" aria-hidden="true"><i/><i/><i/></span>
    </div>
  </main>;
}
