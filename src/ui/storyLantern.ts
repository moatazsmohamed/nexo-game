type Branch = 'listen' | 'guide'
type Choice = Branch | 'safe' | 'retry'
type StoryPage = {
  title: string
  body: string
  question: string
  safe: string
  retry: string
  feedback: string
  outcomeTitle: string
  outcome: string
}
type StoryCopy = {
  title: string
  kicker: string
  exit: string
  read: string
  replay: string
  portrait: string
  page: (n: number) => string
  openingTitle: string
  opening: string
  question: string
  choices: Record<Branch, string>
  retryTitle: string
  endingNote: string
  branches: Record<Branch, StoryPage>
}

const STORY: Record<'ar' | 'en', StoryCopy> = {
  ar: {
    title: 'فانوس الحكايات',
    kicker: 'حكاية صغيرة · خطوة فيها لطف',
    exit: 'أرجع للساحة',
    read: 'اسمع الصفحة',
    replay: 'أحكيها من الأول',
    portrait: 'رفيق، البومة اللي بتحكي معاك',
    page: n => `صفحة ${['', '١', '٢', '٣'][n]} من ٣`,
    openingTitle: 'نور جنب صاحبك',
    opening: 'تحت نور الفانوس، رفيق فتح كتابه: «في شات الفريق، حد كتب لسامي: إنت بتبوّظ كل حاجة. سامي سكت.» الرسالة كانت جارحة؛ سامي مش غلطان إن حد كلمه كده، وإنت مش لازم تصلّح ده لوحدك.',
    question: 'تبدأ تساعد إزاي؟ الطريقتين ينفعوا.',
    choices: {
      listen: 'أطمن على سامي في رسالة خاصة، وأسمع هو محتاج إيه.',
      guide: 'أطلب مساعدة من شخص كبير بثق فيه، زي ماما أو المدرّس.',
    },
    retryTitle: 'نجرب خطوة أهدى؟',
    endingNote: 'اللطف مش معناه تشيل المشكلة لوحدك. لو الأذى اتكرر، اطلب مساعدة من شخص كبير بثق فيه.',
    branches: {
      listen: {
        title: 'صوت هادي، على الخاص',
        body: 'بعتّ لسامي: «الكلام ده جارح، ومش ذنبك. تحب أسمعك؟» رد: «شكراً. بس مش عايز كل الفريق يتكلم عني.» رفيق سأل: «إزاي نحترم اللي هو محتاجه؟»',
        question: 'تعمل إيه بعد ما سمعت سامي؟',
        safe: 'أحترم رغبته، وأسأله لو يحب نطلب مساعدة من شخص كبير مع بعض.',
        retry: 'أكتب قدام الفريق إن سامي زعلان، عشان كلهم يطمنوا عليه.',
        feedback: 'نيتك تطمنه، بس الكلام عنه قدام الكل من غير إذنه ممكن يحرجه أكتر. اسأله الأول، وخلي الدعم على الخاص. جرّب اختيار تاني.',
        outcomeTitle: 'سامي مش لوحده',
        outcome: 'سامي اختار يحكي للمدرّس معاك، على الخاص. المدرّس سمعه واتفق معاه على خطوة آمنة لوقف الكلام الجارح. رفيق قفل الكتاب: «سمعت صاحبك، واحترمت رغبته، وطلبتوا مساعدة.»',
      },
      guide: {
        title: 'مساعدة من غير ضجة',
        body: 'حكيت للمدرّسة على الخاص. قالت: «شكراً إنك طلبت مساعدة. سامي مش مسؤول عن الكلام الجارح. محتاجة أفهم اللي حصل، من غير ما نحرجه قدام الفريق.»',
        question: 'تساعد المدرّسة تفهم إزاي؟',
        safe: 'أشرح اللي حصل على الخاص، ولو محتاجة الرسالة أوريها لها بس، مش للفريق.',
        retry: 'أعيد نشر صورة الشات في الفريق عشان الكل يشوف إن الكلام غلط.',
        feedback: 'عايز توقف الأذى، بس إعادة نشر الشات ممكن تنشر الإحراج كمان. احكي للشخص الكبير على الخاص؛ ولو احتاج يشوف الرسالة، وريها له بس. جرّب اختيار تاني.',
        outcomeTitle: 'الكبير يساعد في الحماية',
        outcome: 'شرحت اللي حصل للمدرّسة من غير ما تعيد نشره. هي اطمنت على سامي على الخاص، وسألته عن اللي محتاجه، وبدأت تتعامل مع الكلام الجارح. رفيق قال: «طلب المساعدة شجاعة، مش وشاية.»',
      },
    },
  },
  en: {
    title: 'Story Lantern',
    kicker: 'A little story · a kind next step',
    exit: 'Back to the plaza',
    read: 'Read this page',
    replay: 'Tell it again',
    portrait: 'Rafeeq, your storytelling owl',
    page: n => `Page ${n} of 3`,
    openingTitle: 'A light beside your teammate',
    opening: 'Under the lantern, Rafeeq opens his book: “In the team chat, someone tells Sami: You ruin everything. Sami goes quiet.” The message is hurtful. It is not Sami’s fault someone spoke to him that way, and you do not have to fix this alone.',
    question: 'How could you start helping? Both paths are caring.',
    choices: {
      listen: 'Check on Sami privately and listen to what he needs.',
      guide: 'Ask a trusted grown-up, like a parent or teacher, for help.',
    },
    retryTitle: 'Try a gentler next step?',
    endingNote: 'Being kind does not mean handling everything alone. If the hurtful messages continue, ask a trusted grown-up for help.',
    branches: {
      listen: {
        title: 'A quiet, private conversation',
        body: 'You message Sami: “That was hurtful. It is not your fault. Want me to listen?” He replies: “Thanks. I don’t want the whole team talking about me.” Rafeeq asks, “How can we respect what he needs?”',
        question: 'What do you do after listening to Sami?',
        safe: 'Respect his wishes and ask if he wants to get a grown-up’s help together.',
        retry: 'Tell the team Sami is upset so everyone can cheer him up.',
        feedback: 'You want to comfort him, but talking about him publicly without asking could embarrass him more. Ask first and keep your support private. Try another choice.',
        outcomeTitle: 'Sami is not alone',
        outcome: 'Sami chooses to talk privately to the teacher with you. The teacher listens and agrees on a safe next step to stop the hurtful messages. Rafeeq closes the book: “You listened, respected his wishes, and found help together.”',
      },
      guide: {
        title: 'Help without a spotlight',
        body: 'You tell your teacher privately. She says: “Thank you for asking for help. Sami is not responsible for the hurtful words. I need to understand what happened without embarrassing him in front of the team.”',
        question: 'How can you help your teacher understand?',
        safe: 'Explain privately. If she needs to see the message, show only her, not the team.',
        retry: 'Repost a screenshot in the team chat so everyone sees the message was wrong.',
        feedback: 'You want the hurtful words to stop, but reposting the chat could spread the embarrassment too. Tell the grown-up privately; if they need the message, show only them. Try another choice.',
        outcomeTitle: 'A grown-up helps protect the team',
        outcome: 'You explain what happened without reposting it. Your teacher checks on Sami privately, asks what he needs, and starts addressing the hurtful messages. Rafeeq says: “Asking for help is brave, not tattling.”',
      },
    },
  },
}

