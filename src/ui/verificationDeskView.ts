import type { DeskCase, Verdict } from '../game/verificationDesk'

type Translate = (key: string, vars?: Record<string, string | number>) => string
export type DeskSourceId = DeskCase['sources'][number]['id']
export type DeskViewState = {
  opened: readonly DeskSourceId[]
  expanded: readonly DeskSourceId[]
  verdict: Verdict | null
  ok: boolean
  feedback: string
}

/** A small, independent invitation: never replaces the station's main action. */
export function renderVerificationDeskInvitation(host: HTMLElement, t: Translate, count: number, unlocked: boolean): void {
  const aside = document.createElement('aside')
  aside.className = `desk-invitation ${unlocked ? 'desk-entry' : 'desk-lock'}`
  const title = document.createElement('b')
  title.textContent = t('desk.title')
  aside.append(title)
  if (unlocked) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'btn btn-small'
    button.dataset.nav = ''
    button.dataset.action = 'desk-open'
    button.textContent = t(count >= 2 ? 'desk.replay' : count > 0 ? 'desk.resume' : 'desk.open')
    aside.append(button)
    if (count >= 2) {
      const status = document.createElement('small')
      status.textContent = t('desk.done')
      aside.append(status)
    }
  } else {
    const status = document.createElement('p')
    status.textContent = t('desk.locked')
    aside.append(status)
  }
  host.append(aside)
}

/** Build on case entry only. Source toggles and verdict feedback keep these controls intact. */
export function renderVerificationDeskView(host: HTMLElement, t: Translate, c: DeskCase, state: DeskViewState, at: number, total: number): void {
  host.innerHTML = `<section class="desk-room">
    <p class="desk-progress"></p>
    <p class="desk-instructions"></p>
    <article class="desk-file">
      <h3 class="desk-case-title"></h3>
      <div class="desk-claim"><b></b><p></p></div>
      <section class="desk-sources" aria-labelledby="desk-sources-title">
        <h4 id="desk-sources-title"></h4>
        <p class="desk-read-count" role="status" aria-live="polite"></p>
        ${c.sources.map(s => `<article class="desk-source" data-source-id="${s.id}">
          <button type="button" data-nav class="desk-source-toggle" data-desk-source="${s.id}" aria-expanded="false" aria-controls="desk-evidence-${s.id}"><span class="desk-source-number"></span><b class="desk-source-name"></b><small class="desk-source-state"></small></button>
          <div class="desk-evidence" id="desk-evidence-${s.id}" hidden><p></p></div>
        </article>`).join('')}
      </section>
      <h4 id="desk-verdict-label"></h4>
      <p id="desk-choose"></p>
      <div class="desk-verdicts" role="group" aria-labelledby="desk-verdict-label" aria-describedby="desk-choose">
        <button type="button" data-nav class="btn" data-action="desk-confirmed" disabled><span></span></button>
        <button type="button" data-nav class="btn" data-action="desk-unverified" disabled><span></span></button>
      </div>
      <div class="desk-status" role="status" aria-live="polite" aria-atomic="true"><b></b><p></p></div>
    </article>
    <div class="desk-actions">
      <button type="button" data-nav class="btn btn-primary is-hidden" data-action="desk-next" disabled hidden><span></span></button>
      <button type="button" data-nav class="btn" data-action="desk-back"><span></span></button>
      <button type="button" data-nav class="btn btn-small" data-action="signal-exit"><span></span></button>
    </div>
  </section>`
  host.querySelector('.desk-progress')!.textContent = t('desk.progress', { n: at + 1, m: total })
  host.querySelector('.desk-instructions')!.textContent = t('desk.instructions')
  host.querySelector('.desk-case-title')!.textContent = c.title
  host.querySelector('.desk-claim b')!.textContent = t('desk.claim')
  host.querySelector('.desk-claim p')!.textContent = c.claim
  host.querySelector('#desk-sources-title')!.textContent = t('desk.sources')
  c.sources.forEach((s, i) => {
    const item = host.querySelector(`[data-source-id="${s.id}"]`)!
    item.querySelector('.desk-source-number')!.textContent = t('desk.sourceNumber', { n: i + 1 })
    item.querySelector('.desk-source-name')!.textContent = s.source
    item.querySelector('.desk-evidence p')!.textContent = s.detail
  })
  host.querySelector('#desk-verdict-label')!.textContent = t('desk.verdict')
  host.querySelector('[data-action="desk-confirmed"] span')!.textContent = t('desk.confirmed')
  host.querySelector('[data-action="desk-unverified"] span')!.textContent = t('desk.unverified')
  host.querySelector('[data-action="desk-next"] span')!.textContent = t(at + 1 >= total ? 'desk.finish' : 'desk.next')
  host.querySelector('[data-action="desk-back"] span')!.textContent = t('desk.back')
  host.querySelector('[data-action="signal-exit"] span')!.textContent = t('signal.exit')
  updateVerificationDeskView(host, t, c, state)
}

