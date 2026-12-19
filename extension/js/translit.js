// Wazifati AI – Arabic → English for the few profile fields an English message needs (the sender's name and degree).
// Names: the common Saudi/Gulf spelling for well-known names and family names, letter by letter for the rest.
// Degrees: the degree level and common fields of study, so an English message never carries Arabic script.

const NAMES = {
  'محمد': 'Mohammed', 'أحمد': 'Ahmed', 'احمد': 'Ahmed', 'محمود': 'Mahmoud', 'مصطفى': 'Mustafa', 'علي': 'Ali', 'عمر': 'Omar', 'عثمان': 'Othman', 'خالد': 'Khalid',
  'عبدالله': 'Abdullah', 'عبد الله': 'Abdullah', 'عبدالرحمن': 'Abdulrahman', 'عبد الرحمن': 'Abdulrahman', 'عبدالعزيز': 'Abdulaziz', 'عبد العزيز': 'Abdulaziz',
  'عبدالملك': 'Abdulmalik', 'عبدالمجيد': 'Abdulmajeed', 'عبدالإله': 'Abdulelah', 'عبدالاله': 'Abdulelah', 'عبدالكريم': 'Abdulkarim', 'عبدالرحيم': 'Abdulrahim',
  'فهد': 'Fahad', 'فيصل': 'Faisal', 'سلطان': 'Sultan', 'سعود': 'Saud', 'سعد': 'Saad', 'سعيد': 'Saeed', 'ناصر': 'Nasser', 'تركي': 'Turki', 'بندر': 'Bandar',
  'ماجد': 'Majed', 'نايف': 'Naif', 'يوسف': 'Yousef', 'إبراهيم': 'Ibrahim', 'ابراهيم': 'Ibrahim', 'إسماعيل': 'Ismail', 'حسن': 'Hassan', 'حسين': 'Hussein',
  'حمد': 'Hamad', 'حمزة': 'Hamza', 'زياد': 'Ziyad', 'ياسر': 'Yasser', 'وليد': 'Waleed', 'طارق': 'Tariq', 'هشام': 'Hisham', 'مشعل': 'Mishal', 'مازن': 'Mazen',
  'رامي': 'Rami', 'سامي': 'Sami', 'صالح': 'Saleh', 'عادل': 'Adel', 'أنس': 'Anas', 'انس': 'Anas', 'بدر': 'Badr', 'راشد': 'Rashed', 'منصور': 'Mansour', 'مشاري': 'Mishari',
  'نواف': 'Nawaf', 'ريان': 'Rayan', 'علاء': 'Alaa', 'مثنى': 'Muthanna', 'ضياء': 'Diyaa', 'رضا': 'Reda',
  'فاطمة': 'Fatimah', 'عائشة': 'Aisha', 'مريم': 'Maryam', 'نورة': 'Noura', 'نوره': 'Noura', 'سارة': 'Sarah', 'ساره': 'Sarah', 'ريم': 'Reem', 'هند': 'Hind',
  'منى': 'Mona', 'ندى': 'Nada', 'سمر': 'Samar', 'منال': 'Manal', 'أبرار': 'Abrar', 'ابرار': 'Abrar', 'أماني': 'Amani', 'اماني': 'Amani', 'لمى': 'Lama', 'رهف': 'Rahaf',
  'شهد': 'Shahad', 'غادة': 'Ghada', 'هيفاء': 'Haifa', 'دانة': 'Dana', 'جود': 'Joud', 'لينا': 'Lina', 'رنا': 'Rana', 'خلود': 'Kholoud', 'أسماء': 'Asma', 'اسماء': 'Asma',
  'العتيبي': 'Alotaibi', 'القحطاني': 'Alqahtani', 'الغامدي': 'Alghamdi', 'الزهراني': 'Alzahrani', 'الحربي': 'Alharbi', 'المطيري': 'Almutairi', 'الشهري': 'Alshehri',
  'الدوسري': 'Aldossari', 'العنزي': 'Alanazi', 'الشمري': 'Alshammari', 'السبيعي': 'Alsubaie', 'المالكي': 'Almalki', 'الجهني': 'Aljohani',
  'السلمي': 'Alsulami', 'الثبيتي': 'Althubaiti', 'الحارثي': 'Alharthi', 'العمري': 'Alamri', 'الأحمدي': 'Alahmadi', 'الاحمدي': 'Alahmadi', 'البقمي': 'Albaqami',
  'بن': 'bin', 'بنت': 'bint', 'آل': 'Al', 'القرشي': 'Alqurashi', 'الحازمي': 'Alhazmi', 'المولد': 'Almowallad', 'باعشن': 'Baeshen', 'اللحياني': 'Allihyani', 'الصاعدي': 'Alsaadi', 'الرشيدي': 'Alrashidi', 'الخالدي': 'Alkhaldi', 'الفيفي': 'Alfaifi', 'العسيري': 'Alasiri', 'الهذلي': 'Alhuthali',
};
const LETTERS = {
  'ا': 'a', 'أ': 'a', 'إ': 'i', 'آ': 'aa', 'ء': '', 'ؤ': 'u', 'ئ': 'e', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'th', 'ر': 'r',
  'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h',
  'ة': 'ah', 'و': 'w', 'ي': 'y', 'ى': 'a',
};
const hasAr = (s) => /[\u0600-\u06FF]/.test(String(s || ''));
const cap = (w) => (w ? w[0].toUpperCase() + w.slice(1) : '');

