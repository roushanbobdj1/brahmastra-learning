import { day, type PilotModule } from './curriculum';

export const englishFoundation: PilotModule = {
  id: 'en-f1', track: 'en', title: 'Foundation F1', days: [
    day('Ask with what and who',
      'Cheez, kaam ya information poochhne ke liye what use karo. Person ki pehchaan poochhne ke liye who use karo.',
      'Agar who khud action karne wale person ki jagah hai, do/does mat lagao. Who called? mein who hi subject hai.',
      ['What is in the bag? — Sawal cheez ke baare mein hai.', 'Who opened the gate? — Kaam karne wale person ki pehchaan poochhi gayi.'],
      'Library mein chaar situations socho. What se do aur who se do questions banao. Har sawal ka expected answer likho.',
      'What is on this shelf? Books. Who works here? Ms Shah. What did you borrow? A novel. Who returned it? Ria.',
      `
___ is in the box? | What | Who | When
___ is the new teacher? | Who | What | Where
Unknown caller kaun tha? | Who called? | What called? | Who did called?
___ is your favourite game? | What | Who | When
___ wrote this note? | Who | What | Where
Cheez ka name poochho. | What is this? | Who is this person? | When is this?
Person poochho. | Who is at the door? | What is in the drawer? | When does it open?
___ did you buy? A notebook. | What | Who | Where
___ did you invite? Ria. | Who | What | When
Who ___ here? Three friends live here. | lives | do live | living
___ happened after lunch? | What | Who | Where
___ is responsible for the keys? | Who | What | When
Choose the question that asks about an activity. | What are you doing? | Who are you? | Where are you?
Choose the subject question. | Who helped you? | Who did helped you? | Who helps did you?
___ solved the puzzle? Kabir did. | Who | What | When
___ did Kabir solve? The puzzle. | What | Who | When
Which asks for someone’s identity? | Who is the captain? | What is the score? | When is the match?
Which asks for information about a thing? | What is on the board? | Who wrote on the board? | When did she write?
___ did you talk to? My teacher. | Who | What | Where
___ did she write? An email. | What | Who | When
Which asks who performed the action? | Who closed the window? | What closed? | When did the window close?
Which asks about the work to do? | What should we prepare? | Who will arrive? | Where will we meet?
`),
    day('Ask with where and when',
      'Where jagah poochhta hai. When time, day ya date poochhta hai. Specific clock time ke liye what time bhi use kar sakte ho.',
      'Be verb wale sawal mein extra do nahi chahiye. Where is the bank? aur When is the meeting? dono mein is hi kaafi hai.',
      ['Where is the clinic? It is beside the bank. — Answer place hai.', 'When is the match? It is on Sunday. — Answer time ya day hai.'],
      'Ek clinic ya event chunno. Do place questions aur do time questions likho. Har ek ka chhota jawab bhi likho.',
      'Where is the hall? Near the bank. When is the event? On Monday. Where is the entrance? On the left. What time is check-in? At 10 a.m.',
      `
___ is the station? Near the market. | Where | When | Who
___ is the meeting? On Tuesday. | When | Where | Who
Exact clock time poochhne ka sawal? | What time is the meeting? | Where is the meeting? | Who is at the meeting?
___ is the library? On the first floor. | Where | When | What time
___ is your birthday? In June. | When | Where | Who
Which asks for a location? | Where is the bus stop? | When does the bus arrive? | Who drives the bus?
Which asks for a date? | When is the exam? | Where is the exam room? | Who took the exam?
Sahi sawal chuno. | Where is the bank? | Where do is the bank? | Where the bank is?
___ will we meet? At the gate. | Where | When | Who
___ will we meet? At noon. | When | Where | Who
Which answer fits Where is the office? | Next to the lab. | At 10 a.m. | On Friday.
Which answer fits When is the workshop? | On Friday. | Next to the lab. | At the front door.
___ does registration start? At 9 a.m. | What time | Where | Who
Location poochho: ___ can I find the office? | Where | When | Who
___ does the event take place? At the town hall. | Where | When | Who
___ does the event begin? On Monday. | When | Where | Who
Which asks about the clock? | What time does the train leave? | Which train leaves? | Where does the train leave from?
Choose the correct direct question. | When is your class? | When your class is? | When does your class is?
Which answer belongs to Where is the gate? | Next to the car park. | Just after six. | Tomorrow morning.
Which answer belongs to When is the test? | Next Wednesday. | In Room 2. | Near the gate.
___ will you be after lunch? In the library. | Where | What time | Who
___ can we meet? Around noon would suit me. | When | Where | Who
`),
    day('Choose do or does',
      'Simple present questions mein I, you, we, they ke saath do. He, she, it aur ek naam ke saath does. Do/does ke baad verb ka base form rakho.',
      'Agar main verb am, is ya are ho, do/does nahi chahiye. Is she ready? sahi hai, Does she is ready? galat hai.',
      ['Do they play cricket? — They ke saath do.', 'Does Ria play cricket? — Does ke baad play aata hai, plays nahi.'],
      'Ek friend aur do friends ke routines par chaar questions likho. Do, does aur ek is/are question use karo.',
      'Does Ria take the bus? Do her friends walk? Where does Ria live? Are they in the same class?',
      `
___ you like tea? | Do | Does | Is
___ Ria like tea? | Does | Do | Are
Does he ___ here? | live | lives | living
___ the shops open at nine? | Do | Does | Is
___ the shop open at nine? | Does | Do | Are
What ___ they study? | do | does | is
Where ___ Arun work? | does | do | are
Choose the question about being ready. | Is she ready? | Does she is ready? | Do she ready?
Do we ___ a ticket? | need | needs | needed
Choose the correct question. | Does he read at night? | Does he reads at night? | Do he read at night?
___ you and Asha take the bus? | Do | Does | Is
When does the train ___? | leave | leaves | leaving
___ your brother cook on Sundays? | Does | Do | Are
Choose the correct be question. | Are they in class? | Do they are in class? | Does they in class?
___ Priya walk to class? | Does | Do | Are
___ your cousins walk to class? | Do | Does | Is
Does the cat ___ upstairs? | sleep | sleeps | sleeping
___ I need a notebook? | Do | Does | Are
Choose the question about a state. | Is the shop busy? | Does the shop is busy? | Do the shop busy?
Why ___ she study at night? | does | do | are
Where ___ we put the bags? | do | does | is
Does it ___ here in July? | rain | rains | raining
`),
    day('Put question words in order',
      'Direct sawal mein pehle question word, phir helping verb, phir subject, phir main verb. Jaise Where + does + Nila + live?',
      'Polite embedded sawal mein andar ka clause statement order mein rehta hai. Could you tell me where Nila lives? mein where ke baad Nila lives aata hai.',
      ['When does he arrive? — When, helper, subject, verb.', 'Could you tell me when he arrives? — Andar he arrives ka order hai.'],
      'Teen direct questions likho. Unmein se ek ko Could you tell me…? se politely poochho.',
      'Where is the museum? When does it open? What does a ticket cost? Could you tell me when the museum opens?',
      `
Order chuno: does / live / Nila / Where. | Where does Nila live? | Where Nila does live? | Does where Nila live?
Order chuno: When / the class / start / does. | When does the class start? | When the class does start? | When does start the class?
Correct direct question? | What do you want? | What you do want? | What do want you?
Correct polite question? | Could you tell me where the bank is? | Could you tell me where is the bank? | Could you tell me where does the bank is?
___ does the bus stop? | Where | Does where | Where the bus
Choose the correct question. | Where are they waiting? | Where they are waiting? | Are where they waiting?
Direct question ko complete karo: When ___? | does it open | it opens does | it does open
Polite form: Do you know when ___? | it opens | does it open | opens it
Arrange: What / they / do / need. | What do they need? | What they do need? | Do what they need?
Choose the correct be question. | Where is the office? | Where the office is? | Where does the office is?
Choose the correct single sentence. | Could you tell me when class starts? | Could you tell me when does class start? | Could you tell me when starts class?
Correct question with does? | What does Imran need? | What does Imran needs? | What Imran does need?
Complete the question: Where ___? | do your friends study | your friends study do | your friends do study
One direct question about time? | When does the library close? | When the library does close? | When closes the library does?
Put in order: Where / Tara / work / does. | Where does Tara work? | Where Tara does work? | Does where work Tara?
Put in order: What / you / want / do. | What do you want? | What you do want? | Do what want you?
Direct question about a room? | Where is Room 4? | Where Room 4 is? | Where does is Room 4?
Embedded place question? | Could you tell me where Room 4 is? | Could you tell me where is Room 4? | Could you tell me where Room 4 are?
Correct direct schedule question? | When does the lesson end? | When the lesson does end? | When ends does the lesson?
Do you know when ___? | the train leaves | does the train leave | leaves the train
Who is present? Correct word order? | Who is present? | Is present who? | Who does is present?
Arrange: Where / they / are / going. | Where are they going? | Where they are going? | Are going where they?
`),
    day('Ask real-life questions',
      'Situation dekho aur pehle decide karo ki place, time, person, price ya reason chahiye. Uske hisaab se where, when, who, how much ya why chuno.',
      'How much price ya uncountable amount ke liye hai. How many ginni ja sakne wali cheezon ke number ke liye hai, jaise how many tickets.',
      ['How much does a ticket cost? — Price poochhi gayi.', 'How many tickets do we need? — Tickets ki sankhya poochhi gayi.'],
      'Train station ya library choose karo. Place, timing, person aur price par chaar questions likho. Ek extra polite follow-up bhi likho.',
      'Where is the ticket counter? When does it open? Who can help me? How much does a ticket cost? Could you tell me which platform I need?',
      `
Ticket price poochho. | How much does a ticket cost? | How many does a ticket cost? | Where is the ticket?
Ticket count poochho. | How many tickets do we need? | How much tickets do we need? | Who tickets do we need?
___ can help me with this form? | Who | When | Where
___ is the counter closed? Because it is Sunday. | Why | What | Who
Counter ki location poochho. | Where is the counter? | When is the counter open? | Who is behind the counter?
___ does the shop open? At 8 a.m. | When | Who | Where
___ milk do we need? | How much | How many | Who
___ bottles do we need? | How many | How much | Where
Which asks for a reason? | Why are you leaving? | Where are you going? | When are you leaving?
Which asks for the price? | How much is the notebook? | How many notebooks are there? | Where is the notebook?
Which politely asks for directions? | Could you tell me where the office is? | Could you tell me where is the office? | Could you tell me where the office are?
Which asks for a person? | Who takes care of bookings? | Where is the booking office? | When do bookings open?
Which sentence asks a real question? | What do we bring? | What we do bring. | What we bring do?
Which fits the answer On platform six? | Where does the train stop? | When does the train stop? | Who stops the train?
A friend says the shop closes at six. What might you have asked? | When does the shop close? | Where is the shop? | Who runs the shop?
How ___ shirts are in the bag? | many | much | who
How ___ water is in the bottle? | much | many | who
Ask why a price changed. | Why did the price change? | When did the price change? | Where is the price written?
Who question at a clinic? | Who can make an appointment for me? | When does the clinic close? | Where is the clinic?
Ask for a number of copies. | How many copies do we need? | How much copies do we need? | Where are the copies?
Ask for the location of platform 2. | Where is platform 2? | When is platform 2? | How much is platform 2?
Polite time follow-up? | Could you tell me when the next train leaves? | Could you tell me when does the next train leaves? | Could you tell me when leaves the next train?
`),
    day('Foundation F1 checkpoint',
      'Information ki type pehchano, question word chuno aur sahi word order rakho. Do/does wale sawal mein verb ka base form check karo.',
      'Who called? jaise subject question aur Where is it? jaise be question mein extra do nahi lagta. Polite embedded sawal ka andar wala order bhi alag hota hai.',
      ['Who called you? — Caller unknown hai, who hi subject hai.', 'Where does Tara work? — Does ke baad work aata hai.'],
      'Library visit ke liye chhe sawal likho: jagah, time, price, person, reason aur ek polite follow-up.',
      'Where is the library? When does it close? How much is a library card? Who helps new members? Why is the upper floor closed? Could you tell me where to apply?',
      `
___ opened the door? Asha did. | Who | What | When
___ opens at eight? The ticket office. | What | Where | When
___ does your friend live? In Kochi. | Where | Who | When
When ___ Ria leave for school? | does | do | are
Does the library ___ on Sunday? | open | opens | opening
Order chuno: What / we / do / need. | What do we need? | What we do need? | Do what we need?
Polite order chuno. | Could you tell me where the lift is? | Could you tell me where is the lift? | Could you tell me where does the lift is?
Price wala sawaal? | How much does it cost? | How many does it cost? | Who does it cost?
Which asks for a reason? | Why did the bus stop? | Where did the bus stop? | When did the bus stop?
Choose the correct be question. | Are you ready? | Do you are ready? | Does you ready?
___ books did you borrow? Three. | How many | How much | How far
___ is the test? On Monday. | When | Where | Who
Who ___ this note? | wrote | did wrote | writing
___ your friends travel by bus? | Do | Does | Is
Which answer is a person: ___ wrote this? | Who | What | When
___ does Mira study? At the library. | Where | Who | When
___ do your friends arrive? At noon. | When | Who | Where
Does Tara ___ a pen? | have | has | having
Choose the correct question. | What do you need? | What you need do? | What does you need?
Complete politely: Could you tell me where ___? | the clinic is | is the clinic | does the clinic is
Choose the price question. | How much does this cost? | How many does this cost? | Who is the cost?
Choose the be question with no do/does. | Is your bag heavy? | Does your bag is heavy? | Do your bag heavy?
`),
  ],
};
