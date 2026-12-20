// Multilingual keyword lexicon for the OFFLINE fact extractor.
// Covers: English, romanised Hindi (Hinglish), Hindi (Devanagari), Odia, Bengali, Tamil, Telugu.
// Written by the PoC author; Odia/Bengali/Tamil/Telugu entries need review by native speakers.
// Indic scripts: plain substring patterns (\b does not work on Indic scripts in JS regex).
// Order matters: negative / more specific concepts are checked before positive ones.

const L = (s) => new RegExp(s, 'i');       // Latin patterns (case-insensitive)
const U = (s) => new RegExp(s, 'u');       // Indic patterns

export const SCRIPTS = [
  ['hi', /[ऀ-ॿ]/], ['or', /[଀-୿]/], ['bn', /[ঀ-৿]/],
  ['ta', /[஀-௿]/], ['te', /[ఀ-౿]/], ['kn', /[ಀ-೿]/],
  ['ml', /[ഀ-ൿ]/], ['gu', /[઀-૿]/], ['pa', /[਀-੿]/],
  ['sat', /[᱐-᱿]/], // Ol Chiki (Santali) - detected, but no lexicon: reported as unsupported
];
export const LEXICON_LANGS = ['en', 'hi', 'or', 'bn', 'ta', 'te'];

export const NO_INJURY = [
  L('\\b(nobody|no one|no-one|none)\\b[^.]{0,20}\\b(hurt|injur\\w*)'), L('\\bno injur'), L('\\bkoi (ghayal|zakhmi|chot)\\w* nahi'),
  L('kisi ko (chot|kuch) nahi'), U('कोई (घायल|चोट|ज़ख्मी)[^।]{0,10}नहीं'), U('किसी को (चोट|कुछ) नहीं'),
  U('କେହି ଆହତ ହୋଇନାହାନ୍ତି'), U('କାହାକୁ (ଆଘାତ|କିଛି) ଲାଗିନି'), U('কেউ (আহত|জখম) হয়নি'), U('কারো লাগেনি'),
  U('யாருக்கும் காயம் இல்லை'), U('ఎవరికీ గాయాలు కాలేదు'),
];

export const CONSCIOUS = {
  unresponsive: [
    L('\\bunconscious\\b'), L('\\bunresponsive\\b'), L('\\bnot (responding|moving|talking|answering)\\b'), L('\\bpassed out\\b'),
    L('\\bno response\\b'), L("\\b(isn'?t|is not) (responding|moving|talking)\\b"), L('\\bbehosh\\b'), L('\\bhosh (me|mein|men) nahi'),
    L('\\bhosh nahi\\b'), L('\\bbol nahi (raha|rahi|rahe)'), L('\\bkoi harkat nahi'), L('\\bhil nahi (raha|rahi)'),
    U('बेहोश'), U('होश में नहीं'), U('होश नहीं'), U('बोल नहीं (रहा|रही|रहे)'), U('जवाब नहीं'), U('हिल नहीं (रहा|रही)'), U('कोई हरकत नहीं'),
    U('ଚେତା ନାହିଁ'), U('ଚେତନା ନାହିଁ'), U('ଅଚେତ'), U('ବେହୋସ'), U('କଥା କହୁ(ନାହାନ୍ତି|ନି|ନାହିଁ)'), U('ହଲଚଲ ନାହିଁ'),
    U('জ্ঞান নেই'), U('অজ্ঞান'), U('সাড়া (দিচ্ছে|দিচ্ছেন) না'), U('কথা বলছে না'),
    U('சுயநினைவு இல்லை'), U('நினைவு இல்லை'), U('பேசவில்லை'),
    U('స్పృహ లేదు'), U('స్పృహ కోల్పోయ'), U('మాట్లాడటం లేదు'),
  ],
  altered: [
    L('\\b(drowsy|confused|dizzy|groggy|semi.?conscious|fainting|drifting)\\b'), L('\\bchakkar\\b'), L('\\bhosh aa.?ja'),
    U('चक्कर'), U('सुस्त'), U('अर्धबेहोश'), U('ଝିମେଇ'), U('ମୁଣ୍ଡ ବୁଲୁଛି'), U('ঝিমিয়ে'), U('মাথা ঘুরছে'),
    U('மயக்க'), U('தூக்கக் கலக்க'), U('మగత'), U('తల తిరుగుతోంది'),
  ],
  alert: [
    L('(?<!not |n\'t )\\b(conscious|awake|talking|responding|alert|speaking)\\b'), L('\\bhosh (me|mein|men) (hai|hain)'),
    L('\\bbaat kar (raha|rahi|rahe)'), L('\\bbol (raha|rahi|rahe) (hai|hain)'),
    U('होश में (है|हैं)'), U('बात कर (रहा|रही|रहे)'), U('बोल (रहा|रही|रहे) (है|हैं)'),
    U('ଚେତାରେ ଅଛ'), U('ଚେତା ଅଛି'), U('କଥା କହୁଛ'), U('জ্ঞান আছে'), U('কথা বলছে(?! না)'),
    U('நினைவு இருக்கிறது'), U('பேசுகிறா'), U('స్పృహలో ఉన్నా'), U('మాట్లాడుతున్నా'),
  ],
};

