// Wazifati AI – grammatical gender for Arabic copy and generated text.
// Detects the user's gender from explicit CV cues and the first name (bundled Arabic + English name lists), so every
// Arabic string can be written in the right form (خريج / خريجة) instead of slash forms. Pure; unit-tested in Node.

// Common first names. Arabic script names are matched after light normalisation (no diacritics, أإآ → ا, ى → ي, ة kept).
const MALE_AR = `محمد احمد محمود مصطفى علي عمر عثمان ابوبكر خالد خليل سعد سعيد سعود سلطان سلمان سليمان صالح طلال طارق عادل عاصم عامر
عبدالله عبدالرحمن عبدالعزيز عبدالمجيد عبدالمحسن عبدالكريم عبدالاله عبدالملك عبدالسلام عبدالرحيم عبدالسميع عبدالهادي عبدالوهاب
فهد فيصل فارس فواز ماجد مازن مالك مشعل مشاري مساعد متعب منصور موسى ناصر نايف نواف هاني هشام وليد ياسر يوسف يزيد يحيى ابراهيم
اسماعيل اسامه اسامة انس ايمن باسل بدر بندر تركي ثامر جاسم جمال جابر حسن حسين حمد حمود حمزه حمزة حازم حاتم حامد حسام خالد راشد رائد
رامي ريان زياد زيد زكريا سامي سامر سيف شادي شريف صقر ضياء طه عبيد عزام عصام علاء عماد عيسى غازي غسان قاسم كريم لؤي لؤى مؤيد
مهند معاذ مراد مروان منير نبيل نزار نادر نوح هيثم وائل وسيم ياسين يونس عبدالرؤوف عبدالباسط عبدالحكيم عبدالحميد عبداللطيف عبدالناصر
عبدالجبار عبدالغني عبدالقادر عبدالفتاح عبدالخالق عبدالمنعم عبدالحليم عبدالباري عبدالرزاق عبدالرشيد عبدالصمد عبدالودود عبدالمطلب
ابوالقاسم بلال تميم جعفر حذيفه حذيفة خطاب ذياب راكان رعد سفر سلطان شاكر صالح ضيف الله عايض عبيدالله عتيبه عواد عوض فرحان فلاح
قصي كمال لافي مبارك محسن مشهور مفلح مقرن منذر نجيب نجم هادي هتان هزاع وضاح يعقوب يامن الياس ادريس اياد ايهاب باسم بشير ثابت جواد
حارث حمدان خليفه خليفة رياض سالم سامح سراج شهاب صابر صلاح طلحه طلحة عارف عاطف عدنان عزيز عطيه عمرو غيث فادي فؤاد فتحي قيس ليث
مجدي محي مدحت معتز معن مهدي ناجي نصر نور الدين هلال همام وحيد ياسر عبدالاله عبدالرحمان معاويه معاوية عروه عروة عكرمه عكرمة قتيبه قتيبة
عبيده عبيدة جبله جبلة اسيد أسيد بهاء مرتضى مجتبى رضا عزالدين صلاح الدين مثنى المثنى`;

const FEMALE_AR = `فاطمه فاطمة عائشه عائشة خديجه خديجة مريم زينب نوره نورة نوف نورة ساره سارة ساره هند هيا هيفاء لمياء اسماء شيماء علياء
ريم رهف روان رنا رنيم رغد ريما رزان رشا ربى رحاب رقيه رقية رهام ريهام ريناد جود جنى جميله جميلة حصه حصة حنان حياه حلا حلاء دانه دانة
دعاء ديما لينا لين لطيفه لطيفة ليلى ليان ملك منى منيره منيرة مها مي ميار ميساء نجلاء نجود نسرين نهى نوال وعد وفاء ولاء هاله هالة هبه هبة
هدى هديل هنا هناء ياسمين امل اميره اميرة انوار ايمان ابتسام اريج افنان الاء آلاء بشرى بسمه بسمة بيان تهاني تغريد ثريا جواهر حنين حوراء
خلود دلال ذكرى رباب ريوف زهراء زهره زهرة سلمى سميه سمية سهى سوسن شهد شروق شوق صفاء صفيه صفية ضحى عبير عزه عزة عفاف غاده غادة غدير
فجر فرح فدوى كوثر لبنى لجين ماريا مرام مروه مروة منار مشاعل ملاك نادين ناديه نادية نسيبه نسيبة نعمه نعمة هيام وجدان يارا اروى العنود
الجوهره الجوهرة البندري الهنوف الشيماء ريتاج جوري سديم غلا غلاء لما لمى ليال مزون نوران ارجوان تالا تالين جيهان رؤى رؤيا سجى سحر
سلوى شذى شريفه شريفة عهود عنود غيداء فايزه فايزة فوز لولوه لولوة مضاوي موضي نجوى هاجر وئام يسرى رحمه رحمة سعاد سماح سناء شيرين عليا
ميسون نبيله نبيلة وداد اسيل أسيل جمانه جمانة ندى سمر منال أبرار ابرار بشاير بشائر أماني اماني`;

