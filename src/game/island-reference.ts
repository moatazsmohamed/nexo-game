import type { Locale } from '../engine/save'
import type { IslandSpec } from './content'

type Gloss = { term: string; meaning: string }
type Entry = Record<Locale, Gloss[]>

/** Small, age-appropriate definitions aligned with each island's existing lessons. */
const GLOSSARY: Record<string, Entry> = {
  mail: {
    en: [{ term: 'Phishing', meaning: 'A trick that pretends to be a trusted person or service to get your information.' }, { term: 'Sender', meaning: 'The person or account that sent a message. A familiar name alone is not proof.' }],
    ar: [{ term: 'التصيّد الإلكتروني', meaning: 'خدعة بتقلّد شخص أو جهة بتثق فيها عشان تاخد معلوماتك.' }, { term: 'المُرسِل', meaning: 'الشخص أو الحساب اللي بعت رسالة. الاسم المعروف لوحده مش دليل.' }],
  },
  locks: {
    en: [{ term: 'Passphrase', meaning: 'A long, unique password made from words you can remember.' }, { term: 'Two-step verification', meaning: 'A second check that helps protect your account. Keep verification codes private.' }],
    ar: [{ term: 'عبارة مرور', meaning: 'كلمة سر طويلة ومختلفة لكل حساب، ممكن تكون من كلمات تفتكرها.' }, { term: 'التحقق بخطوتين', meaning: 'خطوة تأكيد تانية بتحمي حسابك. ما تشاركش أكواد التحقق.' }],
  },
  privacy: {
    en: [{ term: 'Personal information', meaning: 'Details such as your address, school or phone number that can identify you.' }, { term: 'Privacy setting', meaning: 'A choice controlling who can see information you share.' }],
    ar: [{ term: 'المعلومات الشخصية', meaning: 'تفاصيل زي عنوانك ومدرستك ورقم تليفونك اللي ممكن تعرّف الناس عليك.' }, { term: 'إعداد الخصوصية', meaning: 'اختيار بتحدد بيه مين يقدر يشوف المعلومات اللي بتشاركها.' }],
  },
  friends: {
    en: [{ term: 'Cyberbullying', meaning: 'Using messages, posts or games to deliberately hurt or intimidate someone.' }, { term: 'Report', meaning: 'Tell a platform or trusted adult about a harmful message or behavior.' }],
    ar: [{ term: 'التنمّر الإلكتروني', meaning: 'استخدام الرسايل أو المنشورات أو الألعاب لإيذاء أو تخويف حد.' }, { term: 'الإبلاغ', meaning: 'إنك تقول للمنصة أو لشخص كبير بتثق فيه عن رسالة أو تصرّف مؤذي.' }],
  },
  lab: {
    en: [{ term: 'Update', meaning: 'A newer version of an app or system, often fixing problems or security weaknesses.' }, { term: 'Backup', meaning: 'An extra copy of important files that helps you recover them if lost.' }],
    ar: [{ term: 'التحديث', meaning: 'نسخة أحدث من برنامج أو نظام، ممكن تصلّح مشاكل أو نقاط ضعف أمان.' }, { term: 'النسخة الاحتياطية', meaning: 'نسخة إضافية من ملفاتك المهمة تساعدك ترجعها لو ضاعت.' }],
  },
  strangers: {
    en: [{ term: 'Online identity', meaning: 'The name, picture or profile someone uses online. It may not tell you who they really are.' }, { term: 'Trusted adult', meaning: 'A grown-up you can safely ask for help, like a parent, guardian or teacher.' }],
    ar: [{ term: 'الهوية على الإنترنت', meaning: 'الاسم أو الصورة أو الحساب اللي حد بيستخدمه على النت. مش شرط يوضح حقيقته.' }, { term: 'شخص كبير موثوق', meaning: 'شخص كبير تقدر تطلب مساعدته بأمان، زي وليّ أمرك أو معلمك.' }],
  },
  images: {
    en: [{ term: 'Deepfake', meaning: 'A photo, sound or video altered or generated using AI to imitate something real.' }, { term: 'Source', meaning: 'Where information first came from; check more than one reliable source before sharing.' }],
    ar: [{ term: 'التزييف العميق', meaning: 'صورة أو صوت أو فيديو متغيّر أو متولّد بالذكاء الاصطناعي عشان يقلّد حاجة حقيقية.' }, { term: 'المصدر', meaning: 'المكان اللي المعلومة جات منه في الأول. اتأكد من أكتر من مصدر موثوق قبل النشر.' }],
  },
  screentime: {
    en: [{ term: 'Screen time', meaning: 'Time spent using a screen, including learning, games and chatting.' }, { term: 'Digital balance', meaning: 'Making room for rest, sleep, movement and people as well as screens.' }],
    ar: [{ term: 'وقت الشاشة', meaning: 'الوقت اللي بتقضيه قدام الشاشة، سواء للتعلّم أو اللعب أو الكلام.' }, { term: 'التوازن الرقمي', meaning: 'إنك تسيب وقت للراحة والنوم والحركة والناس زي ما بتسيب وقت للشاشة.' }],
  },
  permissions: {
    en: [{ term: 'App permission', meaning: 'A choice allowing an app to use something like your camera or location.' }, { term: 'Location access', meaning: 'Permission for an app to know where your device is. Only allow what you need.' }],
    ar: [{ term: 'إذن التطبيق', meaning: 'اختيار بيسمح لتطبيق يستخدم حاجة في جهازك، زي الكاميرا أو موقعك.' }, { term: 'الوصول للموقع', meaning: 'إذن للتطبيق يعرف مكان جهازك. اسمح بالضروري بس.' }],
  },
}

/** The original gold letters are collectibles, not text-bearing objects. The reading
 * appendix therefore pairs the real existing scenario tips with the letter count,
 * without inventing a tip-to-letter correspondence or changing collection rewards. */
export function islandReference(island: IslandSpec, locale: Locale): { glossary: Gloss[]; tips: string[] } {
  return {
    glossary: GLOSSARY[island.id]?.[locale] ?? [],
    tips: island.decisions.map(decision => decision.tip),
  }
}
