import type { Locale } from '../engine/save'

export type Verdict = 'confirmed' | 'unverified'
export type Evidence = { id: string; source: string; detail: string }
export type DeskCase = {
  id: string
  title: string
  claim: string
  sources: readonly Evidence[]
  verdict: Verdict
  why: string
  retry: string
}

/** Fictional, local-only clues. Opening a source reveals its full text, not a link. */
export const DESK_CASES: Record<Locale, readonly DeskCase[]> = {
  en: [
    {
      id: 'library',
      title: 'Neon library: a different room',
      claim: 'Today’s Neon library story hour has moved from the courtyard to the reading room.',
      sources: [
        {
          id: 'a',
          source: 'Official notice · posted today',
          detail: 'NEON LIBRARY — TODAY’S UPDATE\nStory hour will be in the reading room, not the courtyard. The start time is still 5 pm.',
        },
        {
          id: 'b',
          source: 'Volunteer’s on-site notebook · today',
          detail: 'I went to the library today and saw the story-hour chairs and books being set up in the reading room. I asked the host where to join; they told me, “Here in the reading room, at 5.” This is what I saw and heard myself, not a forwarded notice.',
        },
        {
          id: 'c',
          source: 'Old flyer · printed yesterday',
          detail: 'STORY HOUR AT NEON LIBRARY\nTomorrow, 5 pm — meet in the courtyard!\nPrinted yesterday, before today’s room change.',
        },
      ],
      verdict: 'confirmed',
      why: 'The notice posted today announces the reading room, and a separate on-site observation confirms the setup and the host’s directions there. Yesterday’s courtyard flyer is older than the change.',
      retry: 'Compare the dates and the room: today’s notice plus the volunteer’s own visit support the move. The courtyard flyer was printed yesterday; it does not describe today’s updated plan.',
    },
    {
      id: 'parade',
      title: 'Light parade: the square or the garden?',
      claim: 'Today’s light parade has moved from the square to the garden.',
      sources: [
        {
          id: 'a',
          source: 'Copied chat message',
          detail: '“New plan! The light parade is in the garden today, not the square.”\nCopy note: this came from one unnamed message. No one here knows who first wrote it.',
        },
        {
          id: 'b',
          source: 'Voice note · transcript',
          detail: '“Hey, I heard the light parade is in the garden today!”\nAsked where that came from, the speaker says: “I just read the same unnamed message copied in that chat. I haven’t checked with the organisers or visited the site.”',
        },
        {
          id: 'c',
          source: 'Official event diary · updated today',
          detail: 'LIGHT PARADE — TODAY’S ENTRY\nThe listed plan is the square. No revised plan has been confirmed. We are still checking the reported change to the garden.',
        },
      ],
      verdict: 'unverified',
      why: 'The chat and voice note look different but both trace back to the same unnamed message, not two independent observations. Today’s official diary says no revised plan has been confirmed. The move is unverified, not proven false.',
      retry: 'Trace where each message came from: the voice note repeats the chat’s unnamed origin. The current diary has not confirmed a revised plan. That leaves the garden claim unverified; it does not prove it false.',
    },
  ],
  ar: [
    {
      id: 'library',
      title: 'مكتبة نيون: قاعة بدل الساحة',
      claim: 'ساعة الحكايات في مكتبة نيون النهارده اتنقلت من الساحة لقاعة القراءة.',
      sources: [
        {
          id: 'a',
          source: 'إعلان رسمي · نازل النهارده',
          detail: 'مكتبة نيون — تحديث النهارده\nساعة الحكايات هتكون في قاعة القراءة، مش في الساحة. المعاد لسه الساعة ٥ مساءً.',
        },
        {
          id: 'b',
          source: 'دفتر متطوّع من المكان · النهارده',
          detail: 'رحت المكتبة النهارده وشفت كراسي وكتب ساعة الحكايات بيتجهّزوا في قاعة القراءة. سألت مقدّم الحكايات نروح فين، فقال: «هنا في قاعة القراءة، الساعة ٥». ده اللي شفته وسمعته بنفسي، مش إعلان اتبعت لي.',
        },
        {
          id: 'c',
          source: 'ورقة إعلان قديمة · مطبوعة امبارح',
          detail: 'ساعة الحكايات في مكتبة نيون\nبكرة الساعة ٥ مساءً — نتقابل في الساحة!\nالورقة اتطبعت امبارح، قبل تغيير القاعة النهارده.',
        },
      ],
      verdict: 'confirmed',
      why: 'إعلان النهارده بيقول قاعة القراءة، ومشاهدة منفصلة من المكان بتأكد التجهيزات وكلام مقدّم الحكايات عن القاعة. ورقة الساحة اتطبعت امبارح، قبل التغيير.',
      retry: 'قارن التاريخ والمكان: إعلان النهارده وزيارة المتطوّع بنفسه بيدعموا النقل. ورقة الساحة مطبوعة امبارح، ومش بتوصف الخطة بعد تحديث النهارده.',
    },
    {
      id: 'parade',
      title: 'موكب الأنوار: في الميدان ولا الحديقة؟',
      claim: 'موكب الأنوار النهارده اتنقل من الميدان للحديقة.',
      sources: [
        {
          id: 'a',
          source: 'رسالة منسوخة من شات',
          detail: '«الخطة اتغيّرت! موكب الأنوار النهارده في الحديقة، مش الميدان».\nملاحظة النسخ: الكلام جاي من رسالة واحدة من غير اسم. محدش هنا عارف مين كتبها الأول.',
        },
        {
          id: 'b',
          source: 'رسالة صوتية · الكلام مكتوب',
          detail: '«يا جماعة، سمعت إن موكب الأنوار في الحديقة النهارده!»\nولما سألنا صاحب الصوت عرف منين، قال: «قريت نفس الرسالة اللي من غير اسم والمنسوخة في الشات. ما سألتش المنظّمين ولا رحت المكان».',
        },
        {
          id: 'c',
          source: 'دفتر الفعالية الرسمي · متحدّث النهارده',
          detail: 'موكب الأنوار — ملاحظة النهارده\nالخطة المكتوبة هي الميدان. لسه مفيش خطة معدّلة اتأكدت. لسه بنتحقق من خبر النقل للحديقة.',
        },
      ],
      verdict: 'unverified',
      why: 'الشات والرسالة الصوتية شكلهم مختلف، بس الاتنين راجعين لنفس الرسالة اللي من غير اسم، مش مشاهدتين مستقلتين. دفتر الفعالية الرسمي النهارده بيقول إن لسه مفيش خطة معدّلة اتأكدت. خبر النقل مش مؤكّد، وده مش دليل إنه غلط.',
      retry: 'ارجع لأصل كل رسالة: الصوت بيكرر نفس أصل رسالة الشات اللي من غير اسم. والدفتر الحالي ما أكّدش خطة معدّلة. يبقى خبر الحديقة لسه مش مؤكّد؛ مش معنى كده إنه ثبت إنه غلط.',
    },
  ],
}

/** Unknown IDs and repeated openings cannot substitute for any of the three clues. */
export function assessDeskCase(
  c: DeskCase,
  opened: readonly string[],
  verdict: Verdict,
): 'unread' | 'retry' | 'solved' {
  const required = new Set(c.sources.map(source => source.id))
  const seen = new Set(opened)
  if (required.size !== 3 || [...required].some(id => !seen.has(id))) return 'unread'
  return verdict === c.verdict ? 'solved' : 'retry'
}