const MALE_EN = `mohammed muhammad mohamed mohammad mohamad ahmed ahmad mahmoud mahmood mustafa mostafa moustafa ali omar umar othman uthman osman
abubakr abubakar khaled khalid khalil saad saeed said saud sultan salman sulaiman sulaiman suleiman soliman saleh salih talal tariq tarek
adel adil asim aamer amer abdullah abdallah abdulla abdulrahman abdelrahman abdulaziz abdulmajeed abdulmohsen abdulkarim abdulilah abdulmalik
abdulsalam abdulrahim abdulsamee abdulsami abdulhadi abdulwahab fahad fahd faisal fares faris fawaz majed majid mazen malik meshal mishal
mishari musaed mutaib mansour mansoor musa moussa nasser naser nayef naif nawaf hani hisham hesham waleed walid yasser yasir youssef yousef
yusuf joseph yazeed yazid yahya yehia ibrahim ebrahim ismail esmail osama usama anas ayman basil bader badr bandar turki thamer jassim jasim
jamal gamal jaber hassan hasan hussein husain hussain hamad hamoud hamza hamzah hazem hatem hamed hossam husam rashed rashid raed rami rayan
ryan ziyad ziad zaid zayed zakaria zakariya sami samer saif sayf shadi sherif sharif saqr diaa taha obaid azzam essam issam alaa emad imad
isa eisa ghazi ghassan qasim kasem karim kareem louay loay muayyad mohannad muath moaz murad marwan munir nabil nizar nader noah nuh haitham
wael waseem wassim yaseen yassin yasin younes yunus bilal tamim jafar hudhaifa huthaifa khattab rakan raad safar shaker ayed ubaidullah awad
farhan falah qusai kamal mubarak mohsen meshhur muflih muqrin munther najib najm hadi hattan hazza waddah yaqoub yacoub yamen elias ilyas
idris idrees iyad ehab ihab basem bashir thabet jawad harith hamdan khalifa riyadh riad salem salim sameh siraj shehab saber salah talha
aref arif atef adnan aziz attia amr ghaith fadi fouad fuad fathi qais qays laith layth magdy majdi muhyi medhat moataz motaz maan mahdi naji
nasr hilal hammam waheed ubaida ubaidah usaid bahaa murtada reda rida izzeldin muthanna muthana bander diya
james john robert michael william david richard thomas charles christopher daniel matthew anthony mark donald steven paul andrew joshua
kenneth kevin brian george timothy ronald edward jason jeffrey jacob gary nicholas eric jonathan stephen larry justin scott brandon benjamin
samuel gregory alexander frank patrick raymond jack dennis jerry tyler aaron jose adam nathan henry douglas zachary peter kyle noah ethan
jeremy walter christian keith roger terry austin sean gerald carl harold dylan arthur lawrence jordan jesse bryan billy bruce gabriel joe
logan albert willie alan juan wayne elijah randy roy vincent ralph eugene russell bobby mason philip louis liam lucas oliver luke owen
rahul amit arjun vikram rohit suresh ramesh rajesh sanjay vijay ankit karan nikhil pradeep manoj deepak sachin ashok anil sunil imran
faisal zeeshan usman bilal kashif asif arif tahir naveem naveed junaid waqas hamid`;

