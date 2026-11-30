import { LENS_SPOTS, type LensSpot } from '../game/privacyLens'

type Translate = (key: string) => string

// These are fictional collage stickers, not details embedded in the decorative base art.
const MARKS: Record<LensSpot, string> = {
  address: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 23 24 8l18 15M12 20v22h24V20M20 42V29h8v13" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>',
  school: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 19h34v23H7ZM4 19 24 7l20 12M19 42V29h10v13M13 25h3m16 0h3" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>',
  star: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="m24 5 6 12 13 2-10 10 2 14-11-6-12 6 2-14L4 19l14-2Z" fill="currentColor"/></svg>',
  skyline: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M18 42V18h12v24M24 18V5M15 42h18M20 24h8m-8 6h8m-8 6h8" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>',
}

/** Build only on entering a mode. Updates never replace the hotspot buttons themselves. */
export function renderPrivacyLensView(host: HTMLElement, t: Translate, mask: readonly LensSpot[], preview: boolean, feedback = ''): void {
  host.innerHTML = `<section class="lens-view" ${preview ? 'data-lens-preview' : 'data-lens-editor'}>
    <p class="lens-instruction"></p>
    <p class="lens-privacy d-note"></p>
    <figure class="lens-postcard">
      <figcaption class="lens-card-title"></figcaption>
      <div class="lens-photo" role="group">
        <img class="lens-art" src="./ui/theme-neon.webp" alt="" aria-hidden="true">
        <div class="lens-board" aria-hidden="true"></div>
        ${LENS_SPOTS.map(id => preview
          ? `<div class="lens-spot" role="img" data-spot-id="${id}"></div>`
          : `<button type="button" data-nav class="lens-spot" data-lens-spot="${id}" data-spot-id="${id}" aria-pressed="false"></button>`).join('')}
      </div>
      ${preview ? '<p class="lens-summary"></p>' : ''}
    </figure>
    <p class="lens-feedback lens-status" role="status" aria-live="polite" aria-atomic="true"></p>
    <div class="d-actions">
      ${preview
        ? '<button type="button" data-nav class="btn btn-primary" data-action="lens-edit"><span></span></button><button type="button" data-nav class="btn" data-action="lens-again"><span></span></button>'
        : '<button type="button" data-nav class="btn btn-primary" data-action="lens-check"><span></span></button>'}
      <button type="button" data-nav class="btn" data-action="lens-back"><span></span></button>
      <button type="button" data-nav class="btn btn-small" data-action="signal-exit"><span></span></button>
    </div>
  </section>`
  host.querySelector('.lens-instruction')!.textContent = t(preview ? 'lens.ready' : 'lens.instruction')
  host.querySelector('.lens-privacy')!.textContent = t('lens.privacy')
  host.querySelector('.lens-card-title')!.textContent = t('lens.cardTitle')
  host.querySelector('.lens-photo')!.setAttribute('aria-label', t('lens.picture'))
  const summary = host.querySelector('.lens-summary')
  if (summary) summary.textContent = t('lens.summary')
  for (const button of host.querySelectorAll<HTMLButtonElement>('.d-actions button')) {
    const action = button.dataset.action!
    button.querySelector('span')!.textContent = t(action === 'signal-exit' ? 'signal.exit' : `lens.${action.slice(5)}`)
  }
  updatePrivacyLensView(host, t, mask, preview, feedback)
}

/** Remove the actual sticker (including its detail) when covered, in both modes. */
export function updatePrivacyLensView(host: HTMLElement, t: Translate, mask: readonly LensSpot[], preview: boolean, feedback = ''): void {
  for (const id of LENS_SPOTS) {
    const spot = host.querySelector<HTMLElement>(`.lens-spot[data-spot-id="${id}"]`)
    if (!spot) continue
    const covered = mask.includes(id)
    spot.dataset.covered = String(covered)
    spot.classList.toggle('is-covered', covered)
    const title = t(`lens.spot.${id}`)
    const state = t(covered ? 'lens.hidden' : 'lens.visible')
    if (!preview) spot.setAttribute('aria-pressed', String(covered))
    // No fictional personal detail survives in a covered region's accessible name or markup.
    spot.setAttribute('aria-label', `${title}: ${covered ? state : `${t(`lens.detail.${id}`)} · ${state}`}`)
    if (covered) {
      const cover = document.createElement('span')
      cover.className = 'lens-mask'
      cover.textContent = state
      spot.replaceChildren(cover)
    } else {
      spot.innerHTML = `<span class="lens-spot-mark" aria-hidden="true">${MARKS[id]}</span><span class="lens-spot-label"></span><small class="lens-spot-detail"></small><span class="lens-spot-state"></span>`
      spot.querySelector('.lens-spot-label')!.textContent = title
      spot.querySelector('.lens-spot-detail')!.textContent = t(`lens.detail.${id}`)
      spot.querySelector('.lens-spot-state')!.textContent = state
    }
  }
  const status = host.querySelector('.lens-feedback')
  if (status && status.textContent !== feedback) status.textContent = feedback
}
