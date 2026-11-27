import type { Direction, View, ViewMode } from '../types.ts'
import type { ContentCatalog } from './content.ts'
import './viewer.css'

interface PannellumViewer {
  getConfig(): { friction: number }
  getScene(): string
  isLoaded(): boolean
  getYaw(): number
  getPitch(): number
  getHfov(): number
  loadScene(id: string, pitch: number, yaw: number, hfov: number): void
  lookAt(pitch: number, yaw: number, hfov: number, duration: number | false): void
  on(type: 'load' | 'animatefinished', listener: () => void): void
  on(type: 'error', listener: (message: string) => void): void
  off(type: 'load' | 'animatefinished', listener?: () => void): void
  off(type: 'error', listener?: (message: string) => void): void
  resize(): void
  stopMovement(): void
  destroy(): void
}

interface PannellumApi {
  viewer(
    container: HTMLElement,
    config: {
      default: Record<string, unknown>
      scenes: Record<string, Record<string, unknown>>
    },
  ): PannellumViewer
}

declare global {
  interface Window {
    pannellum?: PannellumApi
  }
}

interface Callbacks {
  onHotspot?: (id: string, anchor: HTMLButtonElement) => void
  onViewChange?: (view: View, direction: Direction) => void
  onInteract?: () => void
  onPlaceholderNotice?: (isPlaceholder: boolean) => void
  onRendererLost?: () => void
}

interface LoadOptions {
  view: View
  mode: ViewMode
  direction?: Direction
  reducedMotion?: boolean
  foundHotspots: ReadonlySet<string>
}

export interface DisplayedPanorama {
  panoramaId: string
  view: View
  mode: ViewMode
  direction: Direction
}

type Presentation = {
  panel: HTMLDivElement
  panoramaId: string
  dispose(): void
  resize(): void
} & (
  | { mode: 'panorama'; pano: PannellumViewer }
  | { mode: 'basic'; view: View; direction: Direction }
)

export class ViewerLoadError extends Error {
  constructor(
    readonly reason: 'aborted' | 'unavailable' | 'image',
    message: string,
  ) {
    super(message)
    this.name = 'ViewerLoadError'
  }
}

const directions: readonly Direction[] = ['front', 'right', 'back', 'left']
const directionNames: Record<Direction, string> = {
  front: '남쪽 정면',
  right: '동쪽 우측',
  back: '북쪽 후방',
  left: '서쪽 좌측',
}
const rad = Math.PI / 180
const vendorByBase = new Map<string, Promise<PannellumApi>>()

export function nearestDirection(yaw: number): Direction {
  return directions[Math.round((((yaw % 360) + 360) % 360) / 90) % 4]
}

export function normalizeYaw(yaw: number): number {
  return ((((yaw + 180) % 360) + 360) % 360) - 180
}

function snapshot(pano: PannellumViewer): View {
  return { yaw: normalizeYaw(pano.getYaw()), pitch: pano.getPitch(), hfov: pano.getHfov() }
}

function sameView(a: View, b: View): boolean {
  return (
    Math.abs(a.yaw - b.yaw) < 0.01 &&
    Math.abs(a.pitch - b.pitch) < 0.01 &&
    Math.abs(a.hfov - b.hfov) < 0.01
  )
}

export function projectPoint(
  point: { yaw: number; pitch: number },
  camera: View,
  aspect: number,
): { x: number; y: number } | undefined {
  const yaw = (point.yaw - camera.yaw) * rad
  const pitch = point.pitch * rad
  const tilt = camera.pitch * rad
  const forward = Math.cos(pitch) * Math.cos(yaw)
  const depth = forward * Math.cos(tilt) + Math.sin(pitch) * Math.sin(tilt)
  if (depth <= 0) return

  const right = Math.cos(pitch) * Math.sin(yaw)
  const up = Math.sin(pitch) * Math.cos(tilt) - forward * Math.sin(tilt)
  const scale = 0.5 / (depth * Math.tan((camera.hfov * rad) / 2))
  const x = 0.5 + right * scale
  const y = 0.5 - up * scale * aspect
  if (x < 0 || x > 1 || y < 0 || y > 1) return
  return { x, y }
}

function withAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const cancel = () => reject(signal.reason ?? new ViewerLoadError('aborted', '전환 중'))
    signal.addEventListener('abort', cancel, { once: true })
    if (signal.aborted) cancel()
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel))
  })
}

function getVendor(base: string): Promise<PannellumApi> {
  const url = new URL('vendor/pannellum/', new URL(base, document.baseURI))
  const cached = vendorByBase.get(url.href)
  if (cached) return cached

  const css = document.createElement('link')
  css.rel = 'stylesheet'
  css.href = new URL('pannellum.css', url).href
  const script = document.createElement('script')
  script.src = new URL('pannellum.js', url).href
  script.async = true

  const loaded = (el: HTMLElement) =>
    new Promise<void>((resolve, reject) => {
      el.addEventListener('load', () => resolve(), { once: true })
      el.addEventListener('error', () => reject(new ViewerLoadError('unavailable', '360° 뷰어를 열 수 없습니다.')), {
        once: true,
      })
    })

  let timer = 0
  const promise = Promise.race([
    Promise.all([loaded(css), loaded(script)]).then(() => {
      if (!window.pannellum || typeof window.pannellum.viewer !== 'function') {
        throw new ViewerLoadError('unavailable', '360° 뷰어 초기화에 실패했습니다.')
      }
      return window.pannellum
    }),
    new Promise<never>((_resolve, reject) => {
      timer = window.setTimeout(
        () => reject(new ViewerLoadError('unavailable', '360° 뷰어 응답 시간이 초과되었습니다.')),
        10_000,
      )
    }),
  ])
    .catch((err) => {
      css.remove()
      script.remove()
      vendorByBase.delete(url.href)
      throw err
    })
    .finally(() => window.clearTimeout(timer))

  vendorByBase.set(url.href, promise)
  document.head.append(css, script)
  return promise
}

function makeHotspotButton(
  id: string,
  label: string,
  found: boolean,
  onClick?: (id: string, btn: HTMLButtonElement) => void,
): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = `scene-hotspot${found ? ' is-found' : ''}`
  button.dataset.hotspotId = id
  button.setAttribute('aria-label', `${label} 살피기`)
  button.title = label
  button.addEventListener('click', (e) => {
    e.stopPropagation()
    onClick?.(id, button)
  })
  return button
}

export class PanoramaViewer {
  private readonly host: HTMLDivElement
  private active?: Presentation
  private loading?: AbortController
  private resizeObserver: ResizeObserver

  constructor(
    container: HTMLElement,
    private readonly catalog: ContentCatalog,
    private readonly callbacks: Callbacks = {},
  ) {
    this.host = document.createElement('div')
    this.host.className = 'episode-viewer'
    container.replaceChildren(this.host)
    this.resizeObserver = new ResizeObserver(() => this.active?.resize())
    this.resizeObserver.observe(this.host)
  }

  get current(): DisplayedPanorama | undefined {
    if (!this.active) return undefined
    if (this.active.mode === 'panorama') {
      const view = snapshot(this.active.pano)
      return {
        panoramaId: this.active.panoramaId,
        view,
        mode: 'panorama',
        direction: nearestDirection(view.yaw),
      }
    }
    return {
      panoramaId: this.active.panoramaId,
      view: this.active.view,
      mode: 'basic',
      direction: this.active.direction,
    }
  }

  refreshHotspotStates(found: ReadonlySet<string>) {
    this.host.querySelectorAll<HTMLButtonElement>('.scene-hotspot[data-hotspot-id]').forEach((btn) => {
      const id = btn.dataset.hotspotId
      if (!id) return
      btn.classList.toggle('is-found', found.has(id))
    })
  }

  lookAt(yaw: number, pitch: number, hfov = 84, instant = false) {
    if (!this.active || this.active.mode !== 'panorama') return
    this.active.pano.lookAt(pitch, yaw, hfov, instant ? false : 450)
  }

