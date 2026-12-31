import type { Locale } from '../engine/save'
import { contentFor } from './content'
import { islandReference } from './island-reference'

type Localized = Readonly<Record<Locale, string>>
export type ClassroomPrompt = Readonly<{
  id: string
  topic: Localized
  prompt: Localized
  question: Localized
  takeaway: Localized
}>
type ClassroomStep = Readonly<{ minutes: number; title: Localized; activity: Localized }>

/** A suggested session sequence, not a course-duration or competence assessment. */
export const CLASSROOM_STEPS: readonly ClassroomStep[] = [
  { minutes: 5, title: { en: 'Start together', ar: 'بداية مع بعض' },
    activity: { en: 'Ask what makes a message or app feel trustworthy. Agree to use invented examples, not real names or accounts.', ar: 'اسأل إيه اللي بيخلي رسالة أو تطبيق يبان موثوق. اتفقوا تستخدموا أمثلة خيالية، مش أسامي أو حسابات حقيقية.' } },
  { minutes: 10, title: { en: 'Explore a lesson', ar: 'استكشاف درس' },
    activity: { en: 'Choose a lesson about phishing or passwords. Read a situation, pause before selecting, and compare reasons for safer choices.', ar: 'اختاروا درس عن التصيد أو كلمات المرور. اقرأوا الموقف، وقفوا قبل الاختيار، وقارنوا أسباب الاختيارات الآمنة.' } },
  { minutes: 10, title: { en: 'Talk in groups', ar: 'نقاش في مجموعات' },
    activity: { en: 'Use two fictional discussion cards. Take turns explaining the clue, a safer next step, and who could help. No points or ranking.', ar: 'استخدموا كارتين من مواقف النقاش الخيالية. كل واحد يشرح علامة الخطر، خطوة أأمن، ومين ممكن يساعد. من غير نقاط أو ترتيب.' } },
  { minutes: 5, title: { en: 'Wrap up', ar: 'خلاصة' },
    activity: { en: 'Ask each group to share one safety habit in their own words. Recap: stop, check, and ask a trusted adult when unsure.', ar: 'اطلب من كل مجموعة تقول عادة أمان واحدة بكلامها. راجعوا: قف، اتأكد، واسأل شخص كبير موثوق لو محتار.' } },
]

export const CLASSROOM_MINUTES = CLASSROOM_STEPS.reduce((total, step) => total + step.minutes, 0)

