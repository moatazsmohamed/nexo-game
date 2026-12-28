import type { Locale } from '../engine/save'
import { CHALLENGE, type ChallengeMessage } from './content'
import { readStoredLocale } from '../engine/save'

export const PRACTICE_TOPICS = ['all', 'phishing', 'account', 'privacy', 'source'] as const
export type PracticeTopic = typeof PRACTICE_TOPICS[number]
type Category = Exclude<PracticeTopic, 'all'>
export type PracticeCard = ChallengeMessage & { id: string; category: Category }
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
]
export const EXTRA_PRACTICE_AR: PracticeCard[] = [
  {id:'qr-free-gift',category:'phishing',fake:true,text:'ملصق عليه كود QR من مصدر مجهول بيوعدك بهدية لعبة مجانية لو مسحته.',lesson:'الجايزة المفاجئة علامة خطر. ماتمسحش الكود، واتأكد من الجوايز جوه اللعبة الرسمية مع حد كبير بتثق فيه.'},
  {id:'qr-photo-permission',category:'privacy',fake:true,text:'كارت لعبة فيه كود QR وبيطلب منك تسمح بالوصول لكل صورك.',lesson:'اللعبة مش محتاجة كل صورك عشان تعرض جايزة. استنى واسأل حد كبير بتثق فيه، وماتديش صلاحيات ملهاش لازمة.'},
  {id:'qr-class-poster',category:'source',fake:false,text:'بوستر من المدرّس عليه كود QR لنشاط الفصل.',lesson:'في الموقف الخيالي ده مفيش علامة خطر واضحة، لكن كود QR ممكن يفتح أي حاجة. اتأكد من المدرّس قبل ما تمسحه، وماتبعتش بيانات خاصة.'},
  {id:'support-recovery',category:'account',fake:true,text:'حد بيقول إنه دعم اللعبة وعايز كلمة السر عشان يصلّح حسابك.',lesson:'الدعم الحقيقي مش محتاج كلمة سرك. ماتبعتهالوش؛ اسأل حد كبير وافتح صفحة الدعم الرسمية بنفسك.'},
  {id:'support-device-control',category:'account',fake:true,text:'شخص غريب بيقول إنه من الدعم وعايز يتحكّم في جهازك.',lesson:'ماتديش حد غريب تحكم في جهازك. استنى وخلي حد كبير بتثق فيه يتواصل مع الدعم الرسمي.'},
  {id:'support-official-reply',category:'source',fake:false,text:'رد جوه قسم المساعدة بيقول لك راجع إعدادات الحساب اللي فتحته بنفسك.',lesson:'رسالة جوه قسم المساعدة الرسمي ممكن تكون عادية، بس برضه اتأكد منها. ماتشاركش كلمات السر أو أكواد التحقق أو بيانات ملهاش لازمة.'},
]

export function practiceCatalog(timed: readonly ChallengeMessage[], locale: Locale): PracticeCard[] {
  if (timed.length !== TIMED_CARD_METADATA.length) throw new Error('Update practice metadata when the timed card set changes')
  return [...timed.map((card, index) => ({...card, ...TIMED_CARD_METADATA[index]})), ...(locale === 'ar' ? EXTRA_PRACTICE_AR : EXTRA_PRACTICE_EN)]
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