  async load(panoramaId: string, options: LoadOptions): Promise<DisplayedPanorama> {
    this.loading?.abort(new ViewerLoadError('aborted', '새 장면으로 전환했습니다.'))
    const controller = new AbortController()
    this.loading = controller

    try {
      const next =
        options.mode === 'panorama'
          ? await this.mountPanorama(panoramaId, options, controller.signal)
          : await this.mountBasic(panoramaId, options, controller.signal)

      if (controller.signal.aborted) {
        next.dispose()
        throw controller.signal.reason
      }

      const previous = this.active
      this.active = next
      next.panel.classList.remove('scene-media--pending')
      next.resize()
      previous?.dispose()
      this.callbacks.onPlaceholderNotice?.(this.catalog.hasAnyPlaceholderInUse())

      return this.current!
    } finally {
      if (this.loading === controller) this.loading = undefined
    }
  }

  private async mountPanorama(
    panoramaId: string,
    options: LoadOptions,
    signal: AbortSignal,
  ): Promise<Presentation> {
    const api = await withAbort(getVendor(this.catalog.baseUrl), signal)
    const panoDef = this.catalog.panoramaById(panoramaId)
    const { url } = await withAbort(this.catalog.resolveAssetUrl(panoDef.assetId), signal)

    const panel = document.createElement('div')
    panel.className = 'scene-media scene-media--panorama scene-media--pending'
    panel.tabIndex = 0
    panel.setAttribute('aria-label', `${panoDef.title} 360도 화면. 드래그하거나 방향키로 회전할 수 있습니다.`)
    this.host.append(panel)

    let pano: PannellumViewer | undefined
    const cleanups: Array<() => void> = []
    let disposed = false

    const dispose = () => {
      if (disposed) return
      disposed = true
      while (cleanups.length) cleanups.pop()?.()
      try {
        pano?.destroy()
      } catch {
        // Ignore cleanup failure
      }
      panel.remove()
    }

    try {
      const hotSpots = panoDef.hotspotIds.map((hid) => {
        const h = this.catalog.hotspotById(hid)
        return {
          pitch: h.pitch,
          yaw: h.yaw,
          type: 'info',
          cssClass: 'scene-hotspot-anchor',
          createTooltipFunc: (anchor: HTMLDivElement) => {
            anchor.replaceChildren(
              makeHotspotButton(h.id, h.label, options.foundHotspots.has(h.id), this.callbacks.onHotspot),
            )
          },
        }
      })

      pano = api.viewer(panel, {
        default: {
          firstScene: panoramaId,
          autoLoad: true,
          showControls: false,
          showZoomCtrl: false,
          showFullscreenCtrl: false,
          compass: false,
          mouseZoom: true,
          keyboardZoom: false,
          friction: options.reducedMotion ? 0.05 : 0.16,
          minHfov: 56,
          maxHfov: 112,
          sceneFadeDuration: options.reducedMotion ? 0 : 250,
          hfov: options.view.hfov,
        },
        scenes: {
          [panoramaId]: {
            title: panoDef.title,
            type: 'equirectangular',
            panorama: url,
            yaw: options.view.yaw,
            pitch: options.view.pitch,
            hfov: options.view.hfov,
            hotSpots,
          },
        },
      })

      await withAbort(
        new Promise<void>((resolve, reject) => {
          const onLoad = () => {
            pano!.off('load', onLoad)
            pano!.off('error', onError)
            resolve()
          }
          const onError = (msg: string) => {
            pano!.off('load', onLoad)
            pano!.off('error', onError)
            reject(new ViewerLoadError('image', msg || '360° 이미지를 불러오지 못했습니다.'))
          }
          pano!.on('load', onLoad)
          pano!.on('error', onError)
          if (pano!.isLoaded()) onLoad()
        }),
        signal,
      )

      let lastView = snapshot(pano)
      let rafId = 0
      const pollView = () => {
        if (disposed || !pano) return
        const now = snapshot(pano)
        if (!sameView(lastView, now)) {
          lastView = now
          this.callbacks.onViewChange?.(now, nearestDirection(now.yaw))
        }
        rafId = window.requestAnimationFrame(pollView)
      }
      rafId = window.requestAnimationFrame(pollView)
      cleanups.push(() => window.cancelAnimationFrame(rafId))

      const notifyInteract = () => this.callbacks.onInteract?.()
      panel.addEventListener('pointerdown', notifyInteract)
      panel.addEventListener('wheel', notifyInteract, { passive: true })
      panel.addEventListener('keydown', notifyInteract)
      cleanups.push(() => {
        panel.removeEventListener('pointerdown', notifyInteract)
        panel.removeEventListener('wheel', notifyInteract)
        panel.removeEventListener('keydown', notifyInteract)
      })

      const canvas = panel.querySelector('canvas')
      if (canvas) {
        const onLost = (e: Event) => {
          e.preventDefault()
          this.callbacks.onRendererLost?.()
        }
        canvas.addEventListener('webglcontextlost', onLost)
        cleanups.push(() => canvas.removeEventListener('webglcontextlost', onLost))
      }

      return {
        panel,
        panoramaId,
        mode: 'panorama',
        pano,
        dispose,
        resize: () => pano?.resize(),
      }
    } catch (err) {
      dispose()
      throw err
    }
  }

