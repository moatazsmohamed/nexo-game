import type { Locale } from '../engine/save'
import type { Option } from './content'

export type SignalRound = { id: string; title: string; setup: string; options: Option[] }
const safe = (text: string, feedback: string): Option => ({ text, feedback, correct: true })
const rethink = (text: string, feedback: string): Option => ({ text, feedback, correct: false })

/** Ordered transmissions: each safe reply powers the next lamp on the relay. */
export const SIGNAL_ROUNDS: Record<Locale, SignalRound[]> = {
  ar: [
    {
      id: 'broadcast', title: 'خبر على موجة الفصل',
      setup: 'رفيق: «حد بيقول إن رحلة بكرة اتلغت، بس مفيش إعلان من المدرسة. أبعت الخبر لكل الفصل؟»',
      options: [
        rethink('ابعته واكتب: يمكن يكون صح', 'كلمة «يمكن» مش هتمنع حد يغيّر خطته. خلّينا نستنى تأكيد المدرسة.'),
        safe('استنى وتأكد من المدرسة الأول', 'بالظبط. شوف إعلان المدرسة أو اسأل المدرّس بالطريقة المعتادة قبل ما تنقل الخبر.'),
        rethink('صدّقه لو ناس كتير بعتته', 'ممكن الكل يكون بينقل من نفس الرسالة. عدد الرسايل مش تأكيد.'),
      ],
    },
    {
      id: 'invite', title: 'تذكرة لدخول الفريق',
      setup: 'رفيق: «عندي كود دعوة لفريقنا الخاص. زميلتنا ليلى محتاجاه عشان تدخل. أوصّله إزاي؟»',
      options: [
        safe('ابعته لليلى على الخاص بعد ما تتأكد إنه حسابها', 'صح. الدعوة بتفتح باب الفريق، فتوصل بس للشخص المقصود.'),
        rethink('نزّله في التعليقات وامسحه لما تدخل', 'أي حد ممكن ينسخه قبل ما تمسحه. ابعته لليلى وحدها.'),
        rethink('اكتبه في صورة ظاهرة لكل اللاعبين', 'الصورة مش بتخلي الكود خاص. كل اللي يشوفها يقدر يستخدمه.'),
      ],
    },
    {
      id: 'poster', title: 'ملصق برج النيون',
      setup: 'رفيق: «صوّرت رسمي للبرج عشان أنشره. لاحظت إن عنوان البيت باين على ظرف جنب الرسمة. أعمل إيه؟»',
      options: [
        rethink('صغّر الصورة شوية وابعتها', 'التصغير مش ضمان إن العنوان اختفى. شيل الظرف من الكادر.'),
        rethink('انشرها واطلب من الناس ما يكبّروهاش', 'بعد النشر مش هتتحكم في اللي يشوف الصورة أو يحفظها.'),
        safe('شيل الظرف وصوّر الرسمة تاني وراجع الصورة', 'بالظبط! كده تقدر تفرّح أصحابك بالرسمة من غير ما تشارك عنوانك.'),
      ],
    },
  ],
  en: [
    {
      id: 'broadcast', title: 'News on the class channel',
      setup: 'Rafiq: “Someone says tomorrow’s trip is cancelled, but the school hasn’t announced it. Should I tell the whole class?”',
      options: [
        rethink('Send it and say it might be true', 'Even with a “maybe”, someone might change their plans. Wait for the school to confirm.'),
        safe('Wait and check with the school first', 'Exactly. Look for a school announcement or ask your teacher the usual way before passing it on.'),
        rethink('Believe it if lots of people shared it', 'Everyone might be passing on the same message. Lots of shares are not confirmation.'),
      ],
    },
    {
      id: 'invite', title: 'A ticket to the team',
      setup: 'Rafiq: “I have an invite code for our private team. Our teammate Layla needs it to join. How should I send it?”',
      options: [
        safe('Check it’s Layla’s account and send it privately', 'Right. The invite opens the team door, so send it only to the person it is meant for.'),
        rethink('Post it in the comments, then delete it', 'Someone could copy it before you delete it. Send it just to Layla.'),
        rethink('Put it in a picture all players can see', 'A picture does not make the code private. Anyone who sees it could use it.'),
      ],
    },
    {
      id: 'poster', title: 'A poster of Neon Tower',
      setup: 'Rafiq: “I took a photo of my tower drawing to share. An envelope next to it shows my home address. What should I do?”',
      options: [
        rethink('Shrink the photo a little and send it', 'Making a photo smaller does not guarantee the address is hidden. Move the envelope out of the shot.'),
        rethink('Post it and ask people not to zoom in', 'Once it is posted, you cannot control who looks closely or saves it.'),
        safe('Move the envelope, take a new photo and check it', 'Exactly! Now friends can enjoy the drawing without seeing your home address.'),
      ],
    },
  ],
}