/** Coverage is separate from expansion: collapsing a source never makes it unread again. */
export function updateVerificationDeskView(host: HTMLElement, t: Translate, c: DeskCase, state: DeskViewState): void {
  const read = c.sources.filter(s => state.opened.includes(s.id)).length
  const ready = read === c.sources.length
  for (const s of c.sources) {
    const item = host.querySelector<HTMLElement>(`[data-source-id="${s.id}"]`)!
    const expanded = state.expanded.includes(s.id)
    const opened = state.opened.includes(s.id)
    item.dataset.read = String(opened)
    item.querySelector('.desk-source-toggle')!.setAttribute('aria-expanded', String(expanded))
    item.querySelector<HTMLElement>('.desk-evidence')!.hidden = !expanded
    item.querySelector('.desk-source-state')!.textContent = t(opened ? 'desk.read' : 'desk.unread')
  }
  const count = host.querySelector('.desk-read-count')!
  const countText = t('desk.readCount', { n: read, m: c.sources.length })
  if (count.textContent !== countText) count.textContent = countText
  host.querySelector('#desk-choose')!.textContent = t(ready ? 'desk.choose' : 'desk.needSources')
  for (const verdict of ['confirmed', 'unverified'] as const) {
    const button = host.querySelector<HTMLButtonElement>(`[data-action="desk-${verdict}"]`)!
    button.disabled = !ready || state.ok
    button.setAttribute('aria-pressed', String(state.verdict === verdict))
  }
  const status = host.querySelector<HTMLElement>('.desk-status')!
  status.dataset.state = state.ok ? 'good' : state.feedback ? 'retry' : 'waiting'
  const heading = state.ok ? t('desk.good') : state.feedback ? t('desk.retry') : ''
  const feedback = state.ok ? c.why : state.feedback
  if (status.querySelector('b')!.textContent !== heading) status.querySelector('b')!.textContent = heading
  if (status.querySelector('p')!.textContent !== feedback) status.querySelector('p')!.textContent = feedback
  const next = host.querySelector<HTMLButtonElement>('[data-action="desk-next"]')!
  next.hidden = !state.ok
  next.disabled = !state.ok
  next.classList.toggle('is-hidden', !state.ok)
}

export function renderVerificationDeskResult(host: HTMLElement, t: Translate): void {
  host.innerHTML = `<section class="desk-room desk-result">
    <article class="desk-file"><h3></h3><p class="desk-result-body"></p></article>
    <div class="desk-actions">
      <button type="button" data-nav class="btn btn-primary" data-action="signal-exit"><span></span></button>
      <button type="button" data-nav class="btn" data-action="desk-again"><span></span></button>
      <button type="button" data-nav class="btn" data-action="desk-back"><span></span></button>
    </div>
  </section>`
  host.querySelector('h3')!.textContent = t('desk.done')
  host.querySelector('.desk-result-body')!.textContent = t('desk.doneBody')
  host.querySelector('[data-action="signal-exit"] span')!.textContent = t('signal.exit')
  host.querySelector('[data-action="desk-again"] span')!.textContent = t('desk.replay')
  host.querySelector('[data-action="desk-back"] span')!.textContent = t('desk.back')
}
