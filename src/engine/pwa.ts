type PwaState = 'checking' | 'downloading' | 'ready' | 'error' | 'update-available' | 'updating' | 'unsupported'
type Locale = 'ar' | 'en'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

type PwaStatusMessage = {
  type: 'PWA_STATUS'
  version?: string
  expectedCount?: number
  cachedCount?: number
  complete?: boolean
}

type PwaCopy = Record<PwaState | 'helpSecure' | 'helpIos' | 'helpBrowser' | 'helpInstall' | 'helpRetry' | 'helpPlaying' | 'helpStorage' | 'installAction' | 'updateAction' | 'retryAction', string>

type GameHook = { game?: { mode?: string }; save?: { localPersistenceUnavailable?: boolean; recovery?: unknown } }

type PwaWindow = Window & {
  __game?: GameHook
}

const TEXT: Record<Locale, PwaCopy> = {
  ar: {
    checking: 'بنجهّز اللعب بدون إنترنت…',
    downloading: 'بننزّل ملفات اللعبة علشان تشتغل بدون إنترنت…',
    ready: 'اللعبة جاهزة للعب بدون إنترنت.',
    error: 'ماقدرناش نكمّل تنزيل اللعبة. جرّب تاني لما الاتصال يبقى ثابت.',
    'update-available': 'في تحديث جديد جاهز. ثبّته من غير ما نقطع اللعب.',
    updating: 'بنثبّت التحديث…',
    unsupported: 'اللعب بدون إنترنت مش متاح في المتصفح ده.',
    helpSecure: 'افتح اللعبة من رابط HTTPS علشان نقدر نحفظها على الجهاز.',
    helpIos: 'على iPhone أو iPad: افتح قائمة المشاركة، اختار «إضافة إلى الشاشة الرئيسية»، وبعدها افتح اللعبة من الأيقونة.',
    helpBrowser: 'من قائمة المتصفح اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» لو الخيار ظاهر.',
    helpInstall: 'اضغط «تثبيت» لإضافة نِكسو للشاشة الرئيسية.',
    helpRetry: 'اضغط زر «إعادة المحاولة» مرة تانية لإعادة تنزيل الملفات.',
    helpPlaying: 'خلّص الدرس أو وقّف اللعب قبل تثبيت التحديث.',
    helpStorage: 'التقدم الحالي مش محفوظ بأمان. احفظه أو نزّل نسخة خاصة من الإعدادات قبل ما تقفل اللعبة.',
    installAction: 'تثبيت اللعبة',
    updateAction: 'تثبيت التحديث',
    retryAction: 'إعادة المحاولة',
  },
  en: {
    checking: 'Preparing offline play…',
    downloading: 'Downloading the game so it can work offline…',
    ready: 'The game is ready to play offline.',
    error: 'The game could not finish downloading. Try again when the connection is stable.',
    'update-available': 'A new update is ready. Install it without interrupting play.',
    updating: 'Installing the update…',
    unsupported: 'Offline play is not supported in this browser.',
    helpSecure: 'Open the game from an HTTPS URL so it can be saved on this device.',
    helpIos: 'On iPhone or iPad: open Share, choose “Add to Home Screen”, then launch the game from its icon.',
    helpBrowser: 'Open the browser menu and choose “Install app” or “Add to Home Screen” when available.',
    helpInstall: 'Press “Install” to add NEXO to your home screen.',
    helpRetry: 'Press “Retry download” to try the download again.',
    helpPlaying: 'Finish the lesson or pause the game before installing the update.',
    helpStorage: 'Current progress is not safely saved. Save it or download a private copy from Settings before closing the game.',
    installAction: 'Install game',
    updateAction: 'Install update',
    retryAction: 'Retry download',
  },
}

let initialized = false
let registration: ServiceWorkerRegistration | undefined
let deferredPrompt: BeforeInstallPromptEvent | null = null
let state: PwaState = 'checking'
let updateRequested = false
let reloadPending = false
let transientNotice = ''

function locale(): Locale {
  return document.documentElement.lang.toLowerCase().startsWith('en') ? 'en' : 'ar'
}

function strings(): PwaCopy {
  return TEXT[locale()]
}

