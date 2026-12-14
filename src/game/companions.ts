export type CompanionId =
  | 'rafeeq'
  | 'sahra'
  | 'basma'
  | 'zaki'
  | 'ward'
  | 'barid'
  | 'handasa'
  | 'shams'
  | 'qamar'
  | 'bahri'
  | 'najma'
  | 'robot'

export type LocalizedText = { ar: string; en: string }
export type LocalizedTips = { ar: string[]; en: string[] }

export type Companion = {
  id: CompanionId
  name: LocalizedText
  role: LocalizedText
  description: LocalizedText
  greeting: LocalizedText
  tips: LocalizedTips
  color: string
  belly: string
  accent: string
  eyeColor: string
  accessory: string
  scale: number
}

/** Every owl is available immediately; this list has no unlock or purchase state. */
export const COMPANIONS: readonly Companion[] = [
  {
    id: 'rafeeq',
    name: { ar: 'رفيق', en: 'Rafeeq' },
    role: { ar: 'الصاحب اللي دايمًا جنبك', en: 'Your always-there friend' },
    description: { ar: 'رفيق بيفكّرك إن كل خطوة صغيرة بتفرق.', en: 'Rafeeq reminds you that every small step counts.' },
    greeting: { ar: 'أهلًا! نمشيها سوا خطوة بخطوة.', en: 'Hello! Let’s take every step together.' },
    tips: {
      ar: ['بص على السهم عشان تعرف طريقك.', 'خد وقتك، الاستكشاف حلو.'],
      en: ['Follow the arrow to find your way.', 'Take your time; exploring is fun.'],
    },
    color: '#8a5a3c',
    belly: '#f6ead6',
    accent: '#2bb3a3',
    eyeColor: '#7ef9ff',
    accessory: 'scarf',
    scale: 1,
  },
  {
    id: 'sahra',
    name: { ar: 'سهرا', en: 'Sahra' },
    role: { ar: 'البومة المستكشفة', en: 'The explorer owl' },
    description: { ar: 'سهرا بتحب الخرائط والطرق اللي لسه محدش جرّبها.', en: 'Sahra loves maps and paths no one has tried yet.' },
    greeting: { ar: 'يلا نكتشف مكان جديد!', en: 'Let’s discover somewhere new!' },
    tips: {
      ar: ['دور على الجزر اللي لسه مقفولة.', 'كل طريق فيه حكاية.'],
      en: ['Look for islands that are still locked.', 'Every path has a story.'],
    },
    color: '#c4773b',
    belly: '#ffe5b5',
    accent: '#4b2d1f',
    eyeColor: '#fff0a6',
    accessory: 'explorer-hat',
    scale: 1.08,
  },
  {
    id: 'basma',
    name: { ar: 'بسمة', en: 'Basma' },
    role: { ar: 'بومة الضحكة الحلوة', en: 'The giggle guide' },
    description: { ar: 'بسمة بتحوّل الغلطان الصغير لفرصة نتعلم منها.', en: 'Basma turns little mistakes into chances to learn.' },
    greeting: { ar: 'ابتسامتك هي أقوى جناح!', en: 'Your smile is the strongest wing!' },
    tips: {
      ar: ['جرّب تاني لو ما ظبطتش من أول مرة.', 'السؤال الشاطر بداية الإجابة.'],
      en: ['Try again if it does not work the first time.', 'A clever question starts an answer.'],
    },
    color: '#d58b9a',
    belly: '#fff0f4',
    accent: '#e65578',
    eyeColor: '#a6f7ff',
    accessory: 'round-glasses',
    scale: 0.96,
  },
  {
    id: 'zaki',
    name: { ar: 'زكي', en: 'Zaki' },
    role: { ar: 'بومة الأفكار الذكية', en: 'The bright ideas owl' },
    description: { ar: 'زكي بيحب يفكّر بصوت عالي ويلاقي أكتر من حل.', en: 'Zaki likes thinking aloud and finding more than one solution.' },
    greeting: { ar: 'عندي فكرة! عندك فكرة؟', en: 'I have an idea! Do you have one?' },
    tips: {
      ar: ['قسّم المشكلة لخطوات صغيرة.', 'جرّب تشرح فكرتك لصاحبك.'],
      en: ['Break a problem into small steps.', 'Try explaining your idea to a friend.'],
    },
    color: '#5c83ba',
    belly: '#e8f2ff',
    accent: '#f2c94c',
    eyeColor: '#8dffcf',
    accessory: 'headphones',
    scale: 1.02,
  },
  {
    id: 'ward',
    name: { ar: 'ورد', en: 'Ward' },
    role: { ar: 'بومة البستان', en: 'The garden owl' },
    description: { ar: 'ورد بيلاحظ جمال النباتات والحاجات الصغيرة حوالينا.', en: 'Ward notices the beauty in plants and little things around us.' },
    greeting: { ar: 'شمّ الوردة وخلي يومك يزهر!', en: 'Smell the flower and let your day bloom!' },
    tips: {
      ar: ['خليك لطيف مع كل كائن.', 'لاحظ الألوان والأشكال في طريقك.'],
      en: ['Be gentle with every living thing.', 'Notice colors and shapes along your path.'],
    },
    color: '#6b9e59',
    belly: '#eff8d7',
    accent: '#f08c4a',
    eyeColor: '#ffe082',
    accessory: 'flower-crown',
    scale: 0.94,
  },
  {
    id: 'barid',
    name: { ar: 'بريد', en: 'Barid' },
    role: { ar: 'بومة الرسائل', en: 'The mail owl' },
    description: { ar: 'بريد بيحب يوصل الكلام الطيب في ميعاده.', en: 'Barid loves delivering kind words right on time.' },
    greeting: { ar: 'عندي رسالة تشجّعك!', en: 'I have a message to cheer you on!' },
    tips: {
      ar: ['شارك كلمة حلوة مع صاحبك.', 'اقرأ الرسالة للآخر.'],
      en: ['Share a kind word with a friend.', 'Read a message all the way through.'],
    },
    color: '#9b6ac4',
    belly: '#f2e7ff',
    accent: '#f4c95d',
    eyeColor: '#b8fff8',
    accessory: 'mail-satchel',
    scale: 1.1,
  },
  {
    id: 'handasa',
    name: { ar: 'هندسة', en: 'Handasa' },
    role: { ar: 'بومة الاختراعات', en: 'The maker owl' },
    description: { ar: 'هندسة بتبني حلولًا بسيطة بأدوات وخيال.', en: 'Handasa builds simple solutions with tools and imagination.' },
    greeting: { ar: 'نصلّحها ونجرّبها!', en: 'Let’s build it and test it!' },
    tips: {
      ar: ['اسأل: إيه اللي ممكن يتغيّر؟', 'التجربة جزء من الاختراع.'],
      en: ['Ask: what could be changed?', 'Testing is part of inventing.'],
    },
    color: '#4f7776',
    belly: '#e1f2ed',
    accent: '#f29e38',
    eyeColor: '#d3ff77',
    accessory: 'engineer-goggles',
    scale: 1.04,
  },
  {
    id: 'shams',
    name: { ar: 'شمس', en: 'Shams' },
    role: { ar: 'بومة النور والشجاعة', en: 'The light and courage owl' },
    description: { ar: 'شمس بتدي دفعة شجاعة لما الطريق يبقى غامض.', en: 'Shams gives a brave boost when the path feels mysterious.' },
    greeting: { ar: 'النور جوانا، نكمّل!', en: 'The light is in us; let’s continue!' },
    tips: {
      ar: ['خد نفسًا عميقًا قبل التحدي.', 'الشجاعة معناها تجرّب.'],
      en: ['Take a deep breath before a challenge.', 'Being brave means giving it a try.'],
    },
    color: '#e07b45',
    belly: '#fff1c1',
    accent: '#573d75',
    eyeColor: '#fff5a8',
    accessory: 'cape',
    scale: 1.12,
  },
  {
    id: 'qamar',
    name: { ar: 'قمر', en: 'Qamar' },
    role: { ar: 'بومة الليل الهادئ', en: 'The calm night owl' },
    description: { ar: 'قمر بيخلّي التفكير الهادئ أسهل وأوضح.', en: 'Qamar makes calm thinking feel easier and clearer.' },
    greeting: { ar: 'نهدى شوية ونشوف الحل.', en: 'Let’s slow down and find the answer.' },
    tips: {
      ar: ['ركّز في حاجة واحدة كل مرة.', 'الهدوء بيفتح باب الأفكار.'],
      en: ['Focus on one thing at a time.', 'Calm opens the door to ideas.'],
    },
    color: '#56658f',
    belly: '#e6ecff',
    accent: '#f5d76e',
    eyeColor: '#b4e5ff',
    accessory: 'moon-star',
    scale: 0.98,
  },
  {
    id: 'bahri',
    name: { ar: 'بحري', en: 'Bahri' },
    role: { ar: 'بومة البحر والرحلات', en: 'The sailing owl' },
    description: { ar: 'بحري بيعشق الريح وبيتعلم من كل رحلة.', en: 'Bahri loves the breeze and learns from every voyage.' },
    greeting: { ar: 'ارفع الشراع يا بطل!', en: 'Raise the sail, captain!' },
    tips: {
      ar: ['اتبع البوصلة وما تستعجلش.', 'الموجة الصعبة بتعلّمنا.'],
      en: ['Follow the compass and do not rush.', 'A tricky wave can teach us.'],
    },
    color: '#4d8fa5',
    belly: '#e8f8f4',
    accent: '#db5e62',
    eyeColor: '#f5ffad',
    accessory: 'sailor-cap',
    scale: 1.06,
  },
  {
    id: 'najma',
    name: { ar: 'نجمة', en: 'Najma' },
    role: { ar: 'بومة الأحلام الكبيرة', en: 'The big-dream owl' },
    description: { ar: 'نجمة بتفكّرك إن حلمك يستاهل المحاولة.', en: 'Najma reminds you that your dream is worth trying for.' },
    greeting: { ar: 'اختار نجمتك ونمشي ناحيتها!', en: 'Pick your star and let’s head toward it!' },
    tips: {
      ar: ['احتفل بالتقدم الصغير.', 'اسأل عن اللي مش فاهمه.'],
      en: ['Celebrate small progress.', 'Ask about what you do not understand.'],
    },
    color: '#7f5db5',
    belly: '#f4eaff',
    accent: '#ffd34e',
    eyeColor: '#c5fff2',
    accessory: 'star-antenna',
    scale: 1.0,
  },
  {
    id: 'robot',
    name: { ar: 'روبوت', en: 'Robot' },
    role: { ar: 'بومة الأدوات الذكية', en: 'The clever gadget owl' },
    description: { ar: 'روبوت بيحوّل الفضول لأسئلة وتجارب جديدة.', en: 'Robot turns curiosity into new questions and experiments.' },
    greeting: { ar: 'بيب بوب! جاهز للتجربة.', en: 'Beep boop! Ready to experiment.' },
    tips: {
      ar: ['جرّب، لاحظ، وعدّل.', 'كل إجابة بتخلينا أذكى.'],
      en: ['Try, observe, and adjust.', 'Every answer helps us get smarter.'],
    },
    color: '#6c8791',
    belly: '#dbe8ec',
    accent: '#39d0c1',
    eyeColor: '#ffdf70',
    accessory: 'robot-antenna',
    scale: 1.03,
  },
]

export function isCompanionId(value: unknown): value is CompanionId {
  return typeof value === 'string' && COMPANIONS.some(companion => companion.id === value)
}

/** Unknown or stale settings always resolve to the original companion. */
export function getCompanion(id: unknown): Companion {
  return COMPANIONS.find(companion => companion.id === id) ?? COMPANIONS[0]
}
