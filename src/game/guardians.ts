/**
 * Island guardians: one friendly character per island, tied to that island's lesson.
 *
 * They are data only (no three import) so the title and map screens can name a guardian without
 * pulling the 3D bundle. The model and its portrait live in `guardian-model.ts` and
 * `guardian-portraits.ts`, both loaded lazily.
 *
 * The order matches ISLANDS in `content.ar.ts` / `content.en.ts`.
 */
export type GuardianProp = 'envelope' | 'lock' | 'flower' | 'hand' | 'wrench' | 'door' | 'camera' | 'clock'

export type GuardianSpec = {
  /** Island id this guardian belongs to. */
  island: string
  name: { ar: string; en: string }
  prop: GuardianProp
  /** First words when the child opens the island. */
  greet: { ar: string; en: string }
  /** One short safety tip, in the guardian's voice. */
  tip: { ar: string; en: string }
}

export const ISLAND_GUARDIANS: readonly GuardianSpec[] = [
  {
    island: 'mail', name: { ar: 'دليفري', en: 'Delivery' }, prop: 'envelope',
    greet: { ar: 'أنا دليفري، حارس خليج الرسايل. كل رسالة بتوصل هنا لازم نتأكد مين باعتها.', en: 'I am Delivery, keeper of Message Bay. Every letter here needs a check on who sent it.' },
    tip: { ar: 'لو الرسالة بتستعجلك أو بتخوّفك، متردّش عليها — روح للموقع بنفسك.', en: 'If a message rushes you or scares you, do not answer it. Go to the website yourself.' },
  },
  {
    island: 'locks', name: { ar: 'مفتاح', en: 'Miftah' }, prop: 'lock',
    greet: { ar: 'أنا مفتاح، حارس قلعة الباسورد. القلعة دي بتخبّر أسرار كلمات المرور.', en: 'I am Miftah, keeper of Password Castle. This castle keeps the secrets of passwords.' },
    tip: { ar: 'كلمة سر واحدة لكل حساب، ومعاها التحقق بخطوتين.', en: 'One password per account, and turn on two-step verification.' },
  },
  {
    island: 'privacy', name: { ar: 'سرّي', en: 'Sirri' }, prop: 'flower',
    greet: { ar: 'أنا سرّي، حارس واحة الأسرار. اللي بتحبه ومش عايز تشاركه بيفضل هنا.', en: 'I am Sirri, keeper of the Secrets Oasis. What you keep private stays here.' },
    tip: { ar: 'اسمك الكامل وعنوانك ومدرستك محدش يستاهلهم غيرك.', en: 'Your full name, address and school belong to you alone.' },
  },
  {
    island: 'friends', name: { ar: 'ودود', en: 'Wadud' }, prop: 'hand',
    greet: { ar: 'أنا ودود، حارس ساحة اللطف. هنا بنتعلم نوقف التنمّر بالكلام الحلو.', en: 'I am Wadud, keeper of Kindness Square. Here we learn to stop bullying with kind words.' },
    tip: { ar: 'احفظ الدليل، احظر، بلّغ، واتكلم مع شخص كبير تثق فيه.', en: 'Save the proof, block, report, and tell an adult you trust.' },
  },
  {
    island: 'lab', name: { ar: 'فِكس', en: 'Fix' }, prop: 'wrench',
    greet: { ar: 'أنا فِكس، حارس ورشة التحديثات. كل جهاز محتاج صيانة من وقت للتاني.', en: 'I am Fix, keeper of the Updates Workshop. Every device needs care now and then.' },
    tip: { ar: 'نزّل البرامج من المصدر الرسمي وخُد نسخة احتياطية من ملفاتك.', en: 'Get programs from the official source and keep a backup of your files.' },
  },
  {
    island: 'strangers', name: { ar: 'أمين', en: 'Amin' }, prop: 'door',
    greet: { ar: 'أنا أمين، حارس حديقة الأصدقاء الجدد. الباب هنا بيفتح على مهل.', en: 'I am Amin, keeper of the New Friends Garden. This door opens slowly.' },
    tip: { ar: 'اللي على النت غريب لحد ما تعرفه في الحقيقة، ولو طلب منك سر قول لحد كبير.', en: 'Someone online is a stranger until you know them for real. If they ask for a secret, tell an adult.' },
  },
  {
    island: 'images', name: { ar: 'لقطة', en: 'Laqta' }, prop: 'camera',
    greet: { ar: 'أنا لقطة، حارس مصنع الصور. مش كل صورة شوفتها حقيقية.', en: 'I am Laqta, keeper of the Image Factory. Not every picture you see is real.' },
    tip: { ar: 'لو الصورة غريبة أو الفيديو بيستعجلك، اتأكد قبل ما تصدّق أو تنشر.', en: 'If a picture looks odd or a video rushes you, check before you believe or share it.' },
  },
  {
    island: 'screentime', name: { ar: 'تيك', en: 'Tick' }, prop: 'clock',
    greet: { ar: 'أنا تيك، حارس ساعة الشاشة. الوقت زي الرمل، بنختار نصرفه في إيه.', en: 'I am Tick, keeper of the Screen Clock. Time is like sand: we choose where it goes.' },
    tip: { ar: 'خد استراحة كل شوية، وخلي وقت النوم من غير شاشة.', en: 'Take a break now and then, and keep screens out of bedtime.' },
  },
]

/** Guardian for an island by its index in ISLANDS, or undefined when the list is out of step. */
export function guardianFor(index: number): GuardianSpec | undefined {
  return ISLAND_GUARDIANS[index]
}

/** Guardian for an island by island id. */
export function guardianForId(id: string): GuardianSpec | undefined {
  return ISLAND_GUARDIANS.find(g => g.island === id)
}