/** Short invented situations about lesson topics; no names, links, device records or student inputs. */
export const CLASSROOM_PROMPTS: readonly ClassroomPrompt[] = [
  { id: 'mail', topic: { en: 'Phishing', ar: 'التصيد' },
    prompt: { en: 'A surprise game prize appears in a message that asks you to click before time runs out.', ar: 'رسالة مفاجئة بتوعد بجايزة في لعبة وبتطلب منك تضغط قبل انتهاء الوقت.' },
    question: { en: 'Which clues make you pause? How could you check the offer without opening its link?', ar: 'إيه العلامات اللي تخليك تقف؟ إزاي تتأكد من العرض من غير ما تفتح الرابط؟' },
    takeaway: { en: 'Urgency and surprises are warning signs. Check through a known, official source with a trusted adult.', ar: 'الاستعجال والمفاجآت علامات تنبيه. اتأكد من مصدر رسمي معروف مع شخص كبير موثوق.' } },
  { id: 'locks', topic: { en: 'Passwords and verification', ar: 'كلمات المرور والتحقق' },
    prompt: { en: 'A teammate says they need your one-time sign-in code to help you unlock a level.', ar: 'زميل في لعبة بيقول إنه محتاج رمز دخولك اللي بيتستخدم مرة واحدة عشان يساعدك تفتح مرحلة.' },
    question: { en: 'Why is a code private even if a friend asks? What can you say instead?', ar: 'ليه الرمز خاص حتى لو صاحبك طلبه؟ ممكن ترد تقول إيه بدل ما تبعته؟' },
    takeaway: { en: 'Keep passwords and verification codes private. Use a trusted recovery route and ask an adult for help.', ar: 'خلي كلمات المرور ورموز التحقق خاصة. استخدم طريقة استعادة موثوقة واطلب مساعدة شخص كبير.' } },
  { id: 'privacy', topic: { en: 'Personal information', ar: 'المعلومات الشخصية' },
    prompt: { en: 'A new game asks for a home address and a photo before letting anyone try a puzzle.', ar: 'لعبة جديدة بتطلب عنوان البيت وصورة قبل ما تسمح لأي حد يجرب لغز.' },
    question: { en: 'Which information is unnecessary for the puzzle? What would you do before sharing?', ar: 'إيه المعلومات اللي مش لازمة للغز؟ تعمل إيه قبل ما تشارك؟' },
    takeaway: { en: 'Do not provide unnecessary personal information. Talk to a trusted adult and check what the app needs.', ar: 'ما تديش معلومات شخصية مش لازمة. اتكلم مع شخص كبير موثوق واتأكد التطبيق محتاج إيه.' } },
  { id: 'friends', topic: { en: 'Online kindness', ar: 'اللطف على الإنترنت' },
    prompt: { en: 'A group chat starts making hurtful jokes about a fictional player after a match.', ar: 'جروب دردشة بدأ يقول نكت جارحة عن لاعب خيالي بعد مباراة.' },
    question: { en: 'How can a bystander support the player without spreading the hurtful messages?', ar: 'إزاي اللي شاف الموقف يساند اللاعب من غير ما ينشر الرسائل الجارحة؟' },
    takeaway: { en: 'Do not forward hurtful messages. Support the person, use report or block tools when appropriate, and ask a trusted adult.', ar: 'ما تعيدش إرسال الرسائل الجارحة. ساند الشخص، واستخدم البلاغ أو الحظر عند الحاجة، واسأل شخص كبير موثوق.' } },
  { id: 'images', topic: { en: 'Images and AI', ar: 'الصور والذكاء الاصطناعي' },
    prompt: { en: 'A dramatic picture in a class chat claims an unusual event happened, but nobody knows its source.', ar: 'صورة مثيرة في جروب الدراسة بتقول إن حدث غريب حصل، لكن محدش عارف مصدرها.' },
    question: { en: 'What could you check before sharing it, even if it looks realistic?', ar: 'ممكن تتأكد من إيه قبل نشرها، حتى لو شكلها واقعي؟' },
    takeaway: { en: 'Realistic appearance is not proof. Look for trustworthy independent sources before sharing, or leave it unshared.', ar: 'الشكل الواقعي مش دليل. دور على مصادر مستقلة موثوقة قبل المشاركة، أو سيبها من غير نشر.' } },
  { id: 'permissions', topic: { en: 'App permissions', ar: 'صلاحيات التطبيقات' },
    prompt: { en: 'A colouring app asks for access to your microphone and contacts before showing a picture.', ar: 'تطبيق تلوين بيطلب إذن للميكروفون وجهات الاتصال قبل ما يعرض صورة.' },
    question: { en: 'What does the app need to colour a picture? What could you do about extra permissions?', ar: 'التطبيق محتاج إيه عشان تلون صورة؟ تعمل إيه مع الأذونات الزيادة؟' },
    takeaway: { en: 'Decline permissions that are not needed. If unsure, stop and ask a trusted adult to review them with you.', ar: 'ارفض الأذونات اللي مش لازمة. لو محتار، قف واسأل شخص كبير موثوق يراجعها معاك.' } },
]

/** Static reference cards are projections of the actual bilingual lesson content.
 * No progress, identities, counters, unlocks or account information are read. */
export function classroomReferenceCards(locale: Locale) {
  return contentFor(locale).ISLANDS.map(island => {
    const reference = islandReference(island, locale)
    return {
      id: island.id,
      name: island.name,
      topic: island.topic,
      glossary: reference.glossary.map(entry => ({ ...entry })),
      tips: [reference.tips[0], reference.tips[reference.tips.length - 1]],
    }
  })
}
