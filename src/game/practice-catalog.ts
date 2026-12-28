import type { Locale } from '../engine/save'
import { CHALLENGE, type ChallengeMessage } from './content'
import { readStoredLocale } from '../engine/save'

export const PRACTICE_TOPICS = ['all', 'phishing', 'account', 'privacy', 'source', 'kindness'] as const
export type PracticeTopic = typeof PRACTICE_TOPICS[number]
type Category = Exclude<PracticeTopic, 'all'>
/** Practice uses the existing fake boolean as a warning/caution flag, not proof of forgery. */
export type PracticeCard = ChallengeMessage & { id: string; category: Category; islandId?: 'permissions' | 'privacy' | 'images' | 'mail' | 'friends' | 'locks' }
const TIMED_CARD_METADATA: {id: string; category: Category}[] = [
  {id: 'free-gems', category: 'phishing'},
  {id: 'class-meeting', category: 'source'},
  {id: 'account-closure', category: 'phishing'},
  {id: 'save-notice', category: 'account'},
  {id: 'verification-code', category: 'account'},
  {id: 'sports-plan', category: 'source'},
  {id: 'promise-fame', category: 'phishing'},
  {id: 'parent-message', category: 'source'},
  {id: 'friend-prize', category: 'phishing'},
  {id: 'game-update', category: 'source'},
  {id: 'family-details', category: 'privacy'},
  {id: 'rafiq-reminder', category: 'source'},
]
// Practice-only fictional scenarios. These do not change the timed challenge or its rewards.
export const EXTRA_PRACTICE_EN: PracticeCard[] = [
  {id:'qr-free-gift',category:'phishing',fake:true,text:'An unknown QR sticker promises a free game gift if you scan it.',lesson:'An unexpected prize is a warning sign. Do not scan the sticker; check the official game rewards with a trusted adult.'},
  {id:'qr-photo-permission',category:'privacy',fake:true,text:'A QR card for a game asks you to give it access to all your photos.',lesson:'A game does not need every photo just to show a reward. Stop and ask a trusted adult; do not grant unnecessary permissions.'},
  {id:'qr-class-poster',category:'source',fake:false,text:'A poster from your teacher has a QR code for the class activity.',lesson:'This fictional example has no obvious warning sign, but QR codes can point anywhere. Check with your teacher before scanning, and never share private details.'},
  {id:'support-recovery',category:'account',fake:true,text:'A person claiming to be game support asks for your password to fix your account.',lesson:'Real support does not need your password. Do not share it; ask an adult and open the official help page yourself.'},
  {id:'support-device-control',category:'account',fake:true,text:'A stranger claiming to be support wants to take control of your device.',lesson:'Do not give a stranger control of your device. Stop and ask a trusted adult to contact official support.'},
  {id:'support-official-reply',category:'source',fake:false,text:'A reply inside the help section says to check the account settings you opened yourself.',lesson:'A message in the official help section may be ordinary, but still verify it. Never share passwords, verification codes or unnecessary personal details.'},
  {"id":"permission-mic","islandId":"permissions","category":"privacy","fake":true,"text":"A simple calculator asks to use the microphone even though it only needs to add numbers.","lesson":"A calculator does not need the microphone for adding numbers. Decline unnecessary permission and ask a trusted adult before continuing."},
  {"id":"permission-camera","islandId":"permissions","category":"privacy","fake":false,"text":"You open the camera feature yourself, and the app asks for camera permission.","lesson":"Camera permission can make sense when you choose to take a photo. Allow only what is needed, and ask a trusted adult if you are unsure."},
  {"id":"privacy-public-school","islandId":"privacy","category":"privacy","fake":true,"text":"A public game profile asks you to list your school and home address so everyone can see them.","lesson":"School and home details are private. Leave them out of public profiles and ask a trusted adult to help review privacy settings."},
  {"id":"privacy-friends-audience","islandId":"privacy","category":"privacy","fake":false,"text":"Your privacy settings show that a game post will be visible only to approved friends.","lesson":"A smaller audience can help protect privacy, but it is not a guarantee. Check who can see the post with a trusted adult; do not post private details."},
  {"id":"ai-familiar-voice","islandId":"images","category":"source","fake":true,"text":"A voice message sounds like someone you know and urgently asks you to send a verification code.","lesson":"A familiar-sounding voice can be copied or generated. Never send a verification code; contact the person using a known method and tell a trusted adult."},
  {"id":"ai-image-class-check","islandId":"images","category":"source","fake":false,"text":"Your teacher shows a clearly labelled fictional AI picture and asks the class to check its source.","lesson":"A clearly labelled example used for learning can be ordinary. Check the original source and remember that appearance alone cannot prove whether an image is real."},
  {"id":"purchase-surprise-gift","islandId":"mail","category":"phishing","fake":true,"text":"A surprise message says you must pay right now to unlock a rare game reward.","lesson":"Pressure to pay for an unexpected prize is a warning sign. Do not pay or share payment details; ask a trusted adult and check official game settings."},
  {"id":"purchase-approval-setting","islandId":"privacy","category":"privacy","fake":false,"text":"The official game settings show that a purchase needs adult approval.","lesson":"A purchase approval step can help protect you. Do not bypass it or enter payment information; ask your parent or guardian before buying anything."},
  {"id":"kindness-forward-mockery","islandId":"friends","category":"kindness","fake":true,"text":"A group chat mocks a classmate and asks you to forward the hurtful message.","lesson":"Hurtful messages can be real and still require caution. Do not forward or join in; block or report the behavior and tell a trusted adult."},
  {"id":"kindness-teacher-help","islandId":"friends","category":"kindness","fake":false,"text":"A teacher you know reminds the class to tell a trusted adult privately if online messages become hurtful.","lesson":"Asking a trusted adult for help is a safe action. You do not have to reply to hurtful messages; use official reporting tools and avoid sharing private details publicly."},
  {"id":"recovery-unrequested-reset","islandId":"locks","category":"account","fake":true,"text":"You get a password reset message for a game account that you did not request.","lesson":"An unexpected reset may mean someone is trying to access the account. Do not use the message link; open the known official app with a trusted adult and check account security."},
  {"id":"recovery-requested-twofactor","islandId":"locks","category":"account","fake":false,"text":"You requested account recovery inside the official app, which shows a verification step for your own session.","lesson":"A verification step can be ordinary when you started recovery yourself. Keep codes private, follow the official app only, and ask a trusted adult for help if needed."},
]
export const EXTRA_PRACTICE_AR: PracticeCard[] = [
  {id:'qr-free-gift',category:'phishing',fake:true,text:'ملصق عليه كود QR من مصدر مجهول بيوعدك بهدية لعبة مجانية لو مسحته.',lesson:'الجايزة المفاجئة علامة خطر. ماتمسحش الكود، واتأكد من الجوايز جوه اللعبة الرسمية مع حد كبير بتثق فيه.'},
  {id:'qr-photo-permission',category:'privacy',fake:true,text:'كارت لعبة فيه كود QR وبيطلب منك تسمح بالوصول لكل صورك.',lesson:'اللعبة مش محتاجة كل صورك عشان تعرض جايزة. استنى واسأل حد كبير بتثق فيه، وماتديش صلاحيات ملهاش لازمة.'},
  {id:'qr-class-poster',category:'source',fake:false,text:'بوستر من المدرّس عليه كود QR لنشاط الفصل.',lesson:'في الموقف الخيالي ده مفيش علامة خطر واضحة، لكن كود QR ممكن يفتح أي حاجة. اتأكد من المدرّس قبل ما تمسحه، وماتبعتش بيانات خاصة.'},
  {id:'support-recovery',category:'account',fake:true,text:'حد بيقول إنه دعم اللعبة وعايز كلمة السر عشان يصلّح حسابك.',lesson:'الدعم الحقيقي مش محتاج كلمة سرك. ماتبعتهالوش؛ اسأل حد كبير وافتح صفحة الدعم الرسمية بنفسك.'},
  {id:'support-device-control',category:'account',fake:true,text:'شخص غريب بيقول إنه من الدعم وعايز يتحكّم في جهازك.',lesson:'ماتديش حد غريب تحكم في جهازك. استنى وخلي حد كبير بتثق فيه يتواصل مع الدعم الرسمي.'},
  {id:'support-official-reply',category:'source',fake:false,text:'رد جوه قسم المساعدة بيقول لك راجع إعدادات الحساب اللي فتحته بنفسك.',lesson:'رسالة جوه قسم المساعدة الرسمي ممكن تكون عادية، بس برضه اتأكد منها. ماتشاركش كلمات السر أو أكواد التحقق أو بيانات ملهاش لازمة.'},
  {"id":"permission-mic","islandId":"permissions","category":"privacy","fake":true,"text":"آلة حاسبة بسيطة بتطلب تستخدم الميكروفون مع إنها بس بتجمع أرقام.","lesson":"الآلة الحاسبة مش محتاجة الميكروفون عشان تجمع أرقام. ارفض الصلاحية اللي ملهاش لازمة واسأل حد كبير بتثق فيه قبل ما تكمّل."},
  {"id":"permission-camera","islandId":"permissions","category":"privacy","fake":false,"text":"إنت فتحت خاصية التصوير بنفسك، والتطبيق طلب صلاحية الكاميرا.","lesson":"صلاحية الكاميرا ممكن تكون مفهومة لو إنت اخترت التصوير. اسمح بالضروري بس واسأل حد كبير بتثق فيه لو مش متأكد."},
  {"id":"privacy-public-school","islandId":"privacy","category":"privacy","fake":true,"text":"بروفايل لعبة عام بيطلب منك تكتب المدرسة وعنوان البيت عشان كل الناس تشوفهم.","lesson":"بيانات المدرسة والبيت خاصة. ماتكتبهاش في بروفايل عام وخلي حد كبير بتثق فيه يساعدك تراجع إعدادات الخصوصية."},
  {"id":"privacy-friends-audience","islandId":"privacy","category":"privacy","fake":false,"text":"إعدادات الخصوصية بتقول إن منشور اللعبة هيظهر للأصحاب اللي وافقت عليهم بس.","lesson":"الجمهور الأصغر ممكن يساعد في الخصوصية، لكنه مش ضمان. راجع مين يقدر يشوف المنشور مع حد كبير، وماتنشرش بيانات خاصة."},
  {"id":"ai-familiar-voice","islandId":"images","category":"source","fake":true,"text":"رسالة صوت شبه صوت حد تعرفه بتطلب بسرعة إنك تبعت كود تحقق.","lesson":"الصوت اللي شبه حد تعرفه ممكن يكون متقلد أو معمول بالذكاء الاصطناعي. ماتبعثش كود التحقق، واتواصل مع الشخص بطريقة معروفة وقول لحد كبير."},
  {"id":"ai-image-class-check","islandId":"images","category":"source","fake":false,"text":"المدرّس عرض صورة خيالية مكتوب عليها إنها بالذكاء الاصطناعي وطلب من الفصل يتأكد من مصدرها.","lesson":"المثال التعليمي الواضح ممكن يكون عادي. اتأكد من المصدر الأصلي وافتكر إن شكل الصورة لوحده مش دليل إنها حقيقية."},
  {"id":"purchase-surprise-gift","islandId":"mail","category":"phishing","fake":true,"text":"رسالة مفاجئة بتقول لازم تدفع دلوقتي عشان تفتح جايزة نادرة في اللعبة.","lesson":"الضغط عشان تدفع لجايزة مفاجئة علامة خطر. ماتدفعش وماتبعتش بيانات الدفع؛ اسأل حد كبير واتأكد من إعدادات اللعبة الرسمية."},
  {"id":"purchase-approval-setting","islandId":"privacy","category":"privacy","fake":false,"text":"إعدادات اللعبة الرسمية بتقول إن الشراء محتاج موافقة حد كبير.","lesson":"خطوة موافقة الكبير ممكن تساعد في حمايتك. ماتحاولش تتجاوزها أو تدخل بيانات الدفع، واسأل ولي أمرك قبل أي شراء."},
  {"id":"kindness-forward-mockery","islandId":"friends","category":"kindness","fake":true,"text":"جروب شات بيتريق على زميل وبيطلب منك تبعت الرسالة الجارحة لناس تانية.","lesson":"الرسالة الجارحة ممكن تكون حقيقية وبرضه محتاجة حذر. ماتنشرهاش وماتشاركش في التنمر؛ اعمل حظر أو بلاغ للسلوك وقول لحد كبير بتثق فيه."},
  {"id":"kindness-teacher-help","islandId":"friends","category":"kindness","fake":false,"text":"مدرّس إنت تعرفه بيفكّر الفصل إنهم يكلموا حد كبير بتثقوا فيه على جنب لو رسايل النت بتجرحهم.","lesson":"طلب المساعدة من حد كبير بتثق فيه تصرّف آمن. مش لازم ترد على الرسايل الجارحة؛ استخدم أدوات الإبلاغ الرسمية وماتنشرش بيانات خاصة علنًا."},
  {"id":"recovery-unrequested-reset","islandId":"locks","category":"account","fake":true,"text":"جتلك رسالة إعادة تعيين باسورد لحساب لعبة من غير ما تطلبها.","lesson":"إعادة التعيين اللي ماطلبتهاش ممكن تعني إن حد بيحاول يدخل حسابك. ماتستخدمش لينك الرسالة؛ افتح التطبيق الرسمي المعروف مع حد كبير وراجع أمان الحساب."},
  {"id":"recovery-requested-twofactor","islandId":"locks","category":"account","fake":false,"text":"إنت طلبت استرجاع الحساب جوه التطبيق الرسمي، وظهر لك خطوة تحقق للجلسة بتاعتك.","lesson":"خطوة التحقق ممكن تكون عادية لو إنت بدأت الاسترجاع بنفسك. خلي الأكواد سرية، وكمل جوه التطبيق الرسمي بس، واطلب مساعدة حد كبير لو احتجت."},
]

