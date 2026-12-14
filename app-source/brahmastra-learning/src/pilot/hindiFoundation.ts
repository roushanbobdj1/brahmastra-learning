import { day, type PilotModule } from './curriculum';

export const hindiFoundation: PilotModule = {
  id: 'hi-f1', track: 'hi', title: 'Foundation F1', days: [
    day('क्या aur कौन se sawaal',
      'Kisi cheez, kaam ya information ke liye क्या use karo. Person ki pehchaan ke liye कौन use karo.',
      'Sentence ke start mein क्या haan/nahin wala sawaal bhi bana sakta hai. क्या तुम आओगे? aur तुम क्या लाओगे? alag cheezein poochhte hain.',
      ['बस्ते में क्या है? — Cheez poochhi gayi.', 'दरवाज़े पर कौन है? — Person poochha gaya.'],
      'Ghar ya class ki situation mein kya aur kaun se do-do sawal banao. Ek haan/nahin question bhi rakho.',
      'मेज़ पर क्या है? आज क्या पढ़ेंगे? कौन आया? कौन मदद करेगा? क्या आप बैठेंगे?',
      `
___ आया? रवि आया। | कौन | क्या | कब
बस्ते में ___ है? किताब। | क्या | कौन | कब
Haan/nahin wala sawaal? | क्या तुम आओगे? | तुम क्या लाओगे? | कौन आएगा?
Cheez poochhne ka sawaal? | तुम क्या लाओगे? | तुम कब आओगे? | तुम कहाँ जाओगे?
Person poochhne ka sawaal? | तुम्हारे साथ कौन है? | तुम्हारे पास क्या है? | तुम कहाँ हो?
___ मदद करेगा? रीमा। | कौन | क्या | कहाँ
तुम ___ पढ़ रहे हो? कहानी। | क्या | कौन | कब
Correct question mark? | यह क्या है? | यह क्या है। | यह क्या? है।
Kaunsa sawal person ki pehchaan maangta hai? | यह कौन है? | यह क्या है? | यह कब है?
क्या आप बैठेंगे? ka fit jawab? | हाँ, धन्यवाद। | मंगलवार। | तीन किताबें।
मेज़ पर क्या है? ka fit jawab? | एक पेन। | अमन। | सोमवार।
दरवाज़े पर कौन है? ka fit jawab? | सिया है। | बाहर है। | शाम को।
Haan/nahin sawal chuno. | क्या यह तुम्हारी किताब है? | यह किसकी किताब है? | यह किताब कहाँ है?
Missing word: आज हम ___ सीखेंगे? | क्या | कौन | कहाँ
___ बोल रहा है? अमन। | कौन | क्या | कब
तुम ___ बना रहे हो? एक चित्र। | क्या | कौन | कब
Choose a yes/no question. | क्या आप चाय लेंगे? | आप क्या लेंगे? | आप कब लेंगे?
Which asks for a thing? | टोकरे में क्या है? | दरवाज़े पर कौन है? | आप कब आए?
___ पढ़ाएगा? नई अध्यापिका। | कौन | क्या | कहाँ
किस sawaal ka fit jawab ‘एक पेन’ hai? | हाथ में क्या है? | दरवाज़े पर कौन है? | तुम कब आए?
कौन आया? ka fit answer? | मेरा भाई आया। | एक किताब। | नौ बजे।
तुम ___ खाओगे? दाल। | क्या | कौन | कहाँ
`),
    day('कहाँ se jagah poochho',
      'Jagah ya direction jaanne ke liye कहाँ use karo. Sawaal ka jawab location hona chahiye, jaise पास में ya पहली मंज़िल पर.',
      'कहाँ से origin poochhta hai aur कहाँ तक end point. Sirf कहाँ aksar current jagah ya destination poochhta hai.',
      ['डाकघर कहाँ है? वह बैंक के पास है।', 'आप कहाँ से आए? मैं पटना से आया। — से origin batata hai.'],
      'Ek bus stop ke liye teen jagah wale sawal likho. Ek mein कहाँ से, ek mein कहाँ तक, aur ek mein कहाँ use karo.',
      'बस स्टॉप कहाँ है? बस कहाँ से चलती है? बस कहाँ तक जाती है?',
      `
पुस्तकालय ___ है? स्कूल के पास। | कहाँ | कब | कौन
Origin poochhne ka sawaal? | आप कहाँ से आए? | आप कहाँ तक जाएँगे? | आप कब आए?
End point poochhne ka sawaal? | बस कहाँ तक जाती है? | बस कहाँ से चलती है? | बस कब चलती है?
आप ___ रहते हैं? पटना में। | कहाँ | कब | क्या
Kaunsa location answer hai? | बैंक के पीछे। | सुबह नौ बजे। | मेरी दोस्त।
सही सवाल चुनिए। | दफ़्तर कहाँ है? | दफ़्तर कब है? | दफ़्तर कौन है?
Post office ki direction poochho. | डाकघर कहाँ है? | डाकघर कौन है? | डाकघर क्या है?
‘मैं पटना से आया’ ka sawaal? | आप कहाँ से आए? | आप कब आए? | आप क्यों आए?
वह ___ जा रही है? बाज़ार। | कहाँ | कब | कौन
टिकट कहाँ मिलेंगे? ka fit answer? | काउंटर पर। | मंगलवार को। | पाँच बजे।
Station tak ka last point poochho. | रेलगाड़ी कहाँ तक जाएगी? | रेलगाड़ी किसने बनाई? | रेलगाड़ी कब आएगी?
कहाँ se kya pata chalta hai? | जगह | समय | व्यक्ति
कक्षा ___ होगी? कमरा नंबर चार में। | कहाँ | कब | क्यों
Location ki poori line chuno. | शौचालय कहाँ है? | शौचालय कब आएगा? | शौचालय कौन है?
तुम ___ पढ़ते हो? स्कूल में। | कहाँ | कब | कौन
Origin choose karo. | आप कहाँ से लौटे? | आप कहाँ तक जाएँगे? | आप कब लौटे?
Destination limit choose karo. | यह बस कहाँ तक जाएगी? | यह बस कहाँ से चली? | यह बस कौन चलाता है?
Which asks about a place? | कार्यालय कहाँ है? | कार्यालय कब खुलता है? | कार्यालय कौन खोलता है?
आप अभी ___ हैं? घर पर। | कहाँ | कब | कौन
‘रेलवे स्टेशन के पीछे’ kis sawal ka answer hai? | होटल कहाँ है? | होटल कब खुलेगा? | होटल कौन चलाता है?
Select the useful sign question. | निकास कहाँ है? | निकास कब है? | निकास कौन है?
Origin answer: मैं सूरत से आया। | आप कहाँ से आए? | आप कहाँ तक गए? | आप कब आए?
`),
    day('कब se time poochho',
      'Time, din ya date jaanne ke liye कब use karo. Sirf exact ghante ka time chahiye toh कितने बजे poochh sakte ho.',
      'कब से kisi kaam ki shuruaat aur कब तक deadline ya last time poochhta hai.',
      ['कक्षा कब शुरू होगी? सोमवार को। — Day mil gaya.', 'दुकान कब तक खुली है? शाम आठ बजे तक। — Last time poochha gaya.'],
      'Ek class ka schedule clear karne ke liye कब, कितने बजे aur कब तक se teen alag sawal likho.',
      'कक्षा कब शुरू होगी? वह कितने बजे शुरू होगी? रजिस्ट्रेशन कब तक खुला है?',
      `
बस ___ आएगी? शाम पाँच बजे। | कब | कहाँ | कौन
Exact clock time poochho. | बैठक कितने बजे है? | बैठक कहाँ है? | बैठक कौन चलाएगा?
Ending time poochhne ka form? | दुकान कब तक खुली है? | दुकान कहाँ खुली है? | दुकान कौन खोलेगा?
Start kab hua, poochho. | आप कब से यहाँ हैं? | आप कहाँ से आए? | आप कौन हैं?
परीक्षा ___ होगी? मंगलवार को। | कब | कहाँ | कौन
कब se kaunsi information aati hai? | समय | जगह | व्यक्ति
कक्षा कब शुरू होगी? ka fit jawab? | सोमवार को। | दूसरे कमरे में। | मीरा मैडम।
फॉर्म जमा करने ki deadline poochho. | फॉर्म कब तक जमा करना है? | फॉर्म कौन पढ़ेगा? | फॉर्म कहाँ लिखा है?
सही question choose karo. | ट्रेन कब आएगी? | ट्रेन कौन आएगी? | ट्रेन कभी आएगी।
आप कितने बजे निकलेंगे? ka answer? | नौ बजे। | दिल्ली से। | मीरा के साथ।
कार्यक्रम ___ शुरू हुआ? पिछले महीने। | कब | कहाँ तक | कौन
‘शाम तक’ ka sawaal? | काम कब तक पूरा होगा? | काम किसका है? | काम कहाँ होगा?
कब और कहाँ mein se date ke liye? | कब | कहाँ | कौन
Which asks for start time? | मैच कब शुरू होगा? | मैच कहाँ होगा? | मैच कौन खेलेगा?
खेल ___ शुरू होगा? शनिवार को। | कब | कहाँ | कौन
Clock time choose karo. | ट्रेन कितने बजे जाएगी? | ट्रेन कहाँ जाएगी? | ट्रेन कौन चलाएगा?
Deadline poochho. | टिकट कब तक मिलेंगे? | टिकट कहाँ मिलेंगे? | टिकट कौन देगा?
Beginning poochho. | आप कब से इंतज़ार कर रहे हैं? | आप कहाँ तक जाएँगे? | आप कौन हैं?
बैठक कब होगी? ka answer? | मंगलवार को। | पहली मंज़िल पर। | शिक्षक के साथ।
दुकान ___ खुलेगी? सुबह दस बजे। | कब | कहाँ | कौन
‘दोपहर तीन बजे तक’ ka sawaal? | आवेदन कब तक जमा करना है? | आवेदन किसका है? | आवेदन कहाँ देना है?
दुकान बंद होने की exact ghadi poochho. | दुकान कितने बजे बंद होती है? | दुकान कहाँ है? | दुकान कौन चलाता है?
`),
    day('क्यों, कैसे aur question order',
      'Reason jaanne ke liye क्यों aur tareeka jaanne ke liye कैसे use karo. Normal order mein pehle subject, phir question word aur phir action aata hai.',
      'Question word ko shuru mein laana bhi mumkin hai jab us par zor dena ho. Haan/nahin wale sawal mein start ka क्या alag kaam karta hai.',
      ['तुम देर से क्यों आए? बस छूट गई। — Reason mila.', 'आप यहाँ कैसे आए? बस से। — Aane ka tareeka mila.'],
      'Class ke baad do reason questions aur do method questions likho. Jawab se verify karo ki question word sahi chuna.',
      'आप क्यों रुके? मदद करने के लिए। आप कैसे आए? पैदल। आप क्यों हँसे? कहानी मज़ेदार थी। यह काम कैसे होगा? मिलकर।',
      `
आप ___ रुके? बारिश हो रही थी। | क्यों | कैसे | कहाँ
आप ___ आए? बस से। | कैसे | क्यों | कौन
Reason ka sawaal? | वह देर से क्यों आई? | वह कहाँ आई? | वह कब आई?
Method ka sawaal? | यह चाय कैसे बनती है? | यह चाय कब बनती है? | यह चाय कहाँ है?
Natural word order chuno. | तुम देर से क्यों आए? | तुम आए से क्यों देर? | क्यों से तुम देर आए क्या?
कार्ड ___ बनता है? फॉर्म भरकर। | कैसे | क्यों | कब
तुम क्यों हँसे? ka fit answer? | कहानी मज़ेदार थी। | बस से। | सुबह दस बजे।
आप कैसे आए? ka fit answer? | पैदल। | मंगलवार। | स्कूल के पास।
वह ___ गई? दवा लेने। | क्यों | कैसे | कौन
Poora sawal chuno. | आपने यह कैसे किया? | आपने यह कैसे किया। | आपने कैसे? यह किया।
क्यों se kya poochhte hain? | कारण | तरीका | जगह
कैसे se kya poochhte hain? | तरीका | व्यक्ति | समय
आप ___ पढ़ते हैं? उदाहरण देखकर। | कैसे | क्यों | कब
Haan/nahin sawaal chuno. | क्या आप आएँगे? | आप क्यों आएँगे? | आप कैसे आएँगे?
आप ___ हँसे? बात मज़ेदार थी। | क्यों | कैसे | कहाँ
चित्र ___ बनाऊँ? पहले रूपरेखा बनाओ। | कैसे | क्यों | कहाँ
Reason ka sawaal choose karo. | तुम क्यों थक गए? | तुम कहाँ गए? | तुम कब गए?
Method ka sawaal choose karo. | यह फ़ाइल कैसे खोलूँ? | यह फ़ाइल क्यों बनाई? | यह फ़ाइल कहाँ है?
वह ___ लौटी? ट्रेन से। | कैसे | क्यों | कौन
सही word order chuno. | आप यहाँ कैसे पहुँचे? | आप कैसे यहाँ पहुँचे को? | पहुँचे आप को कैसे यहाँ?
क्यों ka answer choose karo. | क्योंकि रास्ता बंद था। | साइकिल से। | पाँच बजे।
कैसे ka answer choose karo. | वीडियो देखकर। | सोमवार को। | मीरा ने।
`),
    day('सवाल पूछिए: real-life practice',
      'Pehle dekho kaunsi information missing hai. Person ke liye कौन, time ke liye कब, place ke liye कहाँ, reason ke liye क्यों aur method ke liye कैसे.',
      'Jab customer ya teacher se baat ho, aap aur कृपया se politeness badhao. Aap wale question mein respectful form rakho, jaise आप कहाँ जाएँगे?',
      ['कृपया बताइए, बस कब आएगी? — Time aur polite request saath hain.', 'स्टेशन कहाँ है? — Destination ki jagah poochhi gayi.'],
      'Bus stand par time, location, person aur price ke liye chaar vinamra questions likho. Ek ka jawab bhi likho.',
      'कृपया बताइए, बस कब आएगी? टिकट कहाँ मिलेगा? कौन मदद करेगा? टिकट कितने का है? टिकट 40 रुपये का है।',
      `
बस ka time poochho. | बस कब आएगी? | बस कौन आएगी? | बस कहाँ है?
Ticket counter ki jagah poochho. | टिकट काउंटर कहाँ है? | टिकट काउंटर कौन है? | टिकट कब आएगा?
Kisi madadgar person ki pehchaan? | मेरी मदद कौन करेगा? | मेरी मदद कहाँ है? | मेरी मदद क्यों है?
Ticket ki price poochho. | टिकट कितने का है? | टिकट कितने बजे है? | टिकट कौन सा समय है?
Aap ke saath respectful form chuno. | आप कहाँ जाएँगे? | आप कहाँ जाओगे? | आप कहाँ जाएगा?
Bus late hone ka reason poochho. | बस देर से क्यों आई? | बस देर से कौन आई? | बस देर से कहाँ है?
Auto ke bina station pahunchne ka tareeka poochho. | स्टेशन कैसे पहुँचूँ? | स्टेशन कब है? | स्टेशन कौन है?
Answer: काउंटर पर। Sawaal chuno. | टिकट कहाँ मिलेगा? | बस कब आएगी? | टिकट कितने का है?
Answer: पाँच बजे। Sawaal chuno. | बस कितने बजे आएगी? | बस कहाँ खड़ी है? | बस कौन चलाता है?
Polite phrasing chuno. | कृपया बताइए, स्टेशन कहाँ है? | बताओ कहाँ है आप। | आप स्टेशन बताओगे तू।
Count poochhne ke liye? | कितने टिकट चाहिए? | टिकट कितने बजे है? | टिकट कहाँ है?
Haan/nahin wala bus question? | क्या यह बस पटना जाएगी? | यह बस कहाँ जाएगी? | यह बस कब आएगी?
Bus chalane wale person ke liye? | बस कौन चलाता है? | बस क्यों चलती है? | बस कहाँ जाएगी?
Bus ki current jagah poochho. | बस अभी कहाँ है? | बस कब आएगी? | बस क्यों आएगी?
School ka location poochho. | स्कूल कहाँ है? | स्कूल कब जाएगा? | स्कूल कौन है?
Library closing time poochho. | पुस्तकालय कब बंद होगा? | पुस्तकालय कौन है? | पुस्तकालय कहाँ से है?
Person poochho. | फ़ॉर्म कौन देगा? | फ़ॉर्म कहाँ लिखा है? | फ़ॉर्म कब मिलेगा?
Price poochho. | यह किताब कितने की है? | किताब कितने बजे है? | किताब कौन सा समय है?
Respectful question choose karo. | क्या आप बताएँगे? | आप बताएगा क्या? | तू आप बताओ?
Late hone ka reason poochho. | आप देर से क्यों आए? | आप कहाँ से आए? | आप कब आए?
Method poochho. | फ़ॉर्म कैसे भरूँ? | फ़ॉर्म कहाँ भरूँ? | फ़ॉर्म कब भरूँ?
Answer: स्टेशन के पास। Question? | होटल कहाँ है? | होटल कब खुलेगा? | होटल कौन चलाता है?
`),
    day('Hindi Foundation F1 checkpoint',
      'Sawaal banane se pehle jawaab ka type socho: cheez, person, jagah, time, reason ya method. Question mark aur verb form check karke sawaal bolo.',
      'क्या shuru mein haan/nahin bhi poochh sakta hai. कब तक deadline aur कहाँ से origin poochhta hai. Aap ke saath respectful verb form rakho.',
      ['क्या आप कल आएँगे? — Haan ya nahin ka sawaal hai.', 'आप कहाँ से आए? — Origin poochha gaya, current location nahi.'],
      'Ek school event par chhe sawal banao. Cheez, person, jagah, time, reason aur method ke liye ek-ek sawal rakho.',
      'क्या लाना है? कार्यक्रम कौन चलाएगा? सभागार कहाँ है? वह कब खुलेगा? कमरा क्यों बदला? वहाँ कैसे पहुँचें?',
      `
___ आएगा? अमन। | कौन | क्या | कब
___ लाना है? एक कॉपी। | क्या | कौन | कहाँ
___ मिलेगा? दूसरे कमरे में। | कहाँ | कब | क्यों
___ शुरू होगा? सोमवार को। | कब | कहाँ | कैसे
___ रुके? बारिश की वजह से। | क्यों | कैसे | कहाँ
___ पहुँचे? बस से। | कैसे | क्यों | कौन
Deadline ka sawaal? | फ़ॉर्म कब तक जमा होगा? | फ़ॉर्म कहाँ से जमा होगा? | फ़ॉर्म कौन है?
Origin ka sawaal? | आप कहाँ से आए? | आप कहाँ हैं? | आप कब तक आएँगे?
Kaunsa haan/nahin question hai? | क्या आप कल आएँगे? | आप कल कब आएँगे? | कल कौन आएगा?
Respectful form chuno. | आप कैसे पहुँचे? | आप कैसे पहुँचा? | आप कैसे पहुँचा तू?
Bus ka time poochhne ki line? | बस कब आएगी? | बस कौन आएगी? | बस क्या आएगी?
Kaunsa question person ke liye hai? | दरवाज़े पर कौन है? | दरवाज़ा कहाँ है? | दरवाज़ा कब खुलेगा?
Kaunsa sawal reason poochhta hai? | कार्यक्रम क्यों रुका? | कार्यक्रम कहाँ रुका? | कार्यक्रम कब रुका?
Kaunsa sawal method poochhta hai? | आप टिकट कैसे खरीदेंगे? | टिकट किसके पास है? | टिकट कहाँ मिलेगा?
___ ने घंटी बजाई? रिया ने। | कौन | क्या | कब
आप ___ जा रहे हैं? बाज़ार। | कहाँ | कब | कौन
खेल ___ शुरू होगा? नौ बजे। | कब | कहाँ | कौन
Tareeka poochhne ka question? | यह दरवाज़ा कैसे खुलेगा? | यह दरवाज़ा कहाँ है? | यह दरवाज़ा क्यों बंद है?
Reason poochhne ka question? | बैठक क्यों बदली? | बैठक कहाँ बदली? | बैठक कब होगी?
Start date poochhne ka question? | काम कब से शुरू है? | काम किसने किया? | काम कितना है?
Haan/nahin wala sawaal? | क्या आप तैयार हैं? | कौन तैयार है? | आप कहाँ हैं?
Respectful aur grammatical form? | कृपया बताइए, आप कब आएँगे? | कृपया आप कब आएगा? | कृपया बताइए, तुम कब आएँगे?
`),
  ],
};
