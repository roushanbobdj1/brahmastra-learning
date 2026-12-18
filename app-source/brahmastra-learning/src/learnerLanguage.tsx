import {createContext,useContext,type ReactNode} from 'react';
import {hindiCore} from './learnerHindi';
import {hindiExtra} from './learnerHindiExtra';
import {hindiLevel} from './learnerHindiLevel';
export type DisplayLanguage='en'|'hi'|'both';
const context=createContext<DisplayLanguage>('both');
const hindi:Record<string,string>={...hindiLevel,...hindiExtra,...hindiCore};
// Translate only UI labels explicitly passed by the view. Never transform course data or RPC payloads.
export function translateUi(language:DisplayLanguage|undefined,text:string):string{
 if(language!=='hi')return text;
 if(Object.prototype.hasOwnProperty.call(hindi,text))return hindi[text];
 let m:RegExpMatchArray|null;
 if((m=text.match(/^(\d+\/\d+) missions complete$/)))return m[1]+' लक्ष्य पूरे';
 if((m=text.match(/^(\d+\/\d+) answered$/)))return m[1]+' प्रश्न पूरे';
 if((m=text.match(/^(\d+) English · (\d+) Hindi$/)))return m[1]+' अंग्रेज़ी · '+m[2]+' हिन्दी';
 if((m=text.match(/^Path step (\d+) · Step (\d+) of (\d+)$/)))return 'अभ्यास पथ '+m[1]+' · चरण '+m[2]+'/'+m[3];
 if((m=text.match(/^Path step (\d+)$/)))return 'अभ्यास पथ '+m[1];
 if((m=text.match(/^(Practice|Mastery check) · Step (\d+)$/)))return translateUi(language,m[1])+' · चरण '+m[2];
 if((m=text.match(/^([A-Z]) · Level (\d+) of 20$/)))return m[1]+' · स्तर '+m[2]+'/20';
 if((m=text.match(/^(\d+) left today$/)))return 'आज '+m[1]+' शेष';
 if((m=text.match(/^You’re on (.+) step (\d+)\. Pass each step and the level mastery check to keep growing\.$/)))return 'आप '+translateUi(language,m[1])+' स्तर के चरण '+m[2]+' पर हैं। आगे बढ़ने के लिए हर चरण और दक्षता परीक्षा पास करें।';
 if((m=text.match(/^(\d+) \/ (\d+) badges earned$/)))return m[1]+' / '+m[2]+' बैज प्राप्त';
 if((m=text.match(/^(\d+) of (\d+) recent mistakes reviewed$/)))return m[1]+'/'+m[2]+' हाल की गलतियाँ दोहराई गईं';
 return text;
}
export function UiLanguageProvider({language,children}:{language:DisplayLanguage;children:ReactNode}){
 return <context.Provider value={language}>{children}</context.Provider>;
}
export function useUiLanguage(){return useContext(context);}
export function useUiText(){const language=useUiLanguage();return (text:string)=>translateUi(language,text);}
export function UiText({text}:{text:string}){return useUiText()(text);}