function letters(word) {
  let w = word.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
  let pre = '';
  if (/^ال/.test(w) && w.length > 3) { pre = 'Al'; w = w.slice(2); }
  const VOW = /[اأإآوىيةء]/;
  let out = '';
  for (let i = 0; i < w.length; i++) {
    if (i === 1 && !VOW.test(w[0]) && !VOW.test(w[1])) out += 'a'; // a short vowel the script leaves out ("هتان" → "Hatan")
    const c = w[i];
    if (c === 'و' && i > 0 && i < w.length - 1) out += 'o';
    else if (c === 'ي' && i > 0) out += i === w.length - 1 ? 'i' : 'e';
    else out += LETTERS[c] ?? c;
  }
  out = out.replace(/(.)\1\1+/g, '$1$1');
  return pre ? `${pre}${out}` : cap(out);
}

/** "محمد عبدالله العتيبي" → "Mohammed Abdullah Alotaibi". Latin input is returned as is. */
export function transliterateName(name) {
  const s = String(name || '').trim();
  if (!hasAr(s)) return s;
  const words = s.replace(/عبد\s+(ال\S+)/g, 'عبد$1').split(/\s+/).filter(Boolean);
  return words.map((w) => NAMES[w] || (/^عبد/.test(w) && w.length > 3 ? `Abdul${letters(w.slice(3).replace(/^ال/, '')).toLowerCase()}` : letters(w))).map((w) => (/^bin|^bint$/.test(w) ? w : cap(w))).join(' ');
}

const LEVEL = [
  [/^(?:درجة\s+)?(?:ال)?بكالوريوس/, "Bachelor's degree"], [/^(?:درجة\s+)?(?:ال)?ماجستير/, "Master's degree"], [/^(?:درجة\s+)?(?:ال)?دكتوراه/, 'PhD'],
  [/^(?:ال)?دبلوم/, 'Diploma'], [/^(?:شهادة\s+)?(?:ال)?ثانوية/, 'High school diploma'],
];
const FIELDS = [
  [/محاسب/, 'Accounting'], [/علوم\s+(?:ال)?حاسب|علوم\s+(?:ال)?كمبيوتر|حاسب\s+آلي|حاسب\s+الي/, 'Computer Science'], [/نظم\s+(?:ال)?معلومات/, 'Information Systems'],
  [/تقنية\s+(?:ال)?معلومات/, 'Information Technology'], [/هندسة\s+(?:ال)?برمجيات/, 'Software Engineering'], [/إدارة\s+(?:ال)?أعمال|ادارة\s+(?:ال)?اعمال/, 'Business Administration'],
  [/(?:ال)?مالية|التمويل/, 'Finance'], [/(?:ال)?تسويق/, 'Marketing'], [/(?:ال)?موارد\s+(?:ال)?بشرية/, 'Human Resources'], [/(?:ال)?اقتصاد/, 'Economics'],
  [/هندسة\s+(?:ال)?كهرب/, 'Electrical Engineering'], [/هندسة\s+(?:ال)?ميكانيك/, 'Mechanical Engineering'], [/هندسة\s+(?:ال)?مدني/, 'Civil Engineering'],
  [/هندسة\s+(?:ال)?صناع/, 'Industrial Engineering'], [/هندسة\s+(?:ال)?كيميائ/, 'Chemical Engineering'], [/(?:ال)?تمريض/, 'Nursing'], [/(?:ال)?صيدلة/, 'Pharmacy'],
  [/(?:ال)?قانون|(?:ال)?أنظمة|الحقوق/, 'Law'], [/(?:ال)?إحصاء|الاحصاء/, 'Statistics'], [/(?:ال)?رياضيات/, 'Mathematics'], [/(?:ال)?لغة\s+(?:ال)?إنجليزية|اللغة\s+الانجليزية/, 'English'],
  [/علوم\s+(?:ال)?بيانات|تحليل\s+(?:ال)?بيانات/, 'Data Science'], [/(?:ال)?أمن\s+(?:ال)?سيبراني|الامن\s+السيبراني/, 'Cybersecurity'], [/(?:ال)?تصميم\s+(?:ال)?جرافيك/, 'Graphic Design'],
];
/** "بكالوريوس محاسبة" → "Bachelor's degree in Accounting"; '' when the level is unknown. Latin input is returned as is. */
export function degreeToEnglish(degree) {
  const d = String(degree || '').trim();
  if (!hasAr(d)) return d;
  const lvl = LEVEL.find(([re]) => re.test(d));
  const field = FIELDS.find(([re]) => re.test(d));
  if (!lvl) return field ? `${field[1]} degree` : '';
  return field ? `${lvl[1]} in ${field[1]}` : lvl[1];
}
