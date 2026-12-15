export const speakingTopics = [
  {id:'introduce',en:{title:'Introduce yourself',prompt:'Introduce yourself in three sentences. Use a fictional name, say where you live and what you enjoy.',example:'Hello, my name is Asha. I live in a small town. I enjoy reading books.'},hi:{title:'अपना परिचय',prompt:'तीन वाक्यों में अपना परिचय दें। काल्पनिक नाम, रहने की जगह और रुचि बताएं।',example:'नमस्ते, मेरा नाम आशा है। मैं एक छोटे शहर में रहती हूँ। मुझे किताबें पढ़ना पसंद है।'}},
  {id:'routine',en:{title:'My daily routine',prompt:'Describe three things you do every morning.',example:'I wake up at six. I drink a glass of water. Then I get ready for work.'},hi:{title:'मेरी दिनचर्या',prompt:'सुबह आप जो तीन काम करते हैं, उनका वर्णन करें।',example:'मैं सुबह छह बजे उठता हूँ। एक गिलास पानी पीता हूँ। फिर काम के लिए तैयार होता हूँ।'}},
  {id:'request',en:{title:'Make a polite request',prompt:'Ask a colleague politely for help with a document and thank them.',example:'Could you please help me check this document? Thank you for your time.'},hi:{title:'विनम्र अनुरोध',prompt:'सहकर्मी से किसी दस्तावेज़ की जाँच में सहायता माँगें और धन्यवाद दें।',example:'क्या आप कृपया इस दस्तावेज़ की जाँच में मेरी सहायता कर सकते हैं? आपके समय के लिए धन्यवाद।'}},
  {id:'directions',en:{title:'Ask for directions',prompt:'Politely ask how to reach a library and confirm the directions.',example:'Excuse me, how can I get to the library? Should I turn left at the next crossing?'},hi:{title:'रास्ता पूछना',prompt:'पुस्तकालय जाने का रास्ता विनम्रता से पूछें और दिशा की पुष्टि करें।',example:'क्षमा कीजिए, पुस्तकालय कैसे जाऊँ? क्या अगले चौराहे पर बाएँ मुड़ना है?'}},
  {id:'yesterday',en:{title:'Talk about yesterday',prompt:'Describe what you did yesterday using past tense.',example:'Yesterday I visited a friend. We had tea and talked about our plans.'},hi:{title:'कल की बात',prompt:'भूतकाल में बताएं कि आपने कल क्या किया।',example:'कल मैं एक मित्र से मिलने गई। हमने चाय पी और अपनी योजनाओं पर बात की।'}},
  {id:'opinion',en:{title:'Share an opinion',prompt:'Say whether you prefer books or videos for learning and give a reason.',example:'I prefer books because I can read at my own pace. Videos are useful for demonstrations.'},hi:{title:'अपनी राय दें',prompt:'बताएं कि पढ़ाई के लिए किताबें या वीडियो में से क्या पसंद है और क्यों।',example:'मुझे किताबें पसंद हैं क्योंकि मैं अपनी गति से पढ़ सकती हूँ। वीडियो उदाहरण समझने में उपयोगी हैं।'}}
] as const;
export type SpeakingLanguage='en'|'hi';
export type SpeakingFeedback={understandable:boolean;strength:string;improve:string;example:string;practice:string};
export function validFeedback(value:unknown):value is SpeakingFeedback{
 if(!value||typeof value!=='object')return false;
 const v=value as Record<string,unknown>;
 return typeof v.understandable==='boolean'&&['strength','improve','example','practice'].every(k=>typeof v[k]==='string'&&(v[k] as string).trim().length>0&&(v[k] as string).length<=900);
}
