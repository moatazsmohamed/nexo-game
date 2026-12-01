import type { DistrictStop, DistrictProgress, DistrictAction } from '../game/district'
import type { ThemeId } from '../engine/save'

type CoreStop = Extract<DistrictStop, 'notice' | 'timetable' | 'conductor' | 'sign' | 'workshop' | 'library' | 'crossing'>
type DistrictViewOptions = {
  stop: DistrictStop
  theme: ThemeId
  locale: 'ar' | 'en'
  state: DistrictProgress
  apply: (action: DistrictAction) => DistrictProgress
  exit: () => void
  narrate?: (text: string, force?: boolean) => void
}

const CLUE_BITS = { notice: 1, timetable: 2, conductor: 4 } as const
const SUN = '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="9"/><path d="M24 3v7m0 28v7M3 24h7m28 0h7M9 9l5 5m20 20 5 5M9 39l5-5m20-20 5-5"/></svg>'

/** Local drafts never enter the save. Only deliberate, validated actions reach apply. */
export function mountDistrictView(host: HTMLElement, opts: DistrictViewOptions): () => void {
  // The parent dispatches the other street activities to mountStreetView.
  const coreStop = opts.stop as CoreStop
  const t = (en: string, ar: string) => opts.locale === 'ar' ? ar : en
  const names: Partial<Record<DistrictStop, string>> & Record<CoreStop, string> = {
    notice: t('The two announcements', 'الإعلانين'), timetable: t('The official timetable', 'جدول الترام الرسمي'),
    conductor: t('The uniformed station master', 'ناظر المحطة بالزي الرسمي'), sign: t('The tram sign', 'يافطة الترام'),
    workshop: t('Farida’s safety workshop', 'ورشة الأمان مع فريدة'), library: t('Rafeeq’s picture library', 'مكتبة الحكايات مع رفيق'),
    crossing: t('The neighbourhood crossing', 'مَعبر الحارة'),
  }
  const intro: Record<CoreStop, string> = {
    notice: t('Two posters disagree. Inspect them here, Younes helps compare them; then visit the timetable and station master in the square.', 'إعلانين بيقولوا كلام مختلف. افحصهم هنا، يونس بيساعدك تقارنهم؛ وبعدين روح للجدول وناظر المحطة في الساحة.'),
    timetable: t('Check the day, time and the source — not just the biggest letters.', 'راجع اليوم والميعاد والمصدر، مش بس الخط الكبير.'),
    conductor: t('Ask the station master what the sun seal means before changing the sign.', 'اسأل ناظر المحطة ختم الشمس معناه إيه قبل ما تغيّر اليافطة.'),
    sign: t('Use your three clues. Turn the sign to a platform, then install it for the waiting passengers.', 'استخدم التلات أدلة. وجّه اليافطة لرصيف، وبعدين ركّبها للركّاب المستنيين.'),
    workshop: t('Build Farida’s safety circuit: a privacy gate, then a trusted-help wire. Test the assembled circuit.', 'ركّب دايرة الأمان مع فريدة: بوابة خصوصية، وبعدين سلك مساعدة موثوقة. جرّب الدايرة بعد التركيب.'),
    library: t('Enter the illustrated scene. Give the story two caring pages: private comfort first, then a trusted adult.', 'ادخل مشهد الحكاية المصوّر. رتّب صفحتين للمساعدة: مواساة على انفراد الأول، وبعدين شخص كبير موثوق.'),
    crossing: opts.theme === 'paper' ? t('Unfold both paper panels. Align each path so the two banks meet, then lay the crossing.', 'افرد لوحتين الورق. ظبّط مسار كل لوحة عشان الضفتين يتوصلوا، وبعدين حط المَعبر.') : opts.theme === 'neon' ? t('Turn two junctions to connect power to the crosswalk. Then test the route; a broken wire stays dark.', 'لفّ الوصلتين عشان توصل الطاقة لخطوط المَعبر. بعدين جرّب المسار؛ السلك المقطوع مش هينوّر.') : t('Build a path through the story: wait at the kerb, then look both ways. Walk only when the page-path is ready.', 'ابني طريق جوّه الحكاية: استنّى عند الرصيف، وبعدين بصّ الناحيتين. امشي لما صفحات الطريق تبقى جاهزة.'),
  }
  const root = document.createElement('section')
  root.className = 'district-view'
  root.dataset.theme = opts.theme
  root.dataset.districtStop = opts.stop
  root.dir = opts.locale === 'ar' ? 'rtl' : 'ltr'
  root.lang = opts.locale
  const card = host.closest<HTMLElement>('.dialog-card')
  const previousKind = card?.getAttribute('data-kind')
  card?.setAttribute('data-kind', 'district')
  let state = { ...opts.state }
  let disposed = false
  let exited = false
  let feedback = intro[coreStop]
  let feedbackKind = 'waiting'
  let platform: 1 | 2 = 1
  let workshop: string[] = []
  let entered = false
  let pages: string[] = []
  const unfolded = [false, false]
  const aligned = [false, false]
  const junctions = [0, 0]
  let steps: string[] = []

  const button = (attrs: string, label: string, key: string, pressed?: boolean) => `<button type="button" data-nav data-control="${key}" ${attrs}${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}>${label}</button>`
  const done = () => opts.stop === 'sign' ? state.tram : opts.stop === 'workshop' ? state.workshop : opts.stop === 'library' ? state.library : opts.stop === 'crossing' ? state.crossing : false
  const number = (n: number) => opts.locale === 'ar' ? ['٠', '١', '٢', '٣', '٤'][n] : String(n)
  const platformText = (n: number) => t(`Platform ${n}`, `رصيف ${number(n)}`)
  const chips = () => `<ul class="district-clues" aria-label="${t('Collected clues', 'الأدلة اللي جمعتها')}">${(['notice', 'timetable', 'conductor'] as const).map((stop, i) => `<li data-clue="${stop}" data-collected="${!!(state.clues & CLUE_BITS[stop])}"><span aria-hidden="true">${state.clues & CLUE_BITS[stop] ? '✓' : number(i + 1)}</span>${names[stop]}</li>`).join('')}</ul>`
  const poster = (official: boolean) => `<article class="district-poster ${official ? 'district-official' : ''}" data-announcement="${official ? 'official' : 'unsealed'}"><small>${official ? t('Official tram office', 'مكتب الترام الرسمي') : t('Unsigned street poster', 'إعلان شارع من غير توقيع')}</small><h3>${t('Tram to the art fair', 'ترام معرض الرسم')}</h3><p>${t('Today · 4 pm', 'النهارده · ٤ العصر')}</p><strong>${platformText(official ? 2 : 1)}</strong><span class="district-seal">${official ? SUN : '<span aria-hidden="true">?</span>'}${official ? t('Sun seal · verified source', 'ختم الشمس · مصدر موثوق') : t('No seal · source unknown', 'مفيش ختم · المصدر مش معروف')}</span></article>`
  const slot = (index: number, text: string, filled: boolean) => `<div class="district-slot" data-filled="${filled}"><small>${number(index)}</small><b>${text}</b><span aria-hidden="true">${filled ? '✓' : '·'}</span></div>`
  const completeBoard = () => `<div class="district-result" data-district-complete="${opts.stop}"><span aria-hidden="true">✓</span><h3 tabindex="-1" data-complete-title>${t('A kinder, connected neighbourhood', 'حارة متوصّلة وأحنّ')}</h3><p>${opts.stop === 'sign' ? t('Platform 2 is installed. The waiting passengers can now board the correct tram in the square.', 'يافطة رصيف ٢ اتركّبت. الركّاب المستنيين يقدروا يركبوا الترام الصح في الساحة.') : opts.stop === 'workshop' ? t('Privacy gate closed; trusted help connected. Farida’s circuit protects the pretend message.', 'بوابة الخصوصية اتقفلت؛ المساعدة الموثوقة اتوصلت. دايرة فريدة بتحمي الرسالة الخيالية.') : opts.stop === 'library' ? t('Two pages bound: private comfort → trusted adult. Rafeeq’s story ends with support, not more copies of harm.', 'صفحتين اتجمعوا: مواساة على انفراد ← شخص كبير موثوق. حكاية رفيق بتنتهي بمساعدة، مش بنشر الأذى.') : t('The two sides meet. The neighbourhood crossing is ready in the square.', 'الناحيتين اتوصلوا. مَعبر الحارة جاهز في الساحة.')}</p><div class="district-outcome-art" aria-hidden="true">${opts.stop === 'sign' ? '٢ ━━━ ▣' : opts.stop === 'workshop' ? '▣ ━ ◈ ━ ✓' : opts.stop === 'library' ? '▤ ━ ▤' : '┃ ▰ ▰ ▰ ┃'}</div></div>`

  function body(): string {
    if (done()) return completeBoard()
    if (opts.stop === 'notice') return `<div class="district-posters">${poster(false)}${poster(true)}</div>${button('data-inspect="notice"', t('Inspect both announcements', 'افحص الإعلانين'), 'inspect-notice')}${chips()}`
    if (opts.stop === 'timetable') return `<article class="district-timetable">${SUN}<h3>${t('Official art-fair service', 'رحلة معرض الرسم الرسمية')}</h3><dl><div><dt>${t('Day', 'اليوم')}</dt><dd>${t('Today', 'النهارده')}</dd></div><div><dt>${t('Departure', 'المعاد')}</dt><dd>${t('4 pm', '٤ العصر')}</dd></div><div><dt>${t('Platform', 'الرصيف')}</dt><dd>${number(2)}</dd></div></dl><p>${t('Issued by the tram office · sun seal', 'صادر من مكتب الترام · ختم الشمس')}</p></article>${button('data-inspect="timetable"', t('Read and check the timetable', 'اقرا وراجع الجدول'), 'inspect-timetable')}${chips()}`
    if (opts.stop === 'conductor') return `<article class="district-dialogue"><span class="district-character" aria-hidden="true">${t('S', 'ن')}</span><h3>${t('The station master says', 'ناظر المحطة بيقول')}</h3><blockquote>${t('“Both posters say today at 4 pm. The sun seal belongs to the tram office. Its timetable says platform 2. The unsealed platform-1 poster has an unknown source.”', '«الإعلانين بيقولوا النهارده ٤ العصر. ختم الشمس بتاع مكتب الترام، وجدوله بيقول رصيف ٢. إعلان رصيف ١ من غير ختم ومصدره مش معروف.»')}</blockquote></article>${button('data-inspect="conductor"', t('Ask the station master about the seal', 'اسأل ناظر المحطة عن الختم'), 'inspect-conductor')}${chips()}`
    if (opts.stop === 'sign') return `${chips()}<div class="district-sign-board" data-sign-preview="${platform}"><span>${t('ART FAIR · 4 PM', 'معرض الرسم · ٤ العصر')}</span><strong>${platformText(platform)} <i aria-hidden="true">${platform === 1 ? '←' : '→'}</i></strong><small>${t('Preview only — not installed', 'معاينة بس — لسه متركّبتش')}</small></div><fieldset><legend>${t('Turn the sign toward…', 'وجّه اليافطة ناحية…')}</legend><div class="district-controls">${([1, 2] as const).map(n => button(`data-platform="${n}"`, platformText(n), `platform-${n}`, n === platform)).join('')}</div></fieldset>${button('data-install', t('Install the sign', 'ركّب اليافطة'), 'install')}`
    if (opts.stop === 'workshop') return `<div class="district-circuit" data-workshop-stage="${workshop.length}" aria-label="${t('Safety circuit assembly', 'تركيب دايرة الأمان')}"><span class="district-source">${t('Message', 'رسالة')}</span>${slot(1, workshop[0] ? t('Privacy gate', 'بوابة خصوصية') : t('Empty gate socket', 'مكان البوابة فاضي'), !!workshop[0])}${slot(2, workshop[1] ? t('Trusted help', 'مساعدة موثوقة') : t('Empty help socket', 'مكان المساعدة فاضي'), !!workshop[1])}<span class="district-lamp" data-lit="${workshop.length === 2}">${t('Safe output', 'مخرج آمن')}</span></div><fieldset><legend>${workshop.length === 0 ? t('Socket 1: fit a gate that keeps the message private', 'مكان ١: ركّب بوابة تحافظ على خصوصية الرسالة') : workshop.length === 1 ? t('Socket 2: connect a wire for help', 'مكان ٢: وصّل سلك للمساعدة') : t('Assembly ready — test before saving', 'التركيب جاهز — جرّب قبل الحفظ')}</legend><div class="district-controls">${workshop.length === 0 ? button('data-workshop-part="privacy"', t('Fit a privacy gate', 'ركّب بوابة خصوصية'), 'part-privacy') + button('data-workshop-part="public"', t('Fit a public broadcast gate', 'ركّب بوابة نشر عام'), 'part-public') : workshop.length === 1 ? button('data-workshop-part="adult"', t('Wire to a trusted adult', 'وصّل لشخص كبير موثوق'), 'part-adult') + button('data-workshop-part="forward"', t('Wire to a forwarding loop', 'وصّل لدايرة إعادة نشر'), 'part-forward') : ''}</div></fieldset>${button('data-workshop-test data-finish="workshop"', t('Test the safety circuit', 'جرّب دايرة الأمان'), 'workshop-test')}${button('data-draft-reset', t('Clear the workbench', 'فضّي طاولة التركيب'), 'reset')}`
    if (opts.stop === 'library') {
      const scene = `<div class="district-book-scene" data-library-scene="${opts.theme}" aria-label="${t('Illustration: a friend alone beside a closed picture book', 'صورة: صاحب قاعد لوحده جنب كتاب مصوّر مقفول')}"><span class="district-scene-window" aria-hidden="true">▥</span><span class="district-scene-book" aria-hidden="true">▤</span><p>${t('A friend is upset: a hurtful pretend picture is being shared.', 'صاحبك زعلان: صورة خيالية مؤذية بتتشارك.')}</p></div>`
      if (!entered) return `${scene}${button('data-library-enter', t('Enter the picture-book scene', 'ادخل مشهد الكتاب المصوّر'), 'library-enter')}`
      return `${scene}<div class="district-page-spread" data-library-stage="${pages.length}">${slot(1, pages[0] ? t('Comfort privately', 'واسيه على انفراد') : t('First page', 'أول صفحة'), !!pages[0])}${slot(2, pages[1] ? t('Trusted adult', 'شخص كبير موثوق') : t('Second page', 'تاني صفحة'), !!pages[1])}</div><fieldset><legend>${pages.length === 0 ? t('Place the first caring page', 'حط أول صفحة للمساعدة') : pages.length === 1 ? t('Place the next page: get support', 'حط الصفحة اللي بعدها: اطلب مساعدة') : t('Two pages ready to bind', 'صفحتين جاهزين للتجميع')}</legend><div class="district-controls">${pages.length < 2 ? button('data-page="comfort"', t('Comfort your friend privately', 'واسي صاحبك على انفراد'), 'page-comfort') + button('data-page="adult"', t('Ask a trusted adult for help', 'اطلب مساعدة شخص كبير موثوق'), 'page-adult') + button('data-page="forward"', t('Forward the hurtful picture', 'عيد نشر الصورة المؤذية'), 'page-forward') : ''}</div></fieldset>${button('data-library-bind data-finish="library"', t('Bind the two caring pages', 'جمّع صفحتين المساعدة'), 'library-bind')}${button('data-draft-reset', t('Rearrange the pages', 'رتّب الصفحات من الأول'), 'reset')}`
    }
    if (opts.theme === 'paper') return `<div class="district-paper-path" data-crossing-board="paper">${[0, 1].map(i => `<article class="district-paper-panel" data-crossing-panel="${i + 1}" data-unfolded="${unfolded[i]}" data-aligned="${aligned[i]}"><h3>${t(`Panel ${i + 1}`, `لوحة ${number(i + 1)}`)}</h3><div class="district-paper-fold" aria-hidden="true"><span>${unfolded[i] ? (aligned[i] ? '━━' : '┃') : '▱'}</span></div>${button(`data-paper-unfold="${i + 1}"`, unfolded[i] ? t('Fold panel', 'اطوي اللوحة') : t('Unfold panel', 'افرد اللوحة'), `unfold-${i + 1}`, unfolded[i])}${button(`data-paper-align="${i + 1}"`, t('Rotate path into alignment', 'لفّ المسار وظبّطه'), `align-${i + 1}`, aligned[i])}</article>`).join('')}</div>${button('data-crossing-test data-finish="crossing"', t('Lay the paper crossing', 'حط مَعبر الورق'), 'crossing-test')}`
    if (opts.theme === 'neon') return `<div class="district-neon-route" data-crossing-board="neon" dir="ltr"><span class="district-source">${t('POWER', 'طاقة')}</span>${[0, 1].map(i => `<div class="district-junction" data-route-connected="${junctions[i] === (i === 0 ? 1 : 3)}"><span class="district-wire" aria-hidden="true" style="--turn:${junctions[i] * 90}deg">${i === 0 ? '└' : '┐'}</span>${button(`data-junction="${i + 1}"`, t(`Turn junction ${i + 1}`, `لفّ وصلة ${number(i + 1)}`), `junction-${i + 1}`)}<small>${t('Quarter-turn', 'ربع لفة')} · ${number(junctions[i])}</small></div>`).join('')}<span class="district-lamp" data-lit="${junctions[0] === 1 && junctions[1] === 3}">${t('Crosswalk', 'المَعبر')}</span></div><p>${t('Match both elbows to the horizontal guide: junction 1 needs one turn, junction 2 needs three.', 'طابق الوصلتين مع دليل المسار الأفقي: وصلة ١ محتاجة لفة، ووصلة ٢ محتاجة تلات لفات.')}</p>${button('data-crossing-test data-finish="crossing"', t('Power the crosswalk', 'نوّر المَعبر'), 'crossing-test')}`
    return `<div class="district-stepping-pages" data-crossing-board="story" data-crossing-stage="${steps.length}"><span>${t('Kerb', 'الرصيف')}</span>${slot(1, steps[0] ? t('Wait', 'استنّى') : t('A pause in the story', 'وقفة في الحكاية'), !!steps[0])}${slot(2, steps[1] ? t('Look both ways', 'بصّ الناحيتين') : t('A careful next step', 'خطوة بحرص'), !!steps[1])}<span>${t('Other side', 'الناحية التانية')}</span></div><fieldset><legend>${steps.length === 0 ? t('Lay the first stepping page', 'حط أول صفحة للطريق') : steps.length === 1 ? t('Lay the second stepping page', 'حط تاني صفحة للطريق') : t('The story path is connected', 'طريق الحكاية اتوصل')}</legend><div class="district-controls">${steps.length < 2 ? button('data-crossing-page="wait"', t('Wait at the kerb', 'استنّى عند الرصيف'), 'step-wait') + button('data-crossing-page="look"', t('Look both ways; wait until clear', 'بصّ الناحيتين؛ استنّى لحد ما الطريق يفضى'), 'step-look') + button('data-crossing-page="rush"', t('Rush across without looking', 'اجري من غير ما تبصّ'), 'step-rush') : ''}</div></fieldset>${button('data-crossing-test data-finish="crossing"', t('Walk the stepping-page path', 'امشي على طريق الصفحات'), 'crossing-test')}`
  }

  root.innerHTML = `<header class="district-header"><small>${t('Our Egyptian neighbourhood · make-believe play', 'حارتنا المصرية · لعب خيالي')}</small><div class="district-heading-row"><h2 id="dialog-title" tabindex="-1">${names[coreStop]}</h2>${button('data-district-exit', t('Back to the square', 'ارجع للساحة'), 'exit')}</div><p>${intro[coreStop]}</p>${opts.narrate ? button('data-district-read', t('Read this scene aloud', 'اسمع المشهد بصوت عالي'), 'read') : ''}</header><div class="district-content" data-district-task="${opts.stop}"></div><div class="district-status" data-district-status role="status" aria-live="polite" aria-atomic="true"></div><footer class="district-footer"><small>${t('All messages and people in this activity are fictional. No message is sent. You can leave and return; unfinished drafts reset.', 'كل الرسائل والشخصيات هنا خيالية. مفيش رسالة بتتبعت. تقدر تخرج وترجع؛ التركيب اللي لسه مخلصش بيبدأ من الأول.')}</small></footer>`
  host.replaceChildren(root)
  const content = root.querySelector<HTMLElement>('.district-content')!
  const status = root.querySelector<HTMLElement>('[data-district-status]')!
  function reveal(target: HTMLElement): void {
    const scroller = card ?? host
    const frame = scroller.getBoundingClientRect(), item = target.getBoundingClientRect()
    if (item.bottom > frame.bottom - 12) scroller.scrollTop += item.bottom - frame.bottom + 12
    else if (item.top < frame.top + 12) scroller.scrollTop -= frame.top - item.top + 12
  }
  function redraw(focusKey?: string): void {
    const scroll = (card ?? host).scrollTop
    content.innerHTML = body()
    root.dataset.complete = String(done())
    status.dataset.state = done() ? 'complete' : feedbackKind
    status.textContent = feedback
    ;(card ?? host).scrollTop = scroll
    if (focusKey) {
      const target = root.querySelector<HTMLElement>(`[data-control="${focusKey}"]`) ?? root.querySelector<HTMLElement>('[data-complete-title]') ?? content.querySelector<HTMLElement>('button')
      target?.focus({ preventScroll: true })
      if (target) reveal(target)
    }
  }
  function say(text: string, kind = 'waiting'): void {
    feedback = text
    feedbackKind = kind
    status.dataset.state = kind
    status.textContent = text
    opts.narrate?.(text)
  }
  function save(action: DistrictAction): void { state = { ...opts.apply(action) } }
  function finish(place: 'workshop' | 'library' | 'crossing', ready: boolean): void {
    if (!ready) { say(t('The path is not connected yet. Fill both stages correctly, then try again.', 'المسار لسه مش متوصّل. كمّل المرحلتين صح وبعدين جرّب تاني.'), 'retry'); return }
    save({ type: 'finish', place })
    say(done() ? t('Connected! Your neighbourhood has changed. You can return to the square to see it.', 'اتوصّل! الحارة اتغيّرت. ارجع للساحة وشوف النتيجة.') : t('Not saved yet. Try again when the neighbourhood is ready.', 'لسه متحفظش. جرّب تاني لما الحارة تبقى جاهزة.'), done() ? 'complete' : 'retry')
  }
  function onClick(event: MouseEvent): void {
    if (disposed || exited || !(event.target instanceof Element)) return
    const control = event.target.closest<HTMLButtonElement>('button[data-nav]')
    if (!control || !root.contains(control) || control.disabled) return
    event.stopPropagation()
    const d = control.dataset
    if ('districtExit' in d) { exited = true; opts.exit(); return }
    if ('districtRead' in d) { opts.narrate?.(`${names[opts.stop]}. ${content.innerText}. ${feedback}`, true); return }
    if (done()) return
    if (d.inspect && d.inspect === opts.stop && d.inspect in CLUE_BITS) {
      const stop = d.inspect as keyof typeof CLUE_BITS
      save({ type: 'inspect', stop })
      say(t('Clue checked. Both notices are today at 4 pm; the sun-sealed official source says platform 2. Visit the other props in the square.', 'الدليل اتراجع. الإعلانين النهارده ٤ العصر؛ المصدر الرسمي بختم الشمس بيقول رصيف ٢. زور باقي الحاجات في الساحة.'), 'checked')
    } else if (d.platform && opts.stop === 'sign') {
      platform = d.platform === '2' ? 2 : 1
      say(t('Sign turned in preview. Install it only after checking all three clues.', 'اليافطة اتوجّهت في المعاينة. ركّبها بعد ما تراجع التلات أدلة.'))
    } else if ('install' in d && opts.stop === 'sign') {
      if ((state.clues & 7) !== 7) say(t('First visit and intentionally inspect both announcements, the timetable and the station master. The clue strip shows what is missing.', 'الأول زور وافحص الإعلانين والجدول واسأل ناظر المحطة. شريط الأدلة بيورّيك إيه الناقص.'), 'retry')
      else if (platform !== 2) say(t('Platform 1 comes from the unsealed poster. The official sun-sealed timetable and station master agree on platform 2. Turn the sign and retry.', 'رصيف ١ جاي من الإعلان اللي من غير ختم. الجدول الرسمي بختم الشمس وناظر المحطة متفقين على رصيف ٢. لفّ اليافطة وجرّب تاني.'), 'retry')
      else { save({ type: 'repair', platform: 2 }); say(state.tram ? t('Installed! Passengers can board the correct tram.', 'اتركّبت! الركّاب يقدروا يركبوا الترام الصح.') : t('The sign is not installed yet. Please retry.', 'اليافطة لسه متركّبتش. جرّب تاني.'), state.tram ? 'complete' : 'retry') }
    } else if (d.workshopPart && opts.stop === 'workshop') {
      const expected = workshop.length === 0 ? 'privacy' : 'adult'
      if (workshop.length < 2 && d.workshopPart === expected) { workshop.push(expected); say(t('Part fitted. The board shows your next socket.', 'القطعة اتركّبت. اللوحة بتورّيك مكان القطعة اللي بعدها.'), 'checked') }
      else say(t('That wire exposes or forwards the message. Keep it private, then connect to a trusted adult. Try another part.', 'السلك ده بيكشف الرسالة أو بيعيد نشرها. حافظ على الخصوصية، وبعدين وصّل لشخص كبير موثوق. جرّب قطعة تانية.'), 'retry')
    } else if ('workshopTest' in d && opts.stop === 'workshop') finish('workshop', workshop.length === 2)
    else if ('libraryEnter' in d && opts.stop === 'library') { entered = true; say(t('You are inside the story. Place private comfort on page 1.', 'إنت جوّه الحكاية. حط المواساة على انفراد في صفحة ١.')) }
    else if (d.page && opts.stop === 'library' && entered) {
      const expected = pages.length === 0 ? 'comfort' : 'adult'
      if (pages.length < 2 && d.page === expected) { pages.push(expected); say(t('Page placed. Follow comfort with trusted help; never forward the harm.', 'الصفحة اتحطّت. بعد المواساة اطلب مساعدة موثوقة؛ متعيدش نشر الأذى.'), 'checked') }
      else say(d.page === 'forward' ? t('Forwarding repeats the harm. Keep the picture out of your story and ask a trusted adult for help.', 'إعادة النشر بتكرر الأذى. سيب الصورة برّه حكايتك واطلب مساعدة شخص كبير موثوق.') : t('Begin with private comfort, then involve a trusted adult. You can retry this page.', 'ابدأ بالمواساة على انفراد، وبعدها اطلب مساعدة شخص كبير موثوق. تقدر تجرّب الصفحة تاني.'), 'retry')
    } else if ('libraryBind' in d && opts.stop === 'library') finish('library', entered && pages.length === 2)
    else if (d.paperUnfold && opts.stop === 'crossing' && opts.theme === 'paper') { const i = Number(d.paperUnfold) - 1; if (i !== 0 && i !== 1) return; unfolded[i] = !unfolded[i]; aligned[i] = false; say(t('Paper changed. Unfold both panels, then rotate their paths to meet.', 'الورق اتغيّر. افرد اللوحتين، وبعدين لفّ المسارين عشان يتقابلوا.')) }
    else if (d.paperAlign && opts.stop === 'crossing' && opts.theme === 'paper') { const i = Number(d.paperAlign) - 1; if (i !== 0 && i !== 1) return; if (!unfolded[i]) say(t('Unfold this panel before aligning the path.', 'افرد اللوحة دي قبل ما تظبّط المسار.'), 'retry'); else { aligned[i] = !aligned[i]; say(aligned[i] ? t('This path now meets the centre seam.', 'المسار ده وصل لوصلة النص.' ) : t('This path is turned away. Rotate again to reconnect.', 'المسار ده اتلفّ بعيد. لفّه تاني عشان يتوصّل.' )) } }
    else if (d.junction && opts.stop === 'crossing' && opts.theme === 'neon') { const i = Number(d.junction) - 1; if (i !== 0 && i !== 1) return; junctions[i] = (junctions[i] + 1) % 4; say(junctions[0] === 1 && junctions[1] === 3 ? t('Both junctions connected. Power the crosswalk to finish.', 'الوصلتين اتوصلوا. نوّر المَعبر عشان تكمّل.') : t('Junction turned. Match both wires to the horizontal guide.', 'الوصلة اتلفّت. طابق السلكين مع دليل المسار الأفقي.')) }
    else if (d.crossingPage && opts.stop === 'crossing' && opts.theme === 'story') {
      const expected = steps.length === 0 ? 'wait' : 'look'
      if (steps.length < 2 && d.crossingPage === expected) { steps.push(expected); say(t('Stepping page placed. The story path grows across the gap.', 'صفحة الطريق اتحطّت. طريق الحكاية بيكمّل فوق الفجوة.'), 'checked') }
      else say(t('This page does not bridge the gap safely. Wait at the kerb first, then look both ways until clear.', 'الصفحة دي مش بتعدّي الفجوة بأمان. استنّى عند الرصيف الأول، وبعدين بصّ الناحيتين لحد ما الطريق يفضى.'), 'retry')
    } else if ('crossingTest' in d && opts.stop === 'crossing') finish('crossing', opts.theme === 'paper' ? unfolded.every(Boolean) && aligned.every(Boolean) : opts.theme === 'neon' ? junctions[0] === 1 && junctions[1] === 3 : steps.length === 2)
    else if ('draftReset' in d) { workshop = []; pages = []; say(t('Draft cleared. Nothing unfinished was saved.', 'التركيب اتفضّى. مفيش حاجة ناقصة اتحفظت.')) }
    else return
    redraw(control.dataset.control)
  }
  function onFocus(event: FocusEvent): void { if (!disposed && event.target instanceof HTMLElement) reveal(event.target) }
  function onKey(event: KeyboardEvent): void {
    if (disposed || exited) return
    // Keep the game's movement / interaction keys from reaching the canvas while in this panel.
    event.stopPropagation()
    if (event.key === 'Escape') { event.preventDefault(); exited = true; opts.exit() }
  }
  root.addEventListener('click', onClick)
  root.addEventListener('focusin', onFocus)
  root.addEventListener('keydown', onKey)
  root.addEventListener('keyup', onKeyUp)
  function onKeyUp(event: KeyboardEvent): void { event.stopPropagation() }
  redraw()
  root.querySelector<HTMLElement>('#dialog-title')?.focus({ preventScroll: true })
  opts.narrate?.(`${names[coreStop]}. ${intro[coreStop]}`)
  return () => {
    if (disposed) return
    disposed = true
    root.removeEventListener('click', onClick)
    root.removeEventListener('focusin', onFocus)
    root.removeEventListener('keydown', onKey)
    root.removeEventListener('keyup', onKeyUp)
    root.remove()
    if (card?.getAttribute('data-kind') === 'district') {
      if (previousKind === null || previousKind === undefined) card.removeAttribute('data-kind')
      else card.setAttribute('data-kind', previousKind)
    }
  }
}