const FEMALE_EN = `fatima fatimah fatma aisha aysha ayesha khadija khadijah maryam mariam zainab zaynab noura nora norah nouf sara sarah hind haya
haifa haifaa lamia lamya asma asmaa shaima shaimaa alia aliya reem rahaf rawan rana raneem raghad rima reema razan rasha ruba rehab ruqayya
roqaya reham rinad joud jood jana jamila jameela hessa hissa hanan hayat hala dana doaa duaa dima deema lina leena leen lateefa latifa layla
laila leila lian layan malak mona muna munira maha mai may mayar maysa najla nujood nesreen nisreen noha nawal waad wafa walaa hanaa heba hiba
huda hadeel hana yasmin yasmeen amal amira ameera anwar iman eman ibtisam areej afnan alaa bushra basma bayan tahani taghreed thuraya jawaher
haneen hawra kholood khulood dalal thikra rabab reyouf zahra zahraa salma sumaya somaya suha sawsan shahad shurooq shrouq shoug safaa safiya
duha abeer azza afaf ghada ghadeer fajr farah fadwa kawthar lubna lujain maria maram marwa manar mashael malak nadeen nadine nadia nusaiba
nema hiyam wejdan yara arwa anood alanood aljawhara albandari alhanouf ritaj jouri sadeem ghala lama layal mozon nouran tala taleen jihan
roaa ruaa saja sahar salwa shatha sharifa ohoud anoud ghaida faiza fouz lulwa moudi najwa hajar weam yusra rahma suad samah sanaa sherine
olia ulya maisoon nabila widad aseel joumana jumana nourah nada samar manal abrar bashayer bashaer amani
mary patricia jennifer linda elizabeth barbara susan jessica karen nancy lisa betty margaret sandra ashley kimberly emily donna michelle
carol amanda dorothy melissa deborah stephanie rebecca sharon laura cynthia kathleen amy angela shirley anna brenda pamela emma nicole helen
samantha katherine christine debra rachel carolyn janet catherine heather diane ruth julie olivia joyce virginia victoria kelly lauren
christina joan evelyn judith megan andrea cheryl hannah jacqueline martha gloria teresa ann madison frances kathryn janice jean abigail
alice julia judy sophia grace denise amber doris marilyn danielle beverly isabella theresa diana natalie brittany charlotte marie kayla
alexis lori ava mia chloe zoe lily priya pooja neha anjali divya kavya sneha shreya ayesha sana hira mahnoor iqra amna`;

// علاء، ضياء and رضا are male names (the female names are آلاء and ضحى); in Latin script "Alaa" can be either, so it stays unisex.
const UNISEX = new Set(['alaa', 'nour', 'noor', 'نور', 'jihad', 'جهاد', 'ihsan', 'احسان', 'sabah', 'صباح', 'hikmat', 'حكمت']);

