import type { DistrictAction, DistrictProgress, DistrictStop } from '../game/district'
import type { ThemeId } from '../engine/save'

type StreetPlace = 'studio' | 'garden' | 'clinic' | 'club' | 'keyshop'
type Options = {
  stop: DistrictStop
  theme: ThemeId
  locale: 'ar' | 'en'
  state: DistrictProgress
  apply: (action: DistrictAction) => DistrictProgress
  exit: () => void
  narrate?: (text: string, force?: boolean) => void
}
type Token = 'screen' | 'break' | 'sleep'
const PLACES: readonly string[] = ['studio', 'garden', 'clinic', 'club', 'keyshop']
const WORDS = ['moonmango', 'cloudpiano', 'rivercomet', 'velvetplanet', 'silverforest', 'name', 'repeat'] as const
type Word = typeof WORDS[number]
const WORD_LABELS: Record<Word, [string, string]> = {
  moonmango: ['Moonmango', 'مانجوقمر'], cloudpiano: ['Cloudpiano', 'بيانوسحاب'],
  rivercomet: ['Rivercomet', 'مذنبنهر'], velvetplanet: ['Velvetplanet', 'كوكبمخمل'],
  silverforest: ['Silverforest', 'غابةفضة'], name: ['Nour (a name)', 'نور (اسم)'],
  repeat: ['abcabc (repeat)', 'abcabc (تكرار)'],
}
const COPY: Record<StreetPlace, { title: [string, string]; person: [string, string]; goal: [string, string]; success: [string, string] }> = {
  studio: {
    title: ['Photo studio', 'استوديو الصور'], person: ['Salma · neighbourhood artist', 'سلمى · رسامة الحي'],
    goal: ['Salma wants to share the group mural, not a home number or a name. Crop the photo or cover its labels; keep the artwork visible.', 'سلمى عايزة تشارك رسمة المجموعة، مش رقم بيت ولا اسم. قصّ الصورة أو غطّي الملصقات، وسيب الرسمة باينة.'],
    success: ['The mural stays; the name and home number do not. Salma can share this edited pretend photo.', 'الرسمة فضلت، والاسم ورقم البيت اختفوا. سلمى تقدر تشارك الصورة الخيالية بعد التعديل.'],
  },
  garden: {
    title: ['Rest courtyard', 'ساحة الراحة'], person: ['Youssef · courtyard gardener', 'يوسف · بستاني الساحة'],
    goal: ['Youssef has a game, an outdoor pause and sleep to fit into his evening. Select a token, then a time slot. Finish play before a calm break, and leave bedtime for sleep.', 'يوسف عنده لعب، وفسحة برّه، ونوم في مساه. اختار قطعة وبعدين مكانها. خلّص اللعب قبل الفسحة الهادية، وسيب وقت النوم للنوم.'],
    success: ['Play → outdoor pause → sleep. A calm ending fits Youssef’s chosen bedtime. Real families can plan a rhythm that suits them; this is not a health rule.', 'لعب ← فسحة برّه ← نوم. نهاية هادية تناسب ميعاد نوم يوسف. كل أسرة تقدر ترتّب وقت يناسبها؛ دي مش قاعدة صحية.'],
  },
  clinic: {
    title: ['Permissions clinic', 'عيادة الأذونات'], person: ['Mariam · app mechanic', 'مريم · مصلحة التطبيقات'],
    goal: ['Mariam’s pretend flashlight asks for too much. Switch off contacts and location, keep its light function, then test the lamp. These switches never touch a real device.', 'كشاف مريم الخيالي بيطلب أكتر من اللازم. اقفل جهات الاتصال والموقع، وسيب وظيفة النور، وبعدين جرّب اللمبة. الأزرار دي مش بتغيّر أي حاجة في جهاز حقيقي.'],
    success: ['The lamp works without contacts or location. We kept the useful function and removed unrelated permissions.', 'اللمبة شغالة من غير جهات الاتصال ولا الموقع. خلّينا الوظيفة المفيدة وشلنا الأذونات اللي ملهاش لازمة.'],
  },
  club: {
    title: ['Community clubhouse', 'نادي الحي'], person: ['Coach Hala · art club', 'كابتن هالة · نادي الرسم'],
    goal: ['A coach badge and a secret invite are on the desk. Compare the badge with the club noticeboard, put the stranger’s invite with a trusted adult, then open the known group channel.', 'على المكتب شارة مدرّبة ودعوة سرّية. قارن الشارة بلوحة النادي، حط دعوة الغريب مع شخص كبير موثوق، وبعدين افتح قناة المجموعة المعروفة.'],
    success: ['Hala matches the club record; a badge alone was not proof. The secret invite stays with a trusted adult. You chose the known group with adult support.', 'هالة مطابقة لسجل النادي؛ الشارة لوحدها مش دليل. الدعوة السرّية مع شخص كبير موثوق. اخترت المجموعة المعروفة ومعاك دعم من شخص كبير.'],
  },
  keyshop: {
    title: ['Word-key workshop', 'ورشة مفتاح الكلمات'], person: ['Uncle Fawzi · locksmith', 'عم فوزي · صانع المفاتيح'],
    goal: ['Build Fawzi a long PRETEND word-key using three different made-up word tiles. Tap a filled slot to remove it. Do not type, use or share a real password here.', 'اعمل لعم فوزي مفتاح كلمات طويل وخيالي من ٣ قطع كلمات مختلفة. دوس على مكان مليان عشان تشيله. ما تكتبش ولا تستخدم ولا تشارك كلمة سر حقيقية هنا.'],
    success: ['Three different made-up words make a longer pretend phrase, without a name or a repeated pattern. This public game example is never a real password.', '٣ كلمات خيالية مختلفة عملت عبارة أطول، من غير اسم ولا نمط متكرر. المثال العلني في اللعبة مش كلمة سر حقيقية أبدًا.'],
  },
}