function isIos(): boolean {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function isSecureEnough(): boolean {
  if (window.isSecureContext) return true
  return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(location.hostname)
}

function isPlaying(): boolean {
  const mode = (window as PwaWindow).__game?.game?.mode
  const screen = document.querySelector<HTMLElement>('#ui')?.dataset.activeScreen
  // Title/map practice can run while the game is in attract mode.
  return !mode || mode === 'playing' || mode === 'dialog' || screen === 'dialog' || screen === 'hud'
}

function unsafeStorage(): boolean {
  const save = (window as PwaWindow).__game?.save
  return Boolean(save?.localPersistenceUnavailable || save?.recovery)
}

function setDisabled(element: HTMLElement, disabled: boolean): void {
  element.hidden = disabled
  element.setAttribute('aria-disabled', String(disabled))
  if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) element.disabled = disabled
  if (disabled) element.setAttribute('tabindex', '-1')
  else element.removeAttribute('tabindex')
}

function statusText(): string {
  const copy = strings()
  return transientNotice || copy[state]
}

function helpText(): string {
  const copy = strings()
  if (state === 'unsupported') return isSecureEnough() ? copy.helpBrowser : copy.helpSecure
  if (state === 'error') return copy.helpRetry
  if (state === 'update-available' && unsafeStorage()) return copy.helpStorage
  if (state === 'update-available' && isPlaying()) return copy.helpPlaying
  if (isIos()) return copy.helpIos
  if (deferredPrompt) return copy.helpInstall
  return copy.helpBrowser
}

function hasWaitingWorker(): boolean {
  return Boolean(registration?.waiting)
}

/** Refreshes any PWA status, help, and action nodes rendered by the UI. */
export function refreshPwaUi(): void {
  const copy = strings()
  const statusNodes = document.querySelectorAll<HTMLElement>('[data-offline-status]')
  statusNodes.forEach(node => {
    node.textContent = statusText()
    node.dataset.pwaState = state
    node.dataset.state = state
    node.setAttribute('aria-live', 'polite')
  })

  const helpNodes = document.querySelectorAll<HTMLElement>('[data-pwa-help]')
  helpNodes.forEach(node => {
    node.textContent = helpText()
    node.dataset.pwaState = state
  })

  const installAvailable = isSecureEnough() && 'serviceWorker' in navigator && deferredPrompt !== null
  document.querySelectorAll<HTMLElement>('[data-pwa-install]').forEach(node => {
    node.textContent = copy.installAction
    node.dataset.state = state
    setDisabled(node, !installAvailable)
  })

  const retryAvailable = isSecureEnough() && 'serviceWorker' in navigator && state === 'error'
  document.querySelectorAll<HTMLElement>('[data-pwa-retry]').forEach(node => {
    node.textContent = copy.retryAction
    node.dataset.state = state
    setDisabled(node, !retryAvailable)
  })

  const updateAvailable = isSecureEnough() && (hasWaitingWorker() || reloadPending) && !isPlaying() && !unsafeStorage() && state === 'update-available'
  document.querySelectorAll<HTMLElement>('[data-pwa-update]').forEach(node => {
    node.textContent = copy.updateAction
    node.dataset.state = state
    setDisabled(node, !updateAvailable)
  })

  document.documentElement.dataset.pwaState = state
}

function setState(next: PwaState, notice = ''): void {
  state = next
  transientNotice = notice
  refreshPwaUi()
}

function watchWorker(worker: ServiceWorker): void {
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installing') {
      setState('downloading')
    } else if (worker.state === 'installed') {
      if (navigator.serviceWorker.controller) {
        setState('update-available')
      } else {
        setState('checking')
        void navigator.serviceWorker.ready.then(() => queryActiveStatus())
      }
    } else if (worker.state === 'activated') {
      void queryActiveStatus()
    } else if (worker.state === 'redundant') {
      setState('error')
    }
  })
}

function applyWorkerStatus(message: PwaStatusMessage): void {
  if (message.complete === true && message.cachedCount === message.expectedCount) {
    if (!hasWaitingWorker() && !reloadPending) setState('ready')
  } else if (message.complete === false) {
    setState('error')
  }
}

function queryActiveStatus(): Promise<void> {
  const active = registration?.active
  if (!active) return Promise.resolve()
  return new Promise(resolve => {
    const channel = new MessageChannel()
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      channel.port1.close()
      resolve()
    }
    channel.port1.addEventListener('message', event => {
      const message = event.data as PwaStatusMessage
      if (message?.type === 'PWA_STATUS') applyWorkerStatus(message)
      finish()
    })
    channel.port1.start()
    window.setTimeout(finish, 3000)
    active.postMessage({ type: 'PWA_STATUS' }, [channel.port2])
  })
}

function wireRegistration(next: ServiceWorkerRegistration): void {
  registration = next
  next.addEventListener('updatefound', () => {
    const worker = next.installing
    if (!worker) return
    setState('downloading')
    watchWorker(worker)
  })
  if (next.installing) watchWorker(next.installing)
  if (next.waiting) setState('update-available')
}

