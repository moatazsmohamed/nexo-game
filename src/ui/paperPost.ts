type PostStamp = 'me' | 'team' | 'all'
type PostHooks = { complete: () => void; exit: () => void; narrate?: (text: string, force?: boolean) => void }

const STAMPS: readonly PostStamp[] = ['me', 'team', 'all']
const COPY = {
  en: {
    title: 'Paper Post', kicker: 'Egyptian Paper Sky · stamp desk',
    intro: 'Read the card’s purpose. Choose WHO should receive it, then stamp it.',
    pretend: 'Make-believe postcards only. Nothing is sent or saved.',
    labels: { me: 'Only me', team: 'My team', all: 'All players' },
    hints: { me: 'Private · keyhole', team: 'Team · two diamonds', all: 'Public · lotus' },
    goal: 'The writer’s purpose', choose: 'Who should receive this card?',
    waiting: 'Choose a stamp. You can retry straight away.', retry: 'Not the audience this card needs.',
    sealed: 'Audience matched · sealed!', next: 'Confirm & next card', exit: 'Back to the island',
    read: 'Read this card aloud',
    done: 'Three cards, three thoughtful seals.',
    lesson: 'Match the audience to the purpose and the writer’s permission. A smaller audience can be safe, but it may not reach everyone the card is meant for.',
    count: (n: number) => `Card ${n} of 3`,
    cards: [
      { stamp: 'me' as const, title: 'A page from my diary', quote: '“Today I felt nervous before trying the paper bridge. I want to keep this thought for myself.”', goal: 'The writer wants this personal diary page for themselves only. They have not agreed to share it.', good: 'Only me respects the writer’s wish. A diary is not a team message or a public announcement.', errors: { team: 'My team still includes other people. The writer wants this diary for themselves and has not given permission to share it. Try Only me.', all: 'All players would expose a private diary to everyone. The writer has not given permission. Try Only me.' } },
      { stamp: 'team' as const, title: 'The Lotus team’s plan', quote: '“Lotus team: I’ll fold the bridge; you bring the paper boat. This tactics note is just for our team.”', goal: 'The writer agrees to share this plan with the named Lotus team only. Every teammate needs it; other players do not.', good: 'My team reaches the Lotus teammates who need the plan, without giving it to other players.', errors: { me: 'Only me is a smaller audience, not automatically unsafe. But the Lotus teammates need this plan and the writer agreed to share it with them. Try My team.', all: 'All players includes people outside the Lotus team. The writer gave permission for their team only. Try My team.' } },
      { stamp: 'all' as const, title: 'Everyone is invited!', quote: '“All players: come to the pretend paper-boat parade at the game’s public square! Everyone is welcome.”', goal: 'The player who wrote this invitation explicitly wants every player to see it. It has no real names, contact details or other private information.', good: 'All players matches this invitation: the writer wants everyone included, and no private information is on the card.', errors: { me: 'Only me does not reveal anything, but it keeps the invitation from the other players. Smaller is not automatically unsafe; it just misses this card’s purpose. Try All players.', team: 'My team is a smaller audience and is not automatically unsafe. But this invitation is meant for all players, not just teammates. The writer agrees and there is no private information. Try All players.' } },
    ],
  },
  ar: {
    title: 'بريد الورق', kicker: 'سما الورق المصرية · مكتب الطوابع',
    intro: 'اقرا هدف الكارت. اختار مين المفروض يستلمه، وبعدين حط الطابع.',
    pretend: 'دي كروت خيالية بس. مفيش حاجة بتتبعت أو بتتسجّل.',
    labels: { me: 'أنا بس', team: 'فريقي', all: 'كل اللاعبين' },
    hints: { me: 'خاص · فتحة مفتاح', team: 'فريق · معينين', all: 'عام · لوتس' },
    goal: 'هدف اللي كتب الكارت', choose: 'مين المفروض يستلم الكارت ده؟',
    waiting: 'اختار طابع. تقدر تجرّب تاني على طول.', retry: 'ده مش الجمهور المقصود للكارت.',
    sealed: 'الجمهور مظبوط · اتختم!', next: 'أكّد وروح للكارت اللي بعده', exit: 'ارجع للجزيرة',
    read: 'اسمع الكارت بصوت عالي',
    done: '٣ كروت، و٣ أختام باختيار واعي.',
    lesson: 'اختار الجمهور حسب الهدف وموافقة اللي كتب الكارت. الجمهور الأصغر ممكن يكون آمن، بس مش دايمًا بيوصل لكل الناس المقصودة.',
    count: (n: number) => `الكارت ${['١', '٢', '٣'][n - 1]} من ٣`,
    cards: [
      { stamp: 'me' as const, title: 'صفحة من مذكّراتي', quote: '«النهارده كنت قلقان قبل ما أجرّب كوبري الورق. عايز أحتفظ بالإحساس ده لنفسي.»', goal: 'اللي كتب الصفحة الشخصية دي عايزها لنفسه بس. هو ما وافقش يشاركها مع حد.', good: 'أنا بس بيحترم رغبة صاحب الصفحة. المذكّرات مش رسالة للفريق ولا إعلان لكل الناس.', errors: { team: 'فريقي برضه فيه ناس تانية. صاحب المذكّرات عايزها لنفسه وما وافقش يشاركها. جرّب أنا بس.', all: 'كل اللاعبين هيكشف المذكّرات الخاصة لكل الناس. صاحبها ما وافقش على ده. جرّب أنا بس.' } },
      { stamp: 'team' as const, title: 'خطة فريق اللوتس', quote: '«يا فريق اللوتس: أنا هطوي الكوبري، وإنتوا هاتوا المركب الورق. خطة اللعب دي لفريقنا بس.»', goal: 'صاحب الخطة موافق يشاركها مع فريق اللوتس بالاسم بس. كل زمايله في الفريق محتاجينها، مش باقي اللاعبين.', good: 'فريقي بيوصل الخطة لزمايل فريق اللوتس اللي محتاجينها، من غير ما يديها لباقي اللاعبين.', errors: { me: 'أنا بس جمهور أصغر، ومش خطر لمجرد إنه أصغر. بس زمايل فريق اللوتس محتاجين الخطة، وصاحبها وافق يشاركهم. جرّب فريقي.', all: 'كل اللاعبين بيشمل ناس برّه فريق اللوتس. صاحب الخطة وافق يشاركها مع فريقه بس. جرّب فريقي.' } },
      { stamp: 'all' as const, title: 'الكل مدعو!', quote: '«يا كل اللاعبين: تعالوا موكب المراكب الورق الخيالي في الساحة العامة جوّه اللعبة! الكل مرحّب بيه.»', goal: 'اللاعب اللي كتب الدعوة عايز بوضوح كل اللاعبين يشوفوها. مفيهاش أسامي حقيقية، ولا بيانات تواصل، ولا أي معلومات خاصة.', good: 'كل اللاعبين مناسب للدعوة دي: صاحبها عايز يضم الكل، والكارت مفيهوش معلومات خاصة.', errors: { me: 'أنا بس مش بيكشف حاجة، بس بيمنع الدعوة توصل لباقي اللاعبين. الأصغر مش خطر لمجرد إنه أصغر؛ هو بس مش مناسب لهدف الكارت ده. جرّب كل اللاعبين.', team: 'فريقي جمهور أصغر ومش خطر لمجرد إنه أصغر. بس الدعوة لكل اللاعبين، مش زمايل الفريق بس. صاحبها موافق ومفيش معلومات خاصة. جرّب كل اللاعبين.' } },
    ],
  },
}

