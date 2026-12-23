import awakeVideo from './screen-awake.mp4'

const root = document.documentElement as HTMLElement & {
  webkitRequestFullscreen?: () => void | Promise<void>
}
const page = document as Document & {
  webkitFullscreenElement?: Element | null
  webkitFullscreenEnabled?: boolean
  webkitExitFullscreen?: () => void | Promise<void>
}

export const appWindow =
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

export function isFullscreen() {
  return !!(page.fullscreenElement || page.webkitFullscreenElement)
}

export function canEnterFullscreen() {
  return !!(page.fullscreenEnabled || (page.webkitFullscreenEnabled && root.webkitRequestFullscreen))
}

export async function toggleFullscreen() {
  if (page.fullscreenElement) await page.exitFullscreen()
  else if (page.webkitFullscreenElement) await page.webkitExitFullscreen?.()
  else if (page.fullscreenEnabled) await root.requestFullscreen()
  else if (page.webkitFullscreenEnabled && root.webkitRequestFullscreen)
    await root.webkitRequestFullscreen()
  else return false
  return true
}

export function keepScreenAwake() {
  const events = new AbortController()
  const { signal } = events
  const wakeLock = navigator.wakeLock
  let lock: WakeLockSentinel | undefined
  let requesting = false
  let away = false
  let video: HTMLVideoElement | undefined
  let interacted = false
  const visible = () => !signal.aborted && !away && document.visibilityState === 'visible'

  async function begin() {
    if (!visible() || requesting) return
    if (wakeLock) {
      if (lock && !lock.released) return
      requesting = true
      try {
        const acquired = await wakeLock.request('screen')
        if (visible()) lock = acquired
        else await acquired.release()
      } catch {
        // The browser can refuse the lock. Retry on the next interaction or foreground visit.
      } finally {
        requesting = false
      }
    } else if (interacted) {
      if (!video) {
        const clip = document.createElement('video')
        clip.className = 'screen-awake'
        clip.playsInline = true
        clip.disablePictureInPicture = true
        clip.disableRemotePlayback = true
        clip.setAttribute('aria-hidden', 'true')
        clip.src = awakeVideo
        // The clip has a silent audio track. WebKit skips the display lock for looping videos.
        clip.ontimeupdate = () => {
          if (clip.currentTime > 2) clip.currentTime = 0
        }
        document.body.prepend(clip)
        video = clip
      }
      if (video.paused) void video.play().catch(() => {})
    }
  }

  function release() {
    if (lock && !lock.released) void lock.release().catch(() => {})
    lock = undefined
    video?.pause()
  }

  function sync() {
    if (visible()) void begin()
    else release()
  }

  function onInteraction(event: Event) {
    if (!event.isTrusted) return
    interacted = true
    void begin()
  }

  document.addEventListener('visibilitychange', sync, { signal })
  document.addEventListener('fullscreenchange', sync, { signal })
  document.addEventListener('webkitfullscreenchange', sync, { signal })
  document.addEventListener('click', onInteraction, { capture: true, signal })
  document.addEventListener('keydown', onInteraction, { capture: true, signal })
  window.addEventListener(
    'pagehide',
    () => {
      away = true
      release()
    },
    { signal },
  )
  window.addEventListener(
    'pageshow',
    () => {
      away = false
      sync()
    },
    { signal },
  )
  void begin()

  return () => {
    events.abort()
    release()
    video?.remove()
  }
}
