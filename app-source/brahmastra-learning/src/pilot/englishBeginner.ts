import { day, type PilotModule } from './curriculum';

export const englishBeginner: PilotModule = {
  id: 'en-b1', track: 'en', title: 'Beginner B1', days: [
    day('Greetings and goodbyes',
      'Baat shuru karne ke liye Hello ya Hi bolo. Pehli mulaqat mein Nice to meet you add karo. Jaate waqt Goodbye ya See you later bolo.',
      'Good evening shaam ko milne par bolte hain. Good night aam taur par vida lete ya sone jaate waqt bolte hain.',
      ['Good morning, Ms Rao. — Subah teacher se milte waqt yeh greeting fit hai.', 'See you tomorrow. — Vida lete waqt agle din milne ki baat hai.'],
      'Subah nayi classmate se milne se lekar jaane tak chaar lines ka dialogue likho. Greeting, pehli mulaqat aur goodbye alag rakho.',
      'Good morning! I’m Sara. / Hi, I’m Anu. / Nice to meet you, Anu. / Nice to meet you too. See you tomorrow!',
      `
Subah greeting choose karo. | Good morning. | Good night. | See you later.
Pehli mulaqat mein kya bolo? | Nice to meet you. | Good night. | See you tomorrow.
Shaam 7 baje guest se mil rahe ho. | Good evening. | Good night. | Goodbye.
Phone call shuru karni hai. | Hello. | Goodbye. | See you later.
Dost se kal phir miloge. Jaate waqt kya bolo? | See you tomorrow. | Good morning. | Nice to meet you.
Sone se pehle family ko kya bolo? | Good night. | Good afternoon. | Hello.
Naye classmate ne Nice to meet you kaha. | Nice to meet you too. | Good night. | See you yesterday.
Dopahar 2 baje office visitor aaya. | Good afternoon. | Good morning. | Goodbye.
Informal greeting kaunsi hai? | Hi! | Goodbye! | See you tomorrow!
Teacher se subah vinamr greeting karo. | Good morning, Ms Roy. | Good night, Ms Roy. | Goodbye, Ms Roy.
Shop se jaate waqt kya bolo? | Goodbye. | Good morning. | Hello.
Greeting ke baad pehli mulaqat ki line chuno. | Nice to meet you. | See you yesterday. | I met yesterday.
Shaam ko conversation shuru karne ki line? | Good evening, everyone. | Good night, everyone. | See you later, everyone.
Dost ab ja raha hai aur baad mein milega. | See you later. | Hi again. | Good afternoon.
Subah parent se pehli greeting? | Good morning. | Good night. | Goodbye.
Shaam ko meeting khatam hui aur kal miloge. | See you tomorrow. | Good morning. | Nice to meet you.
First meeting: Hello, I’m Isha. Next line? | Nice to meet you, Isha. | See you yesterday, Isha. | Good night this morning, Isha.
Café mein staff ko dopahar greeting deni hai. | Good afternoon. | Good night. | Goodbye.
Kaunsi expression conversation ko close karti hai? | See you later. | Hello. | Good afternoon.
Good night ka sahi use? | Sone se pehle | Subah milte waqt | Dopahar ka greeting
Dost ko informal video call par greet karo. | Hi, Dev! | Goodbye, Dev! | Good night, Dev!
Pehli mulaqat ko pehchanne wali line? | It’s nice to meet you. | See you on Monday. | Goodbye for now.
`),
    day('I, you, he, she, we, they',
      'Pronoun kisi noun ki jagah aata hai. Apne liye I, saamne wale ke liye you, aur apne group ke liye we use karo.',
      'You ek ya kai logon ke liye same rehta hai. They kai logon ke liye common hai aur ek person ke liye bhi use ho sakta hai jab woh they use karte hain.',
      ['Asha is here. She is here. — She Asha ki jagah aaya.', 'Ravi and I are ready. We are ready. — Bolne wala khud group mein hai.'],
      'Do classmates aur apne baare mein chaar lines likho. Pehle names use karo, phir un names ki jagah pronouns use karo.',
      'Meera is here. She is ready. Amir and I are classmates. We study together.',
      `
Apne liye pronoun kaunsa hai? | I | you | we
Tum aur main milkar kaunsa pronoun hain? | we | he | they
Asha ke liye pronoun chuno, woh she use karti hai. | she | we | it
Arun ke liye pronoun chuno, woh he use karta hai. | he | she | we
Ravi and I ki jagah kya likho? | we | they | you
Meera aur Salim, dono door khade hain. | they | I | she
Saamne khadi ek dost ko address karo. | you | she | they
Saamne khadi poori team ko address karo. | you | we | he
The pencil is blue. The pencil ki jagah? | it | we | she
Main speaker hoon. ___ am Nila. | I | You | They
The two books are new. ___ are new. | They | He | It
Zoya and I are ready. ___ are ready. | We | They | She
Dost se seedha baat kar rahe ho. ___ can sit here. | You | They | I
One chair is broken. ___ is broken. | It | They | We
The door is open. The door ki jagah? | It | They | We
Dost aur main team mein hain. Pronoun? | We | They | You
Two players warm up. Two players ki jagah? | They | It | She
Rita ne bataya ki woh she use karti hai. | She | It | He
Rahul ne bataya ki woh he use karta hai. | He | They all | We
Apna introduction seedha kisi ko dete waqt? | I | They | She
Room mein sabhi visitors ko directly bolo. ___ can enter. | You | She | I
The chairs are empty. ___ are empty. | They | It | He
`),
    day('Am, is and are',
      'I ke saath am. He, she, it aur ek naam ke saath is. You, we, they aur kai logon ya cheezon ke saath are.',
      'You ek person ho tab bhi are aata hai. Negative banane ke liye am, is ya are ke baad not rakho.',
      ['I am ready. You are ready. — Subject badla toh verb bhi badla.', 'She is not late. — Not, is ke baad aaya.'],
      'Apne aur do classmates ke baare mein chaar lines likho. Am, is, are aur ek negative sentence use karo.',
      'I am ready. Kabir is early. We are in class. We are not late.',
      `
I ___ a student. | am | is | are
You ___ early. | are | am | is
She ___ at home. | is | am | are
We ___ classmates. | are | is | am
The bus ___ late. | is | are | am
Ravi and Tara ___ here. | are | am | is
It ___ a pencil. | is | are | am
I ___ not tired. | am | is | are
One friend se kehna hai: You ___ welcome. | are | is | am
Sahi negative sentence chuno. | He is not busy. | He not is busy. | He are not busy.
The books ___ new. | are | is | am
My name ___ Sia. | is | am | are
They ___ not ready. | are | am | is
Which sentence is correct? | I am from Jaipur. | I is from Jaipur. | I are from Jaipur.
The clock ___ slow. | is | am | are
You and I ___ on the same team. | are | is | am
One person ke liye ___ you busy? | Are | Is | Am
___ I early? | Am | Are | Is
Are ke saath correct negative? | They are not here. | They not are here. | They is not here.
My parents ___ in town. | are | is | am
Correct label for an object? | It is a cup. | It are a cup. | It am a cup.
He ___ at the station. | is | am | are
`),
    day('Talk about where you live',
      'I am from + place se apna origin batao. I live in + place se batao ab kahan rehte ho. Dono jagah alag ho sakti hain.',
      'Country ya city ke saath in use karo. Exact address ke liye at, jaise at 15 Park Road. Address share karna is practice ke liye zaroori nahi.',
      ['I am from Patna, but I live in Delhi. — Origin aur current home alag hain.', 'We live in Jaipur. — City se pehle in aata hai.'],
      'Ek fictional learner ka introduction likho. Origin, ab ka city aur ek aur detail alag sentences mein do.',
      'I am from Kochi. I live in Pune now. I am a student.',
      `
Origin batane ka sentence? | I am from Patna. | I live from Patna. | I am in from Patna.
Current home batane ka sentence? | I live in Surat. | I live at Surat. | I lives in Surat.
I am ___ Goa. | from | live | of
We live ___ Delhi. | in | at | from
Kaunsa sentence pehle ki jagah batata hai? | I am from Jaipur. | I live in Jaipur now. | I am in class.
Ek city ke saath preposition? | in | at | on
Exact address ka example? | at 15 Park Road | from at Park Road | in at Park Road
Sahi sentence chuno. | I live in Kochi. | I live at Kochi. | I living in Kochi.
Main Patna se hoon aur ab Ranchi mein rehta hoon. | I am from Patna and live in Ranchi. | I am from Ranchi and live in Patna. | I live from Patna and Ranchi.
___ live in Chennai. | I | Me | My
She is ___ Lucknow. | from | live | to
Where do you live? ka jawab? | I live in Nagpur. | I am ten. | Nice to meet you.
Where are you from? ka seedha jawab? | I am from Bhopal. | I like drawing. | I am ready.
We ___ in Pune. | live | lives | am
I’m from Kochi. I live in Mysuru. Ab kahan rehta hoon? | Mysuru | Kochi | Not stated
I live ___ Patiala. | in | at | of
Which gives Anu’s origin? | Anu is from Meerut. | Anu lives in Meerut now. | Anu likes Meerut.
Choose the sentence about current home. | They live in Panaji. | They are from Panaji. | They are visiting Panaji today.
Choose a fictional exact address. | We live at 7 Hill Road. | We live at Delhi. | We live from 7 Hill Road.
I am from Puri. What did I tell you? | My place of origin. | My hobby. | My street address.
Where do they live? | They live in Agra. | They like Agra. | They are visiting Agra today.
Which is grammatically correct? | We are from Assam. | We live from Assam. | We am from Assam.
`),
    day('Introduce yourself in three lines',
      'Naam ke liye My name is ya I am use karo. Phir ek city aur ek interest batao. Har sentence ek hi nayi baat de.',
      'I like ke baad noun ya -ing form fit hota hai, jaise I like cricket aur I like reading. Apna asli naam dena zaroori nahi.',
      ['My name is Noor. I live in Pune. I like reading. — Teen lines mein naam, place, interest.', 'I’m Aman. I like cricket. — I’m ka full form I am hai.'],
      'Ek classroom introduction likho, phir use bolkar dekho. Naam, city aur interest ke baad classmate ko greet karo.',
      'Hi, I’m Kabir. I live in Indore. I like making models. Nice to meet you.',
      `
Naam batane ki sahi line? | My name is Ira. | My name are Ira. | Me name Ira.
Interest batane ki sahi line? | I like drawing. | I like draw. | I likes drawing.
I’m ka full form? | I am | I is | I are
My name ___ Noor. | is | are | am
I live ___ Gaya. | in | at | from
Which sentence shares a hobby? | I like cricket. | I live in Gaya. | My name is Noor.
Choose a natural introduction order. | Name, place, interest. | Goodbye, no name, goodbye. | Only the city, three times.
I ___ a student. | am | are | is
Sahi choice: I like ___. | cycling | cycle every | cycles to
What is your name? ka jawab? | My name is Amit. | I like cricket. | I live in Pune.
Sahi line chuno. | I like to read. | I like to reading. | I likes to read.
Pehli mulaqat close karne ki friendly line? | Nice to meet you. | I lives in Pune. | Good night at noon.
Choose a complete place sentence. | I live in Mumbai. | In live Mumbai. | My live Mumbai.
Choose a complete interest sentence. | I like music. | My like music. | I are music.
Which starts an introduction clearly? | Hello, my name is Jay. | Hello, me name Jay. | Hello, my name are Jay.
I like ___ the piano. | playing | play | plays
Which means the same as I am Ritu? | I’m Ritu. | Me Ritu. | My are Ritu.
Which line gives a place? | I live in Panaji. | I like films. | I am Tanvi.
A hobby with a noun? | I like football. | I like play football. | I likes football.
Choose a matching question: My name is Diya. | What is your name? | Where do you live? | What do you like?
Choose a matching question: I like singing. | What do you like? | Where are you from? | What is your name?
Which combines name and hobby correctly? | I’m Zoya. I like reading. | I’m Zoya. I likes reading. | I are Zoya. I like reading.
`),
    day('Beginner B1 checkpoint',
      'Is week ka pattern yaad karo: greeting, pronoun, matching am/is/are, phir naam, place aur interest ka short introduction.',
      'Ek hi friend ko you are bolte hain. Shaam ko milte waqt good evening aur vida lete waqt good night use kar sakte ho.',
      ['Good morning! I’m Anu. I live in Surat. — Start, naam aur place clear hain.', 'Riya and I are students. We like music. — We ke saath are aur like.'],
      'Apna introduction aur ek partner ka introduction likho. Dono ke pronouns aur am/is/are ko underline karke check karo.',
      'Hi, I’m Aadi. I live in Pune and I like reading. This is Sia. She is my classmate. We both like books.',
      `
Subah class shuru ho rahi hai. | Good morning. | Good night. | See you tomorrow.
I ___ from Ranchi. | am | is | are
Rina and I ___ classmates. | are | am | is
Rina and I ki jagah kya aayega? | We | They | She
One person se baat: You ___ ready. | are | is | am
Which says where you live now? | I live in Jaipur. | I am from Jaipur. | I like Jaipur.
Which is a polite first-meeting line? | Nice to meet you. | Good night. | See you yesterday.
Mina ___ not late. | is | am | are
Which shares a hobby? | I like drawing. | I like draw. | I am drawing like.
The two notebooks ___ new. | are | is | am
Shaam ko kisi se milte waqt? | Good evening. | Good night. | Goodbye.
Which says your name? | My name is Ravi. | My name are Ravi. | Me name Ravi.
Which correctly ends a late conversation? | Good night. | Good morning. | Hello.
Which is a correct team sentence? | We are ready. | We is ready. | We am ready.
___ are welcome, Mrs Roy. | You | She | I
Correct after a first meeting greeting? | Nice to meet you too. | Nice yesterday. | I are welcome.
Correct introduction line? | My name is Dev. | My name am Dev. | Me name Dev.
Mira and Dev are here. ___ are on time. | They | It | She
I am from Pune, and I live in Nashik. Origin? | Pune | Nashik | No place mentioned
Which hobby line is correct? | I like swimming. | I like swim. | I likes swimming.
Correct negative for one friend? | You are not late. | You is not late. | You not are late.
A good opening when you meet a teacher in the evening? | Good evening. | Good night. | Goodbye.
`),
  ],
};