/** A visit-local story. The owner handles navigation, saves and dialog dismissal. */
export function mountStoryLantern(
  host: HTMLElement,
  locale: 'ar' | 'en',
  hooks: { complete: () => void; exit: () => void; narrate?: (text: string, force?: boolean) => void },
): () => void {
  const copy = STORY[locale]
  const book = document.createElement('section')
  book.className = 'lantern-book'
  book.lang = locale
  book.dir = locale === 'ar' ? 'rtl' : 'ltr'
  let step: 1 | 2 | 3 = 1
  let branch: Branch | null = null
  let completed = false
  let disposed = false
  let exited = false

  function text<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, value: string): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag)
    element.className = className
    element.textContent = value
    return element
  }

  function button(label: string, className = 'lantern-choice'): HTMLButtonElement {
    const control = text('button', className, label)
    control.type = 'button'
    control.dataset.nav = ''
    return control
  }

  function reveal(target: HTMLElement): void {
    // Never scroll the outer game or embedding page.
    const card = host.closest<HTMLElement>('.dialog-card')
    const frame = card ?? host
    const bounds = frame.getBoundingClientRect()
    const item = target.getBoundingClientRect()
    const toolbar = book.querySelector<HTMLElement>('.lantern-toolbar')
    const topInset = (toolbar?.getBoundingClientRect().height ?? 0) + 16
    if (item.top < bounds.top + topInset) frame.scrollTop -= bounds.top + topInset - item.top
    else if (item.bottom > bounds.bottom - 16) frame.scrollTop += item.bottom - bounds.bottom + 16
  }

  function focus(target: HTMLElement, reset = false): void {
    if (reset) {
      host.scrollTop = 0
      const card = host.closest<HTMLElement>('.dialog-card')
      if (card) card.scrollTop = 0
    }
    target.focus({ preventScroll: true })
    reveal(target)
  }

  function render(): void {
    book.replaceChildren()
    book.dataset.storyStep = String(step)
    if (branch) book.dataset.storyBranch = branch
    else delete book.dataset.storyBranch

    const toolbar = document.createElement('div')
    toolbar.className = 'lantern-toolbar'
    toolbar.append(text('p', 'lantern-progress', copy.page(step)))
    const exit = button(copy.exit, 'lantern-exit')
    exit.dataset.activityExit = ''
    toolbar.append(exit)

    const header = document.createElement('header')
    header.className = 'lantern-header'
    const portrait = document.createElement('img')
    portrait.className = 'lantern-portrait'
    portrait.src = './ui/portrait-rafeeq-story.webp'
    portrait.alt = copy.portrait
    portrait.width = 96
    portrait.height = 96
    const titles = document.createElement('div')
    titles.className = 'lantern-titles'
    const title = text('h2', 'lantern-title', copy.title)
    title.id = 'dialog-title'
    titles.append(text('p', 'lantern-kicker', copy.kicker), title)
    if (hooks.narrate) {
      const read = button(copy.read, 'lantern-read')
      read.dataset.storyRead = ''
      titles.append(read)
    }
    header.append(portrait, titles)

    const page = document.createElement('article')
    page.className = 'lantern-page'
    const current = branch ? copy.branches[branch] : null
    const heading = text('h3', 'lantern-page-title', step === 1 ? copy.openingTitle : step === 2 ? current!.title : current!.outcomeTitle)
    heading.tabIndex = -1
    heading.id = step === 3 ? 'lantern-outcome-title' : 'lantern-page-title'
    page.setAttribute('aria-labelledby', heading.id)
    if (step === 3) heading.dataset.storyComplete = ''
    page.append(heading, text('p', 'lantern-narrative', step === 1 ? copy.opening : step === 2 ? current!.body : current!.outcome))

    if (step !== 3) {
      const question = text('p', 'lantern-question', step === 1 ? copy.question : current!.question)
      question.id = 'lantern-question'
      const choices = document.createElement('div')
      choices.className = 'lantern-choices'
      choices.setAttribute('role', 'group')
      choices.setAttribute('aria-labelledby', question.id)
      const ids: Choice[] = step === 1 ? ['listen', 'guide'] : ['safe', 'retry']
      for (const id of ids) {
        const label = id === 'listen' || id === 'guide' ? copy.choices[id] : current![id]
        const control = button(label)
        control.dataset.storyChoice = id
        choices.append(control)
      }
      const status = document.createElement('div')
      status.className = 'lantern-status'
      status.dataset.storyStatus = ''
      status.setAttribute('role', 'status')
      status.setAttribute('aria-live', 'polite')
      status.setAttribute('aria-atomic', 'true')
      status.tabIndex = -1
      status.hidden = true
      page.append(question, choices, status)
    } else {
      page.append(text('p', 'lantern-note', copy.endingNote))
      const replay = button(copy.replay, 'lantern-replay')
      replay.dataset.storyReplay = ''
      page.append(replay)
    }
    book.append(toolbar, header, page)
    focus(heading, true)
    narratePage()
  }

  function narratePage(force = false): void {
    if (!hooks.narrate) return
    const elements = book.querySelectorAll<HTMLElement>('.lantern-page-title, .lantern-narrative, .lantern-question, .lantern-choice, .lantern-note, .lantern-status:not([hidden]) p')
    hooks.narrate([...elements].map(el => el.textContent).join(' '), force)
  }

  function onClick(event: MouseEvent): void {
    if (disposed || exited) return
    const target = event.target
    if (!(target instanceof Element)) return
    const control = target.closest<HTMLButtonElement>('button[data-nav]')
    if (!control || !book.contains(control) || control.disabled) return
    if (control.hasAttribute('data-story-read')) {
      narratePage(true)
      return
    }
    if (control.hasAttribute('data-activity-exit')) {
      exited = true
      hooks.exit()
      return
    }
    if (control.hasAttribute('data-story-replay') && step === 3) {
      step = 1
      branch = null
      render()
      return
    }
    const choice = control.dataset.storyChoice
    if (step === 1 && (choice === 'listen' || choice === 'guide')) {
      branch = choice
      step = 2
      render()
    } else if (step === 2 && branch && choice === 'retry') {
      const status = book.querySelector<HTMLElement>('[data-story-status]')!
      status.replaceChildren(text('strong', 'lantern-feedback-title', copy.retryTitle), text('p', 'lantern-feedback-text', copy.branches[branch].feedback))
      status.hidden = false
      focus(status)
      hooks.narrate?.(copy.branches[branch].feedback)
    } else if (step === 2 && branch && choice === 'safe') {
      step = 3
      render()
      if (!completed) {
        completed = true
        hooks.complete()
      }
    }
  }

  function onFocus(event: FocusEvent): void {
    if (!disposed && event.target instanceof HTMLElement && book.contains(event.target)) reveal(event.target)
  }

  host.replaceChildren(book)
  host.addEventListener('click', onClick)
  host.addEventListener('focusin', onFocus)
  render()
  return () => {
    if (disposed) return
    disposed = true
    host.removeEventListener('click', onClick)
    host.removeEventListener('focusin', onFocus)
    book.remove()
  }
}