export function practiceCatalog(timed: readonly ChallengeMessage[], locale: Locale): PracticeCard[] {
  if (timed.length !== TIMED_CARD_METADATA.length) throw new Error('Update practice metadata when the timed card set changes')
  return [...timed.map((card, index) => ({...card, ...TIMED_CARD_METADATA[index]})), ...(locale === 'ar' ? EXTRA_PRACTICE_AR : EXTRA_PRACTICE_EN)]
}
/** Separate actions are authored by stable card ID; timed lessons remain unchanged. */
export const PRACTICE_ACTIONS: Record<string, Record<Locale, string>> = {
  "free-gems": {"en": "Open the game's rewards page yourself.", "ar": "افتح صفحة الجوايز جوه اللعبة بنفسك."},
  "class-meeting": {"en": "Confirm with your teacher or the known class channel.", "ar": "اتأكد من المدرّس أو قناة الفصل المعروفة."},
  "account-closure": {"en": "Open the official service yourself and check notices.", "ar": "افتح الخدمة الرسمية بنفسك وراجع الإشعارات."},
  "save-notice": {"en": "Check the save status inside the game; don't follow links.", "ar": "راجع حالة الحفظ جوه اللعبة وماتفتحش روابط."},
  "verification-code": {"en": "Keep the code private, even from someone claiming to be support.", "ar": "خلي الكود سرّ حتى لو حد قال إنه من الدعم."},
  "sports-plan": {"en": "Confirm with someone you know before going.", "ar": "اتأكد من حد تعرفه قبل ما تروح."},
  "promise-fame": {"en": "Leave the link alone and talk to a trusted adult.", "ar": "ماتفتحش اللينك وكلم حد كبير بتثق فيه."},
  "parent-message": {"en": "Contact your parent using a number you already know.", "ar": "كلم ولي أمرك على رقم تعرفه من قبل."},
  "friend-prize": {"en": "Ask your friend through a different known channel.", "ar": "اسأل صاحبك بطريقة تانية تعرفها."},
  "game-update": {"en": "Use official settings or the official app store.", "ar": "استخدم إعدادات اللعبة أو متجر التطبيقات الرسمي."},
  "family-details": {"en": "Keep family details private and ask a trusted adult.", "ar": "خلي بيانات أهلك خاصة واسأل حد كبير بتثق فيه."},
  "rafiq-reminder": {"en": "Wait, think, check the source and ask when unsure.", "ar": "استنى وفكّر واتأكد من المصدر واسأل لو مش متأكد."},
  "qr-free-gift": {"en": "Don't scan; check official rewards with a trusted adult.", "ar": "ماتمسحش الكود واتأكد من الجوايز الرسمية مع حد كبير."},
  "qr-photo-permission": {"en": "Decline unnecessary photo access; ask a trusted adult.", "ar": "ارفض الوصول للصور لو مش ضروري واسأل حد كبير."},
  "qr-class-poster": {"en": "Ask your teacher before scanning; keep private details private.", "ar": "اسأل المدرّس قبل مسح الكود وماتبعتش بيانات خاصة."},
  "support-recovery": {"en": "Never share your password; open official help yourself.", "ar": "ماتبعتش كلمة سرك وافتح الدعم الرسمي بنفسك."},
  "support-device-control": {"en": "Don't give control of your device; ask a trusted adult to contact support.", "ar": "ماتديش حد تحكم في جهازك وخلي حد كبير يتواصل مع الدعم."},
  "support-official-reply": {"en": "Check official settings without sharing passwords or codes.", "ar": "راجع الإعدادات الرسمية من غير ما تبعت كلمة سر أو كود."},
  "permission-mic": {"en": "Decline microphone permission and ask a trusted adult.", "ar": "ارفض صلاحية الميكروفون واسأل حد كبير بتثق فيه."},
  "permission-camera": {"en": "Allow only the permission needed for the photo you chose.", "ar": "اسمح بس بالصلاحية اللازمة للتصوير اللي اخترته."},
  "privacy-public-school": {"en": "Leave private details out of the profile; review privacy settings.", "ar": "ماتكتبش بياناتك الخاصة وراجع إعدادات الخصوصية."},
  "privacy-friends-audience": {"en": "Check the audience with a trusted adult; keep private details offline.", "ar": "راجع مين هيشوف المنشور مع حد كبير وماتنشرش بيانات خاصة."},
  "ai-familiar-voice": {"en": "Don't send the code; contact the person another known way.", "ar": "ماتبعتش الكود وكلم الشخص بطريقة تانية تعرفها."},
  "ai-image-class-check": {"en": "Check where the image came from with your teacher.", "ar": "اتأكد من مصدر الصورة مع المدرّس."},
  "purchase-surprise-gift": {"en": "Don't pay or share payment details; ask a trusted adult.", "ar": "ماتدفعش وماتبعتش بيانات الدفع واسأل حد كبير."},
  "purchase-approval-setting": {"en": "Ask your parent or guardian before buying anything.", "ar": "اسأل ولي أمرك قبل أي شراء."},
  "kindness-forward-mockery": {"en": "Don't forward it; report or block and tell a trusted adult.", "ar": "ماتبعتش الرسالة واعمل بلاغ أو حظر وكلم حد كبير."},
  "kindness-teacher-help": {"en": "Talk privately to a trusted adult; use official reporting tools.", "ar": "كلم حد كبير بتثق فيه على جنب واستخدم أدوات الإبلاغ الرسمية."},
  "recovery-unrequested-reset": {"en": "Ignore the link; review security inside the official app with an adult.", "ar": "سيب اللينك وراجع الأمان جوه التطبيق الرسمي مع حد كبير."},
  "recovery-requested-twofactor": {"en": "Keep verification codes private and stay in the official app.", "ar": "خلي أكواد التحقق سرية وكمل جوه التطبيق الرسمي بس."},
}
export function practiceAction(id: string, locale: Locale): string {
  return PRACTICE_ACTIONS[id]?.[locale] ?? ''
}
export const PRACTICE_CARDS = practiceCatalog(CHALLENGE, readStoredLocale())
export function isPracticeTopic(value: string | undefined): value is PracticeTopic {
  return PRACTICE_TOPICS.includes(value as PracticeTopic)
}
export function practiceTopicIndices(cards: readonly PracticeCard[], topic: PracticeTopic): number[] {
  return cards.flatMap((card, index) => topic === 'all' || card.category === topic ? [index] : [])
}
export function practiceRoundSize(count: number, short: boolean): number {
  return short ? Math.min(count, 5) : count
}