export const BREATHING = {
  not_breathing: [
    L('\\bnot breathing\\b'), L('\\bno breathing\\b'), L('\\bstopped breathing\\b'), L("\\b(isn'?t|is not) breathing\\b"),
    L('\\bsaa?ns nahi (le )?(raha|rahi|chal)'), L('\\bsaa?ns band\\b'),
    U('सा(ं|ँ)स नहीं (ले )?(रहा|रही|चल)'), U('सा(ं|ँ)स बंद'), U('ନିଶ୍ୱାସ ନେଉ(ନାହାନ୍ତି|ନି)'), U('ନିଶ୍ୱାସ ବନ୍ଦ'), U('ନିଶ୍ୱାସ ନାହିଁ'),
    U('শ্বাস নিচ্ছে না'), U('শ্বাস বন্ধ'), U('மூச்சு இல்லை'), U('மூச்சு விடவில்லை'), U('ఊపిరి ఆడటం లేదు'), U('శ్వాస లేదు'),
  ],
  difficult: [
    L('\\b(difficulty|trouble|struggling|hard) (in )?breath'), L('\\bgasping\\b'), L('\\bshort(ness)? of breath\\b'),
    L("\\bcan'?t breathe\\b"), L('\\bsaa?ns (lene )?(me|mein) (dikkat|takleef|taklif|pareshani)'), L('\\bsaa?ns phool'), L('\\bhaanf'),
    U('सा(ं|ँ)स (लेने )?में (तकलीफ|दिक्कत|परेशानी)'), U('सा(ं|ँ)स फूल'), U('हांफ'), U('सा(ं|ँ)स नहीं ले पा'),
    U('ନିଶ୍ୱାସ ନେବାରେ କଷ୍ଟ'), U('ଶ୍ୱାସ କଷ୍ଟ'), U('শ্বাস নিতে কষ্ট'), U('শ্বাসকষ্ট'),
    U('மூச்சு விட சிரம'), U('மூச்சுத் திணற'), U('ఊపిరి ఆడటం కష్టం'), U('శ్వాస తీసుకోవడం కష్టం'),
  ],
};