async function retryDownload(): Promise<void> {
  transientNotice = ''
  setState('downloading')
  try {
    if (!registration) {
      await registerServiceWorker()
      return
    }
    await registration.update()
    if (registration.waiting) { setState('update-available'); return }
    if (registration.installing) { watchWorker(registration.installing); return }
    if (registration.active && !registration.installing && !registration.waiting) {
      await new Promise<void>((resolve, reject) => {
        const channel = new MessageChannel()
        const timeout = window.setTimeout(() => { channel.port1.close(); reject(new Error('Offline repair timed out')) }, 60000)
        channel.port1.onmessage = event => {
          window.clearTimeout(timeout)
          channel.port1.close()
          if (event.data?.complete === true) { applyWorkerStatus(event.data); resolve() }
          else reject(new Error('Offline repair failed'))
        }
        registration!.active!.postMessage({ type: 'PWA_REPAIR' }, [channel.port2])
      })
      return
    }
    await navigator.serviceWorker.ready
    await queryActiveStatus()
  } catch (error) {
    console.error('[pwa] retry failed', error)
    setState('error')
  }
}

async function installApp(): Promise<void> {
  if (state === 'error') {
    await retryDownload()
    return
  }
  const prompt = deferredPrompt
  if (!prompt) return
  deferredPrompt = null
  refreshPwaUi()
  try {
    await prompt.prompt()
    await prompt.userChoice
  } catch (error) {
    console.warn('[pwa] install prompt was dismissed or unavailable', error)
  }
  refreshPwaUi()
}

async function activateUpdate(): Promise<void> {
  const waiting = registration?.waiting
  if (!waiting && !reloadPending) return
  if (unsafeStorage()) { setState('update-available', strings().helpStorage); return }
  if (isPlaying()) {
    setState('update-available', strings().helpPlaying)
    return
  }
  if (reloadPending) { reloadPending = false; window.location.reload(); return }
  updateRequested = true
  setState('updating')
  waiting!.postMessage({ type: 'SKIP_WAITING' })
}

function bindDelegatedActions(): void {
  document.addEventListener('click', event => {
    const target = event.target
    if (!(target instanceof Element)) return
    const install = target.closest<HTMLElement>('[data-pwa-install]')
    if (install && !install.hidden) {
      event.preventDefault()
      void installApp()
      return
    }
    const retry = target.closest<HTMLElement>('[data-pwa-retry]')
    if (retry && !retry.hidden) {
      event.preventDefault()
      void retryDownload()
      return
    }
    const update = target.closest<HTMLElement>('[data-pwa-update]')
    if (update && !update.hidden) {
      event.preventDefault()
      void activateUpdate()
    }
  })

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    refreshPwaUi()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    refreshPwaUi()
  })
  window.addEventListener('nexo:screenchange', refreshPwaUi)
  window.addEventListener('online', () => { if (state !== 'downloading' && state !== 'updating') void queryActiveStatus() })
  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data?.type !== 'PWA_CLIENT_ENTRY') return
    const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src
    event.ports[0]?.postMessage({ entry })
  })
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    if (!updateRequested) return
    updateRequested = false
    // A player may have resumed or opened a lesson while activation was pending.
    // Never reload that lesson; wait for a fresh explicit click when safe.
    if (isPlaying() || unsafeStorage()) { reloadPending = true; setState('update-available'); return }
    window.location.reload()
  })
}

async function registerServiceWorker(): Promise<void> {
  if (!isSecureEnough() || !('serviceWorker' in navigator)) {
    setState('unsupported')
    return
  }
  try {
    setState('checking')
    const swUrl = new URL('./sw.js', document.baseURI)
    const scope = new URL('./', document.baseURI).pathname
    const next = await navigator.serviceWorker.register(swUrl, { scope })
    wireRegistration(next)
    if (next.installing) setState('downloading')
    await navigator.serviceWorker.ready
    await queryActiveStatus()
    if (next.waiting) setState('update-available')
  } catch (error) {
    console.error('[pwa] service worker registration failed', error)
    setState('error')
  }
}

/** Start PWA registration and delegated install/update controls. Safe to call more than once. */
export function initPwa(): void {
  if (initialized) {
    refreshPwaUi()
    return
  }
  initialized = true
  bindDelegatedActions()
  refreshPwaUi()
  if (!isSecureEnough() || !('serviceWorker' in navigator)) {
    setState('unsupported')
    return
  }
  void registerServiceWorker()
}