const normAr = (s) => String(s || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').trim();
const normEn = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');

function toSet(block, ar) { return new Set(block.split(/\s+/).filter(Boolean).map((x) => (ar ? normAr(x) : normEn(x)))); }
const M_AR = toSet(MALE_AR, true), F_AR = toSet(FEMALE_AR, true), M_EN = toSet(MALE_EN, false), F_EN = toSet(FEMALE_EN, false);
// A name in both lists (Alaa, Nour…) is unisex.
for (const s of [M_AR, F_AR, M_EN, F_EN]) for (const u of UNISEX) s.delete(/[a-z]/.test(u) ? normEn(u) : normAr(u));

/** The first meaningful name token: skips titles (Mr, Eng., م.) and joins "Abdul Rahman" / "عبد الله" into one name. */
export function firstNameOf(name) {
  let parts = String(name || '').trim().split(/[\s\u00A0]+/).filter(Boolean);
  const TITLES = /^(mr|mrs|ms|miss|dr|eng|engr|prof|sir|م|د|أ|ا|الأستاذ|الاستاذ|الأستاذة|الاستاذة|الدكتور|الدكتورة|المهندس|المهندسة)\.?$/i;
  while (parts.length && TITLES.test(parts[0].replace(/[.:]$/, ''))) parts = parts.slice(1);
  if (!parts.length) return '';
  const a = parts[0];
  if (/^(عبد|abd|abdul|abdel|abdal|abu|ابو|أبو)$/i.test(a) && parts[1]) return a + parts[1];
  return a;
}

/** Gender from a first name: 'm' | 'f' | '' plus a confidence (0–1). */
export function genderFromName(name) {
  const first = firstNameOf(name);
  if (!first) return { gender: '', confidence: 0 };
  if (/[\u0600-\u06FF]/.test(first)) {
    const n = normAr(first);
    if (UNISEX.has(n)) return { gender: '', confidence: 0 };
    if (M_AR.has(n) || /^عبد/.test(n)) return { gender: 'm', confidence: 0.9 };
    if (F_AR.has(n)) return { gender: 'f', confidence: 0.9 };
    if (/(ة|اء|ى)$/.test(first) && !/^(ابو|اب)/.test(n)) return { gender: 'f', confidence: 0.55 };
    return { gender: '', confidence: 0 };
  }
  const n = normEn(first);
  if (UNISEX.has(n)) return { gender: '', confidence: 0 };
  if (M_EN.has(n) || /^(abd|abdul|abdel|abu)/.test(n)) return { gender: 'm', confidence: 0.85 };
  if (F_EN.has(n)) return { gender: 'f', confidence: 0.85 };
  return { gender: '', confidence: 0 };
}

// Explicit cues in a CV (EN + AR). Each is a strong signal; first-person feminine forms are the most reliable in Arabic.
// محاسبة is not a cue: it is also the field of study (بكالوريوس محاسبة).
const CUES = [
  [/\b(gender|sex)\s*[:：-]\s*(female|f)\b/i, 'f'], [/\b(gender|sex)\s*[:：-]\s*(male|m)\b/i, 'm'],
  [/(الجنس|النوع)\s*[:：-]?\s*(أنثى|انثى)/, 'f'], [/(الجنس|النوع)\s*[:：-]?\s*ذكر/, 'm'],
  [/\b(she\/her|her\/hers)\b/i, 'f'], [/\b(he\/him|him\/his)\b/i, 'm'],
  [/(خريجة|حاصلة على|طالبة|متدربة|موظفة|مهندسة|مسوقة|مصممة|مطورة|باحثة|معلمة|ممرضة|أخصائية|اخصائية|مستعدة|متحمسة|طموحة|ملتزمة|قادرة على)/, 'f'],
  [/(princess nourah|princess nora|effat university|dar al[- ]hekma|women'?s (college|university)|female (section|campus)|جامعة الأميرة نورة|جامعة الاميرة نورة|جامعة عفت|دار الحكمة|كلية البنات|الشطر النسائي|القسم النسائي)/i, 'f'],
];
// Honorifics only count on the CV owner's own lines (the header), never on a referee or manager line.
const HONORIFIC_CUES = [[/^\s*(mrs|ms|miss)\.?\s+[A-Z]/i, 'f'], [/^\s*mr\.?\s+[A-Z]/i, 'm']];
const MALE_AR_CUE = /(^|\s)(خريج|حاصل على|طالب|متدرب|مهندس|محاسب|مستعد|متحمس|طموح|ملتزم|قادر على)(\s|$|،|\.)/;
const REFEREE_HEAD = /^\s*(references?|referees?|المعرفون|المعرّفون|المراجع|المرجع)\s*[:：]?\s*$/i;
const REFEREE_LINE = /(reference|referee|supervisor|manager|available upon request|المعرف|مرجع|المشرف|مشرف|المدير)/i;

/** The CV text that speaks about its owner: the references section and referee lines are dropped. */
export function ownerText(cvText = '') {
  const out = [];
  for (const line of String(cvText || '').split('\n')) {
    if (REFEREE_HEAD.test(line)) break;
    if (REFEREE_LINE.test(line) && /\b(mr|mrs|ms|dr)\.?\s|(الأستاذ|الاستاذ|الدكتور|المهندس)/i.test(line)) continue;
    out.push(line);
  }
  return out.join('\n');
}

/** Auto-detected gender is used only at this confidence or higher; below it, copy is neutral and the app asks once. */
export const GENDER_TRUST = 0.8;

/**
 * Detect the user's gender. Returns { gender: 'm'|'f'|'', confidence 0–1, source: 'profile'|'cv'|'name'|'' }.
 * confidence ≥ GENDER_TRUST is treated as certain; below that the app writes neutral copy and asks once.
 */
export function detectGender(profile = {}, cvText = '') {
  const explicit = String(profile.gender || '').toLowerCase();
  if (explicit === 'male' || explicit === 'm') return { gender: 'm', confidence: 1, source: 'profile' };
  if (explicit === 'female' || explicit === 'f') return { gender: 'f', confidence: 1, source: 'profile' };
  const text = ownerText(String(cvText || '').normalize('NFKC')); // PDF text arrives in Arabic presentation forms
  let f = 0, m = 0;
  for (const [re, g] of CUES) if (re.test(text)) { if (g === 'f') f++; else m++; }
  const head = text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 4);
  for (const [re, g] of HONORIFIC_CUES) if (head.some((l) => re.test(l))) { if (g === 'f') f++; else m++; }
  if (MALE_AR_CUE.test(text)) m++;
  const byName = genderFromName(profile.name || [profile.firstName, profile.lastName].filter(Boolean).join(' '));
  if (f && !m) return { gender: 'f', confidence: byName.gender === 'm' ? 0.6 : 0.95, source: 'cv' };
  if (m && !f && byName.gender !== 'f') return { gender: 'm', confidence: byName.gender === 'm' ? 0.97 : 0.8, source: 'cv' };
  if (byName.gender) return { gender: byName.gender, confidence: byName.confidence, source: 'name' };
  return { gender: '', confidence: 0, source: '' };
}

/**
 * The gender to write for: the user's own choice, else the auto-detected one when it is trusted (≥ GENDER_TRUST),
 * else '' (neutral). A genderAuto without a stored confidence (set by hand or by an older build) is trusted.
 */
export function effectiveGender(profile = {}) {
  const p = profile || {};
  if (p.gender === 'female' || p.gender === 'f') return 'f';
  if (p.gender === 'male' || p.gender === 'm') return 'm';
  if (p.genderAuto !== 'f' && p.genderAuto !== 'm') return '';
  if (typeof p.genderConfidence === 'number' && p.genderConfidence < GENDER_TRUST) return '';
  return p.genderAuto;
}

/** Pick the masculine, feminine or neutral form. Unknown gender uses the neutral form (the masculine only when none is given). */
export function g(gender, masc, fem, neutral) { return gender === 'f' ? fem : gender === 'm' ? masc : (neutral ?? masc); }

// One form: any text without | { }, or a {var} placeholder.
const FORM = '((?:[^|{}]|\\{\\w+\\})*)';
const G_TOKEN = new RegExp(`\\{g:${FORM}\\|${FORM}(?:\\|${FORM})?\\}`, 'g');

/** Render inline gender tokens: "{g:مستعد|مستعدة|جاهز للعمل}" → masculine, feminine, or (unknown gender) the neutral form. */
export function renderGendered(str, gender) {
  return String(str ?? '').replace(G_TOKEN, (_, m, f, n) => (gender === 'f' ? f : gender === 'm' ? m : (n ?? m)));
}

/** Every {g:…} token in a string, as [masculine, feminine, neutral|undefined]. Used by tests. */
export function genderTokens(str) {
  return [...String(str ?? '').matchAll(G_TOKEN)].map((x) => [x[1], x[2], x[3]]);
}

/** True when text merges both genders with a slash or brackets (a word, "/", then the feminine ending). Used by tests. */
export function hasSlashGender(text) {
  return /[\u0600-\u06FF]\s*\/\s*(\u0629|\u0647|\u0627\u062A|\u064A\u0646|\u0640\u0629|\u0627(?![\u0600-\u06FF]))|[\u0600-\u06FF]\(\s*\u0629\s*\)|\bhe\/she\b|\bhis\/her\b|\(s\)he\b/i.test(String(text || ''));
}

export const NAME_COUNTS = { maleAr: M_AR.size, femaleAr: F_AR.size, maleEn: M_EN.size, femaleEn: F_EN.size };