  private async mountBasic(
    panoramaId: string,
    options: LoadOptions,
    signal: AbortSignal,
  ): Promise<Presentation> {
    const panoDef = this.catalog.panoramaById(panoramaId)
    const dir = options.direction ?? nearestDirection(options.view.yaw)
    const assetId = panoDef.basicViewAssetIds[dir]
    const { url } = await withAbort(this.catalog.resolveAssetUrl(assetId), signal)

    const dirYaw: Record<Direction, number> = { front: 0, right: 90, back: 180, left: -90 }
    const camera: View = { yaw: dirYaw[dir], pitch: -4, hfov: 100 }

    const panel = document.createElement('div')
    panel.className = 'scene-media scene-media--basic scene-media--pending'

    const frame = document.createElement('div')
    frame.className = 'scene-photo-frame'
    const img = document.createElement('img')
    img.className = 'scene-photo'
    img.alt = `${panoDef.title} — ${directionNames[dir]} 기본 보기`

    await withAbort(
      new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new ViewerLoadError('image', '기본 보기 이미지를 불러오지 못했습니다.'))
        img.src = url
      }),
      signal,
    )

    frame.append(img)
    const aspect = img.naturalWidth / Math.max(1, img.naturalHeight)

    const fitFrame = () => {
      const w = panel.clientWidth
      const h = panel.clientHeight
      if (!w || !h) return
      if (w / h > aspect) {
        frame.style.height = `${h}px`
        frame.style.width = `${Math.round(h * aspect)}px`
      } else {
        frame.style.width = `${w}px`
        frame.style.height = `${Math.round(w / aspect)}px`
      }
    }

    for (const hid of panoDef.hotspotIds) {
      const h = this.catalog.hotspotById(hid)
      if (h.basicDirection !== dir) continue
      const pos = projectPoint({ yaw: h.yaw, pitch: h.pitch }, camera, aspect)
      if (!pos) continue
      const btn = makeHotspotButton(h.id, h.label, options.foundHotspots.has(h.id), this.callbacks.onHotspot)
      btn.style.left = `${(pos.x * 100).toFixed(2)}%`
      btn.style.top = `${(pos.y * 100).toFixed(2)}%`
      frame.append(btn)
    }

    panel.append(frame)
    this.host.append(panel)
    fitFrame()
    this.callbacks.onViewChange?.(camera, dir)

    return {
      panel,
      panoramaId,
      mode: 'basic',
      view: camera,
      direction: dir,
      dispose: () => panel.remove(),
      resize: fitFrame,
    }
  }

  destroy() {
    this.loading?.abort()
    this.active?.dispose()
    this.resizeObserver.disconnect()
  }
}