export const FLAGS = {
  heavy_bleeding: [
    L('\\bbleeding\\b'), L('\\b(lot|lots|pool) of blood\\b'), L('\\bblood (everywhere|all over|is (flowing|pouring|gushing))'), L('\\bblood (from|coming (out )?(of|from)|pouring from|out of) (the |his |her |their )?(head|nose|ears?|mouth|leg|arm|chest|neck)\\b'),
    L('\\bkhoo?n (beh|bah|nikal|hi khoon)'), L('\\bbahut khoo?n'), L('\\blahooluhan\\b'),
    U('खून (बह|निकल)'), U('बहुत खून'), U('खून ही खून'), U('लहूलुहान'), U('रक्तस्राव'),
    U('ରକ୍ତ (ବାହାରୁଛି|ବହୁଛି|ବୋହୁଛି)'), U('ବହୁତ ରକ୍ତ'), U('ରକ୍ତସ୍ରାବ'), U('রক্ত (পড়ছে|বেরোচ্ছে|ঝরছে)'), U('অনেক রক্ত'),
    U('ர(த்)?த்தம் (கொட்டுகிற|வருகிற|வழிகிற)'), U('நிறைய ர(த்)?த்தம்'), U('రక్తం (కారుతోంది|పోతోంది)'), U('చాలా రక్తం'),
  ],
  trapped: [
    L('\\btrapped\\b'), L('\\bstuck (inside|in the|under)'), L('\\bpinned\\b'), L("\\bcan'?t (get|come) out\\b"),
    L('\\b(phans|fans|fas|phas)(a|e|i|gaya|gaye|gayi|e hue)\\b'), L('\\bdab gay'),
    U('फ(ं|ँ)?स'), U('दब (गया|गए|गई)'), U('निकल नहीं पा'), U('ଫସି'), U('ଚାପି ହୋଇ'), U('ଅଟକି'), U('আটকে'), U('சிக்கி'), U('ఇరుక్కు'),
  ],
  head_injury: [
    L('\\b(head|skull|forehead)\\b'), L('\\b(sir|sar) (se|pe|par|mein|me|par se|phat)'), L('\\bsir phat'),
    U('सिर'), U('सर (से|पे|पर|में|फट)'), U('माथे'), U('ମୁଣ୍ଡ(?! ବୁଲୁଛି)'), U('মাথা(?! ঘুরছে)'), U('মাথায়'), U('தலை'), U('తల(?! తిరుగు)'),
  ],
  chest_injury: [L('\\b(chest|ribs?)\\b'), L('\\b(chhati|seene|seena)\\b'), U('छाती'), U('सीने'), U('ଛାତି'), U('বুকে'), U('বুক'), U('மார்பு'), U('நெஞ்சு'), U('ఛాతీ')],
  abdominal_injury: [L('\\b(stomach|abdomen|abdominal|belly)\\b'), L('\\bpet (me|mein|par|pe) '), U('पेट'), U('ପେଟ'), U('পেট'), U('வயிற்'), U('పొట్ట')],
  limb_fracture: [
    L('\\b(fracture\\w*|broken (leg|arm|bone|hand)|leg (is )?(bent|broken)|arm (is )?broken)'), L('\\b(toot|tut) (gaya|gayi|gaye)'), L('\\bhaddi\\b'),
    U('टूट (गया|गई|गए)'), U('हड्डी'), U('फ्रैक्चर'), U('ଭାଙ୍ଗି'), U('ହାଡ଼'), U('ভেঙে'), U('হাড়'), U('எலும்பு முறி'), U('உடைந்து'), U('విరిగ'),
  ],
  burns: [L('\\b(burn(s|ed|t)?|on fire)\\b'), L('\\bjal (gaya|gaye|gayi|rahe)'), U('जल (गया|गए|गई|रहे)'), U('ପୋଡ଼ି'), U('পুড়ে'), U('தீக்காய'), U('కాలిపోయ')],
  vomiting: [L('\\b(vomit\\w*|throwing up)\\b'), L('\\bulti\\b'), U('उल्टी'), U('ବାନ୍ତି'), U('বমি'), U('வாந்தி'), U('వాంతి')],
  child_or_elderly: [
    L('\\b(child|kid|baby|toddler|schoolboy|schoolgirl|elderly|old (man|woman|lady))\\b'), L('\\b(baccha|bachcha|bachi|bacchi|buzurg|budhe)\\b'),
    U('बच्च'), U('बुज़ुर्ग|बुजुर्ग'), U('ପିଲା'), U('ଶିଶୁ'), U('ବୃଦ୍ଧ'), U('বাচ্চা'), U('শিশু'), U('குழந்தை'), U('சிறுவ'), U('పిల్ల'),
  ],
};

// minor injuries only (scratches, abrasions, "small injury"). Used to stop the low-information rule from
// over-triaging a report that clearly says the injury is minor.
export const MINOR = [
  L('\\b(minor|small|slight) (injur\\w*|cuts?|wounds?|scratch\\w*)'), L('\\b(scratch(es|ed)?|abrasions?|bruis\\w*|grazes?)\\b'), L('\\b(halki|thodi|chhoti) (si )?chot\\b'), L('\\bkharonch\\b'),
  U('खरोंच'), U('(हल्की|थोड़ी|छोटी) (सी )?चोट'), U('ଛୋଟ ଆଘାତ'), U('ସାମାନ୍ୟ ଆଘାତ'), U('ଛେଚି'), U('সামান্য (আঘাত|চোট|লেগেছে)'), U('আঁচড়'), U('ছড়ে'),
  U('சிறிய காயம்'), U('சிராய்ப்பு'), U('చిన్న గాయ'), U('గీరుకు'),
];