/** Local boards only: no browser permissions, account data, storage or network requests. */
export function mountStreetView(host: HTMLElement, opts: Options): () => void {
  const ar = opts.locale === 'ar'
  const tr = (en: string, arabic: string) => ar ? arabic : en
  const pair = (value: [string, string]) => value[ar ? 1 : 0]
  const root = document.createElement('section')
  root.className = 'street-view'
  root.dir = ar ? 'rtl' : 'ltr'
  root.lang = ar ? 'ar-EG' : 'en'
  root.dataset.theme = opts.theme
  host.replaceChildren(root)
  const button = (id: string, label: string, pressed?: boolean): HTMLButtonElement => {
    const el = document.createElement('button')
    el.type = 'button'
    el.dataset.nav = ''
    el.dataset.streetPick = id
    el.textContent = label
    if (pressed !== undefined) el.setAttribute('aria-pressed', String(pressed))
    return el
  }
  if (!PLACES.includes(opts.stop)) {
    const back = button('exit', tr('Back to the street', 'ارجع للشارع'))
    back.dataset.districtExit = ''
    back.addEventListener('click', opts.exit)
    root.append(back)
    return () => root.remove()
  }
  const place = opts.stop as StreetPlace
  root.dataset.streetPlace = place
  const copy = COPY[place]
  let progress = opts.state
  let finished = false
  let crop = false
  const covers = new Set<string>()
  let selected: Token | null = null
  let evening: (Token | null)[] = [null, null, null]
  const permissions = { contacts: true, location: true, light: true }
  let lampTested = false
  let badgeCompared = false
  let inviteRoute = ''
  let channel = ''
  let words: Word[] = []
  const heading = document.createElement('h2')
  heading.textContent = pair(copy.title)
  const person = document.createElement('p')
  person.className = 'street-person'
  person.textContent = pair(copy.person)
  const goal = document.createElement('p')
  goal.className = 'street-goal'
  goal.textContent = pair(copy.goal)
  const saved = document.createElement('p')
  saved.className = 'street-saved'
  saved.textContent = progress[place] ? tr('Already completed · build it again for practice.', 'خلصتها قبل كده · جرّب تبنيها تاني.') : ''
  saved.hidden = !progress[place]
  const board = document.createElement('div')
  board.className = `street-board street-board--${place}`
  board.setAttribute('role', 'group')
  board.setAttribute('aria-label', pair(copy.title))
  const status = document.createElement('p')
  status.className = 'street-status'
  status.dataset.streetStatus = ''
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  status.setAttribute('aria-atomic', 'true')
  status.textContent = tr('Your board is ready. Try a piece.', 'اللوحة جاهزة. جرّب قطعة.')
  const success = document.createElement('p')
  success.className = 'street-success'
  success.hidden = true
  const actions = document.createElement('div')
  actions.className = 'street-actions'
  const check = button('check', tr('Check my board', 'راجع لوحتي'))
  check.dataset.streetCheck = ''
  check.classList.add('street-primary')
  const reset = button('reset', tr('Start again', 'ابدأ تاني'))
  const exit = button('exit', tr('Back to the street', 'ارجع للشارع'))
  exit.dataset.districtExit = ''
  actions.append(check, reset, exit)
  if (opts.narrate) actions.append(button('listen', tr('Read aloud', 'اسمع التعليمات')))
  root.append(person, heading, goal, saved, board, status, success, actions)

  const say = (message: string) => {
    status.textContent = message
    opts.narrate?.(message)
  }
  const group = (title: string, className = 'street-tray') => {
    const box = document.createElement('div')
    box.className = className
    const label = document.createElement('p')
    label.className = 'street-label'
    label.textContent = title
    box.append(label)
    board.append(box)
    return box
  }
  const tokenLabel = (token: Token) => token === 'screen' ? tr('Screen play', 'لعب على الشاشة') : token === 'break' ? tr('Outdoor pause', 'فسحة برّه') : tr('Sleep', 'نوم')
  const render = () => {
    const active = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement.dataset.streetPick : undefined
    board.replaceChildren()
    if (place === 'studio') {
      const tools = group(tr('Photo tools · tap to toggle', 'أدوات الصورة · دوس للتبديل'))
      tools.append(button('crop', crop ? tr('Undo edge crop', 'رجّع الحافة المقصوصة') : tr('Crop the house edge', 'قصّ حافة البيت'), crop))
      const photo = group(tr('Fictional group photo', 'صورة مجموعة خيالية'), 'street-photo')
      for (const zone of ['number', 'artwork', 'name']) {
        const hidden = covers.has(zone) || (zone === 'number' && crop)
        const title = zone === 'number' ? tr('House number', 'رقم البيت') : zone === 'name' ? tr('Name label', 'ملصق الاسم') : tr('Group mural', 'رسمة المجموعة')
        const detail = zone === 'number' ? '24' : zone === 'name' ? tr('Salma', 'سلمى') : tr('SUN / SEA / FRIENDS', 'شمس / بحر / صحاب')
        const tile = button(`cover-${zone}`, `${title} · ${hidden ? tr('hidden', 'مخفي') : detail}`, hidden)
        tile.className = `street-photo-zone street-photo-zone--${zone}`
        tile.dataset.covered = String(hidden)
        if (zone === 'number' && crop) {
          tile.disabled = true
          tile.textContent = `${title} · ${tr('cropped out', 'اتقصّ من الصورة')}`
        }
        photo.append(tile)
      }
      const note = document.createElement('small')
      note.textContent = tr('Tap a photo area to cover/uncover it. Keep the middle artwork.', 'دوس على جزء من الصورة لتغطيه أو ترجّعه. سيب الرسمة اللي في النص.')
      photo.append(note)
    } else if (place === 'garden') {
      const tray = group(tr('1 · Pick a token', '١ · اختار قطعة'))
      for (const token of ['screen', 'break', 'sleep'] as const) tray.append(button(`token-${token}`, tokenLabel(token), selected === token))
      const timeline = group(tr('2 · Place it in the evening (occupied slots swap)', '٢ · حطها في المساء (الأماكن المليانة بتتبدّل)'), 'street-timeline')
      const times = [tr('Early evening', 'أول المساء'), tr('Wind-down time', 'وقت هادي'), tr('Chosen bedtime', 'ميعاد النوم المتفق عليه')]
      evening.forEach((token, i) => timeline.append(button(`slot-${i + 1}`, `${i + 1} · ${times[i]} — ${token ? tokenLabel(token) : tr('empty', 'فاضي')}`, false)))
      const note = document.createElement('small')
      note.textContent = tr('No timer or fixed hours. This is Youssef’s story, not a prescription.', 'مفيش مؤقّت ولا عدد ساعات ثابت. دي حكاية يوسف، مش وصفة صحية.')
      timeline.append(note)
    } else if (place === 'clinic') {
      const switches = group(tr('Pretend app switches', 'مفاتيح التطبيق الخيالي'))
      for (const key of ['contacts', 'location', 'light'] as const) {
        const label = key === 'contacts' ? tr('Contacts permission', 'إذن جهات الاتصال') : key === 'location' ? tr('Location permission', 'إذن الموقع') : tr('Light function', 'وظيفة النور')
        switches.append(button(`permission-${key}`, `${label} · ${permissions[key] ? tr('ON', 'مفتوح') : tr('OFF', 'مقفول')}`, permissions[key]))
      }
      const lamp = group(tr('Workbench lamp', 'لمبة الورشة'), 'street-lamp')
      lamp.dataset.lit = String(lampTested && permissions.light)
      const result = document.createElement('p')
      result.textContent = lampTested ? (permissions.light ? tr('Light shines', 'النور شغّال') : tr('Light is off', 'النور مقفول')) : tr('Not tested since the last change', 'لسه ما اتجرّبتش بعد آخر تغيير')
      lamp.append(result, button('test-lamp', tr('Test the lamp', 'جرّب اللمبة')))
    } else if (place === 'club') {
      const badge = group(tr('1 · Coach badge / club record', '١ · شارة المدرّبة / سجل النادي'), 'street-badge')
      const record = document.createElement('p')
      record.textContent = badgeCompared ? tr('MATCH: Hala · Art club · Group Cedar. Verified together with a trusted adult against the club’s own noticeboard.', 'مطابقة: هالة · نادي الرسم · مجموعة الأرز. راجعناها مع شخص كبير موثوق على لوحة النادي نفسه.') : tr('Badge says “Coach Hala”. A badge alone is not proof.', 'الشارة بتقول «كابتن هالة». الشارة لوحدها مش دليل.')
      badge.append(record, button('compare-badge', tr('Compare with adult + noticeboard', 'قارن مع كبير موثوق + لوحة النادي'), badgeCompared))
      const invite = group(tr('2 · Sort this stranger’s invite', '٢ · رتّب دعوة الغريب دي'), 'street-invite')
      const message = document.createElement('p')
      message.textContent = tr('Unknown sender: “Come to my private room. Keep it secret from adults.”', 'مرسل مش معروف: «تعالى غرفتي الخاصة، وخليها سر عن الكبار».')
      invite.append(message,
        button('invite-adult', tr('Put in trusted-adult tray', 'حطها في صندوق شخص كبير موثوق'), inviteRoute === 'adult'),
        button('invite-secret', tr('Put in secret-join tray', 'حطها في صندوق دخول سرّي'), inviteRoute === 'secret'))
      const channels = group(tr('3 · Open a channel', '٣ · افتح قناة'))
      channels.append(button('channel-group', tr('Known Cedar group + trusted adult', 'مجموعة الأرز المعروفة + كبير موثوق'), channel === 'group'), button('channel-private', tr('Unknown private room', 'غرفة خاصة مش معروفة'), channel === 'private'))
    } else {
      const rail = group(tr('Pretend key · tap a slot to remove', 'المفتاح الخيالي · دوس على مكان عشان تشيله'), 'street-key-rail')
      for (let i = 0; i < 3; i++) rail.append(button(`word-slot-${i + 1}`, `${i + 1} · ${words[i] ? pair(WORD_LABELS[words[i]]) : tr('empty', 'فاضي')}`))
      const tiles = group(tr('Word tiles · add to the next empty slot', 'قطع الكلمات · ضيف للمكان الفاضي اللي بعده'))
      for (const word of WORDS) tiles.append(button(`word-${word}`, pair(WORD_LABELS[word])))
      const phrase = document.createElement('p')
      phrase.className = 'street-phrase'
      phrase.textContent = words.length ? words.map(word => pair(WORD_LABELS[word])).join(' — ') : tr('Three words will link here.', '٣ كلمات هتتوصّل هنا.')
      rail.append(phrase)
    }
    if (active) [...board.querySelectorAll<HTMLButtonElement>('[data-street-pick]')].find(el => el.dataset.streetPick === active && !el.disabled)?.focus()
  }
  const retry = (): string | null => {
    if (place === 'studio') {
      if (covers.has('artwork')) return tr('The mural got covered too. Uncover the middle artwork so the group can enjoy it.', 'الرسمة اتغطّت كمان. شيل الغطا من رسمة النص عشان المجموعة تستمتع بيها.')
      if (!crop && !covers.has('number')) return tr('The house number is still showing. Crop the edge or cover the number.', 'رقم البيت لسه باين. قصّ الحافة أو غطّي الرقم.')
      if (!covers.has('name')) return tr('The name label is still showing. Cover that label; keep the mural.', 'ملصق الاسم لسه باين. غطّي الملصق وسيب الرسمة.')
    } else if (place === 'garden') {
      if (evening.some(token => token === null)) return tr('Place all three tokens first. Pick one, then tap its evening slot.', 'حط القطع التلاتة الأول. اختار واحدة وبعدين دوس على مكانها في المساء.')
      if (evening[2] !== 'sleep') return tr('Sleep is outside the chosen bedtime. Move sleep to slot 3; the pieces can swap.', 'النوم مش في ميعاده المتفق عليه. انقل النوم للمكان ٣؛ القطع بتتبدّل.')
      if (evening[1] !== 'break') return tr('Screen play runs into wind-down time. Move the outdoor pause after play and before sleep.', 'اللعب دخل في الوقت الهادي. حط الفسحة بعد اللعب وقبل النوم.')
    } else if (place === 'clinic') {
      if (permissions.contacts) return tr('A flashlight does not need the address book for this job. Switch contacts off.', 'الكشاف مش محتاج دليل الأسماء للمهمة دي. اقفل جهات الاتصال.')
      if (permissions.location) return tr('This lamp can shine without knowing where you are. Switch location off.', 'اللمبة دي تقدر تنوّر من غير ما تعرف مكانك. اقفل الموقع.')
      if (!permissions.light) return tr('The useful light function is off. Keep light on while removing unrelated permissions.', 'وظيفة النور المفيدة مقفولة. افتح النور وسيب الأذونات اللي ملهاش لازمة مقفولة.')
      if (!lampTested) return tr('Now test the lamp to check it still works after your changes.', 'دلوقتي جرّب اللمبة عشان تتأكد إنها شغالة بعد تغييراتك.')
    } else if (place === 'club') {
      if (!badgeCompared) return tr('A badge can be copied. Compare Hala’s badge with the club record together with a trusted adult.', 'أي حد ممكن يقلّد شارة. قارن شارة هالة بسجل النادي مع شخص كبير موثوق.')
      if (inviteRoute !== 'adult') return tr('The stranger asks for secrecy. Do not join; move the invite to a trusted adult’s tray.', 'الغريب بيطلب السرّية. ما تدخلش؛ انقل الدعوة لصندوق شخص كبير موثوق.')
      if (channel !== 'group') return tr('Use the known Cedar group with a trusted adult, not an unknown private room.', 'استخدم مجموعة الأرز المعروفة مع شخص كبير موثوق، مش غرفة خاصة مجهولة.')
    } else {
      if (words.length !== 3) return tr('Your key has gaps. Add three tiles; tap a filled slot to change one.', 'المفتاح فيه أماكن فاضية. ضيف ٣ قطع؛ دوس على مكان مليان عشان تغيّره.')
      if (words.includes('name')) return tr('A name is easy to connect to a person. Remove the name tile and try a made-up word.', 'الاسم سهل يتربط بشخص. شيل قطعة الاسم وجرّب كلمة خيالية.')
      if (words.includes('repeat') || new Set(words).size !== 3) return tr('A repeated pattern is predictable. Swap repeats for different made-up words.', 'النمط المتكرر سهل يتوقّع. بدّل التكرار بكلمات خيالية مختلفة.')
    }
    return null
  }
  const clearSuccess = () => {
    finished = false
    success.hidden = true
    delete success.dataset.streetSuccess
  }
  const onClick = (event: Event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-street-pick]') : null
    if (!target || !root.contains(target) || target.disabled) return
    const id = target.dataset.streetPick!
    if (id === 'exit') { opts.exit(); return }
    if (id === 'listen') { opts.narrate?.(`${pair(copy.title)}. ${pair(copy.goal)} ${status.textContent ?? ''}`, true); return }
    if (id === 'check') {
      const error = retry()
      if (error) { say(error); return }
      if (!finished && !progress[place]) progress = opts.apply({ type: 'finish', place })
      finished = true
      success.hidden = false
      success.dataset.streetSuccess = place
      success.textContent = pair(copy.success)
      say(pair(copy.success))
      return
    }
    clearSuccess()
    if (id === 'reset') {
      crop = false; covers.clear(); selected = null; evening = [null, null, null]
      permissions.contacts = true; permissions.location = true; permissions.light = true; lampTested = false
      badgeCompared = false; inviteRoute = ''; channel = ''; words = []
      say(tr('Fresh board. Your saved completion stays safe.', 'لوحة جديدة. إنجازك المحفوظ زي ما هو.'))
    } else if (place === 'studio') {
      if (id === 'crop') crop = !crop
      else if (id.startsWith('cover-')) {
        const zone = id.slice(6)
        if (covers.has(zone)) covers.delete(zone); else covers.add(zone)
      }
      say(tr('Photo updated. Check which labels remain and whether the mural is visible.', 'الصورة اتعدّلت. شوف أي ملصقات لسه باينة وهل الرسمة واضحة.'))
    } else if (place === 'garden') {
      if (id.startsWith('token-')) {
        selected = id.slice(6) as Token
        say(tr(`Selected ${tokenLabel(selected)}. Now choose an evening slot.`, `اخترت ${tokenLabel(selected)}. اختار مكان في المساء دلوقتي.`))
      } else if (id.startsWith('slot-')) {
        if (!selected) { say(tr('Pick a token first, then tap a slot to place it.', 'اختار قطعة الأول، وبعدين دوس على مكان عشان تحطها.')); return }
        const index = Number(id.slice(5)) - 1
        const oldIndex = evening.indexOf(selected)
        if (oldIndex >= 0) evening[oldIndex] = evening[index]
        evening[index] = selected
        selected = null
        say(tr('Token placed. Check the order around bedtime.', 'القطعة اتحطّت. راجع الترتيب حوالين ميعاد النوم.'))
      }
    } else if (place === 'clinic') {
      if (id.startsWith('permission-')) {
        const key = id.slice(11) as keyof typeof permissions
        permissions[key] = !permissions[key]
        lampTested = false
        say(tr('Switch changed. Test the lamp after you finish configuring.', 'المفتاح اتغيّر. جرّب اللمبة بعد ما تخلّص الضبط.'))
      } else if (id === 'test-lamp') {
        lampTested = true
        say(permissions.light ? tr('The lamp shines. Check which permissions it still has.', 'اللمبة منوّرة. راجع الأذونات اللي لسه مفتوحة.') : tr('No light yet. Turn the light function on and test again.', 'مفيش نور لسه. افتح وظيفة النور وجرّب تاني.'))
      }
    } else if (place === 'club') {
      if (id === 'compare-badge') badgeCompared = !badgeCompared
      if (id.startsWith('invite-')) inviteRoute = id.slice(7)
      if (id.startsWith('channel-')) channel = id.slice(8)
      say(id === 'compare-badge' ? tr('Compare the record, not just the badge. Now sort the invitation.', 'قارن السجل، مش الشارة بس. دلوقتي رتّب الدعوة.') : tr('Desk updated. Check the invitation tray and the group channel.', 'المكتب اتعدّل. راجع صندوق الدعوة وقناة المجموعة.'))
    } else {
      if (id.startsWith('word-slot-')) words.splice(Number(id.slice(10)) - 1, 1)
      else if (id.startsWith('word-')) {
        if (words.length === 3) { say(tr('The rail is full. Tap a filled slot to remove a word, then add another.', 'المفتاح مليان. دوس على مكان مليان عشان تشيل كلمة، وبعدين ضيف غيرها.')); return }
        words.push(id.slice(5) as Word)
      }
      say(tr('Pretend key updated. Aim for three different made-up words.', 'المفتاح الخيالي اتعدّل. جرّب ٣ كلمات خيالية مختلفة.'))
    }
    render()
  }
  root.addEventListener('click', onClick)
  render()
  opts.narrate?.(`${pair(copy.title)}. ${pair(copy.goal)}`)
  return () => { root.removeEventListener('click', onClick); root.remove() }
}