/** Distinct ink signatures: a keyhole, paired diamonds, and an Egyptian lotus. */
function signature(stamp: PostStamp): string {
  const paths = {
    me: '<path d="M20 6a7 7 0 0 0-4 12l-3 14h14l-3-14a7 7 0 0 0-4-12Z"/>',
    team: '<path d="m12 7 9 13-9 13L3 20Zm16 0 9 13-9 13-9-13Z"/>',
    all: '<path d="M20 5c-8 9-8 15 0 24 8-9 8-15 0-24Z"/><path d="M20 29C8 28 4 22 4 12c10 1 15 6 16 17Zm0 0c12-1 16-7 16-17-10 1-15 6-16 17ZM6 34h28"/>',
  }
  return `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[stamp]}</svg>`
}

/** Ephemeral, local activity. Third correct stamp immediately shows completion and calls complete once. */
export function mountPaperPost(host: HTMLElement, locale: 'ar' | 'en', hooks: PostHooks): () => void {
  const text = COPY[locale]
  const root = document.createElement('section')
  root.className = 'post-desk'
  root.dir = locale === 'ar' ? 'rtl' : 'ltr'
  root.lang = locale
  let at = 0
  let sealed = false
  let completed = false
  let disposed = false
  let exited = false
  let feedback = ''
  host.replaceChildren(root)

  function focusWithin(selector: string, reset = false): void {
    const target = root.querySelector<HTMLElement>(selector)
    const scroller = host.closest<HTMLElement>('.dialog-card') ?? host
    if (reset) scroller.scrollTop = 0
    target?.focus({ preventScroll: true })
    if (target) reveal(target)
  }

  function reveal(target: HTMLElement): void {
    const scroller = host.closest<HTMLElement>('.dialog-card') ?? host
    const frame = scroller.getBoundingClientRect()
    const item = target.getBoundingClientRect()
    if (item.bottom > frame.bottom - 16) scroller.scrollTop += item.bottom - frame.bottom + 16
    else if (item.top < frame.top + 16) scroller.scrollTop -= frame.top - item.top + 16
  }

  const exitButton = () => `<button type="button" data-nav data-activity-exit class="post-button post-exit">${text.exit}</button>`
  const header = () => `<header class="post-header"><span class="post-kicker">${text.kicker}</span><h2 id="dialog-title">${text.title}</h2><p class="post-intro">${text.intro}</p>${hooks.narrate ? `<button type="button" data-nav data-post-read class="post-button post-read">${text.read}</button>` : ''}</header>`
  const seal = (stamp: PostStamp) => `<span class="post-seal post-seal-${stamp}">${signature(stamp)}<b>${text.labels[stamp]}</b><span aria-hidden="true">✓</span></span>`

  function reading(): string {
    if (completed) return `${text.done} ${text.cards[2].good} ${text.lesson}`
    const card = text.cards[at]
    return `${text.count(at + 1)}. ${card.title}. ${card.quote} ${text.goal}: ${card.goal} ${feedback || text.choose}`
  }

  function renderRound(): void {
    const card = text.cards[at]
    root.innerHTML = `${header()}
      <div class="post-progress"><span>${text.count(at + 1)}</span><span class="post-progress-marks" aria-hidden="true">${STAMPS.map((s, i) => `<i class="${i < at || (i === at && sealed) ? 'post-mark-done' : ''}">${i < at || (i === at && sealed) ? signature(s) : '·'}</i>`).join('')}</span></div>
      <article class="post-card" data-post-card="${at}" aria-labelledby="post-card-title">
        <div class="post-envelope" aria-hidden="true"><span></span><i></i></div>
        <div class="post-card-content"><h3 id="post-card-title" tabindex="-1">${card.title}</h3><blockquote>${card.quote}</blockquote>
        <div class="post-goal" id="post-goal"><b>${text.goal}</b><p>${card.goal}</p></div></div>
        <div class="post-affixed" ${sealed ? '' : 'hidden'}>${sealed ? seal(card.stamp) : ''}</div>
      </article>
      <fieldset class="post-stamp-tray" aria-describedby="post-goal"><legend>${text.choose}</legend><div class="post-stamps">${STAMPS.map(stamp => `<button type="button" data-nav data-post-stamp="${stamp}" class="post-stamp post-stamp-${stamp}" aria-pressed="${sealed && stamp === card.stamp}" ${sealed ? 'disabled' : ''}><span class="post-stamp-art">${signature(stamp)}</span><b>${text.labels[stamp]}</b><small>${text.hints[stamp]}</small></button>`).join('')}</div></fieldset>
      <div class="post-status" data-post-status role="status" aria-live="polite" aria-atomic="true" data-state="${sealed ? 'sealed' : 'waiting'}"><b>${sealed ? text.sealed : ''}</b><p>${sealed ? card.good : text.waiting}</p></div>
      <footer class="post-footer">${sealed ? `<button type="button" data-nav data-post-next class="post-button post-next">${text.next}</button>` : ''}${exitButton()}<small class="post-pretend">${text.pretend}</small></footer>`
    hooks.narrate?.(sealed ? `${text.sealed} ${card.good}` : reading())
  }

  function renderComplete(): void {
    root.innerHTML = `${header()}<section class="post-complete" data-post-complete aria-labelledby="post-done-title"><span class="post-complete-check" aria-hidden="true">✓</span><h3 id="post-done-title" tabindex="-1">${text.done}</h3><div class="post-seal-collection">${STAMPS.map(seal).join('')}</div><p>${text.cards[2].good}</p><p>${text.lesson}</p><div class="post-status" data-post-status role="status" aria-live="polite">${text.sealed}</div></section><footer class="post-footer">${exitButton()}<small class="post-pretend">${text.pretend}</small></footer>`
    focusWithin('#post-done-title', true)
    hooks.narrate?.(reading())
  }

  function onClick(event: MouseEvent): void {
    if (disposed || exited || !(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>('button')
    if (!button || !root.contains(button) || button.disabled) return
    // Keep own controls out of any ancestor activity delegate.
    event.stopPropagation()
    if (button.hasAttribute('data-activity-exit')) {
      exited = true
      hooks.exit()
      return
    }
    if (button.hasAttribute('data-post-read')) {
      hooks.narrate?.(reading(), true)
      return
    }
    if (completed) return
    if (button.hasAttribute('data-post-next')) {
      if (!sealed || at >= 2) return
      at += 1
      sealed = false
      feedback = ''
      renderRound()
      focusWithin('#post-card-title', true)
      return
    }
    const choice = button.dataset.postStamp as PostStamp | undefined
    if (!choice || !STAMPS.includes(choice) || sealed) return
    const card = text.cards[at]
    if (choice !== card.stamp) {
      root.querySelectorAll<HTMLButtonElement>('[data-post-stamp]').forEach(stamp => stamp.setAttribute('aria-pressed', String(stamp === button)))
      const status = root.querySelector<HTMLElement>('[data-post-status]')!
      status.dataset.state = 'retry'
      status.querySelector('b')!.textContent = text.retry
      feedback = (card.errors as Partial<Record<PostStamp, string>>)[choice] ?? text.waiting
      status.querySelector('p')!.textContent = feedback
      hooks.narrate?.(`${text.retry} ${feedback}`)
      return
    }
    sealed = true
    feedback = `${text.sealed} ${card.good}`
    if (at === 2) {
      completed = true
      renderComplete()
      hooks.complete()
    } else {
      renderRound()
      focusWithin('[data-post-next]')
    }
  }

  function onFocus(event: FocusEvent): void {
    if (!disposed && event.target instanceof HTMLElement) reveal(event.target)
  }

  root.addEventListener('click', onClick)
  root.addEventListener('focusin', onFocus)
  renderRound()
  focusWithin('#post-card-title', true)
  return () => {
    if (disposed) return
    disposed = true
    root.removeEventListener('click', onClick)
    root.removeEventListener('focusin', onFocus)
    root.remove()
  }
}