export const FIRE = {
  no: [L('\\bno (fire|smoke)\\b'), L('\\baag nahi\\b'), U('आग नहीं'), U('ନିଆଁ ନାହିଁ'), U('আগুন নেই')],
  yes: [L('\\b(fire|smoke|flames|fuel leak|petrol leak|diesel leak|leaking fuel)\\b'), L('\\baag\\b'), U('आग'), U('धुआ'), U('ନିଆଁ'), U('আগুন'), U('தீ '), U('మంటలు')],
};

export const HELMET = {
  no: [L('\\b(no|without|not wearing|wasn\'?t wearing)\\b[^.]{0,12}helmet'), L('helmet nahi'), U('हेलमेट नहीं'), U('ହେଲମେଟ (ନଥିଲା|ପିନ୍ଧିନ)'), U('হেলমেট (ছিল না|পরেনি)'), U('ஹெல்மெட் (இல்லை|அணியவில்லை)')],
  yes: [L('\\b(wearing|wore|had)\\b[^.]{0,6}helmet'), L('helmet (pehna|pahna|tha)\\b'), U('हेलमेट (पहना|था)'), U('ହେଲମେଟ ପିନ୍ଧିଥିଲେ'), U('হেলমেট পরা')],
};

export const VEHICLES = {
  two_wheeler: [L('\\b(bike|motorbike|motorcycle|scooty|scooter|two.?wheeler)\\b'), U('बाइक|मोटरसाइकिल|स्कूटी|स्कूटर'), U('ବାଇକ|ମୋଟରସାଇକେଲ|ସ୍କୁଟି'), U('বাইক|মোটরসাইকেল|স্কুটি'), U('பைக்|இருசக்கர'), U('బైక్|స్కూటీ')],
  car: [L('\\b(car|cars|suv|jeep|taxi|sedan)\\b'), U('(?<![\\u0900-\\u097F])कार(?![\\u0900-\\u097F])'), U('(?<![\\u0B00-\\u0B7F])କାର(?![\\u0B3E-\\u0B4D])'), U('গাড়ি'), U('கார்'), U('కారు')],
  truck: [L('\\b(truck|lorry|dumper|tanker|trailer|container)\\b'), U('ट्रक|डंपर|टैंकर|ट्रेलर'), U('ଟ୍ରକ'), U('ট্রাক|লরি'), U('லாரி|டிரக்'), U('లారీ|ట్రక్')],
  bus: [L('\\bbus(es)?\\b'), U('(?<![\\u0900-\\u097F])बस(?![\\u0900-\\u097F])'), U('(?<![\\u0B00-\\u0B7F])ବସ(?![\\u0B3E-\\u0B4D])'), U('(?<![\\u0980-\\u09FF])বাস'), U('பஸ்|பேருந்து'), U('బస్సు')],
  auto: [L('\\b(auto|rickshaw|tuk.?tuk)\\b'), U('ऑटो|रिक्शा'), U('ଅଟୋ'), U('অটো'), U('ஆட்டோ'), U('ఆటో')],
  pedestrian: [L('\\b(pedestrian|crossing the road|walking|on foot|paidal|road cross)'), U('पैदल|सड़क पार'), U('ପଦଯାତ୍ରୀ|ରାସ୍ତା ପାର'), U('হাঁটছিল|রাস্তা পার'), U('நடந்து'), U('నడుస్తు')],
  bicycle: [L('\\b(bicycle|cycle|cyclist)\\b'), U('साइकिल'), U('ସାଇକେଲ'), U('সাইকেল'), U('சைக்கிள்'), U('సైకిల్')],
};

export const MECHANISM = [
  ['rollover', [L('\\b(roll.?over|rolled|flipped|overturned|turned over|toppled)\\b'), L('\\bpalat'), U('पलट'), U('ଓଲଟି'), U('উল্টে'), U('கவிழ்'), U('బోల్తా')]],
  ['head_on', [L('\\bhead.?on\\b'), L('\\baamne.?saamne\\b'), U('आमने.?सामने'), U('ମୁହାଁମୁହିଁ'), U('মুখোমুখি'), U('நேருக்கு நேர்'), U('ఎదురెదురుగా')]],
  ['pedestrian_struck', [L('\\b(hit|knocked|ran over|run over|maar diya|thok diya|kuchal)'), U('कुचल|टक्कर मार|ठोक'), U('ଧକ୍କା ଦେଇ'), U('ধাক্কা দিয়েছে'), U('மோதி'), U('ఢీకొట్టి')]],
  ['rear_end', [L('\\b(rear.?end\\w*|from behind|peeche se)\\b'), U('पीछे से'), U('ପଛପଟୁ'), U('পিছন থেকে')]],
  ['skid', [L('\\b(skid\\w*|slipped|fisal\\w*|lost control)\\b'), U('फिसल'), U('ଖସି'), U('পিছলে'), U('வழுக்கி'), U('జారి')]],
];

// people / injured nouns that follow a number ("3 log", "ତିନି ଜଣ", "two people")
export const PERSON_WORDS = L('^\\s*-?\\s*(\\d+\\s*)?(log|logon|aadmi|admi|people|persons?|men|women|injured|hurt|victims?|passengers?|jan|jana|jane|ghayal|bande|लोग|आदमी|घायल|व्यक्ति|यात्री|ଜଣ|ଲୋକ|ଆହତ|জন|লোক|আহত|பேர்|நபர்|మంది)');
export const SINGLE_VICTIM = [
  L('\\b(ek|one|a|the) (aadmi|admi|man|woman|person|guy|boy|girl|rider|ladka|ladki|biker)\\b'), L('\\bek hi\\b'),
  U('एक (ही )?(आदमी|औरत|व्यक्ति|लड़का|लड़की)'), U('ଲୋକଟି'), U('ଜଣେ'), U('লোকটা'), U('একজন'), U('ஒருவர்'), U('ఒకరు'),
];
export const INJURY_GENERIC = [
  L('\\b(injur\\w*|hurt|wounded|ghayal|zakhmi|chot)\\b'), U('घायल|चोट|ज़ख्मी|जख्मी'), U('ଆହତ|ଆଘାତ'), U('আহত|জখম|লেগেছে'), U('காயம்|காயமடை'), U('గాయ'),
];

export const NUMBER_WORDS = {
  // English & Hinglish
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chah: 6, saat: 7, aath: 8, nau: 9, das: 10,
  // Hindi
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  // Odia
  'ଜଣେ': 1, 'ଦୁଇ': 2, 'ଦୁଇଜଣ': 2, 'ତିନି': 3, 'ଚାରି': 4, 'ପାଞ୍ଚ': 5, 'ଛଅ': 6, 'ସାତ': 7, 'ଆଠ': 8, 'ନଅ': 9, 'ଦଶ': 10,
  // Bengali
  'এক': 1, 'দুই': 2, 'দু': 2, 'তিন': 3, 'চার': 4, 'পাঁচ': 5, 'ছয়': 6, 'সাত': 7, 'আট': 8, 'নয়': 9, 'দশ': 10,
  // Tamil
  'ஒரு': 1, 'இரண்டு': 2, 'மூன்று': 3, 'நான்கு': 4, 'ஐந்து': 5, 'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'பத்து': 10,
  // Telugu
  'ఒక': 1, 'ఇద్దరు': 2, 'ముగ్గురు': 3, 'నలుగురు': 4, 'ఐదుగురు': 5, 'పది': 10,
};
export const DIGIT_MAP = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9,
  '୦': 0, '୧': 1, '୨': 2, '୩': 3, '୪': 4, '୫': 5, '୬': 6, '୭': 7, '୮': 8, '୯': 9,
  '০': 0, '১': 1, '২': 2, '৩': 3, '৪': 4, '৫': 5, '৬': 6, '৭': 7, '৮': 8, '৯': 9 };

// landmarks on the demo corridor (used to label the location in summaries)
export const LANDMARKS = [
  'Phulnakhara', 'Pahala', 'Khurda', 'Khordha', 'Jatni', 'Tangi', 'Rasulgarh', 'Patrapada', 'Khandagiri', 'Alugadi', 'Jagatpur', 'Cuttack',
  'Kuakhai', 'Kathajodi', 'Bhubaneswar', 'Chandikhol', 'Baramunda', 'Jaydev Vihar', 'Acharya Vihar', 'Vani Vihar',
  'फुलनाखरा', 'पहाला', 'खुर्दा', 'कुआखाई', 'कटक', 'भुवनेश्वर', 'जटनी', 'पत्रपाड़ा',
  'ଫୁଲନଖରା', 'ପାହାଳ', 'ଖୋର୍ଦ୍ଧା', 'ଖଣ୍ଡଗିରି', 'ଆଲୁଗଡ଼ି', 'କଟକ', 'ଭୁବନେଶ୍ୱର', 'ଜଟଣୀ', 'জগতপুর', 'கட்டாக்',
];
